/**
 * The two read-only overlays the status bar toggles — the combination recipe book
 * and the live tower damage leaderboard — and the debug overlay of
 * `specs/instrumentation.md`.
 */

import {
  C, COMBOS, COMBO_BY_ID, COMP_NAME, QUALITY_COLOR, QUALITY_ROMAN, STAGE_H, STAGE_W,
  type ComboDef, type CompType,
} from "../core/data";
import type { Game, Structure } from "../core/game";
import type { Sprites } from "../assets";
import { panel, roundRect, rule, text, withAlpha } from "./theme";
import { wrap } from "./hud";
import type { Rect } from "./layout";

// --------------------------------------------------------- the recipe book

const BOOK: Rect = { x: 36, y: 72, w: 936, h: 636 };
const CARD_W = 452;
const CARD_H = 88;

export function comboCardRect(i: number): Rect {
  const col = i % 2;
  const row = (i / 2) | 0;
  return {
    x: BOOK.x + 16 + col * (CARD_W + 8),
    y: BOOK.y + 56 + row * (CARD_H + 8),
    w: CARD_W,
    h: CARD_H,
  };
}

type IngState = "selected" | "owned" | "missing";

/** Ownership is a multiset: two ingredients of one kind need two pieces on the board. */
function ingredientStates(g: Game, def: ComboDef, sel: Structure | null): IngState[] {
  const pool = g.structures.filter(
    (s) => (s.kind === "candidate" || s.kind === "component") && s.type !== null,
  );
  const used = new Set<number>();
  return def.recipe.map((r) => {
    if (sel && sel.type === r.type && sel.quality === r.tier && !used.has(sel.id)) {
      used.add(sel.id);
      return "selected" as IngState;
    }
    const p = pool.find(
      (s) => !used.has(s.id) && s.id !== sel?.id && s.type === r.type && s.quality === r.tier,
    );
    if (p) {
      used.add(p.id);
      return "owned" as IngState;
    }
    return "missing" as IngState;
  });
}

export function drawCombosOverlay(
  ctx: CanvasRenderingContext2D,
  g: Game,
  sp: Sprites,
  hover: number | null,
): void {
  ctx.fillStyle = withAlpha(C.void, 0.82);
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  panel(ctx, BOOK, {
    fill: withAlpha("#0e141b", 0.98), stroke: withAlpha(C.combo, 0.5), radius: 8,
  });
  text(ctx, "COMBINATION TOWERS", BOOK.x + 18, BOOK.y + 30, {
    size: 18, color: C.combo, weight: 700, tracking: 3,
  });
  text(ctx, "FOLD A RECIPE OF BASE PARTS INTO A UNIQUE, UPGRADEABLE TURRET",
    BOOK.x + 18, BOOK.y + 46, { size: 9, color: C.text3, tracking: 1.2 });
  text(ctx, "V / CLOSE", BOOK.x + BOOK.w - 18, BOOK.y + 30, {
    size: 10, color: C.text3, align: "right", tracking: 1.5,
  });
  const legend: [string, string][] = [
    ["SELECTED", C.arcCore], ["OWNED", C.integrity], ["MISSING", C.text3],
  ];
  let lx = BOOK.x + 470;
  for (const [l, col] of legend) {
    ctx.fillStyle = col;
    ctx.fillRect(lx, BOOK.y + 40, 7, 7);
    text(ctx, l, lx + 12, BOOK.y + 47, { size: 8, color: C.text3, tracking: 1 });
    lx += 90;
  }

  const sel = g.byId(g.selected);
  COMBOS.forEach((def, i) => {
    const r = comboCardRect(i);
    const states = ingredientStates(g, def, sel);
    const consumesSelection = !!sel && states.includes("selected");
    const complete = states.every((s) => s !== "missing");
    const hot = hover === i;
    panel(ctx, r, {
      fill: withAlpha(consumesSelection ? C.combo : C.panel, consumesSelection ? 0.1 : 0.55),
      stroke: hot ? C.combo
        : consumesSelection ? withAlpha(C.combo, 0.85)
          : complete ? withAlpha(C.integrity, 0.6) : withAlpha(C.grid, 1),
      lineWidth: consumesSelection || hot ? 2 : 1,
      radius: 4,
    });
    ctx.drawImage(sp.comboBase[def.id], r.x + 8, r.y + 8, 34, 34);
    ctx.drawImage(sp.comboHead[def.id], r.x + 8, r.y + 8, 34, 34);
    text(ctx, def.name, r.x + 50, r.y + 22, {
      size: 12, color: complete ? C.combo : C.text, weight: 700, tracking: 0.8,
    });
    text(ctx,
      `${def.damage} dmg · ${def.rate}/s · ${def.range} range`,
      r.x + 50, r.y + 36, { size: 9, color: C.text3, tracking: 0.4 });

    // recipe chips
    let cx = r.x + 8;
    const cy = r.y + 46;
    states.forEach((st, k) => {
      const ing = def.recipe[k];
      const col = st === "selected" ? C.arcCore : st === "owned" ? C[ing.type] : C.text3;
      const bg = st === "selected" ? withAlpha(C.arcCore, 0.22)
        : st === "owned" ? withAlpha(C[ing.type], 0.14) : withAlpha("#0a0d11", 0.6);
      const w = 104;
      panel(ctx, { x: cx, y: cy, w, h: 24 }, {
        fill: bg,
        stroke: withAlpha(col, st === "missing" ? 0.3 : 0.85),
        radius: 3,
      });
      const ic = sp.icon[`type_${ing.type}`];
      ctx.save();
      ctx.globalAlpha = st === "missing" ? 0.4 : 1;
      if (ic) ctx.drawImage(ic, cx + 4, cy + 4);
      ctx.restore();
      text(ctx, shortName(ing.type), cx + 23, cy + 11, {
        size: 8, color: st === "missing" ? C.text3 : col, tracking: 0.3,
      });
      text(ctx, QUALITY_ROMAN[ing.tier - 1], cx + 23, cy + 21, {
        size: 8, color: st === "missing" ? C.text3 : QUALITY_COLOR[ing.tier - 1], weight: 700,
      });
      cx += w + 5;
    });

    const abil = def.abilities.map(abilityLabel).join(" · ");
    text(ctx, abil, r.x + 8, r.y + 82, { size: 8.5, color: C.text2, tracking: 0.2 });
  });

  if (hover !== null && COMBOS[hover]) {
    const def = COMBOS[hover];
    const r = comboCardRect(hover);
    const tw = 300;
    const tx = Math.min(BOOK.x + BOOK.w - tw - 8, r.x + r.w - 40);
    const ty = Math.min(BOOK.y + BOOK.h - 70, r.y + r.h + 4);
    panel(ctx, { x: tx, y: ty, w: tw, h: 62 }, {
      fill: withAlpha("#0a1119", 0.98), stroke: withAlpha(C.combo, 0.8), radius: 4,
    });
    text(ctx, def.name, tx + 10, ty + 18, {
      size: 10, color: C.combo, weight: 700, tracking: 1,
    });
    wrap(ctx, def.blurb, tx + 10, ty + 34, tw - 20, 12, { size: 9, color: C.text });
  }
}

function shortName(t: CompType): string {
  return COMP_NAME[t].replace(" RIG", "").slice(0, 9);
}

function abilityLabel(a: ComboDef["abilities"][number]): string {
  switch (a.kind) {
    case "splash": return `SPLASH ${a.radius}`;
    case "chain": return `CHAIN ${a.leaps}`;
    case "slow": return `SLOW ${Math.round(a.amount * 100)}%`;
    case "burn": return `BURN ${Math.round(a.frac * 100)}%`;
    case "crit": return `CRIT ${Math.round(a.chance * 100)}%/x${a.mult}`;
    case "multishot": return `MULTISHOT ${a.count}`;
    case "aura": return `AURA ${a.radius}/+${Math.round(a.bonus * 100)}%`;
  }
}

// ------------------------------------------------------- the damage leaderboard

const DMG: Rect = { x: 300, y: 88, w: 400, h: 560 };
const ROW_H = 30;

export function dmgRows(g: Game): { id: number; rect: Rect }[] {
  const towers = g.structures
    .filter((s) => g.isFiring(s) || s.damageDealt > 0)
    .sort((a, b) => b.damageDealt - a.damageDealt)
    .slice(0, 16);
  return towers.map((s, i) => ({
    id: s.id,
    rect: { x: DMG.x + 10, y: DMG.y + 56 + i * ROW_H, w: DMG.w - 20, h: ROW_H - 2 },
  }));
}

export function drawDmgOverlay(
  ctx: CanvasRenderingContext2D,
  g: Game,
  sp: Sprites,
  hover: number | null,
): void {
  panel(ctx, DMG, {
    fill: withAlpha("#0b1119", 0.96), stroke: withAlpha(C.combo, 0.5), radius: 6,
  });
  text(ctx, "DAMAGE BOARD", DMG.x + 14, DMG.y + 28, {
    size: 15, color: C.combo, weight: 700, tracking: 3,
  });
  text(ctx, "L / CLOSE", DMG.x + DMG.w - 14, DMG.y + 28, {
    size: 9, color: C.text3, align: "right", tracking: 1.5,
  });
  rule(ctx, DMG.x + 10, DMG.y + 44, DMG.x + DMG.w - 10, C.grid);
  const rows = dmgRows(g);
  if (!rows.length) {
    text(ctx, "NO TOWERS YET", DMG.x + DMG.w / 2, DMG.y + 90, {
      size: 11, color: C.text3, align: "center", tracking: 1.5,
    });
    return;
  }
  const max = Math.max(1, ...rows.map((r) => g.byId(r.id)?.damageDealt ?? 0));
  rows.forEach(({ id, rect }, i) => {
    const s = g.byId(id)!;
    const hot = hover === id;
    if (hot) {
      panel(ctx, rect, { fill: withAlpha(C.combo, 0.14), radius: 3 });
    }
    const frac = s.damageDealt / max;
    ctx.fillStyle = withAlpha(C.combo, 0.1);
    ctx.fillRect(rect.x, rect.y + rect.h - 5, rect.w * frac, 3);
    text(ctx, String(i + 1).padStart(2, "0"), rect.x + 2, rect.y + 16, {
      size: 10, color: C.text3,
    });
    const label = s.kind === "combo"
      ? COMBO_BY_ID[s.comboId!].name
      : `${COMP_NAME[s.type!]} ${QUALITY_ROMAN[(s.quality ?? 1) - 1]}`;
    const icon = s.kind === "combo" ? sp.icon.type_combo : sp.icon[`type_${s.type}`];
    if (icon) ctx.drawImage(icon, rect.x + 22, rect.y + 3);
    text(ctx, label, rect.x + 42, rect.y + 16, {
      size: 10, color: hot ? C.text : s.kind === "combo" ? C.combo : C.text2, tracking: 0.3,
    });
    text(ctx, Math.round(s.damageDealt).toLocaleString(), rect.x + rect.w, rect.y + 16, {
      size: 11, color: C.charge, align: "right", weight: 700,
    });
    text(ctx, `${s.kills} kills`, rect.x + rect.w, rect.y + 26, {
      size: 8, color: C.text3, align: "right",
    });
  });
  text(ctx, "HOVER A ROW TO SPOTLIGHT THAT TOWER ON THE YARD",
    DMG.x + DMG.w / 2, DMG.y + DMG.h - 12, {
      size: 8, color: C.text3, align: "center", tracking: 1,
    });
}

// ------------------------------------------------------------- debug overlay

export interface DebugInfo {
  fps: number;
  fxCount: number;
  particles: number;
  autoStep: boolean;
}

export function drawDebug(
  ctx: CanvasRenderingContext2D,
  g: Game,
  info: DebugInfo,
): void {
  const sel = g.byId(g.selected);
  const lines: string[] = [
    `screen ${g.screen}   phase ${g.phase ?? "-"}   paused ${g.paused}`,
    `wave ${g.wave} / ${g.totalWaves}   active ${g.waveActive}   map ${g.mapId ?? "-"}  ${g.difficulty ?? "-"}`,
    `charge ${Math.floor(g.charge)}   integrity ${g.integrity}   refinement R${g.refinement}`,
    `stamps ${g.stampsLeft}/5   speed ${g.speed}x   muted ${g.muted}   autoStep ${info.autoStep}`,
    `units ${g.units.length}   projectiles ${g.projectiles.length}   structures ${g.structures.length}`,
    `mazeLength ${g.mazeLength.toFixed(2)} tiles   mazeRating ${Math.round(g.mazeRating)}`,
    `simTime ${g.simTime.toFixed(2)}s   fps ${info.fps.toFixed(0)}   fx ${info.fxCount} (${info.particles}p)`,
    sel
      ? `selected #${sel.id} ${sel.kind} ${sel.comboId ?? sel.type ?? "-"} q${sel.quality ?? "-"} ` +
        `lv${sel.level ?? "-"} dmg ${g.damageOf(sel)} range ${Math.round(g.rangeOf(sel))} ` +
        `rate ${g.rateOf(sel)} tgt ${g.isFiring(sel) ? sel.targeting : "-"} ` +
        `kills ${sel.kills} dealt ${Math.round(sel.damageDealt)}`
      : "selected none",
  ];
  const w = 640;
  const h = lines.length * 15 + 16;
  ctx.save();
  ctx.fillStyle = withAlpha("#000000", 0.72);
  roundRect(ctx, 8, 64, w, h, 3);
  ctx.fill();
  ctx.strokeStyle = withAlpha("#39ff88", 0.5);
  ctx.stroke();
  ctx.restore();
  lines.forEach((l, i) => {
    text(ctx, l, 18, 82 + i * 15, { size: 11, color: "#8dffb8" });
  });
}
