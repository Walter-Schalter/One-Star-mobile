// Gespräche im Stil einer Visual Novel und ganzflächiger Vorspann/Abspann.
import './style.css'
import './menu.css'
import { SPRECHER, type Zeile, type Sprecher } from '../data/story'
import { portrait, type Who } from './portraits'

const COLOR: Record<Sprecher, string> = { runa: '#ffd76a', brumm: '#8fd0c0', turm: '#c4b6c8', du: '#6ff0ff', gaertner: '#a8e07a', baumeister: '#fff0b8' }
const WHO: Partial<Record<Sprecher, Who>> = { runa: 'runa', brumm: 'brumm', du: 'held', gaertner: 'gaertner', baumeister: 'baumeister' }

export class Dialog {
  private layer: HTMLDivElement
  private opened = false
  private queue: Zeile[] = []
  private line: Zeile | null = null
  private timer = 0
  private typed = 0
  private since = 0
  private done: () => void = () => {}
  private skippable = true
  /** Vorspann-Modus: verbleibende Absätze */
  private rest: HTMLElement[] | null = null

  constructor(root: HTMLElement, private onUi: (sound: string) => void) {
    this.layer = document.createElement('div')
    this.layer.className = 'schirm dialog aus'
    root.appendChild(this.layer)
    window.addEventListener('keydown', this.key, true)
    this.layer.addEventListener('click', e => {
      const b = (e.target as Element).closest<HTMLElement>('button')
      if (!b) return this.next()
      if (b.dataset.k === 'skip') { this.onUi('zu'); this.finish() }
      else if (b.dataset.k === 'weiter') this.next()
      else this.choose(Number(b.dataset.k))
    })
  }

  get isOpen(): boolean { return this.opened }

  play(zeilen: Zeile[], o: { onDone(): void; skippable?: boolean }): void {
    this.start(o.onDone, o.skippable !== false, 'gespraech')
    this.queue = zeilen.slice()
    this.layer.innerHTML = `${this.skippable ? '<button type="button" class="skip" data-k="skip">Überspringen <kbd>Esc</kbd></button>' : ''}
      <div class="buehne"><div class="bild"></div><div class="kasten tafel"><div class="name"></div><div class="satz" aria-live="polite"><span></span><span class="rest"></span></div><div class="wahlen"></div><div class="weiter">▼</div></div></div>`
    this.advance()
  }

  text(absaetze: string[], onDone: () => void): void {
    this.start(onDone, true, 'vorspann')
    this.layer.innerHTML = `<button type="button" class="skip" data-k="skip">Überspringen <kbd>Esc</kbd></button><div class="absaetze">${absaetze.map(() => '<p></p>').join('')}</div>
      <button type="button" class="knopf haupt fertig" data-k="weiter"><span class="innen">Weiter</span></button>`
    const ps = [...this.layer.querySelectorAll<HTMLElement>('p')]
    ps.forEach((p, i) => (p.textContent = absaetze[i]))
    this.rest = ps
    this.reveal()
    this.timer = window.setInterval(() => this.reveal(), 2600)
  }

  private start(done: () => void, skippable: boolean, mode: string): void {
    clearInterval(this.timer)
    this.opened = true
    this.done = done
    this.skippable = skippable
    this.rest = null
    this.line = null
    this.since = performance.now()
    this.layer.className = 'schirm dialog ' + mode
    ;(document.activeElement as HTMLElement | null)?.blur()
  }

  /** Sofort schließen, ohne dass es als gesehen gilt. */
  close(): void { if (this.opened) { this.done = () => {}; this.finish() } }
  private finish(): void {
    clearInterval(this.timer)
    this.opened = false
    this.layer.className = 'schirm dialog aus'
    this.layer.innerHTML = ''
    this.done()
  }

  private reveal(): void {
    const p = this.rest?.shift()
    p?.classList.add('da')
    if (!this.rest?.length) { clearInterval(this.timer); this.layer.querySelector('.fertig')!.classList.add('da') }
  }

  private advance(): void {
    const z = this.queue.shift()
    if (!z) return this.finish()
    this.line = z
    this.typed = 0
    const who = WHO[z.wer]
    const stage = this.layer.querySelector<HTMLElement>('.buehne')!
    stage.className = 'buehne ' + (z.wer === 'du' ? 'links' : 'rechts') + (who ? '' : ' erzaehler')
    stage.style.setProperty('--c', COLOR[z.wer])
    stage.querySelector('.bild')!.innerHTML = who ? portrait(who) : ''
    stage.querySelector('.name')!.textContent = SPRECHER[z.wer]
    stage.querySelector('.wahlen')!.innerHTML = ''
    stage.querySelector('.weiter')!.classList.remove('da')
    this.type(0)
    clearInterval(this.timer)
    this.timer = window.setInterval(() => this.type(this.typed + 1), 22)
  }

  /** Schreibmaschine: der Rest steht unsichtbar da, damit nichts umbricht */
  private type(n: number): void {
    const t = this.line!.t
    this.typed = Math.min(n, t.length)
    const [a, b] = this.layer.querySelectorAll('.satz span')
    a.textContent = t.slice(0, this.typed)
    b.textContent = t.slice(this.typed)
    if (this.typed < t.length) return
    clearInterval(this.timer)
    const box = this.layer.querySelector('.wahlen')!
    if (this.line!.wahl) {
      if (box.children.length) return
      this.line!.wahl.forEach((w, i) => {
        const b = document.createElement('button')
        b.type = 'button'; b.className = 'knopf'; b.dataset.k = String(i)
        b.innerHTML = `<span class="innen"><kbd>${i + 1}</kbd><span></span></span>`
        b.querySelector('.innen > span')!.textContent = w.t
        box.appendChild(b)
      })
      ;(box.firstElementChild as HTMLElement).focus()
    } else this.layer.querySelector('.weiter')!.classList.add('da')
  }

  private next(): void {
    if (performance.now() - this.since < 250) return
    if (this.rest) {
      if (!this.rest.length) { this.onUi('klick'); return this.finish() }
      clearInterval(this.timer)
      this.reveal()
      if (this.rest.length) this.timer = window.setInterval(() => this.reveal(), 2600)
      return
    }
    if (!this.line) return
    if (this.typed < this.line.t.length) return this.type(this.line.t.length)
    if (this.line.wahl) return
    this.onUi('klick')
    this.advance()
  }

  private choose(i: number): void {
    const w = this.line?.wahl?.[i]
    if (!w || this.typed < this.line!.t.length) return
    this.onUi('klick')
    this.queue.unshift(...w.a)
    this.advance()
  }

  private key = (e: KeyboardEvent): void => {
    if (!this.opened) return
    e.stopImmediatePropagation()
    e.preventDefault()
    if (e.repeat) return
    if (e.code === 'Escape') { if (this.skippable) { this.onUi('zu'); this.finish() } return }
    const btns = [...this.layer.querySelectorAll<HTMLElement>('.wahlen button')]
    if (btns.length) {
      const i = btns.indexOf(document.activeElement as HTMLElement)
      if (e.code === 'Digit1' || e.code === 'Numpad1') this.choose(0)
      else if (e.code === 'Digit2' || e.code === 'Numpad2') this.choose(1)
      else if (e.code === 'Enter' || e.code === 'Space') this.choose(Math.max(0, i))
      else if (e.code.startsWith('Arrow') || e.code === 'Tab') btns[(i + (e.code === 'ArrowUp' || e.code === 'ArrowLeft' ? -1 : 1) + btns.length) % btns.length].focus()
      return
    }
    if (e.code === 'Enter' || e.code === 'Space') this.next()
  }
}
