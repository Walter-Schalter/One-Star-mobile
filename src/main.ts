import './ui/style.css'
import { Game } from './game'

try {
  const game = new Game()
  ;(window as unknown as { __tb: Game }).__tb = game
  game.boot()
} catch (e) {
  console.error(e)
  document.body.innerHTML = '<div style="font:18px sans-serif;color:#ffe9c8;padding:12vh 10vw;line-height:1.6"><h1>Turmbrecher kann nicht starten</h1><p>Dein Browser konnte die 3D-Grafik nicht öffnen. Bitte probiere eine aktuelle Version von Chrome, Edge oder Firefox und schalte in den Einstellungen die Hardwarebeschleunigung ein.</p></div>'
}
