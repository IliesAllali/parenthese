import { describe, expect, it } from 'vitest'
import { draftWithout } from './useEditMode'

describe('draftWithout', () => {
  it('tout est parti : plus de brouillon', () => {
    const draft = { modifiedPersons: { p1: { region: 'Bretagne' } }, timestamp: 1 }
    expect(draftWithout(draft, structuredClone(draft))).toBeNull()
  })

  it('garde ce qui est arrivé pendant l’envoi', () => {
    const sent = {
      addedAnnotations: ['a1'],
      annotationsData: [{ id: 'a1', type: 'drawing' }],
      modifiedPersons: { p1: { region: 'Bretagne' } },
    }
    const current = {
      addedAnnotations: ['a1', 'a2'],
      annotationsData: [{ id: 'a1', type: 'drawing' }, { id: 'a2', type: 'drawing' }],
      deletedAnnotations: [],
      modifiedPersons: { p1: { region: 'Bretagne' }, p2: { profession: 'Boulangère' } },
      timestamp: 2,
    }
    expect(draftWithout(current, sent)).toEqual({
      addedAnnotations: ['a2'],
      annotationsData: [{ id: 'a2', type: 'drawing' }],
      modifiedPersons: { p2: { profession: 'Boulangère' } },
    })
  })

  it('un dessin prolongé pendant l’envoi repart', () => {
    const sent = { addedAnnotations: ['a1'], annotationsData: [{ id: 'a1', content: '1 trait' }] }
    const current = { addedAnnotations: ['a1'], annotationsData: [{ id: 'a1', content: '2 traits' }] }
    expect(draftWithout(current, sent)).toEqual(current)
  })

  it('une fiche modifiée encore pendant l’envoi repart en entier', () => {
    const sent = { modifiedPersons: { p1: { region: 'Bretagne' } } }
    const current = { modifiedPersons: { p1: { region: 'Bretagne', profession: 'Boulangère' } } }
    expect(draftWithout(current, sent)).toEqual(current)
  })
})
