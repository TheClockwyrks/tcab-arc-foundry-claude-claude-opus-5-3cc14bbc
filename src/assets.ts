/**
 * Loads every produced asset. All URLs come from the bundler (page-relative, never
 * root-absolute) so the built site runs from any base path (`specs/assets.md`).
 */

import type { ParticleSystem } from "@test-cabinet/particle-runtime";
import { COMBOS, COMP_TYPES, QUALITY_KEY } from "./core/data";

const pngUrls = import.meta.glob("../assets/**/*.png", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

const wavUrls = import.meta.glob("../assets/audio/*.wav", {
  eager: true,
  query: "?url",
  import: "default",
}) as Record<string, string>;

const fxSystems = import.meta.glob("../assets/fx/*.json", {
  eager: true,
  import: "default",
}) as Record<string, ParticleSystem>;

function url(rel: string): string {
  const key = `../assets/${rel}`;
  const u = pngUrls[key];
  if (!u) throw new Error(`missing produced asset: ${rel}`);
  return u;
}

export interface Sprites {
  yard: HTMLImageElement[];
  entry: HTMLImageElement;
  collector: HTMLImageElement;
  pylon: HTMLImageElement;
  housing: HTMLImageElement;
  housingTop: HTMLImageElement;
  blocker: HTMLImageElement[];
  decals: HTMLImageElement[];
  press: HTMLImageElement[];
  /** `base[type][tier]`, `head[type][tier]`, `fire[type][frame]`. */
  base: Record<string, HTMLImageElement[]>;
  head: Record<string, HTMLImageElement[]>;
  fire: Record<string, HTMLImageElement[]>;
  comboBase: Record<string, HTMLImageElement>;
  comboHead: Record<string, HTMLImageElement>;
  comboFire: Record<string, HTMLImageElement[]>;
  shot: Record<string, HTMLImageElement>;
  load: Record<string, HTMLImageElement[]>;
  icon: Record<string, HTMLImageElement>;
}

export const systems: Record<string, ParticleSystem> = {};
for (const [k, v] of Object.entries(fxSystems)) {
  systems[k.split("/").pop()!.replace(".json", "")] = v;
}

export const audioUrls: Record<string, string> = {};
for (const [k, v] of Object.entries(wavUrls)) {
  audioUrls[k.split("/").pop()!.replace(".wav", "")] = v;
}

function img(rel: string): HTMLImageElement {
  const el = new Image();
  el.src = url(rel);
  return el;
}

export async function loadSprites(): Promise<Sprites> {
  const pending: HTMLImageElement[] = [];
  const take = (rel: string) => {
    const el = img(rel);
    pending.push(el);
    return el;
  };

  const base: Record<string, HTMLImageElement[]> = {};
  const head: Record<string, HTMLImageElement[]> = {};
  const fire: Record<string, HTMLImageElement[]> = {};
  for (const t of COMP_TYPES) {
    base[t] = QUALITY_KEY.map((q) => take(`components/${t}/base_${q}.png`));
    head[t] = QUALITY_KEY.map((q) => take(`components/${t}/head_${q}.png`));
    fire[t] = [0, 1, 2, 3].map((i) => take(`components/${t}/fire_${i}.png`));
  }

  const comboBase: Record<string, HTMLImageElement> = {};
  const comboHead: Record<string, HTMLImageElement> = {};
  const comboFire: Record<string, HTMLImageElement[]> = {};
  for (const c of COMBOS) {
    comboBase[c.id] = take(`combos/${c.id}/base.png`);
    comboHead[c.id] = take(`combos/${c.id}/head.png`);
    comboFire[c.id] = [0, 1, 2].map((i) => take(`combos/${c.id}/fire_${i}.png`));
  }

  const shot: Record<string, HTMLImageElement> = {};
  for (const k of ["capacitor", "emitter", "discharge", "choke", "rectifier"]) {
    shot[k] = take(`projectiles/${k}.png`);
  }

  const load: Record<string, HTMLImageElement[]> = {};
  for (const k of ["mote", "spark", "slug", "cluster", "filament", "dynamo", "overload"]) {
    load[k] = [0, 1, 2, 3].map((i) => take(`load/${k}/f${i}.png`));
  }

  const icon: Record<string, HTMLImageElement> = {};
  for (const k of [
    "charge", "integrity", "type_combo",
    ...COMP_TYPES.map((t) => `type_${t}`),
    "load_mote", "load_spark", "load_slug", "load_cluster", "load_filament", "load_dynamo",
  ]) {
    icon[k] = take(`icons/${k}.png`);
  }

  const sprites: Sprites = {
    yard: [0, 1, 2, 3].map((i) => take(`board/yard_${i}.png`)),
    entry: take("board/entry.png"),
    collector: take("board/collector.png"),
    pylon: take("board/pylon.png"),
    housing: take("board/housing.png"),
    housingTop: take("board/housing_top.png"),
    blocker: [0, 1, 2].map((i) => take(`board/blocker_${i}.png`)),
    decals: ["stencil", "hazard", "trench", "drain", "plate", "stain"].map((k) =>
      take(`board/decal_${k}.png`),
    ),
    press: [0, 1, 2, 3, 4, 5].map((i) => take(`fx/press/press_${i}.png`)),
    base, head, fire, comboBase, comboHead, comboFire, shot, load, icon,
  };

  await Promise.all(
    pending.map(
      (el) =>
        new Promise<void>((resolve) => {
          if (el.complete) return resolve();
          el.onload = () => resolve();
          el.onerror = () => resolve();
        }),
    ),
  );
  return sprites;
}
