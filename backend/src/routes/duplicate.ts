import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'

import { isProvisional } from '../lib/provisional-account.js'
import { rateLimitKey } from '../lib/rate-limit-key.js'
import {
  closeDuplicationJob,
  DuplicationError,
  executeDuplication,
  findDuplicationJob,
  openDuplicationJob,
  planDuplication,
  runningDuplication,
  type DuplicationJob,
} from '../lib/tree-duplication.js'
import { withTreeVisual } from '../lib/tree-visual.js'
import { getStorageRoot, storageRefusal } from './media.js'
import { MAX_TREES_PER_ACCOUNT } from './trees.js'

const paramsSchema = z.object({ id: z.string().min(1) })
const statusParamsSchema = paramsSchema.extend({ copyId: z.string().min(1).max(64) })
const bodySchema = z.object({
  name: z.string().trim().min(2).max(120),
  withMedia: z.boolean(),
})

const progress = (job: DuplicationJob) => ({
  copyId: job.copyId,
  status: job.status,
  progress: job.totalBytes > 0 ? Math.min(1, job.copiedBytes / job.totalBytes) : null,
})

export const duplicateRoutes: FastifyPluginAsync = async (app) => {
  // La copie continue après la réponse : nginx coupe une requête au bout de 30 secondes
  app.post('/trees/:id/duplicate', {
    config: {
      rateLimit: {
        max: 10,
        timeWindow: '1 hour',
        hook: 'preHandler',
        keyGenerator: (request) => (request.actor?.kind === 'user' ? `user:${request.actor.userId}` : rateLimitKey(request.ip)),
      },
    },
  }, async (request, reply) => {
    const actor = request.actor
    if (!actor) return reply.code(401).send({ error: 'authentication_required' })
    const params = paramsSchema.safeParse(request.params)
    if (!params.success) return reply.code(400).send({ error: 'invalid_tree_id' })
    if (actor.kind !== 'user') return reply.code(403).send({ error: 'forbidden' })
    const body = bodySchema.safeParse(request.body)
    if (!body.success) return reply.code(400).send({ error: 'invalid_payload', details: body.error.flatten() })

    const sourceTreeId = params.data.id
    const { userId } = actor
    const membership = await app.prisma.treeMembership.findUnique({
      where: { treeId_userId: { treeId: sourceTreeId, userId } },
      select: { role: true, user: { select: { email: true } }, tree: { select: { deletedAt: true } } },
    })
    if (!membership || membership.role !== 'owner' || membership.tree.deletedAt) return reply.code(403).send({ error: 'forbidden' })
    if (isProvisional(membership.user)) return reply.code(403).send({ error: 'keep_required' })

    const ownedTrees = await app.prisma.treeMembership.count({ where: { userId, role: 'owner', tree: { deletedAt: null } } })

    const running = runningDuplication(sourceTreeId)
    if (running) return reply.code(202).send(progress(running))
    if (ownedTrees >= MAX_TREES_PER_ACCOUNT) return reply.code(403).send({ error: 'tree_limit_reached' })
    if (runningDuplication()) return reply.code(429).send({ error: 'duplication_busy' })

    const job = openDuplicationJob({ sourceTreeId, userId, ...body.data })
    const storageRoot = getStorageRoot()
    let plan
    try {
      plan = await planDuplication(app.prisma, job, storageRoot)
      const refused = plan.totalBytes > 0 ? await storageRefusal(app, job.copyId, plan.totalBytes, false) : null
      if (refused) {
        closeDuplicationJob(job, refused.error)
        return reply.code(refused.status).send({ error: refused.error })
      }
    } catch (error) {
      closeDuplicationJob(job, error instanceof DuplicationError ? error.code : 'duplication_failed')
      if (error instanceof DuplicationError) return reply.code(404).send({ error: error.code })
      throw error
    }

    job.totalBytes = plan.totalBytes
    void executeDuplication(app.prisma, job, plan, storageRoot, (bytes) => { job.copiedBytes += bytes })
      .then(() => closeDuplicationJob(job, null))
      .catch((error: unknown) => {
        request.log.error({ err: error, treeId: sourceTreeId }, 'Tree duplication failed')
        closeDuplicationJob(job, error instanceof DuplicationError ? error.code : 'duplication_failed')
      })
    return reply.code(202).send(progress(job))
  })

  app.get('/trees/:id/duplicate/:copyId', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (request, reply) => {
    const actor = request.actor
    if (!actor) return reply.code(401).send({ error: 'authentication_required' })
    const params = statusParamsSchema.safeParse(request.params)
    if (!params.success) return reply.code(400).send({ error: 'invalid_params' })
    if (actor.kind !== 'user') return reply.code(403).send({ error: 'forbidden' })

    const { id, copyId } = params.data
    const job = findDuplicationJob(copyId)
    if (job && (job.userId !== actor.userId || job.sourceTreeId !== id)) return reply.code(404).send({ error: 'copy_not_found' })
    if (job?.status === 'running') return reply.send(progress(job))
    if (job?.status === 'failed') return reply.send({ ...progress(job), error: job.error })

    // Après un redémarrage de l'API la copie en cours est oubliée, mais pas l'arbre qu'elle a fini d'écrire
    const membership = await app.prisma.treeMembership.findFirst({
      where: { treeId: copyId, userId: actor.userId, role: 'owner', tree: { deletedAt: null } },
      include: { tree: true },
    })
    if (!membership) return reply.code(404).send({ error: 'copy_not_found' })
    return reply.send({ copyId, status: 'done', progress: 1, tree: withTreeVisual(membership.tree) })
  })
}
