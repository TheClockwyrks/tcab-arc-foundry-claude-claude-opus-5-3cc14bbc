/**
 * The yard: the produced substrate, the fixed housings, the waypoint platforms and
 * their order numbers, the Entry and Collector, every structure with its produced
 * sprite, the Load, projectiles, and the placement / selection cues drawn in code.
 */

import {
  BOARD_H, BOARD_W, BOARD_X, BOARD_Y, C, COLS, QUALITY_COLOR,
  QUALITY_ROMAN, ROWS, TILE, UNITS, tileCX, tileCY,
} from "../core/data";
import { Tile, platformTiles } from "../core/board";
import type { Game, Structure, Unit } from "../core/game";
import type { Sprites } from "../assets";
import { glow, roundRect, text, withAlpha } from "./theme";

/**
 * The static half of the yard — substrate, grid, fixed housings and waypoint
 * platforms — baked once per map into an offscreen canvas. Re-drawing 425 substrate
 * tiles every frame is the single most expensive thing the renderer can do; blitting
 * one bitmap costs nothing.
 */
let bakedYard: { canvas: HTMLCanvasElement; key: string } | null = null;
let bakedVignette: HTMLCanvasElement | null = null;

function bakeYard(g: Game, sp: Sprites, scale: number): HTMLCanvasElement {
  const key = `${g.mapId}:${scale.toFixed(3)}`;
  if (bakedYard && bakedYard.key === key) return bakedYard.canvas;
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(BOARD_W * scale));
  cv.height = Math.max(1, Math.round(BOARD_H * scale));
  const c = cv.getContext("2d")!;
  c.setTransform(scale, 0, 0, scale, 0, -BOARD_Y * scale);
  c.imageSmoothingEnabled = false;
  drawSubstrate(c, sp);
  drawDecals(c, g, sp);
  drawGrid(c);
  drawHousings(c, g, sp);
  drawWaypointZones(c, g);
  bakedYard = { canvas: cv, key };
  return cv;
}

function bakeVignette(): HTMLCanvasElement {
  if (bakedVignette) return bakedVignette;
  const cv = document.createElement("canvas");
  cv.width = 200;
  cv.height = Math.round((200 * BOARD_H) / BOARD_W);
  const c = cv.getContext("2d")!;
  const gr = c.createRadialGradient(
    cv.width / 2, cv.height / 2, cv.height * 0.22,
    cv.width / 2, cv.height / 2, cv.width * 0.72,
  );
  gr.addColorStop(0, "rgba(0,0,0,0)");
  gr.addColorStop(1, "rgba(0,0,0,0.42)");
  c.fillStyle = gr;
  c.fillRect(0, 0, cv.width, cv.height);
  bakedVignette = cv;
  return cv;
}

export interface BoardView {
  hoverStruct: number | null;
  spotlight: number | null;
  showPath: boolean;
  time: number;
  /** Interpolation fraction into the current tick, for smooth motion. */
  alpha: number;
  /** Logical-pixel -> device-pixel scale, so the yard bakes at native resolution. */
  scale: number;
}

export function drawBoard(
  ctx: CanvasRenderingContext2D,
  g: Game,
  sp: Sprites,
  view: BoardView,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);
  ctx.clip();

  const yard = bakeYard(g, sp, view.scale);
  ctx.drawImage(yard, BOARD_X, BOARD_Y, BOARD_W, BOARD_H);
  drawFlow(ctx, g, view);
  drawEndpoints(ctx, g, sp, view.time);
  drawStructures(ctx, g, sp, view);
  drawUnits(ctx, g, sp, view);
  drawProjectiles(ctx, g, sp, view);
  drawSelection(ctx, g, view);
  drawHeld(ctx, g);
  drawWaypointNumbers(ctx, g);
  drawVignette(ctx);

  ctx.restore();
  // board frame
  ctx.fillStyle = C.grid;
  ctx.fillRect(BOARD_X, BOARD_Y + BOARD_H - 4, BOARD_W, 4);
}

function drawVignette(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(bakeVignette(), BOARD_X, BOARD_Y, BOARD_W, BOARD_H);
  ctx.restore();
}

// ------------------------------------------------------------------- the floor

function drawSubstrate(ctx: CanvasRenderingContext2D, sp: Sprites): void {
  ctx.fillStyle = C.substrate;
  ctx.fillRect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);
  const s = 40;
  for (let y = 0; y < BOARD_H; y += s) {
    for (let x = 0; x < BOARD_W; x += s) {
      const v = ((x / s) * 7 + (y / s) * 13) % 4;
      ctx.drawImage(sp.yard[v], BOARD_X + x, BOARD_Y + y);
    }
  }
}

/** A tiny deterministic generator so a map's floor markings never move. */
function decalRng(seed: string): () => number {
  let s = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    s ^= seed.charCodeAt(i);
    s = Math.imul(s, 16777619) >>> 0;
  }
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

/** Painted markings, trenches and stains laid on the substrate, under the grid. */
function drawDecals(ctx: CanvasRenderingContext2D, g: Game, sp: Sprites): void {
  const m = g.mapDef;
  if (!m) return;
  const r = decalRng(`decals:${m.id}`);
  const avoid: [number, number][] = [m.entry, m.collector, ...m.waypoints];
  // stencil, hazard, trench, drain, plate, stain — weighted so the loud markings
  // stay rare and the quiet stains and plates carry the texture
  const bag = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 5, 5];
  for (let i = 0; i < 24; i++) {
    const img = sp.decals[bag[Math.floor(r() * bag.length)]];
    const col = 1 + Math.floor(r() * (COLS - 2));
    const row = 1 + Math.floor(r() * (ROWS - 2));
    const quarter = Math.floor(r() * 4);
    const a = 0.55 + r() * 0.35;
    if (avoid.some(([c, rr]) => Math.abs(c - col) < 4 && Math.abs(rr - row) < 4)) continue;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(col * TILE + TILE / 2, BOARD_Y + row * TILE + TILE / 2);
    ctx.rotate((quarter * Math.PI) / 2);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }
}

function drawGrid(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.strokeStyle = C.grid;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 0; c <= COLS; c++) {
    const x = Math.round(c * TILE) + 0.5;
    ctx.moveTo(x, BOARD_Y);
    ctx.lineTo(x, BOARD_Y + ROWS * TILE);
  }
  for (let r = 0; r <= ROWS; r++) {
    const y = Math.round(BOARD_Y + r * TILE) + 0.5;
    ctx.moveTo(BOARD_X, y);
    ctx.lineTo(BOARD_X + COLS * TILE, y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawHousings(ctx: CanvasRenderingContext2D, g: Game, sp: Sprites): void {
  const m = g.mapDef;
  if (!m) return;
  for (const [c0, r0, c1, r1] of m.housings) {
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const img = r === r0 ? sp.housingTop : sp.housing;
        ctx.drawImage(img, c * TILE, BOARD_Y + r * TILE);
      }
    }
    const x = c0 * TILE;
    const y = BOARD_Y + r0 * TILE;
    const w = (c1 - c0 + 1) * TILE;
    const h = (r1 - r0 + 1) * TILE;
    ctx.save();
    ctx.strokeStyle = withAlpha("#4a5764", 0.9);
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.strokeStyle = withAlpha("#0b0e12", 0.9);
    ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
    ctx.fillStyle = withAlpha(C.text3, 0.5);
    ctx.font = "600 10px monospace";
    ctx.textAlign = "center";
    ctx.fillText("TRANSFORMER", x + w / 2, y + h / 2 + 3);
    ctx.restore();
  }
}

/** The ground route, drawn as flow chevrons pointing at the Collector. */
function drawFlow(ctx: CanvasRenderingContext2D, g: Game, view: BoardView): void {
  const strong = view.showPath;
  ctx.save();
  for (const leg of g.legs) {
    if (!leg) continue;
    const pts = leg.pts;
    if (strong) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (const p of pts) ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = withAlpha(C.entry, 0.5);
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.stroke();
    }
    // chevrons drawn straight into stage space: no per-mark save/rotate
    const step = 3;
    ctx.lineWidth = strong ? 2.2 : 1.6;
    ctx.lineCap = "round";
    for (let i = 1; i < pts.length - 1; i += step) {
      const a = pts[i];
      const b = pts[Math.min(i + 1, pts.length - 1)];
      const ux = b.x - a.x;
      const uy = b.y - a.y;
      const len = Math.hypot(ux, uy) || 1;
      const nx = ux / len;
      const ny = uy / len;
      const phase = (view.time * 0.9 - i * 0.06) % 1;
      const alpha = (strong ? 0.95 : 0.55) * (0.45 + 0.55 * Math.cos(phase * Math.PI * 2));
      ctx.strokeStyle = withAlpha(strong ? C.entry : C.flow, alpha);
      const tipX = a.x + nx * 2.5;
      const tipY = a.y + ny * 2.5;
      const bx = a.x - nx * 3.5;
      const by = a.y - ny * 3.5;
      ctx.beginPath();
      ctx.moveTo(bx - ny * 3.5, by + nx * 3.5);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(bx + ny * 3.5, by - nx * 3.5);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawWaypointZones(ctx: CanvasRenderingContext2D, g: Game): void {
  const m = g.mapDef;
  if (!m) return;
  ctx.save();
  m.waypoints.forEach(([c, r]) => {
    for (const [pc, pr] of platformTiles(c, r)) {
      const x = pc * TILE;
      const y = BOARD_Y + pr * TILE;
      ctx.fillStyle = withAlpha(C.flow, 0.22);
      ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = withAlpha(C.flow, 0.65);
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
    }
  });
  ctx.restore();
}

/** Keep an endpoint caption inside the yard even when its tile sits on an edge. */
function clampLabel(x: number, half: number): number {
  return Math.max(half + 2, Math.min(BOARD_W - half - 2, x));
}

function drawEndpoints(
  ctx: CanvasRenderingContext2D,
  g: Game,
  sp: Sprites,
  time: number,
): void {
  const m = g.mapDef;
  if (!m) return;
  const ex = tileCX(m.entry[0]);
  const ey = tileCY(m.entry[1]);
  glow(ctx, ex, ey, 46, C.entry, 0.3 + 0.08 * Math.sin(time * 2.4));
  ctx.drawImage(sp.entry, ex - 20, ey - 20);
  const cx = tileCX(m.collector[0]);
  const cy = tileCY(m.collector[1]);
  glow(ctx, cx, cy, 52, C.collector, 0.28 + 0.1 * Math.sin(time * 1.7 + 1));
  ctx.drawImage(sp.collector, cx - 20, cy - 20);
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "600 9px monospace";
  ctx.fillStyle = withAlpha(C.entry, 0.85);
  ctx.fillText("VENT", clampLabel(ex, 22), ey + 32);
  ctx.fillStyle = withAlpha(C.collector, 0.85);
  ctx.fillText("COLLECTOR", clampLabel(cx, 38), cy + 32);
  ctx.restore();
}

/** The order numbers ride on top of everything so nothing can obscure the chain. */
function drawWaypointNumbers(ctx: CanvasRenderingContext2D, g: Game): void {
  const m = g.mapDef;
  if (!m) return;
  m.waypoints.forEach(([c, r], i) => {
    const x = tileCX(c);
    const y = tileCY(r);
    ctx.save();
    roundRect(ctx, x - 9, y - 10, 18, 18, 4);
    ctx.fillStyle = withAlpha("#0a1119", 0.92);
    ctx.fill();
    ctx.strokeStyle = withAlpha(C.entry, 0.9);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    text(ctx, String(i + 1), x, y, {
      size: 12, color: C.arcCore, align: "center", baseline: "middle", weight: 700,
    });
  });
}

// -------------------------------------------------------------- the structures

function drawStructures(
  ctx: CanvasRenderingContext2D,
  g: Game,
  sp: Sprites,
  view: BoardView,
): void {
  const combinable = g.phase === "build" || g.phase === "wave" ? g.combinableIds() : new Set<number>();
  const dim = view.spotlight !== null;
  for (const s of g.structures) {
    const grey = dim && s.id !== view.spotlight;
    ctx.save();
    if (grey) ctx.filter = "grayscale(1) brightness(0.5)";
    drawStructure(ctx, g, sp, s, view, combinable.has(s.id));
    ctx.restore();
  }
}

function drawStructure(
  ctx: CanvasRenderingContext2D,
  g: Game,
  sp: Sprites,
  s: Structure,
  view: BoardView,
  combinable: boolean,
): void {
  const x = s.cx - 20;
  const y = s.cy - 20;

  if (s.kind === "blocker") {
    ctx.drawImage(sp.blocker[s.variant], x, y);
    return;
  }

  if (s.kind === "combo") {
    const id = s.comboId!;
    glow(ctx, s.cx, s.cy, 28, C.combo, 0.16);
    ctx.drawImage(sp.comboBase[id], x, y);
    drawHead(ctx, sp.comboHead[id], s.cx, s.cy, s.heading);
    if (s.fireAnim > 0) {
      const frames = sp.comboFire[id];
      const t = 1 - s.fireAnim / 0.34;
      drawFireOverlay(ctx, frames, s.cx, s.cy, s.heading, t, 0.95);
    }
    drawComboBadge(ctx, s);
  } else {
    const type = s.type!;
    const tier = (s.quality ?? 1) - 1;
    ctx.drawImage(sp.base[type][tier], x, y);
    if (type === "regulator") {
      // the support node never rotates and never fires: it plays its aura idle
      ctx.drawImage(sp.head[type][tier], x, y);
      if (s.kind === "component") {
        const frames = sp.fire[type];
        const f = Math.floor((view.time * 3.2 + s.id * 0.7) % frames.length);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.3 + tier * 0.11;
        ctx.drawImage(frames[f], x, y);
        ctx.restore();
        const pulse = 0.5 + 0.5 * Math.sin(view.time * 2 + s.cx * 0.01);
        glow(ctx, s.cx, s.cy, 26, C.regulator, 0.1 + 0.09 * pulse);
      }
    } else {
      if (s.kind === "component") glow(ctx, s.cx, s.cy, 26, C[type], 0.07 + tier * 0.035);
      drawHead(ctx, sp.head[type][tier], s.cx, s.cy, s.heading);
      if (s.fireAnim > 0) {
        const t = 1 - s.fireAnim / 0.34;
        drawFireOverlay(ctx, sp.fire[type], s.cx, s.cy, s.heading, t, 0.4 + tier * 0.16);
      }
    }
    drawTierBadge(ctx, s);
  }

  if (s.kind === "candidate") {
    // an uncommitted roll reads as still-selectable, never as a kept component
    const pulse = 0.55 + 0.45 * Math.sin(view.time * 4.4);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.lineDashOffset = -view.time * 12;
    ctx.strokeStyle = withAlpha(C.charge, 0.55 + 0.35 * pulse);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 1, y + 1, 38, 38);
    ctx.restore();
    text(ctx, "ROLL", s.cx, y - 3, {
      size: 8, color: withAlpha(C.charge, 0.9), align: "center", tracking: 1,
    });
  }

  if (combinable) {
    const pulse = 0.5 + 0.5 * Math.sin(view.time * 3.2 + s.id);
    ctx.save();
    ctx.strokeStyle = withAlpha(C.combo, 0.25 + 0.4 * pulse);
    ctx.lineWidth = 1.5;
    roundRect(ctx, x - 2, y - 2, 44, 44, 5);
    ctx.stroke();
    ctx.restore();
  }

  if (g.combineSet.includes(s.id)) {
    ctx.save();
    ctx.strokeStyle = C.combo;
    ctx.lineWidth = 2;
    roundRect(ctx, x - 3, y - 3, 46, 46, 6);
    ctx.stroke();
    ctx.restore();
  }
}

function drawHead(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  heading: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(heading);
  ctx.drawImage(img, -20, -20);
  ctx.restore();
}

function drawFireOverlay(
  ctx: CanvasRenderingContext2D,
  frames: HTMLImageElement[],
  cx: number,
  cy: number,
  heading: number,
  t: number,
  intensity: number,
): void {
  const i = Math.min(frames.length - 1, Math.max(0, Math.floor(t * frames.length)));
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = Math.min(1, intensity) * (1 - t * 0.4);
  ctx.translate(cx, cy);
  ctx.rotate(heading);
  ctx.drawImage(frames[i], -20, -20);
  ctx.restore();
}

function drawTierBadge(ctx: CanvasRenderingContext2D, s: Structure): void {
  const q = s.quality ?? 1;
  const label = QUALITY_ROMAN[q - 1];
  const col = QUALITY_COLOR[q - 1];
  ctx.save();
  ctx.fillStyle = withAlpha("#080c11", 0.72);
  ctx.fillRect(s.cx - 19, s.cy - 20, 13, 9);
  ctx.restore();
  text(ctx, label, s.cx - 12.5, s.cy - 12.6, {
    size: 8, color: col, align: "center", weight: 700,
  });
}

function drawComboBadge(ctx: CanvasRenderingContext2D, s: Structure): void {
  ctx.save();
  ctx.fillStyle = withAlpha("#1a1508", 0.8);
  ctx.fillRect(s.cx - 19, s.cy - 20, 16, 9);
  ctx.restore();
  text(ctx, `L${s.level ?? 0}`, s.cx - 11, s.cy - 12.6, {
    size: 8, color: C.combo, align: "center", weight: 700,
  });
}

// -------------------------------------------------------------------- the Load

function drawUnits(
  ctx: CanvasRenderingContext2D,
  g: Game,
  sp: Sprites,
  view: BoardView,
): void {
  const dim = view.spotlight !== null;
  for (const u of g.units) {
    ctx.save();
    if (dim) ctx.filter = "grayscale(1) brightness(0.5)";
    drawUnit(ctx, sp, u, view.time, view.alpha);
    ctx.restore();
  }
}

function drawUnit(
  ctx: CanvasRenderingContext2D,
  sp: Sprites,
  unit: Unit,
  time: number,
  alpha: number,
): void {
  const u = {
    ...unit,
    x: unit.px + (unit.x - unit.px) * alpha,
    y: unit.py + (unit.y - unit.py) * alpha,
  };
  const frames = sp.load[u.type];
  const f = Math.floor(u.anim) % frames.length;
  const img = frames[f];
  const w = img.width;
  const h = img.height;
  if (u.flying) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = "#04070a";
    ctx.beginPath();
    ctx.ellipse(u.x, u.y + 12, 8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (u.type === "dynamo" || u.type === "overload") {
    glow(ctx, u.x, u.y, u.type === "overload" ? 60 : 44, C.dynamo, 0.34);
  } else {
    // every unit is a charge unit: it reads hot against the dead scrap of the maze
    glow(ctx, u.x, u.y + (u.flying ? -6 : 0), w * 0.68, C.entry, 0.26);
  }
  const lift = u.flying ? -6 : 0;
  ctx.drawImage(img, Math.round(u.x - w / 2), Math.round(u.y - h / 2 + lift));

  if (u.slowUntil > 0 && u.slowFactor < 1) {
    ctx.save();
    ctx.strokeStyle = withAlpha(C.choke, 0.75);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(u.x, u.y + lift, w / 2 + 3, time * 2, time * 2 + 4.4);
    ctx.stroke();
    ctx.restore();
  }
  if (u.burnDps > 0) {
    glow(ctx, u.x, u.y + lift, w * 0.75, C.rectifier, 0.3 + 0.15 * Math.sin(time * 14));
  }

  if (!u.invincible) {
    const bw = Math.max(16, Math.min(40, w));
    const frac = Math.max(0, u.hp / u.maxHp);
    const by = u.y - h / 2 + lift - 6;
    ctx.fillStyle = withAlpha("#05080b", 0.85);
    ctx.fillRect(u.x - bw / 2 - 1, by - 1, bw + 2, 5);
    ctx.fillStyle = "#2a3038";
    ctx.fillRect(u.x - bw / 2, by, bw, 3);
    ctx.fillStyle = frac > 0.5 ? C.integrity : frac > 0.22 ? C.charge : C.alert;
    ctx.fillRect(u.x - bw / 2, by, bw * frac, 3);
  } else {
    text(ctx, "INVINCIBLE", u.x, u.y - h / 2 - 6, {
      size: 8, color: C.dynamo, align: "center", tracking: 1.2, weight: 700,
    });
  }
}

function drawProjectiles(
  ctx: CanvasRenderingContext2D,
  g: Game,
  sp: Sprites,
  view: BoardView,
): void {
  for (const proj of g.projectiles) {
    const p = {
      ...proj,
      x: proj.px + (proj.x - proj.px) * view.alpha,
      y: proj.py + (proj.y - proj.py) * view.alpha,
    };
    const key = p.sprite;
    if (key && sp.shot[key]) {
      const img = sp.shot[key];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.heading);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      ctx.restore();
    } else {
      // the Coil's chain and the Arc-Node's discharge travel as a bare arc
      const col = p.payload.visual === "coil" ? C.coil : C.arcnode;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = withAlpha(col, 0.9);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(p.x - Math.cos(p.heading) * 9, p.y - Math.sin(p.heading) * 9);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.fillStyle = C.arcCore;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

// ----------------------------------------------------------------- the cues

function drawSelection(ctx: CanvasRenderingContext2D, g: Game, view: BoardView): void {
  const s = g.byId(g.selected) ?? (view.hoverStruct ? g.byId(view.hoverStruct) : null);
  if (!s) return;
  const selected = g.selected === s.id;
  const range = g.rangeOf(s);
  const aura = g.auraOf(s);
  ctx.save();
  if (range > 0) {
    ctx.beginPath();
    ctx.arc(s.cx, s.cy, range, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(C.charge, selected ? 0.05 : 0.03);
    ctx.fill();
    ctx.strokeStyle = withAlpha(C.charge, selected ? 0.8 : 0.4);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  if (aura) {
    ctx.beginPath();
    ctx.arc(s.cx, s.cy, aura.radius, 0, Math.PI * 2);
    ctx.strokeStyle = withAlpha(C.regulator, selected ? 0.75 : 0.35);
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (selected) {
    ctx.strokeStyle = C.arcCore;
    ctx.lineWidth = 2;
    roundRect(ctx, s.cx - 22, s.cy - 22, 44, 44, 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHeld(ctx: CanvasRenderingContext2D, g: Game): void {
  const h = g.held;
  if (!h?.active) return;
  const x = h.col * TILE;
  const y = BOARD_Y + h.row * TILE;
  const col = h.legal ? C.cueOkLine : C.cueBadLine;
  ctx.save();
  ctx.fillStyle = withAlpha(h.legal ? C.cueOk : C.cueBad, 0.7);
  ctx.fillRect(x, y, TILE * 2, TILE * 2);
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, TILE * 2 - 2, TILE * 2 - 2);
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = withAlpha(col, 0.5);
  ctx.strokeRect(x + 5, y + 5, TILE * 2 - 10, TILE * 2 - 10);
  ctx.setLineDash([]);
  // the blank rock on the cursor
  ctx.fillStyle = withAlpha(C.blocker, 0.85);
  ctx.beginPath();
  ctx.arc(x + TILE, y + TILE, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = withAlpha(col, 0.9);
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, "?", x + TILE, y + TILE + 4, {
    size: 13, color: col, align: "center", weight: 700,
  });
  ctx.restore();
}

export function unitRadius(u: Unit): number {
  return UNITS[u.type].radius;
}

export { Tile };
