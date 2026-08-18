/**
 * Pure geometry for every clickable control. The renderer draws from these rects and
 * the input layer hit-tests against them, so `panelButtons()` / `menuButtons()` /
 * `statusControls()` in `window.__foundry` report exactly the regions that are drawn
 * and exactly the regions a click activates (`specs/instrumentation.md`).
 *
 * The inspector's action set depends only on WHICH structure is selected, never on
 * anything else in the game state, so the panel never reflows under the pointer
 * (`specs/controls.md`, the fixed-slot rule).
 */

import {
  COMBO_BY_ID, DIFFICULTIES, DIFFICULTY_ORDER, MAPS, MAP_ORDER, MAX_REFINE,
  QUALITY_NAME, REFINE_COST, comboUpgradeCost,
} from "../core/data";
import type { Game, Structure } from "../core/game";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Btn extends Rect {
  action: string;
  label: string;
  disabled: boolean;
  /** Extra payload the input layer needs (a recipe id, a map id, ...). */
  data?: string;
}

export interface StatusCtl extends Rect {
  action: "speed" | "pause" | "mute";
  label: string;
  state: boolean | number;
}

// ------------------------------------------------------------------ status bar

export const R_CHARGE: Rect = { x: 20, y: 8, w: 130, h: 40 };
export const R_INTEGRITY: Rect = { x: 168, y: 8, w: 160, h: 40 };
export const R_WAVE: Rect = { x: 366, y: 8, w: 300, h: 40 };
export const R_MAZE: Rect = { x: 690, y: 10, w: 128, h: 36 };
export const R_COMBOS: Rect = { x: 832, y: 14, w: 92, h: 28 };
export const R_DMGBOARD: Rect = { x: 932, y: 14, w: 108, h: 28 };
export const R_SPEED: Rect = { x: 1112, y: 14, w: 52, h: 28 };
export const R_PAUSE: Rect = { x: 1172, y: 14, w: 40, h: 28 };
export const R_MUTE: Rect = { x: 1220, y: 14, w: 40, h: 28 };

/** The screens that draw the yard, and therefore the status bar, behind them. */
export function hasStatusBar(g: Game): boolean {
  return (
    g.screen === "playing" || g.screen === "paused" ||
    g.screen === "victory" || g.screen === "overload"
  );
}

export function statusControls(g: Game): StatusCtl[] {
  if (!hasStatusBar(g)) return [];
  return [
    { ...R_SPEED, action: "speed", label: `${g.speed}x`, state: g.speed },
    { ...R_PAUSE, action: "pause", label: g.paused ? "PLAY" : "PAUSE", state: g.paused },
    { ...R_MUTE, action: "mute", label: g.muted ? "MUTED" : "SOUND", state: g.muted },
  ];
}

// ----------------------------------------------------------------- build panel

export const PANEL_CX = 1012;
export const PANEL_CW = 256;

export const R_ODDS: Rect = { x: PANEL_CX, y: 64, w: PANEL_CW, h: 56 };
export const R_REFINE: Rect = { x: PANEL_CX, y: 126, w: PANEL_CW, h: 46 };
export const R_STAMP: Rect = { x: PANEL_CX, y: 178, w: PANEL_CW, h: 46 };
export const R_INSPECT: Rect = { x: PANEL_CX, y: 232, w: PANEL_CW, h: 246 };

const ACTION_TOP = 486;
const ACTION_H = 26;
const ACTION_GAP = 5;

export function actionSlot(i: number): Rect {
  return {
    x: PANEL_CX,
    y: ACTION_TOP + i * (ACTION_H + ACTION_GAP),
    w: PANEL_CW,
    h: ACTION_H,
  };
}

/** The action set a structure can EVER offer, in fixed slot order. */
export function panelButtons(g: Game): Btn[] {
  if (!hasStatusBar(g)) return [];
  if (g.held?.active) return [];
  const s = g.byId(g.selected);
  if (!s) return [];
  const out: Btn[] = [];
  const push = (action: string, label: string, disabled: boolean, data?: string) => {
    out.push({ ...actionSlot(out.length), action, label, disabled, data });
  };
  const build = g.phase === "build";

  if (s.kind === "blocker") {
    push("remove", "DISMANTLE", !build);
    return out;
  }

  if (s.kind === "combo") {
    const def = COMBO_BY_ID[s.comboId!];
    const lvl = s.level ?? 0;
    if (lvl >= 3) push("comboupgrade", "UPGRADE  ·  MAX LEVEL", true);
    else {
      const cost = comboUpgradeCost(def, lvl + 1);
      push("comboupgrade", `UPGRADE → LV ${lvl + 1}   ${cost}`, g.charge < cost);
    }
    push("targeting", `TARGET · ${s.targeting.toUpperCase()}`, false);
    push("remove", "DISMANTLE", !build);
    return out;
  }

  const candidate = s.kind === "candidate";
  if (candidate) {
    push("keep", "KEEP", !build);
    const q = s.quality ?? 1;
    push(
      "downgrade",
      q >= 2 ? `DOWNGRADE ${QUALITY_NAME[q - 2]}` : "DOWNGRADE",
      !build || q < 2,
    );
  }

  const partner = g.qualityPartner(s);
  const freshQuality = !!partner && (candidate || partner.kind === "candidate");
  push(
    "combine",
    partner ? `COMBINE → ${QUALITY_NAME[s.quality ?? 1]}` : "COMBINE",
    !partner || (freshQuality && !build),
  );

  const recipes = g.reachableRecipes(s);
  for (let i = 0; i < 3; i++) {
    const r = recipes[i];
    if (!r) {
      push("comborecipe", "COMBINE SPECIAL  ·  —", true);
    } else {
      const fresh = r.pieces.some((p) => p.kind === "candidate");
      push("comborecipe", `COMBINE SPECIAL → ${r.def.name}`, fresh && !build, r.def.id);
    }
  }

  if (!candidate && s.type !== "regulator") {
    push("targeting", `TARGET · ${s.targeting.toUpperCase()}`, false);
  }
  push("remove", "DISMANTLE", !build);
  return out;
}

// ------------------------------------------------------------------ the menus

export const MENU_ITEM_W = 380;
export const MENU_ITEM_H = 42;

export function menuButtons(g: Game): Btn[] {
  switch (g.screen) {
    case "title":
      return [
        { action: "salvage", label: "SALVAGE", x: 450, y: 386, w: MENU_ITEM_W, h: MENU_ITEM_H, disabled: false },
        { action: "howto", label: "HOW TO PLAY", x: 450, y: 448, w: MENU_ITEM_W, h: MENU_ITEM_H, disabled: false },
      ];
    case "mapselect": {
      const out: Btn[] = MAP_ORDER.map((id, i) => ({
        action: `map-${id}`,
        label: MAPS[id].name,
        x: 78 + i * 384,
        y: 148,
        w: 356,
        h: 400,
        disabled: false,
        data: id,
      }));
      out.push({ action: "back", label: "BACK", x: 550, y: 574, w: 180, h: 44, disabled: false });
      return out;
    }
    case "difficultyselect": {
      const out: Btn[] = DIFFICULTY_ORDER.map((id, i) => ({
        action: `difficulty-${id}`,
        label: DIFFICULTIES[id].name,
        x: 78 + i * 384,
        y: 156,
        w: 356,
        h: 384,
        disabled: false,
        data: id,
      }));
      out.push({ action: "back", label: "BACK", x: 550, y: 566, w: 180, h: 44, disabled: false });
      return out;
    }
    case "howto":
      return [{ action: "back", label: "BACK TO MENU", x: 490, y: 650, w: 300, h: 44, disabled: false }];
    case "paused":
      return [
        { action: "resume", label: "RESUME", x: 490, y: 300, w: 300, h: 46, disabled: false },
        { action: "restart", label: "RESTART", x: 490, y: 358, w: 300, h: 46, disabled: false },
        { action: "quit", label: "QUIT TO MENU", x: 490, y: 416, w: 300, h: 46, disabled: false },
      ];
    case "victory":
    case "overload":
      return [
        {
          action: "again",
          label: g.screen === "victory" ? "PLAY AGAIN" : "TRY AGAIN",
          x: 466, y: 452, w: 164, h: 46, disabled: false,
        },
        { action: "menu", label: "MENU", x: 650, y: 452, w: 164, h: 46, disabled: false },
      ];
    default:
      return [];
  }
}

export function hit(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** Refinement label + cost for the UPGRADE QUALITY control. */
export function refineLabel(g: Game): { label: string; cost: number; can: boolean } {
  if (g.refinement >= MAX_REFINE) {
    return { label: `R${MAX_REFINE} · MAX`, cost: 0, can: false };
  }
  const cost = REFINE_COST[g.refinement + 1];
  return {
    label: `R${g.refinement} → R${g.refinement + 1}`,
    cost,
    can: g.charge >= cost,
  };
}

export function selectedStructure(g: Game): Structure | null {
  return g.byId(g.selected);
}
