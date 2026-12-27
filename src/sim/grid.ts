/** Raster der Etage: Boden, zerstörbare Mauern, Abgrund. Dazu Wegfindung für die Horde (Flussfeld). */
export const CELL = 2
export const FLOOR = 0, WALL = 1, PILLAR = 2, VOID = 3, DECO = 4
/** DECO: zerstörbares Kleinteil (Laterne, Vase, Baum), blockiert wie eine Säule. */
export type CellType = 0 | 1 | 2 | 3 | 4

export class Grid {
  readonly w: number
  readonly h: number
  readonly cells: Uint8Array
  readonly hp: Float32Array
  /** Abstand zum Ziel in Zellen, 65535 = unerreichbar */
  readonly dist: Uint16Array
  /** zählt bei jeder Änderung hoch, damit die Grafik nachzieht */
  version = 0
  private queue: Int32Array

  constructor(w: number, h: number) {
    this.w = w; this.h = h
    this.cells = new Uint8Array(w * h)
    this.hp = new Float32Array(w * h)
    this.dist = new Uint16Array(w * h).fill(65535)
    this.queue = new Int32Array(w * h)
  }
  static wallHp(type: number): number { return type === WALL ? 100 : type === PILLAR ? 80 : type === DECO ? 30 : 0 }
  set(cx: number, cz: number, type: CellType): void {
    const i = cz * this.w + cx
    this.cells[i] = type
    this.hp[i] = Grid.wallHp(type)
    this.version++
  }
  at(cx: number, cz: number): number {
    if (cx < 0 || cz < 0 || cx >= this.w || cz >= this.h) return VOID
    return this.cells[cz * this.w + cx]
  }
  atPos(x: number, z: number): number { return this.at(Math.floor(x / CELL), Math.floor(z / CELL)) }
  solid(t: number): boolean { return t === WALL || t === PILLAR || t === DECO }
  solidPos(x: number, z: number): boolean { return this.solid(this.atPos(x, z)) }
  walkable(x: number, z: number): boolean { return this.atPos(x, z) === FLOOR }

  /** Schiebt einen Kreis aus festen Zellen (und auf Wunsch aus dem Abgrund) heraus. Liefert [x, z, berührt]. */
  resolve(x: number, z: number, r: number, blockVoid: boolean, out: { x: number; z: number; hit: boolean; nx: number; nz: number }): void {
    out.hit = false; out.nx = 0; out.nz = 0
    for (let pass = 0; pass < 2; pass++) {
      const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL)
      const z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL)
      for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
        const t = this.at(cx, cz)
        if (!(this.solid(t) || (blockVoid && t === VOID))) continue
        const nx = Math.max(cx * CELL, Math.min(x, (cx + 1) * CELL))
        const nz = Math.max(cz * CELL, Math.min(z, (cz + 1) * CELL))
        let dx = x - nx, dz = z - nz
        const d2 = dx * dx + dz * dz
        if (d2 >= r * r) continue
        out.hit = true
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2)
          dx /= d; dz /= d
          x = nx + dx * r; z = nz + dz * r
        } else {
          // Mittelpunkt steckt in der Zelle: zur nächsten freien Seite hinaus
          const l = x - cx * CELL, ri = (cx + 1) * CELL - x, u = z - cz * CELL, d = (cz + 1) * CELL - z
          const free = (a: number, b: number) => { const q = this.at(a, b); return !(this.solid(q) || (blockVoid && q === VOID)) }
          const opts: [number, number, number][] = []
          if (free(cx - 1, cz)) opts.push([l, -1, 0])
          if (free(cx + 1, cz)) opts.push([ri, 1, 0])
          if (free(cx, cz - 1)) opts.push([u, 0, -1])
          if (free(cx, cz + 1)) opts.push([d, 0, 1])
          if (!opts.length) opts.push([l, -1, 0], [ri, 1, 0], [u, 0, -1], [d, 0, 1])
          opts.sort((a, b) => a[0] - b[0])
          dx = opts[0][1]; dz = opts[0][2]
          if (dx) x = dx < 0 ? cx * CELL - r : (cx + 1) * CELL + r
          else z = dz < 0 ? cz * CELL - r : (cz + 1) * CELL + r
        }
        out.nx = dx; out.nz = dz
      }
    }
    out.x = x; out.z = z
  }

  /** Breitensuche vom Ziel aus. Mauern sperren, Abgrund auch. */
  flow(x: number, z: number): void {
    const { w, h, dist, cells, queue } = this
    dist.fill(65535)
    const cx = Math.max(0, Math.min(w - 1, Math.floor(x / CELL))), cz = Math.max(0, Math.min(h - 1, Math.floor(z / CELL)))
    let head = 0, tail = 0
    dist[cz * w + cx] = 0
    queue[tail++] = cz * w + cx
    while (head < tail) {
      const i = queue[head++], d = dist[i] + 1, ix = i % w, iz = (i / w) | 0
      if (ix > 0 && cells[i - 1] === FLOOR && dist[i - 1] === 65535) { dist[i - 1] = d; queue[tail++] = i - 1 }
      if (ix < w - 1 && cells[i + 1] === FLOOR && dist[i + 1] === 65535) { dist[i + 1] = d; queue[tail++] = i + 1 }
      if (iz > 0 && cells[i - w] === FLOOR && dist[i - w] === 65535) { dist[i - w] = d; queue[tail++] = i - w }
      if (iz < h - 1 && cells[i + w] === FLOOR && dist[i + w] === 65535) { dist[i + w] = d; queue[tail++] = i + w }
    }
  }
  distAt(x: number, z: number): number {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
    if (cx < 0 || cz < 0 || cx >= this.w || cz >= this.h) return 65535
    return this.dist[cz * this.w + cx]
  }
  /** Richtung zum Ziel entlang des Flussfelds (8 Nachbarn, keine Ecken schneiden). false = kein Weg. */
  flowDir(x: number, z: number, out: { x: number; z: number }): boolean {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
    let best = this.at(cx, cz) === FLOOR ? this.dist[cz * this.w + cx] : 65535
    if (best === 65535) best = 65534
    let bx = 0, bz = 0
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue
      if (this.at(cx + dx, cz + dz) !== FLOOR) continue
      if (dx && dz && (this.at(cx + dx, cz) !== FLOOR || this.at(cx, cz + dz) !== FLOOR)) continue
      const d = this.dist[(cz + dz) * this.w + cx + dx]
      if (d < best) { best = d; bx = dx; bz = dz }
    }
    if (!bx && !bz) return false
    const gx = (cx + bx + 0.5) * CELL - x, gz = (cz + bz + 0.5) * CELL - z
    const l = Math.hypot(gx, gz) || 1
    out.x = gx / l; out.z = gz / l
    return true
  }
  /** Freie Sichtlinie (nur Mauern sperren). */
  sight(x: number, z: number, x2: number, z2: number): boolean {
    const n = Math.ceil(Math.hypot(x2 - x, z2 - z) / 0.7)
    for (let i = 1; i < n; i++) if (this.solidPos(x + ((x2 - x) * i) / n, z + ((z2 - z) * i) / n)) return false
    return true
  }
}
