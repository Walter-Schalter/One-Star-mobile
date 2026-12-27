// Menüs: Titel, Pause, Einstellungen, Ergebnis, Rückfrage. Maus und Tastatur (Pfeile, Tab, Enter, Esc).
import './style.css'
import { icon } from './icons'
import type { Settings } from './settings'

export type { Settings } from './settings'

type Btn = { text: string; icon?: string; cls?: string; onClick(): void }

const KEYS: [string[], string][] = [
  [['W', 'A', 'S', 'D'], 'Laufen'], [['Maus'], 'Zielen'], [['Leertaste'], 'Ausweichen'],
  [['Q', 'E', 'R', 'F'], 'Fähigkeiten'], [['Esc'], 'Pause'],
]
const keyBar = () => `<div class="tasten">${KEYS.map(([k, t]) => `<div>${k.map(x => `<kbd>${x}</kbd>`).join('')}<span>${t}</span></div>`).join('')}</div>`

// Zersplitterter Schriftzug: derselbe Text, in Scherben geschnitten und leicht versetzt
const SHARDS: [string, number, number, number][] = [
  // Polygon, dx, dy, Drehung
  ['0,0 190,0 150,190 0,190', -1.5, 1, -0.2],
  ['190,0 415,0 455,98 150,190', 0, -2, 0],
  ['150,190 455,98 500,190', -1, 4, 0.4],
  ['415,0 650,0 600,108 455,98', 2, -4, 0.6],
  ['455,98 600,108 640,190 500,190', 2, 3, -0.5],
  ['650,0 1000,0 1000,80 600,108', 5, -1, 0.5],
  ['600,108 1000,80 1000,190 640,190', 4, 3, -0.4],
]
const WORD = 'x="500" y="138" text-anchor="middle" textLength="920" lengthAdjust="spacingAndGlyphs"'
function logo(): string {
  const clips = SHARDS.map(([pts], i) => `<clipPath id="tb-s${i}"><polygon points="${pts}"/></clipPath>`).join('')
  // erst alle Konturen, dann alle Füllungen: so schneidet keine Scherbe in die Nachbarbuchstaben
  const layer = (cls: string, extra: string) => SHARDS.map(([, dx, dy, rot], i) =>
    `<g class="scherbe" style="--dx:${dx}px;--dy:${dy}px;--rot:${rot}deg;--i:${i}"><g clip-path="url(#tb-s${i})"><text ${WORD} class="${cls}" ${extra}>TURMBRECHER</text></g></g>`).join('')
  const parts = layer('kontur', '') + layer('fuell', 'fill="url(#tb-gold)"')
  return `<svg class="logo" viewBox="-20 -20 1040 230" role="img" aria-label="Turmbrecher">
    <defs><linearGradient id="tb-gold" x1="0" y1="34" x2="0" y2="140" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#fffdf0"/><stop offset=".42" stop-color="#ffd872"/><stop offset=".55" stop-color="#e8952e"/><stop offset=".62" stop-color="#ffc253"/><stop offset="1" stop-color="#b8431f"/>
    </linearGradient>${clips}</defs>
    <path class="hieb" d="M-10 170 392 130 372 138 1014 44 622 128 646 126z"/>
    ${parts}
    <g class="splitter"><path d="M168 8l22 6-18 14z"/><path d="M462 176l16 4-12 16z"/><path d="M628 -6l12 20-22-6z"/><path d="M982 112l26-4-18 18z"/><path d="M22 176l20-10-6 22z"/><path d="M400 -12l9 14-13 1z"/></g>
  </svg>`
}

export class Screens {
  private layer: HTMLDivElement
  private back: (() => void) | null = null
  private isOpen = false

  constructor(root: HTMLElement, private onUi: (sound: string) => void) {
    this.layer = document.createElement('div')
    this.layer.className = 'schirm aus'
    root.appendChild(this.layer)
    window.addEventListener('keydown', this.key, true)
    this.layer.addEventListener('pointerover', e => {
      const b = (e.target as Element).closest<HTMLElement>('button, input')
      if (b && b !== document.activeElement) { b.focus({ preventScroll: true }); this.onUi('hover') }
    })
  }

  get open(): boolean { return this.isOpen }

  close(): void {
    this.isOpen = false
    this.back = null
    this.layer.className = 'schirm aus'
    this.layer.innerHTML = ''
  }

  title(o: { canContinue: boolean; continueText: string; notice?: string; onStart(): void; onSettings(): void; onTransfer?(): void }): void {
    const s = this.show('titel', null)
    s.innerHTML = `<div class="kopf">${logo()}<div class="motto"><span>Schlag dich nach oben</span></div></div>
      <div class="fuss">${o.notice ? '<div class="hinweis tafel"></div>' : ''}<nav></nav>${keyBar()}</div>`
    if (o.notice) s.querySelector('.hinweis')!.textContent = o.notice
    const b: Btn[] = [
      { text: o.canContinue ? 'Weiterspielen' : 'Spiel starten', icon: 'treppe', cls: 'gross haupt', onClick: o.onStart },
      { text: 'Einstellungen', icon: 'zahnrad', onClick: o.onSettings },
    ]
    if (o.onTransfer) b.push({ text: 'Spielstand', icon: 'buch', onClick: o.onTransfer })
    this.buttons(s.querySelector('nav')!, b)
    if (o.continueText) {
      const small = document.createElement('small')
      small.textContent = o.continueText
      s.querySelector('nav .haupt .lbl')!.appendChild(small)
    }
    this.focusFirst()
  }

  pause(o: { onResume(): void; onSettings(): void; onQuit(): void; quitText: string; resumeText?: string; extra?: { text: string; icon: string; onClick(): void }[]; info?: string }): void {
    const s = this.show('pause', o.onResume)
    s.innerHTML = `<div class="fenster tafel schmal"><h2>Pause</h2>${o.info ? '<p class="info"></p>' : ''}<nav class="spalte"></nav></div>${keyBar()}`
    if (o.info) s.querySelector('.info')!.textContent = o.info
    this.buttons(s.querySelector('nav')!, [
      { text: o.resumeText ?? 'Weiterkämpfen', icon: 'pfeil', cls: 'gross haupt', onClick: o.onResume },
      ...(o.extra ?? []),
      { text: 'Einstellungen', icon: 'zahnrad', onClick: o.onSettings },
      { text: o.quitText, icon: 'lagerfeuer', cls: 'leise', onClick: o.onQuit },
    ])
    this.focusFirst()
  }

  settings(cur: Settings, onChange: (s: Settings) => void, onBack: () => void): void {
    const s = this.show('einstellungen', onBack)
    const val: Settings = { ...cur }
    const change = () => onChange({ ...val })
    s.innerHTML = `<div class="fenster tafel"><h2>Einstellungen</h2>
      <section><h3>${icon('stern')}Grafik</h3>
        <div class="zeile"><span>Qualität</span><div class="tabs" role="radiogroup"></div></div>
        <div class="zeile"><span>Kamerawackeln</span><div data-regler="shake"></div></div>
        <div class="zeile"><span>Schadenszahlen</span><div data-schalter="zahlen"></div></div>
        <div class="zeile"><span>Vollbild</span><div data-schalter="vollbild"></div></div>
      </section>
      <section><h3>${icon('ton')}Ton</h3>
        <div class="zeile"><span>Gesamt</span><div data-regler="master"></div></div>
        <div class="zeile"><span>Effekte</span><div data-regler="sfx"></div></div>
        <div class="zeile"><span>Musik</span><div data-regler="musik"></div></div>
      </section>
      <nav></nav></div>`
    const tabs = s.querySelector('.tabs')!
    for (const [id, name] of [['auto', 'Auto'], ['niedrig', 'Niedrig'], ['mittel', 'Mittel'], ['hoch', 'Hoch']] as const) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'tab' + (val.quality === id ? ' an' : '')
      b.setAttribute('role', 'radio')
      b.setAttribute('aria-checked', String(val.quality === id))
      b.textContent = name
      b.onclick = () => {
        val.quality = id
        for (const t of tabs.children) { t.classList.toggle('an', t === b); t.setAttribute('aria-checked', String(t === b)) }
        this.onUi('klick'); change()
      }
      tabs.appendChild(b)
    }
    for (const box of s.querySelectorAll<HTMLElement>('[data-regler]')) {
      const k = box.dataset.regler as 'shake' | 'master' | 'sfx' | 'musik'
      box.className = 'regler'
      box.innerHTML = `<input type="range" min="0" max="100" step="5" aria-label="${box.previousElementSibling!.textContent}"><output></output>`
      const inp = box.querySelector('input')!, out = box.querySelector('output')!
      const paint = () => { out.textContent = inp.value + ' %'; inp.style.setProperty('--f', inp.value + '%') }
      inp.value = String(Math.round(val[k] * 100))
      paint()
      inp.oninput = () => { val[k] = Number(inp.value) / 100; paint(); this.onUi('hover'); change() }
    }
    for (const box of s.querySelectorAll<HTMLElement>('[data-schalter]')) {
      const k = box.dataset.schalter as 'zahlen' | 'vollbild'
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'schalter'
      b.setAttribute('role', 'switch')
      b.setAttribute('aria-label', box.previousElementSibling!.textContent!)
      const paint = () => { b.setAttribute('aria-checked', String(val[k])); b.innerHTML = `<i></i><span>${val[k] ? 'An' : 'Aus'}</span>` }
      paint()
      b.onclick = () => { val[k] = !val[k]; paint(); this.onUi('klick'); change() }
      box.appendChild(b)
      if (k === 'vollbild') {
        // Verlässt man das Vollbild mit Esc, zieht der Schalter nach
        const follow = () => { if (!b.isConnected) document.removeEventListener('fullscreenchange', follow); else { val.vollbild = !!document.fullscreenElement; paint() } }
        document.addEventListener('fullscreenchange', follow)
        // Lehnt der Browser das Vollbild ab, springt der Schalter zurück
        const refused = () => { if (!b.isConnected) document.removeEventListener('fullscreenerror', refused); else if (val.vollbild) { val.vollbild = false; paint(); change() } }
        document.addEventListener('fullscreenerror', refused)
      }
    }
    this.buttons(s.querySelector('nav')!, [{ text: 'Zurück', cls: 'haupt', onClick: onBack }])
    this.focusFirst('.tab.an')
  }

  result(o: { title: string; sub: string; kind: 'sieg' | 'tod'; rows: { label: string; value: string; icon?: string }[]; buttons: { text: string; primary?: boolean; onClick(): void }[] }): void {
    const s = this.show('ergebnis ' + o.kind, null)
    s.innerHTML = `<div class="ausgang">${icon(o.kind === 'sieg' ? 'krone' : 'schaedel', 80)}<h1></h1><p></p></div>
      <div class="fenster tafel"><dl></dl><nav></nav></div>`
    s.querySelector('h1')!.textContent = o.title
    s.querySelector('p')!.textContent = o.sub
    const dl = s.querySelector('dl')!
    o.rows.forEach((r, i) => {
      const d = document.createElement('div')
      d.style.setProperty('--i', String(i))
      d.innerHTML = `<dt>${r.icon ? icon(r.icon) : ''}<span></span></dt><dd></dd>`
      d.querySelector('span')!.textContent = r.label
      d.querySelector('dd')!.textContent = r.value
      dl.appendChild(d)
    })
    dl.classList.toggle('zwei', o.rows.length > 5)
    this.buttons(s.querySelector('nav')!, o.buttons.map(b => ({ text: b.text, cls: b.primary ? 'gross haupt' : '', onClick: b.onClick })))
    // Wer noch auf die Leertaste hämmert, soll das Ergebnis nicht wegdrücken
    const nav = s.querySelector('nav')!
    nav.inert = true
    setTimeout(() => { nav.inert = false; if (nav.isConnected) this.focusFirst('.haupt') }, 800)
  }

  confirm(text: string, yes: string, no: string, cb: (ok: boolean) => void): void {
    const s = this.show('rueckfrage', () => cb(false))
    s.innerHTML = `<div class="fenster tafel schmal"><h2>Sicher?</h2><p class="frage"></p><nav></nav></div>`
    s.querySelector('.frage')!.textContent = text
    this.buttons(s.querySelector('nav')!, [
      { text: no, cls: 'haupt', onClick: () => cb(false) },
      { text: yes, onClick: () => cb(true) },
    ])
    this.focusFirst()
  }

  /** Spielstand: sichern, laden, neu beginnen. onImport liefert einen Fehlertext oder null. */
  transfer(o: { onExport(): void; onImport(file: File): Promise<string | null>; onNew(): void; onBack(): void }): void {
    const s = this.show('spielstand', o.onBack)
    s.innerHTML = `<div class="fenster tafel schmal"><h2>Spielstand</h2><p class="info">Dein Fortschritt wird automatisch in diesem Browser gespeichert.</p><p class="fehler" role="alert"></p><nav class="spalte"></nav></div>`
    const again = () => this.transfer(o)
    const load = this.filePicker(s, o.onImport)
    this.buttons(s.querySelector('nav')!, [
      { text: 'Als Datei sichern', icon: 'buch', cls: 'haupt', onClick: o.onExport },
      { text: 'Datei laden', icon: 'truhe', onClick: load },
      { text: 'Neu beginnen', icon: 'lagerfeuer', cls: 'leise', onClick: () =>
        this.confirm('Wirklich ganz von vorn beginnen?', 'Ja, neu beginnen', 'Abbrechen', a => !a ? again() :
          this.confirm('Ganz sicher? Stufen, Knoten und Beute sind dann weg.\nSichere den Stand vorher als Datei, wenn du ihn behalten willst.', 'Endgültig löschen', 'Abbrechen', b => b ? o.onNew() : again())) },
      { text: 'Zurück', icon: 'pfeil', onClick: o.onBack },
    ])
    this.focusFirst()
  }

  /** Spielstand lässt sich nicht lesen. Es wurde nichts überschrieben. */
  broken(o: { tooNew: boolean; onDownload(): void; onImport(file: File): Promise<string | null>; onNew(): void }): void {
    const s = this.show('spielstand kaputt', null)
    s.innerHTML = `<div class="fenster tafel"><h2>${o.tooNew ? 'Neuerer Spielstand' : 'Spielstand nicht lesbar'}</h2>
      <p class="frage">${o.tooNew ? 'Dieser Spielstand stammt von einer neueren Version des Spiels.' : 'Dein Spielstand ist beschädigt und lässt sich gerade nicht öffnen.'}</p>
      <p class="info">Keine Sorge: Es wurde nichts überschrieben. Du hast drei Wege.</p><p class="fehler" role="alert"></p><nav class="spalte"></nav></div>`
    const load = this.filePicker(s, o.onImport)
    this.buttons(s.querySelector('nav')!, [
      { text: 'Defekten Stand als Datei sichern', icon: 'buch', cls: 'haupt', onClick: o.onDownload },
      { text: 'Gesicherte Datei laden', icon: 'truhe', onClick: load },
      { text: 'Neu beginnen', icon: 'lagerfeuer', cls: 'leise', onClick: () =>
        this.confirm('Mit einem neuen Spielstand beginnen?\nSichere den alten vorher, wenn du ihn behalten willst.', 'Neu beginnen', 'Abbrechen', ok => ok ? o.onNew() : this.broken(o)) },
    ])
    this.focusFirst()
  }

  private filePicker(s: HTMLElement, onImport: (f: File) => Promise<string | null>): () => void {
    const inp = document.createElement('input')
    inp.type = 'file'
    inp.hidden = true
    s.appendChild(inp)
    inp.onchange = async () => {
      const f = inp.files?.[0]
      inp.value = ''
      if (!f) return
      const err = await onImport(f)
      const box = s.querySelector('.fehler')
      if (box) box.textContent = err ?? ''
      if (err) this.onUi('fehler')
    }
    return () => inp.click()
  }

  private show(kind: string, back: (() => void) | null): HTMLDivElement {
    this.isOpen = true
    this.back = back
    this.layer.className = 'schirm ' + kind
    this.onUi('auf')
    return this.layer
  }

  private buttons(box: Element, list: Btn[]): void {
    for (const d of list) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'knopf ' + (d.cls ?? '')
      b.innerHTML = `<span class="innen">${d.icon ? icon(d.icon) : ''}<span class="lbl"></span></span>`
      b.querySelector('.lbl')!.textContent = d.text
      // erst nach dem Ereignis ausführen, damit Enter nicht in den nächsten Schirm durchschlägt
      b.onclick = () => { this.onUi(d.onClick === this.back ? 'zu' : 'klick'); d.onClick() }
      box.appendChild(b)
    }
  }

  private focusables(): HTMLElement[] { return [...this.layer.querySelectorAll<HTMLElement>('button, input:not([hidden])')] }

  private focusFirst(sel?: string): void {
    const f = (sel && this.layer.querySelector<HTMLElement>(sel)) || this.focusables()[0]
    f?.focus({ preventScroll: true })
  }

  private key = (e: KeyboardEvent): void => {
    // Menü und Gespräch liegen darüber und haben Vorrang
    if (!this.isOpen || document.querySelector('.menue:not(.aus), .dialog:not(.aus)')) return
    const done = () => { e.preventDefault(); e.stopImmediatePropagation() }
    if (e.code === 'Escape') {
      done()
      if (!e.repeat && this.back) { this.onUi('zu'); this.back() }
      return
    }
    // gehaltene Enter-/Leertaste soll nicht durchklicken
    if (e.repeat && (e.code === 'Enter' || e.code === 'Space')) return done()
    const list = this.focusables()
    if (!list.length) return
    const cur = document.activeElement as HTMLElement
    const i = list.indexOf(cur)
    const range = cur instanceof HTMLInputElement && cur.type === 'range'
    let step = 0
    if (e.code === 'ArrowDown' || (e.code === 'ArrowRight' && !range)) step = 1
    else if (e.code === 'ArrowUp' || (e.code === 'ArrowLeft' && !range)) step = -1
    else if (e.code === 'Tab') step = e.shiftKey ? -1 : 1
    else return
    done()
    list[i < 0 ? 0 : (i + step + list.length) % list.length].focus({ preventScroll: true })
    this.onUi('hover')
  }
}
