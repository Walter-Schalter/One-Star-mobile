// Phase-1-Test im echten Browser: Titel, Kampf, Ultimate, Pause, Einstellungen, Ergebnis. Bilder nach .tmp/bilder.
import { KeyBot, OUT, openGame } from './lib'

const q = process.argv[2] ?? 'q=hoch&seed=3'
const { page, errors, close } = await openGame({ query: q })
const shot = (n: string) => page.screenshot({ path: `${OUT}/${n}.png` })
await page.waitForTimeout(2500)
await shot('titel')
await page.keyboard.press('Enter')
await page.waitForFunction(() => (window as any).__tb.state === 'spiel', null, { timeout: 15000 })
const bot = new KeyBot(page, 0.6)
await bot.install()
let last: any = {}, ult = false, shots = 0
const t0 = Date.now()
while (Date.now() - t0 < 150000) {
  last = await bot.tick()
  if (last.state !== 'spiel') break
  const cd = await page.evaluate(() => (window as any).__tb.session.world.hero.cd[3])
  if (!ult && cd > 0) { ult = true; for (let i = 0; i < 5; i++) { await page.waitForTimeout(60); await shot(`ult${i}`) } }
  if (shots < 6 && last.t > 5 + shots * 6) { shots++; await shot(`kampf${shots}`) }
}
const perf = await page.evaluate(() => ({ ...(window as any).__tb.perf }))
console.log('Stand', last, 'Leistung', perf)
await shot('ende')
console.log('Fehler:', errors.length ? errors.slice(0, 10) : 'keine')
await close()
process.exit(errors.length ? 1 : 0)
