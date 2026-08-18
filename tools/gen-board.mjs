// Yard furniture: the concrete substrate the board is tiled from, the blown feeder
// vent (Entry), the grounding sink (Collector), the waypoint pylon, Map C's
// transformer-housing plating, the scrap-press stamp cycle, the traveling
// projectiles, and the HUD icons. All produced with `draw` / `draw-sheet`.

import { Batch, Canvas, Sheet, mix, shade, alpha, rng } from "./lib/paint.mjs";
import { PAL, TYPES } from "./palette.mjs";

export function generateBoard() {
  const b = new Batch("board");

  // ---------------------------------------------------------- yard substrate
  for (let v = 0; v < 4; v++) {
    const c = new Canvas(b, `yard_${v}`, 40, 40, `assets/board/yard_${v}.png`);
    const p = c.pen;
    const r = rng(`yard${v}`);
    p.fillAll(PAL.substrate);
    // poured-concrete mottle
    for (let i = 0; i < 70; i++) {
      const x = Math.floor(r() * 40);
      const y = Math.floor(r() * 40);
      const w = 1 + Math.floor(r() * 4);
      const h = 1 + Math.floor(r() * 3);
      const k = r();
      const col = k < 0.45
        ? alpha("#0c1014", 0.7)
        : k < 0.82
          ? alpha("#1c242c", 0.65)
          : alpha("#2a343f", 0.6);
      p.rect(x, y, w, h, col);
    }
    // oil stains
    for (let i = 0; i < 3; i++) {
      const x = 4 + Math.floor(r() * 30);
      const y = 4 + Math.floor(r() * 30);
      p.disc(x, y, 3 + Math.floor(r() * 4), alpha("#0d1116", 0.09));
      p.disc(x + 1, y + 1, 2, alpha("#0b0f13", 0.08));
    }
    // rebar scars and a bolt or two
    for (let i = 0; i < 2 + Math.floor(r() * 3); i++) {
      const x = Math.floor(r() * 36);
      const y = Math.floor(r() * 36);
      if (r() < 0.5) p.line(x, y, x + 3 + Math.floor(r() * 8), y, alpha("#303a45", 0.65));
      else p.line(x, y, x, y + 3 + Math.floor(r() * 8), alpha("#303a45", 0.65));
    }
    for (let i = 0; i < 5; i++) {
      p.px(Math.floor(r() * 40), Math.floor(r() * 40), alpha("#2c3640", 0.35));
    }
    c.finish();
  }

  // -------------------------------------------------------------- floor decals
  // Painted markings, trenches and stains scattered under the grid so the yard
  // reads as a real substation floor rather than a tiled field.
  {
    const stencil = new Canvas(b, "decal_stencil", 72, 26, "assets/board/decal_stencil.png");
    {
      const p = stencil.pen;
      const paint = alpha("#6d7683", 0.5);
      const worn = alpha("#4a525c", 0.4);
      // "BAY 04" in a blocky stencil face
      const glyphs = [
        [[0, 0, 2, 14], [0, 0, 8, 2], [0, 6, 8, 2], [0, 12, 8, 2], [7, 1, 2, 6], [7, 7, 2, 6]], // B
        [[0, 2, 2, 12], [1, 0, 6, 2], [6, 2, 2, 12], [1, 7, 6, 2]],                            // A
        [[0, 0, 2, 5], [6, 0, 2, 5], [2, 5, 4, 2], [3, 7, 2, 7]],                              // Y
      ];
      glyphs.forEach((g, i) => {
        for (const [x, y, w, h] of g) p.rect(2 + i * 11 + x, 6 + y, w, h, paint);
      });
      const digits = [
        [[0, 0, 8, 2], [0, 0, 2, 14], [6, 0, 2, 14], [0, 12, 8, 2]],  // 0
        [[0, 0, 2, 8], [6, 0, 2, 14], [0, 7, 8, 2]],                  // 4
      ];
      digits.forEach((g, i) => {
        for (const [x, y, w, h] of g) p.rect(42 + i * 11 + x, 6 + y, w, h, paint);
      });
      // scuffed away in patches
      const r = rng("stencil");
      for (let i = 0; i < 40; i++) {
        p.rect(Math.floor(r() * 72), Math.floor(r() * 26), 1 + Math.floor(r() * 3), 1 + Math.floor(r() * 2), alpha(PAL.substrate, 0.75));
      }
      p.line(0, 24, 71, 24, worn);
    }
    stencil.finish();

    const hazard = new Canvas(b, "decal_hazard", 80, 16, "assets/board/decal_hazard.png");
    {
      const p = hazard.pen;
      p.rect(0, 2, 80, 12, alpha("#1a1c17", 0.55));
      for (let x = -12; x < 80; x += 8) {
        for (let i = 0; i < 4; i++) p.line(x + i, 13, x + i + 11, 2, alpha("#6a5a22", 0.5));
      }
      const r = rng("hazard");
      for (let i = 0; i < 60; i++) {
        p.rect(Math.floor(r() * 80), 2 + Math.floor(r() * 12), 1 + Math.floor(r() * 3), 1, alpha(PAL.substrate, 0.7));
      }
      p.line(0, 1, 79, 1, alpha("#39424d", 0.45));
      p.line(0, 14, 79, 14, alpha("#0d1014", 0.55));
    }
    hazard.finish();

    const trench = new Canvas(b, "decal_trench", 100, 22, "assets/board/decal_trench.png");
    {
      const p = trench.pen;
      p.rect(0, 3, 100, 16, alpha("#0b0e12", 0.75));
      p.rect(0, 4, 100, 14, alpha("#171d24", 0.85));
      p.line(0, 3, 99, 3, alpha("#39424d", 0.5));
      p.line(0, 18, 99, 18, alpha("#0a0d10", 0.7));
      // cable runs along the channel
      for (const [y, c] of [[8, "#2a2f36"], [11, "#33261c"], [14, "#22303a"]]) {
        p.line(0, y, 99, y, alpha(c, 0.9));
        p.line(0, y + 1, 99, y + 1, alpha("#0c0f13", 0.6));
      }
      for (let x = 6; x < 100; x += 24) {
        p.rect(x, 4, 3, 14, alpha("#39424d", 0.55));
      }
    }
    trench.finish();

    const drain = new Canvas(b, "decal_drain", 36, 36, "assets/board/decal_drain.png");
    {
      const p = drain.pen;
      p.disc(18, 18, 15, alpha("#0c0f13", 0.6));
      p.ring(18, 18, 15, alpha("#39424d", 0.5));
      p.disc(18, 18, 12, alpha("#090c0f", 0.8));
      for (let y = 8; y <= 28; y += 3) p.line(7, y, 28, y, alpha("#2b333c", 0.75));
      p.ring(18, 18, 12, alpha("#2b333c", 0.6));
      for (const [x, y] of [[6, 6], [29, 6], [6, 29], [29, 29]]) p.disc(x, y, 1, alpha("#454f5a", 0.6));
    }
    drain.finish();

    const plate = new Canvas(b, "decal_plate", 44, 44, "assets/board/decal_plate.png");
    {
      const p = plate.pen;
      const r = rng("plate");
      p.rect(0, 0, 44, 44, alpha("#171d24", 0.7));
      p.rect(1, 1, 42, 42, alpha("#1c232b", 0.8));
      p.line(0, 0, 43, 0, alpha("#39424d", 0.5));
      p.line(0, 0, 0, 43, alpha("#39424d", 0.5));
      p.line(0, 43, 43, 43, alpha("#0a0d10", 0.6));
      p.line(43, 0, 43, 43, alpha("#0a0d10", 0.6));
      for (const [x, y] of [[5, 5], [38, 5], [5, 38], [38, 38], [21, 21]]) {
        p.disc(x, y, 2, alpha("#3d4652", 0.75));
        p.px(x, y, alpha("#0d1014", 0.8));
      }
      for (let i = 0; i < 30; i++) {
        p.px(Math.floor(r() * 44), Math.floor(r() * 44), alpha("#4a3520", 0.35));
      }
    }
    plate.finish();

    const stain = new Canvas(b, "decal_stain", 64, 48, "assets/board/decal_stain.png");
    {
      const p = stain.pen;
      const r = rng("stain");
      for (let i = 0; i < 16; i++) {
        const x = 8 + Math.floor(r() * 48);
        const y = 6 + Math.floor(r() * 36);
        p.disc(x, y, 3 + Math.floor(r() * 8), alpha("#080b0e", 0.16));
      }
      for (let i = 0; i < 26; i++) {
        p.disc(10 + Math.floor(r() * 44), 8 + Math.floor(r() * 32), 1 + Math.floor(r() * 3),
          alpha(r() < 0.5 ? "#3a2a14" : "#05070a", 0.22));
      }
    }
    stain.finish();
  }

  // ----------------------------------------------------------- the feeder vent
  {
    const c = new Canvas(b, "entry", 40, 40, "assets/board/entry.png");
    const p = c.pen;
    const E = PAL.entry;
    p.rect(4, 4, 32, 32, "#0c1218");
    p.rect(5, 5, 30, 30, "#161f28");
    p.outline(4, 4, 32, 32, mix(E, "#0c1218", 0.55));
    // torn housing plates
    for (const [x, y, w, h] of [[6, 6, 12, 6], [22, 6, 12, 6], [6, 28, 12, 6], [22, 28, 12, 6]]) {
      p.rect(x, y, w, h, "#28323c");
      p.line(x, y, x + w - 1, y, "#3d4954");
      p.rect(x + 2, y + 2, 3, 2, "#171f27");
    }
    // the blown aperture
    p.disc(20, 20, 11, "#07131b");
    p.ring(20, 20, 11, mix(E, "#0a1016", 0.4));
    p.disc(20, 20, 9, mix(E, "#061019", 0.78));
    p.disc(20, 20, 6, mix(E, "#0a1a26", 0.45));
    p.disc(20, 20, 4, shade(E, 0.9));
    p.disc(20, 20, 2, PAL.arcCore);
    // arcs spilling out of the vent
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      p.bolt(20 + Math.cos(a) * 4, 20 + Math.sin(a) * 4,
        20 + Math.cos(a) * 13, 20 + Math.sin(a) * 13,
        alpha(mix(E, PAL.arcCore, 0.4), 0.85), 2, `entry${i}`, 3);
    }
    p.ring(20, 20, 14, alpha(E, 0.3));
    c.finish();
  }

  // -------------------------------------------------------- grounding collector
  {
    const c = new Canvas(b, "collector", 40, 40, "assets/board/collector.png");
    const p = c.pen;
    const R = PAL.collector;
    p.rect(3, 3, 34, 34, "#0d0f12");
    p.rect(4, 4, 32, 32, "#1a1417");
    p.outline(3, 3, 34, 34, mix(R, "#0d0f12", 0.45));
    // hazard chevrons around the rim
    for (let i = 0; i < 34; i += 6) {
      p.line(4 + i, 4, 4 + i + 4, 4, R);
      p.line(4 + i, 35, 4 + i + 4, 35, R);
      p.line(4, 4 + i, 4, 4 + i + 4, R);
      p.line(35, 4 + i, 35, 4 + i + 4, R);
    }
    // the sink grate
    p.disc(20, 20, 13, "#120d10");
    p.ring(20, 20, 13, mix(R, "#120d10", 0.5));
    for (let i = -12; i <= 12; i += 3) {
      p.line(20 + i, 20 - Math.round(Math.sqrt(Math.max(0, 144 - i * i))),
        20 + i, 20 + Math.round(Math.sqrt(Math.max(0, 144 - i * i))),
        alpha("#2a2026", 0.9));
    }
    p.disc(20, 20, 7, "#0b0709");
    p.ring(20, 20, 7, alpha(R, 0.8));
    p.disc(20, 20, 4, mix(R, "#000000", 0.35));
    p.disc(20, 20, 2, shade(R, 1.4));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.6;
      p.bolt(20, 20, 20 + Math.cos(a) * 12, 20 + Math.sin(a) * 12,
        alpha(R, 0.55), 2, `coll${i}`, 3);
    }
    c.finish();
  }

  // ------------------------------------------------------------ waypoint pylon
  {
    const c = new Canvas(b, "pylon", 20, 20, "assets/board/pylon.png");
    const p = c.pen;
    const F = PAL.flow;
    p.rect(4, 12, 12, 5, "#161d24");
    p.rect(5, 13, 10, 3, "#232e38");
    p.line(5, 13, 14, 13, "#374754");
    // mast
    p.rect(9, 3, 2, 10, "#2c3742");
    p.line(9, 3, 9, 12, "#43525f");
    p.disc(10, 3, 2, mix(F, "#0e141a", 0.25));
    p.px(10, 3, PAL.arcCore);
    // insulator discs
    for (const y of [6, 8, 10]) {
      p.line(7, y, 12, y, alpha(F, 0.85));
    }
    p.line(3, 17, 16, 17, alpha(F, 0.35));
    c.finish();
  }

  // ----------------------------------------------- transformer housing plating
  {
    const c = new Canvas(b, "housing", 20, 20, "assets/board/housing.png");
    const p = c.pen;
    const H = PAL.housing;
    p.fillAll(H);
    p.rect(0, 0, 20, 2, shade(H, 1.28));
    p.rect(0, 18, 20, 2, shade(H, 0.62));
    // cooling fins
    for (let x = 2; x < 20; x += 4) {
      p.line(x, 3, x, 16, shade(H, 0.74));
      p.line(x + 1, 3, x + 1, 16, shade(H, 1.12));
    }
    p.px(1, 1, shade(H, 1.5));
    p.px(18, 18, shade(H, 0.5));
    c.finish();
  }
  {
    // a heavier lid tile for the housing's top row
    const c = new Canvas(b, "housing_top", 20, 20, "assets/board/housing_top.png");
    const p = c.pen;
    const H = PAL.housing;
    p.fillAll(shade(H, 1.1));
    p.rect(0, 0, 20, 4, shade(H, 1.35));
    p.rect(0, 4, 20, 1, shade(H, 0.6));
    p.rect(2, 7, 16, 9, shade(H, 0.8));
    p.outline(2, 7, 16, 9, shade(H, 1.3));
    p.disc(6, 11, 2, shade(H, 1.45));
    p.disc(13, 11, 2, shade(H, 1.45));
    p.px(6, 11, "#12161b");
    p.px(13, 11, "#12161b");
    c.finish();
  }

  // ------------------------------------------------------------- projectiles
  const shots = {
    capacitor: (p, C) => {
      p.rect(2, 3, 8, 2, alpha(C, 0.55));
      p.rect(5, 3, 8, 2, C);
      p.rect(9, 2, 6, 4, shade(C, 1.2));
      p.rect(11, 3, 4, 2, PAL.arcCore);
      p.px(15, 4, PAL.arcCore);
      p.px(1, 4, alpha(C, 0.3));
    },
    emitter: (p, C) => {
      p.rect(3, 3, 6, 2, alpha(C, 0.5));
      p.rect(7, 3, 5, 2, C);
      p.rect(10, 2, 4, 4, shade(C, 1.25));
      p.px(14, 4, PAL.arcCore);
    },
    discharge: (p, C) => {
      p.rect(1, 2, 8, 4, alpha(C, 0.45));
      p.rect(4, 1, 8, 6, alpha(C, 0.8));
      p.rect(7, 0, 7, 8, C);
      p.rect(9, 2, 5, 4, shade(C, 1.25));
      p.rect(11, 3, 4, 2, PAL.arcCore);
      p.px(15, 4, PAL.arcCore);
      p.bolt(2, 4, 8, 1, alpha(C, 0.6), 1.5, "dsh", 2);
      p.bolt(2, 4, 8, 7, alpha(C, 0.6), 1.5, "dsh2", 2);
    },
    choke: (p, C) => {
      p.rect(3, 2, 7, 4, alpha(C, 0.5));
      p.rect(7, 3, 5, 2, C);
      p.ring(12, 4, 3, C);
      p.px(12, 4, PAL.arcCore);
      p.px(15, 4, alpha(C, 0.6));
    },
    rectifier: (p, C) => {
      p.rect(2, 3, 7, 2, alpha(C, 0.45));
      p.rect(6, 2, 6, 4, C);
      p.disc(13, 4, 2, shade(C, 1.3));
      p.px(13, 4, "#ffe9c8");
      p.px(15, 4, alpha(C, 0.5));
    },
  };
  for (const [k, fn] of Object.entries(shots)) {
    const c = new Canvas(b, `shot_${k}`, 17, 9, `assets/projectiles/${k}.png`);
    fn(c.pen, PAL[k]);
    c.finish();
  }

  // ------------------------------------------------------- the scrap-press cycle
  {
    const frames = 6;
    const sh = new Sheet(b, "press", 48, 48, frames, "assets/fx/press/press_{frame}.png");
    for (let f = 0; f < frames; f++) {
      const p = sh.frame(f);
      const drop = f < 3 ? f * 6 : 18 - (f - 3) * 6;
      // frame rails
      p.rect(4, 2, 4, 44, "#20272f");
      p.rect(40, 2, 4, 44, "#20272f");
      p.rect(4, 2, 4, 2, "#3b4753");
      p.rect(40, 2, 4, 2, "#3b4753");
      // the ram
      p.rect(10, 2 + drop, 28, 12, "#2b343e");
      p.rect(11, 3 + drop, 26, 10, "#414d59");
      p.rect(11, 3 + drop, 26, 2, "#5f6d7b");
      p.rect(14, 13 + drop, 20, 3, "#232b33");
      p.rect(16, 15 + drop, 16, 2, PAL.charge);
      // the anvil and the rock on it
      p.rect(8, 38, 32, 8, "#1a2027");
      p.rect(9, 39, 30, 6, "#2a333c");
      p.rect(14, 30, 20, 8, mix(PAL.blocker, "#000000", 0.2));
      p.rect(15, 31, 18, 6, PAL.blocker);
      p.px(18, 33, shade(PAL.blocker, 1.5));
      if (f >= 2 && f <= 4) {
        const k = f - 2;
        for (let i = 0; i < 7; i++) {
          const a = Math.PI + (i / 6) * Math.PI;
          const rr = 6 + k * 6;
          p.bolt(24, 30, 24 + Math.cos(a) * rr, 30 + Math.sin(a) * rr * 0.6,
            alpha(PAL.charge, 0.9 - k * 0.25), 2, `pr${f}${i}`, 2);
        }
        p.disc(24, 31, 4 + k * 3, alpha(PAL.arcCore, 0.5 - k * 0.15));
      }
      if (f === 5) {
        p.rect(15, 31, 18, 6, mix(PAL.blocker, PAL.charge, 0.3));
      }
    }
    sh.finish();
  }

  // ---------------------------------------------------------------- HUD icons
  icon(b, "charge", (p) => {
    p.line(9, 1, 4, 8, PAL.charge);
    p.line(10, 1, 5, 8, PAL.charge);
    p.rect(4, 8, 6, 1, PAL.charge);
    p.line(8, 8, 4, 15, shade(PAL.charge, 0.85));
    p.line(9, 8, 5, 15, shade(PAL.charge, 0.85));
    p.line(9, 2, 6, 7, "#fff3c4");
    p.px(6, 12, "#fff3c4");
  });
  icon(b, "integrity", (p) => {
    const C = PAL.integrity;
    p.rect(3, 2, 10, 7, mix(C, "#08131a", 0.55));
    p.rect(4, 3, 8, 6, mix(C, "#0a1a22", 0.3));
    p.line(4, 9, 11, 9, mix(C, "#08131a", 0.4));
    p.line(5, 10, 10, 10, mix(C, "#08131a", 0.4));
    p.line(6, 11, 9, 11, mix(C, "#08131a", 0.4));
    p.line(7, 12, 8, 12, mix(C, "#08131a", 0.4));
    p.line(8, 3, 5, 8, C);
    p.line(8, 3, 11, 8, C);
    p.rect(6, 7, 5, 1, C);
    p.px(8, 10, C);
    p.outline(3, 2, 10, 7, C);
  });
  const glyphs = {
    capacitor: (p, C) => { p.rect(4, 3, 2, 10, C); p.rect(10, 3, 2, 10, C); p.rect(6, 7, 4, 2, alpha(C, 0.5)); },
    coil: (p, C) => { for (let y = 4; y < 12; y += 2) p.line(4, y, 11, y, C); p.rect(7, 1, 2, 3, C); p.disc(8, 14, 1, C); },
    emitter: (p, C) => { p.disc(4, 8, 2, C); for (let i = 0; i < 3; i++) p.line(6, 8, 13, 3 + i * 5, C); },
    arcnode: (p, C) => { p.ring(8, 8, 6, C); p.ring(8, 8, 3, C); p.px(8, 8, C); },
    discharge: (p, C) => { p.rect(2, 5, 6, 6, C); p.rect(8, 7, 6, 2, C); p.rect(13, 5, 2, 6, C); },
    choke: (p, C) => { p.rect(2, 3, 8, 2, C); p.rect(2, 11, 8, 2, C); p.rect(2, 3, 2, 10, C); p.px(12, 8, C); p.px(14, 8, C); },
    rectifier: (p, C) => { for (let i = 0; i <= 6; i++) p.line(3 + i, 8 - (6 - i), 3 + i, 8 + (6 - i), C); p.rect(11, 2, 2, 12, C); },
    regulator: (p, C) => { p.ring(8, 8, 6, C); p.disc(8, 8, 2, C); p.px(8, 1, C); p.px(2, 12, C); p.px(14, 12, C); },
  };
  for (const [k, fn] of Object.entries(glyphs)) icon(b, `type_${k}`, (p) => fn(p, PAL[k]));
  icon(b, "type_combo", (p) => {
    const C = PAL.combo;
    p.line(8, 1, 2, 8, C); p.line(8, 1, 14, 8, C);
    p.line(2, 8, 8, 15, C); p.line(14, 8, 8, 15, C);
    p.disc(8, 8, 2, C); p.px(8, 8, PAL.arcCore);
  });
  const loadGlyphs = {
    mote: (p, C) => { p.disc(8, 8, 5, C); p.px(8, 8, PAL.arcCore); },
    spark: (p, C) => { p.line(3, 12, 9, 4, C); p.line(4, 12, 10, 4, C); p.line(9, 4, 13, 4, C); },
    slug: (p, C) => { p.rect(2, 4, 12, 8, C); p.rect(4, 6, 8, 4, PAL.substrate); },
    cluster: (p, C) => { p.disc(5, 6, 2, C); p.disc(11, 6, 2, C); p.disc(8, 11, 2, C); },
    filament: (p, C) => { p.line(2, 8, 14, 8, C); p.disc(8, 8, 3, C); p.line(5, 4, 11, 4, alpha(C, 0.6)); p.line(5, 12, 11, 12, alpha(C, 0.6)); },
    dynamo: (p, C) => { p.ring(8, 8, 7, C); p.disc(8, 8, 4, C); p.px(8, 8, PAL.arcCore); p.px(1, 8, C); p.px(15, 8, C); },
  };
  for (const [k, fn] of Object.entries(loadGlyphs)) {
    icon(b, `load_${k}`, (p) => fn(p, k === "dynamo" ? PAL.dynamo : PAL.load));
  }

  b.run();
}

function icon(b, name, fn) {
  const c = new Canvas(b, `icon_${name}`, 16, 16, `assets/icons/${name}.png`);
  fn(c.pen);
  c.finish();
}

if (import.meta.url === `file://${process.argv[1]}`) generateBoard();
