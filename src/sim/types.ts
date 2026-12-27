// Gemeinsame Typen der Spiellogik. Grafik, Ton und HUD lesen nur.
// Achsen: x nach rechts, z nach unten im Bild (zur Kamera). Winkel = atan2(z, x). Einheit: Meter, Sekunden.

export type Element = 'feuer' | 'frost' | 'raum' | 'klinge' | 'blitz' | 'stein'
export type SkillId =
  | 'feuerball' | 'frostwoge' | 'sonnensturz'
  | 'sog' | 'phasensprung' | 'sternenschlund'
  | 'klingenwirbel' | 'donnerstoss' | 'himmelsschnitt'
export type EnemyKind = 'huscher' | 'schild' | 'werfer' | 'rammer' | 'sprenger' | 'rufer' | 'waechter' | 'spiegel'
export type EliteAffix = 'riesig' | 'brennend' | 'flink' | 'spaltend'
export type WeaponId = 'startklinge' | 'sturmdolche' | 'turmhammer' | 'sternbogen' | 'kettensichel'
export type GearId = 'glutmantel' | 'rissstiefel' | 'echohandschuhe' | 'turmherz'
export type MaterialId = 'splitter' | 'glutkern' | 'leerenstaub' | 'klingenstahl' | 'waechterherz'
export type CompanionId = 'runa' | 'brumm'
export type ComboId =
  | 'implosionsbrand' | 'zersplittern' | 'thermoschock' | 'klingensturm'
  | 'mauerknall' | 'raumfaltung' | 'eiskern' | 'supernova'

export interface Input {
  /** Laufrichtung, Betrag 0..1 */
  mx: number; mz: number
  /** Zielpunkt der Maus auf dem Boden (Weltkoordinaten) */
  ax: number; az: number
  dodge: boolean
  /** Tasten Q/E/R/F gerade gedrückt */
  cast: [boolean, boolean, boolean, boolean]
}

/** Alles, was den Helden ausmacht, aus dem Spielstand berechnet (siehe meta/build.ts). */
export interface Build {
  level: number
  /** Grundschaden, alle Angriffe sind Vielfache davon */
  power: number
  maxHp: number
  speed: number
  crit: number
  critMult: number
  /** 0..1, Abklingzeit-Verkürzung */
  haste: number
  slots: (SkillId | null)[]
  ranks: Partial<Record<SkillId, number>>
  weapon: WeaponId
  weaponRank: number
  gear: Set<GearId>
  /** aktive Skillknoten des Helden */
  nodes: Set<string>
  companions: { id: CompanionId; nodes: Set<string>; level: number }[]
}

export interface Hero {
  x: number; z: number; px: number; pz: number
  vx: number; vz: number
  /** Blickrichtung (Winkel) */
  dir: number
  hp: number
  dead: boolean
  /** Ausweichen läuft noch so lange */
  dodgeT: number; dodgeDx: number; dodgeDz: number
  dodgeCharges: number; dodgeCd: number
  /** unverwundbar */
  iframes: number
  /** Schildpunkte, die vor hp verbraucht werden */
  shield: number
  /** Abklingzeiten je Slot: Rest und Gesamt */
  cd: number[]; cdMax: number[]
  attackCd: number
  /** Schlagfolge 0,1,2 … für Animation */
  attackStep: number
  /** Zeit seit letztem Schlag */
  sinceAttack: number
  /** Klingenwirbel läuft noch so lange */
  whirl: number; whirlSpent: number
  /** Donnerstoß läuft noch so lange */
  thrust: number; thrustDx: number; thrustDz: number; thrustDist: number
  /** Verwandlung (Schwertgeist-Ast) */
  avatar: number
  /** > 0: gerade eine Fähigkeit gewirkt (Animation), zählt runter */
  castT: number; castSkill: SkillId | null
  hurtT: number
}

export interface Enemy {
  id: number
  kind: EnemyKind
  elite: EliteAffix | null
  /** Anführer der Jagd oder Siegelwache */
  leader: boolean
  x: number; z: number; px: number; pz: number
  /** Eigenbewegung */
  vx: number; vz: number
  /** Rückstoß/Sog, klingt ab */
  kx: number; kz: number
  /** Höhe über Boden (hochgeschleudert, fallend < 0) */
  y: number; vy: number
  dir: number
  r: number
  scale: number
  hp: number; maxHp: number
  dmg: number
  speed: number
  /** 0..1 Einblendung beim Erscheinen */
  spawn: number
  /** Statuszeiten in Sekunden */
  burn: number; burnDmg: number; frozen: number; chill: number; stun: number; shielded: number
  /** wird gerade von einem Sog gehalten (Feld-id), sonst 0 */
  held: number
  /** Verhalten: Zustand und Restzeit, siehe enemies.ts */
  state: 'lauf' | 'ziel' | 'angriff' | 'pause' | 'fall'
  t: number
  /** gespeicherte Angriffsrichtung/Ziel */
  tx: number; tz: number
  /** freie Sicht zum Ziel (zwischengespeichert) */
  los: boolean; losT: number
  /** Treffer-Aufblitzen, zählt runter */
  flash: number
  /** aufgelaufener Schaden über Zeit, wird gebündelt angezeigt */
  dotSum: number; dotN: number
  /** Laufphase für Animation */
  phase: number
  /** Boss-Abschnitt 1..n */
  bossPhase: number
  attack: string
  /** Zähler für Boss-Angriffe */
  data: number
  dead: boolean
  /** eigene Abklingzeiten */
  cdA: number; cdB: number
}

export type FieldKind =
  | 'feuer'        // brennender Boden
  | 'lava'         // bleibender Krater (Sonnensturz)
  | 'eis'          // Eisfläche
  | 'sog'          // Sog-Kugel
  | 'schlund'      // Sternenschlund, zieht gewaltig
  | 'loch'         // bleibendes Loch im Boden
  | 'riss'         // bleibender Schnitt, Linie x,z -> x2,z2
  | 'raumriss'     // kurzer Riss vom Phasensprung, Linie
  | 'klingensturm' // Kombo: Klingenwirbelsturm
  | 'dampf'        // Thermoschock
  | 'nachbild'     // Köder
  | 'heil'         // Heilfläche
  | 'gefahr'       // Gegnerfläche, schadet dem Helden

export interface Field {
  id: number
  kind: FieldKind
  x: number; z: number; x2: number; z2: number
  vx: number; vz: number
  r: number
  /** Alter und Lebensdauer (Infinity = bleibt bis Etagenende) */
  t: number; life: number
  power: number
  tick: number
  /** Anzahl gehaltener Gegner beim Sog, Tötungen beim Schlund */
  n: number
  element: Element
  data: number
}

export type ProjKind =
  | 'feuerball' | 'klinge' | 'pfeil' | 'splitter' | 'truemmer' | 'schwert' | 'laterne' | 'fels'
  | 'gegnerkugel' | 'gegnerwurf' | 'bossscherbe'
export interface Projectile {
  id: number
  kind: ProjKind
  hostile: boolean
  x: number; z: number; y: number; px: number; pz: number
  vx: number; vz: number; vy: number
  r: number
  t: number; life: number
  power: number
  pierce: number
  hit: Set<number>
  element: Element
  size: number
  /** Zielpunkt bei Würfen */
  tx: number; tz: number
  src: string
}

/** Angekündigter Angriff am Boden. Kreis: r. Linie: x,z -> x2,z2 mit Breite r. Kegel: dir/arc/r. Ring: r außen, r2 innen. */
export interface Telegraph {
  id: number
  shape: 'kreis' | 'linie' | 'kegel' | 'ring'
  x: number; z: number; x2: number; z2: number
  r: number; r2: number; dir: number; arc: number
  t: number; dur: number
  dmg: number
  owner: number
  effect: string
  hostile: boolean
}

export type PickupKind = 'funke' | 'herz' | MaterialId | 'truhe' | 'fragment'
export interface Pickup {
  id: number
  kind: PickupKind
  x: number; z: number; px: number; pz: number; y: number
  vx: number; vz: number; vy: number
  amount: number
  /** wird zum Helden gezogen */
  magnet: boolean
  t: number
}

export interface Companion {
  id: CompanionId
  x: number; z: number; px: number; pz: number
  dir: number
  hp: number; maxHp: number
  /** K.o.-Restzeit, 0 = steht */
  down: number
  attackCd: number; skillCd: number; skill2Cd: number
  /** Angriffsanimation, zählt runter */
  attackT: number; skillT: number
  target: number
  phase: number
  moving: boolean
  /** Riesengestalt (Brumm), Restzeit */
  giant?: number
}

export interface Objective {
  kind: 'horde' | 'siegel' | 'jagd' | 'sturm' | 'boss' | 'probe'
  need: number; have: number
  text: string
  done: boolean
}

/** Bruchsiegel: wird durch Schaden zerstört */
export interface Seal { id: number; x: number; z: number; hp: number; maxHp: number; flash: number; dead: boolean; /** so viele Wächter schützen es noch */ guard: number; guardMax: number }
export interface Chest { x: number; z: number; open: boolean }

export type GameEvent =
  | { e: 'hit'; x: number; z: number; y: number; dmg: number; crit: boolean; element: Element; kill: boolean; big: boolean; id: number }
  | { e: 'death'; x: number; z: number; y: number; kind: EnemyKind; scale: number; dx: number; dz: number; overkill: number; element: Element; frozen: boolean; elite: boolean }
  | { e: 'swing'; weapon: WeaponId; x: number; z: number; dir: number; arc: number; r: number; step: number }
  | { e: 'cast'; skill: SkillId; x: number; z: number; tx: number; tz: number; rank: number }
  | { e: 'explosion'; x: number; z: number; r: number; element: Element; big: 0 | 1 | 2 | 3 }
  | { e: 'ring'; x: number; z: number; r: number; element: Element }
  | { e: 'beam'; x: number; z: number; x2: number; z2: number; element: Element; w: number }
  | { e: 'slash'; x: number; z: number; x2: number; z2: number; w: number; big: boolean }
  | { e: 'meteor'; x: number; z: number; r: number; t: number }
  | { e: 'wall'; cx: number; cz: number; type: number; dx: number; dz: number; element: Element }
  | { e: 'combo'; id: ComboId; x: number; z: number; n: number }
  | { e: 'streak'; n: number }
  | { e: 'pickup'; kind: PickupKind; amount: number; x: number; z: number }
  | { e: 'levelup'; level: number }
  | { e: 'dodge'; x: number; z: number; dx: number; dz: number }
  | { e: 'perfect'; x: number; z: number }
  | { e: 'blink'; x: number; z: number; x2: number; z2: number }
  | { e: 'heroHit'; dmg: number; dx: number; dz: number }
  | { e: 'heroDeath' }
  | { e: 'revive'; how: string }
  | { e: 'heal'; amount: number }
  | { e: 'spawn'; x: number; z: number; kind: EnemyKind; elite: boolean }
  | { e: 'enemyShot'; x: number; z: number; kind: EnemyKind }
  | { e: 'blocked'; x: number; z: number; dir: number }
  | { e: 'fall'; x: number; z: number; kind: EnemyKind }
  | { e: 'seal'; x: number; z: number; broken: boolean }
  | { e: 'chest'; x: number; z: number }
  | { e: 'bossPhase'; phase: number; x: number; z: number }
  | { e: 'bossAttack'; name: string; x: number; z: number }
  | { e: 'companion'; id: CompanionId; what: string; x: number; z: number; tx: number; tz: number }
  | { e: 'say'; who: CompanionId | 'boss' | 'turm'; key: string }
  | { e: 'objective'; done: boolean }
  | { e: 'exit'; x: number; z: number }
  | { e: 'ready'; slot: number }
