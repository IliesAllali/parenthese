import type { FastifyInstance, FastifyPluginAsync, FastifyReply } from 'fastify'
import { randomUUID } from 'node:crypto'
import { Prisma } from '../generated/prisma/client.js'
import { z } from 'zod'

import { env } from '../config/env.js'
import {
  appBaseUrl,
  finishAuthorization,
  isOidcEnabled,
  safeReturnTo,
  startAuthorization,
  type OidcIdentity,
  type OidcPending,
} from '../lib/oidc.js'
import { confirmsWithPassword } from '../lib/auth.js'
import { adoptProvisionalAccount } from '../lib/provisional-account.js'
import { createAccountIfAllowed } from '../lib/registration.js'
import { claimInvitationsForVerifiedEmail, hasPendingInvitationForEmail } from '../lib/tree-invitations.js'
import { clearProvisionalCookie, signUserSession } from '../lib/user-session.js'
import type { OidcClaimJwtPayload } from '../types/auth.js'

// Parcours : /auth/oidc/start pose un cookie signé (state, nonce, vérificateur PKCE) et part chez le fournisseur ;
// /auth/oidc/callback vérifie tout, trouve ou crée le compte, et renvoie vers l'app avec un jeton de passage dans le
// fragment (#oidc=…, jamais envoyé à un serveur ni écrit dans un journal) ; l'app l'échange une seule fois contre
// une session sur /auth/oidc/exchange. Le cookie lie le retour au navigateur qui a commencé la connexion.

const PENDING_COOKIE = 'parenthese_oidc'
const PENDING_MAX_AGE_S = 10 * 60
const HANDOFF_TTL_S = 60

type HandoffPayload = { kind: 'oidc_handoff'; sub: string; jti: string; exp?: number }

// Jetons à usage unique déjà servis, jusqu'à leur expiration (une seule instance de l'API, comme les sessions révoquées)
function consumeOnce(used: Map<string, number>, jti: string, expSeconds: number): boolean {
  const now = Date.now()
  for (const [key, expiresAt] of used) {
    if (expiresAt < now) used.delete(key)
  }
  if (used.has(jti)) return false
  used.set(jti, expSeconds * 1000)
  return true
}
const usedHandoffs = new Map<string, number>()

const pendingSchema = z.object({
  state: z.string().min(1),
  nonce: z.string().min(1),
  codeVerifier: z.string().min(43),
  returnTo: z.string(),
  linkUserId: z.string().min(1).optional(),
})

// Rattacher une identité du fournisseur à un compte à mot de passe. Le compte connecté demande un ticket (court, à
// usage unique), le départ OIDC le porte, et le retour relie l'identité à ce compte. La personne prouve les deux :
// son mot de passe (session) et son compte chez le fournisseur. C'est le chemin pour passer une instance en
// PASSWORD_LOGIN=false sans enfermer dehors les comptes à mot de passe : le rattachement automatique par email reste
// refusé pour eux (resolveAccount), parce que l'inscription par mot de passe ne vérifie pas l'adresse.
const LINK_TICKET_TTL_S = 120
type LinkTicketPayload = { kind: 'oidc_link'; sub: string; jti: string; exp?: number }
const usedLinkTickets = new Map<string, number>()

const CLAIM_TTL_S = 10 * 60
type ClaimPayload = OidcClaimJwtPayload & { exp?: number }
const usedClaims = new Map<string, number>()

type LinkResult = { userId: string } | { error: 'oidc_identity_taken' | 'oidc_failed' }

async function linkIdentity(app: FastifyInstance, userId: string, identity: OidcIdentity): Promise<LinkResult> {
  const user = await app.prisma.user.findUnique({ where: { id: userId }, select: { id: true } })
  if (!user) return { error: 'oidc_failed' }
  const linked = await app.prisma.userIdentity.findUnique({
    where: { issuer_subject: { issuer: identity.issuer, subject: identity.subject } },
    select: { userId: true },
  })
  // Déjà reliée à ce compte : rien à faire. Reliée à un autre : jamais déplacée d'un compte à l'autre
  if (linked) return linked.userId === userId ? { userId } : { error: 'oidc_identity_taken' }
  await app.prisma.userIdentity.create({ data: { userId, issuer: identity.issuer, subject: identity.subject } })
  return { userId }
}

const exchangeSchema = z.object({
  code: z.string().min(1).max(4096),
})

type AccountResult = { userId: string } | { claimUserId: string } | { error: 'registration_closed' | 'oidc_email_missing' | 'oidc_email_unverified' | 'oidc_email_taken' }

// Compte relié à cette identité ; sinon le compte qui a cet email, si le fournisseur le garantit ; sinon un compte
// neuf, seulement si l'instance en accepte (ALLOW_REGISTRATION, ou instance encore vide).
// provisionalUserId : la connexion part d'un arbre provisoire (#251). Un compte retrouvé reprend ses arbres ; sinon
// le compte provisoire devient le compte, avec l'email et le prénom du fournisseur, sans rien d'autre.
async function resolveAccount(app: FastifyInstance, identity: OidcIdentity, provisionalUserId?: string): Promise<AccountResult> {
  const found = await findAccount(app, identity)
  if (found && provisionalUserId && 'claimUserId' in found) return { error: 'oidc_email_taken' }
  if (found && provisionalUserId && 'userId' in found) {
    await adoptProvisionalAccount(app.prisma, provisionalUserId, found.userId)
  }
  if (found) return found

  if (provisionalUserId) {
    const provisional = await app.prisma.user.findUnique({ where: { id: provisionalUserId }, select: { email: true, firstName: true } })
    // Déjà gardé par une autre requête : l'identité trouvera ce compte au prochain passage
    if (!provisional || provisional.email !== null) return { error: 'oidc_email_taken' }
    await app.prisma.user.update({
      where: { id: provisionalUserId },
      data: {
        email: identity.email as string,
        firstName: provisional.firstName ?? identity.firstName,
        identities: { create: { issuer: identity.issuer, subject: identity.subject } },
      },
    })
    return { userId: provisionalUserId }
  }

  // Une invitation à co-gérer un arbre ouvre un compte même inscription fermée, si le fournisseur garantit l'adresse
  const created = await createAccountIfAllowed(app.prisma, (tx) => tx.user.create({
    data: {
      email: identity.email as string,
      firstName: identity.firstName,
      passwordHash: null,
      identities: { create: { issuer: identity.issuer, subject: identity.subject } },
    },
    select: { id: true },
  }), { invited: identity.emailVerified && await hasPendingInvitationForEmail(app.prisma, identity.email as string) })
  return created ? { userId: created.id } : { error: 'registration_closed' }
}

// Le compte qui existe déjà pour cette identité, une erreur si l'identité ne peut pas en ouvrir, ou null s'il faut en
// créer un (l'email est alors présent, et vérifié si l'instance le demande)
async function findAccount(app: FastifyInstance, identity: OidcIdentity): Promise<AccountResult | null> {
  const linked = await app.prisma.userIdentity.findUnique({
    where: { issuer_subject: { issuer: identity.issuer, subject: identity.subject } },
    select: { userId: true },
  })
  if (linked) return { userId: linked.userId }

  if (!identity.email) return { error: 'oidc_email_missing' }
  if (env.OIDC_REQUIRE_VERIFIED_EMAIL && !identity.emailVerified) return { error: 'oidc_email_unverified' }

  const existing = await app.prisma.user.findUnique({
    where: { email: identity.email },
    select: { id: true, passwordHash: true, identities: { select: { id: true }, take: 1 } },
  })
  if (existing) {
    // Relier un compte existant demande toujours un email vérifié, même avec OIDC_REQUIRE_VERIFIED_EMAIL=false :
    // sinon quiconque déclare l'adresse d'un autre chez le fournisseur prendrait son compte
    if (!identity.emailVerified) return { error: 'oidc_email_unverified' }
    // Un compte à mot de passe n'est relié qu'après « C'est bien votre compte ? » (/claim), qui retire le mot de passe :
    // l'inscription ne vérifie pas l'adresse, un tiers a pu créer ce compte avec l'email de la victime
    if (existing.passwordHash) return existing.identities?.length ? { error: 'oidc_email_taken' } : { claimUserId: existing.id }
    // Un compte déjà relié à une autre identité (un autre sujet) n'est jamais repris par un nouveau sujet qui
    // présente le même email : le fournisseur a pu réattribuer l'adresse. Le compte reste à celui qui l'a relié.
    if (existing.identities?.length) return { error: 'oidc_email_taken' }

    await app.prisma.userIdentity.create({
      data: { userId: existing.id, issuer: identity.issuer, subject: identity.subject },
    })
    return { userId: existing.id }
  }

  return null
}

function readClaim(app: FastifyInstance, code: string): ClaimPayload | null {
  let payload: ClaimPayload
  try {
    payload = app.jwt.verify<ClaimPayload>(code)
  } catch {
    return null
  }
  return payload.kind === 'oidc_claim' && typeof payload.exp === 'number' ? payload : null
}

async function claimableAccount(app: FastifyInstance, claim: ClaimPayload) {
  const user = await app.prisma.user.findUnique({
    where: { id: claim.sub },
    select: { id: true, email: true, firstName: true, passwordHash: true, lastOpenedTreeId: true, identities: { select: { id: true }, take: 1 } },
  })
  if (!user?.passwordHash || user.email !== claim.email || user.identities.length) return null
  return user
}

function redirectToApp(reply: FastifyReply, returnTo: string, fragment: string) {
  reply.clearCookie(PENDING_COOKIE, { path: '/' })
  return reply.redirect(`${appBaseUrl()}${returnTo}#${fragment}`, 302)
}

export const oidcRoutes: FastifyPluginAsync = async (app) => {
  if (!isOidcEnabled()) return

  const secureCookie = new URL(env.OIDC_REDIRECT_URI).protocol === 'https:'

  app.get(
    '/start',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const query = (request.query as Record<string, unknown> | undefined) ?? {}
      // Ticket de rattachement : vérifié et consommé ici, le compte voyage dans le cookie signé
      let linkUserId: string | undefined
      if (typeof query.link === 'string') {
        let ticket: LinkTicketPayload | null = null
        try { ticket = app.jwt.verify<LinkTicketPayload>(query.link) } catch { ticket = null }
        if (!ticket || ticket.kind !== 'oidc_link' || typeof ticket.exp !== 'number' || !consumeOnce(usedLinkTickets, ticket.jti, ticket.exp)) {
          return redirectToApp(reply, '/', 'oidc_error=oidc_link_expired')
        }
        linkUserId = ticket.sub
      }
      const returnTo = linkUserId ? '/' : safeReturnTo(query.returnTo)
      let start: Awaited<ReturnType<typeof startAuthorization>>
      try {
        start = await startAuthorization(returnTo)
      } catch (error) {
        request.log.error({ err: error }, 'OIDC discovery failed')
        return redirectToApp(reply, returnTo, 'oidc_error=oidc_unavailable')
      }

      reply.setCookie(PENDING_COOKIE, JSON.stringify(linkUserId ? { ...start.pending, linkUserId } : start.pending), {
        path: '/',
        httpOnly: true,
        sameSite: 'lax', // envoyé au retour du fournisseur, qui est une navigation de premier niveau
        secure: secureCookie,
        signed: true,
        maxAge: PENDING_MAX_AGE_S,
      })
      return reply.redirect(start.url.href, 302)
    },
  )

  app.get(
    '/callback',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const raw = request.cookies[PENDING_COOKIE]
      const unsigned = raw ? request.unsignCookie(raw) : null
      let pending: OidcPending | null = null
      if (unsigned?.valid && unsigned.value) {
        try {
          const parsed = pendingSchema.safeParse(JSON.parse(unsigned.value))
          pending = parsed.success ? parsed.data : null
        } catch {
          pending = null
        }
      }
      if (!pending) {
        // Pas de connexion commencée dans ce navigateur (cookie absent, expiré ou modifié)
        return redirectToApp(reply, '/', 'oidc_error=oidc_failed')
      }

      const returnTo = safeReturnTo(pending.returnTo)
      const query = request.url.includes('?') ? request.url.slice(request.url.indexOf('?')) : ''

      let identity: OidcIdentity
      try {
        identity = await finishAuthorization(query, pending)
      } catch (error) {
        // Refus chez le fournisseur, state ou nonce faux, ID token invalide (signature, émetteur, audience, date)
        request.log.warn({ err: error }, 'OIDC callback rejected')
        return redirectToApp(reply, returnTo, 'oidc_error=oidc_failed')
      }

      // Départ d'un arbre provisoire (« Gardez votre arbre ») : le ticket désigne un compte sans email, qui devient le
      // compte ou rejoint celui de cette identité. Sinon le ticket relie le fournisseur à un compte à mot de passe.
      const linkUserId = pending.linkUserId
      const provisional = linkUserId
        ? (await app.prisma.user.findUnique({ where: { id: linkUserId }, select: { email: true } }))?.email === null
        : false
      const settle = () => !linkUserId
        ? resolveAccount(app, identity)
        : provisional ? resolveAccount(app, identity, linkUserId) : linkIdentity(app, linkUserId, identity)

      let result: AccountResult | LinkResult
      try {
        result = await settle()
      } catch (error) {
        // Deux retours simultanés pour la même identité : le second retrouve le lien créé par le premier
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          result = await settle()
        } else {
          throw error
        }
      }
      if ('error' in result) {
        return redirectToApp(reply, returnTo, `oidc_error=${result.error}`)
      }
      if ('claimUserId' in result) {
        const claim = app.jwt.sign(
          { kind: 'oidc_claim', sub: result.claimUserId, issuer: identity.issuer, subject: identity.subject, email: identity.email as string, jti: randomUUID() },
          { expiresIn: `${CLAIM_TTL_S}s` },
        )
        return redirectToApp(reply, returnTo, `oidc_claim=${encodeURIComponent(claim)}`)
      }
      // Invitations à co-gérer un arbre : acceptées sans le lien, l'adresse étant garantie par le fournisseur (et
      // devant être celle du compte, voir claimInvitationsForVerifiedEmail)
      if (identity.email && identity.emailVerified) {
        await claimInvitationsForVerifiedEmail(app.prisma, result.userId, identity.email)
      }

      // L'arbre provisoire est gardé (ou a rejoint un compte) : son cookie de session ne sert plus
      if (provisional) clearProvisionalCookie(request, reply)

      const handoff = app.jwt.sign(
        { kind: 'oidc_handoff', sub: result.userId, jti: randomUUID() },
        { expiresIn: `${HANDOFF_TTL_S}s` },
      )
      return redirectToApp(reply, returnTo, `oidc=${encodeURIComponent(handoff)}`)
    },
  )

  // Ticket de rattachement pour le compte connecté (session par en-tête) : la navigation vers /start ne peut pas
  // porter l'en-tête, le ticket le remplace, deux minutes et une seule fois
  app.post(
    '/link',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      if (!request.actor || request.actor.kind !== 'user') {
        return reply.code(401).send({ error: 'authentication_required' })
      }
      const ticket = app.jwt.sign(
        { kind: 'oidc_link', sub: request.actor.userId, jti: randomUUID() },
        { expiresIn: `${LINK_TICKET_TTL_S}s` },
      )
      return reply.send({ ticket })
    },
  )

  app.post(
    '/exchange',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const parsed = exchangeSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.code(400).send({ error: 'invalid_payload' })
      }

      let payload: HandoffPayload
      try {
        payload = app.jwt.verify<HandoffPayload>(parsed.data.code)
      } catch {
        return reply.code(401).send({ error: 'invalid_handoff' })
      }
      if (payload.kind !== 'oidc_handoff' || typeof payload.exp !== 'number' || !consumeOnce(usedHandoffs, payload.jti, payload.exp)) {
        return reply.code(401).send({ error: 'invalid_handoff' })
      }

      const user = await app.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, email: true, firstName: true, passwordHash: true },
      })
      if (!user) {
        return reply.code(401).send({ error: 'invalid_handoff' })
      }

      return reply.send({
        token: signUserSession(app, user),
        user: { id: user.id, email: user.email, firstName: user.firstName, hasPassword: confirmsWithPassword(user.passwordHash) },
      })
    },
  )

  app.post(
    '/claim/preview',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const parsed = exchangeSchema.safeParse(request.body)
      const claim = parsed.success ? readClaim(app, parsed.data.code) : null
      const user = claim && !usedClaims.has(claim.jti) ? await claimableAccount(app, claim) : null
      if (!user) return reply.code(401).send({ error: 'invalid_claim' })

      const trees = await app.prisma.tree.findMany({
        where: { ownerUserId: user.id, deletedAt: null },
        orderBy: { updatedAt: 'desc' },
        select: { id: true, name: true, icon: true, _count: { select: { persons: { where: { deletedAt: null } } } } },
      })
      const tree = trees.find((entry) => entry.id === user.lastOpenedTreeId) ?? trees[0]
      return reply.send({
        email: user.email,
        tree: tree ? { name: tree.name, icon: tree.icon, people: tree._count.persons } : null,
      })
    },
  )

  app.post(
    '/claim',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const parsed = exchangeSchema.safeParse(request.body)
      const claim = parsed.success ? readClaim(app, parsed.data.code) : null
      if (!claim || !consumeOnce(usedClaims, claim.jti, claim.exp as number)) {
        return reply.code(401).send({ error: 'invalid_claim' })
      }
      const user = await claimableAccount(app, claim)
      if (!user) return reply.code(401).send({ error: 'invalid_claim' })

      // Les jetons portent un iat en secondes : la session ouverte ici, signée dans la même seconde, reste valable
      const sessionsValidAfter = new Date(Math.floor(Date.now() / 1000) * 1000)
      try {
        await app.prisma.$transaction([
          app.prisma.userIdentity.create({ data: { userId: user.id, issuer: claim.issuer, subject: claim.subject } }),
          app.prisma.user.update({ where: { id: user.id }, data: { passwordHash: null, sessionsValidAfter } }),
        ])
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          return reply.code(409).send({ error: 'oidc_identity_taken' })
        }
        throw error
      }
      await claimInvitationsForVerifiedEmail(app.prisma, user.id, claim.email)

      return reply.send({
        token: signUserSession(app, user),
        user: { id: user.id, email: user.email, firstName: user.firstName, hasPassword: false },
      })
    },
  )
}
