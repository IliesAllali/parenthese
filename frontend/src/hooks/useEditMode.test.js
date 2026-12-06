import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { draftHasChanges, readStoredDraft } from './useEditMode.js'

const DAY = 24 * 60 * 60 * 1000

function memoryStorage() {
  const items = new Map()
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
  }
}

describe('brouillon vide', () => {
  it("ne compte pas un brouillon qui n'a que son horodatage", () => {
    expect(draftHasChanges({ timestamp: 1 })).toBe(false)
  })

  it("ne compte pas les listes vides laissées par l'enregistrement au fil de l'eau", () => {
    expect(draftHasChanges({
      timestamp: 1,
      modifiedPersons: {},
      addedPersons: [],
      addedAnnotations: [],
      modifiedAnnotations: [],
      deletedAnnotations: [],
      annotationsData: [],
    })).toBe(false)
  })

  it('ne compte pas des données de dessin sans dessin ajouté ni modifié', () => {
    expect(draftHasChanges({ annotationsData: [{ id: 'a1' }] })).toBe(false)
  })

  it('compte une fiche modifiée, une personne ajoutée ou un dessin', () => {
    expect(draftHasChanges({ modifiedPersons: { p1: { firstName: 'Louise' } } })).toBe(true)
    expect(draftHasChanges({ addedPersons: ['p2'] })).toBe(true)
    expect(draftHasChanges({ deletedAnnotations: ['a1'] })).toBe(true)
    expect(draftHasChanges({ parentageChanges: { p1: 'adoptive' } })).toBe(true)
  })
})

describe('brouillon gardé dans le navigateur', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))
  afterEach(() => vi.unstubAllGlobals())

  it("efface un brouillon vide resté d'une visite précédente, sans le rendre", () => {
    localStorage.setItem('edit-draft-t1', JSON.stringify({ timestamp: Date.now(), modifiedPersons: {} }))
    expect(readStoredDraft('t1')).toBeNull()
    expect(localStorage.getItem('edit-draft-t1')).toBeNull()
  })

  it('rend un brouillon qui porte des modifications', () => {
    const draft = { timestamp: Date.now(), addedPersons: ['p1'] }
    localStorage.setItem('edit-draft-t1', JSON.stringify(draft))
    expect(readStoredDraft('t1')).toEqual(draft)
  })

  it('efface un brouillon de plus de 7 jours', () => {
    const now = Date.now()
    localStorage.setItem('edit-draft-t1', JSON.stringify({ timestamp: now - 8 * DAY, addedPersons: ['p1'] }))
    expect(readStoredDraft('t1', now)).toBeNull()
    expect(localStorage.getItem('edit-draft-t1')).toBeNull()
  })

  it('ignore un brouillon illisible', () => {
    localStorage.setItem('edit-draft-t1', '{')
    expect(readStoredDraft('t1')).toBeNull()
  })
})
