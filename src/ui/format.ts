// Zahlen im deutschen Format, überall gleich: 950, 1.250, ab 10.000 abgekürzt (12,5 Tsd., 3,42 Mio. ...), ab 10^30 als Zehnerpotenz.
const EINHEITEN = ['Tsd.', 'Mio.', 'Mrd.', 'Bio.', 'Brd.', 'Trio.', 'Trd.', 'Quad.', 'Quard.']
const GANZ = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 })
const KURZ = new Intl.NumberFormat('de-DE', { maximumSignificantDigits: 3 })
const HOCH = '⁰¹²³⁴⁵⁶⁷⁸⁹'

export function formatZahl(n: number): string {
  const v = Math.round(n)
  const a = Math.abs(v)
  if (a < 10_000) return GANZ.format(v)
  if (!Number.isFinite(a)) return '∞'
  // 999,5 Quard. rundet es schon auf 10^30
  if (a >= 9.995e29) {
    let e = Math.floor(Math.log10(a)), m = Math.round((a / 10 ** e) * 10) / 10
    if (m >= 10) { m /= 10; e++ }
    const hoch = String(e).replace(/\d/g, d => HOCH[+d])
    return `${v < 0 ? '−' : ''}${m === 1 ? '' : KURZ.format(m) + '·'}10${hoch}`
  }
  let stufe = 0
  let w = v / 1000
  // ab 999,5 rundet es auf 1.000: nächste Einheit nehmen
  while (Math.abs(w) >= 999.5 && stufe < EINHEITEN.length - 1) { w /= 1000; stufe++ }
  return `${KURZ.format(w)} ${EINHEITEN[stufe]}`
}
