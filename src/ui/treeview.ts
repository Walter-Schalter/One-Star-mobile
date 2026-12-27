// Skilltree als Sternbild: verschieb- und zoombare SVG-Fläche.
import { TREE, NODE, SEALED, BRANCH_NAMES, type BranchId, type TreeNode } from '../data/tree'
import { SKILLS } from '../data/skills'
import type { SkillId } from '../sim/types'
import type { Session } from '../meta/session'
import { ELEMENT_COLORS, SKILL_ELEMENT } from '../render/palette'
import { icon, nodeIcon } from './icons'

export type NodeState = 'an' | 'ab' | 'frei' | 'zu'
export function nodeState(s: Session, t: TreeNode): NodeState {
  if (t.id in s.save.nodes) return s.save.nodes[t.id] ? 'an' : 'ab'
  return s.nodeBlock(t) ? 'zu' : 'frei'
}
export const branchColor = (b: BranchId): string =>
  b in SKILLS ? ELEMENT_COLORS[SKILL_ELEMENT[b as SkillId]].css : ({ koerper: '#f0d8a8', phoenix: '#ffb13d', leere: '#c48bff', schwertgeist: '#8be4ff' } as Record<string, string>)[b]
export const branchName = (b: BranchId): string => BRANCH_NAMES[b] ?? SKILLS[b as SkillId].name

// ───── Anordnung: Winkel je Ast, Ebene = Abstand zur Mitte, Spalten quer dazu. x wird gestreckt (Breitbild). ─────
const SX = 1.42
const ANGLE: Record<BranchId, number> = {
  feuerball: -184, frostwoge: -155, sonnensturz: -126,
  sog: -54, phasensprung: -25, sternenschlund: 4,
  klingenwirbel: 57, donnerstoss: 90, himmelsschnitt: 123,
  koerper: -90, phoenix: -90, leere: 30, schwertgeist: 150,
}
interface Spot { x: number; y: number }
function at(deg: number, r: number, off: number): Spot {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a)
  // quer versetzt wird im gestreckten Bild, damit Knoten nie zusammenrutschen
  const nx = -s, ny = c * SX, n = Math.hypot(nx, ny)
  return { x: Math.round(c * r * SX + (nx / n) * off), y: Math.round(s * r + (ny / n) * off) }
}
const RADIUS = [0, 204, 268, 332, 396]
const ROOT_R = 136

function layout(): { nodes: Record<string, Spot>; roots: Partial<Record<BranchId, Spot>> } {
  const nodes: Record<string, Spot> = {}, roots: Partial<Record<BranchId, Spot>> = {}
  for (const b of Object.keys(ANGLE) as BranchId[]) {
    const list = TREE.filter(t => t.branch === b)
    const level: Record<string, number> = {}, col: Record<string, number> = {}
    let cols = 0
    // Tiefensuche: erstes Kind bleibt in der Spalte, weitere bekommen neue Spalten
    const walk = (t: TreeNode, l: number, c: number) => {
      level[t.id] = l; col[t.id] = c
      list.filter(k => k.req[0] === t.id).forEach((k, i) => walk(k, l + 1, i === 0 ? c : ++cols))
    }
    list.filter(t => !t.req.length).forEach((t, i) => walk(t, 1, i === 0 ? cols : ++cols))
    // Zusammenführung (Raute): Anfang und Ende mittig
    const sealed = b in SEALED
    if (sealed) { col[list[0].id] = 0.5; col[list[3].id] = 0.5; col[list[1].id] = 0; col[list[2].id] = 1; cols = 1 }
    for (const t of list) {
      const off = (col[t.id] - cols / 2) * (sealed ? 122 : b === 'koerper' ? 58 : 50)
      const r = sealed ? (b === 'phoenix' ? 234 : 252) + level[t.id] * 58 : b === 'koerper' ? 72 + level[t.id] * 70 : RADIUS[level[t.id]]
      nodes[t.id] = at(ANGLE[b], r, off)
    }
    if (!sealed) roots[b] = at(ANGLE[b], b === 'koerper' ? 74 : ROOT_R, 0)
  }
  return { nodes, roots }
}
const POS = layout()

const R = 22
const hex = (r: number) => `M0 ${-r}L${r * 0.9} ${-r * 0.52}V${r * 0.52}L0 ${r}L${-r * 0.9} ${r * 0.52}V${-r * 0.52}Z`
const circle = (r: number) => `M0 ${-r}a${r} ${r} 0 1 1-.1 0Z`
const svgIcon = (name: string, size: number) => `<g transform="translate(${-size / 2} ${-size / 2})">${icon(name, size)}</g>`
const line = (a: Spot, b: Spot) => `M${a.x} ${a.y}L${b.x} ${b.y}`

export interface TreeHandlers { select(id: string): void; hover(id: string | null): void; learn(id: string): void }

export class TreeView {
  readonly el: HTMLDivElement
  private svg: SVGSVGElement
  private world: SVGGElement
  private fx: SVGGElement
  private k = 1; private tx = 0; private ty = 0
  private moved = false
  private fitted = false
  private ro: ResizeObserver

  constructor(private session: Session, private h: TreeHandlers) {
    this.el = document.createElement('div')
    this.el.className = 'baum'
    this.el.innerHTML = `<svg><g class="welt">${this.build()}<g class="fx"></g></g></svg>
      <div class="baum-hilfe">Ziehen: verschieben · Mausrad: zoomen</div>
      <button type="button" class="baum-alles" data-k="alles">Alles zeigen</button>`
    this.svg = this.el.querySelector('svg')!
    this.world = this.el.querySelector('.welt')!
    this.fx = this.el.querySelector('.fx')!
    this.el.querySelector<HTMLButtonElement>('.baum-alles')!.onclick = () => this.fit()
    this.events()
    this.ro = new ResizeObserver(() => this.fit())
    this.ro.observe(this.el)
  }

  destroy(): void { this.ro.disconnect() }

  private build(): string {
    let halos = '', edges = '', roots = '', seals = '', nodes = '', labels = ''
    // Sternenstaub, fest verteilt
    let dust = ''
    for (let i = 0; i < 170; i++) dust += `<circle cx="${((i * 7919) % 1500) - 750}" cy="${((i * 3571) % 1100) - 550}" r="${i % 11 === 0 ? 2.2 : 1}" opacity="${0.15 + (i % 5) * 0.09}"/>`
    const sector = (name: string, deg: number, x: number, y: number, c: string) => {
      labels += `<text class="sektor" x="${x}" y="${y}" fill="${c}">${name}</text>`
      const m = at(deg, 215, 0)
      halos += `<ellipse cx="${m.x}" cy="${m.y}" rx="250" ry="190" fill="url(#tv-${deg})"/><radialGradient id="tv-${deg}"><stop offset="0" stop-color="${c}" stop-opacity=".2"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`
    }
    sector('ELEMENTE', -150, -360, -300, ELEMENT_COLORS.feuer.css)
    sector('RAUM', -30, 360, -300, ELEMENT_COLORS.raum.css)
    sector('KLINGE', 90, -138, 342, ELEMENT_COLORS.klinge.css)
    for (const b of Object.keys(ANGLE) as BranchId[]) {
      const c = branchColor(b), root = POS.roots[b]
      if (root) {
        edges += `<path class="kante stamm" style="--c:${c}" data-wurzel="${b}" d="${line({ x: 0, y: 0 }, root)}"/>`
        roots += `<g class="wurzel" data-wurzel="${b}" style="--c:${c}" transform="translate(${root.x} ${root.y})"><path d="${circle(27)}"/>${svgIcon(b === 'koerper' ? 'herz' : b, 38)}<title>${branchName(b)}</title></g>`
      } else {
        const m = POS.nodes[TREE.filter(t => t.branch === b)[1].id], n = POS.nodes[TREE.filter(t => t.branch === b)[2].id]
        const x = (m.x + n.x) / 2, y = (m.y + n.y) / 2
        seals += `<g class="siegel" data-siegel="${b}" style="--c:${c}" transform="translate(${x} ${y})">
          <path class="ring" d="${circle(100)}"/><path class="ring innen" d="${hex(108)}"/>
          <g class="schloss"><path d="${hex(36)}"/>${svgIcon('schloss', 42)}</g>
          <g class="offen">${svgIcon(SEALED[b], 40)}</g>
          <text ${b === 'phoenix' ? 'x="122" y="8" style="text-anchor:start"' : 'y="118"'}>${branchName(b)}</text></g>`
      }
    }
    for (const t of TREE) {
      const to = POS.nodes[t.id], c = branchColor(t.branch)
      const from = t.req.length ? t.req.map(r => [r, POS.nodes[r]] as const) : POS.roots[t.branch] ? [['', POS.roots[t.branch]!] as const] : []
      for (const [r, f] of from) edges += `<path class="kante" style="--c:${c}" data-von="${r}" data-zu="${t.id}" d="${line(f, to)}"/>`
      const shape = t.verhalten ? hex(R + 2) : circle(R - 2)
      nodes += `<g class="kn" data-id="${t.id}" data-k="kn-${t.id}" tabindex="0" role="button" aria-label="${t.name}" style="--c:${c}" transform="translate(${to.x} ${to.y})">
        <g class="k"><path class="puls" d="${shape}"/><path class="feld" d="${shape}"/>${svgIcon(nodeIcon(t.id), 30)}<g class="aus-marke"><path d="M-14 14L14 -14"/></g></g></g>`
    }
    return `<g class="staub">${dust}</g>${halos}${labels}${edges}${seals}
      <g class="held"><path d="${circle(40)}"/><path class="h2" d="${hex(50)}"/>${svgIcon('stern', 48)}</g>${roots}${nodes}`
  }

  /** Zustände neu einfärben */
  update(selected: string | null): void {
    for (const g of this.el.querySelectorAll<SVGGElement>('.kn')) {
      const t = NODE[g.dataset.id!]
      g.setAttribute('class', `kn ${nodeState(this.session, t)}${t.id === selected ? ' wahl' : ''}`)
    }
    const n = this.session.save.nodes
    for (const p of this.el.querySelectorAll<SVGPathElement>('.kante')) {
      const { von, zu, wurzel } = p.dataset
      const learned = wurzel ? TREE.some(t => t.branch === wurzel && t.id in n) : zu! in n && (!von || von in n)
      p.classList.toggle('hell', learned)
      p.classList.toggle('nah', !learned && !wurzel && (!von || von in n))
    }
    for (const g of this.el.querySelectorAll<SVGGElement>('.wurzel')) {
      const b = g.dataset.wurzel!
      g.classList.toggle('fehlt', b !== 'koerper' && !this.session.save.skills[b as SkillId])
    }
    for (const g of this.el.querySelectorAll<SVGGElement>('.siegel')) g.classList.toggle('frei', this.session.save.keys.includes(SEALED[g.dataset.siegel!]))
  }

  /** Aufleuchten entlang der Verbindung */
  flash(id: string): void {
    const t = NODE[id], to = POS.nodes[id]
    const req = t.req.find(r => r in this.session.save.nodes)
    const from = req ? POS.nodes[req] : POS.roots[t.branch]
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
    g.setAttribute('class', 'blitz')
    g.setAttribute('style', `--c:${branchColor(t.branch)}`)
    g.innerHTML = (from ? `<path class="strom" pathLength="100" d="${line(from, to)}"/>` : '') +
      `<g transform="translate(${to.x} ${to.y})"><path class="welle" d="${circle(R)}"/><path class="welle zwei" d="${circle(R)}"/><g class="strahlen">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path transform="rotate(${a})" d="M-3 -28L0 -62L3 -28Z"/>`).join('')}</g></g>`
    this.fx.appendChild(g)
    setTimeout(() => g.remove(), 1200)
  }

  private apply(): void { this.world.setAttribute('transform', `translate(${this.tx.toFixed(1)} ${this.ty.toFixed(1)}) scale(${this.k.toFixed(3)})`) }

  /** alles sichtbar machen */
  fit(): void {
    const w = this.el.clientWidth, h = this.el.clientHeight
    if (!w || !h) return
    const all = [...Object.values(POS.nodes), ...Object.values(POS.roots) as Spot[]]
    const x0 = Math.min(...all.map(s => s.x)) - 34, x1 = Math.max(...all.map(s => s.x)) + 34
    // oben der Siegelring des Phönix-Asts
    const y0 = Math.min(...all.map(s => s.y)) - 48, y1 = Math.max(...all.map(s => s.y)) + 36
    this.k = Math.min(w / (x1 - x0), h / (y1 - y0))
    this.tx = w / 2 - ((x0 + x1) / 2) * this.k
    this.ty = h / 2 - ((y0 + y1) / 2) * this.k
    this.fitted = true
    this.apply()
  }

  /** Knoten ins Bild holen (Tastatur, gezoomt) */
  private reveal(id: string): void {
    if (!this.fitted) return
    const s = POS.nodes[id], w = this.el.clientWidth, h = this.el.clientHeight, x = s.x * this.k + this.tx, y = s.y * this.k + this.ty
    const nx = Math.min(w - 40, Math.max(40, x)), ny = Math.min(h - 40, Math.max(40, y))
    if (nx !== x || ny !== y) { this.tx += nx - x; this.ty += ny - y; this.apply() }
  }

  /** nächster Knoten in Pfeilrichtung */
  step(id: string, dx: number, dy: number): void {
    const a = POS.nodes[id]
    let best = '', score = Infinity
    for (const t of TREE) {
      const b = POS.nodes[t.id], along = (b.x - a.x) * dx + (b.y - a.y) * dy, side = Math.abs((b.x - a.x) * dy - (b.y - a.y) * dx)
      if (along > 8 && along + side * 2 < score) { score = along + side * 2; best = t.id }
    }
    if (best) this.focus(best)
  }
  focus(id: string): void {
    this.el.querySelector<SVGGElement>(`.kn[data-id="${id}"]`)?.focus({ preventScroll: true })
  }

  private events(): void {
    const idOf = (e: Event) => (e.target as Element).closest<SVGGElement>('.kn')?.dataset.id ?? null
    let down: { x: number; y: number; id: number } | null = null
    this.svg.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, id: e.pointerId }; this.moved = false })
    this.svg.addEventListener('pointermove', e => {
      if (!down) return
      const dx = e.clientX - down.x, dy = e.clientY - down.y
      if (!this.moved && Math.hypot(dx, dy) < 5) return
      if (!this.moved) { this.moved = true; this.svg.setPointerCapture(down.id); this.el.classList.add('zieht') }
      this.tx += dx; this.ty += dy; down.x = e.clientX; down.y = e.clientY
      this.apply()
    })
    const up = () => { down = null; this.el.classList.remove('zieht') }
    this.svg.addEventListener('pointerup', up)
    this.svg.addEventListener('pointercancel', up)
    this.svg.addEventListener('wheel', e => {
      e.preventDefault()
      const r = this.svg.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
      const k = Math.min(3, Math.max(0.35, this.k * Math.exp(-e.deltaY * 0.0015)))
      this.tx = x - ((x - this.tx) / this.k) * k; this.ty = y - ((y - this.ty) / this.k) * k; this.k = k
      this.apply()
    }, { passive: false })
    this.svg.addEventListener('click', e => { const id = idOf(e); if (id && !this.moved) this.h.select(id) })
    this.svg.addEventListener('dblclick', e => { const id = idOf(e); if (id) this.h.learn(id) })
    this.svg.addEventListener('pointerover', e => { const id = idOf(e); if (id && !down) this.h.hover(id) })
    this.svg.addEventListener('pointerout', e => { if (idOf(e)) this.h.hover(null) })
    this.svg.addEventListener('focusin', e => { const id = idOf(e); if (id && (e.target as Element).matches(':focus-visible')) { this.reveal(id); this.h.select(id) } })
  }
}
