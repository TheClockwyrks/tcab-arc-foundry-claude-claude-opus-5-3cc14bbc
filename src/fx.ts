/**
 * The electrical effects layer.
 *
 * Every arc, spark shower, chain-lightning leap and discharge is one of the
 * `particle-2d` systems under `assets/fx/`, played live through
 * `@test-cabinet/particle-runtime`. A system is authored around its own origin (or,
 * for the bolts, along a canonical +x axis); spawning an instance places that
 * authored system at the event — translated to a point, or laid from a firing head to
 * its target — with its emission scaled by the firing component's quality tier so the
 * ladder reads in the effects too (`specs/assets.md`).
 *
 * The runtime's `ParticleSimulator` does the simulation; the compositing is ours (the
 * alternative the runtime documents for exactly this case). Building a radial
 * gradient per particle per frame — what the packaged canvas binding does — costs
 * several milliseconds a frame once a late wave has a thousand sparks in the air, so
 * particles are blitted from a small cache of baked, tinted glow sprites instead.
 * That also lets us honour each particle's authored velocity-stretch, so a spark
 * reads as a streak rather than a dot.
 */

import { ParticleSimulator } from "@test-cabinet/particle-runtime";
import type {
  Emitter, ParticleSystem, RenderParticle, Vec3,
} from "@test-cabinet/particle-runtime";
import { STAGE_H, STAGE_W } from "./core/data";
import { systems } from "./assets";

/** The authored axis every line-shaped system is drawn along. */
const AXIS_FROM = 10;
const AXIS_TO = 190;
const AXIS_Y = 30;

/** Canvas-pixel radius of a unit-size particle, in logical pixels. */
const PIXEL_RADIUS = 3.1;
const MAX_INSTANCES = 80;

export interface SpawnOpts {
  /** Multiplies emission counts / rates — how hot the effect burns. */
  intensity?: number;
  /** Multiplies particle size. */
  scale?: number;
  seed?: number;
}

interface Instance {
  sim: ParticleSimulator;
  clock: number;
  duration: number;
  loop: boolean;
  key: string | null;
  dead: boolean;
}

// ------------------------------------------------------------- the glow sprites

const SPRITE = 32;
const spriteCache = new Map<number, HTMLCanvasElement>();

function glowSprite(r: number, g: number, b: number): HTMLCanvasElement {
  // 5 bits per channel is finer than the eye can tell on an additive spark, and it
  // keeps the cache to the handful of shades each authored gradient actually uses
  const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
  let c = spriteCache.get(key);
  if (c) return c;
  if (spriteCache.size > 900) spriteCache.clear();
  c = document.createElement("canvas");
  c.width = SPRITE;
  c.height = SPRITE;
  const cx = c.getContext("2d")!;
  const half = SPRITE / 2;
  const grad = cx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
  grad.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, 0.55)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  cx.fillStyle = grad;
  cx.fillRect(0, 0, SPRITE, SPRITE);
  spriteCache.set(key, c);
  return c;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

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
    for (const i of this.live) n += i.sim.liveCount;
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
    const fy = STAGE_H - y;
    this.add(this.transform(sys, opts, (e) => [
      x + (e.position[0] - cx),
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
    this.add(
      this.transform(
        sys,
        opts,
        (e) => {
          const u = (e.position[0] - AXIS_FROM) / span;
          const v = e.position[1] - AXIS_Y;
          return [ax + ux * len * u + px * v, ay + uy * len * u + py * v, 0];
        },
        (d) => [d[0] * ux - d[1] * uy, d[0] * uy + d[1] * ux, 0],
        len / span,
      ),
      opts,
    );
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
    const fy = STAGE_H - y;
    const inst = this.add(
      this.transform(sys, opts, (e) => [
        x + (e.position[0] - cx),
        fy + (e.position[1] - cy),
        0,
      ]),
      opts,
      key,
    );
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
          ? {
              mode: "burst" as const,
              count: Math.max(1, Math.round(e.emission.count * intensity)),
              atMs: e.emission.atMs,
            }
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
          radius: e.extent.radius,
          size: [e.extent.size[0] * stretch, e.extent.size[1], e.extent.size[2]] as Vec3,
        },
        emission,
        particle,
        seed: (e.seed ?? 0) + this.seedCounter,
      };
    });
    return { ...sys, field: { width: STAGE_W, height: STAGE_H }, emitters };
  }

  private add(sys: ParticleSystem, opts: SpawnOpts, key?: string): Instance | null {
    if (this.live.length >= MAX_INSTANCES) {
      // drop the oldest one-shot rather than starve the newest event
      const i = this.live.findIndex((x) => !x.loop);
      if (i < 0) return null;
      this.live.splice(i, 1);
    }
    this.seedCounter = (this.seedCounter + 7919) % 1000003;
    const inst: Instance = {
      sim: new ParticleSimulator(sys, {
        seed: opts.seed ?? this.seedCounter,
        maxParticles: 220,
      }),
      clock: 0,
      duration: sys.durationMs / 1000,
      loop: !!sys.loop,
      key: key ?? null,
      dead: false,
    };
    this.live.push(inst);
    return inst;
  }

  /** Advance and composite every live effect. Call with the render frame delta. */
  update(dt: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    ctx.imageSmoothingEnabled = true;
    // the field is the whole stage, so this is the logical -> device scale
    const sx = ctx.canvas.width / STAGE_W;
    const sy = ctx.canvas.height / STAGE_H;
    const ch = ctx.canvas.height;
    const rScale = (sx + sy) * 0.5;
    const keep: Instance[] = [];
    for (const inst of this.live) {
      if (inst.dead) continue;
      inst.clock += dt;
      inst.sim.step(dt * 1000);
      this.composite(inst.sim.capture(), sx, sy, ch, rScale);
      if (inst.loop || inst.clock < inst.duration || inst.sim.liveCount > 0) {
        keep.push(inst);
      } else if (inst.key) {
        this.keyed.delete(inst.key);
      }
    }
    this.live = keep;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.restore();
  }

  private composite(
    particles: RenderParticle[],
    sx: number, sy: number, ch: number, rScale: number,
  ): void {
    const ctx = this.ctx;
    for (const p of particles) {
      const r = Math.max(p.size * PIXEL_RADIUS * rScale, 0.5);
      const px = p.position[0] * sx;
      const py = ch - p.position[1] * sy;
      const sprite = glowSprite(
        Math.round(clamp01(p.color[0]) * 255),
        Math.round(clamp01(p.color[1]) * 255),
        Math.round(clamp01(p.color[2]) * 255),
      );
      const alpha = clamp01(p.opacity);
      if (alpha < 0.02) continue;
      ctx.globalAlpha = alpha;
      const vx = p.velocity[0];
      const vy = -p.velocity[1];
      const vlen = Math.hypot(vx, vy);
      if (p.stretch > 1.05 && vlen > 24) {
        // a moving spark elongates along its own velocity
        const nx = vx / vlen;
        const ny = vy / vlen;
        const long = r * Math.min(6, p.stretch);
        ctx.setTransform(nx, ny, -ny, nx, px, py);
        ctx.drawImage(sprite, -long, -r, long * 2, r * 2);
      } else {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(sprite, px - r, py - r, r * 2, r * 2);
      }
    }
  }
}
