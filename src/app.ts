/**
 * The application shell: canvas fitting, the fixed-step frame loop, input routing,
 * and the bridge from simulation events to the produced particle effects and audio.
 */

import {
  BOARD_H, BOARD_W, BOARD_Y, C, DIFFICULTY_ORDER, MAP_ORDER, STAGE_H, STAGE_W, TICK,
  TILE, type Difficulty, type MapId, type UnitType,
} from "./core/data";
import { Game } from "./core/game";
import type { Ev } from "./core/events";
import { Fx } from "./fx";
import { Audio } from "./audio";
import { loadSprites, type Sprites } from "./assets";
import { drawBoard } from "./ui/board";
import { drawHud } from "./ui/hud";
import { drawMenus } from "./ui/menus";
import {
  comboCardRect, dmgRows, drawCombosOverlay, drawDebug, drawDmgOverlay,
} from "./ui/overlays";
import {
  R_COMBOS, R_DMGBOARD, R_MAZE, R_MUTE, R_PAUSE, R_REFINE, R_SPEED, R_STAMP,
  hasStatusBar, hit, menuButtons, panelButtons,
} from "./ui/layout";
import { text, withAlpha } from "./ui/theme";

/** Fire cue and bolt system per firing family. */
const BOLT_FOR: Record<string, string> = {
  capacitor: "arc_bolt",
  discharge: "arc_bolt_heavy",
  choke: "arc_bolt_choke",
  rectifier: "arc_bolt_rect",
  coil: "chain_link",
  emitter: "spark_spray",
  arcnode: "arc_bolt_gold",
};
const SOUND_FOR: Record<string, string> = {
  capacitor: "fire_capacitor",
  discharge: "fire_discharge",
  choke: "fire_choke",
  rectifier: "fire_rectifier",
  coil: "fire_coil",
  emitter: "fire_emitter",
  arcnode: "fire_arcnode",
};

export class App {
  readonly game = new Game();
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sprites: Sprites | null = null;
  private fx: Fx;
  private audio = new Audio();

  /** Logical-pixel -> device-pixel scale of the canvas backing store. */
  private renderScale = 1;
  private scale = 1;
  private originX = 0;
  private originY = 0;

  private acc = 0;
  private last = 0;
  private time = 0;
  private fps = 60;
  autoStep = true;

  // pointer / hover state
  private mouseX = -1;
  private mouseY = -1;
  private hover: string | null = null;
  private hoverStruct: number | null = null;
  private hoverUnit: UnitType | null = null;
  private hoverCombo: number | null = null;
  private hoverDmg: number | null = null;
  debugOverlay = false;
  /** Rolling per-section render timings, read by `__foundry.perf()`. */
  timings: Record<string, number> = {};
  /** Round-robin counter that thins repeat effects at high speed / under load. */
  private thin = 0;
  private pressFrame = 0;
  private pressTimer = 0;
  private keysDown = new Set<string>();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas 2D is unavailable");
    this.ctx = ctx;
    this.fx = new Fx(ctx);
    this.resize();
  }

  async boot(): Promise<void> {
    this.sprites = await loadSprites();
    this.game.reseedRandom();
    this.game.reset();
    this.installEvents();
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  // ------------------------------------------------------------------ fitting

  resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    // the whole 1280x720 stage is always visible, fitted and centred
    this.scale = Math.min(vw / STAGE_W, vh / STAGE_H);
    const w = Math.floor(STAGE_W * this.scale);
    const h = Math.floor(STAGE_H * this.scale);
    this.originX = Math.floor((vw - w) / 2);
    this.originY = Math.floor((vh - h) / 2);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.canvas.style.left = `${this.originX}px`;
    this.canvas.style.top = `${this.originY}px`;
    // render at the display's real resolution (capped), so the chrome stays crisp
    // while the produced pixel art is still sampled nearest-neighbour
    const backing = Math.min(3840, Math.max(STAGE_W, Math.round(w * dpr)));
    this.renderScale = backing / STAGE_W;
    this.canvas.width = backing;
    this.canvas.height = Math.round(STAGE_H * this.renderScale);
    this.ctx.imageSmoothingEnabled = false;
  }

  /** Convert a client-space point to logical stage pixels. */
  toStage(cx: number, cy: number): [number, number] {
    return [(cx - this.originX) / this.scale, (cy - this.originY) / this.scale];
  }

  // -------------------------------------------------------------- the frame

  private frame = (ts: number): void => {
    const raw = (ts - this.last) / 1000;
    this.last = ts;
    const dt = Math.min(0.1, Math.max(0, raw));
    this.fps = this.fps * 0.9 + (1 / Math.max(1e-3, raw)) * 0.1;
    this.time += dt;

    if (this.autoStep) {
      this.acc += dt * this.game.speed;
      let budget = 64;
      while (this.acc >= TICK && budget-- > 0) {
        this.game.tick();
        this.acc -= TICK;
      }
      if (budget <= 0) this.acc = 0;
    }

    this.drain();
    this.render(dt);
    requestAnimationFrame(this.frame);
  };

  /** Advance exactly `n` fixed ticks (the driver clock of specs/instrumentation.md). */
  step(n: number): void {
    for (let i = 0; i < n; i++) this.game.tick();
    this.drain();
  }

  // --------------------------------------------------- events -> effects/audio

  private drain(): void {
    const g = this.game;
    for (const e of g.events) this.handle(e);
    g.events.length = 0;
  }

  /**
   * Whether a repeatable effect should be spawned this time. Effects play in real
   * time while the simulation runs up to 8x faster, so at high speed the yard would
   * otherwise drown in overlapping bursts nobody can read; the same budget also
   * keeps a very dense wave from starving the frame.
   */
  private allowFx(): boolean {
    const g = this.game;
    const load = this.fx.particles;
    let every = g.speed >= 8 ? 4 : g.speed >= 4 ? 2 : 1;
    if (load > 800) every *= 3;
    else if (load > 480) every *= 2;
    if (every <= 1) return true;
    this.thin = (this.thin + 1) % every;
    return this.thin === 0;
  }

  private handle(e: Ev): void {
    const fx = this.fx;
    const a = this.audio;
    switch (e.t) {
      case "stamp":
        fx.point("build_spark", e.x, e.y, { intensity: 1 });
        a.play("stamp_clunk");
        this.pressTimer = 0.34;
        break;
      case "settle":
        a.play("rock_settle");
        break;
      case "combine":
        fx.point("combine_flash", e.x, e.y, { intensity: e.combo ? 1.5 : 1, scale: e.combo ? 1.25 : 1 });
        a.play("combine_chime", e.combo ? 1 : 0.8);
        break;
      case "fire": {
        a.play(SOUND_FOR[e.type] ?? "fire_capacitor");
        if (!this.allowFx()) break;
        const sys = BOLT_FOR[e.type] ?? "arc_bolt";
        const k = 0.55 + e.tier * 0.24;
        fx.line(sys, e.x, e.y, e.tx, e.ty, { intensity: k, scale: 0.75 + e.tier * 0.12 });
        if (this.game.speed === 1 && this.fx.particles < 420) {
          fx.point("muzzle_glow", e.x, e.y, {
            intensity: 0.5 + e.tier * 0.2, scale: 0.6 + e.tier * 0.15,
          });
        }
        break;
      }
      case "chain": {
        if (!this.allowFx()) break;
        const k = 0.5 + e.tier * 0.22;
        for (let i = 0; i < e.pts.length - 1; i++) {
          const dim = Math.pow(0.78, i);
          fx.line("chain_link", e.pts[i].x, e.pts[i].y, e.pts[i + 1].x, e.pts[i + 1].y, {
            intensity: k * dim, scale: (0.8 + e.tier * 0.1) * dim,
          });
        }
        break;
      }
      case "impact":
        if (e.scale > 1 || this.allowFx()) {
          fx.point("impact_burst", e.x, e.y, { intensity: e.scale, scale: e.scale });
        }
        break;
      case "splash":
        fx.point("discharge_ring", e.x, e.y, {
          intensity: 0.7 + e.tier * 0.16, scale: e.radius / 52,
        });
        break;
      case "slow":
        a.play("slow_hum");
        if (this.allowFx()) fx.point("slow_snap", e.x, e.y, { intensity: 0.8 });
        break;
      case "burn":
        a.play("burn_sizzle");
        if (this.allowFx()) fx.point("burn_flare", e.x, e.y, { intensity: 0.8 });
        break;
      case "death":
        fx.point(e.big ? "death_burst_big" : "death_burst", e.x, e.y, {
          intensity: e.big ? 1 : 0.9,
        });
        a.play(e.big ? "death_big" : "kill_pop");
        break;
      case "leak":
        fx.point("leak_alarm", e.x, e.y, { intensity: 1 });
        a.play("leak_alarm");
        break;
      case "wavestart":
        a.play("wave_start");
        break;
      case "waveclear":
        a.play("combine_chime", 0.4, 1.35);
        break;
      case "refine":
        a.play("combine_chime", 0.55, 1.2);
        break;
      case "comboupgrade":
        a.play("combine_chime", 0.7, 0.9);
        break;
      case "victory":
        this.audio.duckMusic(0.12);
        a.play("victory");
        break;
      case "overload":
        this.audio.duckMusic(0.1);
        a.play("overload_end");
        break;
      case "deny":
        a.play("ui_deny");
        break;
      case "click":
        a.play("ui_click");
        break;
    }
  }

  // ----------------------------------------------------------------- rendering

  private render(dt: number): void {
    const ctx = this.ctx;
    const g = this.game;
    const sp = this.sprites;
    ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = C.void;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    if (!sp) {
      text(ctx, "LOADING…", STAGE_W / 2, STAGE_H / 2, {
        size: 18, color: C.text2, align: "center", tracking: 4,
      });
      return;
    }

    this.pressTimer = Math.max(0, this.pressTimer - dt);
    this.pressFrame = this.pressTimer > 0
      ? Math.min(5, Math.floor((1 - this.pressTimer / 0.34) * 6))
      : 0;

    const T = (k: string, fn: () => void) => {
      const t0 = performance.now();
      fn();
      this.timings[k] = (this.timings[k] ?? 0) * 0.9 + (performance.now() - t0) * 0.1;
    };
    const onBoard = hasStatusBar(g);
    if (onBoard) {
      const alpha = this.autoStep && !g.paused ? Math.min(1, this.acc / TICK) : 1;
      T("board", () => drawBoard(ctx, g, sp, {
        hoverStruct: this.hoverStruct,
        spotlight: this.hoverDmg,
        showPath: this.hover === "maze",
        time: this.time,
        alpha,
        scale: this.renderScale,
      }));
      T("fx", () => {
        this.updateSustained();
        this.fx.update(dt);
      });
      ctx.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
      ctx.imageSmoothingEnabled = false;
      T("hud", () => drawHud(ctx, g, sp, {
        time: this.time,
        hover: this.hover,
        hoverUnit: this.hoverUnit,
        pressFrame: this.pressFrame,
        fx: { count: this.fx.count, particles: this.fx.particles },
      }));
      if (g.paused && g.screen === "playing") this.drawPausedRead(ctx);
      if (g.overlays.dmgBoard) drawDmgOverlay(ctx, g, sp, this.hoverDmg);
      if (g.overlays.combos) drawCombosOverlay(ctx, g, sp, this.hoverCombo);
    } else {
      this.fx.clear();
    }

    drawMenus(ctx, g, { time: this.time, hoverAction: this.hover?.startsWith("menu:") ? this.hover.slice(5) : null });

    if (this.debugOverlay) {
      drawDebug(ctx, g, {
        fps: this.fps,
        fxCount: this.fx.count,
        particles: this.fx.particles,
        autoStep: this.autoStep,
      });
    }
  }

  private drawPausedRead(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.fillStyle = withAlpha(C.void, 0.28);
    ctx.fillRect(0, BOARD_Y, BOARD_W, BOARD_H);
    ctx.restore();
    text(ctx, "PAUSED", BOARD_W / 2, BOARD_Y + BOARD_H / 2, {
      size: 40, color: withAlpha(C.charge, 0.9), align: "center", baseline: "middle",
      weight: 700, tracking: 12,
    });
    text(ctx, "SPACE OR THE STATUS-BAR CONTROL RESUMES", BOARD_W / 2, BOARD_Y + BOARD_H / 2 + 34, {
      size: 10, color: C.text2, align: "center", tracking: 2,
    });
  }

  /** Keep one looping aura pulse per aura tower, plus the vent and sink ambience. */
  private updateSustained(): void {
    const g = this.game;
    const keys = new Set<string>();
    if (g.mapDef) {
      const m = g.mapDef;
      const ex = m.entry[0] * TILE + TILE / 2;
      const ey = BOARD_Y + m.entry[1] * TILE + TILE / 2;
      const cx = m.collector[0] * TILE + TILE / 2;
      const cy = BOARD_Y + m.collector[1] * TILE + TILE / 2;
      this.fx.sustain("vent", "vent_ambience", ex, ey, { intensity: 0.8 });
      this.fx.sustain("sink", "sink_ambience", cx, cy, { intensity: 0.8 });
      keys.add("vent");
      keys.add("sink");
    }
    let n = 0;
    for (const s of g.structures) {
      if (s.kind !== "component" && s.kind !== "combo") continue;
      const a = g.auraOf(s);
      if (!a) continue;
      if (n++ >= 8) break;
      const key = `aura:${s.id}`;
      this.fx.sustain(key, "aura_pulse", s.cx, s.cy, {
        intensity: 0.7, scale: a.radius / 100,
      });
      keys.add(key);
    }
    this.fx.retain(keys);
  }

  // -------------------------------------------------------------------- input

  private installEvents(): void {
    window.addEventListener("resize", () => this.resize());
    const cv = this.canvas;
    cv.addEventListener("mousemove", (e) => {
      const [x, y] = this.toStage(e.clientX, e.clientY);
      this.pointerMove(x, y);
    });
    cv.addEventListener("mouseleave", () => {
      this.mouseX = -1;
      this.mouseY = -1;
      this.hover = null;
      this.hoverStruct = null;
      this.hoverCombo = null;
      this.hoverDmg = null;
    });
    cv.addEventListener("mousedown", (e) => {
      void this.audio.unlock();
      const [x, y] = this.toStage(e.clientX, e.clientY);
      if (e.button === 2) this.rightClick(x, y);
      else if (e.shiftKey) this.shiftClick(x, y);
      else this.click(x, y);
    });
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    window.addEventListener("keydown", (e) => {
      void this.audio.unlock();
      if (this.keyDown(e.code)) e.preventDefault();
    });
    window.addEventListener("keyup", (e) => this.keyUp(e.code));
    window.addEventListener("blur", () => this.keysDown.clear());
  }

  pointerMove(x: number, y: number): void {
    this.mouseX = x;
    this.mouseY = y;
    const g = this.game;
    this.hover = null;
    this.hoverStruct = null;
    this.hoverUnit = null;
    this.hoverCombo = null;
    this.hoverDmg = null;

    if (g.screen === "playing" || g.screen === "paused") {
      if (g.overlays.combos) {
        for (let i = 0; i < 12; i++) {
          if (hit(comboCardRect(i), x, y)) this.hoverCombo = i;
        }
      }
      if (g.overlays.dmgBoard) {
        for (const r of dmgRows(g)) if (hit(r.rect, x, y)) this.hoverDmg = r.id;
      }
      if (hit(R_MAZE, x, y)) this.hover = "maze";
      else if (hit(R_COMBOS, x, y)) this.hover = "combos";
      else if (hit(R_DMGBOARD, x, y)) this.hover = "dmgboard";
      else if (hit(R_SPEED, x, y)) this.hover = "speed";
      else if (hit(R_PAUSE, x, y)) this.hover = "pause";
      else if (hit(R_MUTE, x, y)) this.hover = "mute";
      else if (hit(R_REFINE, x, y)) this.hover = "refine";
      else if (hit(R_STAMP, x, y)) this.hover = "stamp";
      else {
        for (const b of panelButtons(g)) {
          if (hit(b, x, y)) this.hover = `panel:${b.action}:${b.data ?? ""}`;
        }
      }
      if (!this.hover && !g.selected && !g.held?.active) {
        this.hoverUnit = this.hitPreviewUnit(x, y);
      }
      if (g.held?.active) {
        const [col, row] = this.snap(x, y);
        g.held.col = col;
        g.held.row = row;
        g.held.legal = g.placementLegality(col, row).legal;
      } else if (this.onBoard(x, y)) {
        this.hoverStruct = g.structureAtPixel(x, y)?.id ?? null;
      }
    } else {
      for (const b of menuButtons(g)) {
        if (hit(b, x, y)) this.hover = `menu:${b.action}`;
      }
    }
  }

  private hitPreviewUnit(x: number, y: number): UnitType | null {
    const g = this.game;
    if (g.screen !== "playing" && g.screen !== "paused") return null;
    if (x < 1012 || x > 1268) return null;
    const next = g.phase === "build" ? g.wave + 1 : g.wave;
    const comp = g.previewWave(next);
    const order: UnitType[] = ["mote", "spark", "cluster", "slug", "filament", "dynamo"];
    comp.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
    for (let i = 0; i < comp.length; i++) {
      const ry = 232 + 30 + i * 20;
      if (y >= ry - 2 && y < ry + 18) return comp[i].type;
    }
    return null;
  }

  private onBoard(x: number, y: number): boolean {
    return x >= 0 && x < BOARD_W && y >= BOARD_Y && y < BOARD_Y + BOARD_H;
  }

  private snap(x: number, y: number): [number, number] {
    const col = Math.max(0, Math.min(48, Math.round((x - TILE) / TILE)));
    const row = Math.max(0, Math.min(31, Math.round((y - BOARD_Y - TILE) / TILE)));
    return [col, row];
  }

  click(x: number, y: number): void {
    const g = this.game;
    // the status bar is live wherever it is drawn, including behind an end dialog
    if (hasStatusBar(g)) {
      if (hit(R_SPEED, x, y)) { g.toggleSpeed(); g.emit({ t: "click" }); return; }
      if (hit(R_MUTE, x, y)) { this.toggleMute(); return; }
      if (hit(R_PAUSE, x, y) && g.screen === "playing") { this.togglePause(); return; }
    }
    if (g.screen !== "playing" && g.screen !== "paused") {
      for (const b of menuButtons(g)) {
        if (!b.disabled && hit(b, x, y)) {
          this.menuAction(b.action);
          return;
        }
      }
      return;
    }
    if (g.screen === "paused") {
      for (const b of menuButtons(g)) {
        if (!b.disabled && hit(b, x, y)) {
          this.menuAction(b.action);
          return;
        }
      }
      return;
    }

    if (g.overlays.combos) {
      // the recipe book is read-only; a click anywhere else closes it
      if (!hit({ x: 36, y: 72, w: 936, h: 636 }, x, y)) {
        g.overlays.combos = false;
        g.emit({ t: "click" });
      }
      if (hit(R_COMBOS, x, y)) g.overlays.combos = false;
      return;
    }

    if (hit(R_COMBOS, x, y)) { g.overlays.combos = !g.overlays.combos; g.emit({ t: "click" }); return; }
    if (hit(R_DMGBOARD, x, y)) { g.overlays.dmgBoard = !g.overlays.dmgBoard; g.emit({ t: "click" }); return; }
    if (hit(R_REFINE, x, y)) { this.doRefine(); return; }
    if (hit(R_STAMP, x, y)) { this.doStamp(); return; }

    for (const b of panelButtons(g)) {
      if (!hit(b, x, y)) continue;
      if (b.disabled) { g.emit({ t: "deny" }); return; }
      this.panelAction(b.action, b.data);
      return;
    }

    // the damage board is a read-only overlay: clicks on it never reach the yard
    if (g.overlays.dmgBoard && hit({ x: 300, y: 88, w: 400, h: 560 }, x, y)) return;

    if (this.onBoard(x, y)) {
      if (g.held?.active) {
        const [col, row] = this.snap(x, y);
        const placed = g.placeRock(col, row);
        if (!placed) {
          g.emit({ t: "deny" });
          return;
        }
        g.select(placed.id);
        if (g.stampsLeft > 0) {
          g.held = { active: true, col, row, legal: g.placementLegality(col, row).legal };
          g.select(placed.id);
        } else {
          g.held = null;
        }
        return;
      }
      const s = g.structureAtPixel(x, y);
      g.select(s ? s.id : null);
      if (s) g.emit({ t: "click" });
    }
  }

  shiftClick(x: number, y: number): void {
    const g = this.game;
    if (!this.onBoard(x, y) || g.held?.active) return this.click(x, y);
    const s = g.structureAtPixel(x, y);
    if (!s) return;
    if (g.selected === null) g.select(s.id);
    else g.toggleCombineMember(s.id);
    g.emit({ t: "click" });
  }

  rightClick(x: number, y: number): void {
    void x;
    void y;
    const g = this.game;
    if (g.held?.active) {
      g.held = null;
      g.emit({ t: "click" });
      return;
    }
    g.select(null);
  }

  // ------------------------------------------------------------------ actions

  private doStamp(): void {
    const g = this.game;
    if (g.phase !== "build" || g.stampsLeft <= 0) {
      g.emit({ t: "deny" });
      return;
    }
    const [col, row] = this.snap(
      this.mouseX >= 0 ? this.mouseX : BOARD_W / 2,
      this.mouseY >= BOARD_Y ? this.mouseY : BOARD_Y + BOARD_H / 2,
    );
    g.held = { active: true, col, row, legal: g.placementLegality(col, row).legal };
    g.select(null);
    g.emit({ t: "click" });
    this.pressTimer = 0.34;
  }

  private doRefine(): void {
    const g = this.game;
    if (!g.upgradeQuality()) g.emit({ t: "deny" });
  }

  panelAction(action: string, data?: string): void {
    const g = this.game;
    const id = g.selected;
    if (id === null) return;
    switch (action) {
      case "keep": if (!g.keep(id)) g.emit({ t: "deny" }); break;
      case "downgrade": if (!g.downgrade(id)) g.emit({ t: "deny" }); break;
      case "combine": if (!g.combine(id)) g.emit({ t: "deny" }); break;
      case "comborecipe": if (!g.combine(id, data)) g.emit({ t: "deny" }); break;
      case "comboupgrade": if (!g.upgradeCombo(id)) g.emit({ t: "deny" }); break;
      case "targeting": g.cycleTargeting(id); g.emit({ t: "click" }); break;
      case "remove": if (!g.dismantle(id)) g.emit({ t: "deny" }); break;
    }
  }

  menuAction(action: string): void {
    const g = this.game;
    g.emit({ t: "click" });
    switch (action) {
      case "salvage": g.screen = "mapselect"; g.menuIndex = 0; break;
      case "howto": g.screen = "howto"; g.menuIndex = 0; break;
      case "back":
        if (g.screen === "mapselect") g.screen = "title";
        else if (g.screen === "difficultyselect") g.screen = "mapselect";
        else g.screen = "title";
        g.menuIndex = 0;
        break;
      case "resume": g.screen = "playing"; g.paused = false; break;
      case "restart":
      case "again":
        if (g.mapId && g.difficulty) {
          this.fx.clear();
          g.reseedRandom();
          g.startRun(g.mapId, g.difficulty);
          this.audio.duckMusic(0.42);
        }
        break;
      case "quit":
      case "menu":
        g.reseedRandom();
        g.reset();
        this.fx.clear();
        this.audio.duckMusic(0.42);
        break;
      default:
        if (action.startsWith("map-")) {
          this.pendingMap = action.slice(4) as MapId;
          g.screen = "difficultyselect";
          g.menuIndex = 1;
        } else if (action.startsWith("difficulty-")) {
          const d = action.slice(11) as Difficulty;
          this.fx.clear();
          g.reseedRandom();
          g.startRun(this.pendingMap ?? "substation", d);
          this.audio.duckMusic(0.42);
        }
    }
  }

  private pendingMap: MapId | null = null;

  togglePause(): void {
    const g = this.game;
    if (g.screen !== "playing") return;
    g.paused = !g.paused;
    g.emit({ t: "click" });
  }

  toggleMute(): void {
    const g = this.game;
    g.muted = !g.muted;
    this.audio.setMuted(g.muted);
    if (!g.muted) g.emit({ t: "click" });
  }

  // ------------------------------------------------------------------ keyboard

  keyUp(code: string): void {
    this.keysDown.delete(code);
  }

  keyDown(code: string): boolean {
    const g = this.game;
    // a held key never auto-repeats an action meant to fire once per press
    if (this.keysDown.has(code)) return true;
    this.keysDown.add(code);
    if (code === "Backquote") {
      this.debugOverlay = !this.debugOverlay;
      return true;
    }
    if (g.screen !== "playing" && g.screen !== "paused") return this.menuKey(code);

    const sel = g.selected;
    switch (code) {
      case "KeyB": this.doStamp(); return true;
      case "KeyK": if (sel !== null) this.panelAction("keep"); return true;
      case "KeyG": if (sel !== null) this.panelAction("downgrade"); return true;
      case "KeyC": if (sel !== null) this.panelAction("combine"); return true;
      case "KeyU":
        if (sel !== null && g.byId(sel)?.kind === "combo") this.panelAction("comboupgrade");
        else this.doRefine();
        return true;
      case "KeyT": if (sel !== null) this.panelAction("targeting"); return true;
      case "KeyX":
      case "Delete":
      case "Backspace": if (sel !== null) this.panelAction("remove"); return true;
      case "KeyF": g.toggleSpeed(); g.emit({ t: "click" }); return true;
      case "KeyV": g.overlays.combos = !g.overlays.combos; g.emit({ t: "click" }); return true;
      case "KeyL": g.overlays.dmgBoard = !g.overlays.dmgBoard; g.emit({ t: "click" }); return true;
      case "KeyM": this.toggleMute(); return true;
      case "Space":
        if (g.screen === "playing" && g.phase !== "build") this.togglePause();
        return true;
      case "Escape":
        if (g.held?.active) { g.held = null; return true; }
        if (g.overlays.combos || g.overlays.dmgBoard) {
          g.overlays.combos = false;
          g.overlays.dmgBoard = false;
          return true;
        }
        if (g.selected !== null) { g.select(null); return true; }
        if (g.screen === "playing") { g.screen = "paused"; g.menuIndex = 0; }
        else if (g.screen === "paused") { g.screen = "playing"; }
        return true;
    }
    return false;
  }

  private menuKey(code: string): boolean {
    const g = this.game;
    const btns = menuButtons(g);
    if (!btns.length) return false;
    switch (code) {
      case "ArrowUp":
      case "KeyW":
      case "ArrowLeft":
      case "KeyA":
        g.menuIndex = (g.menuIndex - 1 + btns.length) % btns.length;
        g.emit({ t: "click" });
        return true;
      case "ArrowDown":
      case "KeyS":
      case "ArrowRight":
      case "KeyD":
        g.menuIndex = (g.menuIndex + 1) % btns.length;
        g.emit({ t: "click" });
        return true;
      case "Enter":
      case "Space":
        this.menuAction(btns[Math.min(g.menuIndex, btns.length - 1)].action);
        return true;
      case "Escape":
        if (g.screen === "mapselect") this.menuAction("back");
        else if (g.screen === "difficultyselect") this.menuAction("back");
        else if (g.screen === "howto") this.menuAction("back");
        else if (g.screen === "paused") this.menuAction("resume");
        return true;
    }
    return false;
  }

  // --------------------------------------------------------------- for __foundry

  get audioApi(): Audio {
    return this.audio;
  }
  get fxApi(): Fx {
    return this.fx;
  }
  clearFx(): void {
    this.fx.clear();
  }
  setPendingMap(m: MapId | null): void {
    this.pendingMap = m;
  }
  get maps(): readonly MapId[] {
    return MAP_ORDER;
  }
  get difficulties(): readonly Difficulty[] {
    return DIFFICULTY_ORDER;
  }
}
