// Zahlen im deutschen Format: 950, 1.250, ab 10.000 abgekürzt (12,5 Tsd., 3,42 Mio. ...).
const EINHEITEN = ['Tsd.', 'Mio.', 'Mrd.', 'Bio.', 'Brd.', 'Trio.']
const GANZ = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 })
const KURZ = new Intl.NumberFormat('de-DE', { maximumSignificantDigits: 3 })

export function formatZahl(n: number): string {
  const v = Math.round(n)
  const a = Math.abs(v)
  if (a < 10_000) return GANZ.format(v)
  let stufe = 0
  let w = v / 1000
  // ab 999,5 rundet es auf 1.000: nächste Einheit nehmen
  while (Math.abs(w) >= 999.5 && stufe < EINHEITEN.length - 1) { w /= 1000; stufe++ }
  return `${Math.abs(w) >= 1000 ? GANZ.format(w) : KURZ.format(w)} ${EINHEITEN[stufe]}`
}
