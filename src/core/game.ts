/**
 * The Arc Foundry simulation: a deterministic, render-free, fixed-timestep core.
 *
 * Everything the player can do routes through this class, and nothing in it reads a
 * canvas, `requestAnimationFrame`, or the wall clock — the presentation layer and the
 * `window.__foundry` driver both step it the same way (`specs/instrumentation.md`).
 */

import { Rng } from "./rng";
import {
  ARCNODE_SPLASH, AURA_CAP, BASE_STATS, COIL_FALLOFF, COIL_LEAPS, COIL_LEAP_RANGE,
  COMBOS, COMBO_BY_ID, COMBO_LEVEL_DMG, COMBO_LEVEL_RANGE, COMP_TYPES, CHOKE_SLOW_DUR,
  DIFFICULTIES, MAPS, MAX_REFINE, QUALITY_MULT, RECTIFIER_BURN_DUR, RECTIFIER_BURN_FRAC,
  REFINE_COST, REFINE_ODDS, START_CHARGE, START_INTEGRITY, STAMPS_PER_LEVEL, TICK,
  UNITS, anchorCX, anchorCY, baseRange, chokeSlowAmount, comboUpgradeCost,
  regulatorAuraBonus, regulatorAuraRadius, scaledHp, tileCX, tileCY, TILE,
  type Ability, type ComboDef, type CompType, type Difficulty, type MapId,
  type Targeting, type UnitType,
} from "./data";
import {
  Grid, Tile, findPath, reachable, straightRoute, toRoute, type Pt, type Route,
} from "./board";
import type { Ev } from "./events";

export type Screen =
  | "title" | "mapselect" | "difficultyselect" | "howto"
  | "playing" | "paused" | "victory" | "overload";
export type Phase = "build" | "wave" | "finale" | null;
export type StructKind = "candidate" | "component" | "blocker" | "combo";

export interface Structure {
  id: number;
  kind: StructKind;
  /** Base component type, or `null` for a blocker/combo. */
  type: CompType | null;
  comboId: string | null;
  quality: number | null;
  level: number | null;
  col: number;
  row: number;
  cx: number;
  cy: number;
  targeting: Targeting;
  heading: number;
  cooldown: number;
  /** Seconds left of the firing animation, for the produced discharge cycle. */
  fireAnim: number;
  kills: number;
  damageDealt: number;
  /** Summed aura bonus from other sources, capped (`specs/towers.md`). */
  auraIn: number;
  variant: number;
  bornAt: number;
}

export interface Unit {
  id: number;
  type: UnitType;
  x: number;
  y: number;
  /** The position at the start of the current tick, for render interpolation. */
  px: number;
  py: number;
  /** Seconds until the next ember flicker while a burn is ticking. */
  burnTick: number;
  hp: number;
  maxHp: number;
  baseSpeed: number;
  slowFactor: number;
  slowUntil: number;
  burnDps: number;
  burnUntil: number;
  burnSource: number;
  flying: boolean;
  invincible: boolean;
  wpIndex: number;
  route: Route | null;
  node: number;
  facing: number;
  anim: number;
  dead: boolean;
}

export interface Payload {
  damage: number;
  sourceId: number;
  crit: boolean;
  splash: number;
  chain: { leaps: number; leapRange: number; falloff: number } | null;
  slow: { amount: number; duration: number } | null;
  burn: { frac: number; duration: number } | null;
  tier: number;
  visual: string;
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  heading: number;
  px: number;
  py: number;
  targetId: number;
  payload: Payload;
  /** The sprite key, or `null` for a bare arc that the particle systems carry. */
  sprite: string | null;
  life: number;
}

interface SpawnOrder {
  type: UnitType;
  at: number;
}

const PROJECTILE_SPEED: Record<string, number> = {
  capacitor: 470,
  coil: 430,
  emitter: 620,
  arcnode: 380,
  discharge: 340,
  choke: 480,
  rectifier: 460,
  combo: 430,
};

export class Game {
  // ------------------------------------------------------------------- state
  screen: Screen = "title";
  phase: Phase = null;
  paused = false;
  mapId: MapId | null = null;
  difficulty: Difficulty | null = null;

  wave = 0;
  totalWaves = 0;
  charge = 0;
  integrity = 0;
  refinement = 0;
  stampsLeft = 0;
  speed: 1 | 2 | 4 | 8 = 1;
  muted = false;
  simTime = 0;
  mazeRating = 0;

  grid: Grid | null = null;
  structures: Structure[] = [];
  units: Unit[] = [];
  projectiles: Projectile[] = [];

  legs: (Route | null)[] = [];
  airLegs: Route[] = [];
  mazeLength = 0;

  selected: number | null = null;
  combineSet: number[] = [];
  overlays = { combos: false, dmgBoard: false };

  held: { active: boolean; col: number; row: number; legal: boolean } | null = null;
  /** The most recent roll, so a held rock can still show what the press just gave. */
  lastRolled: number | null = null;

  /** Menu highlight index, shared by every menu screen. */
  menuIndex = 0;
  /** Which screen the how-to / pause overlays return to. */
  events: Ev[] = [];

  autoStep = true;

  private rng = new Rng(0x5eed);
  private seed = 0x5eed;
  private nextId = 1;
  private spawnQueue: SpawnOrder[] = [];
  private spawnCursor = 0;
  private waveClock = 0;
  private waveComposed = false;
  private waveUnitsTotal = 0;
  private waveUnitsResolved = 0;
  private armedRoll: { type: CompType; quality: number } | null = null;
  private finaleDone = false;
  /** Bumped whenever the structure list changes, so derived reads can memoize. */
  private structVersion = 0;
  private combinableCache: { v: number; set: Set<number> } | null = null;
  private previewCache = new Map<number, { type: UnitType; count: number }[]>();

  // ----------------------------------------------------------------- lifecycle

  /** A fresh seed, for a run the player started rather than a scripted scenario. */
  reseedRandom(): void {
    this.seed = (Math.floor(Math.random() * 0xffffffff) ^ Date.now()) >>> 0;
  }

  reset(seed?: number): void {
    if (seed !== undefined) {
      this.seed = seed >>> 0;
    }
    this.rng.reseed(this.seed);
    this.screen = "title";
    this.phase = null;
    this.paused = false;
    this.mapId = null;
    this.difficulty = null;
    this.wave = 0;
    this.totalWaves = 0;
    this.charge = 0;
    this.integrity = 0;
    this.refinement = 0;
    this.stampsLeft = 0;
    this.simTime = 0;
    this.mazeRating = 0;
    this.grid = null;
    this.structures = [];
    this.units = [];
    this.projectiles = [];
    this.legs = [];
    this.airLegs = [];
    this.mazeLength = 0;
    this.selected = null;
    this.combineSet = [];
    this.overlays = { combos: false, dmgBoard: false };
    this.held = null;
    this.lastRolled = null;
    this.menuIndex = 0;
    this.events.length = 0;
    this.nextId = 1;
    this.spawnQueue = [];
    this.spawnCursor = 0;
    this.waveClock = 0;
    this.waveComposed = false;
    this.waveUnitsTotal = 0;
    this.waveUnitsResolved = 0;
    this.armedRoll = null;
    this.finaleDone = false;
    this.structVersion++;
    this.combinableCache = null;
    this.previewCache.clear();
  }

  startRun(mapId: MapId = "substation", difficulty: Difficulty = "medium"): void {
    const keepSeed = this.seed;
    this.reset(keepSeed);
    this.mapId = mapId;
    this.difficulty = difficulty;
    this.totalWaves = DIFFICULTIES[difficulty].waves;
    this.charge = START_CHARGE;
    this.integrity = START_INTEGRITY;
    this.stampsLeft = STAMPS_PER_LEVEL;
    this.grid = new Grid(MAPS[mapId]);
    this.screen = "playing";
    this.phase = "build";
    this.wave = 0;
    this.recomputeRoutes();
  }

  get mapDef() {
    return this.mapId ? MAPS[this.mapId] : null;
  }
  get diffDef() {
    return this.difficulty ? DIFFICULTIES[this.difficulty] : null;
  }
  get waveActive(): boolean {
    return (
      (this.phase === "wave" || this.phase === "finale") &&
      (this.units.length > 0 || this.spawnCursor < this.spawnQueue.length)
    );
  }
  get qualityOdds(): number[] {
    return REFINE_ODDS[this.refinement];
  }
  get refineCost(): number {
    return this.refinement >= MAX_REFINE ? 0 : REFINE_COST[this.refinement + 1];
  }

  emit(e: Ev): void {
    this.events.push(e);
  }

  // ------------------------------------------------------------------- routing

  /** Re-solve every leg of the waypoint chain and the maze length. */
  recomputeRoutes(): void {
    const g = this.grid;
    const m = this.mapDef;
    if (!g || !m) return;
    const chain: [number, number][] = [m.entry, ...m.waypoints, m.collector];
    this.legs = [];
    let total = 0;
    for (let i = 0; i < chain.length - 1; i++) {
      const [ac, ar] = chain[i];
      const [bc, br] = chain[i + 1];
      const route = toRoute(findPath(g, ac, ar, bc, br));
      this.legs.push(route);
      if (route) total += route.length;
    }
    this.mazeLength = total;
    this.airLegs = [];
    for (let i = 0; i < chain.length - 1; i++) {
      const a = { x: tileCX(chain[i][0]), y: tileCY(chain[i][1]) };
      const b = { x: tileCX(chain[i + 1][0]), y: tileCY(chain[i + 1][1]) };
      this.airLegs.push(straightRoute([a, b]));
    }
    // any unit already walking re-solves from where it stands
    for (const u of this.units) this.resolveUnitRoute(u);
  }

  private resolveUnitRoute(u: Unit): void {
    const legs = u.flying ? this.airLegs : this.legs;
    const leg = legs[u.wpIndex - 1];
    if (!leg) {
      u.route = null;
      return;
    }
    if (u.flying) {
      u.route = leg;
      u.node = 1;
      return;
    }
    const g = this.grid!;
    const m = this.mapDef!;
    const chain: [number, number][] = [m.entry, ...m.waypoints, m.collector];
    const target = chain[u.wpIndex];
    const c = Math.max(0, Math.min(49, Math.floor(u.x / TILE)));
    const r = Math.max(0, Math.min(32, Math.floor((u.y - 56) / TILE)));
    let route = toRoute(findPath(g, c, r, target[0], target[1]));
    if (!route) route = leg;
    u.route = route;
    u.node = route.pts.length > 1 ? 1 : 0;
  }

  /** Whether a 2x2 footprint at `(col,row)` may take a rock right now. */
  placementLegality(col: number, row: number): { legal: boolean; reroll: Structure | null } {
    const g = this.grid;
    if (!g) return { legal: false, reroll: null };
    if (col < 0 || row < 0 || col > 48 || row > 31) return { legal: false, reroll: null };
    const blocker = this.structures.find(
      (s) => s.kind === "blocker" && s.col === col && s.row === row,
    );
    if (!blocker && !g.footprintFree(col, row)) return { legal: false, reroll: null };
    // a unit standing on the footprint refuses the drop
    for (const u of this.units) {
      if (u.flying) continue;
      if (u.x >= col * TILE && u.x < (col + 2) * TILE &&
        u.y >= 56 + row * TILE && u.y < 56 + (row + 2) * TILE) {
        return { legal: false, reroll: null };
      }
    }
    if (blocker) return { legal: true, reroll: blocker };
    if (!this.wouldKeepOpen(col, row)) return { legal: false, reroll: null };
    return { legal: true, reroll: null };
  }

  /** The never-seal rule: every chain segment must keep an open route. */
  private wouldKeepOpen(col: number, row: number): boolean {
    const g = this.grid!;
    const m = this.mapDef!;
    const saved: number[] = [];
    for (let r = row; r <= row + 1; r++) {
      for (let c = col; c <= col + 1; c++) saved.push(g.tiles[r * 50 + c]);
    }
    g.setFootprint(col, row, true);
    const chain: [number, number][] = [m.entry, ...m.waypoints, m.collector];
    let ok = true;
    for (let i = 0; ok && i < chain.length - 1; i++) {
      ok = reachable(g, chain[i][0], chain[i][1], chain[i + 1][0], chain[i + 1][1]);
    }
    if (ok) {
      // and no walking unit may be trapped away from its next waypoint
      for (const u of this.units) {
        if (u.flying) continue;
        const c = Math.max(0, Math.min(49, Math.floor(u.x / TILE)));
        const r = Math.max(0, Math.min(32, Math.floor((u.y - 56) / TILE)));
        const target = chain[u.wpIndex];
        if (!reachable(g, c, r, target[0], target[1])) {
          ok = false;
          break;
        }
      }
    }
    let k = 0;
    for (let r = row; r <= row + 1; r++) {
      for (let c = col; c <= col + 1; c++) g.tiles[r * 50 + c] = saved[k++];
    }
    return ok;
  }

  // ---------------------------------------------------------------- the press

  armNextRoll(type: CompType | null, quality?: number): void {
    this.armedRoll = type ? { type, quality: quality ?? 1 } : null;
  }

  /** Drop a rock at `(col,row)` through the real placement path. */
  placeRock(col: number, row: number): Structure | null {
    if (this.screen !== "playing" || this.phase !== "build") return null;
    if (this.stampsLeft <= 0) return null;
    const { legal, reroll } = this.placementLegality(col, row);
    if (!legal) return null;
    if (reroll) this.removeStructure(reroll, false);

    const roll = this.armedRoll;
    this.armedRoll = null;
    const type = roll ? roll.type : COMP_TYPES[this.rng.int(8)];
    const quality = roll
      ? roll.quality
      : this.rng.weighted(REFINE_ODDS[this.refinement]) + 1;

    const s = this.makeStructure("candidate", col, row);
    s.type = type;
    s.quality = quality;
    this.structures.push(s);
    this.structVersion++;
    this.grid!.setFootprint(col, row, true);
    this.stampsLeft--;
    this.recomputeRoutes();
    this.recomputeAuras();
    this.lastRolled = s.id;
    this.emit({ t: "stamp", x: s.cx, y: s.cy });
    return s;
  }

  private makeStructure(kind: StructKind, col: number, row: number): Structure {
    return {
      id: this.nextId++,
      kind,
      type: null,
      comboId: null,
      quality: null,
      level: null,
      col,
      row,
      cx: anchorCX(col),
      cy: anchorCY(row),
      targeting: "first",
      heading: 0,
      cooldown: 0,
      fireAnim: 0,
      kills: 0,
      damageDealt: 0,
      auraIn: 0,
      variant: this.rng.int(3),
      bornAt: this.simTime,
    };
  }

  private removeStructure(s: Structure, repath: boolean): void {
    this.structVersion++;
    const i = this.structures.indexOf(s);
    if (i >= 0) this.structures.splice(i, 1);
    this.grid!.setFootprint(s.col, s.row, false);
    if (this.selected === s.id) this.selected = null;
    this.combineSet = this.combineSet.filter((id) => id !== s.id);
    if (repath) {
      this.recomputeRoutes();
      this.recomputeAuras();
    }
  }

  byId(id: number | null): Structure | null {
    if (id == null) return null;
    return this.structures.find((s) => s.id === id) ?? null;
  }

  dismantle(id: number): boolean {
    if (this.phase !== "build" || this.screen !== "playing") return false;
    const s = this.byId(id);
    if (!s) return false;
    this.removeStructure(s, true);
    return true;
  }

  // ---------------------------------------------------------------- the harvest

  keep(id: number): boolean {
    if (this.phase !== "build") return false;
    const s = this.byId(id);
    if (!s || s.kind !== "candidate") return false;
    s.kind = "component";
    this.structVersion++;
    this.startWave();
    return true;
  }

  downgrade(id: number): boolean {
    if (this.phase !== "build") return false;
    const s = this.byId(id);
    if (!s || s.kind !== "candidate" || (s.quality ?? 1) < 2) return false;
    s.quality = (s.quality ?? 2) - 1;
    s.kind = "component";
    this.structVersion++;
    this.startWave();
    return true;
  }

  /** Harden every remaining candidate into an inert blocker and launch the wave. */
  private startWave(): void {
    this.structVersion++;
    let settled: Structure | null = null;
    for (const s of this.structures) {
      if (s.kind === "candidate") {
        s.kind = "blocker";
        s.type = null;
        s.comboId = null;
        s.quality = null;
        settled = s;
      }
    }
    if (settled) this.emit({ t: "settle", x: settled.cx, y: settled.cy });
    this.selected = null;
    this.combineSet = [];
    this.held = null;
    this.lastRolled = null;
    this.recomputeAuras();
    this.wave++;
    this.phase = "wave";
    this.waveComposed = true;
    this.composeWave(this.wave);
    this.emit({ t: "wavestart", wave: this.wave });
  }

  // ------------------------------------------------------------------ combining

  /** Base structures that can be folded (candidates and base components). */
  private basePool(): Structure[] {
    return this.structures.filter(
      (s) => (s.kind === "candidate" || s.kind === "component") && s.type !== null,
    );
  }

  /** The matching partner for a quality-combine, preferring a fresh candidate. */
  qualityPartner(s: Structure): Structure | null {
    if (!s.type || s.quality == null || s.quality >= 5) return null;
    if (s.kind !== "candidate" && s.kind !== "component") return null;
    const matches = this.basePool().filter(
      (o) => o.id !== s.id && o.type === s.type && o.quality === s.quality,
    );
    if (!matches.length) return null;
    matches.sort((a, b) => (a.kind === "candidate" ? 0 : 1) - (b.kind === "candidate" ? 0 : 1));
    return matches[0];
  }

  /**
   * Recipes the board can satisfy right now with `initiator` as an ingredient,
   * each with the exact pieces that would be consumed.
   */
  reachableRecipes(initiator: Structure): { def: ComboDef; pieces: Structure[] }[] {
    if (!initiator.type || initiator.quality == null) return [];
    if (initiator.kind !== "candidate" && initiator.kind !== "component") return [];
    const pool = this.basePool();
    const out: { def: ComboDef; pieces: Structure[] }[] = [];
    for (const def of COMBOS) {
      const need = def.recipe.map((r) => ({ ...r }));
      const slot = need.findIndex(
        (r) => r.type === initiator.type && r.tier === initiator.quality,
      );
      if (slot < 0) continue;
      need.splice(slot, 1);
      const used: Structure[] = [initiator];
      const avail = pool.filter((p) => p.id !== initiator.id);
      // consume fresh candidates before standing towers (`specs/build.md`)
      avail.sort((a, b) => (a.kind === "candidate" ? 0 : 1) - (b.kind === "candidate" ? 0 : 1));
      let ok = true;
      for (const r of need) {
        const i = avail.findIndex((p) => p.type === r.type && p.quality === r.tier);
        if (i < 0) {
          ok = false;
          break;
        }
        used.push(avail[i]);
        avail.splice(i, 1);
      }
      if (ok) out.push({ def, pieces: used });
    }
    return out;
  }

  /** Recipes the whole board could satisfy, regardless of what is selected. */
  boardRecipes(): ComboDef[] {
    const pool = this.basePool();
    const out: ComboDef[] = [];
    for (const def of COMBOS) {
      const avail = pool.slice();
      let ok = true;
      for (const r of def.recipe) {
        const i = avail.findIndex((p) => p.type === r.type && p.quality === r.tier);
        if (i < 0) {
          ok = false;
          break;
        }
        avail.splice(i, 1);
      }
      if (ok) out.push(def);
    }
    return out;
  }

  /** Every base piece that could fold right now — the ambient board pulse. */
  combinableIds(): Set<number> {
    if (this.combinableCache && this.combinableCache.v === this.structVersion) {
      return this.combinableCache.set;
    }
    const out = new Set<number>();
    for (const s of this.basePool()) {
      if (this.qualityPartner(s) || this.reachableRecipes(s).length) out.add(s.id);
    }
    this.combinableCache = { v: this.structVersion, set: out };
    return out;
  }

  setCombineSet(ids: number[]): void {
    this.combineSet = ids.filter((id) => {
      const s = this.byId(id);
      return !!s && (s.kind === "candidate" || s.kind === "component") && s.type !== null;
    });
  }

  toggleCombineMember(id: number): void {
    const s = this.byId(id);
    if (!s || (s.kind !== "candidate" && s.kind !== "component")) return;
    if (this.selected === null) {
      this.selected = id;
      return;
    }
    if (id === this.selected) return;
    const i = this.combineSet.indexOf(id);
    if (i >= 0) this.combineSet.splice(i, 1);
    else this.combineSet.push(id);
  }

  /** Commit a combine from `initiatorId`; `recipeId` picks a specific recipe. */
  combine(initiatorId: number, recipeId?: string): boolean {
    const initiator = this.byId(initiatorId);
    if (!initiator || !initiator.type || initiator.quality == null) return false;
    if (initiator.kind !== "candidate" && initiator.kind !== "component") return false;

    const explicit = this.combineSet
      .map((id) => this.byId(id))
      .filter((s): s is Structure => !!s && s.id !== initiator.id);

    if (explicit.length) {
      const set = [initiator, ...explicit];
      if (
        set.length === 2 && set[1].type === initiator.type &&
        set[1].quality === initiator.quality && (initiator.quality ?? 5) < 5
      ) {
        return this.resolveQuality(initiator, set[1]);
      }
      const def = this.matchRecipe(set);
      if (def) return this.resolveRecipe(initiator, set, def);
      return false;
    }

    if (recipeId) {
      const found = this.reachableRecipes(initiator).find((r) => r.def.id === recipeId);
      if (!found) return false;
      return this.resolveRecipe(initiator, found.pieces, found.def);
    }

    const partner = this.qualityPartner(initiator);
    if (partner) return this.resolveQuality(initiator, partner);
    const recipes = this.reachableRecipes(initiator);
    if (recipes.length) return this.resolveRecipe(initiator, recipes[0].pieces, recipes[0].def);
    return false;
  }

  private matchRecipe(set: Structure[]): ComboDef | null {
    for (const def of COMBOS) {
      if (def.recipe.length !== set.length) continue;
      const avail = set.slice();
      let ok = true;
      for (const r of def.recipe) {
        const i = avail.findIndex((p) => p.type === r.type && p.quality === r.tier);
        if (i < 0) {
          ok = false;
          break;
        }
        avail.splice(i, 1);
      }
      if (ok) return def;
    }
    return null;
  }

  private resolveQuality(initiator: Structure, partner: Structure): boolean {
    const fresh = initiator.kind === "candidate" || partner.kind === "candidate";
    if (fresh && this.phase !== "build") return false;
    this.emit({ t: "combine", x: initiator.cx, y: initiator.cy, combo: false });
    this.structVersion++;
    initiator.kind = "component";
    initiator.quality = (initiator.quality ?? 1) + 1;
    initiator.cooldown = 0;
    this.hardenToBlocker(partner);
    this.combineSet = [];
    this.recomputeAuras();
    if (fresh) this.startWave();
    return true;
  }

  private resolveRecipe(initiator: Structure, pieces: Structure[], def: ComboDef): boolean {
    const fresh = pieces.some((p) => p.kind === "candidate");
    if (fresh && this.phase !== "build") return false;
    this.emit({ t: "combine", x: initiator.cx, y: initiator.cy, combo: true });
    this.structVersion++;
    for (const p of pieces) {
      if (p.id === initiator.id) continue;
      this.hardenToBlocker(p);
    }
    initiator.kind = "combo";
    initiator.comboId = def.id;
    initiator.type = null;
    initiator.quality = null;
    initiator.level = 0;
    initiator.cooldown = 0;
    this.combineSet = [];
    this.recomputeAuras();
    if (fresh) this.startWave();
    return true;
  }

  /** A consumed ingredient's footprint hardens rather than being freed. */
  private hardenToBlocker(s: Structure): void {
    this.structVersion++;
    s.kind = "blocker";
    s.type = null;
    s.comboId = null;
    s.quality = null;
    s.level = null;
    if (this.selected === s.id) this.selected = null;
    this.combineSet = this.combineSet.filter((id) => id !== s.id);
  }

  // -------------------------------------------------------------- Charge sinks

  upgradeQuality(): boolean {
    if (this.screen !== "playing") return false;
    if (this.refinement >= MAX_REFINE) return false;
    const cost = REFINE_COST[this.refinement + 1];
    if (this.charge < cost) return false;
    this.charge -= cost;
    this.refinement++;
    this.emit({ t: "refine" });
    return true;
  }

  upgradeCombo(id: number): boolean {
    if (this.screen !== "playing") return false;
    const s = this.byId(id);
    if (!s || s.kind !== "combo" || s.level == null || s.level >= 3) return false;
    const def = COMBO_BY_ID[s.comboId!];
    const cost = comboUpgradeCost(def, s.level + 1);
    if (this.charge < cost) return false;
    this.charge -= cost;
    s.level++;
    this.emit({ t: "comboupgrade" });
    return true;
  }

  setTargeting(id: number, t: Targeting): boolean {
    const s = this.byId(id);
    if (!s || !this.isFiring(s)) return false;
    s.targeting = t;
    return true;
  }

  // ---------------------------------------------------------------- stat maths

  isFiring(s: Structure): boolean {
    if (s.kind === "combo") return true;
    if (s.kind !== "component") return false;
    return s.type !== null && s.type !== "regulator";
  }

  comboDef(s: Structure): ComboDef | null {
    return s.comboId ? COMBO_BY_ID[s.comboId] : null;
  }

  /** Per-shot damage including any aura buff on the piece. */
  damageOf(s: Structure): number {
    const mult = 1 + Math.min(AURA_CAP, s.auraIn);
    if (s.kind === "combo") {
      const def = this.comboDef(s)!;
      return Math.round(def.damage * COMBO_LEVEL_DMG[s.level ?? 0] * mult);
    }
    if (s.kind === "blocker" || !s.type || s.type === "regulator") return 0;
    return Math.round(BASE_STATS[s.type].dmg * QUALITY_MULT[(s.quality ?? 1) - 1] * mult);
  }

  /** Per-shot damage without the aura buff, for the inspector's base read. */
  rangeOf(s: Structure): number {
    if (s.kind === "combo") {
      const def = this.comboDef(s)!;
      return def.range + COMBO_LEVEL_RANGE[s.level ?? 0];
    }
    if (!s.type) return 0;
    if (s.type === "regulator") return 0;
    if (s.kind !== "component" && s.kind !== "candidate") return 0;
    return baseRange(s.type, s.quality ?? 1);
  }

  rateOf(s: Structure): number {
    if (s.kind === "combo") return this.comboDef(s)!.rate;
    if (!s.type) return 0;
    return BASE_STATS[s.type].rate;
  }

  abilitiesOf(s: Structure): Ability[] {
    if (s.kind === "combo") return this.comboDef(s)!.abilities;
    if (!s.type) return [];
    const q = s.quality ?? 1;
    switch (s.type) {
      case "coil":
        return [{ kind: "chain", leaps: COIL_LEAPS[q - 1], leapRange: COIL_LEAP_RANGE, falloff: COIL_FALLOFF }];
      case "arcnode":
        return [{ kind: "splash", radius: ARCNODE_SPLASH[q - 1] }];
      case "choke":
        return [{ kind: "slow", amount: chokeSlowAmount(q), duration: CHOKE_SLOW_DUR }];
      case "rectifier":
        return [{ kind: "burn", frac: RECTIFIER_BURN_FRAC, duration: RECTIFIER_BURN_DUR }];
      case "regulator":
        return [{ kind: "aura", radius: regulatorAuraRadius(q), bonus: regulatorAuraBonus(q) }];
      default:
        return [];
    }
  }

  auraOf(s: Structure): { radius: number; bonus: number } | null {
    for (const a of this.abilitiesOf(s)) {
      if (a.kind === "aura") return { radius: a.radius, bonus: a.bonus };
    }
    return null;
  }

  /** Recompute every tower's received aura bonus. Auras sum, capped at +100%. */
  recomputeAuras(): void {
    const sources: { s: Structure; radius: number; bonus: number }[] = [];
    for (const s of this.structures) {
      if (s.kind !== "component" && s.kind !== "combo") continue;
      const a = this.auraOf(s);
      if (a) sources.push({ s, radius: a.radius, bonus: a.bonus });
    }
    for (const s of this.structures) {
      s.auraIn = 0;
      if (!this.isFiring(s)) continue;
      let sum = 0;
      for (const src of sources) {
        if (src.s.id === s.id) continue;
        if (Math.hypot(src.s.cx - s.cx, src.s.cy - s.cy) <= src.radius) sum += src.bonus;
      }
      s.auraIn = Math.min(AURA_CAP, sum);
    }
  }

  // ----------------------------------------------------------------- the Load

  /** Scalar progress along the chain; higher is nearer the Collector. */
  progressOf(u: Unit): number {
    return u.wpIndex * 1e6 - this.remainingOf(u);
  }

  private remainingOf(u: Unit): number {
    if (!u.route) return 0;
    const n = Math.min(u.node, u.route.pts.length - 1);
    const p = u.route.pts[n];
    return Math.hypot(u.x - p.x, u.y - p.y) / TILE + u.route.remain[n];
  }

  spawnUnit(type: UnitType, count = 1, waveOverride?: number): Unit[] {
    if (this.screen !== "playing" || !this.mapDef) return [];
    if (this.phase === "build") {
      this.phase = type === "overload" ? "finale" : "wave";
      this.waveComposed = false;
      this.spawnQueue = [];
      this.spawnCursor = 0;
      this.selected = null;
      this.held = null;
    }
    const out: Unit[] = [];
    for (let i = 0; i < count; i++) out.push(this.releaseUnit(type, waveOverride));
    if (!this.waveComposed) {
      // a driver-released floor still reads a progress fraction in the status bar
      if (this.waveUnitsResolved >= this.waveUnitsTotal) {
        this.waveUnitsTotal = 0;
        this.waveUnitsResolved = 0;
      }
      this.waveUnitsTotal += count;
    }
    return out;
  }

  private releaseUnit(type: UnitType, waveOverride?: number): Unit {
    const def = UNITS[type];
    const m = this.mapDef!;
    const d = this.diffDef!;
    const wave = waveOverride ?? Math.max(1, this.wave);
    const hp = type === "overload" ? 1 : Math.max(1, Math.round(scaledHp(type, wave, d)));
    const u: Unit = {
      id: this.nextId++,
      type,
      x: tileCX(m.entry[0]),
      y: tileCY(m.entry[1]),
      px: tileCX(m.entry[0]),
      py: tileCY(m.entry[1]),
      burnTick: 0,
      hp,
      maxHp: hp,
      baseSpeed: def.speed,
      slowFactor: 1,
      slowUntil: 0,
      burnDps: 0,
      burnUntil: 0,
      burnSource: 0,
      flying: def.flying,
      invincible: type === "overload",
      wpIndex: 1,
      route: null,
      node: 1,
      facing: 0,
      anim: this.rng.next() * 4,
      dead: false,
    };
    const legs = u.flying ? this.airLegs : this.legs;
    u.route = legs[0] ?? null;
    u.node = u.route && u.route.pts.length > 1 ? 1 : 0;
    this.units.push(u);
    return u;
  }

  setUnitHp(id: number, hp: number): void {
    const u = this.units.find((x) => x.id === id);
    if (!u || u.invincible) return;
    u.hp = Math.max(1, Math.min(u.maxHp, hp));
  }

  // --------------------------------------------------------- wave composition

  private buildWave(w: number): SpawnOrder[] {
    const N = this.totalWaves;
    // a per-wave generator derived from the run seed, so the next-wave preview reads
    // exactly the wave that will spawn and a replay reproduces it
    const rng = new Rng((this.seed ^ Math.imul(w, 2654435761)) >>> 0);
    const frac = N > 1 ? (w - 1) / (N - 1) : 0;
    const isAir = w % 4 === 0;
    const isBoss = w === Math.round(N / 2) || w === N;

    const count = Math.round(6 + 1.05 * w);
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    // shares shift from an all-Mote opening to a dense late mix
    const mote = lerp(0.72, 0.24, Math.min(1, frac * 1.4));
    const spark = w < 2 ? 0 : lerp(0.28, 0.2, Math.min(1, frac * 1.4));
    const cluster = w < 6 ? 0 : lerp(0, 0.32, Math.min(1, (frac - 0.08) / 0.5));
    const slug = w < 8 ? 0 : lerp(0, 0.28, Math.min(1, (frac - 0.12) / 0.5));
    const totalShare = mote + spark + cluster + slug;

    const pools: { type: UnitType; left: number; pack: number }[] = ([
      { type: "mote" as UnitType, left: Math.round((count * mote) / totalShare), pack: 1 },
      { type: "spark", left: Math.round((count * spark) / totalShare), pack: 2 },
      { type: "cluster", left: Math.round((count * cluster) / totalShare) * 2, pack: 6 },
      { type: "slug" as UnitType, left: Math.round((count * slug) / totalShare), pack: 1 },
    ] as { type: UnitType; left: number; pack: number }[]).filter((p) => p.left > 0);
    if (!pools.length) pools.push({ type: "mote", left: count, pack: 1 });

    const seq: UnitType[] = [];
    let guard = 0;
    while (pools.some((p) => p.left > 0) && guard++ < 4000) {
      for (const p of pools) {
        if (p.left <= 0) continue;
        const n = Math.min(p.pack, p.left);
        for (let i = 0; i < n; i++) seq.push(p.type);
        p.left -= n;
      }
    }

    const orders: SpawnOrder[] = [];
    const gap = lerp(0.62, 0.3, frac);
    let t = 0.8;
    for (const type of seq) {
      orders.push({ type, at: t });
      t += type === "cluster" ? 0.13 : gap * rng.range(0.8, 1.25);
    }
    if (isAir) {
      const n = 2 + Math.floor(w / 6);
      let ft = 1.6;
      for (let i = 0; i < n; i++) {
        orders.push({ type: "filament", at: ft });
        ft += 0.9;
      }
    }
    if (isBoss) orders.push({ type: "dynamo", at: 1.4 });

    orders.sort((a, b) => a.at - b.at);
    return orders;
  }

  private composeWave(w: number): void {
    const orders = this.buildWave(w);
    this.spawnQueue = orders;
    this.spawnCursor = 0;
    this.waveClock = 0;
    this.waveUnitsTotal = orders.length;
    this.waveUnitsResolved = 0;
  }

  /** The coming wave's composition, for the build panel's preview. */
  previewWave(w: number): { type: UnitType; count: number }[] {
    if (w < 1 || w > this.totalWaves) return [];
    const cached = this.previewCache.get(w);
    if (cached) return cached;
    const counts = new Map<UnitType, number>();
    for (const o of this.buildWave(w)) counts.set(o.type, (counts.get(o.type) ?? 0) + 1);
    const out = [...counts.entries()].map(([type, count]) => ({ type, count }));
    this.previewCache.set(w, out);
    return out;
  }

  get waveProgress(): number {
    if (this.waveUnitsTotal <= 0) return 0;
    return Math.min(1, this.waveUnitsResolved / this.waveUnitsTotal);
  }

  // ---------------------------------------------------------------- the tick

  /** Advance exactly one fixed 1/60 s simulation step. */
  tick(): void {
    if (this.screen !== "playing") return;
    if (this.paused) return;
    if (this.phase !== "wave" && this.phase !== "finale") return;
    const dt = TICK;
    this.simTime += dt;
    this.waveClock += dt;

    while (
      this.spawnCursor < this.spawnQueue.length &&
      this.spawnQueue[this.spawnCursor].at <= this.waveClock
    ) {
      this.releaseUnit(this.spawnQueue[this.spawnCursor].type);
      this.spawnCursor++;
    }

    this.updateUnits(dt);
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    this.reapUnits();
    this.checkPhaseEnd();
  }

  private updateUnits(dt: number): void {
    for (const u of this.units) {
      if (u.dead) continue;
      u.px = u.x;
      u.py = u.y;
      u.anim += dt * 8;
      if (u.burnUntil > this.simTime && u.burnDps > 0) {
        this.damageUnit(u, u.burnDps * dt, u.burnSource, false);
        u.burnTick -= dt;
        if (u.burnTick <= 0) {
          u.burnTick = 0.42;
          this.emit({ t: "burn", x: u.x, y: u.y });
        }
        if (u.dead) continue;
      } else if (u.burnUntil <= this.simTime) {
        u.burnDps = 0;
      }
      if (u.slowUntil <= this.simTime) u.slowFactor = 1;

      const speed = u.baseSpeed * u.slowFactor;
      let move = speed * dt;
      let guard = 0;
      while (move > 0 && u.route && guard++ < 64) {
        const target = u.route.pts[Math.min(u.node, u.route.pts.length - 1)];
        const dx = target.x - u.x;
        const dy = target.y - u.y;
        const d = Math.hypot(dx, dy);
        if (d <= 1e-6) {
          if (!this.advanceNode(u)) break;
          continue;
        }
        u.facing = Math.atan2(dy, dx);
        if (d <= move) {
          u.x = target.x;
          u.y = target.y;
          move -= d;
          if (!this.advanceNode(u)) break;
        } else {
          u.x += (dx / d) * move;
          u.y += (dy / d) * move;
          move = 0;
        }
      }
    }
  }

  /** Step to the next node, or to the next leg; returns false when the unit leaked. */
  private advanceNode(u: Unit): boolean {
    if (!u.route) return false;
    if (u.node < u.route.pts.length - 1) {
      u.node++;
      return true;
    }
    u.wpIndex++;
    const legs = u.flying ? this.airLegs : this.legs;
    if (u.wpIndex > legs.length) {
      this.leak(u);
      return false;
    }
    const next = legs[u.wpIndex - 1];
    if (!next) {
      u.route = null;
      return false;
    }
    u.route = next;
    u.node = next.pts.length > 1 ? 1 : 0;
    return true;
  }

  private leak(u: Unit): void {
    u.dead = true;
    this.waveUnitsResolved++;
    const m = this.mapDef!;
    const cx = tileCX(m.collector[0]);
    const cy = tileCY(m.collector[1]);
    if (!u.invincible) {
      this.integrity -= UNITS[u.type].leak;
      this.emit({ t: "leak", x: cx, y: cy });
      if (this.integrity <= 0) {
        this.integrity = 0;
        this.screen = "overload";
        this.emit({ t: "overload" });
      }
    } else {
      this.finaleDone = true;
    }
  }

  private updateTowers(dt: number): void {
    for (const s of this.structures) {
      if (s.fireAnim > 0) s.fireAnim = Math.max(0, s.fireAnim - dt);
      if (!this.isFiring(s)) continue;
      const rate = this.rateOf(s);
      if (rate <= 0) continue;
      s.cooldown = Math.max(-1, s.cooldown - dt);
      const range = this.rangeOf(s);
      const abilities = this.abilitiesOf(s);
      const multishot = abilities.find((a) => a.kind === "multishot");
      const n = multishot && multishot.kind === "multishot" ? multishot.count : 1;
      const targets = this.pickTargets(s, range, n);
      if (!targets.length) continue;
      s.heading = Math.atan2(targets[0].y - s.cy, targets[0].x - s.cx);
      if (s.cooldown > 0) continue;
      s.cooldown = 1 / rate;
      s.fireAnim = Math.min(0.34, 1 / rate);
      for (const t of targets) this.fireAt(s, t, abilities);
    }
  }

  private pickTargets(s: Structure, range: number, n: number): Unit[] {
    const inRange: Unit[] = [];
    for (const u of this.units) {
      if (u.dead) continue;
      if (Math.hypot(u.x - s.cx, u.y - s.cy) <= range) inRange.push(u);
    }
    if (!inRange.length) return [];
    const prog = new Map<number, number>();
    for (const u of inRange) prog.set(u.id, this.progressOf(u));
    const key = (u: Unit): number => {
      switch (s.targeting) {
        case "first": return -(prog.get(u.id) ?? 0);
        case "last": return prog.get(u.id) ?? 0;
        case "nearest": return Math.hypot(u.x - s.cx, u.y - s.cy);
        case "strongest": return -u.hp;
        case "weakest": return u.hp;
      }
    };
    const better = (a: Unit, b: Unit): boolean => {
      const d = key(a) - key(b);
      if (Math.abs(d) > 1e-9) return d < 0;
      // ties resolve toward the unit furthest along the chain
      return (prog.get(a.id) ?? 0) > (prog.get(b.id) ?? 0);
    };
    if (n === 1) {
      let best = inRange[0];
      for (let i = 1; i < inRange.length; i++) if (better(inRange[i], best)) best = inRange[i];
      return [best];
    }
    inRange.sort((a, b) => (better(a, b) ? -1 : better(b, a) ? 1 : 0));
    return inRange.slice(0, n);
  }

  private fireAt(s: Structure, target: Unit, abilities: Ability[]): void {
    const dmgBase = this.damageOf(s);
    let crit = false;
    let damage = dmgBase;
    for (const a of abilities) {
      if (a.kind === "crit" && this.rng.next() < a.chance) {
        crit = true;
        damage = Math.round(dmgBase * a.mult);
      }
    }
    const splash = abilities.find((a) => a.kind === "splash");
    const chain = abilities.find((a) => a.kind === "chain");
    const slow = abilities.find((a) => a.kind === "slow");
    const burn = abilities.find((a) => a.kind === "burn");
    const visual = s.kind === "combo" ? this.comboVisual(s) : (s.type as string);
    const payload: Payload = {
      damage,
      sourceId: s.id,
      crit,
      splash: splash && splash.kind === "splash" ? splash.radius : 0,
      chain: chain && chain.kind === "chain"
        ? { leaps: chain.leaps, leapRange: chain.leapRange, falloff: chain.falloff }
        : null,
      slow: slow && slow.kind === "slow" ? { amount: slow.amount, duration: slow.duration } : null,
      burn: burn && burn.kind === "burn" ? { frac: burn.frac, duration: burn.duration } : null,
      tier: s.kind === "combo" ? 4 : (s.quality ?? 1),
      visual,
    };
    const angle = Math.atan2(target.y - s.cy, target.x - s.cx);
    const muzzle = 16;
    const speed = PROJECTILE_SPEED[visual] ?? 440;
    const sprite = SPRITE_FOR.has(visual) ? visual : null;
    this.projectiles.push({
      id: this.nextId++,
      x: s.cx + Math.cos(angle) * muzzle,
      y: s.cy + Math.sin(angle) * muzzle,
      px: s.cx + Math.cos(angle) * muzzle,
      py: s.cy + Math.sin(angle) * muzzle,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      speed,
      heading: angle,
      targetId: target.id,
      payload,
      sprite,
      life: 2.5,
    });
    this.emit({
      t: "fire", type: visual, tier: payload.tier,
      x: s.cx + Math.cos(angle) * muzzle, y: s.cy + Math.sin(angle) * muzzle,
      tx: target.x, ty: target.y,
    });
  }

  private comboVisual(s: Structure): string {
    const def = this.comboDef(s)!;
    if (def.abilities.some((a) => a.kind === "chain")) return "coil";
    if (def.abilities.some((a) => a.kind === "splash")) return "arcnode";
    if (def.damage >= 500) return "discharge";
    return "capacitor";
  }

  private updateProjectiles(dt: number): void {
    const keep: Projectile[] = [];
    for (const p of this.projectiles) {
      p.px = p.x;
      p.py = p.y;
      p.life -= dt;
      const target = this.units.find((u) => u.id === p.targetId && !u.dead);
      if (!target || p.life <= 0) continue; // the shot misses
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const d = Math.hypot(dx, dy);
      const step = p.speed * dt;
      if (d <= step + 4) {
        p.x = target.x;
        p.y = target.y;
        this.impact(p, target);
        continue;
      }
      p.heading = Math.atan2(dy, dx);
      p.vx = (dx / d) * p.speed;
      p.vy = (dy / d) * p.speed;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      keep.push(p);
    }
    this.projectiles = keep;
  }

  private impact(p: Projectile, target: Unit): void {
    const pay = p.payload;
    const color = IMPACT_COLOR[pay.visual] ?? "#eaf6ff";
    this.emit({
      t: "impact", x: p.x, y: p.y,
      scale: pay.crit ? 1.9 : 1, color,
    });
    if (pay.splash > 0) {
      this.emit({ t: "splash", x: p.x, y: p.y, radius: pay.splash, tier: pay.tier });
      for (const u of this.units) {
        if (u.dead) continue;
        if (Math.hypot(u.x - p.x, u.y - p.y) <= pay.splash) this.applyHit(u, pay, pay.damage);
      }
      return;
    }
    if (pay.chain) {
      const hit = new Set<number>([target.id]);
      const pts: Pt[] = [{ x: p.x, y: p.y }];
      this.applyHit(target, pay, pay.damage);
      let last = target;
      let dmg = pay.damage;
      for (let i = 0; i < pay.chain.leaps; i++) {
        let best: Unit | null = null;
        let bestD = Infinity;
        for (const u of this.units) {
          if (u.dead || hit.has(u.id)) continue;
          const d = Math.hypot(u.x - last.x, u.y - last.y);
          if (d <= pay.chain.leapRange && d < bestD) {
            best = u;
            bestD = d;
          }
        }
        if (!best) break;
        dmg *= pay.chain.falloff;
        hit.add(best.id);
        pts.push({ x: best.x, y: best.y });
        this.applyHit(best, pay, dmg);
        last = best;
      }
      if (pts.length > 1) this.emit({ t: "chain", tier: pay.tier, pts });
      return;
    }
    this.applyHit(target, pay, pay.damage);
  }

  private applyHit(u: Unit, pay: Payload, damage: number): void {
    if (u.dead) return;
    if (pay.slow) {
      // the strongest slow in effect wins; any fresh hit refreshes the duration
      const factor = 1 - pay.slow.amount;
      u.slowFactor = u.slowUntil > this.simTime ? Math.min(u.slowFactor, factor) : factor;
      u.slowUntil = this.simTime + pay.slow.duration;
      this.emit({ t: "slow", x: u.x, y: u.y });
    }
    if (pay.burn) {
      // the strongest burnDps wins; any fresh hit refreshes the duration
      const dps = damage * pay.burn.frac;
      const active = u.burnUntil > this.simTime;
      if (!active || dps >= u.burnDps) {
        u.burnDps = dps;
        u.burnSource = pay.sourceId;
      }
      u.burnUntil = this.simTime + pay.burn.duration;
      this.emit({ t: "burn", x: u.x, y: u.y });
    }
    this.damageUnit(u, damage, pay.sourceId, true);
  }

  private damageUnit(u: Unit, amount: number, sourceId: number, _direct: boolean): void {
    if (u.dead || amount <= 0) return;
    const src = this.byId(sourceId);
    if (u.invincible) {
      this.mazeRating += amount;
      if (src) src.damageDealt += amount;
      return;
    }
    const dealt = Math.min(u.hp, amount);
    u.hp -= amount;
    if (src) src.damageDealt += dealt;
    if (u.hp <= 0) {
      u.hp = 0;
      u.dead = true;
      this.waveUnitsResolved++;
      if (src) src.kills++;
      this.charge += UNITS[u.type].bounty;
      this.emit({ t: "death", x: u.x, y: u.y, big: u.type === "dynamo" || u.type === "slug" });
    }
  }

  private reapUnits(): void {
    if (this.units.some((u) => u.dead)) {
      const live = new Set<number>();
      for (const u of this.units) if (!u.dead) live.add(u.id);
      this.units = this.units.filter((u) => !u.dead);
      this.projectiles = this.projectiles.filter((p) => live.has(p.targetId));
    }
  }

  private checkPhaseEnd(): void {
    if (this.screen !== "playing") return;
    if (this.phase === "finale") {
      if (this.finaleDone || this.units.length === 0) {
        this.finaleDone = false;
        this.screen = "victory";
        this.phase = null;
        this.emit({ t: "victory" });
      }
      return;
    }
    if (this.phase !== "wave") return;
    if (this.spawnCursor < this.spawnQueue.length || this.units.length > 0) return;
    if (this.waveComposed) {
      this.charge += 8 + 2 * this.wave;
      this.emit({ t: "waveclear", wave: this.wave });
      if (this.wave >= this.totalWaves) {
        this.phase = "finale";
        this.finaleDone = false;
        this.spawnQueue = [];
        this.spawnCursor = 0;
        this.releaseUnit("overload");
        return;
      }
      this.stampsLeft = STAMPS_PER_LEVEL;
    }
    this.waveComposed = false;
    this.phase = "build";
    this.projectiles = [];
  }

  // ---------------------------------------------------------------- utilities

  structureAtPixel(x: number, y: number): Structure | null {
    for (let i = this.structures.length - 1; i >= 0; i--) {
      const s = this.structures[i];
      if (x >= s.cx - 20 && x < s.cx + 20 && y >= s.cy - 20 && y < s.cy + 20) return s;
    }
    return null;
  }

  select(id: number | null): void {
    this.selected = id;
    this.combineSet = [];
  }

  cycleTargeting(id: number): void {
    const s = this.byId(id);
    if (!s || !this.isFiring(s)) return;
    const order: Targeting[] = ["first", "last", "nearest", "strongest", "weakest"];
    s.targeting = order[(order.indexOf(s.targeting) + 1) % order.length];
  }

  toggleSpeed(): void {
    const order: (1 | 2 | 4 | 8)[] = [1, 2, 4, 8];
    this.speed = order[(order.indexOf(this.speed) + 1) % order.length];
  }
}

const SPRITE_FOR = new Set(["capacitor", "emitter", "discharge", "choke", "rectifier"]);

const IMPACT_COLOR: Record<string, string> = {
  capacitor: "#8fc4ff",
  coil: "#b98cff",
  emitter: "#7fe0c0",
  arcnode: "#ff9a46",
  discharge: "#ff5470",
  choke: "#66d9e8",
  rectifier: "#ff6b3d",
};

export { Tile };
