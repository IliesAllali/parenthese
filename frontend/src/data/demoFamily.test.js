import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { DEMO_HOME_ID, filiations, getChildren, getParents, medias, persons, unions } from './mockData'

const DEMO = fileURLToPath(new URL('../../public/demo/', import.meta.url))
const files = [...persons.map((p) => p.photo), ...medias.flatMap((m) => [m.url, m.urlHd])].filter(Boolean).map((url) => url.replace('/demo/', ''))

describe('famille de démonstration', () => {
  it('relie chaque lien et chaque souvenir à une personne qui existe', () => {
    const people = new Set(persons.map((p) => p.id))
    const couples = new Set(unions.map((u) => u.id))
    expect(people.size).toBe(persons.length)
    expect(new Set(medias.map((m) => m.id)).size).toBe(medias.length)
    expect(unions.filter((u) => !people.has(u.partner1Id) || (u.partner2Id != null && !people.has(u.partner2Id)))).toEqual([])
    expect(filiations.filter((f) => !people.has(f.childId) || (f.unionId ? !couples.has(f.unionId) : !people.has(f.parentId)))).toEqual([])
    expect(medias.filter((m) => !people.has(m.personId))).toEqual([])
  })

  it('a chaque fichier, avec sa source, et rien en trop', () => {
    const sources = JSON.parse(readFileSync(`${DEMO}sources.json`, 'utf8'))
    expect(files.filter((name) => !existsSync(DEMO + name))).toEqual([])
    expect(files.filter((name) => !sources[name]?.license)).toEqual([])
    expect(readdirSync(DEMO).filter((name) => !['CREDITS.md', 'sources.json', ...files].includes(name))).toEqual([])
  })

  it('s’ouvre sur une personne qui a des parents et des petits-enfants', () => {
    expect(getParents(DEMO_HOME_ID).length).toBeGreaterThan(0)
    expect(getChildren(DEMO_HOME_ID).flatMap((child) => getChildren(child.id)).length).toBeGreaterThan(0)
  })
})
