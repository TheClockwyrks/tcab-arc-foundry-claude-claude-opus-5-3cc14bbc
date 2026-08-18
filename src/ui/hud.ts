/**
 * The status bar and the right build panel — every pixel of it drawn in code, in the
 * palette and the monospace type of `specs/overview.md`.
 */

import {
  BAR_H, C, COMBO_BY_ID, COMP_DESC, COMP_NAME, MAX_REFINE, PANEL_W, PANEL_X,
  QUALITY_COLOR, QUALITY_NAME, QUALITY_ROMAN, STAGE_H, STAGE_W, STAMPS_PER_LEVEL,
  UNIT_NAME, type UnitType,
} from "../core/data";
import type { Game, Structure } from "../core/game";
import type { Sprites } from "../assets";
import {
  R_CHARGE, R_COMBOS, R_DMGBOARD, R_INTEGRITY, R_MAZE, R_MUTE, R_ODDS, R_PAUSE,
  R_REFINE, R_SPEED, R_STAMP, R_WAVE, panelButtons, refineLabel,
} from "./layout";
import { button, glow, panel, roundRect, rule, text, withAlpha } from "./theme";

export interface HudView {
  time: number;
  hover: string | null;
  hoverUnit: UnitType | null;
  pressFrame: number;
  fx: { count: number; particles: number };
}

export function drawHud(
  ctx: CanvasRenderingContext2D,
  g: Game,
  sp: Sprites,
  view: HudView,
): void {
  drawStatusBar(ctx, g, sp, view);
  drawPanel(ctx, g, sp, view);
}

// ------------------------------------------------------------------ status bar

function drawStatusBar(
  ctx: CanvasRenderingContext2D,
  g: Game,
  sp: Sprites,
  view: HudView,
): void {
  ctx.fillStyle = "#0b0f14";
  ctx.fillRect(0, 0, STAGE_W, BAR_H);
  rule(ctx, 0, BAR_H - 1, STAGE_W, C.grid, 1);

  // Charge
  ctx.drawImage(sp.icon.charge, R_CHARGE.x, 12);
  text(ctx, "CHARGE", R_CHARGE.x + 22, 22, { size: 9, color: C.text3, tracking: 1.4 });
  text(ctx, String(Math.floor(g.charge)), R_CHARGE.x + 22, 42, {
    size: 18, color: C.charge, weight: 700, tracking: 1,
  });

  // Grid Integrity
  const low = g.integrity <= 5;
  const icol = g.integrity <= 0 ? C.alert : low ? C.alert : C.integrity;
  ctx.drawImage(sp.icon.integrity, R_INTEGRITY.x, 12);
  text(ctx, "GRID INTEGRITY", R_INTEGRITY.x + 22, 22, {
    size: 9, color: low ? C.alert : C.text3, tracking: 1.4,
  });
  if (low && g.screen === "playing") {
    glow(ctx, R_INTEGRITY.x + 40, 34, 34, C.alert, 0.2 + 0.18 * Math.sin(view.time * 6));
  }
  text(ctx, String(Math.max(0, Math.floor(g.integrity))), R_INTEGRITY.x + 22, 42, {
    size: 18, color: icol, weight: 700, tracking: 1,
  });

  // Wave
  text(ctx, "WAVE", R_WAVE.x, 22, { size: 9, color: C.text3, tracking: 1.4 });
  text(ctx, String(Math.max(1, g.wave)), R_WAVE.x, 42, {
    size: 18, color: C.text, weight: 700, tracking: 1,
  });
  const wLead = 18 + String(Math.max(1, g.wave)).length * 12;
  text(ctx, `/ ${g.totalWaves}`, R_WAVE.x + wLead, 42, { size: 13, color: C.text3 });
  const status =
    g.paused ? "PAUSED"
      : g.phase === "build" ? "BUILD"
        : g.phase === "finale" ? "OVERLOAD"
          : `${Math.round(g.waveProgress * 100)}%`;
  const statusCol =
    g.paused ? C.charge : g.phase === "build" ? C.integrity : g.phase === "finale" ? C.dynamo : C.text2;
  text(ctx, status, R_WAVE.x + wLead + 52, 42, {
    size: 13, color: statusCol, weight: 700, tracking: 1,
  });
  if (g.phase === "finale") {
    text(ctx, `MAZE RATING ${Math.round(g.mazeRating).toLocaleString()}`, R_WAVE.x, 8, {
      size: 9, color: C.dynamo, tracking: 1,
    });
  }

  // Maze length
  const mazeHot = view.hover === "maze";
  panel(ctx, R_MAZE, {
    fill: withAlpha(C.panel, mazeHot ? 0.95 : 0.6),
    stroke: withAlpha(mazeHot ? C.entry : C.grid, mazeHot ? 0.9 : 1),
    radius: 3,
  });
  text(ctx, "MAZE", R_MAZE.x + 10, R_MAZE.y + 13, { size: 8, color: C.text3, tracking: 1.4 });
  text(ctx, "hover ▾", R_MAZE.x + R_MAZE.w - 10, R_MAZE.y + 13, {
    size: 8, color: mazeHot ? C.entry : C.text3, align: "right", tracking: 0.5,
  });
  text(ctx, String(Math.round(g.mazeLength)), R_MAZE.x + 10, R_MAZE.y + 30, {
    size: 15, color: C.text, weight: 700,
  });
  text(ctx, "tiles", R_MAZE.x + 12 + String(Math.round(g.mazeLength)).length * 10, R_MAZE.y + 30, {
    size: 9, color: C.text3,
  });

  button(ctx, R_COMBOS, "COMBOS", {
    hot: g.overlays.combos || view.hover === "combos", accent: C.combo, size: 10,
  });
  button(ctx, R_DMGBOARD, "DMG BOARD", {
    hot: g.overlays.dmgBoard || view.hover === "dmgboard", accent: C.combo, size: 10,
  });

  button(ctx, R_SPEED, `${g.speed}×`, {
    hot: view.hover === "speed", accent: C.integrity, size: 12,
  });
  button(ctx, R_PAUSE, g.paused ? "▶" : "‖", {
    hot: g.paused || view.hover === "pause", accent: g.paused ? C.charge : C.integrity, size: 12,
  });
  button(ctx, R_MUTE, g.muted ? "✗" : "♪", {
    hot: view.hover === "mute", accent: g.muted ? C.alert : C.integrity, size: 12,
  });
}

// ------------------------------------------------------------------ build panel

function drawPanel(
  ctx: CanvasRenderingContext2D,
  g: Game,
  sp: Sprites,
  view: HudView,
): void {
  ctx.fillStyle = "#0b0f14";
  ctx.fillRect(PANEL_X, BAR_H, PANEL_W, STAGE_H - BAR_H);
  ctx.fillStyle = C.grid;
  ctx.fillRect(PANEL_X, BAR_H, 1, STAGE_H - BAR_H);

  drawOdds(ctx, g);
  drawRefine(ctx, g, view);
  drawStamp(ctx, g, sp, view);

  const sel = g.byId(g.selected);
  if (g.held?.active) drawHeldNote(ctx, g, sp);
  else if (sel) drawInspector(ctx, g, sp, sel);
  else drawNextWave(ctx, g, sp, view);

  for (const b of panelButtons(g)) {
    const accent =
      b.action === "keep" ? C.charge
        : b.action === "remove" ? C.alert
          : b.action === "comborecipe" || b.action === "comboupgrade" ? C.combo
            : b.action === "targeting" ? C.integrity
              : C.capacitor;
    button(ctx, b, b.label, {
      disabled: b.disabled,
      hot: view.hover === `panel:${b.action}:${b.data ?? ""}`,
      accent,
      size: 10,
    });
  }

  if (!sel && !g.held?.active && g.phase === "build") {
    const prompt = g.wave === 0
      ? "KEEP OR COMBINE A ROLL TO START"
      : "KEEP OR COMBINE A ROLL TO SEND";
    text(ctx, prompt, PANEL_X + PANEL_W / 2, 700, {
      size: 9, color: withAlpha(C.charge, 0.75 + 0.25 * Math.sin(view.time * 3)),
      align: "center", tracking: 1,
    });
  }
}

function drawOdds(ctx: CanvasRenderingContext2D, g: Game): void {
  const r = R_ODDS;
  text(ctx, "QUALITY ODDS", r.x, r.y + 8, { size: 9, color: C.text3, tracking: 1.4 });
  text(ctx, `R${g.refinement}`, r.x + r.w, r.y + 8, {
    size: 9, color: C.charge, align: "right", tracking: 1,
  });
  const odds = g.qualityOdds;
  let x = r.x;
  const barY = r.y + 14;
  for (let i = 0; i < 5; i++) {
    const w = odds[i] * r.w;
    if (w > 0) {
      ctx.fillStyle = withAlpha(QUALITY_COLOR[i], 0.85);
      ctx.fillRect(x, barY, Math.max(1, w - 1), 12);
      if (w > 26) {
        text(ctx, `${Math.round(odds[i] * 100)}%`, x + w / 2 - 0.5, barY + 9, {
          size: 8, color: "#0a0d11", align: "center", weight: 700,
        });
      }
    }
    x += w;
  }
  ctx.strokeStyle = withAlpha(C.grid, 1);
  ctx.strokeRect(r.x + 0.5, barY + 0.5, r.w - 1, 12);
  let lx = r.x;
  for (let i = 0; i < 5; i++) {
    if (odds[i] <= 0) continue;
    const label = `${QUALITY_ROMAN[i]} ${Math.round(odds[i] * 100)}%`;
    text(ctx, label, lx, r.y + 42, { size: 8, color: QUALITY_COLOR[i], tracking: 0.4 });
    lx += label.length * 5.2 + 8;
  }
}

function drawRefine(ctx: CanvasRenderingContext2D, g: Game, view: HudView): void {
  const r = R_REFINE;
  const info = refineLabel(g);
  const enabled = g.refinement < MAX_REFINE && info.can;
  const hot = view.hover === "refine";
  panel(ctx, r, {
    fill: enabled ? withAlpha(C.charge, hot ? 0.16 : 0.07) : withAlpha(C.panel, 0.6),
    stroke: enabled ? withAlpha(C.charge, hot ? 0.95 : 0.6) : withAlpha(C.text3, 0.3),
    radius: 3,
  });
  text(ctx, "UPGRADE QUALITY", r.x + 10, r.y + 19, {
    size: 12, color: enabled ? C.text : C.text3, weight: 700, tracking: 0.8,
  });
  text(ctx, info.label, r.x + 10, r.y + 34, {
    size: 9, color: enabled ? C.charge : C.text3, tracking: 1,
  });
  if (g.refinement < MAX_REFINE) {
    text(ctx, String(info.cost), r.x + r.w - 12, r.y + 26, {
      size: 17, color: info.can ? C.charge : C.text3, align: "right", weight: 700,
    });
    text(ctx, "CHARGE", r.x + r.w - 12, r.y + 38, {
      size: 7, color: C.text3, align: "right", tracking: 1,
    });
  }
}

function drawStamp(
  ctx: CanvasRenderingContext2D,
  g: Game,
  sp: Sprites,
  view: HudView,
): void {
  const r = R_STAMP;
  const enabled = g.phase === "build" && g.stampsLeft > 0;
  const hot = view.hover === "stamp";
  panel(ctx, r, {
    fill: enabled ? withAlpha(C.integrity, hot ? 0.16 : 0.07) : withAlpha(C.panel, 0.6),
    stroke: enabled ? withAlpha(C.integrity, hot ? 0.95 : 0.6) : withAlpha(C.text3, 0.3),
    radius: 3,
  });
  ctx.save();
  ctx.globalAlpha = enabled ? 1 : 0.35;
  const pf = sp.press[view.pressFrame % sp.press.length];
  ctx.drawImage(pf, r.x + r.w - 46, r.y + 2, 42, 42);
  ctx.restore();
  text(ctx, "STAMP", r.x + 10, r.y + 20, {
    size: 13, color: enabled ? C.text : C.text3, weight: 700, tracking: 1.2,
  });
  text(ctx, `${g.stampsLeft} / ${STAMPS_PER_LEVEL} ROCKS LEFT`, r.x + 10, r.y + 34, {
    size: 8, color: enabled ? C.integrity : C.text3, tracking: 1,
  });
  text(ctx, "PLACING IS FREE", r.x + 10, r.y + 43, {
    size: 7, color: C.text3, tracking: 1,
  });
}

function drawHeldNote(ctx: CanvasRenderingContext2D, g: Game, sp: Sprites): void {
  const r = { x: PANEL_X + 12, y: 232, w: PANEL_W - 24, h: 246 };
  panel(ctx, r, { fill: withAlpha(C.panel, 0.5), stroke: withAlpha(C.charge, 0.4), radius: 3 });
  text(ctx, "ROCK ON THE CURSOR", r.x + 12, r.y + 22, {
    size: 12, color: C.charge, weight: 700, tracking: 0.8,
  });
  wrap(ctx,
    "Drop it on a legal 2x2 footprint. The component is rolled where the rock LANDS, " +
    "not when you pull the press. Right-click or Esc puts it away — cancelling costs no stamp.",
    r.x + 12, r.y + 42, r.w - 24, 13, { size: 10, color: C.text2 });

  const last = g.byId(g.lastRolled);
  if (last && last.type && last.quality) {
    rule(ctx, r.x + 12, r.y + 104, r.x + r.w - 12, C.grid);
    text(ctx, "LAST ROLL", r.x + 12, r.y + 122, { size: 9, color: C.text3, tracking: 1.4 });
    ctx.drawImage(sp.base[last.type][last.quality - 1], r.x + 12, r.y + 130, 30, 30);
    ctx.drawImage(sp.head[last.type][last.quality - 1], r.x + 12, r.y + 130, 30, 30);
    text(ctx, COMP_NAME[last.type], r.x + 50, r.y + 144, {
      size: 11, color: C[last.type], weight: 700, tracking: 0.6,
    });
    text(ctx, `${QUALITY_NAME[last.quality - 1]} · ${QUALITY_ROMAN[last.quality - 1]}`,
      r.x + 50, r.y + 157, { size: 9, color: QUALITY_COLOR[last.quality - 1], tracking: 1 });
    text(ctx, `DAMAGE ${g.damageOf(last)}   RANGE ${Math.round(g.rangeOf(last))}`,
      r.x + 12, r.y + 180, { size: 9, color: C.text2 });
  }
  text(ctx, `${g.stampsLeft} STAMPS LEFT`, r.x + 12, r.y + r.h - 12, {
    size: 10, color: C.integrity, tracking: 1,
  });
}

// -------------------------------------------------------------- the inspector

function drawInspector(
  ctx: CanvasRenderingContext2D,
  g: Game,
  sp: Sprites,
  s: Structure,
): void {
  const r = { x: PANEL_X + 12, y: 232, w: PANEL_W - 24, h: 246 };
  let y = r.y + 4;

  if (s.kind === "blocker") {
    ctx.drawImage(sp.blocker[s.variant], r.x, y, 34, 34);
    text(ctx, "INERT BLOCKER", r.x + 42, y + 15, {
      size: 13, color: C.text2, weight: 700, tracking: 0.8,
    });
    text(ctx, "FUSED SCRAP · NEVER FIRES", r.x + 42, y + 28, {
      size: 8, color: C.text3, tracking: 1,
    });
    wrap(ctx, "A rock you did not harvest, hardened at wave start. It walls the yard for the rest of the run. Stamp a fresh rock onto it to reroll it into a candidate, or dismantle it between waves.",
      r.x, y + 52, r.w, 14, { size: 10, color: C.text2 });
    return;
  }

  const isCombo = s.kind === "combo";
  const def = isCombo ? COMBO_BY_ID[s.comboId!] : null;
  const type = s.type;
  const tier = s.quality ?? 1;

  if (isCombo) {
    ctx.drawImage(sp.comboBase[s.comboId!], r.x, y, 34, 34);
    ctx.drawImage(sp.comboHead[s.comboId!], r.x, y, 34, 34);
  } else {
    ctx.drawImage(sp.base[type!][tier - 1], r.x, y, 34, 34);
    ctx.drawImage(sp.head[type!][tier - 1], r.x, y, 34, 34);
  }

  const name = isCombo ? def!.name : COMP_NAME[type!];
  text(ctx, name, r.x + 42, y + 14, {
    size: 12, color: isCombo ? C.combo : C[type!], weight: 700, tracking: 0.8,
  });
  if (isCombo) {
    text(ctx, `COMBINATION · LEVEL ${s.level ?? 0} / 3`, r.x + 42, y + 27, {
      size: 9, color: C.combo, tracking: 1,
    });
  } else {
    text(ctx, `${QUALITY_NAME[tier - 1]} · ${QUALITY_ROMAN[tier - 1]}`, r.x + 42, y + 27, {
      size: 9, color: QUALITY_COLOR[tier - 1], tracking: 1,
    });
  }
  const kindTag =
    s.kind === "candidate" ? "UNCOMMITTED ROLL"
      : type === "regulator" ? "SUPPORT · DOES NOT FIRE"
        : "HITS GROUND & AIR";
  text(ctx, kindTag, r.x + 42, y + 37, { size: 7, color: C.text3, tracking: 1 });

  y += 52;
  const blurb = isCombo ? def!.blurb : COMP_DESC[type!];
  y = wrap(ctx, blurb, r.x, y, r.w, 13, { size: 10, color: C.text2 }) + 8;

  const rows: [string, string, string][] = [];
  const isReg = !isCombo && type === "regulator";
  if (isReg) {
    const a = g.auraOf(s)!;
    rows.push(["AURA RADIUS", String(a.radius), C.regulator]);
    rows.push(["DAMAGE BONUS", `+${Math.round(a.bonus * 100)}%`, C.regulator]);
    rows.push(["FOOTPRINT", "2 x 2 · WALLS", C.text2]);
  } else {
    rows.push(["DAMAGE", String(g.damageOf(s)), C.text]);
    rows.push(["RANGE", String(Math.round(g.rangeOf(s))), C.text]);
    rows.push(["FIRE RATE", `${g.rateOf(s).toFixed(1)}/s`, C.text]);
    for (const a of g.abilitiesOf(s)) {
      switch (a.kind) {
        case "splash": rows.push(["SPLASH", `${a.radius} px`, C.arcnode]); break;
        case "chain": rows.push(["CHAIN", `${a.leaps} leaps`, C.coil]); break;
        case "slow": rows.push(["SLOW", `-${Math.round(a.amount * 100)}% / ${a.duration}s`, C.choke]); break;
        case "burn": rows.push(["BURN", `${Math.round(a.frac * 100)}% dps / ${a.duration}s`, C.rectifier]); break;
        case "crit": rows.push(["CRIT", `${Math.round(a.chance * 100)}% x${a.mult}`, C.charge]); break;
        case "multishot": rows.push(["MULTISHOT", `${a.count} targets`, C.emitter]); break;
        case "aura": rows.push(["AURA", `${a.radius}px +${Math.round(a.bonus * 100)}%`, C.regulator]); break;
      }
    }
    if (s.auraIn > 0) rows.push(["AURA BUFF", `+${Math.round(s.auraIn * 100)}%`, C.regulator]);
    if (s.kind !== "candidate") {
      rows.push(["TARGET", s.targeting.toUpperCase(), C.integrity]);
      rows.push(["KILLS", String(s.kills), C.text2]);
      rows.push(["DMG DEALT", String(Math.round(s.damageDealt)), C.text2]);
    }
  }

  for (const [k, v, col] of rows) {
    if (y > r.y + r.h - 6) break;
    text(ctx, k, r.x, y, { size: 9, color: C.text3, tracking: 1 });
    text(ctx, v, r.x + r.w, y, { size: 10, color: col, align: "right", weight: 600 });
    y += 15;
  }
}

// ------------------------------------------------------------ next-wave preview

function drawNextWave(
  ctx: CanvasRenderingContext2D,
  g: Game,
  sp: Sprites,
  view: HudView,
): void {
  const r = { x: PANEL_X + 12, y: 232, w: PANEL_W - 24, h: 246 };
  const next = g.phase === "build" ? g.wave + 1 : g.wave;
  const isBoss = next === Math.round(g.totalWaves / 2) || next === g.totalWaves;
  const isAir = next % 4 === 0;
  text(ctx, g.phase === "build" ? "NEXT WAVE" : "THIS WAVE", r.x, r.y + 12, {
    size: 10, color: C.text3, tracking: 1.4,
  });
  text(ctx, `${next} / ${g.totalWaves}`, r.x + r.w, r.y + 12, {
    size: 11, color: C.text, align: "right", weight: 700,
  });
  rule(ctx, r.x, r.y + 20, r.x + r.w, C.grid);

  const comp = g.previewWave(next);
  const order: UnitType[] = ["mote", "spark", "cluster", "slug", "filament", "dynamo"];
  comp.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  let y = r.y + 30;
  for (const { type, count } of comp) {
    const hot = view.hoverUnit === type;
    if (hot) {
      panel(ctx, { x: r.x - 4, y: y - 2, w: r.w + 8, h: 20 }, {
        fill: withAlpha(C.integrity, 0.12), radius: 2,
      });
    }
    const ic = sp.icon[`load_${type}`];
    if (ic) ctx.drawImage(ic, r.x, y);
    text(ctx, UNIT_NAME[type], r.x + 22, y + 12, {
      size: 10, color: type === "dynamo" ? C.dynamo : hot ? C.text : C.text2, tracking: 0.6,
    });
    text(ctx, `x${count}`, r.x + r.w, y + 12, {
      size: 10, color: C.text3, align: "right",
    });
    y += 20;
  }
  if (isBoss) {
    text(ctx, "▲ MILESTONE WAVE · DYNAMO BOSS", r.x, y + 12, {
      size: 9, color: C.dynamo, tracking: 0.8,
    });
    y += 16;
  }
  if (isAir) {
    text(ctx, "▲ AIR WAVE · FLYERS IGNORE THE MAZE", r.x, y + 12, {
      size: 9, color: C.integrity, tracking: 0.8,
    });
    y += 16;
  }
  if (view.hoverUnit) {
    const th = 76;
    const ty = Math.min(r.y + r.h - th, y + 8);
    panel(ctx, { x: r.x - 4, y: ty, w: r.w + 8, h: th }, {
      fill: withAlpha("#0a1119", 0.96), stroke: withAlpha(C.integrity, 0.6), radius: 3,
    });
    text(ctx, UNIT_NAME[view.hoverUnit], r.x + 4, ty + 16, {
      size: 10, color: C.integrity, weight: 700, tracking: 1,
    });
    wrap(ctx, UNIT_TRAIT[view.hoverUnit], r.x + 4, ty + 30, r.w, 12, {
      size: 9, color: C.text2,
    });
  }
}

const UNIT_TRAIT: Record<UnitType, string> = {
  mote: "Baseline charge unit — average HP, average pace.",
  spark: "Fast and fragile: half a Mote's HP at double its speed.",
  slug: "A slow capacitive tank with a huge HP pool. Costs 2 integrity if it grounds out.",
  cluster: "Tiny and frail, but arrives in dense packs. Wants splash and chain.",
  filament: "The flyer. Ignores the maze and flies straight through the waypoints.",
  dynamo: "The boss: an unstable overload core. Costs 5 integrity if it grounds out.",
  overload: "Invincible. Every point of damage it takes is your Maze Rating.",
};

// -------------------------------------------------------------------- helpers

export function wrap(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  maxW: number,
  lh: number,
  o: { size?: number; color?: string } = {},
): number {
  const size = o.size ?? 10;
  ctx.save();
  ctx.font = `500 ${size}px ui-monospace, monospace`;
  const words = str.split(" ");
  let line = "";
  let cy = y;
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) {
      ctx.restore();
      text(ctx, line, x, cy, { size, color: o.color ?? C.text2 });
      ctx.save();
      ctx.font = `500 ${size}px ui-monospace, monospace`;
      line = w;
      cy += lh;
    } else {
      line = t;
    }
  }
  ctx.restore();
  if (line) {
    text(ctx, line, x, cy, { size, color: o.color ?? C.text2 });
    cy += lh;
  }
  return cy;
}

export { roundRect };
