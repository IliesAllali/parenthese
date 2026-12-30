import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import DuplicateTreeDialog from './DuplicateTreeDialog.jsx'
import AdminPanel from './AdminPanel.jsx'
import { duplicationErrorMessage, waitForDuplication } from '../utils/treeDuplication.js'

vi.mock('react-dom', async (importOriginal) => ({ ...(await importOriginal()), createPortal: (node) => node }))
beforeEach(() => { vi.stubGlobal('document', { body: null }) })

const clean = (html) => html.replaceAll('&#x27;', "'")
const dialog = (treeName) => clean(renderToStaticMarkup(<DuplicateTreeDialog treeId="t1" treeName={treeName} authToken="x" onClose={() => {}} onDuplicated={() => {}} />))
const refused = (status, error, extra = {}) => Object.assign(new Error(error), { status, payload: { error }, ...extra })

describe('la fenêtre « Dupliquer cet arbre »', () => {
  it('propose un nom, coche les photos et dit que les deux arbres sont séparés', () => {
    const html = dialog('Famille Dupont')
    expect(html).toContain('value="Famille Dupont (copie)"')
    expect(html).toMatch(/<input type="checkbox" checked=""\/>/)
    expect(html).toContain('Copier aussi les photos et souvenirs')
    expect(html).toContain("Ce que vous changez dans l'un ne change pas l'autre.")
    expect(html).toContain('role="status"')
    expect(html).not.toContain('role="alert"')
  })

  it('raccourcit un nom trop long pour que la copie soit acceptée', () => {
    const [, value] = dialog('D'.repeat(120)).match(/value="([^"]*)"/)
    expect(value.length).toBeLessThanOrEqual(120)
    expect(value).toMatch(/ \(copie\)$/)
  })
})

describe('le bouton des paramètres', () => {
  const panel = (props) => clean(renderToStaticMarkup(<AdminPanel visible treeId="t1" authToken="x" isAdmin onClose={() => {}} {...props} />))

  it('n est montré qu au propriétaire qui a un vrai compte', () => {
    const isShown = (props) => panel(props).includes('Dupliquer cet arbre')
    expect(isShown({ isOwner: true, onTreeDuplicated: () => {} })).toBe(true)
    expect(isShown({ isOwner: true, onTreeDuplicated: null })).toBe(false)
    expect(isShown({ isOwner: false, onTreeDuplicated: () => {} })).toBe(false)
  })
})

describe('le suivi de la copie', () => {
  const wait = () => Promise.resolve()
  const answers = (...list) => vi.fn(async () => { const next = list.shift(); if (next instanceof Error) throw next; return next })

  it('rend l arbre copié et montre l avancement', async () => {
    const onProgress = vi.fn()
    const tree = { id: 't2' }
    expect(await waitForDuplication(answers({ status: 'running', progress: 0.4 }, { status: 'done', tree }), { onProgress, wait })).toBe(tree)
    expect(onProgress).toHaveBeenCalledWith(0.4)
  })

  it('supporte une coupure passagère, puis rend la main sans perdre la copie', async () => {
    const cut = refused(0, 'network_error')
    await expect(waitForDuplication(answers(cut, refused(502, 'x'), { status: 'done', tree: { id: 't2' } }), { wait })).resolves.toEqual({ id: 't2' })
    const failure = await waitForDuplication(answers(...Array(6).fill(cut)), { wait }).catch((error) => error)
    expect(failure).toBe(cut)
    expect(failure.finished).toBeUndefined()
  })

  it('s arrête sur un échec du serveur, une copie introuvable ou une fenêtre fermée', async () => {
    const failed = await waitForDuplication(answers({ status: 'failed', error: 'storage_full' }), { wait }).catch((error) => error)
    expect(failed).toMatchObject({ finished: true, payload: { error: 'storage_full' } })
    expect(await waitForDuplication(answers(refused(404, 'copy_not_found')), { wait }).catch((error) => error)).toMatchObject({ finished: true })
    expect(await waitForDuplication(answers(), { signal: { aborted: true }, wait })).toBeNull()
  })
})

describe('les messages d erreur', () => {
  it('disent quoi faire selon la cause', () => {
    expect(duplicationErrorMessage(refused(413, 'storage_quota_exceeded'))).toContain('Décochez la case')
    expect(duplicationErrorMessage(refused(507, 'storage_full'))).toContain('manque de place')
    expect(duplicationErrorMessage(refused(403, 'tree_limit_reached'))).toContain('10 arbres')
    expect(duplicationErrorMessage(refused(429, 'duplication_busy'))).toContain('Une autre copie est en cours')
    expect(duplicationErrorMessage(refused(429, 'rate_limited', { retryAfterSeconds: 1800 }))).toContain('30 minutes')
    expect(duplicationErrorMessage(refused(0, 'network_error'))).toContain('La connexion a été coupée')
    expect(duplicationErrorMessage(refused(500, 'internal'))).toContain("La copie n'a pas abouti")
  })
})
