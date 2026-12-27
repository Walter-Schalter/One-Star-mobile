// Ganzer Aufstieg im echten Browser: Etage 1 bis 10 nur mit Tasten, Maus und Klicks in den Menüs,
// mit Neuladen der Seite (Speichern/Laden) nach jeder Etage und einmal mitten im Kampf.
import { KeyBot, OUT, openGame } from './lib'

const TO = Number(process.env.BIS ?? 10), LIMIT = Number(process.env.MINUTEN ?? 50) * 60000
const { page, errors, close } = await openGame({ query: 'q=niedrig&tempo=5&bild=12', w: 800, h: 450, port: Number(process.env.PORT ?? 4180), fresh: process.env.ALT !== '1' })
const G = <T>(f: string): Promise<T> => page.evaluate(`(() => { const g = window.__tb, s = g.session, w = s.world; return (${f}) })()`)
const shot = (n: string) => page.screenshot({ path: `${OUT}/${n}.png` })
const click = async (k: string) => { await page.locator(`[data-k="${k}"]`).first().click({ timeout: 20000 }) }
const button = async (t: string) => { await page.getByRole('button', { name: t }).first().click({ timeout: 20000 }) }
const until = (f: string, ms = 30000) => page.waitForFunction(`(() => { const g = window.__tb, s = g.session, w = s.world; return (${f}) })()`, null, { timeout: ms })
const t0 = Date.now()
const fail = (t: string) => { errors.push(t); console.log('  FEHLER', t) }

/** Gespräche und Vorspann wegklicken */
async function talk(): Promise<void> {
  for (let i = 0; i < 200 && (await G('g.state')) === 'szene'; i++) { await page.keyboard.press(i % 7 === 6 ? 'Digit1' : 'Enter'); await page.waitForTimeout(60) }
}
async function reload(): Promise<void> {
  const before = await G<string>('(g.saveNow(), JSON.stringify([s.save.level, s.save.cleared, s.save.nodes, s.save.skills, s.save.weapons, s.save.gear, s.save.keys, s.save.companions, s.save.recipes, s.save.flags]))')
  await page.reload()
  await until('w && g.state === "titel"', 60000)
  const after = await G<string>('JSON.stringify([s.save.level, s.save.cleared, s.save.nodes, s.save.skills, s.save.weapons, s.save.gear, s.save.keys, s.save.companions, s.save.recipes, s.save.flags])')
  if (before !== after) fail('Spielstand nach Neuladen anders')
  await bot.install()
}
/** Punkte und Materialien mit echten Klicks ausgeben */
async function shop(): Promise<string> {
  await page.keyboard.press('KeyT')
  await page.waitForSelector('[data-k="tab-baum"]')
  let learned = 0, made = 0, ranks = 0
  for (let i = 0; i < 40; i++) {
    const id = await G<string | null>(`(() => { if (s.points() < 1) return null; const c = s.learnable().map((t) => t.id); const wish = ['fb1','kp1','fb2','kw1','sg1','fb5','so1','kp5','kw3','px1','px2','fb3','sg2','lw1','lw2','sw1','sw2','px3','kw2']; return wish.find((x) => c.includes(x)) ?? c[0] ?? null })()`)
    if (!id) break
    await page.locator(`[data-k="kn-${id}"]`).click({ force: true, timeout: 20000 })
    await click('lern-' + id)
    if (!(await G(`'${id}' in s.save.nodes`))) { fail('Knoten nicht lernbar: ' + id); break }
    learned++
  }
  await click('tab-schmiede')
  for (let i = 0; i < 16; i++) {
    const id = await G<string | null>(`(() => { const R = g.botKit.RECIPES; const r = R.find((r) => s.save.recipes.includes(r.id) && !s.owned(r) && s.canPay(r.cost)); return r ? r.id : null })()`)
    if (!id) break
    await click('item-' + id); await click('bau-' + id); made++
  }
  for (let i = 0; i < 12; i++) {
    if (!(await G('s.canPay(s.weaponCost(s.save.weapon))'))) break
    const id = await G<string>('s.save.weapon'); await click('item-' + id); await click('wrang-' + id); ranks++
  }
  await click('tab-faehigkeiten')
  for (let i = 0; i < 24; i++) {
    const id = await G<string | null>(`s.save.slots.filter((q) => q && s.canPay(s.skillCost(q))).sort((a, b) => s.save.skills[a] - s.save.skills[b])[0] ?? null`)
    if (!id) break
    await click('skill-' + id); await click('rang-' + id); ranks++
  }
  // Belegung: gefundene Grundkombi auf die Tasten legen
  for (const [i, id] of ['feuerball', 'klingenwirbel', 'sog', 'sonnensturz'].entries()) if (await G(`!!s.save.skills['${id}'] && s.save.slots[${i}] !== '${id}'`)) { await click('skill-' + id); await click('slot-' + i) }
  await click('tab-gefaehrten')
  for (let i = 0; i < 30; i++) {
    const n = await G<string | null>(`(() => { for (const c of Object.keys(s.save.companions)) for (let k = 1; k <= 10; k++) { const id = (c === 'runa' ? 'ru' : 'br') + k; if (!s.companionBlock(c, id)) return c + '-' + id } return null })()`)
    if (!n) break
    await click('cn-' + n); await click('clern-' + n); learned++
  }
  return `${learned} Knoten, ${made} hergestellt, ${ranks} Ränge`
}

const bot = new KeyBot(page, 0.75)
await bot.install()
await page.keyboard.press('Enter')
await until('g.state !== "titel"')
await talk()
let runs = 0, deaths = 0, midReload = false
const first: Record<number, string> = {}
while (Date.now() - t0 < LIMIT) {
  await until('g.state === "spiel" || g.state === "szene"')
  await talk()
  runs++
  let r: any = null, max = 0
  const start = Date.now()
  while (Date.now() - start < 12 * 60000) {
    r = await bot.tick()
    if (r.state !== 'spiel') break
    max = Math.max(max, r.n)
    if (!midReload && r.floor === 3 && r.t > 30) {
      // Mitten im Kampf schließen: nichts verlieren, Etage bleibt wählbar
      midReload = true
      await reload()
      if ((await G('s.suggested()')) !== 3) fail('Etage nach Neuladen mitten im Kampf nicht mehr vorausgewählt')
      break
    }
  }
  if (r.state !== 'spiel') {
    await until('g.state === "ergebnis" || g.state === "szene"')
    const won = await G<boolean>('w.objective.done')
    if (won && !first[r.floor]) first[r.floor] = (r.t / 60).toFixed(1)
    if (!won) deaths++
    await talk()
    // Vorspann/Abspann-Text nach dem Ende
    for (let i = 0; i < 60 && (await G('g.state')) !== 'ergebnis'; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(150) }
    await page.waitForTimeout(1000)
    if (runs < 4 || !won) await shot(`lauf${runs}-ergebnis`)
    console.log(`  Etage ${r.floor}: ${won ? 'geschafft' : 'gefallen'} nach ${(r.t / 60).toFixed(1)} Min. Spielzeit, ${r.kills} besiegt, höchstens ${max} Gegner, Stufe ${await G('s.save.level')} (${((Date.now() - t0) / 60000).toFixed(0)} Min. Echtzeit)`)
    if ((await G<number>('s.save.cleared')) >= TO) break
    await button('Ins Lager')
    await until('g.state === "lager"')
    await reload()
  }
  // Titelbild → Lager → Menüs → nächste Etage
  await page.keyboard.press('Enter')
  await until('g.state === "lager"')
  const did = await shop()
  await click('tab-turm')
  const n = await G<number>('s.suggested()')
  await click('etage-' + n)
  await click('start')
  console.log(`    Lager: ${did} → Etage ${n}`)
}
const c = await G<number>('s.save.cleared')
if (c < TO) fail(`Nur Etage ${c} geschafft`)
console.log(`  ${runs} Läufe, ${deaths} Tode, erste Siege (Min.):`, Object.entries(first).map(([f, t]) => `E${f} ${t}`).join(', '))
console.log('  Leistung', await G('({ sim: g.perf.sim, calls: g.perf.calls, tris: g.perf.tris })'))
await shot('aufstieg-ende')
if (errors.length) console.log('FEHLER:\n' + errors.slice(0, 12).join('\n'))
else console.log('Aufstieg bestanden, keine Fehler in der Konsole.')
await close()
process.exit(errors.length ? 1 : 0)
