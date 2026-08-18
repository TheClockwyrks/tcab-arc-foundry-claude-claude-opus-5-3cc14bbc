/**
 * The electrical effects layer.
 *
 * Every arc, spark shower, chain-lightning leap and discharge is one of the
 * `particle-2d` systems under `assets/fx/`, played live through
 * `@test-cabinet/particle-runtime`'s canvas binding. A system is authored around its
 * own origin (or, for the bolts, along a canonical +x axis); spawning an instance
 * places that authored system at the event: translated to a point, or laid from a
 * firing head to its target, with its emission scaled by the firing component's
 * quality tier so the ladder reads in the effects too (`specs/assets.md`).
 */

import { ParticleCanvasPlayer } from "@test-cabinet/particle-runtime/canvas";
import type { Emitter, ParticleSystem, Vec3 } from "@test-cabinet/particle-runtime";
import { STAGE_H, STAGE_W } from "./core/data";
import { systems } from "./assets";

/** The authored axis every line-shaped system is drawn along. */
const AXIS_FROM = 10;
const AXIS_TO = 190;
const AXIS_Y = 30;

export interface SpawnOpts {
  /** Multiplies emission counts / rates — how hot the effect burns. */
  intensity?: number;
  /** Multiplies particle size. */
  scale?: number;
  /** Overrides every colour gradient's stops (used to tint a shared system). */
  seed?: number;
}

interface Instance {
  player: ParticleCanvasPlayer;
  clock: number;
  duration: number;
  loop: boolean;
  key: string | null;
  dead: boolean;
}

const MAX_INSTANCES = 96;

export class Fx {
  private ctx: CanvasRenderingContext2D;
  private live: Instance[] = [];
  private keyed = new Map<string, Instance>();
  private seedCounter = 1;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  get count(): number {
    return this.live.length;
  }

  /** Total live particles across every instance — the debug overlay reads this. */
  get particles(): number {
    let n = 0;
    for (const i of this.live) n += i.player.simulator.liveCount;
    return n;
  }

  clear(): void {
    this.live.length = 0;
    this.keyed.clear();
  }

  /** Place a system centred on a stage point. */
  point(name: string, x: number, y: number, opts: SpawnOpts = {}): void {
    const sys = systems[name];
    if (!sys) return;
    const cx = sys.field.width / 2;
    const cy = sys.field.height / 2;
    const fx = x;
    const fy = STAGE_H - y;
    this.add(name, this.transform(sys, opts, (e) => [
      fx + (e.position[0] - cx),
      fy + (e.position[1] - cy),
      0,
    ]), opts);
  }

  /** Lay a line-shaped system from `(x0,y0)` to `(x1,y1)` on the stage. */
  line(
    name: string,
    x0: number, y0: number,
    x1: number, y1: number,
    opts: SpawnOpts = {},
  ): void {
    const sys = systems[name];
    if (!sys) return;
    const ax = x0;
    const ay = STAGE_H - y0;
    const bx = x1;
    const by = STAGE_H - y1;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;
    const span = AXIS_TO - AXIS_FROM;
    const built = this.transform(
      sys,
      opts,
      (e) => {
        const u = (e.position[0] - AXIS_FROM) / span;
        const v = e.position[1] - AXIS_Y;
        return [ax + ux * len * u + px * v, ay + uy * len * u + py * v, 0];
      },
      (d) => [d[0] * ux - d[1] * uy, d[0] * uy + d[1] * ux, 0],
      len / span,
    );
    this.add(name, built, opts);
  }

  /**
   * A looping system pinned to a stage point and kept alive under `key` until
   * `retain` stops naming it (auras, the vent and sink ambience).
   */
  sustain(key: string, name: string, x: number, y: number, opts: SpawnOpts = {}): void {
    if (this.keyed.has(key)) return;
    const sys = systems[name];
    if (!sys) return;
    const cx = sys.field.width / 2;
    const cy = sys.field.height / 2;
    const fx = x;
    const fy = STAGE_H - y;
    const built = this.transform(sys, opts, (e) => [
      fx + (e.position[0] - cx),
      fy + (e.position[1] - cy),
      0,
    ]);
    const inst = this.add(name, built, opts, key);
    if (inst) this.keyed.set(key, inst);
  }

  /** Drop every sustained instance whose key is not in `keys`. */
  retain(keys: Set<string>): void {
    for (const [k, inst] of this.keyed) {
      if (!keys.has(k)) {
        inst.dead = true;
        this.keyed.delete(k);
      }
    }
  }

  private transform(
    sys: ParticleSystem,
    opts: SpawnOpts,
    place: (e: Emitter) => Vec3,
    rotate?: (d: Vec3) => Vec3,
    stretch = 1,
  ): ParticleSystem {
    const intensity = opts.intensity ?? 1;
    const scale = opts.scale ?? 1;
    const emitters: Emitter[] = sys.emitters.map((e) => {
      const emission =
        e.emission.mode === "burst"
          ? { mode: "burst" as const, count: Math.max(1, Math.round(e.emission.count * intensity)), atMs: e.emission.atMs }
          : { mode: "rate" as const, rate: e.emission.rate * intensity };
      const particle = e.particle
        ? {
            ...e.particle,
            sizeCurve: e.particle.sizeCurve
              ? {
                  ...e.particle.sizeCurve,
                  from: e.particle.sizeCurve.from * scale,
                  to: e.particle.sizeCurve.to * scale,
                }
              : undefined,
          }
        : undefined;
      return {
        ...e,
        position: place(e),
        direction: rotate ? rotate(e.direction) : e.direction,
        extent: {
          radius: e.extent.radius * (stretch > 1 ? 1 : 1),
          size: [e.extent.size[0] * stretch, e.extent.size[1], e.extent.size[2]] as Vec3,
        },
        emission,
        particle,
        seed: (e.seed ?? 0) + this.seedCounter,
      };
    });
    return { ...sys, field: { width: STAGE_W, height: STAGE_H }, emitters };
  }

  private add(
    name: string,
    sys: ParticleSystem,
    opts: SpawnOpts,
    key?: string,
  ): Instance | null {
    if (this.live.length >= MAX_INSTANCES) {
      // drop the oldest one-shot rather than starve the newest event
      const i = this.live.findIndex((x) => !x.loop);
      if (i < 0) return null;
      this.live.splice(i, 1);
    }
    this.seedCounter = (this.seedCounter + 7919) % 1000003;
    const player = new ParticleCanvasPlayer(sys, this.ctx, {
      clear: false,
      composite: "lighter",
      pixelRadius: 3.1,
      seed: opts.seed ?? this.seedCounter,
    });
    const inst: Instance = {
      player,
      clock: 0,
      duration: sys.durationMs / 1000,
      loop: !!sys.loop,
      key: key ?? null,
      dead: false,
    };
    this.live.push(inst);
    void name;
    return inst;
  }

  /** Advance and composite every live effect. Call with the render frame delta. */
  update(dt: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const keep: Instance[] = [];
    for (const inst of this.live) {
      if (inst.dead) continue;
      inst.clock += dt;
      inst.player.update(dt);
      if (inst.loop || inst.clock < inst.duration || inst.player.simulator.liveCount > 0) {
        keep.push(inst);
      } else if (inst.key) {
        this.keyed.delete(inst.key);
      }
    }
    this.live = keep;
    ctx.restore();
  }
}
