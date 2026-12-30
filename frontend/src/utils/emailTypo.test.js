import { describe, expect, it } from 'vitest'
import { isCompleteEmail, suggestEmail } from './emailTypo.js'

describe('faute de frappe dans l’adresse', () => {
  it('propose le fournisseur connu le plus proche', () => {
    expect(suggestEmail('camille@gmial.com')).toBe('camille@gmail.com')
    expect(suggestEmail('camille@gmail.co')).toBe('camille@gmail.com')
    expect(suggestEmail('camille@ornage.fr')).toBe('camille@orange.fr')
    expect(suggestEmail('Camille@hotmial.fr')).toBe('camille@hotmail.fr')
  })

  it('laisse les vraies adresses tranquilles', () => {
    for (const email of ['camille@gmail.com', 'camille@mail.com', 'camille@gmx.fr', 'camille@me.com', 'camille@exemple.fr', 'camille@durand.fr', 'camille']) expect(suggestEmail(email)).toBe('')
  })

  it('reconnaît une adresse incomplète avant de l’envoyer', () => {
    for (const email of ['camille', 'camille@', 'camille@exemple', 'ca mille@exemple.fr']) expect(isCompleteEmail(email)).toBe(false)
    expect(isCompleteEmail('camille@exemple.fr')).toBe(true)
  })
})
