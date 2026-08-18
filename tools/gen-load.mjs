// The Load: an idle charge cycle per enemy type, produced with `draw-sheet`
// (one PNG per frame) so every unit visibly seethes as it crawls the maze.

import { Batch, Sheet, mix, shade, alpha, rng } from "./lib/paint.mjs";
import { PAL } from "./palette.mjs";

const BODY = PAL.load;

/** Charge crackle around a core — the shared visual language of the Load. */
function crackle(p, cx, cy, r0, r1, color, n, seed, jag = 2) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.8;
    p.bolt(
      cx + Math.cos(a) * r0, cy + Math.sin(a) * r0,
      cx + Math.cos(a) * r1, cy + Math.sin(a) * r1,
      color, jag, `${seed}${i}`, 3,
    );
  }
}

export function generateLoad() {
  const b = new Batch("load");
  const F = 4;

  // ------------------------------------------------------------------- Mote
  sheet(b, "mote", 20, 20, F, (p, f) => {
    const wob = [0, 1, 0, -1][f];
    const shell = mix(BODY, "#4c5866", 0.14);
    p.disc(10, 10 + wob * 0.5, 7, mix(shell, "#0b0e12", 0.45));
    p.disc(10, 10 + wob * 0.5, 6, shell);
    p.disc(9, 9 + wob * 0.5, 4, shade(shell, 1.22));
    p.disc(10, 10, 3, mix(BODY, PAL.entry, 0.35));
    p.disc(10, 10, 1 + (f % 2), PAL.arcCore);
    crackle(p, 10, 10, 3, 8 + (f % 2), alpha(mix(PAL.entry, PAL.arcCore, 0.5), 0.9), 4, `mote${f}`);
    p.px(6 + f, 4, alpha(PAL.arcCore, 0.8));
  });

  // ------------------------------------------------------------------ Spark
  sheet(b, "spark", 16, 16, F, (p, f) => {
    const c = mix(BODY, PAL.entry, 0.5);
    // a lean, forward-raked mote
    p.line(3, 11, 11, 4, mix(c, "#0b0e12", 0.4));
    p.line(4, 12, 12, 5, mix(c, "#0b0e12", 0.4));
    p.line(4, 11, 11, 5, c);
    p.line(5, 11, 12, 6, c);
    p.disc(11, 5, 3, mix(c, "#0b0e12", 0.35));
    p.disc(11, 5, 2, shade(c, 1.25));
    p.px(11, 5, PAL.arcCore);
    // motion streaks that flicker frame to frame
    for (let i = 0; i < 3; i++) {
      const o = (i + f) % 3;
      p.line(1 + o, 13 - o, 4 + o, 10 - o, alpha(c, 0.75 - i * 0.2));
    }
    crackle(p, 11, 5, 2, 6, alpha(PAL.arcCore, 0.75), 2, `spark${f}`, 1.5);
  });

  // ------------------------------------------------------------------- Slug
  sheet(b, "slug", 28, 28, F, (p, f) => {
    const hull = mix(BODY, "#4e5a68", 0.3);
    const wob = [0, 1, 1, 0][f];
    p.disc(14, 14 + wob, 12, mix(hull, "#080b0e", 0.55));
    p.disc(14, 14 + wob, 11, hull);
    p.disc(12, 12 + wob, 7, shade(hull, 1.18));
    // capacitive plating
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const x = 14 + Math.cos(a) * 7;
      const y = 14 + wob + Math.sin(a) * 7;
      p.rect(x - 2, y - 2, 5, 5, mix(hull, "#0d1116", 0.5));
      p.rect(x - 1, y - 1, 3, 3, shade(hull, 1.3));
    }
    // the charged seam
    p.ring(14, 14 + wob, 6, alpha(PAL.entry, 0.75));
    p.disc(14, 14 + wob, 4, mix(PAL.entry, "#0b1a22", 0.35));
    p.disc(14, 14 + wob, 2 + (f % 2), PAL.arcCore);
    crackle(p, 14, 14 + wob, 5, 11, alpha(PAL.entry, 0.75), 3, `slug${f}`, 2.4);
  });

  // ---------------------------------------------------------------- Cluster
  sheet(b, "cluster", 14, 14, F, (p, f) => {
    const c = mix(BODY, "#5a6673", 0.12);
    const wob = [0, -1, 0, 1][f];
    p.disc(7, 7 + wob, 5, mix(c, "#080b0e", 0.5));
    p.disc(7, 7 + wob, 4, c);
    p.disc(6, 6 + wob, 2, shade(c, 1.3));
    p.disc(7, 7 + wob, 1, PAL.arcCore);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + f * 0.5;
      p.px(7 + Math.cos(a) * 5, 7 + wob + Math.sin(a) * 5, alpha(PAL.entry, 0.9));
    }
  });

  // --------------------------------------------------------------- Filament
  sheet(b, "filament", 22, 22, F, (p, f) => {
    const c = mix(BODY, PAL.integrity, 0.45);
    const bob = [0, -1, 0, 1][f];
    // a downward glow so it reads as airborne over the yard
    p.disc(11, 17, 5, alpha(PAL.integrity, 0.12));
    p.disc(11, 18, 3, alpha(PAL.integrity, 0.14));
    // rotor blur
    const span = f % 2 === 0 ? 10 : 7;
    p.line(11 - span, 8 + bob, 11 + span, 8 + bob, alpha(c, 0.5));
    p.line(11 - span, 9 + bob, 11 + span, 9 + bob, alpha(c, 0.85));
    p.px(11 - span, 9 + bob, PAL.arcCore);
    p.px(11 + span, 9 + bob, PAL.arcCore);
    // body
    p.disc(11, 11 + bob, 5, mix(c, "#08131a", 0.5));
    p.disc(11, 11 + bob, 4, c);
    p.disc(10, 10 + bob, 2, shade(c, 1.3));
    p.disc(11, 11 + bob, 1, PAL.arcCore);
    // trailing filament
    p.bolt(11, 15 + bob, 11 + (f - 1.5) * 2, 20, alpha(PAL.integrity, 0.8), 1.6, `fil${f}`, 3);
  });

  // ----------------------------------------------------------------- Dynamo
  dynamoSheet(b, "dynamo", 44, 5);
  dynamoSheet(b, "overload", 58, 6);

  b.run();
}

function dynamoSheet(b, name, size, arcs) {
  const F = 4;
  const c = size / 2;
  sheet(b, name, size, size, F, (p, f) => {
    const wob = [0, 1, 0, -1][f];
    const shell = mix(PAL.dynamo, "#20182e", 0.42);
    const R = size * 0.42;
    // the overload core, visibly unstable
    p.disc(c, c + wob, R + 1, mix(shell, "#07060c", 0.6));
    p.disc(c, c + wob, R, shell);
    p.disc(c - R * 0.28, c - R * 0.3 + wob, R * 0.55, shade(shell, 1.25));
    // containment bands
    for (let i = 0; i < 3; i++) {
      const rr = R * (0.42 + i * 0.24);
      p.ring(c, c + wob, rr, alpha(mix(PAL.dynamo, PAL.arcCore, 0.25), 0.75));
    }
    // armour studs riding the shell
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + f * 0.26;
      const x = c + Math.cos(a) * R * 0.82;
      const y = c + wob + Math.sin(a) * R * 0.82;
      p.disc(x, y, Math.max(2, size * 0.05), mix(shell, "#0a0810", 0.45));
      p.disc(x, y, Math.max(1, size * 0.032), shade(PAL.dynamo, 1.3));
    }
    // the seething core
    const core = R * (0.3 + (f % 2) * 0.05);
    p.disc(c, c + wob, core, mix(PAL.dynamo, PAL.arcCore, 0.4));
    p.disc(c, c + wob, core * 0.55, PAL.arcCore);
    // corona
    crackle(p, c, c + wob, R * 0.55, R * 1.15, alpha(mix(PAL.dynamo, PAL.arcCore, 0.45), 0.9),
      arcs, `${name}${f}`, size * 0.07);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + f * 0.9;
      p.px(c + Math.cos(a) * R * 1.2, c + wob + Math.sin(a) * R * 1.2, PAL.arcCore);
    }
  });
}

function sheet(b, name, w, h, frames, fn) {
  const sh = new Sheet(b, `load_${name}`, w, h, frames,
    `assets/load/${name}/f{frame}.png`);
  for (let f = 0; f < frames; f++) fn(sh.frame(f), f);
  sh.finish();
}

if (import.meta.url === `file://${process.argv[1]}`) generateLoad();
