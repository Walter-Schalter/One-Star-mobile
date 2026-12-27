// Hilfen für den Browsertest: Spiel bauen, Chromium starten, mit echten Tasten und Maus spielen.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync } from 'node:fs'
import { build, preview } from 'vite'

const require = createRequire(import.meta.url)
// Playwright ist in der Testumgebung vorinstalliert (nicht im Projekt, damit Spieler es nicht laden müssen)
function loadPlaywright(): any {
  for (const p of ['playwright', '/opt/node-tools/node_modules/playwright']) try { return require(p) } catch { /* nächster */ }
  throw new Error('Playwright fehlt. Bitte einmal "npm i -D playwright" ausführen.')
}
export const OUT = process.env.TURM_BILDER ?? '.tmp/bilder'

export async function openGame(o: { query?: string; w?: number; h?: number; port?: number; storage?: string; scale?: number; fresh?: boolean } = {}) {
  mkdirSync(OUT, { recursive: true })
  const port = o.port ?? 4180
  // Eigener Ordner je Port, damit mehrere Testläufe sich nicht stören
  const outDir = `.tmp/dist-${port}`
  if (o.fresh !== false) await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } })
  const server = await preview({ build: { outDir }, preview: { port, strictPort: true }, logLevel: 'error' })
  const { chromium } = loadPlaywright()
  const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
  const browser = await chromium.launch(existsSync('/opt/pw-browsers/chromium') ? { args } : { args })
  const context = await browser.newContext({ viewport: { width: o.w ?? 1280, height: o.h ?? 720 }, deviceScaleFactor: o.scale ?? 1 })
  const page = await context.newPage()
  const errors: string[] = []
  page.on('console', (m: any) => { if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|swiftshader|software/i.test(m.text()))) errors.push(`${m.type()}: ${m.text()}`) })
  page.on('pageerror', (e: any) => errors.push('Absturz: ' + e.message + '\n' + e.stack))
  const url = `http://localhost:${port}/?${o.query ?? ''}`
  await page.goto(url)
  await page.waitForFunction(() => (window as any).__tb?.session?.world, null, { timeout: 60000 })
  return { page, context, browser, errors, url, close: async () => { await browser.close(); await server.close() } }
}

/** Führt den Bot im Browser aus: Er liest den Zustand, drückt aber echte Tasten und bewegt die echte Maus. */
export class KeyBot {
  private held = new Set<string>()
  constructor(private page: any, private skill = 0.6) {}
  /** Einmal in die Seite laden */
  async install(): Promise<void> {
    await this.page.evaluate((skill: number) => {
      const g = (window as any).__tb
      const mind = g.botKit.makeBot(skill)
      ;(window as any).__bot = () => {
        const w = g.session.world
        const i = g.botKit.think(mind, w, 0.1, Math.random)
        const p = { x: 0, y: 0, visible: false }
        g.project(i.ax, 0, i.az, p)
        return { state: g.state, keys: { KeyD: i.mx > 0.35, KeyA: i.mx < -0.35, KeyS: i.mz > 0.35, KeyW: i.mz < -0.35 }, cast: i.cast, dodge: i.dodge, x: p.x, y: p.y, t: w.time, hp: w.hero.hp, kills: w.kills, floor: g.session.floor, n: w.enemies.length, left: w.left }
      }
    }, this.skill)
  }
  async tick(): Promise<any> {
    const r = await this.page.evaluate(() => (window as any).__bot())
    if (r.state !== 'spiel') { await this.release(); return r }
    const vp = this.page.viewportSize()
    await this.page.mouse.move(Math.max(2, Math.min(vp.width - 2, r.x)), Math.max(2, Math.min(vp.height - 2, r.y)))
    for (const [k, on] of Object.entries(r.keys)) {
      if (on && !this.held.has(k)) { this.held.add(k); await this.page.keyboard.down(k) }
      else if (!on && this.held.has(k)) { this.held.delete(k); await this.page.keyboard.up(k) }
    }
    if (r.dodge) await this.page.keyboard.press('Space')
    for (let i = 0; i < 4; i++) if (r.cast[i]) await this.page.keyboard.press(['KeyQ', 'KeyE', 'KeyR', 'KeyF'][i])
    return r
  }
  async release(): Promise<void> { for (const k of this.held) await this.page.keyboard.up(k); this.held.clear() }
}
