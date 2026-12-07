import { computeLayout, componentOrderPerGen, chainGap } from './elkLayout'
import { persons as globalPersons, unions as globalUnions, filiations as globalFiliations } from '../../data/mockData'

// ============================================================
// Layout par blocs familiaux (Reingold-Tilford adapté aux couples)
//
// S'appuie sur computeLayout pour tout ce qui n'est pas en cause
// (normalisation des filiations, rangées, chaînes de couples,
// coupleBarMeta, componentOrderPerGen) et ne recalcule que le X.
//
//   Un bloc = une chaîne de couples (même rangée) + les blocs de ses
//   enfants imbriqués en dessous, la chaîne centrée au-dessus. Fratries
//   contiguës et parents centrés par construction.
//
//   Un seul arbre. La famille d'un conjoint (ses parents, sa fratrie,
//   ses ancêtres) se colle à lui, au-dessus et de son côté, en poussant
//   les voisins pour faire la place : jamais posée dans un trou ailleurs.
//   Le conjoint est tourné vers l'extérieur de sa fratrie pour que sa
//   famille ne passe pas au-dessus des frères et sœurs.
//
//   Une famille de conjoint garde sa place au-dessus de lui même quand
//   celles des générations suivantes, construites avant elle, la prenaient :
//   la place est réservée et le bloc de l'enfant est refait (trois fois au
//   plus), ses belles-familles se poussent au-delà. Une rangée d'ancêtres
//   se lit ainsi dans l'ordre des lignées (parents du grand-père, de la
//   grand-mère paternels, puis maternels), sans fil qui en croise un autre.
//   La fratrie du conjoint, sur sa rangée, a la même place réservée : une
//   famille venue d'en dessous qui s'y était posée part au-delà, la fratrie
//   reste à côté de lui (sablier-fratrie-conjoint).
//
//   Un enfant dont le bloc déborde de son côté, sur sa rangée ou au-dessus
//   (la belle-famille d'un petit-enfant monte jusqu'à lui), va au bout de sa
//   fratrie de ce côté (belle-famille-arriere-petit-fils).
//
//   Un couple seul sous ses parents, dont le conjoint amène les siens,
//   glisse avec ses descendants à mi-chemin entre ses deux couples de
//   parents (le sablier des outils de généalogie : la personne au centre,
//   un fil de chaque côté), si le trajet est libre et vaut au moins deux
//   écarts de famille : un petit glissement ouvrirait un trou où une
//   famille d'ancêtres viendrait se glisser.
//
//   Ces deux règles valent pour les ancêtres de la référence et ceux de
//   ses descendants (les familles qui se rejoignent sous elle), quelle que
//   soit sa place dans l'arbre : ailleurs, refaire des blocs coûterait
//   cher pour rien.
//
//   Le sang de la référence gagne : les lignées de la personne de
//   référence sont dessinées d'abord, les familles des pièces rapportées
//   s'y attachent. Une famille reliée deux fois (cousins qui se marient,
//   deux grandes lignées de la référence) n'est dessinée qu'une fois :
//   l'autre filiation devient un renvoi si son fil croiserait une famille.
//
//   L'ordre ne dépend jamais des effectifs : rangée, année de naissance,
//   identifiant. Ajouter une personne ne bouge que son foyer.
//
//   Trois conjoints ou plus qui ont une famille dans l'arbre : la personne
//   est au milieu, ses premiers conjoints à gauche, les suivants à droite
//   (ordre des mariages, sinon du premier enfant), chaque union au-dessus
//   de sa fratrie. Le trait vers un conjoint qui n'est pas à côté d'elle
//   passe au-dessus des portraits (elkLayout starOf, renderers traceJump).
//
//   Remariage : la chaîne prend son orientation (tournée vers les familles
//   des conjoints) avant que ses enfants soient rangés, pour que chaque
//   union reste au-dessus de ses propres enfants. Une chaîne dont la
//   prévision a raté est défaite et rebâtie une fois, et l'orientation
//   apprise sert aux passes suivantes.
//
//   Un conjoint isolé (sans parent ni enfant) est un petit portrait collé
//   à son partenaire, du côté libre de la chaîne, dans l'ordre des
//   mariages : jamais entre lui et le parent de ses enfants, quel que
//   soit l'ordre des unions (elkLayout traverseChain).
//
// Banc, archétypes et témoins : tools/layout-bench/.
// ============================================================

const NODE_SPACING = 30
const FAMILY_GAP = 60
// Au-delà de cet écart entre la place idéale d'une famille de conjoint et la première place libre, on ne la colle pas
// Jamais d'îlot (Patch, 19/10) : une famille collée trop loin garde son fil, aussi long soit-il
const DETACH_PX = Infinity
const RENVOI_FAR_PX = 1440
// Famille de conjoint poussée plus loin que ça : ses parents reviennent juste au-dessus de leur enfant
// Famille de conjoint poussée plus loin que ça par les descendants du couple : la chaîne se décale au bord de sa rangée d'enfants
const PARENT_SHIFT_PX = 400
const RESERVE_PX = 400
// Côté d'une belle-famille : le côté extérieur de la branche, sauf si l'autre côté la rapproche d'au moins ça
const SIDE_SWITCH_PX = 1440

// Le fil d'une filiation union → enfant : une personne d'une autre famille, sur la ligne de l'enfant,
// entre l'aplomb de l'union et l'enfant, est croisée. Frères et sœurs et leurs conjoint(e)s ne comptent pas
// (un petit conjoint collé à un frère faisait passer le fil en pastille).
export function filCroiseAutreFamille(nodes, childrenOfUnion, spouseKeysOf, u, c) {
  const byIdLocal = new Map(nodes.map(n => [n.id, n]))
  const kid = byIdLocal.get(c)
  const cx = (id) => byIdLocal.get(id).x + byIdLocal.get(id).width / 2
  const fratrie = [...new Set([c, ...(childrenOfUnion.get(u) || [])])]
  const excluded = new Set([...fratrie, ...fratrie.flatMap(k => [...(spouseKeysOf.get(k) || [])])])
  const lo = Math.min(cx(u), cx(c)), hi = Math.max(cx(u), cx(c))
  const un = byIdLocal.get(u)
  const parents = new Set([un?._data?.p1Key, un?._data?.p2Key].filter(Boolean))
  return nodes.some(n => n._type === 'person' && !excluded.has(n.id) && !parents.has(n.id)
    && (n._generation === kid._generation || n._generation === kid._generation - 1)
    && n.x + n.width > lo && n.x < hi)
}

// Contours : par rangée, une liste d'intervalles [gauche, droite] triés et fusionnés. Les intervalles qui se
// touchent (écart ≤ 1) sont réunis. Un seul tri par rangée : insérer les intervalles un à un recopiait la
// liste à chaque fois, quadratique sur un gros arbre.
function mergeRows(target, source, dx) {
  for (const [g, list] of source) {
    const all = (target.get(g) || []).concat(list.map(([l, r]) => [l + dx, r + dx])).sort((x, y) => x[0] - y[0])
    const out = []
    for (const [a, b] of all) {
      const last = out[out.length - 1]
      if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b)
      else out.push([a, b])
    }
    target.set(g, out)
  }
}
const extentOf = (rows) => {
  let l = Infinity, r = -Infinity
  for (const list of rows.values()) for (const [a, b] of list) { l = Math.min(l, a); r = Math.max(r, b) }
  return [l, r]
}
const overlaps = (l, r, list, gap) => list.some(([a, b]) => l < b + gap && r > a - gap)

// Règle globale (Patch, 19/10) : l'arbre s'ouvre à partir de la personne de référence. Toute belle-famille,
// grosse ou petite, part du côté opposé à la référence (à droite pour un conjoint à sa droite), le couple se
// tourne vers elle. Ce côté ne se connaît qu'une fois la lignée posée, d'où une seconde passe.
export function computeBlockLayout(graphData = null, referenceId = null) {
  const forced = new Map()
  const learnedTurn = new Map()
  let result = layoutOnce(graphData, referenceId, forced, learnedTurn)
  // Chaque passe fixe le côté des belles-familles d'après la passe précédente ; on s'arrête dès que plus rien
  // ne change, ou après quatre passes (les positions bougent d'une passe à l'autre)
  for (let pass = 0; pass < 4 && result._inlaws?.length; pass++) {
    const byId = new Map(result.children.map(n => [n.id, n]))
    const persons = result.children.filter(n => n._type === 'person')
    // Pivot : le centre de la famille dessinée. La référence elle-même, souvent au bord (dernière génération,
    // conjoint ajouté), enverrait toutes les belles-familles du même côté (Patch, 19/10 : « moins clair »)
    const pivot = persons.length ? (Math.min(...persons.map(n => n.x)) + Math.max(...persons.map(n => n.x + n.width))) / 2 : 0
    let changed = false
    for (const { anchorId, side } of result._inlaws) {
      const a = byId.get(anchorId)
      if (!a) continue
      const want = a.x + a.width / 2 < pivot ? -1 : 1
      if (want !== side && forced.get(anchorId) !== want) { forced.set(anchorId, want); changed = true }
    }
    if (!changed) break
    result = layoutOnce(graphData, referenceId, forced, learnedTurn)
  }
  return result
}

function layoutOnce(graphData, referenceId, forcedSide, learnedTurn) {
  const result = computeLayout(graphData, referenceId)
  const nodes = result.children
  const byId = new Map(nodes.map(n => [n.id, n]))

  // Chaînes de couples (composantes d'une rangée) telles que computeLayout les a ordonnées
  const chainOf = new Map()
  const chains = []
  for (const gen of [...componentOrderPerGen.keys()].sort((a, b) => a - b)) {
    for (const ids of componentOrderPerGen.get(gen)) {
      const chain = [...ids]
      chains.push(chain)
      for (const id of chain) chainOf.set(id, chain)
    }
  }
  const genOf = (chain) => byId.get(chain[0])._generation

  const childrenOfUnion = new Map()
  const parentUnionOf = new Map()
  for (const e of result.edges) {
    const u = e.sources[0], c = e.targets[0]
    if (!childrenOfUnion.has(u)) childrenOfUnion.set(u, [])
    childrenOfUnion.get(u).push(c)
    if (!parentUnionOf.has(c)) parentUnionOf.set(c, u)
  }
  // Fratrie dans l'ordre choisi par la famille (displayOrder) ; à ordre égal, l'ordre d'arrivée
  // est gardé (tri stable), donc un arbre jamais réordonné ne bouge pas
  const toOrder = (v) => (Number.isFinite(v) ? v : Number.MAX_SAFE_INTEGER)
  const edgeOrder = new Map(result.edges.map(e => [`${e.sources[0]}>${e.targets[0]}`, toOrder(e._displayOrder)]))
  for (const [u, kids] of childrenOfUnion) kids.sort((a, b) => edgeOrder.get(`${u}>${a}`) - edgeOrder.get(`${u}>${b}`))
  const chosenUnions = new Set(result.edges.filter(e => e._orderChosen).map(e => e.sources[0]))
  const hasParents = (chain) => chain.some(id => parentUnionOf.has(id))

  // Ligne de sang de la référence : tout ce qu'on atteint par les seuls liens parent / enfant
  const unionsOfPerson = new Map()
  for (const n of nodes) {
    if (n._type !== 'union') continue
    for (const k of [n._data?.p1Key, n._data?.p2Key]) {
      if (!k) continue
      if (!unionsOfPerson.has(k)) unionsOfPerson.set(k, [])
      unionsOfPerson.get(k).push(n.id)
    }
  }
  const blood = new Set()
  const lineage = new Set()
  const referenceKey = result.referenceId != null ? `p-${result.referenceId}` : null
  if (referenceKey && byId.has(referenceKey)) {
    // On ne monte que depuis la référence et ses ancêtres (jamais depuis un descendant : son autre
    // parent est une pièce rapportée), puis on descend depuis chacun d'eux
    const up = [referenceKey]
    blood.add(referenceKey)
    while (up.length) {
      const pu = parentUnionOf.get(up.shift())
      if (!pu) continue
      for (const p of [byId.get(pu)?._data?.p1Key, byId.get(pu)?._data?.p2Key]) {
        if (p && byId.get(p)?._type === 'person' && !blood.has(p)) { blood.add(p); up.push(p) }
      }
    }
    for (const id of blood) lineage.add(id)
    const down = [...blood]
    while (down.length) {
      const id = down.shift()
      for (const u of (unionsOfPerson.get(id) || [])) for (const k of (childrenOfUnion.get(u) || [])) if (!blood.has(k)) { blood.add(k); down.push(k) }
    }
    const heirs = [referenceKey]
    const seen = new Set(heirs)
    while (heirs.length) {
      const id = heirs.shift()
      for (const u of (unionsOfPerson.get(id) || [])) for (const k of (childrenOfUnion.get(u) || [])) if (!seen.has(k)) { seen.add(k); heirs.push(k) }
    }
    const climb = [...seen]
    while (climb.length) {
      const id = climb.shift()
      lineage.add(id)
      const pu = parentUnionOf.get(id)
      for (const p of pu ? [byId.get(pu)?._data?.p1Key, byId.get(pu)?._data?.p2Key] : []) if (p && byId.get(p)?._type === 'person' && !lineage.has(p)) climb.push(p)
    }
  }
  const isBloodChain = (chain) => chain.some(id => blood.has(id))

  const gapAfter = (chain, i) => chainGap(byId.get(chain[i]), byId.get(chain[i + 1]), NODE_SPACING)
  const chainWidth = (chain) => chain.reduce((s, id, i) => s + byId.get(id).width + (i < chain.length - 1 ? gapAfter(chain, i) : 0), 0)
  const chainOffsets = (chain) => {
    const offsets = new Map()
    let x = 0
    chain.forEach((id, i) => { offsets.set(id, x); x += byId.get(id).width + (i < chain.length - 1 ? gapAfter(chain, i) : 0) })
    return offsets
  }

  // Chaîne en étoile posée sur ses enfants : chaque union qui a des enfants au-dessus du centre de sa fratrie,
  // les autres nœuds serrés à l'écart minimal, les conjoints entre deux unions centrés dans la place qui reste.
  // Rend la position de la chaîne, sa largeur et l'écart de chaque nœud à son bord gauche.
  const spreadStar = (chain, unionsOfChain, childBlocks, packed) => {
    const want = new Map()
    for (const u of unionsOfChain) {
      const g = childBlocks.map((b, i) => (b.unionId === u ? [packed.xs[i] + b.chain[0], packed.xs[i] + b.chain[1]] : null)).filter(Boolean)
      if (g.length) want.set(u, (Math.min(...g.map(r => r[0])) + Math.max(...g.map(r => r[1]))) / 2 - byId.get(u).width / 2)
    }
    const anchors = chain.map((id, i) => (want.has(id) ? i : -1)).filter(i => i >= 0)
    if (!anchors.length) return null
    const w = (i) => byId.get(chain[i]).width
    const step = (i) => w(i) + gapAfter(chain, i) // du bord gauche du nœud i au bord gauche du suivant
    const pos = new Array(chain.length)
    pos[anchors[0]] = want.get(chain[anchors[0]])
    for (let i = anchors[0] + 1; i < chain.length; i++) {
      const min = pos[i - 1] + step(i - 1)
      pos[i] = want.has(chain[i]) ? Math.max(min, want.get(chain[i])) : min
    }
    for (let i = anchors[0] - 1; i >= 0; i--) pos[i] = pos[i + 1] - step(i)
    for (let k = 0; k < anchors.length - 1; k++) {
      const a = anchors[k], b = anchors[k + 1]
      if (b - a < 2) continue
      const slack = pos[b] - (pos[b - 1] + step(b - 1))
      for (let i = a + 1; i < b; i++) pos[i] += slack / 2
    }
    const left = pos[0]
    return {
      rowX: left,
      rowW: pos[chain.length - 1] + w(chain.length - 1) - left,
      offsets: new Map(chain.map((id, i) => [id, pos[i] - left])),
    }
  }

  // La chaîne la plus haute d'une famille : on remonte de parents en parents, par le sang de la référence
  // quand un membre en est (on retombe alors sur la lignée principale, déjà en cours : rien à attacher,
  // la filiation sera un renvoi), sinon par le premier membre qui a des parents
  function topChainOf(chain) {
    let cur = chain
    const seen = new Set()
    while (!seen.has(cur)) {
      seen.add(cur)
      const m = cur.find(id => parentUnionOf.has(id) && blood.has(id)) || cur.find(id => parentUnionOf.has(id))
      if (!m) break
      cur = chainOf.get(parentUnionOf.get(m))
    }
    return cur
  }

  // Un couple « enfant + pièce rapportée » se tourne vers l'extérieur de la fratrie : la pièce rapportée
  // à gauche dans la moitié gauche, à droite dans la moitié droite, pour que sa famille se pose à côté
  // Remariage (chaîne plus longue) : si l'enfant de la lignée est à un bout, il reste du côté de sa fratrie
  // et toute la suite de conjoints (ex-époux compris) part de l'autre côté, vers la belle-famille.
  const inlawSide = (chain, id, outer) => ((chain.length === 3 && outer) ? outer : (forcedSide.get(id) ?? (chain.indexOf(id) < chain.length / 2 ? -1 : 1)))
  const turned = []
  const turn = (chain) => { chain.reverse(); turned.push(chain) }
  function orient(chain, kid, side) {
    if (!kid) return
    if (chain.length === 3) {
      const spouse = chain[0] === kid ? chain[2] : chain[0]
      if (chain[1] !== chain.find(id => byId.get(id)._type === 'union') || !parentUnionOf.has(spouse)) return
      if ((side < 0 && chain[0] !== spouse) || (side > 0 && chain[2] !== spouse)) turn(chain)
      return
    }
    const i = chain.indexOf(kid)
    if (i !== 0 && i !== chain.length - 1) return
    if ((side < 0 && i === 0) || (side > 0 && i === chain.length - 1)) turn(chain)
  }

  const pos = new Map()
  const placed = new Set()
  const externalEdges = new Set() // `${union}>${enfant}` : enfant dessiné sous une autre lignée
  const detached = [] // familles qu'on n'a pas pu coller à leur enfant (trop loin) : posées à part, renvoi
  const attachedEdges = new Set() // `${union}>${enfant}` : fil d'une famille collée à son enfant, toujours dessiné

  // Imbrique des blocs de gauche à droite, rangée par rangée
  function packBlocks(blocks, gap) {
    const acc = new Map()
    const xs = []
    for (const b of blocks) {
      let off = 0
      for (const [g, list] of b.rows) {
        const a = acc.get(g)
        if (a?.length) off = Math.max(off, a[a.length - 1][1] + gap - list[0][0])
      }
      xs.push(off)
      mergeRows(acc, b.rows, off)
    }
    return { xs, rows: acc }
  }

  // Pose une famille de conjoint depuis sa place idéale (parents juste au-dessus de l'enfant), poussée du côté
  // demandé : sur les rangées de l'enfant et en dessous (sa fratrie, leurs descendants), au-delà de toute
  // l'étendue déjà posée, jamais sous la ligne d'une fratrie ; sur les rangées au-dessus (ses ancêtres, de
  // petits couples), au premier trou libre, à côté des autres ancêtres.
  function pushHybrid(blockRows, ideal, rows, side, anchorGen, gap, holeRow = null) {
    let d = ideal
    for (let iter = 0; iter < 500; iter++) {
      let push = 0
      for (const [g, list] of blockRows) {
        const occ = rows.get(g)
        if (!occ?.length) continue
        if (g >= anchorGen && g !== holeRow) {
          const l = list[0][0] + d, r = list[list.length - 1][1] + d
          const ol = occ[0][0], or = occ[occ.length - 1][1]
          if (l < or + gap && r > ol - gap) push = Math.max(push, side > 0 ? or + gap - l : r - (ol - gap))
        } else {
          for (const [l0, r0] of list) for (const [ol, or] of occ) {
            const l = l0 + d, r = r0 + d
            if (l < or + gap && r > ol - gap) push = Math.max(push, side > 0 ? or + gap - l : r - (ol - gap))
          }
        }
      }
      if (push <= 0) break
      d += side * push
    }
    return d
  }

  // Place fantôme d'un enfant déjà dessiné ailleurs : il garde sa place dans l'ordre de la fratrie et
  // dans le centrage des parents, sans occuper de contour (c'est l'enfant réel qui l'occupe)
  const ghostBlock = (kid) => {
    const n = byId.get(kid)
    return { ghost: true, kid, rows: new Map([[n._generation, [[0, n.width]]]]), members: new Set(), external: [], gen: n._generation, chain: [0, n.width], rel: () => null, width: n.width, place() {} }
  }

  // Famille attachée à un conjoint : l'enfant à coller (ancre) doit finir au bout de sa fratrie, du côté du
  // couple. Une fratrie rangée à la main (orderChosen) passe avant cette règle et celle du gros bloc.
  let anchor = null // { kid, end: 'left' | 'right', path: Set<chaîne> } : la branche du conjoint longe ce bord
  const pathOf = (kid) => {
    const s = new Set([chainOf.get(kid)])
    let cur = chainOf.get(parentUnionOf.get(kid))
    while (cur && !s.has(cur)) {
      s.add(cur)
      const m = cur.find(id => parentUnionOf.has(id) && blood.has(id)) || cur.find(id => parentUnionOf.has(id))
      cur = m ? chainOf.get(parentUnionOf.get(m)) : null
    }
    return s
  }
  const inlaws = [] // { anchorId, side } : toutes les belles-familles construites, pour la seconde passe
  const reserves = new Map()
  const siblingHoles = new Set()

  // `outer` : côté extérieur hérité de la lignée (−1 gauche, +1 droite). Les belles-familles d'une branche vont
  // toutes du même côté, celui où la branche est au bord de l'arbre, pour ne pas se poser entre deux familles.
  // Défaire ce qu'une construction a posé : chaînes, arêtes externes notées
  const chainsOf = (members) => new Set([...members].map(m => chainOf.get(m)).filter(Boolean))
  const unplace = (members) => { for (const ch of chainsOf(members)) placed.delete(ch) }
  const forgetExternal = (before, after) => { for (const e of after) if (!before.has(e)) externalEdges.delete(e) }

  function buildBlock(chain, ownerUnion = null, outer = 0, attempt = 0, replay = null) {
    const before = { external: new Set(externalEdges), inlaws: inlaws.length, turned: turned.length }
    placed.add(chain)
    const gen = genOf(chain)
    const childBlocks = []
    const external = []
    const kidsOfChain = []
    const unionsAtStart = chain.filter(id => byId.get(id)._type === 'union')
    const chainKey = [...unionsAtStart].sort().join()
    const learned = !replay && learnedTurn.get(chainKey)
    const buildOrder = replay || learned?.order || unionsAtStart
    for (const id of buildOrder) {
      for (const k of (childrenOfUnion.get(id) || [])) kidsOfChain.push({ unionId: id, kid: k })
    }
    const kidsHere = chain.filter(id => byId.get(id)._type === 'person' && ownerUnion && parentUnionOf.get(id) === ownerUnion)
    const kidOfChain = kidsHere.length === 1 ? kidsHere[0] : null
    let retournee = false
    const plannedSide = new Map()
    if (learned) {
      if (unionsAtStart[0] !== learned.first) turn(chain)
      retournee = true
    }
    const start = !replay && !learned && buildOrder.filter(u => childrenOfUnion.get(u)?.length).length > 1
      ? { external: new Set(externalEdges), attached: new Set(attachedEdges), inlaws: inlaws.length }
      : null
    if (start) {
      const trial = [...chain]
      for (const id of chain) {
        const pu = parentUnionOf.get(id)
        if (byId.get(id)._type !== 'person' || !pu || pu === ownerUnion) continue
        const pc = chainOf.get(pu)
        const top = topChainOf(pc)
        if (placed.has(pc) || placed.has(top)) continue
        plannedSide.set(id, inlawSide(trial, id, outer))
        orient(trial, kidOfChain, plannedSide.get(id))
      }
      retournee = trial.find(id => byId.get(id)._type === 'union') !== buildOrder[0]
      if (trial[0] !== chain[0]) turn(chain)
    }
    // Remariage : les enfants de chaque union restent groupés dans l'ordre des unions de la chaîne, et une
    // belle-famille va du côté de son union (gauche pour la première, droite pour la dernière), jamais au-delà
    // des demi-frères et demi-sœurs
    const unionsOfChain = chain.filter(id => byId.get(id)._type === 'union')
    const sideOfUnion = (unionId) => {
      if (unionsOfChain.length < 2) return 0
      return unionsOfChain.indexOf(unionId) < (unionsOfChain.length - 1) / 2 ? -1 : 1
    }
    kidsOfChain.forEach(({ unionId, kid }, i) => {
      const kc = chainOf.get(kid)
      // Belle-famille en construction : une chaîne dont aucun membre du sang n'est enfant de cette union, mais
      // dont un membre du sang a ses parents ailleurs, ira sous ces parents-là (le sang de la référence gagne)
      const duSang = anchor && !kc.some(id => blood.has(id) && parentUnionOf.get(id) === unionId) && kc.some(id => blood.has(id) && byId.get(id)._type === 'person' && parentUnionOf.has(id))
      if (placed.has(kc) || duSang) {
        external.push({ kid, unionId })
        externalEdges.add(`${unionId}>${kid}`)
        childBlocks.push({ ...ghostBlock(kid), unionId })
        return
      }
      const side = sideOfUnion(unionId) || outer || (i < (kidsOfChain.length - 1) / 2 ? -1 : 1)
      const b = buildBlock(kc, unionId, side)
      childBlocks.push({ ...b, unionId, kid, side })
    })
    // Un enfant dont le conjoint amène sa famille va au bout de la fratrie, de son côté : sa belle-famille,
    // qui fait partie de son bloc, se retrouve au bord, sans survoler ses frères et sœurs. L'ordre de
    // naissance s'efface pour lui (choix de Patch, 19/10).
    // Et un enfant dont le couple est au bord d'un large bloc de descendants va du côté où son bloc déborde
    // le moins : les couples de la fratrie restent groupés sous leurs parents, le gros bloc part au-delà
    // (Patch, 20/10 : « Antoine devrait être juste en dessous de ses parents »)
    const offCenter = (b) => (b.chain[0] + b.chain[1]) / 2 - b.width / 2
    const byOffCenter = (list, end = 0) => [...list].sort((a, b) => end * ((b.retournee ? 1 : 0) - (a.retournee ? 1 : 0)) || offCenter(b) - offCenter(a))
    const kids = unionsOfChain.flatMap(u => {
      const group = childBlocks.filter(b => b.unionId === u)
      if (chosenUnions.has(u)) return group
      return [...byOffCenter(group.filter(b => b.attachSide < 0), 1), ...byOffCenter(group.filter(b => !b.attachSide)), ...byOffCenter(group.filter(b => b.attachSide > 0), -1)]
    })
    // La branche qui mène au conjoint d'une autre famille va au bout, du côté de cette famille
    if (anchor) {
      const i = kids.findIndex(b => b.kid != null && (b.ghost || !chosenUnions.has(b.unionId)) && anchor.path.has(chainOf.get(b.kid)))
      if (i >= 0) { const [b] = kids.splice(i, 1); if (anchor.end === 'right') kids.push(b); else kids.unshift(b) }
    }
    childBlocks.length = 0
    childBlocks.push(...kids)
    const packed = packBlocks(childBlocks, FAMILY_GAP)
    const rows = new Map()
    childBlocks.forEach((b, i) => { if (!b.ghost) mergeRows(rows, b.rows, packed.xs[i]) })

    // Familles des conjoints de la chaîne pas encore dessinées : construites entières depuis leur ancêtre
    // le plus haut. Le couple se tourne vers cette famille (conjoint du côté où elle se pose). Une famille
    // déjà dessinée (reliée deux fois) ne l'est pas une seconde fois : la filiation reste externe, renvoi si
    // son fil croise une autre famille.
    const built = []
    for (const id of [...chain]) {
      if (byId.get(id)._type !== 'person') continue
      const pu = parentUnionOf.get(id)
      if (!pu || pu === ownerUnion) continue
      const pc = chainOf.get(pu)
      if (placed.has(pc)) continue
      const top = topChainOf(pc)
      if (placed.has(top)) continue
      // Le côté extérieur de la branche prime : une branche au bout de sa fratrie pose ses belles-familles au-delà,
      // jamais dans la fratrie des aînés (Patch, 20/10 : la branche de Paul à droite d'Eugénie)
      const side = plannedSide.get(id) ?? inlawSide(chain, id, outer)
      const saved = anchor
      anchor = { kid: id, end: side < 0 ? 'right' : 'left', path: pathOf(id) }
      const block = buildBlock(top, null, side)
      anchor = saved
      const entry = { block, anchorId: id, side, pu, pc }
      built.push(entry)
      orient(chain, kidOfChain ?? (chain.length === 3 ? (chain[0] === id ? chain[2] : chain[0]) : null), side)
    }

    // Chaîne centrée sur la rangée de ses enfants directs (fantômes compris), décalée au plus près si une
    // famille de conjoint occupe déjà cette rangée
    const unionsNow = chain.filter(id => byId.get(id)._type === 'union')
    if (start && unionsNow[0] !== unionsOfChain[0] && new Set(childBlocks.map(b => b.unionId)).size > 1) {
      unplace(new Set([...chain, ...childBlocks.flatMap(b => [...b.members]), ...built.flatMap(p => [...p.block.members])]))
      forgetExternal(start.external, new Set(externalEdges))
      for (const e of [...attachedEdges]) if (!start.attached.has(e)) attachedEdges.delete(e)
      inlaws.length = start.inlaws
      learnedTurn.set(chainKey, { first: unionsNow[0], order: buildOrder })
      const again = buildBlock(chain, ownerUnion, outer, attempt, buildOrder)
      again.retournee = true
      return again
    }
    let rowW = chainWidth(chain)
    let offsets = chainOffsets(chain)
    const kidRowL = childBlocks.length ? Math.min(...childBlocks.map((b, i) => packed.xs[i] + b.chain[0])) : 0
    const kidRowR = childBlocks.length ? Math.max(...childBlocks.map((b, i) => packed.xs[i] + b.chain[1])) : rowW
    const avoidObstacles = (x) => {
      const obstacles = rows.get(gen) || []
      if (!overlaps(x, x + rowW, obstacles, FAMILY_GAP)) return x
      const candidates = obstacles.flatMap(([l, r]) => [r + FAMILY_GAP, l - FAMILY_GAP - rowW])
        .filter(c => !overlaps(c, c + rowW, obstacles, FAMILY_GAP))
      // De préférence une place encore au-dessus de la rangée des enfants (sinon la ligne de fratrie
      // partirait de l'extérieur et croiserait les familles voisines)
      const over = candidates.filter(c => c + rowW > kidRowL && c < kidRowR)
      const pool = over.length ? over : candidates
      return pool.length ? pool.reduce((best, c) => (Math.abs(c - x) < Math.abs(best - x) ? c : best)) : x
    }
    let rowX = (kidRowL + kidRowR) / 2 - rowW / 2
    // Une personne au milieu de trois conjoints ou plus (elkLayout, starOf) : la chaîne s'écarte pour que chaque
    // union soit au-dessus de sa fratrie, au lieu d'une rangée serrée d'où les fratries partaient en éventail
    const starRow = childBlocks.length && unionsOfChain.some(u => byId.get(u)?._data?._hub) ? spreadStar(chain, unionsOfChain, childBlocks, packed) : null
    if (starRow) {
      ({ rowX, rowW, offsets } = starRow)
      rowX = avoidObstacles(rowX)
    } else if (childBlocks.length) {
      // Remariage : chaque union au plus près au-dessus de ses propres enfants. Parmi les positions qui
      // alignent une union sur un bord ou le centre de son groupe, on garde celle où les lignes de fratrie
      // débordent le moins au-dessus des demi-frères et demi-sœurs (égalité : la plus proche du centrage).
      if (unionsOfChain.length > 1) {
        const groups = unionsOfChain.map(u => {
          const g = childBlocks.map((b, i) => (b.unionId === u ? [packed.xs[i] + b.chain[0], packed.xs[i] + b.chain[1]] : null)).filter(Boolean)
          return g.length ? [Math.min(...g.map(r => r[0])), Math.max(...g.map(r => r[1]))] : null
        })
        const at = (u) => offsets.get(u) + byId.get(u).width / 2
        const cost = (x) => unionsOfChain.reduce((s, u, i) => {
          if (!groups[i]) return s
          const c = x + at(u)
          return s + Math.max(0, c - groups[i][1]) + Math.max(0, groups[i][0] - c)
        }, 0)
        const centered = rowX
        const candidates = [centered]
        unionsOfChain.forEach((u, i) => { if (groups[i]) for (const target of [groups[i][0], (groups[i][0] + groups[i][1]) / 2, groups[i][1]]) candidates.push(target - at(u)) })
        rowX = candidates.reduce((best, x) => {
          const cb = cost(best), cx = cost(x)
          return cx < cb - 0.5 || (Math.abs(cx - cb) <= 0.5 && Math.abs(x - centered) < Math.abs(best - centered)) ? x : best
        })
      }
      rowX = avoidObstacles(rowX)
    }

    // Belles-familles de la chaîne, collées au conjoint depuis leur place idéale (ses parents juste au-dessus
    // de lui), poussées vers l'extérieur du bloc : sur la rangée du couple et en dessous, au-delà de tout le
    // bloc (jamais sous la ligne de la fratrie des enfants) ; au-dessus, au premier trou libre.
    // Elles font partie du bloc : le bloc du dessus les emporte avec l'enfant quand il l'empile au bout de
    // sa fratrie.
    const rowsBase = new Map([...rows].map(([g, l]) => [g, l.map(i => [...i])]))
    const idealOf = (p, rx) => {
      const at = p.block.rel(p.anchorId)
      const anchorX = rx + offsets.get(p.anchorId)
      return at == null ? anchorX - p.block.width / 2 : anchorX - at
    }
    // Sur un remariage où l'enfant de la lignée est à un bout, seule sa moitié est réservée : au-dessus des
    // ex-conjoints, la carte ou la famille du conjoint peut se poser.
    // Seule la moitié de l'enfant de la lignée est réservée pour ses parents : au-dessus du conjoint, ses propres
    // parents peuvent se poser (Patch, 20/10 : « Louis et Joséphine devraient être au-dessus de Victor »)
    const parentsSpan = (rx) => {
      if (kidOfChain && (chain.indexOf(kidOfChain) === 0 || chain.indexOf(kidOfChain) === chain.length - 1)) {
        const k = rx + offsets.get(kidOfChain)
        return chain.indexOf(kidOfChain) === 0 ? [rx - FAMILY_GAP, k + byId.get(kidOfChain).width + FAMILY_GAP] : [k - FAMILY_GAP, rx + rowW + FAMILY_GAP]
      }
      return [rx - FAMILY_GAP, rx + rowW + FAMILY_GAP]
    }
    const reserveAbove = (r, rx) => {
      if (ownerUnion) mergeRows(r, new Map([[gen - 1, [parentsSpan(rx)]]]), 0)
      if (reserves.has(chain)) mergeRows(r, reserves.get(chain), rx)
    }
    // 1) Le côté de chaque famille : celui prévu (extérieur de la branche), sauf si l'autre côté la rapproche
    //    nettement. Le couple se retourne alors et l'enfant ira au bout de sa fratrie de ce côté-là.
    {
      const trial = new Map([...rowsBase].map(([g, l]) => [g, l.map(i => [...i])]))
      mergeRows(trial, new Map([[gen, [[rowX, rowX + rowW]]]]), 0)
      reserveAbove(trial, rowX)
      for (const p of built) {
        if (chain.length !== 3) break
        const ideal = idealOf(p, rowX)
        const x = pushHybrid(p.block.rows, ideal, trial, p.side, gen, FAMILY_GAP)
        const other = -p.side
        const mirrored = (chain[0] === p.anchorId ? chain[2] : chain[0])
        const idealOther = ideal + (offsets.get(mirrored) - offsets.get(p.anchorId))
        const xOther = pushHybrid(p.block.rows, idealOther, trial, other, gen, FAMILY_GAP)
        if (Math.abs(xOther - idealOther) + SIDE_SWITCH_PX < Math.abs(x - ideal)) {
          p.side = other
          orient(chain, mirrored, other)
          offsets = chainOffsets(chain)
        }
      }
    }
    // 2) Pose. Si une famille serait poussée loin par les descendants du couple, la chaîne se décale au bord
    //    de sa rangée d'enfants, du côté de cette famille : les parents ne sont plus au centre de leurs enfants,
    //    mais la belle-famille est tout près et son fil reste court.
    // Au-dessus de la chaîne, la place de ses propres parents est réservée : les parents du conjoint se posent
    // à côté, pas dessus (sinon le couple des parents, posé après, ne trouve plus sa place au-dessus des enfants)
    const placeAll = (rx) => {
      const r = new Map([...rowsBase].map(([g, l]) => [g, l.map(i => [...i])]))
      mergeRows(r, new Map([[gen, [[rx, rx + rowW]]]]), 0)
      reserveAbove(r, rx)
      const list = []
      let maxPush = 0, sideOfMax = 0
      for (const p of built) {
        const ideal = idealOf(p, rx)
        const x = pushHybrid(p.block.rows, ideal, r, p.side, gen, FAMILY_GAP, siblingHoles.has(p.anchorId) ? gen : null)
        if (Math.abs(x - ideal) > maxPush) { maxPush = Math.abs(x - ideal); sideOfMax = p.side }
        list.push({ block: p.block, x, ideal, anchorId: p.anchorId, side: p.side })
        mergeRows(r, p.block.rows, x)
      }
      // Le contour rendu ne garde pas la réservation (elle ne sert qu'à pousser les belles-familles)
      const out = new Map([...rowsBase].map(([g, l]) => [g, l.map(i => [...i])]))
      mergeRows(out, new Map([[gen, [[rx, rx + rowW]]]]), 0)
      for (const a of list) mergeRows(out, a.block.rows, a.x)
      return { rows: out, list, maxPush, sideOfMax }
    }
    const placeBest = () => {
      let res = placeAll(rowX)
      if (childBlocks.length && res.maxPush > PARENT_SHIFT_PX && kidRowR - kidRowL > rowW) {
        const edge = avoidObstacles(res.sideOfMax < 0 ? kidRowL : kidRowR - rowW)
        const alt = placeAll(edge)
        if (alt.maxPush < res.maxPush) { rowX = edge; res = alt }
      }
      return res
    }
    let result = placeBest()
    function centerCouples() {
      let moved = false
      const mid = (id) => byId.get(id).width / 2
      childBlocks.forEach((b, i) => {
        if (b.ghost || !b.couple || childBlocks.filter(c => c.unionId === b.unionId).length !== 1) return
        const inlawRel = b.rel(b.couple.inlaw)
        if (inlawRel == null) return
        const own = packed.xs[i] + b.rel(b.couple.union) + mid(b.couple.union)
        const inlaw = packed.xs[i] + inlawRel + mid(b.couple.inlaw)
        const dx = (rowX + offsets.get(b.unionId) + mid(b.unionId) + inlaw) / 2 - own
        if (Math.abs(dx) < 2 * FAMILY_GAP || (inlaw - own) * dx <= 0) return
        const obstacles = new Map()
        childBlocks.forEach((o, j) => { if (j !== i && !o.ghost) mergeRows(obstacles, o.rows, packed.xs[j]) })
        mergeRows(obstacles, b.fixedRows(), packed.xs[i])
        for (const a of result.list) mergeRows(obstacles, a.block.rows, a.x)
        const moving = b.movingRows()
        const free = (d) => [...moving].every(([g, list]) => !list.some(([l, r]) => overlaps(l + packed.xs[i] + Math.min(0, d), r + packed.xs[i] + Math.max(0, d), obstacles.get(g) || [], FAMILY_GAP)))
        const d = [1, 0.75, 0.5, 0.25].map(f => dx * f).find(x => Math.abs(x) >= 2 * FAMILY_GAP && free(x))
        if (d == null) return
        b.slide(d)
        moved = true
      })
      return moved
    }
    const cutsSiblings = (p, at) => {
      const row = p.block.rows.get(gen)
      if (!row?.length) return false
      const a = rowX + offsets.get(p.anchorId) + byId.get(p.anchorId).width / 2
      const l = row[0][0] + at, r = row[row.length - 1][1] + at
      const [lo, hi] = a < l ? [a, l] : r < a ? [r, a] : [a, a]
      return hi > lo && (rowsBase.get(gen) || []).some(([fl, fr]) => fl < hi && fr > lo)
    }
    function claimAbove() {
      const wish = new Map([...rowsBase].filter(([g]) => g >= gen).map(([g, l]) => [g, l.map(i => [...i])]))
      mergeRows(wish, new Map([[gen, [[rowX, rowX + rowW]]]]), 0)
      reserveAbove(wish, rowX)
      const claimed = new Map()
      if (reserves.has(chain)) mergeRows(claimed, reserves.get(chain), rowX)
      built.forEach((p, k) => {
        const ideal = idealOf(p, rowX)
        const x = pushHybrid(p.block.rows, ideal, wish, p.side, gen, FAMILY_GAP)
        mergeRows(wish, p.block.rows, x)
        const placedAt = result.list[k]
        if (lineage.has(p.anchorId) && Math.abs(placedAt.x - placedAt.ideal) - Math.abs(x - ideal) > RESERVE_PX) mergeRows(claimed, new Map([...p.block.rows].filter(([g]) => g < gen)), x)
        if (lineage.has(p.anchorId) && cutsSiblings(p, placedAt.x)) {
          const own = new Map([[gen, [[rowX, rowX + rowW]]]])
          reserveAbove(own, rowX)
          const near = pushHybrid(p.block.rows, ideal, own, p.side, gen, FAMILY_GAP)
          mergeRows(claimed, new Map([...p.block.rows].filter(([g]) => g <= gen)), near)
          siblingHoles.add(p.anchorId)
        }
      })
      let changed = false
      childBlocks.forEach((b, i) => {
        if (b.ghost) return
        const at = packed.xs[i] + b.chain[0]
        const claim = new Map()
        for (const [g, list] of claimed) {
          const occ = g <= gen && b.rows.get(g)
          if (!occ) continue
          const hit = list.filter(([l, r]) => overlaps(l, r, occ.map(([a, c]) => [a + packed.xs[i], c + packed.xs[i]]), FAMILY_GAP))
          if (hit.length) claim.set(g, hit.map(([l, r]) => [l - at, r - at]))
        }
        if (!claim.size) return
        const kc = chainOf.get(b.kid)
        if (JSON.stringify([...claim]) === JSON.stringify([...(reserves.get(kc) || [])])) return
        reserves.set(kc, claim)
        changed = true
      })
      return changed
    }
    if (attempt < 3 && claimAbove()) {
      unplace(new Set([...chain, ...childBlocks.flatMap(b => [...b.members]), ...built.flatMap(p => [...p.block.members])]))
      forgetExternal(before.external, new Set(externalEdges))
      inlaws.length = before.inlaws
      while (turned.length > before.turned) turned.pop().reverse()
      return buildBlock(chain, ownerUnion, outer, attempt + 1, replay)
    }
    if (centerCouples()) {
      const out = new Map()
      childBlocks.forEach((b, i) => { if (!b.ghost) mergeRows(out, b.rows, packed.xs[i]) })
      mergeRows(out, new Map([[gen, [[rowX, rowX + rowW]]]]), 0)
      for (const a of result.list) mergeRows(out, a.block.rows, a.x)
      result.rows = out
    }
    rows.clear()
    for (const [g, l] of result.rows) rows.set(g, l)
    const attachments = result.list.map(a => ({ block: a.block, x: a.x }))
    for (const a of result.list) {
      attachedEdges.add(`${parentUnionOf.get(a.anchorId)}>${a.anchorId}`)
    }
    const overhang = (s) => [...rows].some(([g, list]) => g <= gen && list.some(([l, r]) => (s < 0 ? l < rowX - 1 : r > rowX + rowW + 1)))
    const attachSide = built.length
      ? (built.every(p => p.side < 0) ? -1 : built.every(p => p.side > 0) ? 1 : 0)
      : (overhang(-1) && !overhang(1) ? -1 : overhang(1) && !overhang(-1) ? 1 : 0)
    // Une belle-famille attachée qui dépasse les seuls parents (frères et sœurs ou ancêtres du conjoint)
    for (const p of built) inlaws.push({ anchorId: p.anchorId, side: p.side })

    const members = new Set(chain)
    for (const b of childBlocks) { for (const m of b.members) members.add(m); external.push(...b.external) }
    for (const a of attachments) { for (const m of a.block.members) members.add(m); external.push(...a.block.external) }
    const ghosts = new Map()
    childBlocks.forEach((b, i) => { if (b.ghost) ghosts.set(b.kid, packed.xs[i]) })

    // Origine du bloc au bord gauche de son contour
    const [minL] = extentOf(rows)
    for (const [g, list] of rows) rows.set(g, list.map(([l, r]) => [l - minL, r - minL]))
    rowX -= minL
    const kidXs = packed.xs.map(x => x - minL)
    for (const [k, x] of ghosts) ghosts.set(k, x - minL)
    for (const a of attachments) a.x -= minL

    const rel = (id) => {
      if (offsets.has(id)) return rowX + offsets.get(id)
      if (ghosts.has(id)) return ghosts.get(id)
      for (let i = 0; i < childBlocks.length; i++) {
        if (childBlocks[i].ghost) continue
        const r = childBlocks[i].rel(id)
        if (r != null) return kidXs[i] + r
      }
      for (const a of attachments) {
        const r = a.block.rel(id)
        if (r != null) return a.x + r
      }
      return null
    }
    const movingRows = () => {
      const m = new Map([[gen, [[rowX, rowX + rowW]]]])
      childBlocks.forEach((b, i) => { if (!b.ghost) mergeRows(m, b.rows, kidXs[i]) })
      return m
    }
    const fixedRows = () => {
      const f = new Map()
      for (const a of attachments) mergeRows(f, a.block.rows, a.x)
      return f
    }
    const spouse = chain.length === 3 && built.length === 1 && attachments.length === 1 && lineage.has(built[0].anchorId) ? built[0].anchorId : null
    const block = {
      rows, members, external, gen, rel, attachSide, movingRows, fixedRows, retournee,
      couple: spouse ? { union: chain[1], inlaw: parentUnionOf.get(spouse) } : null,
      chain: [rowX, rowX + rowW],
      width: extentOf(rows)[1],
      slide(dx) {
        rowX += dx
        kidXs.forEach((x, i) => { kidXs[i] = x + dx })
        for (const [k, x] of ghosts) ghosts.set(k, x + dx)
        const next = movingRows()
        mergeRows(next, fixedRows(), 0)
        rows.clear()
        for (const [g, l] of next) rows.set(g, l)
        block.chain = [rowX, rowX + rowW]
        block.width = extentOf(rows)[1]
      },
      place(x0) {
        for (const id of chain) pos.set(id, x0 + rowX + offsets.get(id))
        childBlocks.forEach((b, i) => b.place(x0 + kidXs[i]))
        attachments.forEach(a => a.block.place(x0 + a.x))
      },
    }
    return block
  }

  // Racines : chaînes sans parents, le sang de la référence d'abord, puis par rangée, année de naissance, identifiant.
  // Jamais par effectifs : ajouter une personne ne change pas l'ordre des lignées.
  const birthYearOf = (chain) => Math.min(...chain.map(id => {
    const d = byId.get(id)._data
    const raw = d?.birthYear ?? d?.birthDate
    const y = raw != null ? parseInt(String(raw).slice(0, 4), 10) : NaN
    return Number.isFinite(y) ? y : 9999
  }))
  // La plus grande lignée d'abord : construite en premier, c'est elle qui reçoit les autres en belles-familles.
  // Dans l'autre sens, une petite branche construite d'abord aspirerait toute la lignée principale comme
  // « famille du conjoint » et la pousserait loin (vu le 19/10 sur un arbre réel : 249 personnes poussées).
  const descCount = new Map()
  const countDesc = (chain, seen = new Set()) => {
    if (descCount.has(chain)) return descCount.get(chain)
    if (seen.has(chain)) return 0
    seen.add(chain)
    let n = chain.length
    for (const id of chain) for (const k of (childrenOfUnion.get(id) || [])) n += countDesc(chainOf.get(k), seen)
    descCount.set(chain, n)
    return n
  }
  const roots = chains.filter(c => !hasParents(c)).sort((a, b) => (
    (isBloodChain(b) - isBloodChain(a)) || countDesc(b) - countDesc(a) || genOf(a) - genOf(b) || birthYearOf(a) - birthYearOf(b) || String(a[0]).localeCompare(String(b[0]))
  ))
  const free = []
  for (const r of roots) if (!placed.has(r)) free.push(buildBlock(r))
  for (const c of chains) if (!placed.has(c)) free.push(buildBlock(c))
  free.push(...detached)
  const forest = packBlocks(free, FAMILY_GAP * 2)
  free.forEach((b, i) => b.place(forest.xs[i]))
  // Réinjecter le X, normalisé à 0 ; Y inchangé (rangées)
  let minX = Infinity
  for (const n of nodes) if (pos.has(n.id)) minX = Math.min(minX, pos.get(n.id))
  for (const n of nodes) if (pos.has(n.id)) n.x = pos.get(n.id) - minX

  const spouseKeysOf = new Map()
  for (const n of nodes) {
    if (n._type !== 'union' || !n._data?.p1Key || !n._data?.p2Key) continue
    const { p1Key, p2Key } = n._data
    if (!spouseKeysOf.has(p1Key)) spouseKeysOf.set(p1Key, new Set())
    if (!spouseKeysOf.has(p2Key)) spouseKeysOf.set(p2Key, new Set())
    spouseKeysOf.get(p1Key).add(p2Key)
    spouseKeysOf.get(p2Key).add(p1Key)
  }
  const renvoisByUnion = new Map()
  for (const e of result.edges) {
    const u = e.sources[0], c = e.targets[0]
    if (!externalEdges.has(`${u}>${c}`) || attachedEdges.has(`${u}>${c}`)) continue
    const far = Math.abs((byId.get(u).x + byId.get(u).width / 2) - (byId.get(c).x + byId.get(c).width / 2)) > RENVOI_FAR_PX
    if (!far && !filCroiseAutreFamille(nodes, childrenOfUnion, spouseKeysOf, u, c)) continue
    e._renvoi = true
    e._renvoiIndex = renvoisByUnion.get(u) || 0
    renvoisByUnion.set(u, e._renvoiIndex + 1)
  }

  // Lignes de fratrie emboîtées, par rangée. Une ligne qui en contient une autre passe au-dessus d'elle.
  // Deux lignes qui se chevauchent sans s'emboîter : celle dont l'union est en dehors de l'autre passe
  // au-dessus (son fil n'entre dans l'autre famille qu'une fois, à l'enfant collé), sinon la plus longue.
  // _railLift plus grand = plus haut ; 0 = la ligne la plus proche des enfants.
  const rails = new Map()
  for (const e of result.edges) {
    if (e._renvoi) continue
    const u = byId.get(e.sources[0]), k = byId.get(e.targets[0])
    if (!u || !k) continue
    const ux = u.x + u.width / 2
    const r = rails.get(u.id) || { id: u.id, gen: u._generation, ux, l: ux, r: ux }
    r.l = Math.min(r.l, k.x + k.width / 2); r.r = Math.max(r.r, k.x + k.width / 2)
    rails.set(u.id, r)
  }
  const byRow = new Map()
  for (const r of rails.values()) { if (!byRow.has(r.gen)) byRow.set(r.gen, []); byRow.get(r.gen).push(r) }
  for (const list of byRow.values()) {
    list.sort((a, b) => a.l - b.l)
    const below = new Map(list.map(r => [r.id, []]))
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]
      if (b.l >= a.r) break
      const aIn = a.l <= b.l && a.r >= b.r, bIn = b.l <= a.l && b.r >= a.r
      let upper
      if (aIn && !bIn) upper = a
      else if (bIn && !aIn) upper = b
      else {
        const aOut = a.ux < b.l || a.ux > b.r, bOut = b.ux < a.l || b.ux > a.r
        upper = aOut && !bOut ? a : bOut && !aOut ? b : (a.r - a.l >= b.r - b.l ? a : b)
      }
      below.get(upper.id).push(upper === a ? b.id : a.id)
    }
    const lift = new Map()
    const visiting = new Set()
    const liftOf = (id) => {
      if (lift.has(id)) return lift.get(id)
      if (visiting.has(id)) return 0
      visiting.add(id)
      const v = below.get(id).reduce((m, o) => Math.max(m, liftOf(o) + 1), 0)
      visiting.delete(id)
      lift.set(id, v)
      return v
    }
    for (const r of list) byId.get(r.id)._railLift = Math.min(4, liftOf(r.id))
  }

  result._inlaws = inlaws

  return result
}

// Le sous-graphe d'un ensemble de personnes : leurs unions entre elles et leurs filiations entre elles.
export function subgraphOf(personIds, graphData = null) {
  const keep = new Set([...personIds].map(String))
  const persons = (graphData?.persons || globalPersons).filter(p => keep.has(String(p.id)))
  const unions = (graphData?.unions || globalUnions).filter(u => keep.has(String(u.partner1Id)) && keep.has(String(u.partner2Id)))
  const unionIds = new Set(unions.map(u => String(u.id)))
  const filiations = (graphData?.filiations || globalFiliations).filter(f => keep.has(String(f.childId)) && (f.unionId ? unionIds.has(String(f.unionId)) : keep.has(String(f.parentId))))
  return { persons, unions, filiations }
}
