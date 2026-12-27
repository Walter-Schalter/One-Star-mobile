// Tastatur und Maus. Tasten nach Position (code), damit es auf jeder Tastatur passt.
import type { Input } from './sim/types'

const CAST = ['KeyQ', 'KeyE', 'KeyR', 'KeyF']
export class Controls {
  private down = new Set<string>()
  /** kurz angetippte Tasten gehen auch bei niedriger Bildrate nicht verloren */
  private tapped = new Set<string>()
  mouseX = innerWidth / 2
  mouseY = innerHeight / 2
  onKey: (code: string, ev: KeyboardEvent) => void = () => {}
  onFirst: () => void = () => {}
  /** Im Spiel Leertaste und Pfeile vom Browser fernhalten */
  capture = false

  constructor() {
    addEventListener('keydown', (e) => {
      this.onFirst()
      if (this.capture && !e.ctrlKey && !e.metaKey && (e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab')) e.preventDefault()
      if (!e.repeat) { this.down.add(e.code); this.tapped.add(e.code) }
      this.onKey(e.code, e)
    })
    addEventListener('keyup', (e) => this.down.delete(e.code))
    addEventListener('blur', () => this.reset())
    addEventListener('mousemove', (e) => { this.mouseX = e.clientX; this.mouseY = e.clientY })
    addEventListener('mousedown', () => this.onFirst())
    addEventListener('contextmenu', (e) => e.preventDefault())
  }
  reset(): void { this.down.clear(); this.tapped.clear() }
  private is(c: string): boolean { return this.down.has(c) || this.tapped.has(c) }

  read(out: Input, ax: number, az: number): Input {
    out.mx = (this.is('KeyD') || this.is('ArrowRight') ? 1 : 0) - (this.is('KeyA') || this.is('ArrowLeft') ? 1 : 0)
    out.mz = (this.is('KeyS') || this.is('ArrowDown') ? 1 : 0) - (this.is('KeyW') || this.is('ArrowUp') ? 1 : 0)
    out.ax = ax; out.az = az
    out.dodge = this.is('Space')
    for (let i = 0; i < 4; i++) out.cast[i] = this.is(CAST[i])
    this.tapped.clear()
    return out
  }
}
