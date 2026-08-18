/**
 * `window.__foundry` — the debugging and automation surface of
 * `specs/instrumentation.md`. It is inert during normal play: nothing here runs until
 * a caller invokes it. Control operations arrange the world through the same systems
 * normal play uses; the observed result always comes from stepping the real
 * simulation forward.
 */

import type { App } from "./app";
import {
  COMBO_BY_ID, MAPS, type CompType, type Difficulty, type MapId, type Targeting,
  type UnitType,
} from "./core/data";
import type { Structure, Unit } from "./core/game";
import { menuButtons, panelButtons, statusControls } from "./ui/layout";

function requireTicks(n: unknown): number {
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0) {
    throw new TypeError(
      `__foundry.step(ticks): ticks must be a non-negative integer, got ${String(n)}`,
    );
  }
  return n;
}

export function installFoundry(app: App): void {
  const g = app.game;

  const towerSnapshot = (s: Structure) => {
    const firing = g.isFiring(s);
    const aura = g.auraOf(s);
    return {
      id: s.id,
      kind: s.kind,
      type: s.kind === "combo" ? s.comboId : s.type,
      quality: s.kind === "combo" || s.kind === "blocker" ? null : s.quality,
      level: s.kind === "combo" ? s.level : null,
      col: s.col,
      row: s.row,
      cx: s.cx,
      cy: s.cy,
      range: s.kind === "blocker" ? 0 : Math.round(g.rangeOf(s) * 100) / 100,
      damage: s.kind === "blocker" ? 0 : g.damageOf(s),
      fireRate: s.kind === "blocker" ? 0 : g.rateOf(s),
      targeting: firing ? s.targeting : null,
      heading: s.heading,
      firing: s.fireAnim > 0,
      kills: s.kills,
      damageDealt: Math.round(s.damageDealt * 100) / 100,
      auraRadius: aura ? aura.radius : 0,
      auraBonus: aura ? aura.bonus : 0,
      abilities: s.kind === "blocker" ? [] : g.abilitiesOf(s).map((a) => a.kind),
    };
  };

  const unitSnapshot = (u: Unit) => ({
    id: u.id,
    type: u.type,
    x: Math.round(u.x * 100) / 100,
    y: Math.round(u.y * 100) / 100,
    hp: Math.round(u.hp * 100) / 100,
    maxHp: Math.round(u.maxHp * 100) / 100,
    speed: Math.round(u.baseSpeed * u.slowFactor * 100) / 100,
    baseSpeed: u.baseSpeed,
    flying: u.flying,
    waypointIndex: u.wpIndex,
    progress: Math.round(g.progressOf(u) * 100) / 100,
    slowFactor: u.slowFactor,
    slowUntil: Math.round(u.slowUntil * 1000) / 1000,
    burnDps: Math.round(u.burnDps * 100) / 100,
    burnUntil: Math.round(u.burnUntil * 1000) / 1000,
    invincible: u.invincible,
  });

  const api = {
    version: 2,

    // ------------------------------------------------------------------ core
    reset(options?: { seed?: number }) {
      app.autoStep = false;
      app.clearFx();
      g.reset(options?.seed);
    },
    step(ticks: number) {
      const n = requireTicks(ticks);
      app.autoStep = false;
      app.step(n);
    },
    setAutoStep(enabled: boolean) {
      app.autoStep = !!enabled;
    },
    snapshot() {
      const m = g.mapDef;
      return {
        version: 2,
        screen: g.screen,
        phase: g.phase,
        paused: g.paused,
        map: g.mapId,
        difficulty: g.difficulty,
        wave: g.wave,
        totalWaves: g.totalWaves,
        waveActive: g.waveActive,
        charge: Math.round(g.charge * 100) / 100,
        integrity: g.integrity,
        refinement: g.refinement,
        qualityOdds: g.qualityOdds.slice(),
        stampsLeft: g.stampsLeft,
        speed: g.speed,
        muted: g.muted,
        mazeLength: Math.round(g.mazeLength * 1000) / 1000,
        mazeRating: Math.round(g.mazeRating * 100) / 100,
        selected: g.selected,
        combineSet: g.combineSet.slice(),
        overlays: { combos: g.overlays.combos, dmgBoard: g.overlays.dmgBoard },
        held: g.held
          ? { active: g.held.active, col: g.held.col, row: g.held.row, legal: g.held.legal }
          : null,
        entry: m ? { col: m.entry[0], row: m.entry[1] } : { col: 0, row: 0 },
        collector: m ? { col: m.collector[0], row: m.collector[1] } : { col: 0, row: 0 },
        waypoints: m
          ? m.waypoints.map(([col, row], i) => ({ index: i + 1, col, row }))
          : [],
        units: g.units.map(unitSnapshot),
        towers: g.structures.map(towerSnapshot),
        projectiles: g.projectiles.map((p) => ({
          id: p.id,
          x: Math.round(p.x * 100) / 100,
          y: Math.round(p.y * 100) / 100,
          vx: Math.round(p.vx * 100) / 100,
          vy: Math.round(p.vy * 100) / 100,
          type: p.payload.visual,
          heading: p.heading,
          damage: p.payload.damage,
          targetId: p.targetId,
        })),
        simTime: Math.round(g.simTime * 1000) / 1000,
      };
    },
    panelButtons() {
      return panelButtons(g).map((b) => ({
        action: b.action,
        label: b.label,
        x: b.x, y: b.y, w: b.w, h: b.h,
        disabled: b.disabled,
      }));
    },
    menuButtons() {
      return menuButtons(g).map((b) => ({
        action: b.action,
        label: b.label,
        x: b.x, y: b.y, w: b.w, h: b.h,
        disabled: b.disabled,
      }));
    },
    statusControls() {
      return statusControls(g).map((c) => ({
        action: c.action,
        label: c.label,
        x: c.x, y: c.y, w: c.w, h: c.h,
        state: c.state,
      }));
    },

    // --------------------------------------------------------------- run setup
    startRun(options?: { map?: MapId; difficulty?: Difficulty }) {
      const map = options?.map ?? "substation";
      const difficulty = options?.difficulty ?? "medium";
      if (!MAPS[map]) throw new TypeError(`__foundry.startRun: unknown map ${map}`);
      app.clearFx();
      app.setPendingMap(map);
      g.startRun(map, difficulty);
    },
    setCharge(amount: number) {
      g.charge = Math.max(0, Number(amount) || 0);
    },
    setIntegrity(amount: number) {
      g.integrity = Number(amount) || 0;
      if (g.integrity <= 0 && g.screen === "playing") {
        g.integrity = 0;
        g.screen = "overload";
        g.emit({ t: "overload" });
      }
    },
    setRefinement(level: number) {
      g.refinement = Math.max(0, Math.min(8, Math.round(Number(level) || 0)));
    },
    setWave(n: number) {
      g.wave = Math.max(0, Math.round(Number(n) || 0));
    },

    // --------------------------------------------------------------- building
    setNextRoll(type: CompType | null, quality?: number) {
      g.armNextRoll(type, quality);
    },
    placeRock(col: number, row: number) {
      const s = g.placeRock(Math.round(col), Math.round(row));
      return s ? s.id : null;
    },
    select(id: number | null) {
      g.select(id === null || id === undefined ? null : Math.round(id));
    },
    setCombineSet(ids: number[]) {
      g.setCombineSet(Array.isArray(ids) ? ids.map((n) => Math.round(n)) : []);
    },
    keep(id: number) {
      return g.keep(Math.round(id));
    },
    downgrade(id: number) {
      return g.downgrade(Math.round(id));
    },
    combine(initiatorId: number, recipeId?: string) {
      return g.combine(Math.round(initiatorId), recipeId);
    },
    dismantle(id: number) {
      return g.dismantle(Math.round(id));
    },
    setTargeting(id: number, priority: Targeting) {
      return g.setTargeting(Math.round(id), priority);
    },
    upgradeQuality() {
      return g.upgradeQuality();
    },
    upgradeCombo(id: number) {
      return g.upgradeCombo(Math.round(id));
    },

    // ------------------------------------------------------------ the Load
    spawnUnit(type: UnitType, options?: { count?: number; wave?: number }) {
      const units = g.spawnUnit(type, options?.count ?? 1, options?.wave);
      return units.map((u) => u.id);
    },
    setUnitHp(id: number, hp: number) {
      g.setUnitHp(Math.round(id), Number(hp));
    },

    // ------------------------------------------------------------ raw input
    keyDown(code: string) {
      app.keyDown(code);
    },
    keyUp(code: string) {
      app.keyUp(code);
    },
    press(code: string) {
      app.keyDown(code);
      app.keyUp(code);
    },
    pointerMove(x: number, y: number) {
      app.pointerMove(Number(x), Number(y));
    },
    click(x: number, y: number) {
      void app.audioApi.unlock();
      app.click(Number(x), Number(y));
    },
    rightClick(x: number, y: number) {
      app.rightClick(Number(x), Number(y));
    },
    shiftClick(x: number, y: number) {
      app.shiftClick(Number(x), Number(y));
    },

    /** Live render/effect counters — a diagnostic read beyond the required surface. */
    perf() {
      return {
        fxInstances: app.fxApi.count,
        particles: app.fxApi.particles,
        autoStep: app.autoStep,
        timings: app.timings,
      };
    },

    // ---------------------------------------------------- convenience readouts
    comboDefs() {
      return Object.values(COMBO_BY_ID).map((c) => ({
        id: c.id,
        name: c.name,
        recipe: c.recipe.map((r) => ({ type: r.type, tier: r.tier })),
        range: c.range,
        rate: c.rate,
        damage: c.damage,
        abilities: c.abilities.map((a) => a.kind),
      }));
    },
  };

  (window as unknown as { __foundry: typeof api }).__foundry = api;
}
