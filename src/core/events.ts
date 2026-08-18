/**
 * The simulation is render-free (`specs/instrumentation.md`): it never touches a
 * canvas or the wall clock. When something happens that wants a particle burst or a
 * sound, it pushes one of these onto a queue that the presentation layer drains.
 */
import type { Pt } from "./board";

export type Ev =
  | { t: "stamp"; x: number; y: number }
  | { t: "settle"; x: number; y: number }
  | { t: "combine"; x: number; y: number; combo: boolean }
  | { t: "fire"; type: string; tier: number; x: number; y: number; tx: number; ty: number }
  | { t: "chain"; tier: number; pts: Pt[] }
  | { t: "impact"; x: number; y: number; scale: number; color: string }
  | { t: "splash"; x: number; y: number; radius: number; tier: number }
  | { t: "slow"; x: number; y: number }
  | { t: "burn"; x: number; y: number }
  | { t: "death"; x: number; y: number; big: boolean }
  | { t: "leak"; x: number; y: number }
  | { t: "wavestart"; wave: number }
  | { t: "waveclear"; wave: number }
  | { t: "refine" }
  | { t: "comboupgrade" }
  | { t: "victory" }
  | { t: "overload" }
  | { t: "deny" }
  | { t: "click" };
