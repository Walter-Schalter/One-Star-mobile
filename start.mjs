// Startet das Spiel: installiert beim ersten Mal, baut, öffnet den Browser. Aufruf über START.bat oder "node start.mjs".
import { spawnSync, spawn } from 'node:child_process'
import { copyFileSync, existsSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

process.chdir(dirname(fileURLToPath(import.meta.url)))
// Der Port bleibt immer gleich, weil der Spielstand im Browser an dieser Adresse hängt.
const PORT = 4173, URL_ = `http://localhost:${PORT}/`
const say = (s) => console.log('  ' + s)
const stop = (s) => { console.log(''); s.forEach(say); console.log(''); process.exit(1) }
const openBrowser = () => {
  if (process.env.TURM_OHNE_BROWSER) return
  const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', URL_]] : process.platform === 'darwin' ? ['open', [URL_]] : ['xdg-open', [URL_]]
  spawn(c, a, { stdio: 'ignore', detached: true }).on('error', () => say(`Bitte öffne im Browser: ${URL_}`)).unref()
}

console.log('\n  === TURMBRECHER ===\n')
const [maj, min] = process.versions.node.split('.').map(Number)
if (maj < 20 || (maj === 20 && min < 19) || (maj === 22 && min < 12))
  stop([`Deine Node.js-Version (${process.versions.node}) ist zu alt.`, 'Bitte lade auf https://nodejs.org die aktuelle LTS-Version und starte danach neu.'])

// Läuft das Spiel schon? Dann nur den Browser öffnen.
let laeuft = ''
try { laeuft = await (await fetch(URL_, { signal: AbortSignal.timeout(1500) })).text() } catch { /* läuft noch nicht */ }
if (laeuft.includes('<title>Turmbrecher</title>')) { say('Das Spiel läuft schon, ich öffne den Browser.'); openBrowser(); process.exit(0) }
if (laeuft) stop([`Ein anderes Programm benutzt gerade die Adresse ${URL_}`, 'Bitte beende es und starte Turmbrecher noch einmal.'])

const same = () => { try { return readFileSync('package-lock.json', 'utf8') === readFileSync('node_modules/.turmbrecher-lock', 'utf8') } catch { return false } }
if (!existsSync('node_modules/vite') || !same()) {
  say('Erster Start: Ich lade die Bausteine. Das dauert ein bis zwei Minuten und braucht einmal Internet.')
  const r = spawnSync('npm', ['ci', '--no-audit', '--no-fund', '--loglevel=error'], { stdio: 'inherit', shell: true })
  if (r.status !== 0) stop(['Das Laden hat nicht geklappt. Ist der PC mit dem Internet verbunden?', 'Bitte START.bat einfach noch einmal starten.'])
  copyFileSync('package-lock.json', 'node_modules/.turmbrecher-lock')
}
say('Baue das Spiel ...')
const { build, preview } = await import('vite')
try {
  await build({ logLevel: 'error' })
  await preview({ preview: { port: PORT, strictPort: true, host: 'localhost' }, logLevel: 'error' })
} catch (e) { stop(['Beim Starten ist etwas schiefgegangen:', String(e?.message ?? e)]) }
say(`Das Spiel läuft: ${URL_}`)
say('Dieses Fenster offen lassen, solange du spielst. Zum Beenden einfach schließen.\n')
openBrowser()
