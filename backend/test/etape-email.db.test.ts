import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const TEST_DB = process.env.TEST_DATABASE_URL
const ISSUER = 'https://accounts.google.com'
const PASSWORD = 'mot-de-passe-solide'
const run = Date.now().toString(36)
const mail = (name: string) => `${name}-${run}@example.test`

let app: FastifyInstance
let env: { ALLOW_REGISTRATION: boolean; PASSWORD_LOGIN: boolean; OIDC_ISSUER: string }
let prisma: typeof import('../src/lib/prisma.js')['prisma']
let lookups: typeof import('../src/lib/email-lookups.js')

async function call(url: string, payload: unknown, { ip = '203.0.113.10', forwarded, token }: { ip?: string; forwarded?: string; token?: string } = {}) {
  const res = await app.inject({
    method: 'POST',
    url,
    payload: payload as Record<string, unknown>,
    remoteAddress: ip,
    headers: { ...(forwarded ? { 'x-forwarded-for': forwarded } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
  })
  return { status: res.statusCode, body: res.json(), retryAfter: Number(res.headers['retry-after']) }
}
const ask = (email: string, options = {}) => call('/auth/email', { email }, options)

describe.skipIf(!TEST_DB)('étape email, vraie base', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test'
    process.env.DATABASE_URL = TEST_DB
    process.env.JWT_SECRET = 'test-secret-with-sufficient-length'
    process.env.CORS_ORIGIN = 'http://localhost:5173'
    process.env.OIDC_ISSUER = ISSUER
    process.env.OIDC_CLIENT_ID = 'parenthese'
    process.env.OIDC_CLIENT_SECRET = 'secret'
    process.env.OIDC_REDIRECT_URI = 'https://arbre.example.test/api/auth/oidc/callback'
    process.env.OIDC_PROVIDER_NAME = 'Google'
    ;({ env } = await import('../src/config/env.js'))
    ;({ prisma } = await import('../src/lib/prisma.js'))
    lookups = await import('../src/lib/email-lookups.js')
    const { createApp } = await import('../src/app.js')
    app = createApp()
    await prisma.user.create({ data: { email: mail('connue'), firstName: 'Camille', passwordHash: 'x' } })
    await prisma.user.create({ data: { email: mail('google'), firstName: 'Lea', identities: { create: { issuer: ISSUER, subject: `g-${run}` } } } })
  }, 30_000)

  beforeEach(() => {
    lookups.forgetEmailLookups()
    env.ALLOW_REGISTRATION = true
    env.PASSWORD_LOGIN = true
    env.OIDC_ISSUER = ISSUER
    vi.useRealTimers()
  })

  afterAll(async () => { await app?.close() })

  it('répond la suite et rien d’autre', async () => {
    expect((await ask(mail('connue'))).body).toEqual({ next: 'password' })
    expect((await ask(` ${mail('connue').toUpperCase()} `)).body).toEqual({ next: 'password' })
    expect((await ask(mail('google'))).body).toEqual({ next: 'provider' })
    expect((await ask(mail('inconnue'))).body).toEqual({ next: 'new' })
    expect((await ask('camille@exemple')).status).toBe(400)
  })

  it('un compte sans mot de passe sur une instance sans fournisseur passe par « Mot de passe oublié »', async () => {
    env.OIDC_ISSUER = ''
    expect((await ask(mail('google'))).body).toEqual({ next: 'password' })
  })

  it('mot de passe coupé : l’étape n’existe pas ; inscriptions fermées : elle répond pareil', async () => {
    env.ALLOW_REGISTRATION = false
    expect((await ask(mail('connue'))).body).toEqual({ next: 'password' })
    expect((await ask(mail('inconnue'))).body).toEqual({ next: 'new' })
    env.PASSWORD_LOGIN = false
    expect(await ask(mail('connue'))).toMatchObject({ status: 403, body: { error: 'password_login_disabled' } })
  })

  it('la onzième adresse différente attend, une adresse déjà tapée passe toujours', async () => {
    for (let i = 0; i < 10; i += 1) expect((await ask(mail(`releve${i}`))).status).toBe(200)
    const refused = await ask(mail('connue'))
    expect(refused).toMatchObject({ status: 429, body: { error: 'too_many_emails' } })
    expect(refused.retryAfter).toBeGreaterThan(14 * 60)
    expect(refused.retryAfter).toBeLessThanOrEqual(15 * 60)
    for (let i = 0; i < 5; i += 1) expect((await ask(mail('releve3'))).status).toBe(200)
    expect((await ask(mail('connue'), { ip: '203.0.113.11' })).status).toBe(200)
  })

  it('les adresses se libèrent après un quart d’heure', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    for (let i = 0; i < 10; i += 1) await ask(mail(`attente${i}`))
    expect((await ask(mail('connue'))).status).toBe(429)
    vi.setSystemTime(Date.now() + lookups.EMAIL_LOOKUP_WINDOW_MS)
    expect((await ask(mail('connue'))).status).toBe(200)
  })

  it('l’inscription et « Gardez votre arbre » partagent la même limite, sans compter deux fois une adresse', async () => {
    const started = await call('/auth/provisional', { firstName: 'Paul' }, { ip: '203.0.113.99' })
    for (let i = 0; i < 9; i += 1) await ask(mail(`famille${i}`))
    expect((await call('/auth/register', { email: mail('famille0'), password: PASSWORD })).status).toBe(201)
    expect((await call('/auth/register', { email: mail('connue'), password: PASSWORD })).status).toBe(409)
    expect((await call('/auth/register', { email: mail('google'), password: PASSWORD })).status).toBe(429)
    expect((await call('/auth/keep', { email: mail('google'), password: PASSWORD }, { token: started.body.token })).status).toBe(429)
    expect((await call('/auth/keep', { email: mail('famille1'), password: PASSWORD }, { token: started.body.token })).status).toBe(200)
  })

  it('une famille de dix sur la même connexion crée ses dix comptes', async () => {
    for (let i = 0; i < 10; i += 1) {
      expect((await ask(mail(`cousin${i}`))).body).toEqual({ next: 'new' })
      expect((await call('/auth/register', { email: mail(`cousin${i}`), password: PASSWORD })).status).toBe(201)
    }
  }, 20_000)

  it('derrière le proxy, chaque visiteur a sa limite ; une adresse écrite par le client ne compte pas', async () => {
    for (let i = 0; i < 10; i += 1) await ask(mail(`proxy${i}`), { ip: '127.0.0.1', forwarded: '198.51.100.1' })
    expect((await ask(mail('connue'), { ip: '127.0.0.1', forwarded: '198.51.100.1' })).status).toBe(429)
    expect((await ask(mail('connue'), { ip: '127.0.0.1', forwarded: '10.0.0.7, 198.51.100.1' })).status).toBe(429)
    expect((await ask(mail('connue'), { ip: '127.0.0.1', forwarded: '198.51.100.2' })).status).toBe(200)

    for (let i = 0; i < 10; i += 1) await ask(mail(`direct${i}`), { ip: '198.51.100.9', forwarded: `192.0.2.${i}` })
    expect((await ask(mail('connue'), { ip: '198.51.100.9', forwarded: '192.0.2.200' })).status).toBe(429)
  })

  it('un bloc IPv6 /64 compte pour une connexion', async () => {
    for (let i = 0; i < 10; i += 1) await ask(mail(`v6${i}`), { ip: `2001:db8:1:2::${i + 1}` })
    expect((await ask(mail('connue'), { ip: '2001:db8:1:2::ffff' })).status).toBe(429)
    expect((await ask(mail('connue'), { ip: '2001:db8:1:3::1' })).status).toBe(200)
  })

  it('« Mot de passe oublié » garde sa réponse neutre', async () => {
    const known = await call('/auth/password/forgot', { email: mail('connue') })
    const unknown = await call('/auth/password/forgot', { email: mail('inconnue') })
    expect({ status: known.status, body: known.body }).toEqual({ status: unknown.status, body: unknown.body })
  })
})
