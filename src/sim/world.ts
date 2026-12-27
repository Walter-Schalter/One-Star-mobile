// Kern der Spiellogik: Zustand, Schaden, Bewegung, Beute. Fester Takt, kein DOM, kein Three.js.
import { CELL, FLOOR, Grid, VOID } from './grid'
import { Rng } from './rng'
import type {
  Build, Chest, ComboId, Companion, EliteAffix, Element, Enemy, EnemyKind, Field, FieldKind, GameEvent, Hero, Input,
  MaterialId, Objective, Pickup, PickupKind, ProjKind, Projectile, Seal, SkillId, Telegraph,
} from './types'
import { dmgAt, ELITE, ENEMIES, hpAt } from '../data/enemies'
import { RANK_DMG, SKILLS, rankSize } from '../data/skills'
import { WEAPONS } from '../data/weapons'
import { castSkill, updateFields, updateProjectiles, updateSkills } from './skills'
import { updateEnemies } from './enemies'
import { updateCompanions, makeCompanions } from './companions'
import { updateDirector } from './director'
import type { FloorSpec } from './director'

export const DT = 1 / 60
export const MAX_ENEMIES = 320
const MAX_PICKUPS = 500
const SEAL_HP = 2200

export interface HurtOpts {
  /** Woher der Treffer kommt (für Schildblock und Rückstoß) */
  fx?: number; fz?: number
  knock?: number
  /** Umgeht Schilde */
  pierce?: boolean
  noCombo?: boolean
  /** Schaden über Zeit: keine Zahl pro Tick aufblasen, kein Aufblitzen */
  dot?: boolean
  big?: boolean
  canCrit?: boolean
  /** Verursacher: Held (Standard) oder Companion */
  by?: 'held' | 'runa' | 'brumm'
}

export class World {
  time = 0
  rng: Rng
  hero: Hero
  enemies: Enemy[] = []
  projectiles: Projectile[] = []
  fields: Field[] = []
  telegraphs: Telegraph[] = []
  pickups: Pickup[] = []
  companions: Companion[] = []
  seals: Seal[] = []
  chests: Chest[] = []
  events: GameEvent[] = []
  objective: Objective
  exit = { x: 0, z: 0, open: false }
  /** Held hat den offenen Ausgang betreten */
  left = false
  /** Trefferstopp: Restzeit, in der die Welt steht */
  freeze = 0
  /** Zeitlupe für Gegner: Restzeit */
  slow = 0
  kills = 0
  streak = 0
  streakT = 0
  /** Fähigkeiten seit Etagenbeginn (Echo) */
  casts = 0
  /** Ultimates und Kombos dieser Etage, die Gefährten reagieren darauf */
  ults = 0; combos = 0; walls = 0
  avatarKills = 0
  combosSeen: Partial<Record<ComboId, number>> = {}
  /** einmal je Etage */
  turmherzUsed = false
  phoenixUsed = false
  hpMult: number
  might = 1
  dmgMult: number
  /** Regie: siehe director.ts */
  dir = { t: 0, wave: 0, cd: 0, quiet: 0, bossId: 0, spawned: 0 }
  echoes: { t: number; skill: SkillId; x: number; z: number }[] = []
  delayed: { t: number; fn: () => void }[] = []
  private ids = 1
  private comboCd: Partial<Record<ComboId, number>> = {}
  private flowT = 0
  private head: Int32Array
  private nextIdx = new Int32Array(1024)
  private res = { x: 0, z: 0, hit: false, nx: 0, nz: 0 }

  constructor(public grid: Grid, public build: Build, public spec: FloorSpec, seed: number) {
    this.rng = new Rng(seed)
    this.hpMult = hpAt(spec.floor) * spec.hpScale
    this.dmgMult = dmgAt(spec.floor) * spec.dmgScale
    // -1 = leer. Mit 0 liefe near() vor dem ersten Schritt endlos im Kreis
    this.head = new Int32Array(grid.w * grid.h).fill(-1)
    const s = spec.start
    this.hero = {
      x: s.x, z: s.z, px: s.x, pz: s.z, vx: 0, vz: 0, dir: -Math.PI / 2, hp: build.maxHp, dead: false,
      dodgeT: 0, dodgeDx: 0, dodgeDz: 0, dodgeCharges: 1, dodgeCd: 0, iframes: 0, shield: 0,
      cd: [0, 0, 0, 0], cdMax: [1, 1, 1, 1], attackCd: 0, attackStep: 0, sinceAttack: 9, whirl: 0, whirlSpent: 0,
      thrust: 0, thrustDx: 0, thrustDz: 0, thrustDist: 0, avatar: 0, castT: 0, castSkill: null, hurtT: 0,
    }
    this.exit.x = spec.exit.x; this.exit.z = spec.exit.z
    this.objective = { ...spec.objective }
    this.might = this.calcMight()
    this.seals = spec.seals.map((p) => ({ id: this.ids++, x: p.x, z: p.z, hp: SEAL_HP * this.hpMult, maxHp: SEAL_HP * this.hpMult, flash: 0, dead: false, guard: spec.guard, guardMax: spec.guard }))
    this.chests = spec.chests.map((p) => ({ x: p.x, z: p.z, open: false }))
    this.companions = makeCompanions(this)
    grid.flow(s.x, s.z)
  }

  id(): number { return this.ids++ }
  has(node: string): boolean { return this.build.nodes.has(node) }
  emit(ev: GameEvent): void { if (this.events.length < 4000) this.events.push(ev) }
  after(t: number, fn: () => void): void { this.delayed.push({ t, fn }) }

  /** Stärke des Helden im Verhältnis zur Etage: 1 = passend. Starke Helden bekommen viel mehr Gegner. */
  private calcMight(): number { return ((this.build.power / 10) * Math.pow(RANK_DMG, this.build.weaponRank - 1)) / this.hpMult }
  setBuild(b: Build): void {
    const f = this.hero.hp / this.build.maxHp
    this.build = b
    this.might = this.calcMight()
    if (!this.hero.dead) this.hero.hp = Math.min(b.maxHp, Math.max(1, f * b.maxHp))
    this.companions = makeCompanions(this, this.companions)
  }

  /** Schaden und Größe einer Fähigkeit mit Rang. */
  skill(id: SkillId): { dmg: number; size: number } {
    const rank = this.build.ranks[id] ?? 1
    return { dmg: SKILLS[id].dmg * Math.pow(RANK_DMG, rank - 1), size: rankSize(rank) * (this.hero.avatar > 0 ? 1.35 : 1) }
  }

  step(input: Input): void {
    this.time += DT
    if (input.dodge) this.dodgeBuf = 0.16
    if (this.freeze > 0) {
      // Trefferstopp: alles steht, aber Tastendrücke gehen nicht verloren
      this.freeze -= DT
      for (let i = 0; i < 4; i++) if (input.cast[i]) this.castBuf[i] = 0.25
      for (const e of this.enemies) { e.px = e.x; e.pz = e.z }
      for (const p of this.projectiles) { p.px = p.x; p.pz = p.z }
      for (const p of this.pickups) { p.px = p.x; p.pz = p.z }
      for (const c of this.companions) { c.px = c.x; c.pz = c.z }
      this.hero.px = this.hero.x; this.hero.pz = this.hero.z
      return
    }
    if (this.slow > 0) this.slow -= DT
    /** Zeit für Gegner */
    const edt = this.slow > 0 ? DT * 0.35 : DT
    this.rebuildHash()
    this.flowT -= DT
    if (this.flowT <= 0) { this.flowT = 0.2; this.grid.flow(this.hero.x, this.hero.z) }
    for (let i = this.delayed.length - 1; i >= 0; i--) {
      const d = this.delayed[i]
      if ((d.t -= DT) <= 0) { this.delayed.splice(i, 1); d.fn() }
    }
    this.updateHero(input)
    updateSkills(this)
    updateFields(this, DT, input)
    updateProjectiles(this, DT, edt)
    updateCompanions(this)
    updateEnemies(this, edt)
    this.updateTelegraphs(edt)
    this.updatePickups()
    updateDirector(this)
    if (this.dying) { this.dying = false; if (this.objective.done) this.hero.hp = 1; else this.heroDown() }
    if (this.streakT > 0 && (this.streakT -= DT) <= 0) this.streak = 0
    for (const k in this.comboCd) this.comboCd[k as ComboId]! -= DT
    let n = 0
    for (const e of this.enemies) if (!e.dead) this.enemies[n++] = e
    this.enemies.length = n
  }

  // ───────────────────────── Held ─────────────────────────
  private updateHero(input: Input): void {
    const h = this.hero, b = this.build
    h.px = h.x; h.pz = h.z
    if (h.dead) return
    const ml = Math.hypot(input.mx, input.mz)
    const mx = ml > 1 ? input.mx / ml : input.mx, mz = ml > 1 ? input.mz / ml : input.mz
    h.iframes = Math.max(0, h.iframes - DT)
    h.hurtT = Math.max(0, h.hurtT - DT)
    h.castT = Math.max(0, h.castT - DT)
    h.sinceAttack += DT
    if (h.avatar > 0) h.avatar -= DT
    for (let i = 0; i < 4; i++) if (h.cd[i] > 0 && (h.cd[i] -= DT) <= 0) this.emit({ e: 'ready', slot: i })
    const maxCharges = this.has('kp1') ? 2 : 1
    if (h.dodgeCharges < maxCharges && (h.dodgeCd -= DT) <= 0) { h.dodgeCharges++; h.dodgeCd = 1.05 }

    const aim = Math.atan2(input.az - h.z, input.ax - h.x)
    this.dodgeBuf -= DT
    if (this.dodgeBuf > 0 && h.dodgeT <= 0 && h.dodgeCharges > 0 && h.thrust <= 0) {
      const dl = ml > 0.1 ? 1 : 0
      h.dodgeDx = dl ? mx / (Math.hypot(mx, mz) || 1) : Math.cos(aim)
      h.dodgeDz = dl ? mz / (Math.hypot(mx, mz) || 1) : Math.sin(aim)
      h.dodgeT = 0.2
      this.dodgeBuf = 0
      if (h.dodgeCharges === maxCharges) h.dodgeCd = 1.05
      h.dodgeCharges--
      h.iframes = Math.max(h.iframes, 0.3)
      this.emit({ e: 'dodge', x: h.x, z: h.z, dx: h.dodgeDx, dz: h.dodgeDz })
      if (this.threatened()) this.perfect()
    }
    let vx: number, vz: number
    if (h.thrust > 0) { vx = h.thrustDx * 30; vz = h.thrustDz * 30 }
    else if (h.dodgeT > 0) {
      h.dodgeT -= DT
      vx = h.dodgeDx * 25; vz = h.dodgeDz * 25
      this.dodgeEffects()
    } else {
      let sp = b.speed * (this.spec.curse === 'hast' ? 1.25 : 1) * (h.whirl > 0 ? 1.12 : 1) * (h.avatar > 0 ? 1.15 : 1)
      if (this.fields.length) for (const f of this.fields) if (f.kind === 'eis' && this.d2(f.x, f.z, h.x, h.z) < f.r * f.r) { sp *= 1.35; break }
      // weiche, aber schnelle Beschleunigung
      const k = Math.min(1, DT * 16)
      vx = h.vx + (mx * sp - h.vx) * k; vz = h.vz + (mz * sp - h.vz) * k
    }
    h.vx = vx; h.vz = vz
    this.grid.resolve(h.x + vx * DT, h.z + vz * DT, 0.45, true, this.res)
    h.x = this.res.x; h.z = this.res.z
    if (h.dodgeT <= 0 && h.thrust <= 0) {
      if (h.sinceAttack > 0.3 && h.castT <= 0) {
        if (ml > 0.1) h.dir = turn(h.dir, Math.atan2(mz, mx), DT * 14)
      }
    } else h.dir = Math.atan2(vz, vx)
    // Tastendruck kurz merken: Wer beim Ausweichen oder Sekundenbruchteile zu früh drückt, wirkt trotzdem
    for (let i = 0; i < 4; i++) this.castBuf[i] = input.cast[i] ? 0.25 : this.castBuf[i] - DT
    if (h.thrust <= 0 && h.dodgeT <= 0) {
      for (let i = 0; i < 4; i++) {
        const s = b.slots[i]
        if (this.castBuf[i] > 0 && s && h.cd[i] <= 0 && !(s === 'klingenwirbel' && h.whirl > 0)) {
          this.castBuf[i] = 0
          const cd = SKILLS[s].cd * (1 - b.haste)
          h.cd[i] = h.cdMax[i] = cd
          h.castT = SKILLS[s].ult ? 0.55 : 0.28
          h.castSkill = s
          h.dir = aim
          this.casts++
          if (SKILLS[s].ult) this.ults++
          castSkill(this, s, input.ax, input.az, i, 1)
          if (b.gear.has('echohandschuhe') && this.casts % 4 === 0) this.echoes.push({ t: 0.45, skill: s, x: input.ax, z: input.az })
          if (this.has('lw2') && this.casts % 3 === 0) this.echoes.push({ t: 0.9, skill: s, x: input.ax, z: input.az })
        }
      }
    }
    for (let i = this.echoes.length - 1; i >= 0; i--) {
      const q = this.echoes[i]
      if ((q.t -= DT) <= 0) { this.echoes.splice(i, 1); if (q.skill !== 'phasensprung' && q.skill !== 'donnerstoss') castSkill(this, q.skill, q.x, q.z, -1, 0.7); else this.explode(q.x, q.z, 3.4, this.skill(q.skill).dmg * 0.7, SKILLS[q.skill].element, { big: 1 }) }
    }
    this.autoAttack(aim)
    if (this.exit.open && !this.left && this.d2(h.x, h.z, this.exit.x, this.exit.z) < 2.2 * 2.2) this.left = true
  }

  private dodgeEffects(): void {
    const h = this.hero
    if (this.build.gear.has('glutmantel') && Math.floor(h.dodgeT * 20) !== Math.floor((h.dodgeT + DT) * 20))
      this.addField('feuer', h.x, h.z, 1.5, 3.5, 0.9, 'feuer')
    const step = this.has('kp3'), pull = this.build.gear.has('rissstiefel')
    if (!step && !pull) return
    for (const e of this.near(h.x, h.z, 1.9)) {
      if (e.cdB > this.time) continue
      e.cdB = this.time + 0.3
      if (step) this.hurt(e, 2.2, 'klinge', { fx: h.x, fz: h.z, knock: 2, pierce: true })
      if (pull && !this.anchored(e)) { e.kx = h.dodgeDx * 20; e.kz = h.dodgeDz * 20; e.stun = Math.max(e.stun, 0.5) }
    }
  }

  /** Normale Schläge gehen automatisch auf den nächsten Gegner, bevorzugt in Mausrichtung. */
  private autoAttack(aim: number): void {
    const h = this.hero
    h.attackCd -= DT
    if (h.attackCd > 0 || h.whirl > 0 || h.thrust > 0 || h.dodgeT > 0) return
    const w = WEAPONS[this.build.weapon]
    const big = h.avatar > 0 ? 1.6 : 1
    const r = w.r * big
    let best: { x: number; z: number } | null = null, bs = 1e9
    for (const e of this.near(h.x, h.z, r + 0.9)) {
      if (e.spawn < 0.6 || e.state === 'fall') continue
      const d = Math.sqrt(this.d2(e.x, e.z, h.x, h.z)) - e.r
      if (d > r) continue
      if (w.id === 'sternbogen' && !this.grid.sight(h.x, h.z, e.x, e.z)) continue
      const s = d + Math.abs(angDiff(Math.atan2(e.z - h.z, e.x - h.x), aim)) * 1.1
      if (s < bs) { bs = s; best = e }
    }
    for (const s of this.seals) if (!s.dead && this.d2(s.x, s.z, h.x, h.z) < (r + 1) * (r + 1) && bs > 3) best = s
    if (!best) return
    const dir = Math.atan2(best.z - h.z, best.x - h.x)
    h.dir = dir
    h.attackCd = w.cd
    h.sinceAttack = 0
    const step = h.attackStep++
    const dmg = w.dmg * Math.pow(RANK_DMG, this.build.weaponRank - 1) * (h.avatar > 0 ? 1.8 : 1)
    const third = step % 3 === 2
    if (w.id === 'sternbogen') {
      for (let i = -1; i <= 1; i++) this.shoot('pfeil', h.x, h.z, dir + i * 0.12, 27, dmg * 0.62, { life: 0.55, pierce: 3, r: 0.4, element: 'klinge' })
      if (step % 6 === 5) for (let i = 0; i < 6; i++) {
        const a = this.rng.range(0, 6.28), q = this.rng.range(0, 3)
        const x = best.x + Math.cos(a) * q, z = best.z + Math.sin(a) * q
        this.after(0.12 * i + 0.2, () => this.explode(x, z, 1.7, dmg * 0.9, 'klinge', { big: 0 }))
      }
      this.emit({ e: 'swing', weapon: w.id, x: h.x, z: h.z, dir, arc: 0.4, r: 1.4, step: step % 3 })
      return
    }
    let arc = w.arc, reach = r, mult = dmg
    if (w.id === 'startklinge' && third) { arc = 3.6; reach *= 1.15; mult *= 1.7 }
    this.emit({ e: 'swing', weapon: w.id, x: h.x, z: h.z, dir, arc, r: reach, step: step % 3 })
    const cx = w.id === 'turmhammer' ? h.x + Math.cos(dir) * 1.6 : h.x, cz = w.id === 'turmhammer' ? h.z + Math.sin(dir) * 1.6 : h.z
    let n = 0
    for (const e of this.near(cx, cz, reach + 0.9)) {
      const dx = e.x - cx, dz = e.z - cz
      if (Math.hypot(dx, dz) - e.r > reach) continue
      if (arc < 6 && Math.abs(angDiff(Math.atan2(dz, dx), dir)) > arc / 2 + 0.25 && Math.hypot(dx, dz) > e.r + 0.7) continue
      this.hurt(e, mult, 'klinge', { fx: h.x, fz: h.z, knock: w.knock * (third ? 1.6 : 1), canCrit: true, big: third && w.id !== 'sturmdolche' })
      n++
    }
    this.hurtSeals(cx, cz, reach, mult)
    if (n && w.id === 'turmhammer') this.freeze = Math.max(this.freeze, 0.03)
    if (w.id === 'sturmdolche' && step % 5 === 4)
      for (let i = -2; i <= 2; i++) this.shoot('klinge', h.x, h.z, dir + i * 0.24, 19, dmg * 1.5, { life: 0.5, pierce: 4, r: 0.5, element: 'klinge' })
    if (w.id === 'turmhammer' && third) {
      this.emit({ e: 'ring', x: cx, z: cz, r: 7.5 * big, element: 'stein' })
      for (const e of this.near(cx, cz, 7.5 * big)) this.hurt(e, mult * 0.6, 'stein', { fx: cx, fz: cz, knock: 9, pierce: true })
    }
  }

  damageHero(mult: number, fx: number, fz: number): boolean {
    const h = this.hero
    // Aufgabe erfüllt: Der Sieg gehört dem Spieler, nichts kann ihn mehr nehmen
    if (h.dead || this.objective.done) return false
    if (h.iframes > 0 || h.thrust > 0) {
      if (h.dodgeT > 0 || (h.iframes > 0 && h.hurtT <= 0)) this.perfect()
      return false
    }
    let dmg = mult * this.dmgMult * (h.avatar > 0 ? 0.4 : 1) * (h.whirl > 0 ? 0.6 : 1) * this.rng.range(0.9, 1.1)
    if (h.shield > 0) { const s = Math.min(h.shield, dmg); h.shield -= s; dmg -= s }
    dmg = this.guard(dmg)
    h.hp -= dmg
    h.iframes = 0.4
    h.hurtT = 0.4
    const l = Math.hypot(h.x - fx, h.z - fz) || 1
    this.emit({ e: 'heroHit', dmg, dx: (h.x - fx) / l, dz: (h.z - fz) / l })
    if (h.hp <= 0) this.dying = true
    return true
  }
  /** Brumm fängt einen Teil des Schadens ab (Knoten „Das übernehme ich“). */
  private guard(dmg: number): number {
    const c = this.companions.find((q) => q.id === 'brumm' && q.down <= 0)
    if (!c || !this.mate('brumm', 'br9') || this.d2(c.x, c.z, this.hero.x, this.hero.z) > 144) return dmg
    c.hp -= dmg * 0.3
    return dmg * 0.65
  }
  /** Hat ein Gefährte diesen Knoten eingeschaltet? */
  mate(id: 'runa' | 'brumm', node: string): boolean { return this.build.companions.some((c) => c.id === id && c.nodes.has(node)) }
  /** Schlägt genau jetzt etwas zu? Dann war das Ausweichen haarscharf. */
  private threatened(): boolean {
    const h = this.hero
    for (const e of this.near(h.x, h.z, 1.6)) if (e.state === 'angriff' || (e.state === 'ziel' && e.t < 0.22 && e.kind !== 'werfer' && e.kind !== 'rufer')) return true
    for (const t of this.telegraphs) if (t.hostile && t.dur - t.t < 0.28 && inTelegraph(t, h.x, h.z, 0.35)) return true
    for (const p of this.projectiles) if (p.hostile && p.kind !== 'gegnerwurf' && this.d2(p.x, p.z, h.x, h.z) < 6) return true
    return false
  }
  /** Leben auf null: entschieden wird am Ende des Schritts, damit ein gleichzeitiger Sieg zählt */
  private dying = false
  private perfectCd = 0
  private castBuf = [0, 0, 0, 0]
  private dodgeBuf = 0
  /** Kettenbrand: begrenzt die Zahl der Folgeexplosionen je Sekunde */
  private chainT = 0
  private perfect(): void {
    if (this.time < this.perfectCd) return
    this.perfectCd = this.time + 1
    const h = this.hero
    this.emit({ e: 'perfect', x: h.x, z: h.z })
    h.dodgeCharges = this.has('kp1') ? 2 : 1
    if (this.has('kp2')) {
      this.slow = Math.max(this.slow, 1.6)
      for (let i = 0; i < 4; i++) h.cd[i] = Math.max(0.01, h.cd[i] - 1.5)
    }
  }
  private heroDown(): void {
    const h = this.hero
    if (this.has('px1') && !this.phoenixUsed) {
      this.phoenixUsed = true
      h.hp = this.build.maxHp * 0.6; h.iframes = 2.5
      this.emit({ e: 'revive', how: 'phoenix' })
      this.explode(h.x, h.z, 9, 14, 'feuer', { big: 3, knock: 14 })
      this.addField('feuer', h.x, h.z, 5, 6, 1.6, 'feuer')
      return
    }
    if (this.build.gear.has('turmherz') && !this.turmherzUsed) {
      this.turmherzUsed = true
      h.hp = this.build.maxHp * 0.45; h.iframes = 2.5; h.shield = this.build.maxHp * 0.4
      this.emit({ e: 'revive', how: 'turmherz' })
      for (const e of this.near(h.x, h.z, 8)) if (!this.anchored(e)) { this.push(e, h.x, h.z, 20); e.stun = 2 }
      return
    }
    h.hp = 0; h.dead = true
    this.emit({ e: 'heroDeath' })
  }
  heal(amount: number): void {
    const h = this.hero
    if (h.dead) return
    const a = Math.min(amount, this.build.maxHp - h.hp)
    if (a <= 0) return
    h.hp += a
    this.emit({ e: 'heal', amount: a })
  }

  // ───────────────────────── Gegner ─────────────────────────
  spawn(kind: EnemyKind, x: number, z: number, elite: EliteAffix | null = null, leader = false): Enemy | null {
    if (this.objective.done) return null
    if (this.enemies.length >= MAX_ENEMIES) return null
    const d = ENEMIES[kind], q = elite ? ELITE[elite] : null
    // Anführer sind alle ähnlich zäh, damit kein schwerer Typ zum heimlichen Boss wird
    const hp = this.hpMult * (leader ? (9800 + 38 * d.hp) * (elite === 'riesig' ? 1.3 : 1) : d.hp * (q ? q.hp : 1))
    const scale = (q ? q.scale : 1) * (leader ? 1.15 : 1)
    const e: Enemy = {
      id: this.ids++, kind, elite, leader, x, z, px: x, pz: z, vx: 0, vz: 0, kx: 0, kz: 0, y: 0, vy: 0,
      dir: Math.atan2(this.hero.z - z, this.hero.x - x), r: d.r * scale, scale, hp, maxHp: hp,
      dmg: d.dmg * (q ? q.dmg : 1), speed: d.speed * (this.spec.curse === 'hast' ? 1.35 : 1) * (q ? q.speed : 1) * this.rng.range(0.88, 1.12), spawn: 0,
      burn: 0, burnDmg: 0, frozen: 0, chill: 0, stun: 0, shielded: 0, held: 0, state: 'lauf', t: 0, tx: 0, tz: 0,
      los: true, losT: 0, flash: 0, dotSum: 0, dotN: 0, phase: this.rng.range(0, 6.28), bossPhase: 1, attack: '', data: 0, dead: false, cdA: this.rng.range(0.5, 2.5), cdB: 0,
    }
    this.enemies.push(e)
    this.dir.spawned++
    this.emit({ e: 'spawn', x, z, kind, elite: !!elite })
    return e
  }
  isBoss(e: Enemy): boolean { return e.kind === 'waechter' || e.kind === 'spiegel' }
  /** Lässt sich nicht herumschleudern */
  anchored(e: Enemy): boolean { return this.isBoss(e) }

  /** Rückstoß von einem Punkt weg (negativ = heran). */
  push(e: Enemy, fx: number, fz: number, force: number): void {
    if (this.anchored(e)) return
    const mass = Math.min(0.92, ENEMIES[e.kind].mass + (e.elite === 'riesig' ? 0.35 : e.elite ? 0.15 : 0))
    let dx = e.x - fx, dz = e.z - fz
    const l = Math.hypot(dx, dz)
    if (l < 0.01) { dx = this.rng.range(-1, 1); dz = this.rng.range(-1, 1) } else { dx /= l; dz /= l }
    const f = force * (1 - mass) * (this.onIce(e) ? 1.8 : 1)
    e.kx += dx * f; e.kz += dz * f
    const s = Math.hypot(e.kx, e.kz)
    if (s > 34) { e.kx *= 34 / s; e.kz *= 34 / s }
  }
  onIce(e: Enemy): boolean {
    for (const f of this.fields) if (f.kind === 'eis' && this.d2(f.x, f.z, e.x, e.z) < f.r * f.r) return true
    return false
  }

  /** Zentraler Schaden an Gegnern. mult = Vielfaches der Grundstärke. */
  hurt(e: Enemy, mult: number, element: Element, o: HurtOpts = {}): void {
    if (e.dead || e.state === 'fall') return
    let dmg = this.build.power * mult * (o.dot ? 1 : this.rng.range(0.88, 1.12))
    const h = this.hero
    const fx = o.fx ?? h.x, fz = o.fz ?? h.z
    // Schildträger blocken von vorn
    if (e.kind === 'schild' && !o.pierce && !o.dot && e.frozen <= 0 && e.stun <= 0 && !e.held) {
      if (Math.abs(angDiff(Math.atan2(fz - e.z, fx - e.x), e.dir)) < 1.1) {
        dmg *= 0.15
        this.emit({ e: 'blocked', x: e.x, z: e.z, dir: e.dir })
        o = { ...o, knock: (o.knock ?? 0) * 0.3, noCombo: true }
      }
    }
    if (e.shielded > 0) dmg *= 0.3
    let crit = false
    if (o.canCrit !== false && !o.dot && this.rng.chance(this.build.crit)) { crit = true; dmg *= this.build.critMult }
    if (!o.noCombo && !o.dot) {
      if (e.frozen > 0 && (element === 'klinge' || element === 'stein')) {
        dmg *= 3
        e.frozen = 0; e.chill = 1
        this.combo('zersplittern', e.x, e.z, 1)
        this.emit({ e: 'explosion', x: e.x, z: e.z, r: 1.6, element: 'frost', big: 0 })
        const n = this.has('fr1') ? 5 : 2
        for (let i = 0; i < n; i++) this.shoot('splitter', e.x, e.z, this.rng.range(0, 6.28), 15, mult * 0.45, { life: 0.4, pierce: 1, r: 0.35, element: 'frost', ignore: e.id })
      } else if ((element === 'feuer' && (e.frozen > 0 || e.chill > 0)) || (element === 'frost' && e.burn > 0)) {
        const keep = this.has('px3')
        if (!keep) { e.frozen = 0; e.chill = 0; e.burn = 0 }
        dmg *= 1.8
        if (this.combo('thermoschock', e.x, e.z, 1)) {
          this.addField('dampf', e.x, e.z, 3.4, 2.2, 0.55, 'frost')
          this.emit({ e: 'explosion', x: e.x, z: e.z, r: 3.4, element: 'frost', big: 1 })
          for (const o2 of this.near(e.x, e.z, 3.4)) if (o2 !== e) this.hurt(o2, mult * 0.8, 'stein', { fx: e.x, fz: e.z, knock: 6, noCombo: true, pierce: true })
          if (keep) this.chain(e.x, e.z, 5, 2.5)
        }
      }
    }
    e.hp -= dmg
    if (!o.dot) e.flash = 0.12
    if (o.knock) this.push(e, fx, fz, o.knock)
    const kill = e.hp <= 0
    if (o.dot) { e.dotSum += dmg; e.dotN++ }
    // Schaden über Zeit nur jede dritte Teilwunde anzeigen, sonst ertrinkt das Bild in kleinen Zahlen
    if (!o.dot || (e.dotN >= 3 && !kill)) {
      this.emit({ e: 'hit', x: e.x, z: e.z, y: e.y + e.scale * 1.2, dmg: o.dot ? e.dotSum : dmg, crit, element, kill, big: !!o.big || crit, id: e.id })
      if (o.dot) { e.dotSum = 0; e.dotN = 0 }
    }
    if (kill) {
      const over = -e.hp / e.maxHp
      if (this.has('sw4') && over > 0.02 && !o.dot && !o.noCombo) {
        // Überschlag: überschüssiger Schaden springt weiter
        let best: Enemy | null = null, bd = 16
        for (const q of this.near(e.x, e.z, 4)) { const d = this.d2(q.x, q.z, e.x, e.z); if (q !== e && !q.dead && d < bd) { bd = d; best = q } }
        const rest = -e.hp / this.build.power
        this.kill(e, element, fx, fz, over)
        if (best) { this.emit({ e: 'beam', x: e.x, z: e.z, x2: best.x, z2: best.z, element: 'klinge', w: 0.3 }); this.hurt(best, Math.min(rest, mult * 6), element, { fx: e.x, fz: e.z, noCombo: false, canCrit: false }) }
        return
      }
      this.kill(e, element, fx, fz, over)
    }
  }

  ignite(e: Enemy, dmg: number, dur = 3): void { e.burn = Math.max(e.burn, dur); e.burnDmg = Math.max(e.burnDmg, dmg) }
  freezeEnemy(e: Enemy, dur: number): void {
    if (this.isBoss(e)) { e.chill = Math.max(e.chill, dur); return }
    e.frozen = Math.max(e.frozen, e.elite ? dur * 0.6 : dur)
    e.state = 'lauf'; e.t = 0
  }

  kill(e: Enemy, element: Element, fx: number, fz: number, overkill = 0, silent = false): void {
    if (e.dead) return
    e.dead = true
    this.kills++
    this.streak++
    this.streakT = 2.5
    if (this.streak % 25 === 0) this.emit({ e: 'streak', n: this.streak })
    const l = Math.hypot(e.x - fx, e.z - fz) || 1
    if (!silent) this.emit({ e: 'death', x: e.x, z: e.z, y: e.y, kind: e.kind, scale: e.scale, dx: (e.x - fx) / l, dz: (e.z - fz) / l, overkill, element, frozen: e.frozen > 0, elite: !!e.elite })
    const h = this.hero
    // Beute
    const d = ENEMIES[e.kind]
    this.drop('funke', e.x, e.z, d.xp * (e.elite ? 8 : 1) * (e.leader ? 2 : 1))
    const lure = this.has('sg5') && e.held ? 2 : 1
    if (d.drop && this.rng.chance(d.dropChance * lure)) this.drop(d.drop, e.x, e.z, 1)
    if (d.drop !== 'splitter' && this.rng.chance(0.25)) this.drop('splitter', e.x, e.z, 1)
    if (e.elite) { this.drop('waechterherz', e.x, e.z, e.leader ? 2 : 1); this.drop('splitter', e.x, e.z, 5); if (d.drop && d.drop !== 'splitter') this.drop(d.drop, e.x, e.z, 3); if (e.elite === 'brennend') this.drop('glutkern', e.x, e.z, 2) }
    if (this.rng.chance(e.elite ? 1 : 0.008 + (h.hp < this.build.maxHp * 0.4 ? 0.02 : 0))) this.drop('herz', e.x, e.z, 1)
    if (this.isBoss(e)) {
      const m: [PickupKind, number][] = [['waechterherz', 4], ['splitter', 14], ['glutkern', 5], ['leerenstaub', 5], ['klingenstahl', 5]]
      for (const [k, n] of m) for (let i = 0; i < 3; i++) this.drop(k, e.x + this.rng.range(-2, 2), e.z + this.rng.range(-2, 2), n)
    }
    // Folgen
    if (e.elite === 'spaltend' && !silent) for (let i = 0; i < 6; i++) this.spawn('huscher', e.x + this.rng.range(-1, 1), e.z + this.rng.range(-1, 1))
    if (e.kind === 'sprenger' && !silent) this.after(0.12, () => this.kesselBlast(e.x, e.z, e.scale))
    if (e.frozen > 0 && this.has('fr1')) for (let i = 0; i < 4; i++) this.shoot('splitter', e.x, e.z, this.rng.range(0, 6.28), 15, this.skill('frostwoge').dmg * 0.6, { life: 0.4, pierce: 2, r: 0.35, element: 'frost', ignore: e.id })
    if ((e.burn > 0 || element === 'feuer') && this.has('fb6') && this.chainT < this.time + 0.5) { this.chainT = Math.max(this.chainT, this.time) + 0.03; this.after(0.14, () => this.explode(e.x, e.z, 2.3, this.skill('feuerball').dmg * 0.35, 'feuer', { big: 0, burn: true })) }
    if (h.whirl > 0 && this.has('kw1') && h.whirlSpent < 7) h.whirl = Math.max(h.whirl, Math.min(h.whirl + 0.09, 2.6))
    if (this.has('sw2')) {
      if (h.avatar <= 0 && ++this.avatarKills >= 80) { this.avatarKills = 0; h.avatar = 9; this.emit({ e: 'revive', how: 'avatar' }) }
    }
    if (this.has('lw1') && !silent && this.rng.chance(0.12)) this.addField('sog', e.x, e.z, 2.6, 0.7, 0.5, 'raum', 0, 9)
    for (const s of this.seals) if (!s.dead && s.guard > 0 && this.d2(s.x, s.z, e.x, e.z) < 13 * 13) { s.guard--; if (s.guard === 0) { this.emit({ e: 'seal', x: s.x, z: s.z, broken: false }); this.push2(s.x, s.z) } break }
    if (this.objective.kind === 'horde' || this.objective.kind === 'probe') this.objective.have++
    else if (this.objective.kind === 'jagd' && e.leader) this.objective.have++
    else if (this.objective.kind === 'sturm' && e.leader) this.objective.have++
    else if (this.objective.kind === 'boss' && this.isBoss(e)) this.objective.have++
  }
  /** Druckwelle, wenn der Schutz eines Siegels fällt. */
  private push2(x: number, z: number): void { for (const q of this.near(x, z, 7)) this.push(q, x, z, 12) }
  kesselBlast(x: number, z: number, scale: number): void {
    const r = 3 * scale
    this.emit({ e: 'explosion', x, z, r, element: 'feuer', big: 1 })
    // Schaden an anderen Gegnern wächst mit der Etage mit, damit die Kettenreaktion immer wirkt
    for (const q of this.near(x, z, r)) if (!q.dead) { q.hp -= ENEMIES.huscher.hp * this.hpMult * 1.6; q.flash = 0.12; this.push(q, x, z, 12); if (q.hp <= 0) this.kill(q, 'feuer', x, z, 0.3) }
    if (this.d2(x, z, this.hero.x, this.hero.z) < (r * 0.75) ** 2) this.damageHero(ENEMIES.sprenger.dmg, x, z)
  }

  /** Kreisexplosion des Helden. */
  explode(x: number, z: number, r: number, mult: number, element: Element, o: { big?: 0 | 1 | 2 | 3; knock?: number; burn?: boolean; wall?: number; freeze?: number; debris?: boolean; noCombo?: boolean } = {}): number {
    this.emit({ e: 'explosion', x, z, r, element, big: o.big ?? 1 })
    let n = 0
    for (const e of this.near(x, z, r + 0.6)) {
      if (Math.sqrt(this.d2(e.x, e.z, x, z)) - e.r > r) continue
      n++
      this.hurt(e, mult, element, { fx: x, fz: z, knock: o.knock ?? 4, big: (o.big ?? 1) >= 2, noCombo: o.noCombo })
      if (e.dead) continue
      if (o.burn) this.ignite(e, mult * 0.16)
      if (o.freeze) this.freezeEnemy(e, o.freeze)
    }
    this.hurtSeals(x, z, r, mult)
    if (o.wall) this.breakWalls(x, z, r * o.wall, element, o.debris)
    return n
  }
  hurtSeals(x: number, z: number, r: number, mult: number): void {
    for (const s of this.seals) {
      if (s.dead || this.d2(s.x, s.z, x, z) > (r + 1) * (r + 1)) continue
      if (s.guard > 0) { if (s.flash <= 0) { s.flash = 0.12; this.emit({ e: 'blocked', x: s.x, z: s.z, dir: Math.atan2(z - s.z, x - s.x) }) } continue }
      const dmg = this.build.power * mult
      s.hp -= dmg; s.flash = 0.12
      this.emit({ e: 'hit', x: s.x, z: s.z, y: 2, dmg, crit: false, element: 'stein', kill: false, big: false, id: s.id })
      if (s.hp <= 0) {
        s.dead = true
        this.emit({ e: 'seal', x: s.x, z: s.z, broken: true })
        this.objective.have++
        for (const e of this.near(s.x, s.z, 9)) this.hurt(e, 8, 'raum', { fx: s.x, fz: s.z, knock: 16, pierce: true })
        this.drop('waechterherz', s.x, s.z, 1); this.drop('splitter', s.x, s.z, 8); this.drop('funke', s.x, s.z, 15); this.drop('herz', s.x, s.z, 1)
      }
    }
  }
  /** Blitz, der von Gegner zu Gegner springt. */
  chain(x: number, z: number, jumps: number, mult: number, by: HurtOpts['by'] = 'held'): void {
    const seen = new Set<number>()
    let cx = x, cz = z
    for (let i = 0; i < jumps; i++) {
      let best: Enemy | null = null, bd = 49
      for (const e of this.near(cx, cz, 7)) { if (seen.has(e.id) || e.dead) continue; const d = this.d2(e.x, e.z, cx, cz); if (d < bd) { bd = d; best = e } }
      if (!best) return
      seen.add(best.id)
      this.emit({ e: 'beam', x: cx, z: cz, x2: best.x, z2: best.z, element: 'blitz', w: 0.35 })
      cx = best.x; cz = best.z
      this.hurt(best, mult, 'blitz', { fx: cx, fz: cz, pierce: true, by })
      best.stun = Math.max(best.stun, this.isBoss(best) ? 0 : 0.25)
    }
  }

  /** Mauern im Kreis brechen. Nur Ultimates und markierte Knoten rufen das auf. */
  breakWalls(x: number, z: number, r: number, element: Element, burning = false): number {
    const g = this.grid
    let n = 0
    for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++)
      for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) {
        const t = g.at(cx, cz)
        if (!g.solid(t)) continue
        const wx = (cx + 0.5) * CELL, wz = (cz + 0.5) * CELL
        if (this.d2(wx, wz, x, z) > (r + 0.7) * (r + 0.7)) continue
        this.breakCell(cx, cz, x, z, element, burning)
        n++
      }
    return n
  }
  breakCell(cx: number, cz: number, fx: number, fz: number, element: Element, burning = false): void {
    const g = this.grid, t = g.at(cx, cz)
    if (!g.solid(t)) return
    g.set(cx, cz, FLOOR)
    this.walls++
    const wx = (cx + 0.5) * CELL, wz = (cz + 0.5) * CELL
    let dx = wx - fx, dz = wz - fz
    const l = Math.hypot(dx, dz) || 1
    dx /= l; dz /= l
    this.emit({ e: 'wall', cx, cz, type: t, dx, dz, element })
    if (this.rng.chance(0.3)) this.drop('splitter', wx, wz, 1)
    for (const e of this.near(wx + dx * 2, wz + dz * 2, 2)) this.hurt(e, 2, 'stein', { fx: wx, fz: wz, knock: 8, pierce: true, noCombo: true })
    if (burning) for (let i = 0; i < 2; i++) {
      const a = Math.atan2(dz, dx) + this.rng.range(-0.9, 0.9)
      this.shoot('truemmer', wx, wz, a, this.rng.range(8, 15), this.skill('feuerball').dmg * 0.5, { life: 0.55, pierce: 9, r: 0.6, element: 'feuer' })
    }
  }

  combo(id: ComboId, x: number, z: number, n: number): boolean {
    this.combosSeen[id] = (this.combosSeen[id] ?? 0) + 1
    if ((this.comboCd[id] ?? 0) > 0) return false
    this.comboCd[id] = 1.2
    this.combos++
    this.emit({ e: 'combo', id, x, z, n })
    if (this.has('kp6')) this.heal(this.build.maxHp * 0.04)
    return true
  }

  // ───────────────────────── Dinge erzeugen ─────────────────────────
  addField(kind: FieldKind, x: number, z: number, r: number, life: number, power: number, element: Element, n = 0, data = 0): Field {
    // Gleichartige kurze Feuerflächen zusammenfassen, damit nie Hunderte übereinander liegen
    if (kind === 'feuer') for (const f of this.fields) if (f.kind === 'feuer' && f.life < 1e6 && this.d2(f.x, f.z, x, z) < (f.r * 0.6) ** 2) { f.t = 0; f.life = Math.max(f.life, life); f.power = Math.max(f.power, power); f.r = Math.max(f.r, r); return f }
    const f: Field = { id: this.ids++, kind, x, z, x2: x, z2: z, vx: 0, vz: 0, r, t: 0, life, power, tick: 0, n, element, data }
    this.fields.push(f)
    if (this.fields.length > 140) { const i = this.fields.findIndex((q) => q.kind === 'feuer' || q.kind === 'eis'); if (i >= 0) this.fields.splice(i, 1) }
    return f
  }
  shoot(kind: ProjKind, x: number, z: number, dir: number, speed: number, power: number, o: { life?: number; pierce?: number; r?: number; element?: Element; hostile?: boolean; size?: number; ignore?: number; src?: string } = {}): Projectile | null {
    if (this.projectiles.length > 400) return null
    const p: Projectile = {
      id: this.ids++, kind, hostile: !!o.hostile, x, z, y: 1, px: x, pz: z, vx: Math.cos(dir) * speed, vz: Math.sin(dir) * speed, vy: 0,
      r: o.r ?? 0.4, t: 0, life: o.life ?? 1, power, pierce: o.pierce ?? 0, hit: new Set(o.ignore ? [o.ignore] : []), element: o.element ?? 'klinge',
      size: o.size ?? 1, tx: 0, tz: 0, src: o.src ?? '',
    }
    this.projectiles.push(p)
    return p
  }
  telegraph(t: Partial<Telegraph> & Pick<Telegraph, 'shape' | 'x' | 'z' | 'r' | 'dur' | 'dmg'>): Telegraph {
    const q: Telegraph = { id: this.ids++, x2: t.x, z2: t.z, r2: 0, dir: 0, arc: 0, t: 0, owner: 0, effect: '', hostile: true, ...t }
    this.telegraphs.push(q)
    return q
  }
  private updateTelegraphs(edt: number): void {
    const h = this.hero
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i]
      t.t += edt
      if (t.t < t.dur) continue
      this.telegraphs.splice(i, 1)
      if (t.dmg > 0 && inTelegraph(t, h.x, h.z, 0.35)) this.damageHero(t.dmg, t.x, t.z)
      if (t.effect === 'glut') { this.emit({ e: 'explosion', x: t.x, z: t.z, r: t.r, element: 'feuer', big: 0 }); this.addField('gefahr', t.x, t.z, t.r * 0.8, 1.6, 5, 'feuer') }
      else if (t.effect) this.emit({ e: 'explosion', x: t.shape === 'linie' ? (t.x + t.x2) / 2 : t.x, z: t.shape === 'linie' ? (t.z + t.z2) / 2 : t.z, r: t.shape === 'linie' ? 2 : t.r, element: t.effect as Element, big: t.r > 5 ? 2 : 1 })
    }
  }

  // ───────────────────────── Beute ─────────────────────────
  drop(kind: PickupKind, x: number, z: number, amount: number): void {
    if (kind === 'funke' && this.pickups.length > 260) {
      // Bei Überfüllung Funken zusammenlegen statt verlieren
      for (const p of this.pickups) if (p.kind === 'funke' && !p.magnet && this.d2(p.x, p.z, x, z) < 36) { p.amount += amount; return }
      const p = this.pickups.find((q) => q.kind === 'funke')
      if (p) { p.amount += amount; return }
    }
    if (this.pickups.length >= MAX_PICKUPS) { this.collect({ kind, amount, x, z } as Pickup); return }
    const a = this.rng.range(0, 6.28), s = this.rng.range(1.5, 4)
    if (this.grid.atPos(x, z) !== FLOOR) { const p = this.freeSpot(x, z); x = p.x; z = p.z }
    this.pickups.push({ id: this.ids++, kind, x, z, px: x, pz: z, y: 0.6, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 5, amount, magnet: false, t: 0 })
  }
  private collect(p: Pickup): void {
    this.emit({ e: 'pickup', kind: p.kind, amount: p.amount, x: p.x, z: p.z })
    if (p.kind === 'herz') this.heal(this.build.maxHp * 0.14)
  }
  private updatePickups(): void {
    const h = this.hero
    const mr = (this.has('kp4') ? 7.5 : 3.8) ** 2
    let n = 0
    for (const p of this.pickups) {
      p.t += DT
      p.px = p.x; p.pz = p.z
      const d2 = this.d2(p.x, p.z, h.x, h.z)
      if (!p.magnet && !h.dead && p.t > (p.kind === 'truhe' ? 1.2 : 0.35) && (d2 < mr || this.exit.open)) { p.magnet = true; p.t = 0.36 }
      if (p.magnet) {
        const d = Math.sqrt(d2) || 1, s = Math.min(32, 6 + (p.t - 0.35) * 42)
        p.x += ((h.x - p.x) / d) * s * DT; p.z += ((h.z - p.z) / d) * s * DT
        p.y += (1 - p.y) * DT * 10
        if (d < 0.8) { this.collect(p); continue }
      } else if (p.y > 0.3 || p.vy > 0) {
        p.vy -= 20 * DT; p.y += p.vy * DT
        const nx = p.x + p.vx * DT, nz = p.z + p.vz * DT
        if (this.grid.walkable(nx, nz)) { p.x = nx; p.z = nz }
        if (p.y < 0.3) { p.y = 0.3; p.vy = 0 }
      }
      this.pickups[n++] = p
    }
    this.pickups.length = n
    for (const c of this.chests) if (!c.open && this.d2(c.x, c.z, h.x, h.z) < 4) {
      c.open = true
      this.emit({ e: 'chest', x: c.x, z: c.z })
      this.drop('waechterherz', c.x, c.z, 2)
      this.drop('splitter', c.x, c.z, 12)
      for (const m of ['glutkern', 'leerenstaub', 'klingenstahl'] as MaterialId[]) this.drop(m, c.x, c.z, 4)
      this.drop('funke', c.x, c.z, 25)
      this.drop('herz', c.x, c.z, 1)
    }
  }
  /** Alles Liegende sofort einsammeln (Etagenende). */
  collectAll(): void { for (const p of this.pickups) this.collect(p); this.pickups.length = 0 }

  // ───────────────────────── Hilfen ─────────────────────────
  d2(x: number, z: number, x2: number, z2: number): number { return (x - x2) * (x - x2) + (z - z2) * (z - z2) }
  freeSpot(x: number, z: number): { x: number; z: number } {
    const g = this.grid, cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
    for (let r = 0; r < 30; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue
      if (g.at(cx + dx, cz + dz) === FLOOR && g.dist[(cz + dz) * g.w + cx + dx] !== 65535) return { x: (cx + dx + 0.5) * CELL, z: (cz + dz + 0.5) * CELL }
    }
    return { x: this.hero.x, z: this.hero.z }
  }
  private rebuildHash(): void {
    const { head, nextIdx, enemies } = this
    head.fill(-1)
    for (let i = 0; i < enemies.length; i++) {
      const c = this.cell(enemies[i].x, enemies[i].z)
      nextIdx[i] = head[c]; head[c] = i
    }
  }
  private cell(x: number, z: number): number {
    const g = this.grid
    const cx = Math.max(0, Math.min(g.w - 1, Math.floor(x / CELL))), cz = Math.max(0, Math.min(g.h - 1, Math.floor(z / CELL)))
    return cz * g.w + cx
  }
  /** Lebende Gegner, deren Körper den Kreis berührt. */
  near(x: number, z: number, r: number): Enemy[] {
    const out: Enemy[] = []
    const g = this.grid, R = r + 1.6
    const x0 = Math.max(0, Math.floor((x - R) / CELL)), x1 = Math.min(g.w - 1, Math.floor((x + R) / CELL))
    const z0 = Math.max(0, Math.floor((z - R) / CELL)), z1 = Math.min(g.h - 1, Math.floor((z + R) / CELL))
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++)
      for (let i = this.head[cz * g.w + cx]; i >= 0; i = this.nextIdx[i]) {
        const e = this.enemies[i]
        if (!e || e.dead || e.state === 'fall') continue
        const q = r + e.r
        if ((e.x - x) ** 2 + (e.z - z) ** 2 <= q * q) out.push(e)
      }
    return out
  }
  /** Weiches Auseinanderdrücken der Horde. */
  separate(e: Enemy, dt: number): void {
    const g = this.grid, R = e.r + 1
    const x0 = Math.max(0, Math.floor((e.x - R) / CELL)), x1 = Math.min(g.w - 1, Math.floor((e.x + R) / CELL))
    const z0 = Math.max(0, Math.floor((e.z - R) / CELL)), z1 = Math.min(g.h - 1, Math.floor((e.z + R) / CELL))
    let sx = 0, sz = 0, n = 0
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++)
      for (let i = this.head[cz * g.w + cx]; i >= 0; i = this.nextIdx[i]) {
        const o = this.enemies[i]
        if (!o || o === e || o.dead || o.r < e.r * 0.6) continue
        const dx = e.x - o.x, dz = e.z - o.z, m = (e.r + o.r) * 0.95, d2 = dx * dx + dz * dz
        if (d2 >= m * m || n > 7) continue
        const d = Math.sqrt(d2) || 0.01
        sx += (dx / d) * (m - d); sz += (dz / d) * (m - d); n++
      }
    if (n) this.moveEnemy(e, sx * Math.min(1, dt * 9), sz * Math.min(1, dt * 9))
  }
  /** Bewegt einen Gegner samt Kollision. Liefert true, wenn eine Wand berührt wurde. */
  moveEnemy(e: Enemy, dx: number, dz: number): boolean {
    const fast = e.kx * e.kx + e.kz * e.kz > 25 && !this.anchored(e) && !e.leader
    this.grid.resolve(e.x + dx, e.z + dz, Math.min(e.r, 0.95), !fast, this.res)
    e.x = this.res.x; e.z = this.res.z
    if (fast && this.grid.atPos(e.x, e.z) === VOID && e.state !== 'fall') this.startFall(e)
    return this.res.hit
  }
  startFall(e: Enemy): void {
    e.state = 'fall'; e.t = 0; e.vy = 1
    this.emit({ e: 'fall', x: e.x, z: e.z, kind: e.kind })
  }
  /** Zieht den Helden (Boss-Sog), ohne ihn vom Turm zu werfen. */
  dragHero(dx: number, dz: number): void {
    const h = this.hero
    this.grid.resolve(h.x + dx, h.z + dz, 0.45, true, this.res)
    h.x = this.res.x; h.z = this.res.z
  }
  wallNormal(): { x: number; z: number } { return { x: this.res.nx, z: this.res.nz } }
}

export function angDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return d
}
export function turn(from: number, to: number, max: number): number {
  const d = angDiff(to, from)
  return Math.abs(d) <= max ? to : from + Math.sign(d) * max
}
export function segDist(px: number, pz: number, x: number, z: number, x2: number, z2: number): number {
  const dx = x2 - x, dz = z2 - z, l2 = dx * dx + dz * dz
  const t = l2 ? Math.max(0, Math.min(1, ((px - x) * dx + (pz - z) * dz) / l2)) : 0
  return Math.hypot(px - x - dx * t, pz - z - dz * t)
}
export function inTelegraph(t: Telegraph, x: number, z: number, r: number): boolean {
  if (t.shape === 'linie') return segDist(x, z, t.x, t.z, t.x2, t.z2) < t.r + r
  const d = Math.hypot(x - t.x, z - t.z)
  if (t.shape === 'kreis') return d < t.r + r
  if (t.shape === 'ring') return d < t.r + r && d > t.r2 - r
  return d < t.r + r && Math.abs(angDiff(Math.atan2(z - t.z, x - t.x), t.dir)) < t.arc / 2
}
