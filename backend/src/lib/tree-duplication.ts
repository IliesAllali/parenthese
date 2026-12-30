import { randomUUID } from 'node:crypto'
import { copyFile, mkdir, readdir, rm, stat, unlink, utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { Prisma, type PrismaClient } from '../generated/prisma/client.js'
import { sanitizeAnnotationContentForRead } from './annotation-content.js'
import { hashPassword } from './auth.js'
import { storedFileSize } from './media-files.js'
import { avatarThumbnailPath } from './photo-thumbnail.js'
import { encryptSharePassword } from './share-password.js'
import { resolveTreeMediaDirectory, type PurgeLogger } from './tree-purge.js'
import { findFreeSlug, isUniqueViolation, isValidSlug, normalizeSlug } from './tree-slug.js'

const ROWS_PER_INSERT = 500
const TRANSACTION = { maxWait: 10_000, timeout: 60_000 }
const MARKER_PREFIX = '.copie-'
const MARKER_STALE_MS = 30 * 60 * 1000
const SWEEP_INTERVAL_MS = 60 * 60 * 1000
const JOB_KEPT_MS = 60 * 60 * 1000

export class DuplicationError extends Error {
  constructor(public readonly code: string) {
    super(code)
  }
}

export type DuplicationRequest = { copyId: string; sourceTreeId: string; userId: string; name: string; withMedia: boolean }

type FileCopy = { from: string; to: string; size: number }

export function newId(): string {
  return `c${randomUUID().replaceAll('-', '')}`
}

function charSum(id: string): number {
  let sum = 0
  for (let i = 0; i < id.length; i += 1) sum += id.charCodeAt(i)
  return sum
}

function silhouetteHash(id: string): number {
  let hash = 0
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) | 0
  return Math.abs(hash)
}

const SILHOUETTES_BY_SEX: Record<string, number> = { female: 3, male: 2 }

// L'app tire la forme et la silhouette d'un portrait de l'identifiant (mockData.js, silhouettes.js)
export function sameLook(id: string, original: string, sex: string | null): boolean {
  const silhouettes = SILHOUETTES_BY_SEX[sex ?? ''] ?? 5
  return charSum(id) % 3 === charSum(original) % 3 && silhouetteHash(id) % silhouettes === silhouetteHash(original) % silhouettes
}

// À date égale, l'app range par identifiant : le rang en tête garde l'ordre de l'original
function renewIds<Row extends { id: string }>(rows: Row[], accept: (id: string, row: Row) => boolean = () => true): Map<string, string> {
  return new Map(rows.map((row, index) => {
    const rank = `c${index.toString(36).padStart(5, '0')}`
    let id: string
    do id = rank + randomUUID().replaceAll('-', '').slice(0, 24)
    while (!accept(id, row))
    return [row.id, id]
  }))
}

async function readTree(prisma: PrismaClient, treeId: string, withMedia: boolean) {
  return prisma.$transaction(async (tx) => {
    const alive = { where: { treeId, deletedAt: null }, orderBy: { id: 'asc' } } as const
    const tree = await tx.tree.findFirst({ where: { id: treeId, deletedAt: null }, include: { settings: true } })
    if (!tree) throw new DuplicationError('tree_not_found')
    const persons = await tx.person.findMany(alive)
    const unions = await tx.union.findMany(alive)
    const links = await tx.parentChildLink.findMany(alive)
    const events = await tx.lifeEvent.findMany({ ...alive, where: { ...alive.where, status: 'approved' } })
    const annotations = await tx.annotation.findMany(alive)
    const media = withMedia ? await tx.mediaItem.findMany({ ...alive, where: { ...alive.where, status: 'approved' } }) : []
    const tags = withMedia ? await tx.mediaPersonTag.findMany({ where: { treeId }, orderBy: { id: 'asc' } }) : []
    return { tree, persons, unions, links, events, annotations, media, tags }
  }, { ...TRANSACTION, isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
}

type Snapshot = Awaited<ReturnType<typeof readTree>>

function annotationPhotoId(content: string): string | null {
  return content.match(/\/annotation-photos\/([A-Za-z0-9-]+)/)?.[1] ?? null
}

function makeIds({ persons, unions, links, events, annotations, media, tags }: Snapshot) {
  return {
    persons: renewIds(persons, (id, person) => sameLook(id, person.id, person.sex)),
    unions: renewIds(unions),
    links: renewIds(links),
    events: renewIds(events),
    annotations: renewIds(annotations),
    media: renewIds(media),
    tags: renewIds(tags),
  }
}

type Ids = ReturnType<typeof makeIds>

async function listFiles(snapshot: Snapshot, ids: Ids, copyId: string, storageRoot: string): Promise<Map<string, FileCopy>> {
  const files = new Map<string, FileCopy>()
  const add = async (key: string, from: string, to: string): Promise<void> => {
    const absolute = path.resolve(storageRoot, from)
    if (!absolute.startsWith(storageRoot + path.sep)) return
    const size = await storedFileSize(absolute)
    if (size !== null) files.set(key, { from, to, size })
  }

  const { tree, persons, media, annotations } = snapshot
  if (tree.imagePath) await add('tree', tree.imagePath, path.posix.join(copyId, `arbre-${randomUUID()}${path.extname(tree.imagePath)}`))
  for (const person of persons) {
    if (!person.avatarPath) continue
    const to = path.posix.join(copyId, ids.persons.get(person.id)!, `avatar-${randomUUID()}${path.extname(person.avatarPath)}`)
    await add(`avatar:${person.id}`, person.avatarPath, to)
    await add(`avatar-thumb:${person.id}`, avatarThumbnailPath(person.avatarPath), avatarThumbnailPath(to))
  }
  for (const item of media) {
    const personId = ids.persons.get(item.personId)
    if (!personId) continue
    const base = path.posix.join(copyId, personId, ids.media.get(item.id)!)
    if (item.mimeType !== 'video/youtube') await add(`media:${item.id}`, item.filePath, `${base}${path.extname(item.filePath)}`)
    if (item.thumbPath) await add(`thumb:${item.id}`, item.thumbPath, `${base}-miniature.jpg`)
  }

  const cited = new Set(annotations.map((annotation) => annotationPhotoId(annotation.content)))
  const names = await readdir(path.resolve(storageRoot, tree.id, 'annotation-photos')).catch(() => [] as string[])
  for (const name of names) {
    const { name: photoId, ext } = path.parse(name)
    if (cited.has(photoId)) await add(`annotation:${photoId}`, path.posix.join(tree.id, 'annotation-photos', name), path.posix.join(copyId, 'annotation-photos', `${randomUUID()}${ext}`))
  }
  return files
}

export async function planDuplication(prisma: PrismaClient, request: DuplicationRequest, storageRoot: string) {
  const snapshot = await readTree(prisma, request.sourceTreeId, request.withMedia)
  const ids = makeIds(snapshot)
  const files = request.withMedia ? await listFiles(snapshot, ids, request.copyId, storageRoot) : new Map<string, FileCopy>()
  const totalBytes = [...files.values()].reduce((total, file) => total + file.size, 0)
  return { snapshot, ids, files, totalBytes }
}

export type DuplicationPlan = Awaited<ReturnType<typeof planDuplication>>

function markerPath(storageRoot: string, copyId: string): string {
  return path.join(storageRoot, `${MARKER_PREFIX}${copyId}`)
}

async function copyFiles(plan: DuplicationPlan, copyId: string, storageRoot: string, onProgress: (bytes: number) => void): Promise<void> {
  if (plan.files.size === 0) return
  const marker = markerPath(storageRoot, copyId)
  await writeFile(marker, '')
  for (const [key, file] of plan.files) {
    const target = path.resolve(storageRoot, file.to)
    await mkdir(path.dirname(target), { recursive: true })
    try {
      await copyFile(path.resolve(storageRoot, file.from), target)
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException
      if (code === 'ENOSPC') throw new DuplicationError('storage_full')
      if (code !== 'ENOENT') throw error
      plan.files.delete(key)
    }
    await utimes(marker, new Date(), new Date())
    onProgress(file.size)
  }
}

function copiedRows(plan: DuplicationPlan, copyId: string, userId: string) {
  const { snapshot, ids, files } = plan
  const own = { treeId: copyId, contributionSessionId: null }
  const fileOf = (key: string): string | null => files.get(key)?.to ?? null

  const persons = snapshot.persons.map((person) => {
    const avatarPath = fileOf(`avatar:${person.id}`)
    return {
      ...person,
      id: ids.persons.get(person.id)!,
      treeId: copyId,
      avatarPath,
      avatarMimeType: avatarPath ? person.avatarMimeType : null,
      avatarCrop: avatarPath && person.avatarCrop !== null ? person.avatarCrop as Prisma.InputJsonValue : Prisma.DbNull,
      avatarBlurhash: avatarPath ? person.avatarBlurhash : null,
      immichPersonId: null,
      createdBy: userId,
      updatedBy: userId,
    }
  })

  const unions = snapshot.unions.flatMap((union) => {
    const partner1PersonId = ids.persons.get(union.partner1PersonId)
    if (!partner1PersonId) return []
    const partner2PersonId = union.partner2PersonId ? ids.persons.get(union.partner2PersonId) ?? null : null
    return [{ ...union, id: ids.unions.get(union.id)!, treeId: copyId, partner1PersonId, partner2PersonId }]
  })
  const unionIds = new Set(unions.map((union) => union.id))
  const unionOf = (id: string | null): string | null => {
    const unionId = id ? ids.unions.get(id) : undefined
    return unionId && unionIds.has(unionId) ? unionId : null
  }

  const links = snapshot.links.flatMap((link) => {
    const parentPersonId = ids.persons.get(link.parentPersonId)
    const childPersonId = ids.persons.get(link.childPersonId)
    if (!parentPersonId || !childPersonId) return []
    return [{ ...link, id: ids.links.get(link.id)!, treeId: copyId, parentPersonId, childPersonId, viaUnionId: unionOf(link.viaUnionId) }]
  })

  const media = snapshot.media.flatMap((item) => {
    const personId = ids.persons.get(item.personId)
    const filePath = item.mimeType === 'video/youtube' ? item.filePath : fileOf(`media:${item.id}`)
    if (!personId || !filePath) return []
    return [{ ...item, ...own, id: ids.media.get(item.id)!, personId, filePath, thumbPath: fileOf(`thumb:${item.id}`), uploadedBy: userId, lifeEventId: item.lifeEventId }]
  })
  const mediaIds = new Set(media.map((item) => item.id))
  const mediaOf = (id: string | null): string | null => {
    const mediaId = id ? ids.media.get(id) : undefined
    return mediaId && mediaIds.has(mediaId) ? mediaId : null
  }

  const events = snapshot.events.flatMap((event) => {
    const personId = event.personId ? ids.persons.get(event.personId) ?? null : null
    const unionId = unionOf(event.unionId)
    if ((event.personId && !personId) || (event.unionId && !unionId)) return []
    return [{ ...event, ...own, id: ids.events.get(event.id)!, personId, unionId, mediaId: mediaOf(event.mediaId) }]
  })
  const eventIds = new Set(events.map((event) => event.id))
  for (const item of media) {
    const eventId = item.lifeEventId ? ids.events.get(item.lifeEventId) : undefined
    item.lifeEventId = eventId && eventIds.has(eventId) ? eventId : null
  }

  const tags = snapshot.tags.flatMap((tag) => {
    const mediaId = mediaOf(tag.mediaId)
    const personId = ids.persons.get(tag.personId)
    return mediaId && personId ? [{ ...tag, id: ids.tags.get(tag.id)!, treeId: copyId, mediaId, personId, createdBy: userId }] : []
  })

  const annotations = snapshot.annotations.flatMap((annotation) => {
    const content = annotationContent(annotation.type, annotation.content, copyId, fileOf)
    const style = annotationStyle(annotation.style, ids.persons)
    if (content === null || style === null) return []
    return [{ ...annotation, id: ids.annotations.get(annotation.id)!, treeId: copyId, content, style, createdBy: userId }]
  })

  return { persons, unions, links, media, events, tags, annotations }
}

function annotationContent(type: string, content: string, copyId: string, fileOf: (key: string) => string | null): string | null {
  const photoId = annotationPhotoId(content)
  if (type !== 'photo' && !(photoId && content.startsWith('{'))) return content
  const to = photoId ? fileOf(`annotation:${photoId}`) : null
  if (!to) return null
  try {
    const kept = JSON.parse(sanitizeAnnotationContentForRead(content)) as Record<string, unknown>
    return JSON.stringify({ ...kept, photoPath: `/trees/${copyId}/annotation-photos/${path.posix.parse(to).name}` })
  } catch {
    return null
  }
}

function annotationStyle(style: Prisma.JsonValue, persons: Map<string, string>): Prisma.InputJsonValue | null {
  if (!style || typeof style !== 'object' || Array.isArray(style)) return {}
  const { anchor, ...rest } = style as Prisma.JsonObject
  if (!anchor || typeof anchor !== 'object' || Array.isArray(anchor) || anchor.personId == null) return rest as Prisma.InputJsonObject
  // L'app ne dessine pas une annotation accrochée à une personne supprimée : la copie ne la fait pas réapparaître
  const personId = persons.get(String(anchor.personId))
  return personId ? { ...rest, anchor: { ...anchor, personId } } as Prisma.InputJsonObject : null
}

function chunks<T>(rows: T[]): T[][] {
  return Array.from({ length: Math.ceil(rows.length / ROWS_PER_INSERT) }, (_, index) => rows.slice(index * ROWS_PER_INSERT, (index + 1) * ROWS_PER_INSERT))
}

async function writeCopy(prisma: PrismaClient, request: DuplicationRequest, plan: DuplicationPlan): Promise<void> {
  const { copyId, sourceTreeId, userId, name, withMedia } = request
  const { tree } = plan.snapshot
  const rows = copiedRows(plan, copyId, userId)
  const imagePath = plan.files.get('tree')?.to ?? null
  const settings = tree.settings
  const sharePassword = randomUUID().replaceAll('-', '')
  const shareHash = await hashPassword(sharePassword)
  const wanted = normalizeSlug(name)
  const baseSlug = isValidSlug(wanted) ? wanted : `famille-${Date.now().toString(36)}`

  for (let attempt = 0; ; attempt += 1) {
    const slug = await findFreeSlug(prisma, baseSlug)
    try {
      await prisma.$transaction(async (tx) => {
        const stillOwner = await tx.treeMembership.count({ where: { treeId: sourceTreeId, userId, role: 'owner', tree: { deletedAt: null } } })
        if (stillOwner === 0) throw new DuplicationError('tree_not_found')
        await tx.tree.create({
          data: {
            id: copyId,
            ownerUserId: userId,
            slug,
            name,
            description: tree.description,
            icon: tree.icon,
            imagePath,
            imageMimeType: imagePath ? tree.imageMimeType : null,
            imageCrop: imagePath && tree.imageCrop !== null ? tree.imageCrop as Prisma.InputJsonValue : Prisma.DbNull,
            imageUpdatedAt: imagePath ? new Date() : null,
            rootPersonId: tree.rootPersonId ? plan.ids.persons.get(tree.rootPersonId) ?? null : null,
            accessPasswords: { create: { visitorHash: shareHash, contributorHash: shareHash } },
            sharePassword: { create: { passwordEnc: encryptSharePassword(sharePassword) } },
            memberships: { create: { userId, role: 'owner' } },
            settings: {
              create: settings
                ? {
                    surnameUppercase: settings.surnameUppercase,
                    surnameShown: settings.surnameShown,
                    portraitShape: settings.portraitShape,
                    livingDiscreet: settings.livingDiscreet,
                    livingAskedAt: settings.livingAskedAt,
                  }
                : {},
            },
          },
        })
        for (const data of chunks(rows.persons)) await tx.person.createMany({ data })
        for (const data of chunks(rows.unions)) await tx.union.createMany({ data })
        for (const data of chunks(rows.links)) await tx.parentChildLink.createMany({ data })
        for (const data of chunks(rows.events)) await tx.lifeEvent.createMany({ data })
        for (const data of chunks(rows.media)) await tx.mediaItem.createMany({ data })
        for (const data of chunks(rows.tags)) await tx.mediaPersonTag.createMany({ data })
        for (const data of chunks(rows.annotations)) await tx.annotation.createMany({ data })
        await tx.auditLog.create({
          data: {
            treeId: copyId,
            actorType: 'user',
            actorId: userId,
            action: 'tree_created_by_duplication',
            entityType: 'tree',
            entityId: copyId,
            payloadJson: { withMedia, persons: rows.persons.length, medias: rows.media.length },
          },
        })
      }, TRANSACTION)
      return
    } catch (error) {
      if (isUniqueViolation(error) && attempt < 4) continue
      throw error
    }
  }
}

// La base dit si la copie a abouti : une validation dont la réponse s'est perdue garde ses fichiers
async function settleCopy(prisma: PrismaClient, storageRoot: string, copyId: string): Promise<boolean> {
  const exists = (await prisma.tree.count({ where: { id: copyId } })) > 0
  if (!exists) {
    const directory = resolveTreeMediaDirectory(copyId, storageRoot)
    if (directory) await rm(directory, { recursive: true, force: true })
  }
  await unlink(markerPath(storageRoot, copyId)).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error
  })
  return exists
}

export async function executeDuplication(
  prisma: PrismaClient,
  request: DuplicationRequest,
  plan: DuplicationPlan,
  storageRoot: string,
  onProgress: (bytes: number) => void = () => {},
): Promise<void> {
  try {
    await copyFiles(plan, request.copyId, storageRoot, onProgress)
    await writeCopy(prisma, request, plan)
  } catch (error) {
    if (await settleCopy(prisma, storageRoot, request.copyId)) return
    throw error
  }
  await settleCopy(prisma, storageRoot, request.copyId).catch(() => {})
}

export async function sweepUnfinishedCopies(prisma: PrismaClient, storageRoot: string, logger: PurgeLogger, now = Date.now()): Promise<number> {
  const names = await readdir(storageRoot).catch(() => [] as string[])
  let removed = 0
  for (const name of names) {
    const copyId = name.startsWith(MARKER_PREFIX) ? name.slice(MARKER_PREFIX.length) : ''
    if (!/^c[0-9a-f]{32}$/.test(copyId)) continue
    try {
      if (now - (await stat(path.join(storageRoot, name))).mtimeMs < MARKER_STALE_MS) continue
      if (!(await settleCopy(prisma, storageRoot, copyId))) removed += 1
    } catch (error) {
      logger.error({ err: error, treeId: copyId }, 'Failed to sweep unfinished tree copy')
    }
  }
  return removed
}

export function startUnfinishedCopySweep(prisma: PrismaClient, storageRoot: string, logger: PurgeLogger): () => void {
  const run = () => { void sweepUnfinishedCopies(prisma, storageRoot, logger) }
  run()
  const timer = setInterval(run, SWEEP_INTERVAL_MS)
  timer.unref()
  return () => clearInterval(timer)
}

export type DuplicationJob = DuplicationRequest & {
  status: 'running' | 'done' | 'failed'
  error: string | null
  copiedBytes: number
  totalBytes: number
  finishedAt: number | null
}

const jobs = new Map<string, DuplicationJob>()

export function findDuplicationJob(copyId: string): DuplicationJob | null {
  return jobs.get(copyId) ?? null
}

export function runningDuplication(sourceTreeId?: string): DuplicationJob | null {
  return [...jobs.values()].find((job) => job.status === 'running' && (!sourceTreeId || job.sourceTreeId === sourceTreeId)) ?? null
}

export function openDuplicationJob(request: Omit<DuplicationRequest, 'copyId'>): DuplicationJob {
  const now = Date.now()
  for (const [id, job] of jobs) {
    if (job.finishedAt !== null && now - job.finishedAt > JOB_KEPT_MS) jobs.delete(id)
  }
  const job: DuplicationJob = { ...request, copyId: newId(), status: 'running', error: null, copiedBytes: 0, totalBytes: 0, finishedAt: null }
  jobs.set(job.copyId, job)
  return job
}

export function closeDuplicationJob(job: DuplicationJob, error: string | null): void {
  job.status = error ? 'failed' : 'done'
  job.error = error
  job.finishedAt = Date.now()
}
