import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ContributionSessionModal from './ContributionSessionModal.jsx'
import { FamilyWelcome } from './FamilyOnboarding.jsx'
import { LOCALES, translate } from '../i18n/index.js'

const noop = () => {}
const clean = (html) => html.replaceAll('&#x27;', "'")
const title = (html) => html.match(/<h[12][^>]*>(.*?)<\/h[12]>/)[1]
const welcome = (treeName) => title(clean(renderToStaticMarkup(<FamilyWelcome visible treeName={treeName} askName={false} onLook={noop} />)))
const send = () => title(clean(renderToStaticMarkup(<ContributionSessionModal visible onSubmit={noop} onCancel={noop} />)))

const NAMED = '{name} vous souhaite la bienvenue'
const PLAIN = "Bienvenue dans <em>l'arbre de la famille</em>"
const SEND = 'Envoyer vos <em>modifications</em>'

describe('titres d’accueil et d’envoi, une phrase entière par langue', () => {
  it('l’arbre nommé souhaite la bienvenue, sinon « Bienvenue dans l’arbre de la famille »', () => {
    expect(welcome('La famille Rossi')).toBe('<em>La famille Rossi</em> vous souhaite la bienvenue')
    expect(welcome('')).toBe("Bienvenue dans <em>l'arbre de la famille</em>")
    expect(send()).toBe('Envoyer vos <em>modifications</em>')
  })

  it('chaque langue traduit les trois phrases entières', () => {
    for (const lang of LOCALES.filter((l) => l !== 'fr')) {
      expect(translate(lang, NAMED)).toContain('{name}')
      expect(translate(lang, PLAIN)).toMatch(/<em>.+<\/em>/)
      expect(translate(lang, SEND)).toMatch(/<em>.+<\/em>/)
    }
    expect(translate('it', NAMED)).toBe('{name} ti dà il benvenuto')
    expect(translate('it', SEND)).toBe('Invia le tue <em>modifiche</em>')
  })
})
