/**
 * Every fixed number the specification pins: the stage geometry and palette, the
 * eight base component types and the quality ladder, the twelve combination towers,
 * the Load roster, the difficulty constants, the Refinement track, and the three maps.
 */

// ------------------------------------------------------------------- the stage

export const STAGE_W = 1280;
export const STAGE_H = 720;

export const BAR_H = 56;
export const PANEL_X = 1000;
export const PANEL_W = STAGE_W - PANEL_X;

export const BOARD_X = 0;
export const BOARD_Y = BAR_H;
export const BOARD_W = 1000;
export const BOARD_H = STAGE_H - BAR_H;

export const TILE = 20;
export const COLS = 50;
export const ROWS = 33;

/** The fixed 60 Hz simulation step (`specs/controls.md`). */
export const TICK = 1 / 60;

// ------------------------------------------------------------------ the palette

export const C = {
  void: "#080a0d",
  substrate: "#12161b",
  grid: "#1d242c",
  housing: "#2b333c",
  entry: "#4ac6ff",
  collector: "#ff5a52",
  flow: "#3d7fa8",
  cueOk: "#2b4a3a",
  cueBad: "#5a2b2b",
  cueOkLine: "#46d07a",
  cueBadLine: "#ff4d4d",
  charge: "#ffcf4a",
  integrity: "#46d6e6",
  arcCore: "#eaf6ff",
  capacitor: "#8fc4ff",
  coil: "#b98cff",
  emitter: "#7fe0c0",
  arcnode: "#ff9a46",
  discharge: "#ff5470",
  choke: "#66d9e8",
  rectifier: "#ff6b3d",
  regulator: "#b6e05a",
  combo: "#ffe9a8",
  blocker: "#4a4640",
  load: "#c4cbd6",
  dynamo: "#a45cff",
  alert: "#ff5a52",
  panel: "#141a20",
  text: "#e8eef5",
  text2: "#93a2b2",
  text3: "#5d6b7a",
  q1: "#7a8794",
  q2: "#8fd0a0",
  q3: "#6cb6ff",
  q4: "#c78cff",
  q5: "#ffe45a",
} as const;

export const QUALITY_COLOR = [C.q1, C.q2, C.q3, C.q4, C.q5];
export const QUALITY_NAME = ["SCRAP", "TUNED", "CHARGED", "PRIMED", "TESLA-PRIME"];
export const QUALITY_KEY = ["scrap", "tuned", "charged", "primed", "teslaprime"];
export const QUALITY_ROMAN = ["I", "II", "III", "IV", "V"];

export const MONO =
  'ui-monospace, "SFMono-Regular", "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';

// ------------------------------------------------------------ component types

export type CompType =
  | "capacitor" | "coil" | "emitter" | "arcnode"
  | "discharge" | "choke" | "rectifier" | "regulator";

export const COMP_TYPES: CompType[] = [
  "capacitor", "coil", "emitter", "arcnode",
  "discharge", "choke", "rectifier", "regulator",
];

export const COMP_NAME: Record<CompType, string> = {
  capacitor: "CAPACITOR",
  coil: "COIL",
  emitter: "EMITTER",
  arcnode: "ARC-NODE",
  discharge: "DISCHARGE RIG",
  choke: "CHOKE",
  rectifier: "RECTIFIER",
  regulator: "REGULATOR",
};

export const COMP_DESC: Record<CompType, string> = {
  capacitor: "A balanced single-target bolt at a steady cadence — the workhorse of the yard.",
  coil: "Chain-lightning: its bolt leaps from the unit it strikes to nearby units, dimming per jump.",
  emitter: "A very fast, very small spark. The lowest damage per shot at the highest cadence.",
  arcnode: "An area discharge: its shot detonates a ring that deals full damage to every unit near the impact point.",
  discharge: "A slow, long-range heavy bolt with the highest single-hit damage in the roster.",
  choke: "A low-damage bolt that clamps a slow onto the unit it strikes, dragging the Load through your maze.",
  rectifier: "A tiny direct hit that lights an overcurrent burn — damage that keeps ticking between its shots.",
  regulator: "A support node. It never fires; it projects an aura that lifts the damage of every firing tower inside it.",
};

/** Base (Scrap / T1) stats — `specs/towers.md`. */
export const BASE_STATS: Record<CompType, { range: number; rate: number; dmg: number }> = {
  capacitor: { range: 100, rate: 1.6, dmg: 6 },
  coil: { range: 110, rate: 1.0, dmg: 5 },
  emitter: { range: 88, rate: 4.5, dmg: 2 },
  arcnode: { range: 96, rate: 0.85, dmg: 5 },
  discharge: { range: 160, rate: 0.5, dmg: 18 },
  choke: { range: 104, rate: 1.3, dmg: 3 },
  rectifier: { range: 96, rate: 1.1, dmg: 2 },
  regulator: { range: 0, rate: 0, dmg: 0 },
};

/** Damage multiplier by quality tier (T1..T5). */
export const QUALITY_MULT = [1, 3, 9, 40, 110];
/** Additional Coil chain leaps by quality tier. */
export const COIL_LEAPS = [2, 2, 3, 3, 4];
export const COIL_LEAP_RANGE = 70;
export const COIL_FALLOFF = 0.7;
/** Arc-Node splash radius by quality tier. */
export const ARCNODE_SPLASH = [42, 47, 52, 57, 62];
export const CHOKE_SLOW_DUR = 1.2;
export const RECTIFIER_BURN_FRAC = 0.5;
export const RECTIFIER_BURN_DUR = 2.0;

export const chokeSlowAmount = (tier: number) => 0.22 + 0.03 * (tier - 1);
export const regulatorAuraRadius = (tier: number) => 90 + 6 * (tier - 1);
export const regulatorAuraBonus = (tier: number) => 0.1 + 0.03 * (tier - 1);

export const AURA_CAP = 1.0;

/** Effective damage of a base component at a quality tier. */
export function baseDamage(type: CompType, tier: number): number {
  return Math.round(BASE_STATS[type].dmg * QUALITY_MULT[tier - 1]);
}
/** Effective range of a base component at a quality tier. */
export function baseRange(type: CompType, tier: number): number {
  if (type === "regulator") return 0;
  return BASE_STATS[type].range + 8 * (tier - 1);
}

// ------------------------------------------------------- combination towers

export type Ability =
  | { kind: "splash"; radius: number }
  | { kind: "chain"; leaps: number; leapRange: number; falloff: number }
  | { kind: "slow"; amount: number; duration: number }
  | { kind: "burn"; frac: number; duration: number }
  | { kind: "crit"; chance: number; mult: number }
  | { kind: "multishot"; count: number }
  | { kind: "aura"; radius: number; bonus: number };

export interface ComboDef {
  id: string;
  name: string;
  recipe: { type: CompType; tier: number }[];
  range: number;
  rate: number;
  damage: number;
  abilities: Ability[];
  blurb: string;
}

export const COMBOS: ComboDef[] = [
  {
    id: "fusecluster", name: "FUSE CLUSTER",
    recipe: [{ type: "regulator", tier: 1 }, { type: "rectifier", tier: 1 }, { type: "arcnode", tier: 1 }],
    range: 108, rate: 1.0, damage: 40,
    abilities: [{ kind: "splash", radius: 55 }, { kind: "burn", frac: 0.4, duration: 2.0 }],
    blurb: "A splash bolt that also burns what it hits.",
  },
  {
    id: "staticweb", name: "STATIC WEB",
    recipe: [{ type: "coil", tier: 1 }, { type: "capacitor", tier: 1 }, { type: "choke", tier: 1 }],
    range: 120, rate: 1.2, damage: 34,
    abilities: [{ kind: "chain", leaps: 3, leapRange: 80, falloff: 0.75 },
      { kind: "slow", amount: 0.25, duration: 1.2 }],
    blurb: "A chaining bolt that slows every unit it forks through.",
  },
  {
    id: "slagdriver", name: "SLAG DRIVER",
    recipe: [{ type: "discharge", tier: 2 }, { type: "discharge", tier: 1 }, { type: "emitter", tier: 1 }],
    range: 175, rate: 0.6, damage: 120,
    abilities: [{ kind: "crit", chance: 0.25, mult: 2.0 }],
    blurb: "A long-range heavy bolt that can land a critical hit.",
  },
  {
    id: "corroder", name: "CORRODER",
    recipe: [{ type: "rectifier", tier: 3 }, { type: "regulator", tier: 3 }, { type: "choke", tier: 2 }],
    range: 110, rate: 1.1, damage: 40,
    abilities: [{ kind: "burn", frac: 0.6, duration: 3.0 },
      { kind: "slow", amount: 0.2, duration: 1.0 },
      { kind: "aura", radius: 80, bonus: 0.1 }],
    blurb: "Burns and slows what it hits, and projects a damage aura over nearby towers.",
  },
  {
    id: "ionprism", name: "ION PRISM",
    recipe: [{ type: "discharge", tier: 3 }, { type: "rectifier", tier: 4 }, { type: "emitter", tier: 2 }],
    range: 140, rate: 0.9, damage: 220,
    abilities: [{ kind: "splash", radius: 50 }, { kind: "burn", frac: 0.5, duration: 2.0 },
      { kind: "crit", chance: 0.2, mult: 1.8 }],
    blurb: "A splash bolt that burns on impact and can crit.",
  },
  {
    id: "forkarray", name: "FORK ARRAY",
    recipe: [{ type: "emitter", tier: 3 }, { type: "capacitor", tier: 3 }, { type: "coil", tier: 2 }],
    range: 118, rate: 1.8, damage: 100,
    abilities: [{ kind: "multishot", count: 3 }],
    blurb: "Fires at three separate targets at once.",
  },
  {
    id: "nullcore", name: "NULL CORE",
    recipe: [{ type: "regulator", tier: 5 }, { type: "capacitor", tier: 4 }, { type: "arcnode", tier: 3 }],
    range: 120, rate: 1.0, damage: 420,
    abilities: [{ kind: "splash", radius: 55 }, { kind: "aura", radius: 100, bonus: 0.2 }],
    blurb: "A splash core wrapped in a strong damage aura.",
  },
  {
    id: "rupturenode", name: "RUPTURE NODE",
    recipe: [{ type: "discharge", tier: 5 }, { type: "arcnode", tier: 4 }, { type: "emitter", tier: 3 }],
    range: 150, rate: 0.7, damage: 1770,
    abilities: [{ kind: "splash", radius: 60 }, { kind: "burn", frac: 0.5, duration: 2.0 }],
    blurb: "A heavy shot that detonates a large burning splash.",
  },
  {
    id: "blightcoil", name: "BLIGHT COIL",
    recipe: [{ type: "rectifier", tier: 5 }, { type: "choke", tier: 4 }, { type: "coil", tier: 2 }],
    range: 128, rate: 1.1, damage: 375,
    abilities: [{ kind: "chain", leaps: 3, leapRange: 80, falloff: 0.7 },
      { kind: "burn", frac: 0.6, duration: 3.0 },
      { kind: "slow", amount: 0.3, duration: 1.5 }],
    blurb: "A chaining bolt that both slows and burns everything it forks through.",
  },
  {
    id: "reactorpile", name: "REACTOR PILE",
    recipe: [{ type: "coil", tier: 5 }, { type: "choke", tier: 3 }, { type: "regulator", tier: 2 }],
    range: 130, rate: 1.4, damage: 420,
    abilities: [{ kind: "chain", leaps: 4, leapRange: 85, falloff: 0.75 },
      { kind: "multishot", count: 2 }],
    blurb: "Fires two heavy chain-lightning bolts at once.",
  },
  {
    id: "auroralance", name: "AURORA LANCE",
    recipe: [{ type: "choke", tier: 5 }, { type: "coil", tier: 4 }, { type: "discharge", tier: 4 }],
    range: 190, rate: 0.7, damage: 1980,
    abilities: [{ kind: "chain", leaps: 2, leapRange: 75, falloff: 0.6 },
      { kind: "slow", amount: 0.4, duration: 1.8 }],
    blurb: "Enormous reach and per-hit damage, a hard slow, and a chaining strike.",
  },
  {
    id: "singularity", name: "SINGULARITY",
    recipe: [{ type: "arcnode", tier: 5 }, { type: "regulator", tier: 4 },
      { type: "rectifier", tier: 2 }, { type: "arcnode", tier: 2 }],
    range: 150, rate: 1.0, damage: 490,
    abilities: [{ kind: "splash", radius: 65 }, { kind: "burn", frac: 0.6, duration: 2.5 },
      { kind: "crit", chance: 0.3, mult: 2.2 }, { kind: "aura", radius: 90, bonus: 0.15 }],
    blurb: "Splash, burn, critical hits, and a damage aura in one tower.",
  },
];

export const COMBO_BY_ID: Record<string, ComboDef> = Object.fromEntries(
  COMBOS.map((c) => [c.id, c]),
);

export const COMBO_LEVEL_DMG = [0.5, 0.63, 0.78, 1.02];
export const COMBO_LEVEL_RANGE = [0, 4, 8, 12];
/** Cost to reach level 1 / 2 / 3, as a fraction of the combo's reference damage. */
export const COMBO_UPGRADE_FRAC = [0, 0.8, 1.5, 2.8];

export function comboUpgradeCost(def: ComboDef, toLevel: number): number {
  return Math.round(def.damage * COMBO_UPGRADE_FRAC[toLevel]);
}

// -------------------------------------------------------------- the Load roster

export type UnitType = "mote" | "spark" | "slug" | "cluster" | "filament" | "dynamo" | "overload";

export interface UnitDef {
  hp: number;
  speed: number;
  flying: boolean;
  bounty: number;
  leak: number;
  radius: number;
  sprite: number;
  trait: string;
}

export const UNITS: Record<UnitType, UnitDef> = {
  mote: { hp: 44, speed: 60, flying: false, bounty: 1, leak: 1, radius: 8, sprite: 20, trait: "Baseline charge unit — average HP, average pace. Everything else is a variation on it." },
  spark: { hp: 27, speed: 120, flying: false, bounty: 1, leak: 1, radius: 6, sprite: 16, trait: "Fast and fragile: about half a Mote's HP at double its speed. Wants coverage near the Entry." },
  slug: { hp: 180, speed: 38, flying: false, bounty: 3, leak: 2, radius: 12, sprite: 28, trait: "A slow capacitive tank with a huge HP pool. Costs 2 Grid Integrity if it grounds out." },
  cluster: { hp: 16, speed: 72, flying: false, bounty: 1, leak: 1, radius: 5, sprite: 14, trait: "Tiny and frail, but arrives in dense packs. Wants splash and chain." },
  filament: { hp: 74, speed: 85, flying: true, bounty: 2, leak: 1, radius: 8, sprite: 22, trait: "The flyer. Ignores the maze entirely, flying straight through the waypoints. Every fourth wave." },
  dynamo: { hp: 1500, speed: 30, flying: false, bounty: 40, leak: 5, radius: 19, sprite: 44, trait: "The boss: an unstable overload core with a massive HP pool. Costs 5 Grid Integrity if it grounds out." },
  overload: { hp: 1, speed: 62, flying: false, bounty: 0, leak: 0, radius: 25, sprite: 58, trait: "The invincible post-final boss. Every point of damage it takes is your Maze Rating." },
};

export const UNIT_NAME: Record<UnitType, string> = {
  mote: "MOTE", spark: "SPARK", slug: "SLUG", cluster: "CLUSTER",
  filament: "FILAMENT", dynamo: "DYNAMO", overload: "OVERLOAD DYNAMO",
};

// -------------------------------------------------------------- difficulties

export type Difficulty = "easy" | "medium" | "hard";

export interface DifficultyDef {
  id: Difficulty;
  name: string;
  waves: number;
  baseMult: number;
  k: number;
  c: number;
  r: number;
  blurb: string;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyDef> = {
  easy: {
    id: "easy", name: "EASY", waves: 40, baseMult: 0.2, k: 0.5, c: 0.08, r: 1.09,
    blurb: "The shortest, gentlest siege. HP climbs slowly and the run stays forgiving throughout.",
  },
  medium: {
    id: "medium", name: "MEDIUM", waves: 50, baseMult: 0.22, k: 1.17, c: 0.28, r: 1.145,
    blurb: "The reference balance. A gentle opening ramp with a moderate late surcharge: easy early, brutal late.",
  },
  hard: {
    id: "hard", name: "HARD", waves: 60, baseMult: 0.24, k: 1.3, c: 0.22, r: 1.15,
    blurb: "The longest, steepest siege. The same mid ramp, but the late surcharge compounds far past a Medium run.",
  },
};

export const DIFFICULTY_ORDER: Difficulty[] = ["easy", "medium", "hard"];

/** `HP(w) = baseHP x baseMult x [ (1 + k(w-1)) + c(r^(w-1) - 1) ]` (`specs/enemies.md`). */
export function scaledHp(type: UnitType, wave: number, d: DifficultyDef): number {
  const w = Math.max(1, wave);
  const linear = 1 + d.k * (w - 1);
  const surcharge = d.c * (Math.pow(d.r, w - 1) - 1);
  return Math.max(1, UNITS[type].hp * d.baseMult * (linear + surcharge));
}

// ---------------------------------------------------------- the Refinement track

export const REFINE_ODDS: number[][] = [
  [1.0, 0, 0, 0, 0],
  [0.7, 0.3, 0, 0, 0],
  [0.6, 0.3, 0.1, 0, 0],
  [0.5, 0.3, 0.2, 0, 0],
  [0.4, 0.3, 0.2, 0.1, 0],
  [0.3, 0.3, 0.3, 0.1, 0],
  [0.2, 0.3, 0.3, 0.2, 0],
  [0.1, 0.3, 0.3, 0.3, 0],
  [0.0, 0.3, 0.3, 0.3, 0.1],
];
/** Charge cost to reach R1..R8 from the level below. */
export const REFINE_COST = [0, 20, 50, 80, 110, 140, 170, 200, 230];
export const MAX_REFINE = 8;

export const START_CHARGE = 10;
export const START_INTEGRITY = 20;
export const STAMPS_PER_LEVEL = 5;

// --------------------------------------------------------------------- the maps

export type MapId = "substation" | "switchyard" | "transformer";

export interface MapDef {
  id: MapId;
  name: string;
  subtitle: string;
  blurb: string;
  entry: [number, number];
  collector: [number, number];
  waypoints: [number, number][];
  housings: [number, number, number, number][]; // col0, row0, col1, row1 inclusive
}

export const MAPS: Record<MapId, MapDef> = {
  substation: {
    id: "substation",
    name: "The Substation",
    subtitle: "SERPENTINE",
    blurb: "A perimeter spiral — the route runs the top, drops the right side, comes back along the bottom and up the left, then folds inward across the middle before breaking out to the right-side sink.",
    entry: [0, 5],
    collector: [49, 20],
    waypoints: [[44, 5], [44, 27], [5, 27], [5, 14], [36, 14], [36, 20]],
    housings: [],
  },
  switchyard: {
    id: "switchyard",
    name: "The Switchyard",
    subtitle: "BUSBAR",
    blurb: "A crossing star whose six legs cut diagonally through the centre again and again, so the middle band is the premium mazing ground, not the edges.",
    entry: [25, 0],
    collector: [25, 32],
    waypoints: [[5, 26], [44, 6], [5, 6], [44, 26], [24, 16], [5, 16]],
    housings: [],
  },
  transformer: {
    id: "transformer",
    name: "The Transformer Yard",
    subtitle: "CHOKEPOINT",
    blurb: "Two fixed transformer housings split the yard on a diagonal; the central waypoint forces the Load through the gap between them, and the route loops the corridors they leave.",
    entry: [0, 2],
    collector: [0, 30],
    waypoints: [[44, 5], [24, 16], [44, 28], [24, 28], [6, 28], [6, 16]],
    housings: [[12, 6, 19, 12], [30, 20, 37, 26]],
  },
};

export const MAP_ORDER: MapId[] = ["substation", "switchyard", "transformer"];

// ------------------------------------------------------------------ targeting

export type Targeting = "first" | "last" | "nearest" | "strongest" | "weakest";
export const TARGETINGS: Targeting[] = ["first", "last", "nearest", "strongest", "weakest"];

// --------------------------------------------------------------- tile helpers

export const tileCX = (col: number) => col * TILE + TILE / 2;
export const tileCY = (row: number) => BOARD_Y + row * TILE + TILE / 2;
/** The centre of a 2x2 footprint anchored at `(col,row)`. */
export const anchorCX = (col: number) => TILE * (col + 1);
export const anchorCY = (row: number) => BOARD_Y + TILE * (row + 1);
