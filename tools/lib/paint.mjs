// Shared helpers for driving the on-PATH `draw` / `draw-sheet` binaries.
//
// Every sprite in Arc Foundry is produced by these tools: a generator builds a list
// of drawing operations, this module emits them as real `draw` / `draw-sheet`
// invocations into a shell batch, and the batch is executed once. Nothing here runs
// at game-build time — `npm run build` only bundles the PNGs these produce.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

export const WORK = ".assetwork";

// ---------------------------------------------------------------- color maths

export function hex2rgb(h) {
  const s = h.replace("#", "");
  return [
    parseInt(s.slice(0, 2), 16),
    parseInt(s.slice(2, 4), 16),
    parseInt(s.slice(4, 6), 16),
  ];
}

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

export function rgb2hex(r, g, b) {
  return (
    "#" +
    [r, g, b].map((v) => clamp255(v).toString(16).padStart(2, "0")).join("")
  );
}

/** Linear blend `a → b` by `t` in `[0,1]`. */
export function mix(a, b, t) {
  const A = hex2rgb(a);
  const B = hex2rgb(b);
  return rgb2hex(
    A[0] + (B[0] - A[0]) * t,
    A[1] + (B[1] - A[1]) * t,
    A[2] + (B[2] - A[2]) * t,
  );
}

/** Multiply a color's brightness (values above 1 lift toward white). */
export function shade(c, k) {
  const [r, g, b] = hex2rgb(c);
  if (k <= 1) return rgb2hex(r * k, g * k, b * k);
  const t = Math.min(1, k - 1);
  return rgb2hex(r + (255 - r) * t, g + (255 - g) * t, b + (255 - b) * t);
}

/** Append an alpha byte to an `#rrggbb`. */
export function alpha(c, a) {
  const v = Math.max(0, Math.min(255, Math.round(a * 255)));
  return c + v.toString(16).padStart(2, "0");
}

/** A tiny deterministic PRNG so "random" pitting is reproducible run to run. */
export function rng(seedStr) {
  let s = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    s ^= seedStr.charCodeAt(i);
    s = Math.imul(s, 16777619) >>> 0;
  }
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

// ------------------------------------------------------------ command batches

/**
 * Collects `draw` / `draw-sheet` invocations, writes them to a shell batch, and
 * runs the batch in one go (a process per operation, which the binaries are built
 * for and which stays fast because each is a couple of milliseconds).
 */
export class Batch {
  constructor(label) {
    this.label = label;
    this.lines = [];
    this.count = 0;
  }

  push(argv) {
    this.count++;
    // a negative value would be parsed as a flag, so pair it as `--flag=value`
    const out = [];
    for (let i = 0; i < argv.length; i++) {
      const a = String(argv[i]);
      const b = i + 1 < argv.length ? String(argv[i + 1]) : "";
      if (a.startsWith("--") && /^-\d/.test(b)) {
        out.push(`${a}=${b}`);
        i++;
      } else {
        out.push(a);
      }
    }
    this.lines.push(out.map(shellQuote).join(" "));
  }

  run() {
    fs.mkdirSync(WORK, { recursive: true });
    const file = path.join(WORK, `${this.label}.sh`);
    fs.writeFileSync(file, "set -e\n" + this.lines.join("\n") + "\n");
    const t0 = Date.now();
    execFileSync("bash", [file], { stdio: ["ignore", "ignore", "inherit"] });
    const dt = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`  ${this.label}: ${this.count} operations in ${dt}s`);
  }
}

function shellQuote(v) {
  const s = String(v);
  return /^[A-Za-z0-9_.,:/=+-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;
}

// ------------------------------------------------------------------- surfaces

/** A single-image `draw` run: one canvas, one output PNG. */
export class Canvas {
  constructor(batch, name, w, h, outPath) {
    this.batch = batch;
    this.name = name;
    this.w = w;
    this.h = h;
    this.out = outPath;
    this.cfg = path.join(WORK, "cfg", `${name}.json`);
    fs.mkdirSync(path.dirname(this.cfg), { recursive: true });
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(
      this.cfg,
      JSON.stringify({
        width: w,
        height: h,
        background: "transparent",
        actions: path.join(WORK, "log", `${name}.json`),
        preview: path.join(WORK, "prev", `${name}.png`),
        layers: path.join(WORK, "layers", `${name}.json`),
      }),
    );
    fs.mkdirSync(path.join(WORK, "log"), { recursive: true });
    fs.mkdirSync(path.join(WORK, "prev"), { recursive: true });
    fs.mkdirSync(path.join(WORK, "layers"), { recursive: true });
    this.batch.push(["draw", "init", "--config", this.cfg]);
    this.pen = new Pen((op, args) =>
      this.batch.push(["draw", op, "--config", this.cfg, ...args]),
    );
  }

  finish() {
    this.batch.push([
      "draw",
      "render",
      "--config",
      this.cfg,
      "--actions",
      path.join(WORK, "log", `${this.name}.json`),
      "--out",
      this.out,
      "--width",
      this.w,
      "--height",
      this.h,
    ]);
  }
}

/** A `draw-sheet` run: N frames, one output PNG per frame. */
export class Sheet {
  constructor(batch, name, w, h, frames, outPattern) {
    this.batch = batch;
    this.name = name;
    this.w = w;
    this.h = h;
    this.frames = frames;
    this.out = outPattern; // must contain `{frame}`
    this.cfg = path.join(WORK, "cfg", `${name}.json`);
    fs.mkdirSync(path.dirname(this.cfg), { recursive: true });
    fs.mkdirSync(path.dirname(outPattern.replace("{frame}", "0")), {
      recursive: true,
    });
    fs.writeFileSync(
      this.cfg,
      JSON.stringify({
        width: w,
        height: h,
        background: "transparent",
        frames: Array.from({ length: frames }, (_, i) => i),
        actions: path.join(WORK, "log", `${name}_{frame}.json`),
        preview: outPattern,
        layers: path.join(WORK, "layers", `${name}.json`),
      }),
    );
    fs.mkdirSync(path.join(WORK, "log"), { recursive: true });
    fs.mkdirSync(path.join(WORK, "layers"), { recursive: true });
    this.batch.push(["draw-sheet", "init", "--config", this.cfg]);
  }

  /** A pen bound to one frame index. */
  frame(i) {
    return new Pen((op, args) =>
      this.batch.push([
        "draw-sheet",
        op,
        "--config",
        this.cfg,
        "--frame",
        i,
        ...args,
      ]),
    );
  }

  finish() {
    for (let i = 0; i < this.frames; i++) {
      this.batch.push([
        "draw-sheet",
        "render",
        "--config",
        this.cfg,
        "--actions",
        path.join(WORK, "log", `${this.name}_${i}.json`),
        "--out",
        this.out.replace("{frame}", String(i)),
        "--width",
        this.w,
        "--height",
        this.h,
      ]);
    }
  }
}

// ------------------------------------------------------------------ operations

/** The drawing vocabulary, with integer coercion and a few composite shapes. */
export class Pen {
  constructor(emit) {
    this.emit = emit;
  }

  rect(x, y, w, h, color) {
    x = Math.round(x);
    y = Math.round(y);
    w = Math.round(w);
    h = Math.round(h);
    if (w <= 0 || h <= 0) return this;
    this.emit("fill-rect", [
      "--x", x, "--y", y, "--width", w, "--height", h, "--color", color,
    ]);
    return this;
  }

  outline(x, y, w, h, color) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    if (w <= 0 || h <= 0) return this;
    this.emit("stroke-rect", [
      "--x", x, "--y", y, "--width", w, "--height", h, "--color", color,
    ]);
    return this;
  }

  line(x0, y0, x1, y1, color) {
    this.emit("line", [
      "--x0", Math.round(x0), "--y0", Math.round(y0),
      "--x1", Math.round(x1), "--y1", Math.round(y1),
      "--color", color,
    ]);
    return this;
  }

  disc(cx, cy, r, color) {
    if (r < 0) return this;
    this.emit("fill-circle", [
      "--cx", Math.round(cx), "--cy", Math.round(cy), "--r", Math.round(r),
      "--color", color,
    ]);
    return this;
  }

  ring(cx, cy, r, color) {
    if (r < 0) return this;
    this.emit("stroke-circle", [
      "--cx", Math.round(cx), "--cy", Math.round(cy), "--r", Math.round(r),
      "--color", color,
    ]);
    return this;
  }

  px(x, y, color) {
    this.emit("set-pixel", [
      "--x", Math.round(x), "--y", Math.round(y), "--color", color,
    ]);
    return this;
  }

  fillAll(color) {
    this.emit("fill-background", ["--color", color]);
    return this;
  }

  mirror(axisX) {
    this.emit("mirror-horizontal", ["--axis-x", Math.round(axisX)]);
    return this;
  }

  /** A jagged polyline between two points — the backbone of every arc drawn here. */
  bolt(x0, y0, x1, y1, color, jag, seed, segs = 4) {
    const r = rng(seed);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    let px = x0;
    let py = y0;
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      const off = i === segs ? 0 : (r() * 2 - 1) * jag;
      const qx = x0 + dx * t + nx * off;
      const qy = y0 + dy * t + ny * off;
      this.line(px, py, qx, qy, color);
      px = qx;
      py = qy;
    }
    return this;
  }
}
