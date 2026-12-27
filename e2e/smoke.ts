// Browsertest mit echten Eingaben auf Stufe Niedrig und erhöhtem Tempo: Raum schaffen, Menüs, Speichern, Neuladen.
import { KeyBot, OUT, openGame } from './lib'

const { page, errors, close } = await openGame({ query: 'q=niedrig&tempo=3&seed=5', w: 960, h: 540 })
const shot = (n: string) => page.screenshot({ path: `${OUT}/${n}.png` })
const state = () => page.evaluate(() => (window as any).__tb.state)
const check = (ok: boolean, what: string) => { console.log(ok ? '  ok ' : '  FEHLER ', what); if (!ok) errors.push(what) }

await page.waitForTimeout(800)
check((await state()) === 'titel', 'Titelbild erscheint')
await page.keyboard.press('Enter')
await page.waitForFunction(() => (window as any).__tb.state === 'spiel', null, { timeout: 15000 })

await page.keyboard.press('Escape')
await page.waitForTimeout(400)
check((await state()) === 'pause', 'Esc pausiert')
await shot('pause')
const t1 = await page.evaluate(() => (window as any).__tb.session.world.time)
await page.waitForTimeout(500)
check(t1 === await page.evaluate(() => (window as any).__tb.session.world.time), 'Welt steht in der Pause')
await page.getByText('Einstellungen').first().click()
await page.waitForTimeout(300)
await shot('einstellungen')
await page.keyboard.press('Escape')
await page.waitForTimeout(200)
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
if ((await state()) !== 'spiel') await page.keyboard.press('Escape')
check((await state()) === 'spiel', 'Esc setzt fort')

const bot = new KeyBot(page, 0.7)
await bot.install()
let last: any, max = 0, frames = 0
const t0 = Date.now()
for (let runde = 0; runde < 4; runde++) {
  while (Date.now() - t0 < 500000) { last = await bot.tick(); frames++; if (last.state !== 'spiel') break; max = Math.max(max, last.n) }
  await page.waitForTimeout(500)
  await shot('ergebnis' + runde)
  console.log(`  Runde ${runde + 1}: ${last.left ? 'geschafft' : 'gefallen'} nach ${last.t.toFixed(0)} s Spielzeit, ${last.kills} besiegt, höchstens ${max} Gegner`)
  if (last.left) break
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
}
check(!!last.left, 'Bot schafft den Raum mit Tasten und Maus')
console.log('  Leistung', await page.evaluate(() => ({ ...(window as any).__tb.perf })), 'Bot-Schritte', frames)
const before = await page.evaluate(() => { const s = (window as any).__tb.session.save; return { level: s.level, kills: s.stats.kills } })
await page.reload()
await page.waitForFunction(() => (window as any).__tb?.session?.world, null, { timeout: 60000 })
const after = await page.evaluate(() => { const s = (window as any).__tb.session.save; return { level: s.level, kills: s.stats.kills } })
check(before.level === after.level && before.kills === after.kills, `Spielstand nach Neuladen gleich (Stufe ${after.level}, ${after.kills} besiegt)`)
console.log(errors.length ? 'FEHLER:\n' + errors.slice(0, 10).join('\n') : 'Alles in Ordnung, keine Fehler in der Konsole.')
await close()
process.exit(errors.length ? 1 : 0)
