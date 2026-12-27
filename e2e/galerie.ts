// Bildergalerie: jede Etage und jedes Menü mit einem passenden, vorher simulierten Spielstand. Bilder nach .tmp/bilder/galerie.
// Aufruf: npx tsx e2e/galerie.ts [was,…]   z. B. lager,menue,1,5,10
import { writeFileSync, existsSync, readFileSync, mkdirSync } from 'node:fs'
import { climb } from '../src/bot/campaign'
import { newSave, serialize, KEY } from '../src/meta/save'
import { KeyBot, OUT, openGame } from './lib'

const what = (process.argv[2] ?? 'titel,szene,lager,menue,1,3,5,6,8,10').split(',')
const dir = OUT + '/galerie', cache = '.tmp/staende.json'
mkdirSync(dir, { recursive: true })
// Spielstände vor jeder Etage (einmal simulieren, dann merken)
let stands: Record<string, string> = {}
if (existsSync(cache) && process.env.NEU !== '1') stands = JSON.parse(readFileSync(cache, 'utf8'))
else {
  stands[1] = serialize(newSave(0))
  climb(7, { skill: 0.6, onRun: (_r, s) => { stands[s.save.cleared + 1] = serialize(s.save) } })
  writeFileSync(cache, JSON.stringify(stands))
}
const { page, errors, close } = await openGame({ query: `q=${process.env.Q ?? 'hoch'}&seed=${process.env.SEED ?? 3}&tempo=2&bild=8`, port: Number(process.env.PORT ?? 4190), w: 1280, h: 720 })
const shot = async (n: string) => { await page.screenshot({ path: `${dir}/${n}.png` }); console.log('  Bild', n) }
const state = (s: string) => page.waitForFunction((x: string) => (window as any).__tb.state === x, s, { timeout: 60000 })
async function load(n: number | string): Promise<void> {
  await page.evaluate(([k, v]: string[]) => { (window as any).__tb.saveNow = () => {}; localStorage.clear(); localStorage.setItem(k, v) }, [KEY, stands[n]])
  await page.reload()
  await page.waitForFunction(() => (window as any).__tb?.session?.world, null, { timeout: 60000 })
  await page.waitForTimeout(800)
}
for (const q of what) {
  if (q === 'titel') { await load(1); await page.waitForTimeout(1500); await shot('titel') }
  else if (q === 'szene') { await load(1); await page.keyboard.press('Enter'); await page.waitForTimeout(2500); await shot('szene') }
  else if (q === 'lager') {
    for (const n of [2, 11]) { await load(n); await page.keyboard.press('Enter'); await state('lager'); await page.waitForTimeout(2500); await shot('lager' + n) }
  } else if (q === 'menue') {
    await load(8); await page.keyboard.press('Enter'); await state('lager'); await page.waitForTimeout(500); await page.keyboard.press('KeyT')
    for (const t of ['baum', 'faehigkeiten', 'schmiede', 'gefaehrten', 'buch', 'turm']) { await page.locator(`[data-k="tab-${t}"]`).click(); await page.waitForTimeout(500); await shot('menue-' + t) }
  } else {
    const n = Number(q)
    await load(n)
    await page.evaluate((f: number) => { const g = (window as any).__tb; g.controls.onFirst(); g.play(f) }, n)
    for (let i = 0; i < 60 && (await page.evaluate(() => (window as any).__tb.state)) === 'szene'; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(80) }
    const bot = new KeyBot(page, 0.7)
    await bot.install()
    const at = process.env.ZEITEN ? process.env.ZEITEN.split(',').map(Number) : [6, 20, 40]
    let k = 0
    const t0 = Date.now()
    while (k < at.length && Date.now() - t0 < 240000) {
      const r = await bot.tick()
      if (r.state !== 'spiel') break
      if (r.t >= at[k]) { await shot(`etage${n}-${at[k]}`); k++ }
    }
    console.log(`  Etage ${n} Leistung`, JSON.stringify(await page.evaluate(() => { const p = (window as any).__tb.perf; return { sim: p.sim, calls: p.calls, tris: p.tris, n: (window as any).__tb.session.world.enemies.length } })))
    await bot.release()
  }
}
console.log('Fehler:', errors.length ? errors.slice(0, 10) : 'keine')
await close()
process.exit(errors.length ? 1 : 0)
