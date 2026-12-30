import { afterEach, describe, expect, it, vi } from 'vitest'

async function embedOn(search) {
  const open = vi.fn()
  const href = `https://app.parenthese.io/${search}`
  vi.stubGlobal('window', { location: { href, search }, history: { state: null, replaceState: () => {} }, open })
  vi.stubGlobal('document', { referrer: '' })
  const { rememberSource } = await import('./analytics.js')
  rememberSource()
  return { open, ...(await import('./embed.js')) }
}

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

describe('compte demandé depuis la démo intégrée', () => {
  it('ouvre la connexion dans un nouvel onglet, avec la source et la langue', async () => {
    const { open, openAccountTab } = await embedOn('?embed&source=landing&lang=en')
    expect(openAccountTab('login')).toBe(true)
    expect(open).toHaveBeenCalledExactlyOnceWith('/?account=login&source=landing&lang=en', '_blank', 'noopener')
  })

  it('ouvre la création dans un nouvel onglet, la démo comme source par défaut', async () => {
    const { open, openAccountTab } = await embedOn('?embed')
    expect(openAccountTab('register')).toBe(true)
    expect(open).toHaveBeenCalledExactlyOnceWith('/?account=register&source=demo', '_blank', 'noopener')
  })

  it('garde l’identifiant de visite reçu du site', async () => {
    const { accountTabUrl } = await embedOn('?embed&source=landing&ph=0193a1b2-c3d4&phs=0193a1b2-c3d5&ref=google')
    expect(accountTabUrl('login')).toBe('/?account=login&source=landing&ph=0193a1b2-c3d4&phs=0193a1b2-c3d5&ref=google')
  })

  it('laisse ?demo et l’app ouvrir le compte sur place', async () => {
    for (const search of ['?demo', '?source=landing', '']) {
      const { open, openAccountTab } = await embedOn(search)
      expect(openAccountTab('login')).toBe(false)
      expect(open).not.toHaveBeenCalled()
      vi.resetModules()
    }
  })
})
