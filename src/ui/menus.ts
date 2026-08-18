/**
 * Every menu and state screen: title, map select (with a preview of each map's
 * waypoint layout), difficulty select, how-to-play, the pause overlay, victory and
 * overload. All drawn in code in the palette and monospace type.
 */

import {
  C, COLS, DIFFICULTIES, DIFFICULTY_ORDER, MAPS, MAP_ORDER, ROWS, STAGE_H, STAGE_W,
  type Difficulty, type MapDef, type MapId,
} from "../core/data";
import type { Game } from "../core/game";
import { menuButtons, type Btn, type Rect } from "./layout";
import { button, glow, panel, roundRect, rule, text, withAlpha } from "./theme";
import { wrap } from "./hud";

export interface MenuView {
  time: number;
  hoverAction: string | null;
}

const TITLE_COLORS = [
  C.entry, C.entry, C.capacitor, "#8fa6ff", C.coil, "#c48cff",
  "#e08cc8", C.rectifier, C.charge, "#ffd75a", C.q5, C.q5,
];

export function drawMenus(ctx: CanvasRenderingContext2D, g: Game, view: MenuView): void {
  switch (g.screen) {
    case "title": return drawTitle(ctx, g, view);
    case "mapselect": return drawMapSelect(ctx, g, view);
    case "difficultyselect": return drawDifficultySelect(ctx, g, view);
    case "howto": return drawHowTo(ctx, g, view);
    case "paused": return drawPause(ctx, g, view);
    case "victory": return drawVictory(ctx, g, view);
    case "overload": return drawOverload(ctx, g, view);
    default: return;
  }
}

function backdrop(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.fillStyle = C.void;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  // a dim slice of yard behind the menu
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = C.grid;
  for (let y = 16; y < STAGE_H; y += 32) {
    for (let x = 16; x < STAGE_W; x += 32) {
      const d = Math.hypot(x - STAGE_W / 2, y - STAGE_H / 2);
      const a = 0.25 + 0.25 * Math.sin(time * 1.1 - d * 0.012);
      ctx.globalAlpha = a * 0.5;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  ctx.restore();
}

function footer(ctx: CanvasRenderingContext2D, hint: string): void {
  text(ctx, hint, STAGE_W / 2, STAGE_H - 44, {
    size: 10, color: C.text3, align: "center", tracking: 2,
  });
}

function menuItem(
  ctx: CanvasRenderingContext2D,
  b: Btn,
  active: boolean,
  size = 22,
): void {
  const col = active ? C.charge : C.text;
  if (active) {
    glow(ctx, b.x + b.w / 2, b.y + b.h / 2, 150, C.charge, 0.09);
    text(ctx, "►", b.x + 12, b.y + b.h / 2 + 1, {
      size: 13, color: C.charge, baseline: "middle",
    });
    text(ctx, "◄", b.x + b.w - 12, b.y + b.h / 2 + 1, {
      size: 13, color: C.charge, align: "right", baseline: "middle",
    });
  }
  text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, {
    size, color: col, align: "center", baseline: "middle", weight: 700, tracking: 5,
  });
}

// ---------------------------------------------------------------------- title

function drawTitle(ctx: CanvasRenderingContext2D, g: Game, view: MenuView): void {
  backdrop(ctx, view.time);
  const title = "ARC FOUNDRY";
  const size = 72;
  ctx.save();
  ctx.font = `700 ${size}px ui-monospace, monospace`;
  (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "12px";
  const w = ctx.measureText(title).width;
  let x = STAGE_W / 2 - w / 2;
  ctx.textBaseline = "alphabetic";
  const glyphs: { ch: string; x: number; w: number; col: string }[] = [];
  for (let i = 0; i < title.length; i++) {
    const ch = title[i];
    const col = TITLE_COLORS[Math.min(TITLE_COLORS.length - 1, i)];
    const cw = ctx.measureText(ch).width + 12;
    glyphs.push({ ch, x, w: cw, col });
    x += cw;
  }
  // the arc glow behind each letter, drawn additively so it blooms cleanly
  for (const g of glyphs) {
    if (g.ch === " ") continue;
    const pulse = 0.34 + 0.1 * Math.sin(view.time * 1.6 + g.x * 0.02);
    glow(ctx, g.x + g.w / 2 - 6, 222, size * 0.72, g.col, pulse);
  }
  for (const g of glyphs) {
    ctx.fillStyle = g.col;
    ctx.fillText(g.ch, g.x, 250);
  }
  ctx.restore();

  text(ctx, "SALVAGE THE SURGE", STAGE_W / 2, 300, {
    size: 13, color: C.text2, align: "center", tracking: 6,
  });

  const btns = menuButtons(g);
  btns.forEach((b, i) => menuItem(ctx, b, g.menuIndex === i || view.hoverAction === b.action));
  footer(ctx, "↑↓ SELECT   ENTER CONFIRM   MOUSE OK");
}

// ----------------------------------------------------------------- map select

function drawMapSelect(ctx: CanvasRenderingContext2D, g: Game, view: MenuView): void {
  backdrop(ctx, view.time);
  text(ctx, "SELECT MAP", STAGE_W / 2, 78, {
    size: 32, color: C.text, align: "center", weight: 700, tracking: 8,
  });
  text(ctx, "EVERY MAP PLAYS THE SAME CAMPAIGN — ONLY THE TOPOLOGY DIFFERS",
    STAGE_W / 2, 106, { size: 10, color: C.text3, align: "center", tracking: 2 });

  const btns = menuButtons(g);
  MAP_ORDER.forEach((id, i) => {
    const b = btns[i];
    const active = g.menuIndex === i || view.hoverAction === b.action;
    const m = MAPS[id];
    panel(ctx, b, {
      fill: withAlpha(C.panel, active ? 0.95 : 0.6),
      stroke: active ? C.charge : withAlpha(C.grid, 1),
      lineWidth: active ? 2 : 1,
      radius: 6,
    });
    drawMapPreview(ctx, m, { x: b.x + 18, y: b.y + 22, w: b.w - 36, h: 202 });
    text(ctx, m.name, b.x + 20, b.y + 262, {
      size: 17, color: active ? C.charge : C.text, weight: 700, tracking: 0.5,
    });
    text(ctx, m.subtitle, b.x + 20, b.y + 284, {
      size: 10, color: C.integrity, tracking: 2,
    });
    wrap(ctx, m.blurb, b.x + 20, b.y + 308, b.w - 40, 15, { size: 10, color: C.text2 });
  });

  const back = btns[btns.length - 1];
  button(ctx, back, back.label, {
    hot: g.menuIndex === btns.length - 1 || view.hoverAction === "back",
    accent: C.text2, size: 12,
  });
  footer(ctx, "↑↓ / ← → SELECT   ENTER CONFIRM   ESC BACK   MOUSE OK");
}

/** A miniature of a map's waypoint chain (and Map C's fixed housings). */
export function drawMapPreview(ctx: CanvasRenderingContext2D, m: MapDef, r: Rect): void {
  panel(ctx, r, { fill: "#0d1218", stroke: withAlpha(C.grid, 1), radius: 3 });
  const sx = r.w / COLS;
  const sy = r.h / ROWS;
  const px = (c: number) => r.x + (c + 0.5) * sx;
  const py = (row: number) => r.y + (row + 0.5) * sy;
  for (const [c0, r0, c1, r1] of m.housings) {
    ctx.fillStyle = withAlpha(C.housing, 0.9);
    ctx.fillRect(px(c0) - sx / 2, py(r0) - sy / 2, (c1 - c0 + 1) * sx, (r1 - r0 + 1) * sy);
    ctx.strokeStyle = withAlpha("#4a5764", 0.8);
    ctx.strokeRect(px(c0) - sx / 2, py(r0) - sy / 2, (c1 - c0 + 1) * sx, (r1 - r0 + 1) * sy);
  }
  const chain: [number, number][] = [m.entry, ...m.waypoints, m.collector];
  ctx.save();
  ctx.strokeStyle = withAlpha(C.entry, 0.85);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  chain.forEach(([c, row], i) => {
    const X = px(c);
    const Y = py(row);
    if (i === 0) ctx.moveTo(X, Y);
    else ctx.lineTo(X, Y);
  });
  ctx.stroke();
  ctx.restore();
  m.waypoints.forEach(([c, row]) => {
    ctx.fillStyle = C.entry;
    ctx.beginPath();
    ctx.arc(px(c), py(row), 3, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = C.charge;
  ctx.beginPath();
  ctx.arc(px(m.entry[0]), py(m.entry[1]), 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.collector;
  ctx.beginPath();
  ctx.arc(px(m.collector[0]), py(m.collector[1]), 4, 0, Math.PI * 2);
  ctx.fill();
}

// ---------------------------------------------------------- difficulty select

function drawDifficultySelect(
  ctx: CanvasRenderingContext2D,
  g: Game,
  view: MenuView,
): void {
  backdrop(ctx, view.time);
  text(ctx, "SELECT DIFFICULTY", STAGE_W / 2, 78, {
    size: 32, color: C.text, align: "center", weight: 700, tracking: 8,
  });
  text(ctx, "DIFFICULTY CHANGES ONLY THE WAVE COUNT AND HOW TOUGH THE LOAD GROWS",
    STAGE_W / 2, 106, { size: 10, color: C.text3, align: "center", tracking: 2 });

  const btns = menuButtons(g);
  DIFFICULTY_ORDER.forEach((id: Difficulty, i) => {
    const b = btns[i];
    const d = DIFFICULTIES[id];
    const active = g.menuIndex === i || view.hoverAction === b.action;
    panel(ctx, b, {
      fill: withAlpha(C.panel, active ? 0.95 : 0.6),
      stroke: active ? C.charge : withAlpha(C.grid, 1),
      lineWidth: active ? 2 : 1,
      radius: 6,
    });
    text(ctx, d.name, b.x + 22, b.y + 46, {
      size: 26, color: active ? C.charge : C.text, weight: 700, tracking: 4,
    });
    rule(ctx, b.x + 22, b.y + 62, b.x + b.w - 22, C.grid);
    text(ctx, "WAVES", b.x + 22, b.y + 90, { size: 10, color: C.text3, tracking: 1.5 });
    text(ctx, String(d.waves), b.x + b.w - 22, b.y + 92, {
      size: 22, color: C.integrity, align: "right", weight: 700,
    });
    text(ctx, "MILESTONE BOSSES", b.x + 22, b.y + 118, {
      size: 10, color: C.text3, tracking: 1.5,
    });
    text(ctx, `${Math.round(d.waves / 2)} · ${d.waves}`, b.x + b.w - 22, b.y + 118, {
      size: 12, color: C.dynamo, align: "right", weight: 700,
    });
    text(ctx, "ENEMY TOUGHNESS", b.x + 22, b.y + 146, {
      size: 10, color: C.text3, tracking: 1.5,
    });
    // a compact read of the HP curve this difficulty produces
    const bars: [string, number][] = [
      ["W1", hpAt(1, d.baseMult, d.k, d.c, d.r)],
      [`W${Math.round(d.waves / 2)}`, hpAt(Math.round(d.waves / 2), d.baseMult, d.k, d.c, d.r)],
      [`W${d.waves}`, hpAt(d.waves, d.baseMult, d.k, d.c, d.r)],
    ];
    const maxv = hpAt(60, 0.24, 1.3, 0.22, 1.15);
    bars.forEach(([label, v], bi) => {
      const yy = b.y + 168 + bi * 26;
      text(ctx, label, b.x + 22, yy + 11, { size: 9, color: C.text2 });
      const bx = b.x + 58;
      const bw = b.w - 58 - 74;
      const frac = Math.min(1, Math.log10(1 + v) / Math.log10(1 + maxv));
      ctx.fillStyle = withAlpha(C.grid, 1);
      ctx.fillRect(bx, yy, bw, 10);
      ctx.fillStyle = bi === 2 ? C.alert : bi === 1 ? C.charge : C.integrity;
      ctx.fillRect(bx, yy, bw * frac, 10);
      text(ctx, `${Math.round(v)} hp`, b.x + b.w - 22, yy + 9, {
        size: 8, color: C.text3, align: "right",
      });
    });
    wrap(ctx, d.blurb, b.x + 22, b.y + 268, b.w - 44, 15, { size: 10, color: C.text2 });
    text(ctx, "CHARGE 10 · INTEGRITY 20 · 5 STAMPS — IDENTICAL AT EVERY DIFFICULTY",
      b.x + 22, b.y + 356, { size: 8, color: C.text3, tracking: 0.4 });
  });

  const back = btns[btns.length - 1];
  button(ctx, back, back.label, {
    hot: g.menuIndex === btns.length - 1 || view.hoverAction === "back",
    accent: C.text2, size: 12,
  });
  footer(ctx, "↑↓ / ← → SELECT   ENTER CONFIRM   ESC BACK   MOUSE OK");
}

function hpAt(w: number, baseMult: number, k: number, c: number, r: number): number {
  return 44 * baseMult * (1 + k * (w - 1) + c * (Math.pow(r, w - 1) - 1));
}

// ------------------------------------------------------------------ how to play

const HOWTO: [string, string[]][] = [
  ["THE GOAL", [
    "The Load spills out of the feeder vent and crawls to the grounding collector.",
    "Every unit that grounds out costs Grid Integrity; at 0 the grid overloads and the run ends.",
    "Clear the final wave with integrity left and you win — then an invincible Overload Dynamo",
    "walks your maze once and the damage it takes is your Maze Rating, the run's only score.",
  ]],
  ["THE SCRAP-PRESS", [
    "Each level you get 5 rock stamps. Placing is FREE. A rock rolls a random component type",
    "at a random quality the instant it LANDS — not when you pull the press.",
    "Then you take the level's ONE harvest: KEEP a roll, DOWNGRADE it a tier, or COMBINE a roll",
    "into something stronger. There is no SEND button: committing the harvest starts the wave.",
    "Every rock you did not harvest hardens into an inert blocker — a wall that never fires.",
  ]],
  ["THE MAZE", [
    "Every component, candidate and blocker is a wall. The Load must reach each numbered",
    "waypoint in order, taking the shortest open route around whatever you have built,",
    "so building LENGTHENS its route. A placement that would seal any leg is refused.",
    "Waypoint platforms are 4 tiles you can walk over but never build on.",
    "The Filament flyer appears every 4th wave and ignores the maze entirely.",
  ]],
  ["CLIMBING", [
    "Two matching components (same TYPE and same QUALITY) COMBINE into one a tier higher,",
    "free: Scrap → Tuned → Charged → Primed → Tesla-Prime, and damage climbs x3 / x9 / x40 / x110.",
    "A recipe of specific parts assembles a COMBINATION TOWER — the strongest thing on the board.",
    "UPGRADE QUALITY refines the press so it rolls higher tiers. Combining standing towers,",
    "refining and upgrading combos all work mid-wave; stamping and keeping do not.",
  ]],
];

const KEYS: [string, string][] = [
  ["B", "pull the scrap-press"],
  ["K", "keep the selected roll (sends the wave)"],
  ["G", "downgrade it one tier (sends the wave)"],
  ["C", "combine the selection"],
  ["U", "upgrade quality / upgrade the selected combo"],
  ["T", "cycle targeting"],
  ["X / DEL", "dismantle (build phase)"],
  ["SHIFT+CLICK", "add a piece to the combine set"],
  ["SPACE", "pause in place (during a wave)"],
  ["F", "speed 1x / 2x / 4x / 8x"],
  ["V", "combination recipe book"],
  ["L", "tower damage leaderboard"],
  ["M", "mute"],
  ["`", "debug overlay"],
  ["ESC", "cancel / deselect / pause menu"],
];

function drawHowTo(ctx: CanvasRenderingContext2D, g: Game, view: MenuView): void {
  backdrop(ctx, view.time);
  text(ctx, "HOW TO PLAY", STAGE_W / 2, 62, {
    size: 28, color: C.text, align: "center", weight: 700, tracking: 8,
  });
  let y = 100;
  for (const [head, lines] of HOWTO) {
    text(ctx, head, 74, y, { size: 12, color: C.charge, weight: 700, tracking: 3 });
    y += 16;
    for (const l of lines) {
      text(ctx, l, 74, y, { size: 10.5, color: C.text2 });
      y += 14;
    }
    y += 12;
  }
  const kx = 760;
  text(ctx, "CONTROLS", kx, 100, { size: 12, color: C.charge, weight: 700, tracking: 3 });
  text(ctx, "MOUSE ALONE DRIVES EVERYTHING", kx, 116, { size: 9, color: C.text3 });
  let ky = 138;
  for (const [k, d] of KEYS) {
    panel(ctx, { x: kx, y: ky - 11, w: 92, h: 15 }, {
      fill: withAlpha(C.integrity, 0.1), stroke: withAlpha(C.integrity, 0.35), radius: 2,
    });
    text(ctx, k, kx + 46, ky, { size: 9, color: C.integrity, align: "center", weight: 700 });
    text(ctx, d, kx + 102, ky, { size: 10, color: C.text2 });
    ky += 20;
  }

  const b = menuButtons(g)[0];
  button(ctx, b, b.label, { hot: true, accent: C.charge, size: 12 });
}

// ---------------------------------------------------------------------- pause

function drawPause(ctx: CanvasRenderingContext2D, g: Game, view: MenuView): void {
  ctx.fillStyle = withAlpha(C.void, 0.72);
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  const box: Rect = { x: 440, y: 200, w: 400, h: 300 };
  panel(ctx, box, {
    fill: withAlpha("#101720", 0.97), stroke: withAlpha(C.integrity, 0.5), radius: 8,
  });
  text(ctx, "PAUSED", STAGE_W / 2, 252, {
    size: 30, color: C.text, align: "center", weight: 700, tracking: 8,
  });
  const btns = menuButtons(g);
  btns.forEach((b, i) => {
    button(ctx, b, b.label, {
      hot: g.menuIndex === i || view.hoverAction === b.action,
      accent: b.action === "quit" ? C.alert : C.integrity,
      size: 13,
    });
  });
  text(ctx, "THE YARD IS FROZEN BEHIND THIS MENU", STAGE_W / 2, 478, {
    size: 9, color: C.text3, align: "center", tracking: 1.5,
  });
}

// ---------------------------------------------------------- victory / overload

function endBox(ctx: CanvasRenderingContext2D): Rect {
  const box: Rect = { x: 400, y: 170, w: 480, h: 380 };
  ctx.fillStyle = withAlpha(C.void, 0.62);
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  ctx.save();
  ctx.shadowColor = withAlpha("#000000", 0.8);
  ctx.shadowBlur = 40;
  panel(ctx, box, { fill: withAlpha("#111922", 0.98), stroke: withAlpha(C.grid, 1), radius: 10 });
  ctx.restore();
  return box;
}

function drawVictory(ctx: CanvasRenderingContext2D, g: Game, view: MenuView): void {
  const box = endBox(ctx);
  text(ctx, "GRID HELD", STAGE_W / 2, box.y + 52, {
    size: 12, color: C.integrity, align: "center", tracking: 5,
  });
  ctx.save();
  ctx.shadowColor = withAlpha(C.q5, 0.8);
  ctx.shadowBlur = 24;
  text(ctx, "VICTORY", STAGE_W / 2, box.y + 106, {
    size: 44, color: C.q5, align: "center", weight: 700, tracking: 6,
  });
  ctx.restore();
  text(ctx, "MAZE RATING", STAGE_W / 2, box.y + 148, {
    size: 11, color: C.text3, align: "center", tracking: 3,
  });
  text(ctx, Math.round(g.mazeRating).toLocaleString(), STAGE_W / 2, box.y + 190, {
    size: 36, color: C.charge, align: "center", weight: 700, tracking: 2,
  });
  text(ctx, `WAVES SURVIVED  ${g.totalWaves} / ${g.totalWaves}`, STAGE_W / 2, box.y + 224, {
    size: 12, color: C.text, align: "center", tracking: 1.5,
  });
  text(ctx, `GRID INTEGRITY REMAINING  ${Math.max(0, Math.floor(g.integrity))}`,
    STAGE_W / 2, box.y + 246, { size: 12, color: C.integrity, align: "center", tracking: 1.5 });
  text(ctx, "TOTAL DAMAGE YOUR MAZE DEALT THE INVINCIBLE OVERLOAD DYNAMO",
    STAGE_W / 2, box.y + 274, { size: 8, color: C.text3, align: "center", tracking: 1 });
  drawEndButtons(ctx, g, view);
}

function drawOverload(ctx: CanvasRenderingContext2D, g: Game, view: MenuView): void {
  const box = endBox(ctx);
  text(ctx, "GRID OVERLOAD", STAGE_W / 2, box.y + 52, {
    size: 12, color: C.alert, align: "center", tracking: 5,
  });
  ctx.save();
  ctx.shadowColor = withAlpha(C.alert, 0.85);
  ctx.shadowBlur = 26 + 6 * Math.sin(view.time * 3);
  text(ctx, "OVERLOAD", STAGE_W / 2, box.y + 112, {
    size: 46, color: C.alert, align: "center", weight: 700, tracking: 6,
  });
  ctx.restore();
  text(ctx, `REACHED WAVE ${Math.max(1, g.wave)} / ${g.totalWaves}`, STAGE_W / 2, box.y + 190, {
    size: 22, color: C.text, align: "center", weight: 700, tracking: 3,
  });
  text(ctx, "THE GRID OVERLOADED — NO MAZE RATING", STAGE_W / 2, box.y + 226, {
    size: 11, color: C.text3, align: "center", tracking: 1.5,
  });
  text(ctx, "A DEFEAT NEVER REACHES THE POST-FINAL FINALE", STAGE_W / 2, box.y + 248, {
    size: 8, color: C.text3, align: "center", tracking: 1,
  });
  drawEndButtons(ctx, g, view);
}

function drawEndButtons(ctx: CanvasRenderingContext2D, g: Game, view: MenuView): void {
  const btns = menuButtons(g);
  btns.forEach((b, i) => {
    button(ctx, b, b.label, {
      hot: g.menuIndex === i || view.hoverAction === b.action,
      accent: i === 0 ? C.charge : C.text2,
      size: 13,
    });
  });
}

export { roundRect, MAPS, type MapId };
