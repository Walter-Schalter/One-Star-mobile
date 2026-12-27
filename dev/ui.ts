// Testseite für die Oberfläche: ui.html?s=hud|boss|titel|titel2|pause|einstellungen|sieg|tod|frage|icons|tipp
import { Hud, type HudView } from '../src/ui/hud'
import { Screens } from '../src/ui/screens'
import { DEFAULT_SETTINGS } from '../src/ui/settings'
import { ICON_NAMES, icon, skillIcon } from '../src/ui/icons'
import { SKILL_IDS } from '../src/data/skills'

const root = document.getElementById('root')!
const bg = document.getElementById('bg')!
for (let i = 0; i < 60; i++) {
  const e = document.createElement('i')
  e.style.left = ((i * 37) % 97) + '%'
  e.style.top = ((i * 53) % 91) + '%'
  bg.appendChild(e)
}
const log: string[] = []
;(window as any).log = log
const nix = () => {}
const scr = new Screens(root, s => log.push(s))
;(window as any).scr = scr
const s = new URLSearchParams(location.search).get('s') ?? 'hud'
const W = innerWidth, H = innerHeight

const view: HudView = {
  hp: 640, maxHp: 900, shield: 120, level: 14, xp: 320, xpNeed: 500, points: 2,
  slots: [
    { skill: 'feuerball', cd: 0, cdMax: 2.2, key: 'Q' },
    { skill: 'klingenwirbel', cd: 4.3, cdMax: 6.5, key: 'E' },
    { skill: 'sog', cd: 1.4, cdMax: 8, key: 'R' },
    { skill: 'sonnensturz', cd: 0, cdMax: 34, key: 'F' },
  ],
  dodge: { charges: 1, max: 2, cd: 0.6 },
  objective: { text: 'Besiege die Horde', have: 186, need: 300, done: false },
  floorName: 'Etage 3 · Abendgärten', kills: 1284,
  mats: { splitter: 143, glutkern: 12, leerenstaub: 7, klingenstahl: 4, waechterherz: 1 },
  boss: null,
  markers: [
    { x: -100, y: H * 0.45, angle: Math.PI, kind: 'siegel', onScreen: false },
    { x: W + 200, y: H * 0.7, angle: 0.3, kind: 'anfuehrer', onScreen: false },
    { x: W * 0.66, y: -80, angle: -1.3, kind: 'ausgang', onScreen: false },
    { x: W * 0.28, y: H * 0.5, angle: 0, kind: 'truhe', onScreen: true },
  ],
  companions: [{ id: 'runa', hp: 300, maxHp: 400, down: 0 }, { id: 'brumm', hp: 0, maxHp: 900, down: 7.4 }],
  enemyBars: [
    { x: W * 0.42, y: H * 0.34, w: 90, f: 0.62, elite: true, name: 'Riesiger Rammbulle' },
    { x: W * 0.57, y: H * 0.44, w: 40, f: 0.35, elite: false, name: 'Huscher' },
  ],
  hint: 'Drücke <kbd>F</kbd> für den Sonnensturz',
}

if (s === 'hud' || s === 'boss' || s === 'tipp') {
  const hud = new Hud(root)
  ;(window as any).hud = hud
  ;(window as any).view = view
  if (s === 'boss') {
    view.boss = { name: 'Wächter der Etage 5', hp: 3400, maxHp: 5200, phase: 2, phases: 3 }
    view.hp = 190; view.shield = 0; view.hint = null; view.companions = []; view.objective.done = true
  }
  hud.update(view)
  if (s === 'hud') {
    hud.toast('<b>Neu:</b> Sog gefunden', 'neu')
    hud.toast('Stufe <b>14</b> erreicht', 'stufe')
    hud.toast('Kombo entdeckt: <b>Implosionsbrand</b>')
    hud.toast('Elite in der Nähe!', 'warn')
  }
  if (s === 'boss') { hud.banner('Zersplittern', 'Neue Kombo'); hud.hurt(0.6) }
} else if (s.startsWith('titel')) {
  scr.title({
    canContinue: s === 'titel', continueText: s === 'titel' ? 'Etage 4 · Stufe 12' : '',
    notice: s === 'titel2' ? 'Dein Spielstand war beschädigt. Die Sicherungskopie wurde geladen.' : undefined,
    onStart: nix, onSettings: nix, onTransfer: nix,
  })
} else if (s === 'pause') {
  scr.pause({ onResume: () => log.push('resume'), onSettings: nix, onQuit: nix, quitText: 'Ins Lager', info: 'Etage 3 · Alles Gesammelte bleibt dir.',
    extra: [{ text: 'Skilltree (2 Punkte)', icon: 'baum', onClick: nix }, { text: 'Kombobuch', icon: 'buch', onClick: nix }] })
} else if (s === 'einstellungen') {
  scr.settings({ ...DEFAULT_SETTINGS }, v => log.push(JSON.stringify(v)), () => log.push('zurueck'))
} else if (s === 'sieg' || s === 'tod') {
  scr.result({
    title: s === 'sieg' ? 'Etage geschafft!' : 'Gefallen', sub: s === 'sieg' ? 'Etage 3 · Abendgärten' : 'Alles Gesammelte bleibt dir.', kind: s,
    rows: [
      { label: 'Zeit', value: '3:42', icon: 'uhr' }, { label: 'Besiegt', value: '1.284', icon: 'schaedel' },
      { label: 'Größter Treffer', value: '1,2 Mio.', icon: 'stern' }, { label: 'Funken', value: '+820', icon: 'funke' },
      { label: 'Turmsplitter', value: '+143', icon: 'splitter' }, { label: 'Glutkern', value: '+12', icon: 'glutkern' },
      ...(s === 'sieg' ? [{ label: 'Wächterherz', value: '+1', icon: 'waechterherz' }, { label: 'Kombos', value: '2 neu', icon: 'buch' }] : []),
    ],
    buttons: s === 'sieg'
      ? [{ text: 'Weiter hoch', primary: true, onClick: nix }, { text: 'Ins Lager', onClick: nix }]
      : [{ text: 'Nochmal', primary: true, onClick: nix }, { text: 'Ins Lager', onClick: nix }],
  })
} else if (s === 'frage') {
  scr.confirm('Spielstand wirklich überschreiben?\nDer alte Stand wird gesichert.', 'Überschreiben', 'Abbrechen', nix)
} else if (s === 'icons') {
  bg.style.background = '#2b2138'
  bg.innerHTML = ''
  root.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:10px;padding:16px;color:#eee;font:11px sans-serif">${ICON_NAMES.map(n => `<div style="width:80px;text-align:center">${icon(n, 64)}<br>${n}</div>`).join('')}
    <div style="width:100%;display:flex;gap:18px;padding-top:8px">${SKILL_IDS.map(i => skillIcon(i, 56)).join('')}${ICON_NAMES.slice(0, 9).map(n => icon(n, 20)).join('')}</div></div>`
  import('../src/ui/style.css')
}

// ───── Menüs: ?s=menu&stand=anfang|mitte|ende&tab=…  ·  ?s=dialog|vorspann|transfer|kaputt
if (['menu', 'dialog', 'vorspann', 'transfer', 'kaputt'].includes(s)) {
  const q = new URLSearchParams(location.search), stand = q.get('stand') ?? 'mitte'
  if (s === 'transfer') scr.transfer({ onExport: nix, onImport: async () => 'Diese Datei ist kein Turmbrecher-Spielstand.', onNew: nix, onBack: () => log.push('back') })
  else if (s === 'kaputt') scr.broken({ tooNew: false, onDownload: nix, onImport: async () => null, onNew: nix })
  else if (s === 'dialog' || s === 'vorspann') import('../src/ui/dialog').then(({ Dialog }) => {
    const d = new Dialog(root, t => log.push(t))
    ;(window as any).dlg = d
    // eigene Probezeilen, nichts aus der Geschichte
    if (s === 'vorspann') d.text(['Erster Probeabsatz: So sieht ein Vorspann aus.', 'Zweiter Probeabsatz, etwas länger, damit man den Zeilenumbruch und den Abstand zwischen den Absätzen gut beurteilen kann.', 'Dritter.'], () => log.push('fertig'))
    else d.play([
      { wer: (q.get('wer') ?? 'runa') as any, t: 'Das ist eine Probezeile, lang genug, um in die zweite Zeile zu laufen und den Kasten ordentlich zu füllen. Passt alles?', wahl: [{ t: 'Ja, sieht gut aus.', a: [{ wer: 'du', t: 'Schön.' }] }, { t: 'Noch nicht ganz.', a: [] }] },
      { wer: 'turm', t: 'Eine Erzählzeile ohne Porträt.' },
    ], { onDone: () => log.push('fertig') })
  })
  else Promise.all([import('../src/ui/menu'), import('../src/meta/session'), import('../src/meta/save'), import('../src/data/tree'), import('../src/data/items')]).then(([{ Menu }, { Session }, { newSave }, { TREE }, { RECIPES }]) => {
    const sv = newSave()
    if (stand === 'anfang') { sv.skills = { feuerball: 1, klingenwirbel: 1 }; sv.slots = ['feuerball', 'klingenwirbel', null, null]; sv.level = 2 }
    else {
      const end = stand === 'ende'
      sv.level = end ? 62 : 12
      sv.cleared = end ? 13 : 5
      sv.next = sv.cleared + 1
      sv.skills = end ? Object.fromEntries(SKILL_IDS.map((i, n) => [i, 2 + (n % 5)])) : { feuerball: 3, klingenwirbel: 2, sog: 2, sonnensturz: 1, frostwoge: 1 }
      const learn = end ? TREE.slice(0, 55).map(t => t.id) : ['fb1', 'fb2', 'fb5', 'sg1', 'kw1', 'kw2', 'kp4', 'px1']
      for (const id of learn) sv.nodes[id] = true
      sv.slots = ['feuerball', 'klingenwirbel', 'sog', 'sonnensturz']
      sv.nodes[end ? 'kw3' : 'fb5'] = false
      sv.keys = end ? ['schluessel_glut', 'schluessel_leere', 'schluessel_stahl'] : ['schluessel_glut']
      sv.recipes = RECIPES.filter(r => r.ab <= sv.cleared).map(r => r.id)
      sv.mats = { splitter: end ? 24000 : 160, glutkern: 22, leerenstaub: 9, klingenstahl: 30, waechterherz: end ? 210 : 6 }
      sv.weapons = { startklinge: 1, sturmdolche: 2 }; sv.weapon = 'sturmdolche'
      sv.gear = { glutmantel: true }
      sv.companions = { runa: { points: end ? 14 : 4, nodes: { ru1: true, ru2: true }, aktiv: true }, ...(end ? { brumm: { points: 9, nodes: { br1: true, br2: true, br3: true }, aktiv: false } } : {}) }
      sv.combos = { implosionsbrand: 41, klingensturm: 7, ...(end ? { zersplittern: 300, thermoschock: 12, mauerknall: 5 } : {}) }
      sv.flags = ['fund_1', 'fund_2', 'fund_4']
      sv.stats = { kills: end ? 1234567 : 3120, tode: 3, mauern: 214, maxTreffer: end ? 4.2e7 : 812 }
      sv.spielzeit = end ? 21000 : 2400
    }
    if (q.has('tot')) sv.next = null
    if (q.has('gesehen')) sv.flags.push('vorspann', ...q.get('gesehen')!.split(',').filter(Boolean))
    const hud = q.has('toast') ? new Hud(root) : null
    hud?.show(false)
    const menu = new Menu(root, t => log.push(t))
    const session = new Session(sv)
    ;(window as any).menu = menu
    ;(window as any).session = session
    menu.open(session, { where: (q.get('wo') ?? 'lager') as any, tab: (q.get('tab') ?? 'baum') as any, onClose: () => log.push('close'), onChange: () => log.push('change'), onFloor: n => log.push('floor' + n), onTalk: c => log.push('talk ' + c) })
    hud?.toast('<b>Neu:</b> Rezept gefunden', 'neu')
    hud?.toast('Stufe <b>13</b> erreicht', 'stufe')
  })
}
