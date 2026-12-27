// Handgezeichnete Inline-SVG-Symbole (32×32). Zweifarbig mit dunkler Kontur und Glanz, keine Verläufe (keine doppelten IDs).
import type { SkillId } from '../sim/types'
import { ELEMENT_COLORS, SKILL_ELEMENT } from '../render/palette'

const O = '#170f1e' // Kontur
/** gefüllte Form mit Kontur */
const p = (d: string, f: string, w = 1.6) => `<path d="${d}" fill="${f}" stroke="${O}" stroke-width="${w}" stroke-linejoin="round" paint-order="stroke"/>`
/** Form ohne Kontur (Schatten, Innenfläche) */
const q = (d: string, f: string, o = 1) => `<path d="${d}" fill="${f}" opacity="${o}"/>`
/** Strich mit dunkler Unterlage */
const l = (d: string, c: string, w: number) =>
  `<path d="${d}" fill="none" stroke="${O}" stroke-width="${w + 2.2}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
/** Glanzlicht */
const g = (d: string, o = 0.75) => q(d, '#fff', o)
/** vierzackiger Funkelstern */
const fk = (x: number, y: number, s: number, f = '#fff') =>
  `<path d="M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z" fill="${f}"/>`

/** Schlüssel: Griff als Raute, Farbe je Art */
const key = (a: string, b: string, gem: string) =>
  p('M13 17 25 5l3 3-2 2 3 3-3 3-3-3-2 2 2 2-3 3-3-3-2 2z', a) +
  p('M10 13l8 8-4 8-5-2-4-2-2-5z', b) + q('M10 17l4 4-2 4-5-2-2-3z', gem) + g('M10 14.5l2 2-6 3.5z') + g('M15 16 25 6l1 1-10 10z', 0.45)

const ICONS: Record<string, string> = {
  // --- Fähigkeiten ---
  feuerball: p('M3 4c6 1 9 3 11 5 2-1 5-2 8 0 6 2 8 8 6 13-2 6-9 8-14 6-5-2-8-7-6-12-3-1-5-5-5-12z', '#ff6a1f') +
    q('M8 8c4 2 6 4 7 5l-4 3c-2-2-3-5-3-8z', '#ffb13d') +
    p('M19 12c5 0 8 4 7 8s-5 6-9 5-6-5-4-9c1-2 3-4 6-4z', '#ffc23d', 0) + q('M19.500 15c3 0 5 2 4 5s-4 4-6 3-3-4-1-6z', '#fff3b8') + g('M17 14c2-2 5-2 7 0-3 0-5 0-7 2z'),
  frostwoge: p('M16 2l3 7 6-4-1 8 7 0-5 5 5 6-8 0 1 7-6-4-2 6-3-6-6 4 1-8-7 0 6-5-5-6 8 1-1-8 6 4z', '#3fa9ee') +
    p('M16 7l2 6 5-3-2 6 5 2-6 2 1 5-5-3-4 4v-6l-6-1 5-3-2-6 5 3z', '#aeeaff', 0) + q('M16 11l3 5-3 5-3-5z', '#fff') + g('M10 9l4 3-3 1z'),
  sonnensturz: p('M2 2l9 5-1 3 8 2-6 3z', '#ffb13d') + p('M8 2l10 6 3-3 1 7z', '#ff7a1f') +
    p('M2 9l6 5 3-1 1 6-4-2z', '#ff7a1f') +
    p('M20 8l3 3 5-1-1 5 4 3-4 3 1 5-5 0-3 5-3-4-5 1 1-5-5-3 4-3-2-5 5 0z', '#ff5a18') +
    p('M20 12a8 8 0 1 1-.1 0z', '#ffd23f', 0) + q('M19 15a5 5 0 1 1-.1 0z', '#fff6c2') + g('M15 16c1-2 3-3 5-3-2 1-4 2-5 4z'),
  sog: p('M16 2c8 0 14 6 14 14h-4c0-6-4-10-10-10-5 0-8 3-9 6L2 11c2-5 7-9 14-9z', '#a04dff') +
    p('M16 30C8 30 2 24 2 16h4c0 6 4 10 10 10 5 0 8-3 9-6l5 1c-2 5-7 9-14 9z', '#7a32e0') +
    p('M16 8a8 8 0 1 1-.1 0z', '#3a1478') + q('M16 11c3 0 5 2 5 5s-3 5-5 5c2-1 3-3 2-5s-3-2-5-1c0-2 1-4 3-4z', '#d9a6ff') + fk(15, 17, 4, '#fff') + g('M8 7c3-3 8-4 11-3-4 1-7 2-11 3z'),
  phasensprung: p('M7 3l8 3-3 5 5 4-6 3 2 5-9 6 3-9-4-2 5-5-3-4z', '#5a22b8') + q('M8 6l4 2-3 4 4 4-4 2 1 3-3 2 2-6-2-2 4-4z', '#8c4be8') +
    p('M19 4l11 12-11 12 2-8-8 0 3-4-3-4 8 0z', '#b866ff') + q('M22 10l5 6-5 6 1-4-6 0 2-2-2-2 6 0z', '#f6dcff') + g('M20.500 6.500l6 7-5-3z'),
  sternenschlund: p('M16 1l4 8 9-3-3 9 5 6-9 1-2 9-6-6-8 5 1-10-6-6 9-2z', '#6a2fd0') +
    p('M16 7a9.500 9.500 0 1 1-.1 0z', '#c48bff') + q('M16 9.500a7.200 7.200 0 1 1-.1 0z', '#12042e') +
    l('M11 19c-1-4 3-8 7-6 3 2 2 6-1 6-2 0-3-2-1-3', '#c48bff', 1.3) + fk(23, 9, 3.500) + fk(8, 23, 2.500) + fk(21, 21, 1.800, '#f6dcff'),
  klingenwirbel: p('M16 2c9 1 13 7 13 13-3-5-7-7-12-7l-3 5z', '#ffe9b8') + p('M28 23c-5 8-12 9-18 6 6 0 10-2 12-6l-4-4z', '#ffe9b8') +
    p('M4 23C0 15 3 8 8 5c-3 5-3 9 0 13l6-1z', '#ffe9b8') + g('M17 4c5 1 8 3 10 7-3-3-6-4-10-5z') +
    p('M16 11l5 5-5 5-5-5z', '#e8455a') + g('M16 13l2 2-4 1z'),
  donnerstoss: p('M2 9h10l-3 3H2zM2 15h8l-3 3H2zM4 22h9l-2 3H4z', '#ffcf4a', 1.2) +
    p('M12 6l8 4 10 6-10 6-8 4 4-8-6-2 6-2z', '#ffe9b8') + q('M15 10l12 6-12 6 3-6z', '#e8455a') + q('M18 16h9l-12 6z', '#a8243c') + g('M14 8l6 3 7 4-9-3z'),
  himmelsschnitt: p('M3 29C6 24 10 20 13 18L28 3c1 6-2 12-6 17-5 6-11 9-19 9z', '#e8455a') +
    q('M6 27c5-5 10-9 14-14l6-7c0 5-2 9-5 13-4 5-9 8-15 8z', '#ffe9b8') + q('M10 24l15-16c-1 6-6 13-15 16z', '#fff') + fk(8, 8, 6, '#ffd36b') + fk(25, 26, 4, '#fff'),
  // --- Waffen ---
  startklinge: p('M28 3l1 6-13 14-2-3-3 1 2-3-3-2z', '#b9b4c4') + q('M28 4L13 19l3 3z', '#7d768e') + p('M7 17l9 9-3 2-8-8z', '#8a5a34') + p('M7 23l3 3-4 4-4-4z', '#c9973f') + g('M27 5l-14 12-1-1z'),
  sturmdolche: p('M3 3l5 1 12 13-4 4L4 8z', '#d8f6ff') + p('M29 3l-5 1-12 13 4 4L28 8z', '#d8f6ff') + q('M4 4l14 15-2 2zM28 4L14 19l2 2z', '#7fbbd4') +
    p('M14 19l3 3-4 4 1 2-3 1-2-3-3-2 1-3 2 1 4-4zM18 19l-3 3 4 4-1 2 3 1 2-3 3-2-1-3-2 1-4-4z', '#c9973f', 1.2) + g('M5 4.500l9 9-1 1z'),
  turmhammer: p('M14 14l4 4-11 12-4-4z', '#8a5a34') + p('M16 2l14 13-4 5-3-1-4 4-13-13 4-4 0-3z', '#9aa0b4') + q('M28 15l-4 4-3-1-3 3-4-4 8-8z', '#666c84') +
    p('M14 6l12 12-3 2L11 9z', '#d9a441', 1) + g('M16 3.500l6 5-8 1-2-1z') + fk(27, 26, 4, '#ffd36b'),
  sternbogen: l('M8 3c13 2 22 11 21 21', '#d9a441', 3.200) + l('M8 3L29 24', '#fff4cf', 0.800) +
    l('M23 9L7 25', '#e7e0ff', 1.800) + p('M2 30l1-9 3 3 3 0 0 3 2 2z', '#c48bff', 1.2) + p('M29 3l-2 9-7-7z', '#fff1b0') + fk(10, 10, 4),
  kettensichel: p('M4 14C6 4 18 0 29 6c-8 0-13 2-16 6l1 6-5 1z', '#d4d0e0') + q('M5 13C8 6 17 3 25 5c-9 0-15 3-18 9z', '#fff') +
    p('M9 16l5-1 4 6-4 3z', '#8a5a34') + l('M16 22c3 2 1 5 4 6 4 2 7-1 6-4', '#c9973f', 2) + p('M26 19l4 4-4 4-4-4z', '#e8455a', 1.2),
  // --- Ausrüstung ---
  glutmantel: p('M11 3h10l3 5 4 20-6-3-3 5-3-5-3 5-3-5-6 3L8 8z', '#b8262b') + q('M13 6l-3 20-4 1 3-18z', '#e8553a') + p('M11 3l5 7 5-7-2 9h-6z', '#ffb13d', 1.2) +
    q('M16 15c3 3 4 5 2 8-2 2-5 1-5-2 0-2 2-3 3-6z', '#ffd23f') + g('M12 4l2 3-4 2z', 0.5),
  rissstiefel: p('M9 3h11l-1 14 9 4c2 2 2 5 1 7H8c-2-5 0-9 2-12z', '#4b2a86') + p('M8 26h21v4H8z', '#2c1a4e') + p('M9 3h11v5H9z', '#c9973f', 1.2) +
    l('M15 9l-3 7 5 3-3 7', '#d9a6ff', 1.500) + g('M11 10l1-1v6l-2 3z', 0.45) + fk(4, 14, 3.500, '#c48bff'),
  echohandschuhe: p('M10 30l-1-7-5-7c0-3 3-3 4-1l2 2V7c0-3 4-3 4 0V4c0-3 4-3 4 0v3c0-3 4-3 4 0v4c0-3 4-2 4 1v10l-4 8z', '#3f8fb8') +
    p('M10 25h15l-2 5H11z', '#c9973f', 1.2) + q('M17 15l4 4-4 4-4-4z', '#aeeaff') + g('M11 8v8l-1-1zM15 5v9h-1zM19 8v7h-1z', 0.6),
  turmherz: p('M16 29C8 23 3 17 3 11c0-4 3-7 7-7 3 0 5 2 6 4 1-2 3-4 6-4 4 0 7 3 7 7 0 6-5 12-13 18z', '#c9973f') +
    p('M16 25c-6-5-9-9-9-13 0-4 6-5 9 0 3-5 9-4 9 0 0 4-3 8-9 13z', '#e8455a', 1) + p('M13 12h2v2h2v-2h2v8h-6z', '#fff1c4', 1) + g('M8 9c2-3 4-2 6 0-3-1-4 0-6 3z'),
  // --- Materialien ---
  splitter: p('M10 4l8 6-3 17-8-6z', '#c9b79a') + q('M10 4l1 14 4 9 3-17z', '#8f7c66') + p('M21 10l7 5-5 13-5-5z', '#d9cbb0') + q('M21 10l1 9 1 9 5-13z', '#9c8b72') + p('M3 22l4 2-1 5-4-3z', '#c9b79a', 1.2) + g('M10 6l2 11-4 2z', 0.6),
  glutkern: p('M16 2l11 8 1 12-12 8-12-8 1-12z', '#8f1f18') + p('M16 7l7 6-1 9-6 4-6-4-1-9z', '#ff7a1f') + q('M16 11l4 5-4 7-4-7z', '#ffe08a') + l('M5 11l6 2M27 11l-5 2M16 29v-4', '#ffb13d', 1) + g('M16 4l-9 7 1 6 2-6z', 0.55),
  leerenstaub: p('M6 17c2-3 6-2 8-1 3-4 8-3 9 0 4 0 7 3 6 7-2 7-22 8-26 1-1-3 0-6 3-7z', '#5a22b8') + q('M7 19c2-2 5-1 7 0 2-3 7-3 8 1-5-1-11 3-18 2z', '#a04dff') +
    p('M16 2l4 6-4 7-4-7z', '#c48bff', 1.2) + p('M6 6l3 4-3 4-3-4zM25 7l3 4-3 4-3-4z', '#a04dff', 1.2) + fk(12, 23, 3) + fk(21, 21, 2) + g('M16 4l-2 4h2z'),
  klingenstahl: p('M8 9h19l3 6-6 8H3l-1-6z', '#8fa0b8') + p('M8 9h19l-4 7H2z', '#cdd9e8', 1) + q('M23 16l4-7 3 6-6 8z', '#5d6c86') + p('M5 24h18l-2 5H7z', '#7889a3') + g('M9 10.500h9l-3 3H6z') + fk(27, 6, 4.500, '#ffeccb'),
  waechterherz: p('M4 7l8-3 4 5 4-5 8 3 1 10-13 13L3 17z', '#2f6e52') + p('M8 10l5-1 3 4 3-4 5 1v6l-8 9-8-9z', '#7ef0b0', 1) + q('M16 13l3 5-3 6-3-6z', '#eafff2') + p('M2 6l5-3 1 5zM30 6l-5-3-1 5z', '#c9973f', 1.2) + g('M9 11l4-1-3 6z'),
  // --- Allgemein ---
  funke: p('M16 1c2 9 5 12 15 15-10 3-13 6-15 15-2-9-5-12-15-15C11 13 14 10 16 1z', '#ffb93a') + q('M16 7c1 6 3 8 9 9-6 1-8 3-9 9-1-6-3-8-9-9 6-1 8-3 9-9z', '#fff2a8') + fk(16, 16, 5),
  herz: p('M16 29C7 22 2 17 2 11c0-5 4-8 8-8 3 0 5 2 6 4 1-2 3-4 6-4 4 0 8 3 8 8 0 6-5 11-14 18z', '#e8364f') + q('M16 27c8-6 12-11 12-16-1 8-8 11-14 13z', '#9c1c38') + g('M6 11c0-4 4-6 7-4-3 0-5 2-7 6z'),
  truhe: p('M3 14c0-7 5-10 13-10s13 3 13 10z', '#b4622f') + p('M3 14h26v14H3z', '#8a4522') + p('M3 13h26v4H3z', '#e5b34a', 1.2) + p('M7 5.500l3-1V28H7zM22 4.500l3 1V28h-3z', '#c9973f', 1) + p('M13 13h6v8h-6z', '#ffd86a', 1.2) + q('M15 15h2v4h-2z', O) + g('M6 10c2-3 5-4 8-4-3 2-5 3-8 4z', 0.6),
  schluessel_glut: key('#ffb13d', '#c2381d', '#ffe08a'),
  schluessel_leere: key('#c48bff', '#4b1f9e', '#f6dcff'),
  schluessel_stahl: key('#dbe6f4', '#5d6c86', '#8be4ff'),
  // --- Gegner ---
  huscher: p('M4 5l7 6c3-2 7-2 10 0l7-6-2 11c2 5-1 12-10 13C7 28 4 21 6 16z', '#6a55ad') + q('M16 29c9-1 12-8 10-13-2 6-8 9-18 7 2 4 4 5 8 6z', '#42327a') + p('M9 15l6 3-5 2zM23 15l-6 3 5 2z', '#ff5a7a', 1) + l('M12 24l2-1 2 1 2-1 2 1', '#fff', 0.800),
  schild: p('M16 2l13 4v10c0 8-6 12-13 15C9 28 3 24 3 16V6z', '#2f5d73') + p('M16 6l9 3v8c0 5-4 8-9 10-5-2-9-5-9-10V9z', '#4f8ba6', 1) + p('M16 10l4 6-4 7-4-7z', '#c9973f', 1.2) + q('M16 6l-9 3v8c0 5 4 8 9 10z', '#fff', 0.16),
  werfer: p('M16 1l5 5h-10z', '#c9973f') + p('M9 6h14l4 7-2 13H7L5 13z', '#7a2f6b') + p('M10 11h12l2 3-2 9H10l-2-9z', '#ffb257', 1) + q('M16 13c3 3 3 6 0 8-3-2-3-5 0-8z', '#fff0b8') + l('M16 11v12', '#7a2f6b', 0.800) + p('M9 26h14l-3 4h-8z', '#c9973f', 1.2),
  rammer: p('M1 4c5 0 8 3 9 7h12c1-4 4-7 9-7 1 7-2 11-6 12l-1 9-8 6-8-6-1-9C3 15 0 11 1 4z', '#a83642') + p('M1 4c5 0 8 3 9 7l-4 4C2 13 0 9 1 4zM31 4c-5 0-8 3-9 7l4 4c4-2 6-6 5-11z', '#e9d9b8', 1) +
    p('M10 17l5 3-4 2zM22 17l-5 3 4 2z', '#ffd23f', 1) + p('M11 24h10l-5 5z', '#6b1f2c', 1),
  sprenger: p('M12 8h8l1-5-5-2-5 3z', '#4a2a22') + p('M7 9h18l4 7-3 12H6L3 16z', '#d8541f') + p('M4 9h24v4H4z', '#5b3a34', 1.2) + l('M10 16l4 4-3 5M21 15l-3 6 5 3', '#ffe08a', 1.800) + p('M7 28l3 0-2 3zM25 28h-3l2 3z', '#5b3a34', 1) + g('M7 15l2-1v8z', 0.5),
  rufer: p('M13 2h6v4h-6z', '#c9973f', 1.2) + p('M16 5c8 0 8 9 9 14l4 5H3l4-5c1-5 1-14 9-14z', '#2f8f6a') + p('M3 23h26v4H3z', '#d9a441', 1.2) + p('M13 27h6c0 5-6 5-6 0z', '#7ef0b0', 1.2) + l('M12 16l4 3 4-3', '#d8ffe9', 1.500) + g('M11 10c1-2 3-3 5-3-3 2-4 6-5 10z', 0.55),
  boss: p('M2 3l8 6 6-7 6 7 8-6-3 12v8l-7 2-1 5h-6l-1-5-7-2v-8z', '#3f6b4a') + p('M8 12l8-4 8 4-1 8-5 2v4h-4v-4l-5-2z', '#d8cfb4', 1) + p('M10 15l5 2-1 3-3-1zM22 15l-5 2 1 3 3-1z', '#ff2d55', 1) + p('M16 9l2 3-2 3-2-3z', '#ffd23f', 1),
  runa: p('M16 2l5 5H11z', '#c9973f') + p('M8 8h16v3H8z', '#c9973f', 1.2) + p('M9 11h14l2 7-3 8H10l-3-8z', '#ffd36b') + q('M16 12c4 4 4 8 0 12-4-4-4-8 0-12z', '#fff6c8') + p('M10 26h12l-2 4h-8z', '#b8262b', 1.2) + l('M10 11l2 15M22 11l-2 15', '#c9973f', 1) + p('M27 2l-4 8h3l-3 8 8-11h-4l3-5z', '#c48bff', 1.2),
  brumm: p('M6 8l5-5h10l5 5 3 14-6 7H9l-6-7z', '#8d8a7c') + q('M16 3h5l5 5 3 14-6 7h-7l7-9-2-11z', '#66645c') + p('M7 12h18v4H7z', '#4a483f', 1) + p('M10 13h4v2h-4zM18 13h4v2h-4z', '#7ff0c8', 0.6) + l('M11 23h10', '#4a483f', 1.800) + p('M6 8l5-5 3 2-3 4-4 1zM22 25l4-2-2 4z', '#6fae58', 0.8) + g('M9 7l3-2h5l-6 4z', 0.4),
  // --- Skillknoten ---
  explosion: p('M16 1l4 8 9-4-3 9 6 4-7 3 3 9-9-3-4 6-3-7-9 3 4-9-6-4 8-3-2-9 7 5z', '#ff7a1f') + q('M16 9l3 5 5-1-3 4 3 5-6-1-3 4-1-5-5-1 4-3-1-5z', '#ffe08a'),
  mauer: p('M2 7h12v7H2zM17 7h13v7H17zM2 16h7v7H2zM11 16h13v7H11zM26 16h4v7h-4zM2 25h12v5H2z', '#d98a5a', 1.2) + p('M19 2l-4 11 5 3-6 14 14-17-6-2 4-9z', '#ffe08a'),
  flamme: p('M16 2c2 6 10 9 10 17a10 10 0 0 1-20 0c0-4 3-6 3-10 3 1 4 3 4 5 2-3 3-8 3-12z', '#ff7a1f') + q('M16 15c1 4 5 4 5 8a5 5 0 0 1-10 0c0-3 4-4 5-8z', '#ffe08a'),
  dreikugel: p('M16 2a7 7 0 1 1-.1 0zM8 16a7 7 0 1 1-.1 0zM24 16a7 7 0 1 1-.1 0z', '#ff8a2a') + q('M16 5a3.500 3.500 0 1 1-.1 0zM8 19a3.500 3.500 0 1 1-.1 0zM24 19a3.500 3.500 0 1 1-.1 0z', '#fff0b0'),
  kette: l('M13 19l6-6', '#ffe6a3', 3) + l('M15 9l4-4a5.500 5.500 0 0 1 8 8l-4 4M17 23l-4 4a5.500 5.500 0 0 1-8-8l4-4', '#d8d2e8', 3.200),
  eissplitter: p('M16 1l4 13-4 6-4-6zM3 8l11 8-1 5-6-3zM29 8l-11 8 1 5 6-3zM9 30l4-9 3 1-2 6zM23 30l-4-9-3 1 2 6z', '#aeeaff', 1.3) + g('M16 4v12l-2-3z'),
  eisbahn: p('M2 24c8-6 20-6 28 0l-3 6H5z', '#8be4ff') + g('M7 24c5-3 12-3 17-1-6-1-11 0-17 1z') + l('M7 8h9M4 14h13M19 4l8 8-9 7', '#eafaff', 2.400),
  welle: l('M5 25c0-14 22-14 22 0M11 26c0-7 10-7 10 0', '#8be4ff', 3) + l('M2 19C4 4 28 4 30 19', '#eafaff', 2),
  kegel: p('M9 13a9 9 0 1 1-.1 0z', '#aeeaff') + g('M5 19c1-3 3-4 6-4-3 2-4 3-6 4z') + p('M22 4l3 6-2 3 4 2-1 6-6-4-4 1 2-8z', '#3fa9ee', 1.2) + l('M20 27l8 2M23 22l7 1', '#eafaff', 1.800),
  eisschild: p('M16 2l13 4v10c0 8-6 12-13 15C9 28 3 24 3 16V6z', '#4f8ba6') + p('M16 6l9 3v8c0 5-4 8-9 10-5-2-9-5-9-10V9z', '#aeeaff', 1) + q('M16 10l4 7-4 6-4-6z', '#2563c9'),
  sonnen3: p('M20 3l2 4 5-1-2 5 4 3-5 2v5l-4-3-4 3v-5l-5-2 4-3-2-5 5 1z', '#ffd23f') + p('M8 18a6 6 0 1 1-.1 0zM23 21a5 5 0 1 1-.1 0z', '#ff7a1f') + q('M8 21a3 3 0 1 1-.1 0zM23 23.500a2.500 2.500 0 1 1-.1 0z', '#fff0b0'),
  lavasee: p('M2 20c2-6 8-5 12-4s10-4 14 1 3 9-4 11-17 3-20-1-3-4-2-7z', '#c2381d') + q('M6 21c3-3 7 0 11-2s9-1 9 3-7 6-13 5-9-3-7-6z', '#ff8a2a') + p('M11 9a3 3 0 1 1-.1 0zM20 3a4 4 0 1 1-.1 0z', '#ffd23f', 1.2),
  vulkan: p('M2 30l9-18h10l9 18z', '#6b4a4a') + q('M11 12h10l-2 8-3-3-3 7z', '#ff7a1f') + p('M14 9l2-8 2 8zM7 9L5 3l6 4zM25 9l2-6-6 4z', '#ffb13d', 1.2),
  kollaps: p('M16 11a5 5 0 1 1-.1 0z', '#c48bff') + p('M2 2l9 4-2 1 4 4-2 2-4-4-1 2zM30 2l-4 9-1-2-4 4-2-2 4-4-2-1zM2 30l4-9 1 2 4-4 2 2-4 4 2 1zM30 30l-9-4 2-1-4-4 2-2 4 4 1-2z', '#a04dff', 1.2) + fk(16, 16, 4),
  ring: l('M16 6a10 10 0 1 1-.1 0z', '#a04dff', 2.400) + p('M13 2h7l1 6-7 2zM3 18l7-1 2 7-6 3zM23 17l7 3-4 8-6-4z', '#d9b08a', 1.3),
  magnet: p('M4 4h8v13a4 4 0 0 0 8 0V4h8v13a12 12 0 0 1-24 0z', '#e8455a') + p('M4 4h8v6H4zM20 4h8v6h-8z', '#eef0ff', 1.2) + fk(16, 6, 4, '#ffe08a'),
  zwilling: p('M10 6a8 8 0 1 1-.1 0zM22 12a8 8 0 1 1-.1 0z', '#a04dff') + q('M10 10a4 4 0 1 1-.1 0zM22 16a4 4 0 1 1-.1 0z', '#f6dcff') + l('M5 28l5-4M27 3l-5 5', '#c48bff', 2),
  riss: l('M3 28L12 19l-3-4 11-4-2-4L29 3', '#c48bff', 3.200) + l('M3 28L12 19l-3-4 11-4-2-4L29 3', '#fff', 1),
  doppelpfeil: p('M2 7h8l9 9-9 9H2l9-9zM15 7h8l8 9-8 9h-8l9-9z', '#ffc94a'),
  nachbild: p('M11 3a5 5 0 1 1-.1 0zM3 29c0-20 16-20 16 0z', '#6a3fb0') + p('M21 6a5 5 0 1 1-.1 0zM13 31c0-20 16-20 16 0z', '#c48bff'),
  hunger: p('M16 2a14 14 0 1 1-.1 0z', '#7a32e0') + p('M5 13l4 1 3-3 4 4 4-4 3 3 4-1c2 8-3 13-11 13S3 21 5 13z', '#12042e', 1) + q('M9 14l3-3 1 5zM19 11l3 3-4 2zM11 25l3-4 2 5zM17 26l3-5 1 4z', '#fff'),
  ziel: p('M16 3a13 13 0 1 1-.1 0z', '#c48bff') + p('M16 8a8 8 0 1 1-.1 0z', '#2c0f6b', 1) + p('M16 12a4 4 0 1 1-.1 0z', '#ff5a7a', 1) + l('M16 1v6M16 25v6M1 16h6M25 16h6', '#f6dcff', 1.800),
  auswurf: p('M16 16L13 2l8 2zM16 16l14-4-1 8zM16 16l5 14-8-1zM16 16L2 21l1-8z', '#e7d0ff', 1.3) + p('M16 10a6 6 0 1 1-.1 0z', '#7a32e0') + l('M7 7l3 3M25 7l-3 3M25 26l-3-3M6 26l3-3', '#c48bff', 1.800),
  tropfen: p('M16 2c6 9 10 13 10 19a10 10 0 0 1-20 0c0-6 4-10 10-19z', '#e8364f') + g('M9 21c0-4 3-7 5-9-1 4-3 6-3 10z') + p('M20 16l3 5-3 5-3-5z', '#ffe9b8', 1),
  klingenflug: p('M30 4l-3 10-9-7zM24 17l-6 8-4-10zM12 27l-9 3 3-9z', '#ffe9b8') + l('M15 12L8 18M10 8l-6 5M24 27l-4 3', '#fff', 1.600),
  saege: p('M16 1l3 6 7-3-1 7 6 2-5 5 5 5-7 2 1 7-7-3-3 6-4-6-6 4-1-8-6-2 6-5-5-5 7-2V4l7 3z', '#cdd9e8') + p('M16 11a5 5 0 1 1-.1 0z', '#e8455a', 1.2),
  wandknall: p('M20 2h10v7H20zM22 11h8v9h-8zM20 22h10v8H20z', '#d98a5a', 1.2) + p('M17 4l-1 8 8-1-6 6 5 5-8-1-1 9-4-7-8 4 5-8-6-4 9-2-2-8 6 6z', '#ffd23f'),
  blitz: p('M19 1L5 18h9l-3 13 16-19h-10l5-11z', '#ffe14a') + g('M18 3L8 16h3z'),
  nochmal: l('M27 14A11 11 0 0 0 7 9M5 18a11 11 0 0 0 20 5', '#ffe9b8', 3.600) + p('M3 3v12h12zM29 29V17H17z', '#ffc94a', 1.2),
  komet: p('M2 2c10 3 17 7 22 12l-6 8C11 18 6 11 2 2z', '#e8964a') + q('M5 5c7 4 13 8 17 12l-3 3C13 16 9 11 5 5z', '#ffe9b8') + p('M22 13a9 9 0 1 1-.1 0z', '#ffd23f') + q('M22 17a5 5 0 1 1-.1 0z', '#fff6c2'),
  erdriss: p('M1 16h11l3 5-3 4 4 6H1zM31 16H18l1 5-3 4 4 6h11z', '#a8794e') + l('M17 17l-2 5 2 3-2 5', '#ff8a2a', 1.800) + p('M9 3l5 7H6zM22 1l4 9h-8z', '#d9b08a', 1.2),
  kreuz: p('M3 7l4-4 9 9 9-9 4 4-9 9 9 9-4 4-9-9-9 9-4-4 9-9z', '#ffe9b8') + p('M16 12l4 4-4 4-4-4z', '#e8455a', 1.2),
  wunde: p('M29 3c-2 12-12 23-26 26C6 16 16 6 29 3z', '#a3173a') + q('M27 5c-3 9-11 18-22 22C9 17 17 9 27 5z', '#ff6a7a') + p('M24 19c3 4 4 6 2 8s-5 0-4-3z', '#e8364f', 1.2),
  tausend: l('M3 10L20 3M6 19L29 7M4 28l22-12M17 29l12-8', '#ffe9b8', 2.200) + fk(24, 25, 5) + fk(8, 6, 4),
  doppelschritt: p('M6 3h7v13l6 4v4H4l2-9zM19 9h6v12l6 4v4H17l2-8z', '#4a82e8', 1.4) + l('M1 28h2M2 21h2', '#dff6ff', 2),
  auge: p('M1 16C9 4 23 4 31 16 23 28 9 28 1 16z', '#eef6ff') + p('M16 9a7 7 0 1 1-.1 0z', '#2fb8e8') + q('M16 12a4 4 0 1 1-.1 0z', '#0a1830') + fk(19, 13, 3),
  klingenschritt: p('M30 2l-2 8-17 14-3-3L22 5z', '#d8f6ff') + p('M5 17l10 10-3 2-9-9z', '#c9973f', 1.2) + l('M1 8h9M2 13h6M22 28h8', '#8be4ff', 2),
  herzplus: p('M16 29C7 22 2 17 2 11c0-5 4-8 8-8 3 0 5 2 6 4 1-2 3-4 6-4 4 0 8 3 8 8 0 6-5 11-14 18z', '#e8364f') + p('M13 8h6v5h5v6h-5v5h-6v-5H8v-6h5z', '#ffe9b8', 1),
  atem: p('M16 29C7 22 2 17 2 11c0-5 4-8 8-8 3 0 5 2 6 4 1-2 3-4 6-4 4 0 8 3 8 8 0 6-5 11-14 18z', '#2fae6a') + l('M7 14h10c4 0 4-5 1-5M7 19h14c4 0 4 5 1 5', '#eafff2', 2),
  phoenix: p('M16 5l3 6c3-5 7-7 12-8-1 7-3 11-8 13l4 1c-3 4-6 5-9 5l3 9-5-4-5 4 3-9c-3 0-6-1-9-5l4-1C4 14 2 10 1 3c5 1 9 3 12 8z', '#ff8a2a') + q('M16 11l3 7-3 6-3-6z', '#ffe08a'),
  geister: p('M9 12c6 0 8 5 7 9l-2 8-3-4-3 4-2-5-3 2c-1-8 0-14 6-14zM23 3c6 0 7 5 6 9l-2 7-3-3-3 4-1-5-3 1c0-8 0-13 6-13z', '#ffb13d', 1.4) + q('M7 18h2v3H7zM12 18h2v3h-2zM21 9h2v3h-2zM25 9h2v3h-2z', O),
  frostblitz: p('M10 2l2 6 6-2-3 6 5 4-6 1v6l-4-4-5 4v-7l-4-2 5-3-3-6 6 2z', '#8be4ff', 1.4) + p('M24 8l-8 12h6l-3 11 12-15h-7l4-8z', '#ffe14a'),
  weltbrand: p('M16 3a13 13 0 1 1-.1 0z', '#3f6fc0') + q('M8 9l7-1 2 4-5 4-5-1zM19 18l6-1-2 7-5 2z', '#6fd66f') + p('M2 30c0-7 3-9 4-13 2 3 3 5 3 7 2-2 3-5 3-8 4 3 5 7 5 9 2-2 2-4 2-7 4 3 5 6 5 8 1-1 2-2 2-5 3 3 4 6 4 9z', '#ff7a1f', 1.4),
  kern: p('M16 7a9 9 0 1 1-.1 0z', '#7a32e0') + q('M16 11a5 5 0 1 1-.1 0z', '#f6dcff') + l('M4 22c-5-8 20-20 24-12s-18 18-24 12', '#c48bff', 1.400),
  echo: p('M8 10a6 6 0 1 1-.1 0z', '#c48bff') + l('M17 9c4 4 4 10 0 14M22 5c6 6 6 16 0 22M27 2c8 8 8 20 0 28', '#e7d0ff', 2.200),
  bodenloch: p('M16 10c8 0 14 4 14 9s-6 10-14 10S2 24 2 19s6-9 14-9z', '#8a6a55') + p('M16 13c6 0 10 2 10 6s-4 7-10 7-10-3-10-7 4-6 10-6z', '#12042e', 1) + q('M9 17c3-3 11-3 14 0-5-1-9-1-14 0z', '#7a32e0') + p('M6 2l5 2-2 5zM23 3l4 3-5 3z', '#d9b08a', 1.2),
  monde: l('M16 4a12 12 0 1 1-.1 0z', '#6a3fb0', 1.200) + p('M16 10a6 6 0 1 1-.1 0z', '#ffc94a') + p('M6 3a5 5 0 1 1-.1 0zM26 19a5 5 0 1 1-.1 0z', '#c48bff'),
  geisterklingen: p('M7 2l4 4 1 16H8L5 6zM25 2l-4 4-1 16h4l3-16z', '#8be4ff', 1.4) + p('M16 6l3 4v17h-6V10z', '#eafaff') + l('M6 24h8M18 24h8M11 30h10', '#3fa9ee', 2),
  avatar: p('M16 1l5 5-1 5 9 3 2 12-6-2-2 7H9l-2-7-6 2 2-12 9-3-1-5z', '#e8455a') + p('M16 13l5 5-5 10-5-10z', '#ffe9b8', 1) + q('M13 6h2v3h-2zM17 6h2v3h-2z', '#fff'),
  regen: p('M6 2h4v13l3 0-5 7-5-7h3zM15 9h4v13h3l-5 8-5-8h3zM24 2h4v13h3l-5 7-5-7h3z', '#ffe9b8', 1.3),
  ueber: p('M8 14a7 7 0 1 1-.1 0z', '#8a5ad0') + p('M25 16a6 6 0 1 1-.1 0z', '#e8364f') + l('M7 11C10 1 22 1 25 10', '#ffd23f', 2.800) + p('M29 6l-3 9-7-6z', '#ffd23f', 1),
  funkenball: p('M16 3a13 13 0 1 1-.1 0z', '#3f2a7a') + p('M18 5L9 18h6l-3 10 12-15h-7z', '#ffe14a', 1.2),
  dorn: p('M16 1l4 9 9-5-4 10 7 5-10 2 1 9-7-6-7 6 1-9-9-2 7-5-4-10 9 5z', '#8d8a7c') + q('M16 10l6 6-6 6-6-6z', '#66645c'),
  fels: p('M9 4l14 2 7 10-4 12-15 2-9-10 1-10z', '#9a9688') + q('M9 4l5 10 16 2-7-10z', '#c4c0b0') + q('M14 14l-3 16 15-2 4-12z', '#706d63') + l('M1 3l5 4M1 12h3', '#fff1c4', 1.800),
  faust: p('M5 12c0-3 4-3 5-1V8c0-3 5-3 5 0 0-3 5-3 5 0v2c0-3 6-3 6 1v10l-4 9H10l-5-9z', '#9a9688') + q('M8 20h16l-3 9h-9z', '#706d63'),
  // --- Menü ---
  schloss: l('M10 15V10c0-8 12-8 12 0v5', '#b9b4c4', 3) + p('M6 14h20l-1 14-3 2H10l-3-2z', '#c9973f') + q('M7 15h18l-1 4H8z', '#ffe08a', 0.7) + p('M16 18a3 3 0 0 1 1.500 5.500l1 4h-5l1-4A3 3 0 0 1 16 18z', O, 0),
  haken: p('M2 17l6-6 6 6L26 4l5 5-17 19z', '#6fd66f') + g('M4 17l4-4 6 6L26 6l1.500 1.500L14 22z', 0.45),
  plus: p('M12 3h8v9h9v8h-9v9h-8v-9H3v-8h9z', '#ffc94a') + g('M13.500 4.500h5v2h-5zM4.500 13.500h8v2h-8z', 0.6),
  pfeil: p('M3 12h13V4l14 12-14 12v-8H3z', '#ffc94a') + q('M3 16h25L16 27v-8H3z', '#d98a1f') + g('M4.500 13.500H17V7l4 4v4H4.500z', 0.4),
  zahnrad: p('M13 2h6l1 4 3 1 4-2 4 4-2 4 1 3 2 0v0l0 4-4 1-1 3 2 4-4 4-4-2-3 1-1 4h-6l-1-4-3-1-4 2-4-4 2-4-1-3-2-1v-4l4-1 1-3-2-4 4-4 4 2 3-1z', '#c9c2d8') +
    p('M16 10a6 6 0 1 1-.1 0z', '#c9973f', 1.2) + q('M16 13a3 3 0 1 1-.1 0z', O) + g('M9 9c3-3 7-4 10-3-4 1-7 2-10 3z'),
  ton: p('M3 11h6l9-8v26l-9-8H3z', '#ffd98a') + q('M9 16h9v13l-9-8z', '#c9973f') + l('M22 11c3 3 3 7 0 10', '#fff1c4', 2.200) + l('M26 7c6 5 6 13 0 18', '#e5b34a', 2.200),
  buch: p('M16 7c-4-4-9-4-14-2v21c5-2 10-1 14 2 4-3 9-4 14-2V5c-5-2-10-2-14 2z', '#8a2f3a') + p('M16 8c-3-3-7-3-11-2v17c4-1 8 0 11 2 3-2 7-3 11-2V6c-4-1-8-1-11 2z', '#f3e6c4', 1) + l('M16 8v17', '#b9a77c', 0.600) + l('M8 11l5 1M8 16l5 1M19 12l5-1M19 17l5-1', '#8a7450', 0.500) + p('M20 3h5v10l-2.500-2-2.500 2z', '#ffc94a', 1),
  baum: l('M16 29V17M16 20L8 13M16 18l8-6M16 17V7', '#c9973f', 2) + p('M16 2l5 5-5 5-5-5zM7 7l4.500 4.500L7 16l-4.500-4.500zM25 6l4.500 4.500L25 15l-4.500-4.500z', '#7fe0ff') + p('M16 21l4 4-4 5-4-5z', '#ffc94a') + g('M16 4l2 2-4 1zM7 9l2 2-4 1z'),
  amboss: p('M2 9h8V6h20v5c-4 1-7 3-7 6h-9c-1-4-6-6-12-8z', '#aab4c8') + p('M13 17h9l1 6 4 2v4H8v-4l4-2z', '#6b7490') + g('M11 7.500h17v2H11z', 0.7) + fk(6, 4, 4, '#ffd36b') + fk(27, 20, 3, '#ff9a3d'),
  treppe: p('M2 30v-7h7v-7h7V9h7V2h7v28z', '#b9a98c') + q('M2 23h7v2H2zM9 16h7v2H9zM16 9h7v2h-7zM23 2h7v2h-7z', '#fff1c4') + q('M23 9h7v21h-7z', '#7c6e5c', 0.55) + p('M3 11l7-8 0 4 5 0v4z', '#ffc94a', 1.2),
  lagerfeuer: p('M16 2c2 6 9 8 9 15a9 9 0 0 1-18 0c0-4 3-5 3-9 3 1 4 3 4 5 2-3 3-7 2-11z', '#ff7a1f') + q('M16 13c1 4 5 5 5 8a5 5 0 0 1-10 0c0-3 4-4 5-8z', '#ffd23f') + p('M3 24l3-3 22 7-1 3zM29 24l-3-3-22 7 1 3z', '#8a5a34', 1.2),
  schaedel: p('M16 2c8 0 13 5 13 12 0 4-2 7-5 8v6h-3v-3h-3v4h-4v-4h-3v3H8v-6c-3-1-5-4-5-8C3 7 8 2 16 2z', '#e9e0cc') + q('M10 11a4 4 0 1 1-.1 0zM22 11a4 4 0 1 1-.1 0z', '#2a1530') + q('M16 18l2.500 4h-5z', '#2a1530') + fk(10, 15, 2.200, '#ff2d55') + fk(22, 15, 2.200, '#ff2d55') + g('M8 7c2-3 6-4 9-3-4 1-7 3-9 7z'),
  krone: p('M2 8l8 7 6-12 6 12 8-7-3 17H5z', '#ffc94a') + p('M5 25h22v4H5z', '#c9872a', 1.2) + p('M16 15l3 4-3 4-3-4z', '#e8455a', 1) + q('M8 18l2 2-2 2-2-2zM24 18l2 2-2 2-2-2z', '#8be4ff') + g('M4 11l6 6 5-10-4 13-5-1z', 0.4),
  stern: p('M16 1l4.500 10 10.500 1-8 7.500 2.500 11L16 25l-9.500 5.500L9 19.500 1 12l10.500-1z', '#ffc94a') + q('M16 25V1l4.500 10 10.500 1-8 7.500 2.500 11z', '#e39a26') + g('M15 6l-2.500 7-7 1 7-3z'),
  uhr: p('M13 1h6v4h-6z', '#c9973f', 1.2) + p('M16 4a13.500 13.500 0 1 1-.1 0z', '#c9973f') + p('M16 8a9.500 9.500 0 1 1-.1 0z', '#f3e6c4', 1) + l('M16 11v7l5 3', '#3a2440', 1.800) + g('M9 14c1-3 3-5 6-5-3 2-4 3-6 5z'),
}
ICONS.waechter = ICONS.boss
ICONS.spiegel = ICONS.boss
// Materialien, die als Pickup unter anderem Namen kommen
ICONS.fragment = ICONS.splitter

/** passendes Symbol je Skillknoten (Held und Gefährten) */
const NODE_ICON: Record<string, string> = {
  fb1: 'explosion', fb2: 'sog', fb3: 'mauer', fb4: 'flamme', fb5: 'dreikugel', fb6: 'kette',
  fr1: 'eissplitter', fr2: 'eisbahn', fr3: 'welle', fr4: 'kegel', fr5: 'eisschild',
  so1: 'sonnen3', so2: 'lavasee', so3: 'vulkan',
  sg1: 'kollaps', sg2: 'ring', sg3: 'magnet', sg4: 'zwilling', sg5: 'truhe',
  ph1: 'riss', ph2: 'doppelpfeil', ph3: 'nachbild', ph4: 'mauer', ph5: 'uhr',
  ss1: 'hunger', ss2: 'ziel', ss3: 'auswurf',
  kw1: 'tropfen', kw2: 'klingenflug', kw3: 'sog', kw4: 'saege', kw5: 'welle',
  ds1: 'wandknall', ds2: 'blitz', ds3: 'nochmal', ds4: 'komet', ds5: 'erdriss',
  hs1: 'kreuz', hs2: 'wunde', hs3: 'tausend',
  kp1: 'doppelschritt', kp2: 'auge', kp3: 'klingenschritt', kp4: 'magnet', kp5: 'herzplus', kp6: 'atem',
  px1: 'phoenix', px2: 'geister', px3: 'frostblitz', px4: 'weltbrand',
  lw1: 'kern', lw2: 'echo', lw3: 'bodenloch', lw4: 'monde',
  sw1: 'geisterklingen', sw2: 'avatar', sw3: 'regen', sw4: 'ueber',
  ru1: 'kette', ru2: 'geister', ru3: 'stern', ru4: 'flamme', ru5: 'funkenball', ru6: 'herzplus', ru7: 'runa', ru8: 'blitz', ru9: 'nochmal', ru10: 'frostblitz',
  br1: 'fels', br2: 'dorn', br3: 'eisschild', br4: 'erdriss', br5: 'faust', br6: 'komet', br7: 'magnet', br8: 'explosion', br9: 'herz', br10: 'avatar',
}
export const nodeIcon = (id: string): string => NODE_ICON[id] ?? 'stern'

export const ICON_NAMES = Object.keys(ICONS)

export function icon(name: string, size = 32): string {
  const body = ICONS[name] ?? p('M16 4l12 12-12 12L4 16z', '#c9973f')
  return `<svg class="ic ic-${name}" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`
}

/** Fähigkeits-Symbol im schrägen Rahmen der Kraftfarbe. Ohne size füllt es den Elterncontainer. */
export function skillIcon(id: SkillId, size?: number): string {
  const c = ELEMENT_COLORS[SKILL_ELEMENT[id]]
  const rand = '#' + c.rand.toString(16).padStart(6, '0')
  const dim = size ? `width:${size}px;height:${size}px;` : ''
  return `<span class="skillicon" style="${dim}--kraft:${c.css};--kraft-rand:${rand}">${icon(id, 32)}</span>`
}
