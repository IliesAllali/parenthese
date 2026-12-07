import { describe, expect, it } from 'vitest'
import { AUTO_DEPTH, DIRECT_LINE, centredView, closeFamily, defaultCentreId, familyIndex } from './centredView'

const P = (id) => ({ id })
const U = (id, a, b) => ({ id, partner1Id: a, partner2Id: b })
const F = (childId, unionId) => ({ childId, unionId })

const graph = {
  persons: ['agp', 'agm', 'gp', 'gm', 'p', 'm', 'oncle', 'cousin', 'moi', 'conj', 'bp', 'bm', 'beauf', 'fils', 'pf', 'seul'].map(P),
  unions: [U('u0', 'agp', 'agm'), U('u1', 'gp', 'gm'), U('u2', 'p', 'm'), U('u3', 'moi', 'conj'), U('u4', 'bp', 'bm'), U('u5', 'fils', 'x')],
  filiations: [F('gp', 'u0'), F('p', 'u1'), F('oncle', 'u1'), { childId: 'cousin', parentId: 'oncle' }, F('moi', 'u2'), F('conj', 'u4'), F('beauf', 'u4'), F('fils', 'u3'), { childId: 'pf', parentId: 'fils' }],
}
const index = familyIndex(graph)
const ids = (view) => [...view.personIds].sort()

describe('centredView', () => {
  it('les personnes à une profondeur de liens du centre (parent, enfant, conjoint), sang ou alliance', () => {
    expect(ids(centredView(index, 'moi', 1))).toEqual(['conj', 'fils', 'm', 'moi', 'p'])
    expect(ids(centredView(index, 'moi', 2))).toEqual(['bm', 'bp', 'conj', 'fils', 'gm', 'gp', 'm', 'moi', 'p', 'pf'])
  })

  it('une personne entrée par mariage voit sa belle-famille', () => {
    expect(ids(centredView(index, 'conj', 1))).toEqual(['bm', 'bp', 'conj', 'fils', 'moi'])
  })


  it('les conjoints des personnes au bord de la vue viennent avec elles', () => {
    expect(centredView(index, 'p', 1).personIds.has('conj')).toBe(true)
  })

  it('les deux parents d’un enfant viennent ensemble, même sans union entre eux', () => {
    const famille = familyIndex({
      persons: ['p', 'm', 'moi', 'frere', 'compagne', 'niece'].map(P),
      unions: [U('u1', 'p', 'm')],
      filiations: [F('moi', 'u1'), F('frere', 'u1'), { childId: 'niece', parentId: 'frere' }, { childId: 'niece', parentId: 'compagne' }],
    })
    expect(centredView(famille, 'moi', 3).personIds.has('compagne')).toBe(true)
    expect(ids(centredView(famille, 'frere', 1))).toEqual(['compagne', 'frere', 'm', 'niece', 'p'])
  })

  it('un coparent sans l’enfant commun dans la vue reste dehors', () => {
    const famille = familyIndex({
      persons: ['p', 'm', 'moi', 'frere', 'compagne', 'niece'].map(P),
      unions: [U('u1', 'p', 'm')],
      filiations: [F('moi', 'u1'), F('frere', 'u1'), { childId: 'niece', parentId: 'frere' }, { childId: 'niece', parentId: 'compagne' }],
    })
    expect(ids(centredView(famille, 'm', 1))).toEqual(['frere', 'm', 'moi', 'p'])
    expect(centredView(famille, 'moi', DIRECT_LINE).personIds.has('compagne')).toBe(false)
  })

  it('tout l’arbre : toutes les personnes reliées, pas les isolées', () => {
    const view = centredView(index, 'moi', Infinity)
    expect(view.personIds.size).toBe(graph.persons.length - 1)
    expect(view.personIds.has('seul')).toBe(false)
  })

  it('profondeur automatique : une petite famille se montre en entier', () => {
    expect(ids(centredView(index, 'moi', AUTO_DEPTH))).toEqual(ids(centredView(index, 'moi', Infinity)))
  })

  it('ascendants et descendants : toute la lignée et le conjoint, sans oncle, cousin ni belle-famille', () => {
    expect(ids(centredView(index, 'moi', DIRECT_LINE))).toEqual(['agm', 'agp', 'conj', 'fils', 'gm', 'gp', 'm', 'moi', 'p', 'pf'])
  })

  it('famille proche : grands-parents, parents, frères et sœurs, conjoint, enfants, petits-enfants', () => {
    expect([...closeFamily(index, 'moi')].sort()).toEqual(['conj', 'fils', 'gm', 'gp', 'm', 'moi', 'p', 'pf'])
  })

  it('sans centre connu, tout l’arbre', () => {
    expect(centredView(index, null, 2).personIds).toBeNull()
    expect(centredView(index, 'personne', 2).personIds).toBeNull()
  })
})

describe('defaultCentreId', () => {
  it('la personne qui a le plus de proches à deux degrés', () => {
    expect(defaultCentreId(index)).toBe('moi')
  })
})
