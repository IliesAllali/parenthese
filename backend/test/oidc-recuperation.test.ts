import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const { prismaMock, oidcMock, account } = vi.hoisted(() => ({
  prismaMock: {
    revokedSession: {
      upsert: vi.fn().mockResolvedValue({}),
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), count: vi.fn() },
    userIdentity: { findUnique: vi.fn(), create: vi.fn() },
    tree: { findMany: vi.fn() },
    treeInvitation: { findFirst: vi.fn(), findMany: vi.fn() },
    $transaction: vi.fn(),
    $executeRaw: vi.fn(),
    $disconnect: vi.fn(),
  },
  oidcMock: { startAuthorization: vi.fn(), finishAuthorization: vi.fn() },
  account: { sessionsValidAfter: null as Date | null, passwordHash: 'hash' as string | null, identities: [] as { id: string }[] },
}))

vi.mock('../src/lib/prisma.js', () => ({ prisma: prismaMock }))
vi.mock('../src/lib/oidc.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/oidc.js')>()),
  ...oidcMock,
}))

const ISSUER = 'https://accounts.example.org'
const EMAIL = 'camille@example.com'
const identity = { issuer: ISSUER, subject: 'sub-1', email: EMAIL, emailVerified: true, firstName: 'Camille' }

let app: FastifyInstance

beforeAll(async () => {
  process.env.NODE_ENV = 'test'
  process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/genealogy'
  process.env.JWT_SECRET = 'test-secret-with-sufficient-length'
  process.env.CORS_ORIGIN = 'http://localhost:5173'
  process.env.OIDC_ISSUER = ISSUER
  process.env.OIDC_CLIENT_ID = 'parenthese'
  process.env.OIDC_REDIRECT_URI = 'https://arbre.example.org/auth/oidc/callback'
  process.env.OIDC_PROVIDER_NAME = 'Google'
  const { createApp } = await import('../src/app.js')
  app = createApp()
})

afterAll(async () => {
  for (const key of ['OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_REDIRECT_URI', 'OIDC_PROVIDER_NAME']) delete process.env[key]
  await app?.close()
})

const users: Record<string, { id: string; email: string; firstName: string; lastOpenedTreeId: string | null }> = {
  'user-pw': { id: 'user-pw', email: EMAIL, firstName: 'Camille', lastOpenedTreeId: 'tree-2' },
  'user-other': { id: 'user-other', email: 'autre@example.com', firstName: 'Autre', lastOpenedTreeId: null },
}

beforeEach(() => {
  vi.clearAllMocks()
  account.sessionsValidAfter = null
  account.passwordHash = 'hash'
  account.identities = []
  oidcMock.startAuthorization.mockImplementation(async (returnTo: string) => ({
    url: new URL(`${ISSUER}/authorize?state=state-1`),
    pending: { state: 'state-1', nonce: 'nonce-1', codeVerifier: 'v'.repeat(43), returnTo },
  }))
  oidcMock.finishAuthorization.mockResolvedValue(identity)
  prismaMock.userIdentity.findUnique.mockResolvedValue(null)
  prismaMock.user.findUnique.mockImplementation(async ({ where }: { where: { id?: string; email?: string } }) => {
    const user = Object.values(users).find((entry) => entry.id === where.id || entry.email === where.email)
    return user ? { ...user, passwordHash: account.passwordHash, identities: account.identities } : null
  })
  prismaMock.user.count.mockImplementation(async ({ where }: { where: { id: string; OR: [unknown, { sessionsValidAfter: { lte: Date } }] } }) => {
    if (!users[where.id]) return 0
    const issuedAt = where.OR[1].sessionsValidAfter.lte
    return account.sessionsValidAfter === null || account.sessionsValidAfter <= issuedAt ? 1 : 0
  })
  prismaMock.user.update.mockImplementation(async ({ data }: { data: { passwordHash: null; sessionsValidAfter: Date } }) => {
    account.passwordHash = data.passwordHash
    account.sessionsValidAfter = data.sessionsValidAfter
    return {}
  })
  prismaMock.userIdentity.create.mockImplementation(async () => {
    account.identities = [{ id: 'identity-1' }]
    return {}
  })
  prismaMock.tree.findMany.mockResolvedValue([
    { id: 'tree-1', name: 'Autre branche', icon: null, _count: { persons: 3 } },
    { id: 'tree-2', name: 'Famille Martin', icon: '🌳', _count: { persons: 312 } },
  ])
  prismaMock.treeInvitation.findFirst.mockResolvedValue(null)
  prismaMock.treeInvitation.findMany.mockResolvedValue([])
  prismaMock.$transaction.mockImplementation(async (ops: Promise<unknown>[]) => Promise.all(ops))
})

let visitor = 0
const nextAddress = () => `10.9.${Math.floor(++visitor / 250)}.${visitor % 250 + 1}`

async function signInWithProvider() {
  const address = nextAddress()
  const started = await app.inject({ method: 'GET', url: '/auth/oidc/start', remoteAddress: address })
  const cookie = String(started.headers['set-cookie']).split(';')[0]
  const res = await app.inject({ method: 'GET', url: '/auth/oidc/callback?code=abc&state=state-1', headers: { cookie }, remoteAddress: address })
  return new URLSearchParams(String(res.headers.location).split('#')[1] ?? '')
}

const post = (url: string, payload: unknown) => app.inject({ method: 'POST', url, payload: payload as Record<string, unknown>, remoteAddress: nextAddress() })
const me = (token: string) => app.inject({ method: 'GET', url: '/auth/me', headers: { authorization: `Bearer ${token}` }, remoteAddress: nextAddress() })

describe("« C'est bien votre compte ? » après le fournisseur", () => {
  it("montre l'adresse et le dernier arbre ouvert, sans rien changer", async () => {
    const code = (await signInWithProvider()).get('oidc_claim') as string
    const res = await post('/auth/oidc/claim/preview', { code })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ email: EMAIL, tree: { name: 'Famille Martin', icon: '🌳', people: 312 } })
    expect(prismaMock.tree.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { ownerUserId: 'user-pw', deletedAt: null } }))
    expect(prismaMock.userIdentity.create).not.toHaveBeenCalled()
    expect(prismaMock.user.update).not.toHaveBeenCalled()
  })

  it("oui : relie l'identité, retire le mot de passe et ouvre une session", async () => {
    const code = (await signInWithProvider()).get('oidc_claim') as string
    const res = await post('/auth/oidc/claim', { code })
    expect(res.statusCode).toBe(200)
    expect(res.json().user).toEqual({ id: 'user-pw', email: EMAIL, firstName: 'Camille', hasPassword: false })
    expect(prismaMock.userIdentity.create).toHaveBeenCalledWith({ data: { userId: 'user-pw', issuer: ISSUER, subject: 'sub-1' } })
    expect(prismaMock.user.update).toHaveBeenCalledWith({ where: { id: 'user-pw' }, data: { passwordHash: null, sessionsValidAfter: expect.any(Date) } })
    expect((await me(res.json().token)).statusCode).toBe(200)
  })

  it('coupe les autres sessions du compte', async () => {
    const before = app.jwt.sign({ kind: 'user', sub: 'user-pw', jti: 'ancienne', userId: 'user-pw', email: EMAIL, iat: Math.floor(Date.now() / 1000) - 60 })
    expect((await me(before)).statusCode).toBe(200)

    const code = (await signInWithProvider()).get('oidc_claim') as string
    const confirmed = await post('/auth/oidc/claim', { code })
    expect(confirmed.statusCode).toBe(200)

    expect((await me(before)).statusCode).toBe(401)
    expect((await me(confirmed.json().token)).statusCode).toBe(200)
  })

  it("refuse si le fournisseur ne dit pas l'email vérifié, sans poser la question", async () => {
    oidcMock.finishAuthorization.mockResolvedValue({ ...identity, emailVerified: false })
    const fragment = await signInWithProvider()
    expect(fragment.get('oidc_claim')).toBeNull()
    expect(fragment.get('oidc_error')).toBe('oidc_email_unverified')
    expect(prismaMock.userIdentity.create).not.toHaveBeenCalled()
  })

  it('le jeton sert une fois : rejoué, il est refusé', async () => {
    const code = (await signInWithProvider()).get('oidc_claim') as string
    expect((await post('/auth/oidc/claim', { code })).statusCode).toBe(200)
    account.passwordHash = 'hash'
    account.identities = []
    const replay = await post('/auth/oidc/claim', { code })
    expect(replay.statusCode).toBe(401)
    expect(replay.json()).toEqual({ error: 'invalid_claim' })
    expect((await post('/auth/oidc/claim/preview', { code })).statusCode).toBe(401)
    expect(prismaMock.userIdentity.create).toHaveBeenCalledTimes(1)
  })

  it("un jeton qui désigne un autre compte que celui de l'adresse prouvée est refusé", async () => {
    const forged = app.jwt.sign({ kind: 'oidc_claim', sub: 'user-other', issuer: ISSUER, subject: 'sub-1', email: EMAIL, jti: 'j-1' }, { expiresIn: '600s' })
    expect((await post('/auth/oidc/claim/preview', { code: forged })).statusCode).toBe(401)
    expect((await post('/auth/oidc/claim', { code: forged })).statusCode).toBe(401)
    expect(prismaMock.userIdentity.create).not.toHaveBeenCalled()
    expect(prismaMock.user.update).not.toHaveBeenCalled()
  })

  it("le compte se fixe dans le jeton : un identifiant envoyé par l'app est ignoré", async () => {
    const code = (await signInWithProvider()).get('oidc_claim') as string
    const res = await post('/auth/oidc/claim', { code, userId: 'user-other' })
    expect(res.json().user.id).toBe('user-pw')
    expect(prismaMock.userIdentity.create).toHaveBeenCalledWith({ data: { userId: 'user-pw', issuer: ISSUER, subject: 'sub-1' } })
  })

  it("ni une session, ni un jeton de passage, ni un faux jeton ne confirment ; le jeton de la question n'ouvre aucune session", async () => {
    const session = app.jwt.sign({ kind: 'user', sub: 'user-pw', jti: 's', userId: 'user-pw', email: EMAIL })
    const handoff = app.jwt.sign({ kind: 'oidc_handoff', sub: 'user-pw', jti: 'h' }, { expiresIn: '60s' })
    for (const code of [session, handoff, 'nimportequoi']) {
      expect((await post('/auth/oidc/claim', { code })).statusCode).toBe(401)
    }
    const code = (await signInWithProvider()).get('oidc_claim') as string
    expect((await me(code)).statusCode).toBe(401)
    expect(prismaMock.user.update).not.toHaveBeenCalled()
  })

  it('compte relié entre la question et la réponse : refusé', async () => {
    const code = (await signInWithProvider()).get('oidc_claim') as string
    account.identities = [{ id: 'identity-2' }]
    expect((await post('/auth/oidc/claim', { code })).statusCode).toBe(401)
    expect(prismaMock.user.update).not.toHaveBeenCalled()
  })
})
