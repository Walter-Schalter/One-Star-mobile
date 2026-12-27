// Leistung mit vielen Gegnern messen: Logikzeit, Zeichenaufrufe, Dreiecke. Ohne Grafikkarte ist die Bildrate nicht aussagekräftig.
import { openGame } from './lib'

let bad = false
for (const q of ['niedrig', 'mittel', 'hoch']) {
  const { page, errors, close } = await openGame({ query: `q=${q}&seed=3`, port: 4196, fresh: q === 'niedrig' })
  for (const n of [150, 300]) {
    await page.evaluate((n: number) => {
      const g = (window as any).__tb
      g.controls.onFirst(); g.session.save.flags.push('vorspann'); g.play(7)
      const w = g.session.world, kinds = ['huscher', 'huscher', 'huscher', 'huscher', 'schild', 'werfer', 'rammer', 'sprenger', 'rufer']
      w.setBuild({ ...w.build, maxHp: 1e9 }); w.hero.hp = 1e9
      for (let i = 0; i < n; i++) { const a = i * 2.4, r = 3 + Math.sqrt(i) * 0.75, p = w.freeSpot(w.hero.x + Math.cos(a) * r, w.hero.z + Math.sin(a) * r); w.spawn(kinds[i % kinds.length], p.x, p.z) }
    }, n)
    await page.waitForTimeout(6000)
    const r = await page.evaluate(() => { const g = (window as any).__tb; return { gegner: g.session.world.enemies.length, logikMs: +g.perf.sim.toFixed(2), aufrufe: g.perf.calls, dreiecke: g.perf.tris } })
    console.log(`  ${q}:`, JSON.stringify(r))
    if (r.logikMs > 4) bad = true
  }
  if (errors.length) { bad = true; console.log(errors.slice(0, 5)) }
  await close()
}
process.exit(bad ? 1 : 0)
