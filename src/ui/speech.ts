// Zurufe im Kampf (kleine Sprechblase links) und der Hinweis an den Stationen im Lager.
import type { CompanionId } from '../sim/types'
import { SPRECHER } from '../data/story'
import { portrait } from './portraits'
import './speech.css'

type Who = CompanionId | 'gaertner' | 'baumeister'
export class Speech {
  private box: HTMLDivElement
  private tip: HTMLDivElement
  private names: HTMLDivElement
  private t = 0
  constructor(root: HTMLElement) {
    this.box = document.createElement('div'); this.box.className = 'zuruf aus'
    this.tip = document.createElement('div'); this.tip.className = 'station aus'
    this.names = document.createElement('div'); this.names.className = 'stationen'
    root.append(this.box, this.names, this.tip)
  }
  say(who: Who, text: string, dur = 3.4): void {
    // Boss-Worte werden nicht von Zurufen verdrängt
    if (this.t > 1.5 && this.box.dataset.boss === '1' && (who === 'runa' || who === 'brumm')) return
    this.box.dataset.boss = who === 'gaertner' || who === 'baumeister' ? '1' : '0'
    this.box.dataset.wer = who
    this.box.innerHTML = `<div class="kopf">${portrait(who)}</div><div class="satz"><b>${SPRECHER[who]}</b><span></span></div>`
    this.box.querySelector('span')!.textContent = text
    this.box.classList.remove('aus')
    void this.box.offsetWidth
    this.t = dur + text.length * 0.02
  }
  update(dt: number): void { if (this.t > 0 && (this.t -= dt) <= 0) this.box.classList.add('aus') }
  clear(): void { this.t = 0; this.box.classList.add('aus'); this.prompt(null); this.names.textContent = '' }
  prompt(html: string | null): void {
    this.tip.classList.toggle('aus', !html)
    if (html) this.tip.innerHTML = `<kbd>E</kbd><span>${html}</span>`
  }
  /** Namensschilder aller Stationen im Lager, damit man sie auch von weitem erkennt. */
  signs(q: { name: string; tat: string; x: number; y: number; on: boolean }[]): void {
    if (this.names.children.length !== q.length) this.names.innerHTML = q.map((s) => `<div><b>${s.name}</b><small>${s.tat}</small></div>`).join('')
    q.forEach((s, i) => {
      const e = this.names.children[i] as HTMLElement
      e.style.opacity = s.on ? '1' : '0'
      e.style.transform = `translate(-50%, -100%) translate(${Math.round(s.x)}px, ${Math.round(s.y)}px)`
    })
  }
  promptAt(x: number, y: number): void { this.tip.style.transform = `translate(-50%, 0) translate(${Math.round(x)}px, ${Math.round(y + 34)}px)` }
}
