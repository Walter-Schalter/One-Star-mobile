// Browsertest mit echten Eingaben: Vorspann, Pause, Einstellungen, Menüs, Tod, Lager, Spielstand (sichern, laden, defekt, zweites Fenster).
import { readFileSync, writeFileSync } from 'node:fs'
import { KEY } from '../src/meta/save'
import { OUT, openGame } from './lib'

const { page, context, url, errors, close } = await openGame({ query: 'q=niedrig&seed=5&bild=3', w: 960, h: 540, port: Number(process.env.PORT ?? 4181) })
const shot = (n: string) => page.screenshot({ path: `${OUT}/${n}.png` })
const ev = <T>(f: string): Promise<T> => page.evaluate(`(() => { const g = window.__tb, s = g.session; return (${f}) })()`)
const state = () => ev<string>('g.state')
const check = (ok: boolean, what: string) => { console.log(ok ? '  ok ' : '  FEHLER ', what); if (!ok) errors.push(what) }
const until = async (s: string) => { await page.waitForFunction((x: string) => (window as any).__tb.state === x, s, { timeout: 60000 }).catch(() => errors.push('Zustand nie erreicht: ' + s)) }
const press = async (k: string, ms = 350) => { await page.keyboard.press(k); await page.waitForTimeout(ms) }
const button = async (t: string) => { await page.getByRole('button', { name: t }).first().click({ timeout: 20000 }); await page.waitForTimeout(350) }
const start = async (p: any) => p.waitForFunction(() => (window as any).__tb?.session?.world, null, { timeout: 60000 })

await page.waitForTimeout(800)
check((await state()) === 'titel', 'Titelbild erscheint')
await press('Enter')
check((await state()) === 'szene', 'Neues Spiel beginnt mit dem Vorspann')
for (let i = 0; i < 80 && (await state()) === 'szene'; i++) await press('Enter', 80)
check((await state()) === 'spiel' && (await ev('s.floor')) === 1, 'danach Etage 1')

await page.keyboard.down('KeyD'); await page.waitForTimeout(700); await page.keyboard.up('KeyD')
check(await ev('s.world.hero.x > s.world.spec.start.x + 1'), 'Held läuft mit D')
await press('Escape')
check((await state()) === 'pause', 'Esc pausiert')
const t1 = await ev('s.world.time'); await page.waitForTimeout(500)
check(t1 === await ev('s.world.time'), 'Welt steht in der Pause')
await shot('pause')
await button('Einstellungen')
await shot('einstellungen')
await press('Escape')
check((await state()) === 'pause', 'Esc führt aus den Einstellungen zur Pause')
await press('Escape')
check((await state()) === 'spiel', 'Esc setzt fort')
await press('KeyT')
check((await state()) === 'pause' && await page.locator('[data-k="tab-baum"]').isVisible(), 'T öffnet den Skilltree')
await press('Escape')
check((await state()) === 'spiel', 'Esc schließt den Skilltree und spielt weiter')

// Fenster verliert den Fokus, Größe ändert sich
await page.evaluate(() => window.dispatchEvent(new Event('blur')))
await page.waitForTimeout(300)
check((await state()) === 'pause', 'Fokusverlust pausiert')
await page.setViewportSize({ width: 1400, height: 600 }); await page.waitForTimeout(300)
await page.setViewportSize({ width: 960, height: 540 })
await press('Escape')

// Tod: Beute bleibt
await ev('(s.save.mats.splitter = 37, s.addXp(300), s.world.hero.hp = 0.01, 1)')
await page.waitForFunction(() => (window as any).__tb.state === 'ergebnis', null, { timeout: 120000 })
await page.waitForTimeout(1200)
await shot('tod')
check((await ev<number>('s.save.mats.splitter')) >= 37 && (await ev<number>('s.save.level')) > 1, 'Tod nimmt nichts weg')
await button('Ins Lager')
await until('lager')
await press('KeyT')
for (const t of ['baum', 'faehigkeiten', 'schmiede', 'gefaehrten', 'buch', 'turm']) { await page.locator(`[data-k="tab-${t}"]`).click(); await page.waitForTimeout(150); check(await page.locator(`[data-k="tab-${t}"].an`).count() === 1, 'Reiter ' + t) }
await press('Escape')
check((await state()) === 'lager', 'Esc schließt das Menü im Lager')
await page.keyboard.down('KeyW'); await page.waitForTimeout(700); await page.keyboard.up('KeyW')

// Sichern als Datei
await press('Escape')
await button('Spielstand')
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Als Datei sichern' }).click()])
const file = '.tmp/export.json'
await dl.saveAs(file)
const lvl = await ev<number>('s.save.level')
check(readFileSync(file, 'utf8').length > 200, 'Spielstand als Datei gesichert')
// Neu beginnen, Quatsch laden, echte Datei laden
await button('Neu beginnen'); await button('Ja, neu beginnen'); await button('Endgültig löschen')
check((await ev('s.save.level')) === 1, 'Neu beginnen setzt zurück')
writeFileSync('.tmp/quatsch.json', '{"das":"ist kein Spielstand"}')
await button('Spielstand')
await page.setInputFiles('input[type=file]', '.tmp/quatsch.json'); await page.waitForTimeout(400)
check((await page.locator('.fehler').innerText()).length > 10 && (await ev('s.save.level')) === 1, 'Falsche Datei wird mit Meldung abgelehnt')
await page.setInputFiles('input[type=file]', file); await page.waitForTimeout(600)
check((await ev('s.save.level')) === lvl, 'Gesicherte Datei geladen, Stufe ' + lvl)
await page.reload(); await start(page)
check((await ev('s.save.level')) === lvl, 'Stand nach Neuladen gleich')

// Zweites Fenster speichert weiter: das erste überschreibt nichts
await press('Enter'); await until('lager')
const p2 = await context.newPage()
await p2.goto(url); await start(p2); await p2.waitForTimeout(500)
await p2.keyboard.press('Enter'); await p2.waitForFunction(() => (window as any).__tb.state === 'lager', null, { timeout: 60000 })
await p2.evaluate(() => { const g = (window as any).__tb; g.session.addXp(5000); g.saveNow() })
const l2 = await p2.evaluate(() => (window as any).__tb.session.save.level)
await page.bringToFront(); await page.waitForTimeout(500)
check(await page.getByText('In einem anderen Fenster offen').isVisible(), 'Älteres Fenster hält an')
await shot('zweites-fenster')
check((await p2.evaluate((k: string) => JSON.parse(localStorage.getItem(k)!), KEY)) !== null && l2 > lvl, `Neuerer Stand bleibt (Stufe ${l2})`)
await p2.close()
await button('Hier weiterspielen'); await start(page); await page.waitForTimeout(500)
check((await ev('s.save.level')) === l2, 'Neu laden holt den neueren Stand')

// Beschädigter Hauptstand: Sicherungskopie hilft; beide kaputt: Dialog statt Löschen
await page.evaluate((k: string) => { (window as any).__tb.saveNow = () => {}; localStorage.setItem(k, '{kaputt') }, KEY)
await page.reload(); await start(page); await page.waitForTimeout(500)
check((await ev<number>('s.save.level')) > 1, 'Kaputter Stand: Sicherungskopie geladen')
await shot('sicherung')
await page.evaluate(() => { (window as any).__tb.saveNow = () => {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (/spielstand|sicherung/.test(k)) localStorage.setItem(k, '{kaputt2') } })
await page.reload(); await start(page); await page.waitForTimeout(500)
check(await page.getByText('Spielstand nicht lesbar').isVisible(), 'Beide kaputt: Meldung mit drei Wegen')
await shot('kaputt')
await page.setInputFiles('input[type=file]', file); await page.waitForTimeout(600)
check((await ev('s.save.level')) === lvl, 'Aus dem Dialog heraus gerettet')
await page.reload(); await start(page)
check((await ev('s.save.level')) === lvl, 'und wieder gespeichert')

console.log(errors.length ? 'FEHLER:\n' + errors.slice(0, 10).join('\n') : 'Alles in Ordnung, keine Fehler in der Konsole.')
await close()
process.exit(errors.length ? 1 : 0)
