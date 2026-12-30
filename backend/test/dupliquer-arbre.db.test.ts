import { mkdir, mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import type { FastifyInstance } from 'fastify'
import sharp from 'sharp'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// « Dupliquer cet arbre » sur une vraie base et un vrai dossier de fichiers (TEST_DATABASE_URL)
const TEST_DB = process.env.TEST_DATABASE_URL

const { disk } = vi.hoisted(() => ({ disk: { onCopy: null as null | ((from: string, to: string) => Promise<void>) } }))
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>()
  const copyFile = async (from: string, to: string) => { await disk.onCopy?.(from, to); return real.copyFile(from, to) }
  return { ...real, copyFile, default: { ...real, copyFile } }
})

type Prisma = typeof import('../src/lib/prisma.js')['prisma']
type Account = { token: string; id: string }

const SHARE = 'partage-famille-1'
const run = Date.now().toString(36)
let app: FastifyInstance
let prisma: Prisma
let env: typeof import('../src/config/env.js')['env']
let lib: typeof import('../src/lib/tree-duplication.js')
let storage = ''
let photo: Buffer
let ip = 0

async function call(method: string, url: string, token?: string, payload?: unknown, headers: Record<string, string> = {}) {
  const res = await app.inject({
    method: method as 'GET',
    url,
    payload: payload as Record<string, unknown>,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    remoteAddress: `10.17.${Math.floor(++ip / 250)}.${ip % 250 + 1}`,
  })
  let body: any = null
  try { body = res.json() } catch { body = res.body }
  return { status: res.statusCode, body }
}

async function ok(...args: Parameters<typeof call>) {
  const res = await call(...args)
  expect(res.status, `${args[0]} ${args[1]} ${JSON.stringify(res.body)?.slice(0, 300)}`).toBeLessThan(300)
  return res.body
}

async function account(name: string): Promise<Account> {
  const body = await ok('POST', '/auth/register', undefined, { email: `${name}-${run}@exemple.fr`, password: 'mot-de-passe-solide', firstName: name })
  return { token: body.token, id: body.user.id }
}

async function newTree(token: string, name: string, slug: string): Promise<string> {
  return (await ok('POST', '/trees', token, { name, slug: `${slug}-${run}`, visitorPassword: SHARE, contributorPassword: SHARE })).tree.id
}

async function person(token: string, treeId: string, firstName: string, extra = {}): Promise<string> {
  return (await ok('POST', `/trees/${treeId}/persons`, token, { firstName, lastName: 'Dupont', ...extra })).person.id
}

const upload = (type: string, fileName: string, mimeType: string, data: Buffer, extra = {}) =>
  ({ type, fileName, mimeType, sizeBytes: data.length, dataBase64: data.toString('base64'), ...extra })

async function finished(treeId: string, copyId: string, token: string) {
  for (let i = 0; i < 400; i += 1) {
    const state = await ok('GET', `/trees/${treeId}/duplicate/${copyId}`, token)
    if (state.status !== 'running') return state
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  throw new Error('copie sans fin')
}

async function duplicate(treeId: string, token: string, body = {}) {
  const started = await call('POST', `/trees/${treeId}/duplicate`, token, { name: 'Famille Dupont (copie)', withMedia: true, ...body })
  expect(started.status, JSON.stringify(started.body)).toBe(202)
  const state = await finished(treeId, started.body.copyId, token)
  expect(state.status).toBe('done')
  return state.tree as { id: string; slug: string; name: string }
}

async function files(treeId: string): Promise<string[]> {
  const names = await readdir(path.join(storage, treeId), { recursive: true, withFileTypes: true }).catch(() => [])
  return names.filter((entry) => entry.isFile()).map((entry) => path.relative(storage, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/')).sort()
}

const bytes = (relative: string) => readFile(path.join(storage, relative))

async function rowsOf(treeId: string) {
  const where = { where: { treeId } }
  return {
    persons: await prisma.person.findMany(where),
    unions: await prisma.union.findMany(where),
    links: await prisma.parentChildLink.findMany(where),
    events: await prisma.lifeEvent.findMany(where),
    media: await prisma.mediaItem.findMany(where),
    tags: await prisma.mediaPersonTag.findMany(where),
    annotations: await prisma.annotation.findMany(where),
  }
}

async function dupont(owner: Account, slug: string) {
  const { token } = owner
  const treeId = await newTree(token, 'Famille Dupont', slug)
  const jean = await person(token, treeId, 'Jean', { sex: 'male', birthPlace: 'Caen', notes: 'Il racontait la mer.', toVerify: true })
  const louise = await person(token, treeId, 'Louise', { sex: 'female' })
  const marie = await person(token, treeId, 'Marie', { sex: 'female' })
  const efface = await person(token, treeId, 'Erreur')
  await prisma.person.update({ where: { id: marie }, data: { familyView: 'discreet', immichPersonId: 'visage-1' } })
  const union = (await ok('POST', `/trees/${treeId}/unions`, token, { partner1PersonId: jean, partner2PersonId: louise })).union.id as string
  for (const parentPersonId of [jean, louise]) await ok('POST', `/trees/${treeId}/links`, token, { parentPersonId, childPersonId: marie, viaUnionId: union })
  const event = await prisma.lifeEvent.create({ data: { treeId, personId: jean, type: 'residence', place: 'Rouen', notes: 'Rue du port' } })
  await prisma.lifeEvent.create({ data: { treeId, unionId: union, type: 'marriage', sources: 'Registre' } })
  await prisma.lifeEvent.create({ data: { treeId, personId: jean, type: 'residence', place: 'En attente', status: 'pending' } })

  const media = `/trees/${treeId}/persons/${jean}/media`
  await ok('POST', `/trees/${treeId}/persons/${jean}/avatar`, token, upload('photo', 'jean.jpg', 'image/jpeg', photo))
  await ok('POST', `/trees/${treeId}/image`, token, upload('photo', 'arbre.jpg', 'image/jpeg', photo))
  await ok('POST', media, token, upload('photo', 'plage.jpg', 'image/jpeg', photo, { caption: 'La plage', source: 'Album' }))
  await ok('POST', media, token, { type: 'citation', caption: 'On verra bien demain.' })
  const [plage] = await prisma.mediaItem.findMany({ where: { treeId, caption: 'La plage' } })
  await ok('GET', `/trees/${treeId}/media/${plage!.id}/thumbnail`, token)
  await ok('GET', `/trees/${treeId}/persons/${jean}/avatar/thumbnail`, token)
  await prisma.mediaItem.update({ where: { id: plage!.id }, data: { lifeEventId: event.id } })
  await prisma.mediaPersonTag.create({ data: { treeId, mediaId: plage!.id, personId: marie, x: 0.4, y: 0.6 } })
  await prisma.mediaItem.create({ data: { treeId, personId: marie, type: 'video', mimeType: 'video/youtube', filePath: 'https://www.youtube.com/watch?v=abcdefghijk', sizeBytes: 0, caption: 'Le film' } })
  await prisma.mediaItem.create({ data: { treeId, personId: jean, type: 'photo', mimeType: 'image/jpeg', filePath: plage!.filePath, sizeBytes: 1, status: 'pending', caption: 'En attente' } })
  await prisma.mediaItem.create({ data: { treeId, personId: jean, type: 'photo', mimeType: 'image/jpeg', filePath: plage!.filePath, sizeBytes: 1, deletedAt: new Date(), caption: 'Supprimée' } })

  const posed = await ok('POST', `/trees/${treeId}/annotation-photos`, token, upload('photo', 'maison.jpg', 'image/jpeg', photo))
  await prisma.annotation.createMany({ data: [
    { treeId, type: 'photo', x: 1, y: 2, content: JSON.stringify({ photoPath: posed.photoPath, url: `/api${posed.photoPath}?token=secret`, w: 120, h: 90 }) },
    { treeId, type: 'text', x: 3, y: 4, content: 'Les étés à Rouen', style: { color: '#333', anchor: { personId: jean, dx: 5, dy: 6 } } },
    { treeId, type: 'text', x: 3, y: 4, content: 'Accroché à une personne effacée', style: { anchor: { personId: efface, dx: 0, dy: 0 } } },
    { treeId, type: 'text', x: 9, y: 9, content: 'Effacée', deletedAt: new Date() },
  ] })
  await ok('DELETE', `/trees/${treeId}/persons/${efface}`, token)
  await prisma.tree.update({ where: { id: treeId }, data: { rootPersonId: marie, description: 'Côté Normandie' } })
  await prisma.treeSettings.update({ where: { treeId }, data: { surnameUppercase: true, portraitShape: 'round', livingDiscreet: true, livingAskedAt: new Date(), contributorPolicy: 'direct', memberContributionPolicy: 'direct' } })
  return { treeId, jean, louise, marie, union, eventId: event.id }
}

describe.skipIf(!TEST_DB)('dupliquer un arbre (vraie base)', { timeout: 30_000 }, () => {
  beforeAll(async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), 'parenthese-copie-'))
    process.env.NODE_ENV = 'test'
    process.env.DATABASE_URL = TEST_DB
    process.env.JWT_SECRET = 'test-secret-with-sufficient-length'
    process.env.CORS_ORIGIN = 'http://localhost:5173'
    process.env.MEDIA_STORAGE_PATH = storage
    process.env.MEDIA_MIN_FREE_DISK_MB = '0'
    ;({ env } = await import('../src/config/env.js'))
    env.ALLOW_REGISTRATION = true
    ;({ prisma } = await import('../src/lib/prisma.js'))
    lib = await import('../src/lib/tree-duplication.js')
    const { createApp } = await import('../src/app.js')
    app = createApp()
    photo = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#c65' } }).jpeg().toBuffer()
  })

  afterEach(() => { disk.onCopy = null })

  afterAll(async () => {
    await app?.close()
    if (storage) await rm(storage, { recursive: true, force: true })
  })

  it('copie tout ce qui est visible, avec ses propres identifiants et ses propres fichiers', async () => {
    const owner = await account('copie')
    const source = await dupont(owner, 'copie')
    const before = await rowsOf(source.treeId)
    const filesBefore = await files(source.treeId)
    const copy = await duplicate(source.treeId, owner.token)
    const rows = await rowsOf(copy.id)

    expect(copy.name).toBe('Famille Dupont (copie)')
    expect(rows.persons.map((p) => p.firstName).sort()).toEqual(['Jean', 'Louise', 'Marie'])
    const byName = Object.fromEntries(rows.persons.map((p) => [p.firstName, p]))
    expect(byName.Jean).toMatchObject({ birthPlace: 'Caen', notes: 'Il racontait la mer.', toVerify: true, createdBy: owner.id })
    expect(byName.Marie).toMatchObject({ familyView: 'discreet', immichPersonId: null })
    expect(rows.unions).toHaveLength(1)
    expect(rows.unions[0]).toMatchObject({ partner1PersonId: byName.Jean!.id, partner2PersonId: byName.Louise!.id })
    expect(rows.links).toHaveLength(2)
    for (const link of rows.links) expect(link).toMatchObject({ childPersonId: byName.Marie!.id, viaUnionId: rows.unions[0]!.id })

    expect(rows.events.map((e) => e.place ?? e.sources).sort()).toEqual(['Registre', 'Rouen'])
    const residence = rows.events.find((e) => e.place === 'Rouen')!
    expect(residence.personId).toBe(byName.Jean!.id)
    expect(rows.events.find((e) => e.type === 'marriage')!.unionId).toBe(rows.unions[0]!.id)
    expect(rows.media.map((m) => m.caption).sort()).toEqual(['La plage', 'Le film', 'On verra bien demain.'])
    const plage = rows.media.find((m) => m.caption === 'La plage')!
    expect(plage).toMatchObject({ lifeEventId: residence.id, source: 'Album', personId: byName.Jean!.id })
    expect(plage.thumbPath).toBeTruthy()
    expect(rows.tags).toHaveLength(1)
    expect(rows.tags[0]).toMatchObject({ mediaId: plage.id, personId: byName.Marie!.id, x: 0.4, y: 0.6 })

    expect(rows.annotations).toHaveLength(2)
    const text = rows.annotations.find((a) => a.type === 'text')!
    expect(text.style).toEqual({ color: '#333', anchor: { personId: byName.Jean!.id, dx: 5, dy: 6 } })
    const posed = JSON.parse(rows.annotations.find((a) => a.type === 'photo')!.content)
    expect(posed.photoPath).toMatch(new RegExp(`^/trees/${copy.id}/annotation-photos/`))
    expect(posed).toMatchObject({ w: 120, h: 90 })
    expect(posed.url).toBeUndefined()

    const tree = await prisma.tree.findUniqueOrThrow({ where: { id: copy.id }, include: { settings: true } })
    expect(tree).toMatchObject({ rootPersonId: byName.Marie!.id, description: 'Côté Normandie', ownerUserId: owner.id })
    expect(tree.settings).toMatchObject({ surnameUppercase: true, portraitShape: 'round', livingDiscreet: true, contributorPolicy: 'pending', memberContributionPolicy: 'pending' })
    expect(tree.settings!.livingAskedAt).not.toBeNull()

    const written = JSON.stringify([tree, rows])
    const oldIds = [source.treeId, ...Object.values(before).flatMap((list) => list.map((row) => row.id))]
    for (const id of oldIds) expect(written).not.toContain(id)

    const paths = [tree.imagePath, ...rows.persons.map((p) => p.avatarPath), ...rows.media.filter((m) => m.mimeType !== 'video/youtube').flatMap((m) => [m.filePath, m.thumbPath])].filter(Boolean) as string[]
    const copied = await files(copy.id)
    for (const relative of paths) expect(copied).toContain(relative)
    expect(copied).toHaveLength(filesBefore.length)
    expect(await bytes(plage.filePath)).toEqual(await bytes(before.media.find((m) => m.caption === 'La plage')!.filePath))
    expect((await ok('GET', `/trees/${copy.id}/graph`, owner.token)).graph.persons).toHaveLength(3)
    expect((await readdir(storage)).filter((name) => name.startsWith('.copie-'))).toEqual([])
  })

  it('ne reprend aucun accès ni aucune donnée privée de l’original', async () => {
    const owner = await account('prive')
    const manager = await account('prive-gestion')
    const cousin = await account('prive-cousin')
    const { treeId, jean } = await dupont(owner, 'prive')
    await prisma.treeMembership.create({ data: { treeId, userId: manager.id, role: 'admin' } })
    await prisma.treeInvitation.create({ data: { treeId, email: 'x@exemple.fr', tokenHash: `h-${run}`, expiresAt: new Date(Date.now() + 1e8) } })
    await prisma.treeSlugAlias.create({ data: { slug: `ancienne-${run}`, treeId } })
    await prisma.treeImmichConfig.create({ data: { treeId, apiUrl: 'https://photos.exemple.fr', apiKeyEnc: 'secret' } })
    const ask = await prisma.familyAsk.create({ data: { treeId, recipientPersonId: jean, aboutPersonIds: [jean], createdByUserId: owner.id } })
    await prisma.familyAskToken.create({ data: { askId: ask.id, tokenHash: `t-${run}`, accessVersion: new Date() } })
    await prisma.contributionSession.create({ data: { treeId, submittedByLabel: 'Tante', mode: 'tree_access', title: 'Proposition' } })
    await prisma.annotationPhotoUpload.create({ data: { id: `up-${run}`, treeId, filePath: 'x' } })
    await prisma.treeVisit.create({ data: { treeId, accessKind: 'share', visitorKey: 'k', device: 'mobile' } })
    const visitor = (await ok('POST', `/trees/${treeId}/access/unlock`, undefined, { password: SHARE })).token as string
    await ok('POST', `/trees/${treeId}/access/unlock`, cousin.token, { password: SHARE })

    const copy = await duplicate(treeId, owner.token)
    const where = { where: { treeId: copy.id } }
    expect(await prisma.treeMembership.findMany({ ...where, select: { userId: true, role: true } })).toEqual([{ userId: owner.id, role: 'owner' }])
    const empty = {
      accès: await prisma.userTreeAccess.count(where),
      invitations: await prisma.treeInvitation.count(where),
      adresses: await prisma.treeSlugAlias.count(where),
      immich: await prisma.treeImmichConfig.count(where),
      demandes: await prisma.familyAsk.count(where),
      propositions: await prisma.contributionSession.count(where),
      envois: await prisma.annotationPhotoUpload.count(where),
      visites: await prisma.treeVisit.count(where),
    }
    expect(Object.values(empty).every((count) => count === 0), JSON.stringify(empty)).toBe(true)
    expect(await prisma.auditLog.findMany({ ...where, select: { action: true } })).toEqual([{ action: 'tree_created_by_duplication' }])

    const original = await prisma.tree.findUniqueOrThrow({ where: { id: treeId } })
    expect(copy.slug).not.toBe(original.slug)
    expect((await call('POST', `/trees/${copy.id}/access/unlock`, undefined, { password: SHARE })).status).toBe(401)
    for (const token of [visitor, manager.token, cousin.token]) {
      expect((await call('GET', `/trees/${treeId}/graph`, token)).status).toBe(200)
      expect((await call('GET', `/trees/${copy.id}/graph`, token)).status).toBe(403)
    }
    expect((await call('GET', `/trees/${copy.id}/graph`)).status).toBe(401)
  })

  it('est réservé au propriétaire qui a un vrai compte', async () => {
    const owner = await account('droits')
    const manager = await account('droits-gestion')
    const cousin = await account('droits-cousin')
    const stranger = await account('droits-autre')
    const { treeId } = await dupont(owner, 'droits')
    await prisma.treeMembership.create({ data: { treeId, userId: manager.id, role: 'admin' } })
    const share = (await ok('POST', `/trees/${treeId}/access/unlock`, undefined, { password: SHARE })).token as string
    await ok('POST', `/trees/${treeId}/access/unlock`, cousin.token, { password: SHARE })
    const body = { name: 'Copie', withMedia: true }

    expect((await call('POST', `/trees/${treeId}/duplicate`, undefined, body)).status).toBe(401)
    for (const token of [share, cousin.token, manager.token, stranger.token]) {
      expect((await call('POST', `/trees/${treeId}/duplicate`, token, body)).status).toBe(403)
    }

    const guest = await ok('POST', '/auth/provisional', undefined, { firstName: 'Camille' })
    const guestTree = await newTree(guest.token, 'Famille Durand', 'provisoire')
    expect(await call('POST', `/trees/${guestTree}/duplicate`, guest.token, body)).toMatchObject({ status: 403, body: { error: 'keep_required' } })

    const copy = await duplicate(treeId, owner.token)
    for (const token of [cousin.token, manager.token, stranger.token]) {
      expect((await call('GET', `/trees/${treeId}/duplicate/${copy.id}`, token)).status).toBe(404)
    }
    expect((await call('POST', `/trees/${treeId}/duplicate`, owner.token, { name: ' x ', withMedia: true })).status).toBe(400)
    await ok('DELETE', `/trees/${copy.id}`, owner.token)
    await prisma.tree.update({ where: { id: treeId }, data: { deletedAt: new Date() } })
    expect((await call('POST', `/trees/${treeId}/duplicate`, owner.token, body)).status).toBe(403)
  })

  it('garde les deux arbres indépendants, fichiers compris, dans les deux sens', async () => {
    const owner = await account('separe')
    const source = await dupont(owner, 'separe')
    const copy = await duplicate(source.treeId, owner.token)
    const sourceFiles = await files(source.treeId)
    const copied = await rowsOf(copy.id)
    const jean = copied.persons.find((p) => p.firstName === 'Jean')!
    const plage = copied.media.find((m) => m.caption === 'La plage')!

    await ok('DELETE', `/trees/${copy.id}/persons/${jean.id}/media/${plage.id}`, owner.token)
    await ok('POST', `/trees/${copy.id}/persons/${jean.id}/avatar`, owner.token, upload('photo', 'autre.jpg', 'image/jpeg', photo))
    await ok('PATCH', `/trees/${copy.id}/persons/${jean.id}`, owner.token, { firstName: 'Jeannot' })
    expect(await files(source.treeId)).toEqual(sourceFiles)
    expect((await prisma.person.findUniqueOrThrow({ where: { id: source.jean } })).firstName).toBe('Jean')
    expect(await prisma.mediaItem.count({ where: { treeId: source.treeId, caption: 'La plage', deletedAt: null } })).toBe(1)

    const copyFiles = await files(copy.id)
    await ok('DELETE', `/trees/${source.treeId}`, owner.token)
    expect(await files(source.treeId)).toEqual([])
    expect(await files(copy.id)).toEqual(copyFiles)
    expect((await ok('GET', `/trees/${copy.id}/graph`, owner.token)).graph.persons).toHaveLength(3)
  })

  it('case décochée : aucun fichier, aucun souvenir, aucune référence cassée', async () => {
    const owner = await account('sans')
    const { treeId } = await dupont(owner, 'sans')
    const copy = await duplicate(treeId, owner.token, { withMedia: false })
    const rows = await rowsOf(copy.id)
    expect(await files(copy.id)).toEqual([])
    expect(rows.persons).toHaveLength(3)
    expect(rows.events).toHaveLength(2)
    expect(rows.media).toEqual([])
    expect(rows.tags).toEqual([])
    expect(rows.persons.every((p) => p.avatarPath === null && p.avatarCrop === null && p.avatarBlurhash === null)).toBe(true)
    expect(rows.annotations.map((a) => a.content)).toEqual(['Les étés à Rouen'])
    expect(await prisma.tree.findUniqueOrThrow({ where: { id: copy.id } })).toMatchObject({ imagePath: null, imageMimeType: null })
  })

  it('refuse avant de copier quand la place manque ou que le compte est au maximum', async () => {
    const owner = await account('place')
    const { treeId } = await dupont(owner, 'place')
    const body = { name: 'Copie', withMedia: true }
    const { MEDIA_QUOTA_PER_TREE_MB: quota, MEDIA_MIN_FREE_DISK_MB: floor } = env
    const folders = (await readdir(storage)).length
    try {
      env.MEDIA_QUOTA_PER_TREE_MB = 0.001
      expect(await call('POST', `/trees/${treeId}/duplicate`, owner.token, body)).toMatchObject({ status: 413, body: { error: 'storage_quota_exceeded' } })
      env.MEDIA_QUOTA_PER_TREE_MB = quota
      env.MEDIA_MIN_FREE_DISK_MB = 1e12
      expect(await call('POST', `/trees/${treeId}/duplicate`, owner.token, body)).toMatchObject({ status: 507, body: { error: 'storage_full' } })
      expect((await readdir(storage)).length).toBe(folders)
      await duplicate(treeId, owner.token, { withMedia: false })
    } finally {
      env.MEDIA_QUOTA_PER_TREE_MB = quota
      env.MEDIA_MIN_FREE_DISK_MB = floor
    }
    const owned = await prisma.treeMembership.count({ where: { userId: owner.id, role: 'owner' } })
    for (let i = owned; i < 10; i += 1) {
      await prisma.tree.create({ data: { ownerUserId: owner.id, name: `n${i}`, slug: `n${i}-${run}`, memberships: { create: { userId: owner.id, role: 'owner' } } } })
    }
    expect(await call('POST', `/trees/${treeId}/duplicate`, owner.token, body)).toMatchObject({ status: 403, body: { error: 'tree_limit_reached' } })
  })

  it('un échec en cours ne laisse ni arbre ni fichier', async () => {
    const owner = await account('echec')
    const { treeId } = await dupont(owner, 'echec')
    const trees = await prisma.tree.count({ where: { ownerUserId: owner.id } })
    const entries = (await readdir(storage)).sort()
    for (const [code, error] of [['ENOSPC', 'storage_full'], ['EIO', 'duplication_failed']] as const) {
      let copies = 0
      disk.onCopy = async () => { copies += 1; if (copies === 3) throw Object.assign(new Error(code), { code }) }
      const started = await call('POST', `/trees/${treeId}/duplicate`, owner.token, { name: 'Copie', withMedia: true })
      expect(started.status).toBe(202)
      expect(await finished(treeId, started.body.copyId, owner.token)).toMatchObject({ status: 'failed', error })
      expect(copies).toBe(3)
    }

    let revoked = false
    disk.onCopy = async () => {
      if (revoked) return
      revoked = true
      await prisma.tree.update({ where: { id: treeId }, data: { deletedAt: new Date() } })
    }
    const started = await call('POST', `/trees/${treeId}/duplicate`, owner.token, { name: 'Copie', withMedia: true })
    expect(await finished(treeId, started.body.copyId, owner.token)).toMatchObject({ status: 'failed', error: 'tree_not_found' })
    expect((await readdir(storage)).sort()).toEqual(entries)
    expect(await prisma.tree.count({ where: { ownerUserId: owner.id } })).toBe(trees)
  })

  it('laisse de côté un fichier absent du disque', async () => {
    const owner = await account('absent')
    const { treeId } = await dupont(owner, 'absent')
    const plage = await prisma.mediaItem.findFirstOrThrow({ where: { treeId, caption: 'La plage' } })
    const jean = await prisma.person.findFirstOrThrow({ where: { treeId, firstName: 'Jean' } })
    await rm(path.join(storage, plage.filePath))
    await rm(path.join(storage, jean.avatarPath!))
    const rows = await rowsOf((await duplicate(treeId, owner.token)).id)
    expect(rows.media.map((m) => m.caption).sort()).toEqual(['Le film', 'On verra bien demain.'])
    expect(rows.tags).toEqual([])
    expect(rows.persons.every((p) => p.avatarPath === null)).toBe(true)
  })

  it('un double clic ne fait qu’une copie, et une seule copie tourne à la fois', async () => {
    const owner = await account('double')
    const other = await account('double-autre')
    const { treeId } = await dupont(owner, 'double')
    const elsewhere = await newTree(other.token, 'Famille Durand', 'double-autre')
    let release = () => {}
    const gate = new Promise<void>((resolve) => { release = resolve })
    disk.onCopy = () => gate
    const body = { name: 'Copie', withMedia: true }
    const clicks = await Promise.all([1, 2, 3].map(() => call('POST', `/trees/${treeId}/duplicate`, owner.token, body)))
    expect(clicks.map((c) => c.status)).toEqual([202, 202, 202])
    expect(new Set(clicks.map((c) => c.body.copyId)).size).toBe(1)
    expect(await call('POST', `/trees/${elsewhere}/duplicate`, other.token, body)).toMatchObject({ status: 429, body: { error: 'duplication_busy' } })
    release()
    expect((await finished(treeId, clicks[0]!.body.copyId, owner.token)).status).toBe('done')
    expect(await prisma.tree.count({ where: { ownerUserId: owner.id } })).toBe(2)

    const key = { 'idempotency-key': `cle-de-copie-${run}-0001` }
    const first = await call('POST', `/trees/${treeId}/duplicate`, owner.token, body, key)
    await finished(treeId, first.body.copyId, owner.token)
    expect((await call('POST', `/trees/${treeId}/duplicate`, owner.token, body, key)).body.copyId).toBe(first.body.copyId)
    expect(await prisma.tree.count({ where: { ownerUserId: owner.id } })).toBe(3)
  })

  it('balaie les restes d’une copie coupée par un arrêt du serveur', async () => {
    const owner = await account('balai')
    const logger = { error: vi.fn(), info: vi.fn(), warn: vi.fn() } as unknown as Parameters<typeof lib.sweepUnfinishedCopies>[2]
    const [lost, recent] = [lib.newId(), lib.newId()]
    const kept = await newTree(owner.token, 'Famille Durand', 'balai')
    const done = lib.newId()
    await prisma.tree.create({ data: { id: done, ownerUserId: owner.id, name: 'Finie', slug: `finie-${run}` } })
    const old = new Date(Date.now() - 3 * 60 * 60 * 1000)
    for (const id of [lost, recent, done, kept]) {
      await mkdir(path.join(storage, id), { recursive: true })
      await writeFile(path.join(storage, id, 'a.jpg'), photo)
    }
    for (const id of [lost, recent, done]) await writeFile(path.join(storage, `.copie-${id}`), '')
    for (const id of [lost, done]) await utimes(path.join(storage, `.copie-${id}`), old, old)

    expect(await lib.sweepUnfinishedCopies(prisma, storage, logger)).toBe(1)
    const names = await readdir(storage)
    expect(names).not.toContain(lost)
    expect(names).not.toContain(`.copie-${lost}`)
    expect(names).not.toContain(`.copie-${done}`)
    expect(names).toEqual(expect.arrayContaining([recent, `.copie-${recent}`, done, kept]))
    expect((await stat(path.join(storage, done, 'a.jpg'))).size).toBe(photo.length)
    await rm(path.join(storage, `.copie-${recent}`))
  })

  it('copie 3 000 personnes en gardant leur ordre et leur silhouette', async () => {
    const owner = await account('grand')
    const treeId = await newTree(owner.token, 'Grande famille Dupont', 'grand')
    const createdAt = new Date()
    const ids = Array.from({ length: 3000 }, () => lib.newId())
    await prisma.person.createMany({ data: ids.map((id, i) => ({ id, treeId, firstName: `P${i}`, lastName: 'Dupont', createdAt, sex: ['male', 'female', null][i % 3] })) })
    await prisma.parentChildLink.createMany({ data: ids.slice(1).map((childPersonId, i) => ({ treeId, parentPersonId: ids[Math.floor(i / 3)]!, childPersonId })) })
    const start = Date.now()
    const started = await call('POST', `/trees/${treeId}/duplicate`, owner.token, { name: 'Copie', withMedia: true })
    const answered = Date.now() - start
    expect(answered).toBeLessThan(5000)
    const state = await finished(treeId, started.body.copyId, owner.token)
    expect(state.status).toBe('done')
    const order = { orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }] }
    const [from, to] = await Promise.all([treeId, state.tree.id as string].map((id) => prisma.person.findMany({ where: { treeId: id }, ...order })))
    expect(to!.map((p) => p.firstName)).toEqual(from!.map((p) => p.firstName))
    expect(to!.every((p, i) => lib.sameLook(p.id, from![i]!.id, p.sex))).toBe(true)
    expect(await prisma.parentChildLink.count({ where: { treeId: state.tree.id } })).toBe(2999)
  }, 60_000)
})
