/**
 * The tile grid, the waypoint platforms, and the pathing the Load walks:
 * A* over open tiles between consecutive waypoints, minimising route LENGTH with a
 * diagonal step costing sqrt(2) against an orthogonal step's 1 (`specs/board.md`).
 */

import { COLS, ROWS, TILE, BOARD_Y, tileCX, tileCY, type MapDef } from "./data";

export const enum Tile {
  Open = 0,
  Blocked = 1,
  Fixed = 2,
  Waypoint = 3,
}

export const SQRT2 = Math.SQRT2;

export const idx = (col: number, row: number) => row * COLS + col;
export const inBounds = (col: number, row: number) =>
  col >= 0 && col < COLS && row >= 0 && row < ROWS;

export interface Pt {
  x: number;
  y: number;
}

/**
 * The 4-tile T-shaped platform of a waypoint anchor: the three tiles in its row plus
 * one stem toward the board's vertical centre.
 */
export function platformTiles(col: number, row: number): [number, number][] {
  const stemRow = row < 16 ? row + 1 : row - 1;
  return [
    [col - 1, row],
    [col, row],
    [col + 1, row],
    [col, stemRow],
  ];
}

/** The mutable tile state of one map, plus the walls the player has built. */
export class Grid {
  readonly tiles: Uint8Array;
  readonly map: MapDef;

  constructor(map: MapDef) {
    this.map = map;
    this.tiles = new Uint8Array(COLS * ROWS);
    for (const [c0, r0, c1, r1] of map.housings) {
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          if (inBounds(c, r)) this.tiles[idx(c, r)] = Tile.Fixed;
        }
      }
    }
    for (const [c, r] of map.waypoints) {
      for (const [pc, pr] of platformTiles(c, r)) {
        if (inBounds(pc, pr)) this.tiles[idx(pc, pr)] = Tile.Waypoint;
      }
    }
  }

  at(col: number, row: number): Tile {
    if (!inBounds(col, row)) return Tile.Fixed;
    return this.tiles[idx(col, row)] as Tile;
  }

  walkable(col: number, row: number): boolean {
    if (!inBounds(col, row)) return false;
    const t = this.tiles[idx(col, row)];
    return t === Tile.Open || t === Tile.Waypoint;
  }

  /** Mark or clear a 2x2 footprint. */
  setFootprint(col: number, row: number, blocked: boolean): void {
    for (let r = row; r <= row + 1; r++) {
      for (let c = col; c <= col + 1; c++) {
        if (inBounds(c, r)) this.tiles[idx(c, r)] = blocked ? Tile.Blocked : Tile.Open;
      }
    }
  }

  /** Whether a 2x2 footprint sits on four Open tiles inside the board. */
  footprintFree(col: number, row: number): boolean {
    if (col < 0 || row < 0 || col > COLS - 2 || row > ROWS - 2) return false;
    for (let r = row; r <= row + 1; r++) {
      for (let c = col; c <= col + 1; c++) {
        if (this.tiles[idx(c, r)] !== Tile.Open) return false;
      }
    }
    return true;
  }
}

// ------------------------------------------------------------------ pathfinding

const NEIGHBOURS: [number, number, number][] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, SQRT2], [1, -1, SQRT2], [-1, 1, SQRT2], [-1, -1, SQRT2],
];

const gScore = new Float64Array(COLS * ROWS);
const fScore = new Float64Array(COLS * ROWS);
const cameFrom = new Int32Array(COLS * ROWS);
const closed = new Uint8Array(COLS * ROWS);
const openMark = new Uint8Array(COLS * ROWS);

/** Octile heuristic — admissible for the 1 / sqrt(2) step costs. */
function heuristic(ac: number, ar: number, bc: number, br: number): number {
  const dx = Math.abs(ac - bc);
  const dy = Math.abs(ar - br);
  return dx + dy + (SQRT2 - 2) * Math.min(dx, dy);
}

/** A binary min-heap over tile indices keyed by `fScore`. */
class Heap {
  private data: number[] = [];
  get size(): number {
    return this.data.length;
  }
  clear(): void {
    this.data.length = 0;
  }
  push(v: number): void {
    const d = this.data;
    d.push(v);
    let i = d.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (fScore[d[p]] <= fScore[d[i]]) break;
      const t = d[p]; d[p] = d[i]; d[i] = t;
      i = p;
    }
  }
  pop(): number {
    const d = this.data;
    const top = d[0];
    const last = d.pop()!;
    if (d.length) {
      d[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < d.length && fScore[d[l]] < fScore[d[m]]) m = l;
        if (r < d.length && fScore[d[r]] < fScore[d[m]]) m = r;
        if (m === i) break;
        const t = d[m]; d[m] = d[i]; d[i] = t;
        i = m;
      }
    }
    return top;
  }
}

const heap = new Heap();

export interface PathResult {
  /** Tile indices from start to goal, inclusive. */
  tiles: number[];
  /** Route length in tiles (orthogonal step 1, diagonal sqrt(2)). */
  length: number;
}

/**
 * The shortest open route between two tiles, minimising length. A diagonal step is
 * allowed only when both orthogonally-adjacent tiles it cuts past are open, so the
 * Load never squeezes through the corner gap between two diagonally-touching walls.
 */
export function findPath(
  grid: Grid,
  sc: number, sr: number,
  gc: number, gr: number,
): PathResult | null {
  if (!grid.walkable(sc, sr) || !grid.walkable(gc, gr)) return null;
  const start = idx(sc, sr);
  const goal = idx(gc, gr);
  closed.fill(0);
  openMark.fill(0);
  heap.clear();
  gScore[start] = 0;
  fScore[start] = heuristic(sc, sr, gc, gr);
  cameFrom[start] = -1;
  heap.push(start);
  openMark[start] = 1;

  while (heap.size) {
    const cur = heap.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) {
      const tiles: number[] = [];
      let n = cur;
      while (n !== -1) {
        tiles.push(n);
        n = cameFrom[n];
      }
      tiles.reverse();
      return { tiles, length: gScore[goal] };
    }
    const cc = cur % COLS;
    const cr = (cur / COLS) | 0;
    for (const [dc, dr, cost] of NEIGHBOURS) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (!grid.walkable(nc, nr)) continue;
      if (dc !== 0 && dr !== 0) {
        if (!grid.walkable(cc + dc, cr) || !grid.walkable(cc, cr + dr)) continue;
      }
      const n = idx(nc, nr);
      if (closed[n]) continue;
      const tentative = gScore[cur] + cost;
      if (openMark[n] && tentative >= gScore[n]) continue;
      cameFrom[n] = cur;
      gScore[n] = tentative;
      fScore[n] = tentative + heuristic(nc, nr, gc, gr);
      openMark[n] = 1;
      heap.push(n);
    }
  }
  return null;
}

const reachQueue = new Int32Array(COLS * ROWS);
const reachSeen = new Uint8Array(COLS * ROWS);

/** Whether any open route exists between two tiles (a cheap never-seal probe). */
export function reachable(
  grid: Grid,
  sc: number, sr: number,
  gc: number, gr: number,
): boolean {
  if (!grid.walkable(sc, sr) || !grid.walkable(gc, gr)) return false;
  reachSeen.fill(0);
  let head = 0;
  let tail = 0;
  const start = idx(sc, sr);
  const goal = idx(gc, gr);
  reachQueue[tail++] = start;
  reachSeen[start] = 1;
  while (head < tail) {
    const cur = reachQueue[head++];
    if (cur === goal) return true;
    const cc = cur % COLS;
    const cr = (cur / COLS) | 0;
    for (const [dc, dr] of NEIGHBOURS) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (!grid.walkable(nc, nr)) continue;
      if (dc !== 0 && dr !== 0) {
        if (!grid.walkable(cc + dc, cr) || !grid.walkable(cc, cr + dr)) continue;
      }
      const n = idx(nc, nr);
      if (reachSeen[n]) continue;
      reachSeen[n] = 1;
      reachQueue[tail++] = n;
    }
  }
  return false;
}

/** The pixel-space waypoints of a tile path, plus the remaining length at each node. */
export interface Route {
  pts: Pt[];
  /** `remain[i]` is the route length in tiles from node `i` to the end. */
  remain: number[];
  length: number;
}

export function toRoute(res: PathResult | null): Route | null {
  if (!res) return null;
  const pts: Pt[] = res.tiles.map((t) => ({
    x: tileCX(t % COLS),
    y: tileCY((t / COLS) | 0),
  }));
  const remain = new Array<number>(pts.length).fill(0);
  for (let i = pts.length - 2; i >= 0; i--) {
    const dx = (pts[i + 1].x - pts[i].x) / TILE;
    const dy = (pts[i + 1].y - pts[i].y) / TILE;
    remain[i] = remain[i + 1] + Math.hypot(dx, dy);
  }
  return { pts, remain, length: res.length };
}

/** A straight-line route through a list of pixel points (the Filament's flight). */
export function straightRoute(pts: Pt[]): Route {
  const remain = new Array<number>(pts.length).fill(0);
  for (let i = pts.length - 2; i >= 0; i--) {
    remain[i] = remain[i + 1] + Math.hypot(
      (pts[i + 1].x - pts[i].x) / TILE,
      (pts[i + 1].y - pts[i].y) / TILE,
    );
  }
  return { pts, remain, length: remain[0] ?? 0 };
}

/** Convert a pixel position to the tile that contains it. */
export function tileAt(x: number, y: number): [number, number] {
  return [Math.floor(x / TILE), Math.floor((y - BOARD_Y) / TILE)];
}
