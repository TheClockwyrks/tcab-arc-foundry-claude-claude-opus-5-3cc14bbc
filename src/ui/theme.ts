/** Shared canvas drawing helpers: type, panels, bars and glows, all in the palette. */

import { C, MONO } from "../core/data";
import type { Rect } from "./layout";

export interface TextOpts {
  size?: number;
  color?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  weight?: number | string;
  tracking?: number;
  alpha?: number;
}

export function text(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  o: TextOpts = {},
): void {
  ctx.save();
  ctx.font = `${o.weight ?? 500} ${o.size ?? 13}px ${MONO}`;
  ctx.fillStyle = o.color ?? C.text;
  ctx.textAlign = o.align ?? "left";
  ctx.textBaseline = o.baseline ?? "alphabetic";
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  if (o.tracking) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
      `${o.tracking}px`;
  }
  ctx.fillText(str, x, y);
  ctx.restore();
}

export function measure(
  ctx: CanvasRenderingContext2D,
  str: string,
  size = 13,
  tracking = 0,
): number {
  ctx.save();
  ctx.font = `500 ${size}px ${MONO}`;
  if (tracking) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
      `${tracking}px`;
  }
  const w = ctx.measureText(str).width;
  ctx.restore();
  return w;
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

export interface PanelOpts {
  fill?: string;
  stroke?: string;
  radius?: number;
  lineWidth?: number;
  alpha?: number;
}

export function panel(ctx: CanvasRenderingContext2D, r: Rect, o: PanelOpts = {}): void {
  ctx.save();
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  roundRect(ctx, r.x, r.y, r.w, r.h, o.radius ?? 4);
  if (o.fill !== undefined) {
    ctx.fillStyle = o.fill;
    ctx.fill();
  }
  if (o.stroke) {
    ctx.strokeStyle = o.stroke;
    ctx.lineWidth = o.lineWidth ?? 1;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * A soft radial bloom, used behind hot elements.
 *
 * Building a radial gradient per call is far too slow when a hundred units and
 * towers each want one every frame, so each colour is baked once into a small
 * offscreen canvas and blitted additively.
 */
const GLOW_SIZE = 64;
const glowCache = new Map<string, HTMLCanvasElement>();

function glowSprite(color: string): HTMLCanvasElement {
  let c = glowCache.get(color);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = GLOW_SIZE;
  c.height = GLOW_SIZE;
  const g = c.getContext("2d")!;
  const half = GLOW_SIZE / 2;
  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, withAlpha(color, 1));
  grad.addColorStop(0.45, withAlpha(color, 0.32));
  grad.addColorStop(1, withAlpha(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
  glowCache.set(color, c);
  return c;
}

export function glow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  strength = 0.5,
): void {
  if (strength <= 0.002 || r <= 0) return;
  const sprite = glowSprite(color);
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = Math.max(0, Math.min(1, strength));
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.imageSmoothingEnabled = prevSmooth;
}

export function withAlpha(hex: string, a: number): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, a))})`;
}

/** A one-pixel hairline rule. */
export function rule(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y: number,
  x1: number,
  color = C.grid,
  alpha = 1,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x0, Math.round(y), x1 - x0, 1);
  ctx.restore();
}

/** A labelled button in the game's chrome style. */
export function button(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  label: string,
  o: {
    disabled?: boolean;
    hot?: boolean;
    accent?: string;
    size?: number;
    align?: "center" | "left";
  } = {},
): void {
  const accent = o.accent ?? C.integrity;
  const disabled = !!o.disabled;
  panel(ctx, r, {
    fill: disabled ? withAlpha(C.panel, 0.55) : o.hot ? withAlpha(accent, 0.18) : withAlpha(accent, 0.07),
    stroke: disabled ? withAlpha(C.text3, 0.35) : withAlpha(accent, o.hot ? 0.95 : 0.55),
    radius: 3,
  });
  const col = disabled ? C.text3 : o.hot ? C.text : accent;
  if (o.align === "left") {
    text(ctx, label, r.x + 10, r.y + r.h / 2 + 1, {
      size: o.size ?? 11, color: col, baseline: "middle", tracking: 0.6,
    });
  } else {
    text(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1, {
      size: o.size ?? 11, color: col, align: "center", baseline: "middle", tracking: 0.8,
    });
  }
}

export const scanlineAlpha = 0.05;
