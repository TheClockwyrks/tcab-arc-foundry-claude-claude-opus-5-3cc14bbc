// Produces every component sprite with `draw` / `draw-sheet`:
//   * a fixed mount (base) and a rotatable head for all 8 base types x 5 quality tiers
//   * a discharge cycle (4 frames) per firing type, and an aura idle for the Regulator
//   * a mount, head and fire cycle for each of the 12 combination towers
//   * the inert blocker rocks
//
// The head is always drawn pointing east (+x) so the game can rotate it to aim.

import { Batch, Canvas, Sheet, Pen, mix, shade, alpha, rng } from "./lib/paint.mjs";
import { PAL, TYPES, TIER_RIM, TIER_NAMES, COMBOS } from "./palette.mjs";

const S = 40; // component footprint, 2x2 tiles
const CX = 20;
const CY = 20;

/** Metal + accent ramp for a type at a quality tier. */
function ramp(typeColor, t) {
  const chrome = [0.0, 0.16, 0.36, 0.58, 0.86][t];
  const bright = [0.6, 0.82, 1.02, 1.2, 1.45][t];
  // the body metal carries a wash of the type color, so type reads by hue and
  // quality reads by finish — the two axes never collide (specs/overview.md)
  const tinted = mix("#333d48", typeColor, 0.3);
  const steel = mix(shade(tinted, 0.8 + t * 0.09), mix("#cfdcea", typeColor, 0.22), chrome);
  return {
    ink: "#080a0d",
    d0: mix(steel, "#080a0d", 0.62),
    d1: shade(steel, 0.7),
    m: steel,
    l: shade(steel, 1.2),
    hi: mix(shade(steel, 1.5), PAL.arcCore, 0.3 + chrome * 0.45),
    acc: shade(typeColor, bright * 0.82),
    accHi: shade(typeColor, bright * 1.18),
    glow: mix(typeColor, PAL.arcCore, 0.4 + chrome * 0.3),
    rim: TIER_RIM[t],
    tier: t,
    chrome,
  };
}

// ------------------------------------------------------------------- the mount

function mount(p, P, gold) {
  const rim = gold ? PAL.combo : P.rim;
  p.rect(3, 4, 34, 32, P.d0);
  p.rect(4, 5, 32, 30, P.d1);
  p.rect(5, 6, 30, 28, P.m);
  // bevel: lit from the top-left
  p.line(5, 6, 34, 6, P.l);
  p.line(5, 6, 5, 33, P.l);
  p.line(5, 33, 34, 33, P.d0);
  p.line(34, 6, 34, 33, P.d0);
  // deck plating seams
  p.line(5, 14, 34, 14, P.d1);
  p.line(5, 25, 34, 25, P.d1);
  p.line(13, 6, 13, 33, alpha(P.d1, 0.6));
  p.line(26, 6, 26, 33, alpha(P.d1, 0.6));
  // corner bolts
  for (const [bx, by] of [[8, 9], [31, 9], [8, 30], [31, 30]]) {
    p.disc(bx, by, 2, P.l);
    p.px(bx, by, P.d0);
    p.px(bx - 1, by - 1, P.hi);
  }
  // quality rim
  p.outline(3, 4, 34, 32, rim);
  p.outline(4, 5, 32, 30, alpha(rim, 0.35));
  // hub the head seats on
  p.disc(CX, CY, 9, P.d0);
  p.disc(CX, CY, 8, P.d1);
  p.ring(CX, CY, 8, alpha(rim, 0.75));
  return p;
}

function weather(p, P, seed) {
  if (P.tier > 1) return;
  const r = rng(seed);
  const n = P.tier === 0 ? 26 : 10;
  for (let i = 0; i < n; i++) {
    const x = 6 + Math.floor(r() * 28);
    const y = 7 + Math.floor(r() * 26);
    p.px(x, y, alpha("#1b1005", 0.55 + r() * 0.35));
    if (r() < 0.35) p.px(x + 1, y, alpha("#3a2a12", 0.5));
  }
}

/** Tesla-crackle wreathing the top tiers. */
function wreath(p, P, seed) {
  if (P.tier < 3) return;
  const r = rng(seed);
  const arcs = P.tier === 4 ? 5 : 3;
  for (let i = 0; i < arcs; i++) {
    const a = r() * Math.PI * 2;
    const r0 = 11 + r() * 2;
    const r1 = r0 + 4 + r() * 4;
    const x0 = CX + Math.cos(a) * r0;
    const y0 = CY + Math.sin(a) * r0;
    const x1 = CX + Math.cos(a + (r() - 0.5) * 0.9) * r1;
    const y1 = CY + Math.sin(a + (r() - 0.5) * 0.9) * r1;
    p.bolt(x0, y0, x1, y1, alpha(P.glow, P.tier === 4 ? 0.95 : 0.7), 2.2,
      seed + i, 3);
  }
  if (P.tier === 4) {
    for (let i = 0; i < 6; i++) {
      const a = r() * Math.PI * 2;
      const rr = 13 + r() * 4;
      p.px(CX + Math.cos(a) * rr, CY + Math.sin(a) * rr, PAL.arcCore);
    }
  }
}

// ------------------------------------------------------------- the eight heads

const HEADS = {
  capacitor(p, P) {
    p.rect(10, 12, 17, 16, P.d0);
    p.rect(11, 13, 15, 14, P.m);
    p.rect(11, 13, 15, 3, P.l);
    p.rect(11, 24, 15, 3, P.d1);
    for (const x of [15, 19, 23]) p.line(x, 13, x, 26, alpha(P.d1, 0.8));
    p.line(11, 15, 25, 15, alpha(P.hi, 0.5));
    // barrel + electrode cap
    p.rect(26, 16, 9, 8, P.d0);
    p.rect(26, 17, 9, 6, P.l);
    p.rect(27, 18, 7, 2, P.hi);
    p.rect(34, 15, 3, 10, P.acc);
    p.rect(35, 17, 2, 6, P.accHi);
    p.disc(37, 20, 1, P.glow);
    p.rect(13, 16, 4, 8, P.acc);
    p.rect(13, 17, 2, 6, P.accHi);
  },
  coil(p, P) {
    p.rect(9, 13, 13, 15, P.d0);
    p.rect(10, 14, 11, 13, P.m);
    for (let y = 15; y < 27; y += 2) p.line(10, y, 20, y, alpha(P.acc, 0.85));
    for (let y = 16; y < 27; y += 2) p.line(10, y, 20, y, alpha(P.d1, 0.7));
    p.line(10, 14, 20, 14, P.l);
    // shaft to the toroid
    p.rect(22, 18, 8, 5, P.d0);
    p.rect(22, 19, 8, 3, P.l);
    p.ring(33, 20, 5, P.d0);
    p.ring(33, 20, 4, P.acc);
    p.ring(33, 20, 3, P.accHi);
    p.disc(33, 20, 1, P.glow);
    p.px(33, 15, P.glow);
    p.px(33, 25, P.glow);
  },
  emitter(p, P) {
    p.rect(11, 14, 14, 13, P.d0);
    p.rect(12, 15, 12, 11, P.m);
    p.rect(12, 15, 12, 2, P.l);
    for (let y = 18; y < 25; y += 2) p.line(13, y, 22, y, alpha(P.d1, 0.85));
    p.rect(21, 17, 3, 7, P.acc);
    // the three prongs
    p.line(25, 20, 35, 14, P.d0);
    p.line(25, 20, 36, 20, P.d0);
    p.line(25, 20, 35, 26, P.d0);
    p.line(25, 19, 34, 14, P.acc);
    p.line(25, 20, 35, 20, P.acc);
    p.line(25, 21, 34, 26, P.acc);
    p.px(35, 14, P.glow);
    p.px(36, 20, P.glow);
    p.px(35, 26, P.glow);
  },
  arcnode(p, P) {
    p.disc(18, 20, 9, P.d0);
    p.disc(18, 20, 8, P.m);
    p.disc(18, 20, 6, P.d1);
    p.ring(18, 20, 8, P.l);
    p.disc(18, 20, 4, P.acc);
    p.disc(18, 20, 2, P.glow);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      p.line(18 + Math.cos(a) * 4, 20 + Math.sin(a) * 4,
        18 + Math.cos(a) * 8, 20 + Math.sin(a) * 8, alpha(P.accHi, 0.9));
    }
    // discharge ring emitter
    p.ring(31, 20, 6, P.d0);
    p.ring(31, 20, 5, P.acc);
    p.ring(31, 20, 3, P.accHi);
    p.rect(26, 19, 3, 3, P.l);
  },
  discharge(p, P) {
    // capacitor bank
    p.rect(7, 11, 14, 18, P.d0);
    p.rect(8, 12, 12, 16, P.m);
    for (const [bx, by] of [[9, 13], [15, 13], [9, 21], [15, 21]]) {
      p.rect(bx, by, 5, 6, P.d1);
      p.rect(bx, by, 5, 1, P.l);
      p.rect(bx + 1, by + 2, 3, 2, P.acc);
    }
    // heavy barrel
    p.rect(20, 15, 17, 11, P.d0);
    p.rect(20, 16, 16, 9, P.m);
    p.rect(21, 17, 15, 2, P.hi);
    p.rect(21, 23, 15, 2, P.d1);
    p.rect(25, 15, 2, 11, P.d1);
    p.rect(30, 15, 2, 11, P.d1);
    p.rect(35, 14, 3, 13, P.acc);
    p.rect(36, 16, 2, 9, P.accHi);
    p.disc(38, 20, 1, P.glow);
  },
  choke(p, P) {
    p.rect(10, 13, 15, 15, P.d0);
    p.rect(11, 14, 13, 13, P.m);
    p.rect(11, 14, 13, 2, P.l);
    p.rect(13, 18, 9, 5, P.d1);
    p.rect(14, 19, 7, 3, P.acc);
    // clamp jaws
    p.rect(25, 13, 8, 4, P.d0);
    p.rect(25, 14, 7, 2, P.l);
    p.rect(31, 15, 3, 4, P.acc);
    p.rect(25, 24, 8, 4, P.d0);
    p.rect(25, 25, 7, 2, P.l);
    p.rect(31, 22, 3, 4, P.acc);
    p.bolt(33, 17, 33, 24, P.glow, 1.6, "chokejaw", 3);
    p.px(34, 20, P.accHi);
  },
  rectifier(p, P) {
    p.rect(9, 12, 15, 17, P.d0);
    p.rect(10, 13, 13, 15, P.m);
    for (let x = 11; x < 23; x += 3) p.line(x, 13, x, 27, P.d1);
    p.rect(10, 13, 13, 2, P.l);
    p.rect(11, 17, 11, 3, P.acc);
    p.rect(11, 22, 11, 3, alpha(P.acc, 0.75));
    // diode wedge
    for (let i = 0; i <= 7; i++) {
      const half = 7 - i;
      p.line(24 + i, 20 - half, 24 + i, 20 + half, i < 3 ? P.acc : P.accHi);
    }
    p.line(24, 13, 24, 27, P.d0);
    p.rect(33, 13, 2, 15, P.hi);
    p.px(36, 20, P.glow);
  },
  regulator(p, P) {
    // a non-firing support node: a squat drum ringed by emitters
    p.disc(CX, CY, 12, P.d0);
    p.disc(CX, CY, 11, P.m);
    p.ring(CX, CY, 11, P.l);
    p.disc(CX, CY, 8, P.d1);
    p.ring(CX, CY, 8, alpha(P.acc, 0.8));
    p.disc(CX, CY, 5, P.acc);
    p.disc(CX, CY, 3, P.accHi);
    p.disc(CX, CY, 1, PAL.arcCore);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
      const x = CX + Math.cos(a) * 11;
      const y = CY + Math.sin(a) * 11;
      p.disc(x, y, 3, P.d0);
      p.disc(x, y, 2, P.l);
      p.px(x, y, P.glow);
    }
    p.ring(CX, CY, 15, alpha(P.acc, 0.45));
    p.ring(CX, CY, 17, alpha(P.acc, 0.2));
  },
};

// --------------------------------------------------- combination-tower heads

function comboHead(p, P, motif) {
  const G = PAL.combo;
  p.rect(9, 12, 18, 17, P.d0);
  p.rect(10, 13, 16, 15, P.m);
  p.rect(10, 13, 16, 2, P.l);
  p.rect(10, 26, 16, 2, P.d1);
  p.outline(9, 12, 18, 17, G);
  p.rect(12, 17, 5, 7, P.acc);
  p.rect(12, 18, 3, 5, P.accHi);
  p.line(19, 14, 19, 27, alpha(G, 0.6));
  p.line(23, 14, 23, 27, alpha(G, 0.6));

  if (motif === "heavy") {
    p.rect(26, 15, 12, 11, P.d0);
    p.rect(26, 16, 11, 9, P.m);
    p.rect(27, 17, 10, 2, P.hi);
    p.rect(30, 15, 2, 11, alpha(G, 0.8));
    p.rect(36, 14, 3, 13, P.acc);
    p.rect(37, 16, 2, 9, P.accHi);
    p.disc(39, 20, 1, P.glow);
  } else if (motif === "splash") {
    p.ring(32, 20, 7, P.d0);
    p.ring(32, 20, 6, G);
    p.ring(32, 20, 4, P.acc);
    p.disc(32, 20, 2, P.glow);
    p.rect(26, 18, 3, 5, P.l);
  } else if (motif === "chain") {
    p.rect(26, 18, 4, 5, P.l);
    for (const dy of [-6, 0, 6]) {
      p.line(30, 20, 37, 20 + dy, P.d0);
      p.line(30, 20, 36, 20 + dy, P.acc);
      p.px(37, 20 + dy, P.glow);
    }
    p.ring(30, 20, 2, G);
  } else if (motif === "multi") {
    for (const dy of [-5, 0, 5]) {
      p.rect(26, 19 + dy, 11, 3, P.d0);
      p.rect(26, 19 + dy, 10, 2, P.l);
      p.rect(35, 19 + dy, 2, 2, P.acc);
    }
    p.rect(25, 13, 2, 15, alpha(G, 0.75));
  } else {
    // aura: a projector dish rather than a muzzle
    p.disc(31, 20, 8, P.d0);
    p.disc(31, 20, 7, P.m);
    p.ring(31, 20, 7, G);
    p.disc(31, 20, 4, P.acc);
    p.disc(31, 20, 2, P.glow);
    p.ring(31, 20, 10, alpha(P.acc, 0.4));
  }
  // the gold crest every combo wears
  p.px(10, 12, G);
  p.px(26, 12, G);
  p.rect(14, 11, 8, 1, G);
}

// -------------------------------------------------------------- fire cycles

/** An additive discharge flare, drawn over the head and rotated with it. */
function fireFrame(p, type, color, f, frames) {
  const t = f / (frames - 1);
  const A = (v) => alpha(color, v);
  const core = PAL.arcCore;
  if (type === "capacitor" || type === "discharge" || type === "slagdriver") {
    const grow = type === "discharge" ? 1.5 : 1;
    if (t < 0.5) {
      const k = t * 2;
      p.disc(30, 20, 1 + k * 3 * grow, A(0.35 + k * 0.5));
      p.px(30, 20, core);
    } else {
      const k = (t - 0.5) * 2;
      p.disc(36, 20, (5 - k * 3) * grow, A(0.9 - k * 0.6));
      p.disc(36, 20, (2 - k) * grow, alpha(core, 0.95 - k * 0.7));
      p.bolt(36, 20, 39, 20 - 6 + k * 12, A(0.8 - k * 0.5), 2, `f${type}${f}`, 3);
    }
  } else if (type === "coil" || type === "staticweb" || type === "blightcoil") {
    const r0 = 4 + t * 4;
    p.ring(33, 20, r0, A(0.85 - t * 0.5));
    p.ring(33, 20, r0 - 2, alpha(core, 0.7 - t * 0.4));
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + (i / 3) * Math.PI * 2;
      p.bolt(33, 20, 33 + Math.cos(a) * (r0 + 3), 20 + Math.sin(a) * (r0 + 3),
        A(0.9 - t * 0.4), 2, `c${type}${f}${i}`, 3);
    }
  } else if (type === "emitter" || type === "forkarray") {
    for (let i = 0; i < 5; i++) {
      const dy = -8 + i * 4;
      const len = 4 + ((i + f) % 3) * 3;
      p.line(30, 20 + dy * 0.5, 30 + len, 20 + dy, A(0.85 - t * 0.35));
      p.px(30 + len, 20 + dy, core);
    }
    p.disc(28, 20, 2 + t, A(0.6));
  } else if (type === "arcnode" || type === "fusecluster" || type === "ionprism"
    || type === "nullcore" || type === "rupturenode" || type === "singularity") {
    const r0 = 3 + t * 9;
    p.ring(31, 20, r0, A(0.95 - t * 0.7));
    p.ring(31, 20, r0 - 1, alpha(core, 0.8 - t * 0.7));
    p.ring(31, 20, Math.max(1, r0 - 4), A(0.5 - t * 0.4));
    p.disc(31, 20, Math.max(1, 4 - t * 4), alpha(core, 0.9));
  } else if (type === "choke" || type === "auroralance") {
    p.bolt(33, 15, 33, 25, A(0.95 - t * 0.4), 2 + t * 2, `k${type}${f}`, 4);
    p.disc(33, 20, 2 + t * 2, A(0.5 - t * 0.3));
    p.px(33, 20, core);
  } else if (type === "rectifier" || type === "corroder") {
    const r0 = 2 + t * 4;
    p.disc(33, 20, r0, A(0.8 - t * 0.5));
    p.disc(33, 20, Math.max(1, r0 - 2), alpha(core, 0.8 - t * 0.5));
    for (let i = 0; i < 3; i++) {
      const a = -1.2 + i * 1.2 + t * 2;
      p.px(33 + Math.cos(a) * (r0 + 3), 20 + Math.sin(a) * (r0 + 3), A(0.9));
    }
  } else {
    // aura idle pulse (regulator / reactorpile)
    const r0 = 8 + t * 9;
    p.ring(CX, CY, r0, A(0.7 - t * 0.6));
    p.ring(CX, CY, r0 - 3, A(0.45 - t * 0.4));
    p.disc(CX, CY, 3, A(0.5));
  }
}

// -------------------------------------------------------------------- driver

export function generateComponents() {
  const b = new Batch("components");

  for (const type of TYPES) {
    const color = PAL[type];
    for (let t = 0; t < 5; t++) {
      const P = ramp(color, t);
      const tag = TIER_NAMES[t];

      const base = new Canvas(b, `base_${type}_${tag}`, S, S,
        `assets/components/${type}/base_${tag}.png`);
      mount(base.pen, P, false);
      weather(base.pen, P, `b${type}${t}`);
      base.finish();

      const head = new Canvas(b, `head_${type}_${tag}`, S, S,
        `assets/components/${type}/head_${tag}.png`);
      HEADS[type](head.pen, P);
      weather(head.pen, P, `h${type}${t}`);
      wreath(head.pen, P, `w${type}${t}`);
      head.finish();
    }

    // one discharge cycle per type (the Regulator gets an aura idle instead)
    const frames = 4;
    const sheet = new Sheet(b, `fire_${type}`, S, S, frames,
      `assets/components/${type}/fire_{frame}.png`);
    for (let f = 0; f < frames; f++) {
      fireFrame(sheet.frame(f), type === "regulator" ? "aura" : type,
        PAL[type], f, frames);
    }
    sheet.finish();
  }

  // combination towers
  for (const c of COMBOS) {
    const P = ramp(c.color, 3);
    const base = new Canvas(b, `combobase_${c.id}`, S, S,
      `assets/combos/${c.id}/base.png`);
    mount(base.pen, P, true);
    base.finish();

    const head = new Canvas(b, `combohead_${c.id}`, S, S,
      `assets/combos/${c.id}/head.png`);
    comboHead(head.pen, P, c.motif);
    wreath(head.pen, ramp(PAL.combo, 3), `cw${c.id}`);
    head.finish();

    const frames = 3;
    const sheet = new Sheet(b, `combofire_${c.id}`, S, S, frames,
      `assets/combos/${c.id}/fire_{frame}.png`);
    for (let f = 0; f < frames; f++) {
      fireFrame(sheet.frame(f), c.id, c.color, f, frames);
    }
    sheet.finish();
  }

  // inert blocker rocks — three variants so a wall of them is not a stamped pattern
  for (let v = 0; v < 3; v++) {
    const c = new Canvas(b, `blocker_${v}`, S, S, `assets/board/blocker_${v}.png`);
    blockerRock(c.pen, v);
    c.finish();
  }

  b.run();
}

function blockerRock(p, v) {
  const r = rng(`rock${v}`);
  const base = mix(PAL.blocker, "#0a0c0e", 0.1);
  const dark = mix(base, "#05070a", 0.62);
  const mid = base;
  const lit = shade(base, 1.3);
  const rust = "#5a4526";
  // an irregular fused mass built from overlapping lumps
  const lumps = [[20, 20, 12]];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + r() * 0.7;
    lumps.push([
      20 + Math.cos(a) * (5 + r() * 3),
      20 + Math.sin(a) * (4 + r() * 3),
      5 + r() * 4,
    ]);
  }
  for (const [x, y, rr] of lumps) p.disc(x, y, rr + 1, dark);
  for (const [x, y, rr] of lumps) p.disc(x, y, rr, mid);
  // one global light: top-left lit, bottom-right in shadow
  for (const [x, y, rr] of lumps) {
    p.disc(x - rr * 0.3, y - rr * 0.34, Math.max(1, rr * 0.55), alpha(lit, 0.24));
  }
  p.disc(28, 28, 8, alpha(dark, 0.16));
  p.disc(30, 30, 5, alpha(dark, 0.16));
  for (const [x, y, rr] of lumps) p.ring(x, y, rr, alpha(dark, 0.5));
  // chipped facets, rust bloom and fracture lines
  for (let i = 0; i < 18; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 10;
    const x = 20 + Math.cos(a) * d;
    const y = 20 + Math.sin(a) * d;
    const k = r();
    if (k < 0.34) p.rect(x, y, 1 + Math.floor(r() * 3), 1 + Math.floor(r() * 2), alpha(lit, 0.45));
    else if (k < 0.6) p.rect(x, y, 1 + Math.floor(r() * 2), 1 + Math.floor(r() * 2), alpha(rust, 0.4));
    else p.line(x, y, x + (r() * 5 - 2.5), y + (r() * 5 - 2.5), alpha("#0d1013", 0.7));
  }
  for (let i = 0; i < 5; i++) {
    const a = r() * Math.PI * 2;
    const d = 3 + r() * 7;
    p.px(20 + Math.cos(a) * d, 20 + Math.sin(a) * d, shade(base, 1.55));
  }
  // a dead scorch: this rock is inert and will never fire
  p.disc(19, 21, 2, alpha("#101215", 0.6));
  p.px(19, 20, "#2a251d");
}

if (import.meta.url === `file://${process.argv[1]}`) generateComponents();
