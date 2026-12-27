// 2D-Leinwand über dem Spiel: Schadenszahlen, Kombo-Name, Trefferkette, "Haarscharf!".
// project() muss CSS-Pixel liefern; w/h sind CSS-Pixel.
import { COMBOS } from '../data/combos'
import type { Element, GameEvent } from '../sim/types'
import { formatZahl } from '../ui/format'
import { ELEMENT_COLORS } from './palette'

export type Project = (x: number, y: number, z: number, out: { x: number; y: number; visible: boolean }) => void

const POOL = 160
const SUMME_ZEIT = 0.25
const KLEIN_MAX = 8, GROSS_MAX = 4
/** rote Zacken nur ab diesem Anteil der größten Zahl der letzten 3 s */
const GROSS_AB = 0.6
/** Treffer im selben Moment so nah beieinander werden eine Summe (Meter) */
const BUENDEL_ZEIT = 0.25, BUENDEL_R = 2.5
/** Freiraum um den Helden (Meter) */
const FREI_R = 1.5
const FONT = '"Segoe UI", "Arial Black", "Trebuchet MS", system-ui, sans-serif'
const KONTUR = '#160a1e'

/** Vorgerenderter Text, damit pro Bild nur drawImage nötig ist. */
interface Bild { cv: HTMLCanvasElement; g: CanvasRenderingContext2D; w: number; h: number }
interface Zahl {
  an: boolean
  id: number
  x: number; y: number; z: number
  wert: number
  crit: boolean
  element: Element
  alter: number
  /** Zeit seit Entstehen (alter wird beim Wachsen zurückgesetzt) */
  seit: number
  gross: boolean
  seitAdd: number
  dx: number
  neu: boolean
  bild: Bild
}

function leinwand(): Bild {
  const cv = document.createElement('canvas')
  return { cv, g: cv.getContext('2d')!, w: 0, h: 0 }
}

/** Schräger, fetter Text mit dunkler Kontur in ein Bild schreiben. */
function schreibe(b: Bild, text: string, size: number, dpr: number, oben: string, unten: string, zacken: boolean, rand?: string): void {
  const g = b.g
  const font = `italic 900 ${size}px ${FONT}`
  g.font = font
  const tw = g.measureText(text).width
  const pad = size * (zacken ? 0.7 : 0.4)
  b.w = Math.ceil(tw + pad * 2)
  b.h = Math.ceil(size * (zacken ? 2.1 : 1.6))
  const W = Math.ceil(b.w * dpr), H = Math.ceil(b.h * dpr)
  if (b.cv.width < W || b.cv.height < H) { b.cv.width = Math.max(b.cv.width, W); b.cv.height = Math.max(b.cv.height, H) }
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, b.cv.width, b.cv.height)
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  const cx = b.w / 2, cy = b.h / 2
  if (zacken) {
    g.beginPath()
    const n = 22
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const k = i % 2 ? 0.72 : 1 - ((i * 7) % 5) * 0.045
      const x = cx + Math.cos(a) * (b.w / 2 - 1) * k, y = cy + Math.sin(a) * (b.h / 2 - 1) * k
      i ? g.lineTo(x, y) : g.moveTo(x, y)
    }
    g.closePath()
    g.fillStyle = 'rgba(190,30,20,0.92)'
    g.fill()
    g.lineWidth = Math.max(1.5, size * 0.09)
    g.strokeStyle = KONTUR
    g.stroke()
  }
  g.font = font
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  g.miterLimit = 2
  g.lineWidth = Math.max(3, size * 0.24)
  g.strokeStyle = KONTUR
  g.strokeText(text, cx + size * 0.03, cy + size * 0.07)
  g.strokeText(text, cx, cy)
  if (rand) {
    g.lineWidth = Math.max(1.5, size * 0.09)
    g.strokeStyle = rand
    g.strokeText(text, cx, cy)
  }
  const grad = g.createLinearGradient(0, cy - size * 0.4, 0, cy + size * 0.4)
  grad.addColorStop(0, oben)
  grad.addColorStop(0.45, oben)
  grad.addColorStop(1, unten)
  g.fillStyle = grad
  g.fillText(text, cx, cy)
}

const easeBack = (t: number) => { const u = t - 1; return 1 + 2.7 * u * u * u + 1.7 * u * u }

export class Overlay {
  private readonly ctx: CanvasRenderingContext2D
  private readonly zahlen: Zahl[] = []
  private readonly proZiel = new Map<number, number>()
  private zeiger = 0
  private numbers = true
  private dpr = 1
  private skala = 1
  private readonly p = { x: 0, y: 0, visible: false }

  private readonly kombo = { t: 99, a: '#fff', b: '#fff', name: '', n: 0, neu: false, titel: leinwand(), zeile: leinwand() }
  private readonly kette = { t: 99, n: 0, neu: false, zahl: leinwand(), wort: leinwand() }
  private readonly scharf = { t: 99, neu: false, bild: leinwand() }
  private weh = 0
  private bossT = 0 // >0: Bosskampf läuft, Kombo-Name klein an die Seite
  private held: { x: number; z: number } | null = null
  private readonly h0 = { x: 0, y: 0, visible: false }
  private readonly h1 = { x: 0, y: 0, visible: false }
  private breite = 0
  private hoehe = 0
  private readonly boxen = new Float32Array(32 * 4)
  private nBox = 0
  private readonly sorte: Zahl[] = []
  private readonly groesste = [0, 0, 0]
  private fach = 0
  private uhr = 0

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
    for (let i = 0; i < POOL; i++) {
      this.zahlen.push({ an: false, id: 0, x: 0, y: 0, z: 0, wert: 0, crit: false, element: 'klinge', alter: 0, seit: 0, gross: false, seitAdd: 0, dx: 0, neu: false, bild: leinwand() })
    }
  }

  /** Heldenposition je Bild, damit Zahlen ihn nicht verdecken (ohne Aufruf: Bildmitte). */
  setHero(x: number, z: number): void {
    if (this.held) { this.held.x = x; this.held.z = z } else this.held = { x, z }
  }

  setOptions(o: { numbers: boolean }): void {
    this.numbers = o.numbers
    if (!o.numbers) for (const z of this.zahlen) z.an = false
  }

  clear(): void {
    for (const z of this.zahlen) z.an = false
    this.proZiel.clear()
    this.groesste.fill(0)
    this.kombo.t = this.kette.t = this.scharf.t = 99
    this.bossT = 0
    this.kette.n = 0
    this.weh = 0
    this.held = null
    this.ctx.setTransform(1, 0, 0, 1, 0, 0)
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }

  handle(ev: GameEvent): void {
    switch (ev.e) {
      case 'hit': {
        if (!this.numbers || ev.dmg <= 0) return
        const i = this.proZiel.get(ev.id)
        let k = i !== undefined && this.zahlen[i].an && this.zahlen[i].id === ev.id && this.zahlen[i].seitAdd < SUMME_ZEIT ? i : this.nah(ev.x, ev.z, BUENDEL_R)
        if (k >= 0) {
          const z = this.zahlen[k]
          z.wert += ev.dmg
          z.crit ||= ev.crit
          z.alter = Math.min(z.alter, 0.14)   // ohne neues Aufpoppen wachsen
          z.seitAdd = 0
          z.neu = true
          break
        }
        // Obergrenze: die kleinste weicht nur einer deutlich größeren
        let n = 0, klein = -1
        for (let j = 0; j < POOL; j++) {
          const z = this.zahlen[j]
          if (!z.an) continue
          n++
          if (klein < 0 || z.wert < this.zahlen[klein].wert) klein = j
        }
        if (n >= KLEIN_MAX + GROSS_MAX) {
          const z = this.zahlen[klein]
          if (ev.dmg <= z.wert * 1.3) break
          if (this.proZiel.get(z.id) === klein) this.proZiel.delete(z.id)
          k = klein
        } else k = this.frei()
        const z = this.zahlen[k]
        if (z.an && this.proZiel.get(z.id) === k) this.proZiel.delete(z.id)
        this.proZiel.set(ev.id, k)
        z.an = true
        z.id = ev.id
        z.wert = ev.dmg
        z.crit = ev.crit
        z.alter = 0
        z.seit = 0
        z.seitAdd = 0
        z.dx = (Math.random() - 0.5) * 34
        z.x = ev.x; z.y = ev.y + 1.7; z.z = ev.z
        z.element = ev.element
        z.neu = true
        break
      }
      case 'bossAttack': case 'bossPhase': this.bossT = 10; break
      case 'combo': {
        const def = COMBOS[ev.id]
        const k = this.kombo
        k.t = 0
        k.n = ev.n
        k.name = def.name
        k.a = ELEMENT_COLORS[def.elements[0]].css
        k.b = ELEMENT_COLORS[def.elements[1]].css
        k.neu = true
        break
      }
      case 'streak': {
        this.kette.n = ev.n
        this.kette.t = 0
        this.kette.neu = true
        break
      }
      case 'perfect': this.scharf.t = 0; this.scharf.neu = true; break
      case 'heroHit': this.weh = 1; break
      default: break
    }
  }

  /** frische Zahl in der Nähe, -1 = keine */
  private nah(x: number, z: number, r: number): number {
    for (let i = 0; i < POOL; i++) {
      const q = this.zahlen[i]
      if (q.an && q.seit < BUENDEL_ZEIT && (q.x - x) ** 2 + (q.z - z) ** 2 < r * r) return i
    }
    return -1
  }

  private frei(): number {
    for (let i = 0; i < POOL; i++) {
      const k = (this.zeiger + i) % POOL
      if (!this.zahlen[k].an) { this.zeiger = (k + 1) % POOL; return k }
    }
    const k = this.zeiger
    this.zeiger = (k + 1) % POOL
    return k
  }

  draw(dt: number, project: Project, w: number, h: number, dpr: number): void {
    const cv = this.canvas, g = this.ctx
    const W = Math.round(w * dpr), H = Math.round(h * dpr)
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H }
    this.dpr = dpr
    this.breite = w; this.hoehe = h
    this.skala = Math.max(0.7, Math.min(1.8, h / 760))
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, W, H)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.drawWeh(dt, w, h)
    this.drawZahlen(dt, project)
    this.bossT -= dt
    this.drawKombo(dt, w, h)
    this.drawKette(dt, w, h)
    this.drawScharf(dt, w, h)
    g.globalAlpha = 1
  }

  private blit(b: Bild, x: number, y: number, sc: number, rot = 0): void {
    const g = this.ctx, d = this.dpr
    g.save()
    g.translate(x, y)
    if (rot) g.rotate(rot)
    g.scale(sc, sc)
    g.drawImage(b.cv, 0, 0, Math.ceil(b.w * d), Math.ceil(b.h * d), -b.w / 2, -b.h / 2, b.w, b.h)
    g.restore()
  }

  private drawWeh(dt: number, w: number, h: number): void {
    if (this.weh <= 0) return
    const g = this.ctx
    const r = Math.hypot(w, h) / 2
    const grad = g.createRadialGradient(w / 2, h / 2, r * 0.55, w / 2, h / 2, r)
    grad.addColorStop(0, 'rgba(255,30,70,0)')
    grad.addColorStop(1, `rgba(255,30,70,${(this.weh * 0.6).toFixed(3)})`)
    g.fillStyle = grad
    g.fillRect(0, 0, w, h)
    this.weh -= dt * 2.6
  }

  private drawZahlen(dt: number, project: Project): void {
    const g = this.ctx, p = this.p
    // Freikreis um den Helden in Bildpunkten
    const held = this.held, h0 = this.h0, h1 = this.h1
    let hx = this.breite / 2, hy = this.hoehe / 2, hr = this.hoehe * 0.07
    if (held) {
      project(held.x, 1.1, held.z, h0)
      project(held.x + FREI_R, 1.1, held.z, h1)
      if (h0.visible) { hx = h0.x; hy = h0.y; hr = Math.abs(h1.x - h0.x) }
    }
    const s = this.skala
    // belegte Flächen: Held, Kettenzähler, Kombo-Name
    this.nBox = 0
    this.belege(hx, hy, hr * 2, hr * 1.7)
    // Anzeigen oben (Aufgabe/Boss-Leiste, Etage) und unten (Leben, Fähigkeiten)
    this.belege(this.breite / 2, 45 * s, 640 * s, 105 * s)
    this.belege(110 * s, 100 * s, 210 * s, 190 * s)
    this.belege(this.breite / 2, this.hoehe - 80 * s, 500 * s, 190 * s)
    if (this.kette.t <= 2.5 && this.kette.n >= 2) this.belege(this.breite - 95 * s, this.hoehe * 0.34 + 20 * s, 200 * s, 150 * s)
    if (this.kombo.t <= 1.7) { const [kx, ky, m] = this.komboOrt(this.breite, this.hoehe); this.belege(kx, ky + 14 * s * m, this.kombo.titel.w * m, 130 * s * m) }

    // altern, Größte der letzten 3 s merken (je Sekunde ein Fach)
    this.uhr += dt
    const fach = Math.floor(this.uhr) % 3
    if (fach !== this.fach) { this.fach = fach; this.groesste[fach] = 0 }
    const sorte = this.sorte
    sorte.length = 0
    for (let i = 0; i < POOL; i++) {
      const z = this.zahlen[i]
      if (!z.an) continue
      z.alter += dt; z.seit += dt; z.seitAdd += dt
      if (z.alter >= (z.gross ? 1.0 : 0.75)) { z.an = false; if (this.proZiel.get(z.id) === i) this.proZiel.delete(z.id); continue }
      this.groesste[fach] = Math.max(this.groesste[fach], z.wert)
      // nach Wert absteigend einsortieren (höchstens ein Dutzend)
      let j = sorte.length
      while (j > 0 && sorte[j - 1].wert < z.wert) { sorte[j] = sorte[j - 1]; j-- }
      sorte[j] = z
    }
    const max = Math.max(this.groesste[0], this.groesste[1], this.groesste[2])

    let gross = 0, klein = 0
    for (let i = 0; i < sorte.length; i++) {
      const z = sorte[i]
      const istGross = z.wert > max * GROSS_AB && gross < GROSS_MAX
      if (!istGross && klein >= KLEIN_MAX) continue
      if (z.neu || istGross !== z.gross) {
        z.gross = istGross
        const groesse = istGross ? Math.min(34, 17 + 3 * Math.log10(1 + z.wert)) * s : Math.min(22, 12 + 1.8 * Math.log10(1 + z.wert)) * s
        schreibe(z.bild, formatZahl(z.wert), Math.round(groesse), this.dpr,
          z.crit || istGross ? '#fffbe0' : '#ffffff', z.crit || istGross ? '#ffc400' : ELEMENT_COLORS[z.element].css, istGross)
        z.neu = false
      }
      project(z.x, z.y, z.z, p)
      if (!p.visible) continue
      const u = z.alter / (istGross ? 1.0 : 0.75)
      const pop = z.alter < 0.14 ? 0.6 + 0.4 * easeBack(z.alter / 0.14) : 1
      // Platz suchen: erst an Ort und Stelle, dann darüber, darunter, seitlich
      const bw = z.bild.w * 0.86, bh = z.bild.h * (istGross ? 0.8 : 0.68)
      const bx = p.x + z.dx * u, by = p.y - (1 - (1 - u) * (1 - u)) * 26 * s
      let x = bx, y = by, frei = false
      for (let v = 0; v < 5 && !frei; v++) {
        x = bx + (v === 3 ? -bw : v === 4 ? bw : 0)
        y = by + (v === 1 ? -bh : v === 2 ? bh : 0)
        frei = !this.belegt(x, y, bw, bh)
      }
      if (!frei) continue
      this.belege(x, y, bw, bh)
      if (istGross) gross++
      else klein++
      g.globalAlpha = u > 0.72 ? (1 - u) / 0.28 : 1
      this.blit(z.bild, x, y, pop, istGross ? (z.dx > 0 ? 0.08 : -0.08) : 0)
    }
    g.globalAlpha = 1
  }

  private belege(x: number, y: number, w: number, h: number): void {
    const b = this.boxen, i = this.nBox++ * 4
    b[i] = x; b[i + 1] = y; b[i + 2] = w; b[i + 3] = h
  }

  private belegt(x: number, y: number, w: number, h: number): boolean {
    const b = this.boxen
    for (let i = 0; i < this.nBox * 4; i += 4) if (Math.abs(x - b[i]) * 2 < w + b[i + 2] && Math.abs(y - b[i + 1]) * 2 < h + b[i + 3]) return true
    return false
  }

  /** Mitte und Größe des Kombo-Namens */
  private komboOrt(w: number, h: number): [number, number, number] {
    if (this.bossT <= 0) return [w / 2, h * 0.17, 1]
    return [Math.max(w * 0.17, this.kombo.titel.w * 0.28 + 12), h * 0.37, 0.5]
  }

  private drawKombo(dt: number, w: number, h: number): void {
    const k = this.kombo
    if (k.t > 1.7) return
    const g = this.ctx, s = this.skala
    if (k.neu) {
      schreibe(k.titel, k.name.toUpperCase() + '!', Math.round(62 * s), this.dpr, '#ffffff', k.a, false, k.b)
      schreibe(k.zeile, k.n > 1 ? `KOMBO · ${formatZahl(k.n)} Gegner` : 'KOMBO', Math.round(20 * s), this.dpr, '#ffffff', k.b, false)
      k.neu = false
    }
    const t = k.t
    k.t += dt
    const rein = Math.min(1, t / 0.18)
    const sc = 1 + (1 - rein) * 1.3 + Math.max(0, t - 0.18) * 0.04
    const alpha = Math.min(1, rein * 1.5) * (t > 1.3 ? Math.max(0, 1 - (t - 1.3) / 0.4) : 1)
    const [ox, oy, m] = this.komboOrt(w, h)
    g.save()
    g.translate(ox, oy); g.scale(m, m)
    const cx = 0, cy = 0
    g.globalAlpha = alpha
    // schräge Farbstreifen hinter dem Namen
    const bw = k.titel.w * 0.62 * Math.min(1, t / 0.22)
    for (let i = 0; i < 2; i++) {
      const grad = g.createLinearGradient(cx - bw, 0, cx + bw, 0)
      const farbe = i ? k.b : k.a
      grad.addColorStop(0, farbe + '00')
      grad.addColorStop(0.5, farbe + 'cc')
      grad.addColorStop(1, farbe + '00')
      g.fillStyle = grad
      const y = cy + (i ? 25 : -28) * s
      g.beginPath()
      g.moveTo(cx - bw, y + 3 * s); g.lineTo(cx + bw, y - 9 * s); g.lineTo(cx + bw * 0.8, y - 3 * s); g.lineTo(cx - bw * 0.8, y + 9 * s)
      g.fill()
    }
    this.blit(k.titel, cx, cy, sc, -0.05)
    this.blit(k.zeile, cx, cy + 56 * s, 1, -0.05)
    g.restore()
    g.globalAlpha = 1
  }

  private drawKette(dt: number, w: number, h: number): void {
    const k = this.kette
    if (k.t > 2.5 || k.n < 2) return
    const s = this.skala
    if (k.neu) {
      const stufe = k.n >= 200 ? ['#fff0f6', '#ff3d7a'] : k.n >= 50 ? ['#fff6d0', '#ff8a1f'] : ['#ffffff', '#ffd34a']
      schreibe(k.zahl, formatZahl(k.n), Math.round(Math.min(68, 36 + 11 * Math.log10(k.n)) * s), this.dpr, stufe[0], stufe[1], false)
      schreibe(k.wort, 'KETTE', Math.round(19 * s), this.dpr, '#ffffff', stufe[1], false)
      k.neu = false
    }
    const t = k.t
    k.t += dt
    const g = this.ctx
    const sc = 1 + Math.max(0, 1 - t / 0.16) * 0.35
    const x = w - 34 * s - k.zahl.w / 2, y = h * 0.34
    g.globalAlpha = t > 1.9 ? Math.max(0, 1 - (t - 1.9) / 0.6) : 1
    this.blit(k.zahl, x, y, sc, -0.08)
    this.blit(k.wort, x, y + k.zahl.h * 0.5, 1, -0.08)
    // Restzeit-Balken
    const bw = 90 * s * Math.max(0, 1 - t / 2.5)
    g.fillStyle = KONTUR
    g.fillRect(x - bw / 2 - 2, y + k.zahl.h * 0.5 + 15 * s, bw + 4, 7 * s)
    g.fillStyle = '#ffd34a'
    g.fillRect(x - bw / 2, y + k.zahl.h * 0.5 + 15 * s + 2, bw, 7 * s - 4)
    g.globalAlpha = 1
  }

  private drawScharf(dt: number, w: number, h: number): void {
    const k = this.scharf
    if (k.t > 0.9) return
    const s = this.skala
    if (k.neu) {
      schreibe(k.bild, 'Haarscharf!', Math.round(36 * s), this.dpr, '#ffffff', '#6fd8ff', false, '#2563c9')
      k.neu = false
    }
    const t = k.t
    k.t += dt
    const g = this.ctx
    const rein = Math.min(1, t / 0.14)
    g.globalAlpha = t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.25) : 1
    this.blit(k.bild, w / 2 + (1 - rein) * 80 * s, h * 0.31 - t * 14 * s, 0.7 + 0.3 * easeBack(rein), -0.07)
    g.globalAlpha = 1
  }
}
