// Gezeichnete Porträts im Anime-Stil (SVG, 200×240). Flächen mit Kontur und einem Schattenton.
export type Who = 'runa' | 'brumm' | 'held' | 'gaertner' | 'baumeister'
export type Mood = 'normal' | 'froh' | 'ernst' | 'traurig'

const O = '#1c1020'
const p = (d: string, f: string, w = 2.4) => `<path d="${d}" fill="${f}" stroke="${O}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`
const q = (d: string, f: string, o = 1) => `<path d="${d}" fill="${f}" opacity="${o}"/>`
const l = (d: string, c = O, w = 2.4) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`
const e = (x: number, y: number, rx: number, ry: number, f: string, o = 1) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" opacity="${o}"/>`

/** Augen, Brauen, Mund für Menschengesichter */
function face(mood: Mood, iris: string, irisDunkel: string, brow: string, glanz = true): string {
  const eye = (x: number, s: number) => {
    if (mood === 'froh') return l(`M${x - 13} 118Q${x} 104 ${x + 13} 118`, O, 4.200)
    const top = mood === 'ernst' ? 108 : mood === 'traurig' ? 110 : 104
    return p(`M${x - 14} ${top + 6}Q${x} ${top - 4} ${x + 14} ${top + 5}L${x + 11} 126Q${x} 133 ${x - 11} 126Z`, '#fff', 0.001) +
      e(x, 118, 9.500, mood === 'ernst' ? 10 : 13, irisDunkel) + e(x, 122, 8, mood === 'ernst' ? 6 : 8, iris) + e(x, 117, 4, 6, '#0c0818') +
      (glanz ? e(x - 3.500, 112, 3.400, 4, '#fff') + e(x + 4, 124, 1.700, 1.700, '#fff') : '') +
      l(`M${x - 15} ${top + 7}Q${x} ${top - 5} ${x + 15} ${top + 5}l${s * 3} ${-2}`, O, 4.500) + l(`M${x - 8} 131Q${x} 134 ${x + 8} 131`, O, 1.400)
  }
  const b = { normal: [92, 90], froh: [89, 87], ernst: [90, 100], traurig: [98, 88] }[mood]
  const mouth = {
    normal: l('M91 154q9 5 18 0', O, 2.600),
    froh: p('M86 149q14 3 28 0q-3 17 -14 17t-14-17z', '#8a2f3a', 2.200) + q('M93 162q7 -6 14 0q-7 5-14 0z', '#ff8a8a'),
    ernst: l('M91 156q9-2 18 0', O, 2.800),
    traurig: l('M91 158q9-7 18 0', O, 2.600),
  }[mood]
  return eye(75, -1) + eye(125, 1) + l(`M60 ${b[0]}Q73 ${(b[0] + b[1]) / 2 - 5} 90 ${b[1]}`, brow, 3.600) + l(`M140 ${b[0]}Q127 ${(b[0] + b[1]) / 2 - 5} 110 ${b[1]}`, brow, 3.600) +
    l('M101 138l-3 4 4 1', '#a8624e', 1.800) + mouth
}
const head = (skin: string, shade: string) =>
  p('M82 152h36v34l-18 14-18-14z', shade) + e(46, 120, 9, 14, skin) + e(154, 120, 9, 14, skin) +
  p('M48 98C48 60 70 46 100 46s52 14 52 52c0 30-6 48-20 60-10 10-22 17-32 17s-22-7-32-17c-14-12-20-30-20-60z', skin) +
  q('M52 108c2 24 8 40 20 50 8 8 18 14 28 14-22 0-42-22-48-64z', shade, 0.7)
const blush = (mood: Mood) => mood === 'froh' || mood === 'normal' ? e(66, 141, 9, 4.500, '#ff6a7a', 0.35) + e(134, 141, 9, 4.500, '#ff6a7a', 0.35) : ''
const traene = (mood: Mood) => mood === 'traurig' ? p('M66 134c4 6 5 9 2 11s-6-1-2-11z', '#aee6ff', 1.200) : ''

/** Held und Baumeister teilen Gesicht und Frisur, nur Farben und Kleidung unterscheiden sich */
function wild(mood: Mood, c: { skin: string; shade: string; hair: string; hairL: string; tip: string; iris: string; irisD: string; coat: string; coatS: string; trim: string; scarf: string; scarfS: string; glanz: boolean }) {
  return p('M40 130C22 96 26 58 48 40L42 22l24 10L78 6l18 20 24-18 4 24 30-6-10 22c24 16 28 50 14 82l-4-26-10 32H56l-10-30z', c.hair) +
    q('M42 22l24 10-14 8zM78 6l18 20-16 2zM120 8l4 24-12-8zM154 26l-10 22-6-16z', c.tip) +
    // Mantel
    p('M12 240c2-34 22-52 60-60l28 20 28-20c38 8 58 26 60 60z', c.coat) + q('M20 240c4-24 18-40 42-48l-8 48zM180 240c-4-24-18-40-42-48l8 48z', c.coatS) +
    l('M74 190l14 50M126 190l-14 50', c.trim, 5) +
    head(c.skin, c.shade) +
    // Schal
    p('M62 168c10 14 24 20 38 20s28-6 38-20l8 18c-10 16-28 24-46 24s-36-8-46-24z', c.scarf) + q('M62 184c10 12 24 17 38 17s28-5 38-17l2 6c-10 12-24 19-40 19s-30-7-40-19z', c.scarfS) +
    p('M130 200l22 36-14-2-6 8-16-36z', c.scarf) +
    face(mood, c.iris, c.irisD, c.hair, c.glanz) +
    // Pony mit Strähnen
    p('M46 104C40 62 62 36 100 36s62 26 54 70l-8-26-6 22-12-34-4 26-20-28c-2 16-10 28-24 36l6-24c-10 14-22 22-32 26z', c.hair) +
    q('M128 68l12 34 6-22 4 10c0-14-8-24-22-22zM54 100c6-4 12-8 16-14l-4 14z', c.tip, 0.85) + l('M66 52q22-14 52-6', c.hairL, 4) +
    p('M98 38c-2-18 10-28 28-28-10 6-14 14-12 24z', c.hair)
}

function runa(mood: Mood): string {
  const hair = '#e8a93a', hairS = '#b9742a', cape = '#ffc62e', capeS = '#d8901c'
  return p('M40 176C24 140 22 92 40 66c12-22 34-32 60-32s48 10 60 32c18 26 16 74 0 110l-20-14H60z', hairS) +
    // Umhang
    p('M14 240c4-40 26-58 60-64l26 14 26-14c34 6 56 24 60 64z', cape) + q('M26 240c4-26 18-42 40-50l-10 50zM174 240c-4-26-18-42-40-50l10 50z', capeS) +
    p('M70 176l30 40 30-40-12 64H82z', '#7a3b2a') +
    head('#ffd9bc', '#eeb095') +
    p('M64 172c8 12 22 18 36 18s28-6 36-18l12 14c-10 16-30 24-48 24s-38-8-48-24z', cape) + p('M100 200l8 10-8 10-8-10z', '#7fe8ff', 2) +
    blush(mood) + face(mood, '#ffb02e', '#8a3d10', '#9a5a20') + traene(mood) +
    // kurzes, rundes Haar
    p('M46 134c-4 6-10 10-16 10 8-20 4-42 6-58 6-34 32-54 64-54s58 20 64 54c2 16-2 38 6 58-6 0-12-4-16-10-2 10 0 20 4 26-16-2-22-20-12-58-2-8-6-14-8-22-8 10-20 16-34 18l8-20c-12 16-34 24-54 24 6-6 10-12 10-20-6 8-10 18-10 30 6 30 2 46-14 52 6-8 6-20 2-30z', hair) +
    l('M62 58q26-20 60-10', '#ffe08a', 5) + l('M52 78q4-8 10-12', '#ffe08a', 4) + p('M100 34c6-14 18-18 30-14-12 2-18 8-20 18z', hair) +
    // Laterne am Stab
    l('M178 240L182 46q0-22-18-22-10 0-10 12', '#6a3a22', 7) + l('M154 36v10', '#c9973f', 3) +
    e(154, 68, 30, 30, '#ffd76a', 0.28) + p('M140 50h28l-4-8h-20z', '#c9973f') + p('M138 52h32l-4 32h-24z', '#ffe27a') + e(154, 68, 8, 13, '#fff8d0') +
    l('M146 52l2 32M162 52l-2 32', '#c9973f', 2.400) + p('M142 84h24l-6 10h-12z', '#c9973f') +
    p('M168 170c10-4 20 2 20 10s-10 12-18 8z', '#ffd9bc')
}

function brumm(mood: Mood): string {
  const st = '#97937f', stS = '#6c695c', stL = '#bcb8a2', glow = '#7ff5da'
  const auge = (x: number) => {
    const h = mood === 'froh' ? l(`M${x - 12} 108q12-12 24 0`, glow, 6) : e(x, 106, 13, mood === 'ernst' ? 5 : mood === 'traurig' ? 7 : 10, glow) + e(x, 106, 6, mood === 'ernst' ? 3 : 5, '#e8fff8')
    return e(x, 106, 21, 17, '#2a2a2c') + e(x, 106, 18, 14, glow, 0.2) + h
  }
  const brow = { normal: [88, 86], froh: [84, 82], ernst: [86, 96], traurig: [96, 84] }[mood]
  return p('M4 240l10-54 34-22 30 8h44l30-8 34 22 10 54z', stS) + p('M14 186l34-22 8 34-44 22zM186 186l-34-22-8 34 44 22z', st) +
    // Kopf
    p('M54 42l30-16h40l28 20 10 58-10 52-26 20H76l-28-22-10-52z', st) + q('M124 26l28 20 10 58-10 52-26 20 10-70z', stS) + q('M54 42l30-16h40L96 46 62 62z', stL) +
    auge(76) + auge(124) +
    p(`M46 ${brow[0]}L98 ${brow[1]}l-2 10-48 2z`, stL) + p(`M154 ${brow[0]}L102 ${brow[1]}l2 10 48 2z`, stL) +
    p('M92 108h16l6 30H86z', stL) +
    (mood === 'froh' ? p('M72 148q28 8 56 0-6 22-28 22t-28-22z', '#2a2a2c') : l(mood === 'traurig' ? 'M76 162q24-12 48 0' : mood === 'ernst' ? 'M74 156h52' : 'M76 154q24 8 48 0', O, 4)) +
    l('M132 40l-8 18 8 10M60 132l10 8-4 12', '#4a483f', 2.400) +
    // Moos
    p('M52 44l30-18h26c-2 8-8 6-12 12s-12 0-16 8-10 2-14 10-10 4-16 8z', '#6fae58') + e(64, 46, 5, 4, '#9ad06a') + e(84, 34, 4, 3, '#9ad06a') + p('M150 130c8 4 10 14 4 22l-8-4c-2-8 0-14 4-18z', '#6fae58', 1.600) +
    l('M66 50l-2 16', '#6fae58', 4) + p('M70 14c8 2 10 8 8 14-8 0-12-6-8-14z', '#8fd06a', 2) +
    // Kragen aus Dachziegeln
    [18, 46, 74, 102, 130, 158].map((x, i) => {
      const y = 178 + (i === 2 || i === 3 ? 12 : i === 1 || i === 4 ? 7 : 0)
      return p(`M${x} ${y}h28v18q-14 16-28 0z`, i % 2 ? '#a8523e' : '#c0654a') + l(`M${x + 6} ${y + 4}v14`, '#e08a68', 2.500)
    }).join('') +
    p('M14 180l60 10h52l60-10-4-12-56 10H74l-56-10z', '#5c4638')
}

function gaertner(mood: Mood): string {
  const bark = '#7a5236', barkS = '#54351f', barkL = '#a87850', gold = '#ffd24a'
  const auge = (x: number) => e(x, 122, 15, 11, '#1e1008') + e(x, 122, 17, 13, gold, 0.25) +
    (mood === 'froh' ? l(`M${x - 10} 124q10-11 20 0`, gold, 5) : e(x, 122, 9, mood === 'ernst' ? 3.500 : mood === 'traurig' ? 5 : 7, gold) + e(x, 122, 3.500, 3, '#fff6c8'))
  const bloom = (x: number, y: number, r: number, c: string) => [0, 72, 144, 216, 288].map(a => e(+(x + Math.cos(a * Math.PI / 180) * r).toFixed(1), +(y + Math.sin(a * Math.PI / 180) * r).toFixed(1), r * 0.8, r * 0.8, c)).join('') + e(x, y, r * 0.6, r * 0.6, gold)
  const brow = { normal: [106, 102], froh: [102, 98], ernst: [102, 114], traurig: [114, 100] }[mood]
  return p('M0 240c0-40 14-66 46-78l20 14h68l20-14c32 12 46 38 46 78z', barkS) + l('M20 240q6-40 34-60M180 240q-6-40-34-60M44 240q2-28 22-48M156 240q-2-28-22-48', barkL, 5) +
    p('M54 80h92l10 56-14 36-18-6-10 40-14-20-14 20-10-40-18 6-14-36z', bark) + q('M112 80h34l10 56-14 36-18-6-10 40z', barkS, 0.8) +
    l('M66 96q8 20 2 44M134 96q-8 20-2 44M88 176q2 12-6 24M112 176q-2 12 6 24M100 186v26', barkL, 3) +
    auge(78) + auge(122) +
    l(`M56 ${brow[0]}Q76 ${brow[1] - 6} 94 ${brow[1]}`, '#d8c8a0', 8) + l(`M144 ${brow[0]}Q124 ${brow[1] - 6} 106 ${brow[1]}`, '#d8c8a0', 8) +
    p('M94 122h12l8 30-14 8-14-8z', barkL) + l(mood === 'froh' ? 'M80 164q20 14 40 0' : mood === 'traurig' ? 'M82 172q18-10 36 0' : 'M82 168h36', '#1e1008', 4) +
    // Strohdach-Hut
    p('M2 94Q52 76 100 14q48 62 98 80-46-6-98-4T2 94z', '#e0b45a') + q('M100 14q48 62 98 80-40-6-62-5-20-42-36-75z', '#b98a36') +
    l('M100 20L44 88M100 20L72 88M100 20v68M100 20l28 68M100 20l56 70', '#a8762c', 2) + p('M2 94q48-8 98-4t98 4l-8 10q-42-9-90-6t-90 6z', '#c99a40') + p('M94 16l6-14 6 14z', '#8a5a2a') +
    bloom(40, 90, 9, '#ff9ac0') + bloom(160, 92, 7, '#ffc0d8') + bloom(146, 100, 5, '#fff0f4') + bloom(30, 196, 9, '#ffc0d8') + bloom(170, 214, 8, '#ff9ac0') + bloom(58, 168, 6, '#fff0f4') +
    p('M50 92c-10 6-14 18-10 28 8-4 12-16 10-28zM150 96c10 6 12 16 8 24-8-4-10-14-8-24zM22 178c-10 0-16 8-16 16 10 2 16-6 16-16z', '#6fae58', 1.800)
}

export function portrait(who: Who, mood: Mood = 'normal'): string {
  const body =
    who === 'runa' ? runa(mood) : who === 'brumm' ? brumm(mood) : who === 'gaertner' ? gaertner(mood)
      : who === 'held' ? wild(mood, { skin: '#ffcfa8', shade: '#e59f84', hair: '#231d46', hairL: '#5a50a0', tip: '#4fe8ea', iris: '#40e8ff', irisD: '#1550a0', coat: '#3054b8', coatS: '#233c85', trim: '#ffc247', scarf: '#17c4c8', scarfS: '#0b8494', glanz: true })
        : wild(mood, { skin: '#f1e6e8', shade: '#c7b6c6', hair: '#2a2438', hairL: '#66607e', tip: '#8fc8c8', iris: '#ffd24a', irisD: '#8a6210', coat: '#f7f1e2', coatS: '#d8ccb0', trim: '#e0a92e', scarf: '#ffe08a', scarfS: '#c99a34', glanz: false })
  return `<svg class="portrait p-${who}" viewBox="0 0 200 240" aria-hidden="true">${body}</svg>`
}
