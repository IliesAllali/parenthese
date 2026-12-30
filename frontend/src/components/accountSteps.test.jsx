import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import AccountSteps from './AccountSteps.jsx'
import KeepTreeSheet from './KeepTreeSheet.jsx'

const noop = () => {}
const text = (element) => renderToStaticMarkup(element).replaceAll('&#x27;', "'")
const base = { title: 'Titre', onLookup: noop, onLogin: noop, onRegister: noop, initialEmail: 'camille@exemple.fr' }
const steps = (props) => text(<AccountSteps {...base} {...props} />)
const field = (html, id) => html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`))?.[0] || ''

describe('écran de compte, l’email d’abord', () => {
  it('première étape : l’email seul, pour les gestionnaires de mots de passe', () => {
    const html = steps({ hint: 'Aide' })
    expect(field(html, 'accountEmail')).toMatch(/autoComplete="username".*name="username"/i)
    expect(field(html, 'accountEmail')).not.toContain('readOnly')
    expect(html).toContain('Continuer')
    expect(html).toContain('Aide')
    expect(html).not.toContain('id="accountPassword"')
    expect(html).not.toContain('Prénom')
    expect(html).not.toContain('En créant un compte')
  })

  it('compte connu : l’adresse reste dans le formulaire, à côté du mot de passe actuel', () => {
    const html = steps({ initialStep: 'password' })
    expect(html).toContain('Bon <em>retour</em>')
    expect(field(html, 'accountEmail')).toMatch(/readOnly/i)
    expect(field(html, 'accountEmail')).toContain('value="camille@exemple.fr"')
    expect(field(html, 'accountPassword')).toMatch(/autoComplete="current-password"/i)
    expect(html).toContain('aria-label="Modifier l’email"')
    expect(html).toContain('Mot de passe oublié')
    expect(html).toContain('Se connecter')
  })

  it('adresse inconnue : un nouveau mot de passe, sans prénom', () => {
    const html = steps({ initialStep: 'new' })
    expect(html).toContain('Créez votre <em>compte</em>')
    expect(field(html, 'accountPassword')).toMatch(/autoComplete="new-password"/i)
    expect(html).toContain('8 caractères minimum.')
    expect(html).toContain('En créant un compte')
    expect(html).toContain('Créer mon compte')
    expect(html).not.toContain('Prénom')
    expect(html).not.toContain('Mot de passe oublié')
  })

  it('compte sans mot de passe : le fournisseur seul, ou où l’ouvrir quand l’application le refuse', () => {
    const html = steps({ initialStep: 'provider', oidcName: 'Google', onOidc: noop })
    expect(html).toContain('Ce compte s’ouvre avec <em>Google</em>')
    expect(html).toContain('Continuer avec Google')
    expect(html).not.toContain('id="accountPassword"')
    const blocked = steps({ initialStep: 'provider', oidcName: 'Google' })
    expect(blocked).not.toContain('Continuer avec Google')
    expect(blocked).toContain('Ouvrez Parenthèse dans votre navigateur.')
  })

  it('mauvais mot de passe : le message mène au lien, les autres erreurs restent telles quelles', () => {
    const wrong = steps({ initialStep: 'password', errorMessage: 'Email ou mot de passe incorrect.' })
    expect(wrong).toContain('Ce n’est pas le bon mot de passe.')
    expect(wrong).toContain('Recevoir un lien pour le changer')
    expect(wrong).not.toContain('Email ou mot de passe incorrect.')
    expect(field(wrong, 'accountPassword')).toContain('aria-invalid="true"')
    const late = steps({ initialStep: 'password', errorMessage: 'Trop de tentatives. Réessayez dans 12 minutes.' })
    expect(late).toContain('Trop de tentatives. Réessayez dans 12 minutes.')
    expect(late).not.toContain('Recevoir un lien')
  })

  it('un arbre commencé sans compte : chaque étape dit où il va', () => {
    const keep = (initialStep) => steps({ initialStep, keepsTree: true, oidcName: 'Google', onOidc: noop })
    expect(keep('password')).toContain('Vous avez <em>déjà un compte</em>')
    expect(keep('password')).toContain('Votre arbre va le rejoindre.')
    expect(keep('new')).toContain('Votre arbre sera gardé dans celui-ci.')
    expect(keep('provider')).toContain('Votre arbre va le rejoindre.')
    expect(steps({ initialStep: 'new' })).not.toContain('Votre arbre')
  })

  it('« Mot de passe oublié » reprend l’adresse déjà tapée', () => {
    expect(field(steps({ initialStep: 'forgot', mailEnabled: true }), 'forgotEmail')).toContain('value="camille@exemple.fr"')
  })

  it('mot de passe désactivé : le fournisseur seul, « Plus tard » reste dans la fenêtre', () => {
    const html = text(<KeepTreeSheet {...base} onClose={noop} passwordLogin={false} oidcName="Authentik" onOidc={noop} />)
    expect(html).toContain('Continuer avec Authentik')
    expect(html).toContain('Plus tard')
    expect(html).not.toContain('<form')
  })
})
