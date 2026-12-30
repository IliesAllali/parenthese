import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { api, analytics } = vi.hoisted(() => ({
  api: { loginUser: vi.fn(), registerUser: vi.fn(), resetPassword: vi.fn(), exchangeOidcCode: vi.fn(), confirmOidcClaim: vi.fn(), keepProvisionalAccount: vi.fn(), fetchAccountProfile: vi.fn(), fetchLastOpenedTree: vi.fn() },
  analytics: { trackAppEvent: vi.fn(), mergeIdentity: vi.fn() },
}))

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal()),
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, vi.fn()],
}))
vi.mock('../api/authApi', async (importOriginal) => ({ ...(await importOriginal()), ...api }))
vi.mock('../api/treeApi', () => ({ listTrees: async () => ({ trees: [] }) }))
vi.mock('../utils/analytics', async (importOriginal) => ({ ...(await importOriginal()), ...analytics }))

const store = new Map()
vi.stubGlobal('localStorage', {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => { store.set(key, String(value)) },
  removeItem: (key) => { store.delete(key) },
})

const { useAuth } = await import('./useAuth.js')

const startedTree = () => {
  store.set('user_auth_token', 'session-provisoire')
  store.set('user_auth_profile', JSON.stringify({ id: 'p1', email: null, provisional: true }))
}
const events = (name) => analytics.trackAppEvent.mock.calls.filter(([event]) => event === name).map(([, props]) => props)

beforeEach(() => {
  store.clear()
  vi.clearAllMocks()
  api.fetchAccountProfile.mockResolvedValue(null)
  api.fetchLastOpenedTree.mockResolvedValue(null)
})

describe('erreurs de connexion', () => {
  it('clearAccountErrors vide l’erreur du formulaire et celle du fournisseur', () => {
    const auth = useAuth()
    auth.clearAccountErrors()
    expect(auth.setAccountError).toHaveBeenCalledWith('')
    expect(auth.setProviderError).toHaveBeenCalledWith('')
  })

  it('l’app ne vide plus l’erreur du formulaire seule', () => {
    const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8')
    expect(app).not.toMatch(/setAccountError\(''\)/)
    expect(app).toContain('auth.clearAccountErrors()')
  })
})

describe('l’arbre commencé sans compte suit le compte', () => {
  const account = { id: 'c1', email: 'camille@example.test', provisional: false }
  const doors = [
    ['connexion', api.loginUser, (auth) => auth.handleLogin('camille@example.test', 'mot-de-passe')],
    ['création', api.registerUser, (auth) => auth.handleRegister('Camille', 'camille@example.test', 'mot-de-passe')],
    ['nouveau mot de passe', api.resetPassword, (auth) => auth.handlePasswordReset('jeton-du-mail', 'mot-de-passe')],
  ]

  it.each(doors)('%s : la session de l’arbre part avec la demande', async (_name, request, run) => {
    startedTree()
    request.mockResolvedValue({ token: 'session-compte', user: account, treeKept: true })
    expect(await run(useAuth())).toBeTruthy()
    expect(request.mock.calls[0].at(-1)).toBe('session-provisoire')
    expect(events('account_kept')).toHaveLength(1)
    expect(analytics.mergeIdentity).toHaveBeenCalledWith('p1', 'c1')
    expect(store.get('user_auth_token')).toBe('session-compte')
  })

  it.each(doors)('%s : sans arbre commencé, aucune session n’est jointe', async (_name, request, run) => {
    store.set('user_auth_token', 'autre-session')
    store.set('user_auth_profile', JSON.stringify({ id: 'c0', email: 'autre@example.test' }))
    request.mockResolvedValue({ token: 'session-compte', user: account, treeKept: false })
    await run(useAuth())
    expect(request.mock.calls[0].at(-1)).toBe('')
    expect(events('account_kept')).toHaveLength(0)
  })

  it.each([...doors, ['fournisseur', api.exchangeOidcCode, (auth) => auth.handleOidcExchange('code')], ['confirmation du compte', api.confirmOidcClaim, (auth) => auth.handleOidcClaim('code')]])(
    '%s : account_kept ne compte pas un arbre resté derrière', async (_name, request, run) => {
      startedTree()
      request.mockResolvedValue({ token: 'session-compte', user: account, treeKept: false })
      await run(useAuth())
      expect(events('account_kept')).toHaveLength(0)
      expect(analytics.mergeIdentity).not.toHaveBeenCalled()
    },
  )

  it('un compte créé n’est pas compté comme un compte retrouvé', async () => {
    startedTree()
    api.registerUser.mockResolvedValue({ token: 't', user: account, treeKept: true })
    expect(await useAuth().handleRegister('Camille', 'camille@example.test', 'mot-de-passe', undefined, { keepReason: 'share' })).toBe('kept')
    expect(events('account_kept')[0]).toMatchObject({ method: 'register', reason: 'share', joined_existing: false })
  })
})
