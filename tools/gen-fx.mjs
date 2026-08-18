// The electrical effects, authored with `particle-2d`. Each run emits a
// `system.json` that the game plays live through
// `@test-cabinet/particle-runtime/canvas` — simulated at runtime, never a canned
// frame. Systems whose name starts with `arc`/`chain` are authored along a
// canonical +x axis so the game can lay them from a firing head to its target.

import fs from "node:fs";
import path from "node:path";
import { Batch, WORK, mix } from "./lib/paint.mjs";
import { PAL } from "./palette.mjs";

const OUT = "assets/fx";

class Fx {
  constructor(batch, name, { w, h, durationMs, fps = 60, loop = false }) {
    this.b = batch;
    this.name = name;
    this.cfg = path.join(WORK, "cfg", `fx_${name}.json`);
    fs.mkdirSync(path.dirname(this.cfg), { recursive: true });
    fs.mkdirSync(OUT, { recursive: true });
    fs.mkdirSync(path.join(WORK, "fxprev"), { recursive: true });
    fs.writeFileSync(
      this.cfg,
      JSON.stringify({
        width: w,
        height: h,
        duration_ms: durationMs,
        fps,
        actions: path.join(WORK, "log", `fx_${name}.json`),
        preview: path.join(WORK, "fxprev", `${name}.gif`),
        system: path.join(OUT, `${name}.json`),
      }),
    );
    this.b.push(["particle-2d", "init", "--config", this.cfg]);
    this.b.push(["particle-2d", "set-timeline", "--config", this.cfg, "--loop", String(loop)]);
  }
  op(cmd, args) {
    this.b.push(["particle-2d", cmd, "--config", this.cfg, ...args]);
    return this;
  }
  emitter(name, o) {
    const a = ["--name", name, "--shape", o.shape || "point", "--x", o.x, "--y", o.y,
      "--lifetime", o.lifetime, "--speed", o.speed];
    if (o.radius != null) a.push("--radius", o.radius);
    if (o.sizeX != null) a.push("--size-x", o.sizeX);
    if (o.sizeY != null) a.push("--size-y", o.sizeY);
    if (o.rate != null) a.push("--rate", o.rate);
    if (o.burst != null) a.push("--burst", o.burst);
    if (o.at != null) a.push("--at", o.at);
    if (o.lifetimeSpread != null) a.push("--lifetime-spread", o.lifetimeSpread);
    if (o.speedSpread != null) a.push("--speed-spread", o.speedSpread);
    if (o.dirX != null) a.push("--dir-x", o.dirX);
    if (o.dirY != null) a.push("--dir-y", o.dirY);
    if (o.cone != null) a.push("--cone-angle", o.cone);
    if (o.seed != null) a.push("--seed", o.seed);
    return this.op("add-emitter", a);
  }
  particle(name, o) {
    const a = ["--emitter", name];
    if (o.sizeCurve) a.push("--size-curve", o.sizeCurve);
    if (o.sizeFrom != null) a.push("--size-from", o.sizeFrom);
    if (o.sizeTo != null) a.push("--size-to", o.sizeTo);
    if (o.opacityCurve) a.push("--opacity-curve", o.opacityCurve);
    if (o.opacityFrom != null) a.push("--opacity-from", o.opacityFrom);
    if (o.opacityTo != null) a.push("--opacity-to", o.opacityTo);
    if (o.gradient) a.push("--color-gradient", o.gradient);
    if (o.rotation != null) a.push("--rotation", o.rotation);
    if (o.stretch != null) a.push("--stretch", o.stretch);
    return this.op("set-particle", a);
  }
  forces(o, emitterName) {
    const a = [];
    if (emitterName) a.push("--emitter", emitterName);
    if (o.gravity != null) a.push("--gravity", o.gravity);
    if (o.gravityDir) a.push("--gravity-dir", o.gravityDir);
    if (o.drag != null) a.push("--drag", o.drag);
    if (o.radial != null) a.push("--radial", o.radial);
    if (o.vortex != null) a.push("--vortex", o.vortex);
    if (o.turbulence) a.push("--turbulence", o.turbulence);
    if (o.wind) a.push("--wind", o.wind);
    return this.op("set-forces", a);
  }
  sub(parent, on, child) {
    return this.op("add-subemitter", ["--parent", parent, "--on", on, "--emitter", child]);
  }
  render() {
    return this.op("render", []);
  }
}

const WHITE = PAL.arcCore;

export function generateFx() {
  const b = new Batch("fx");

  // ------------------------------------------------------- build spark (stamp)
  {
    const f = new Fx(b, "build_spark", { w: 120, h: 120, durationMs: 900 });
    f.emitter("shower", {
      shape: "disc", radius: 12, x: 60, y: 60, burst: 46, at: 0,
      lifetime: 520, lifetimeSpread: 180, speed: 130, speedSpread: 70,
      dirY: 1, cone: 360, seed: 91,
    });
    f.particle("shower", {
      sizeCurve: "ease-out", sizeFrom: 1.5, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.charge}@0.35,${PAL.arcnode}@0.75,#3a1c06@1`,
      stretch: 2.4,
    });
    f.forces({ gravity: 260, drag: 1.1, turbulence: "40,0.05" }, "shower");
    f.emitter("snap", {
      shape: "disc", radius: 20, x: 60, y: 60, burst: 16, at: 0,
      lifetime: 190, lifetimeSpread: 60, speed: 40, speedSpread: 40,
      cone: 360, seed: 17,
    });
    f.particle("snap", {
      sizeCurve: "ease-out", sizeFrom: 3.4, sizeTo: 0.2,
      opacityCurve: "linear", opacityFrom: 1, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.entry}@0.6,#0d2436@1`,
    });
    f.emitter("dust", {
      shape: "disc", radius: 18, x: 60, y: 60, burst: 14, at: 40,
      lifetime: 720, lifetimeSpread: 200, speed: 26, speedSpread: 20,
      cone: 360, seed: 55,
    });
    f.particle("dust", {
      sizeCurve: "linear", sizeFrom: 2.2, sizeTo: 3.4,
      opacityCurve: "ease-out", opacityFrom: 0.5, opacityTo: 0,
      gradient: `#6b6455@0,#2a2620@1`,
    });
    f.forces({ drag: 2.2 }, "dust");
    f.render();
  }

  // ---------------------------------------------------------- combine flash
  {
    const f = new Fx(b, "combine_flash", { w: 140, h: 140, durationMs: 950 });
    // the implosion: particles launched outward with a strong inward pull
    f.emitter("implode", {
      shape: "disc", radius: 46, x: 70, y: 70, burst: 60, at: 0,
      lifetime: 430, lifetimeSpread: 90, speed: 12, speedSpread: 10,
      cone: 360, seed: 3,
    });
    f.particle("implode", {
      sizeCurve: "ease-in", sizeFrom: 2.6, sizeTo: 0.2,
      opacityCurve: "ease-in", opacityFrom: 0.35, opacityTo: 1,
      gradient: `${PAL.q4}@0,${PAL.capacitor}@0.5,${WHITE}@1`,
      stretch: 2.2,
    });
    f.forces({ radial: -520, drag: 0.4 }, "implode");
    // the payoff flare
    f.emitter("flare", {
      shape: "point", x: 70, y: 70, burst: 34, at: 380,
      lifetime: 460, lifetimeSpread: 140, speed: 190, speedSpread: 90,
      cone: 360, seed: 29,
    });
    f.particle("flare", {
      sizeCurve: "ease-out", sizeFrom: 2.2, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.q5}@0.4,${PAL.arcnode}@1`,
      stretch: 3,
    });
    f.forces({ drag: 2.6 }, "flare");
    f.emitter("core", {
      shape: "point", x: 70, y: 70, burst: 10, at: 380,
      lifetime: 300, speed: 6, cone: 360, seed: 71,
    });
    f.particle("core", {
      sizeCurve: "ease-out", sizeFrom: 9, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.q5}@1`,
    });
    f.render();
  }

  // ------------------------------------------------- arc bolts (single bolt)
  // Authored along +x: the game maps (10,30) -> (190,30) onto head -> target, so one
  // authored system serves every distance and heading.
  const BOLTS = [
    { name: "arc_bolt", color: PAL.capacitor, tail: "#0b1a2e", heavy: false },
    { name: "arc_bolt_heavy", color: PAL.discharge, tail: "#3a0713", heavy: true },
    { name: "arc_bolt_choke", color: PAL.choke, tail: "#06333b", heavy: false },
    { name: "arc_bolt_rect", color: PAL.rectifier, tail: "#2d0a02", heavy: false },
    { name: "arc_bolt_gold", color: PAL.combo, tail: "#3a2c05", heavy: true },
  ];
  for (const { name, color, tail, heavy } of BOLTS) {
    const f = new Fx(b, name, { w: 200, h: 60, durationMs: 420 });
    const n = heavy ? 9 : 7;
    for (let i = 0; i < n; i++) {
      const x = 10 + (180 * i) / (n - 1);
      const key = `seg${i}`;
      f.emitter(key, {
        shape: "disc", radius: heavy ? 5 : 3, x, y: 30,
        burst: heavy ? 14 : 10, at: i * (heavy ? 8 : 5),
        lifetime: heavy ? 280 : 220, lifetimeSpread: 80,
        speed: heavy ? 60 : 42, speedSpread: heavy ? 40 : 26,
        cone: 360, seed: 100 + i,
      });
      f.particle(key, {
        sizeCurve: "ease-out", sizeFrom: heavy ? 2.5 : 1.7, sizeTo: 0,
        opacityCurve: "ease-out", opacityFrom: 0.95, opacityTo: 0,
        // a white-hot core that cools into the component's own colour
        gradient: `${mix(color, WHITE, 0.8)}@0,${color}@0.4,${tail}@1`,
        stretch: 3.2,
      });
      f.forces({ drag: heavy ? 2.2 : 2.8, turbulence: heavy ? "150,0.09" : "90,0.08" }, key);
    }
    // a fork that whips off the length of the bolt
    f.emitter("fork", {
      shape: "edge", sizeX: 150, x: 100, y: 30,
      burst: heavy ? 26 : 16, at: 30,
      lifetime: 200, lifetimeSpread: 80, speed: heavy ? 150 : 110, speedSpread: 70,
      cone: 360, seed: 404,
    });
    f.particle("fork", {
      sizeCurve: "ease-out", sizeFrom: heavy ? 2 : 1.4, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 0.9, opacityTo: 0,
      gradient: `${WHITE}@0,${color}@1`,
      stretch: 3.4,
    });
    f.forces({ drag: 3.4 }, "fork");
    f.render();
  }

  // ------------------------------------------------------- chain-lightning leap
  {
    const f = new Fx(b, "chain_link", { w: 200, h: 60, durationMs: 380 });
    const n = 8;
    for (let i = 0; i < n; i++) {
      const x = 10 + (180 * i) / (n - 1);
      const key = `link${i}`;
      f.emitter(key, {
        shape: "disc", radius: 6, x, y: 30, burst: 11, at: i * 4,
        lifetime: 250, lifetimeSpread: 90, speed: 70, speedSpread: 50,
        cone: 360, seed: 200 + i,
      });
      f.particle(key, {
        sizeCurve: "ease-out", sizeFrom: 1.9, sizeTo: 0,
        opacityCurve: "ease-out", opacityFrom: 0.95, opacityTo: 0,
        gradient: `${mix(PAL.coil, WHITE, 0.8)}@0,${PAL.coil}@0.4,#1c0b33@1`,
        stretch: 3.6,
      });
      f.forces({ drag: 2.4, turbulence: "210,0.14" }, key);
    }
    f.emitter("halo", {
      shape: "point", x: 190, y: 30, burst: 12, at: 40,
      lifetime: 260, speed: 90, speedSpread: 40, cone: 360, seed: 909,
    });
    f.particle("halo", {
      sizeCurve: "ease-out", sizeFrom: 2.8, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.coil}@1`,
    });
    f.forces({ drag: 3.2 }, "halo");
    f.render();
  }

  // ------------------------------------------------------------- spark spray
  {
    const f = new Fx(b, "spark_spray", { w: 200, h: 60, durationMs: 340 });
    f.emitter("fan", {
      shape: "cone", radius: 3, x: 10, y: 30, burst: 30, at: 0,
      lifetime: 260, lifetimeSpread: 70, speed: 360, speedSpread: 100,
      dirX: 1, dirY: 0, cone: 15, seed: 61,
    });
    f.particle("fan", {
      sizeCurve: "ease-out", sizeFrom: 1.3, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 0.95, opacityTo: 0,
      gradient: `${mix(PAL.emitter, WHITE, 0.75)}@0,${PAL.emitter}@0.4,#06251c@1`,
      stretch: 4.4,
    });
    f.forces({ drag: 2.6 }, "fan");
    f.emitter("muzzle", {
      shape: "point", x: 10, y: 30, burst: 6, at: 0,
      lifetime: 130, speed: 26, cone: 360, seed: 62,
    });
    f.particle("muzzle", {
      sizeCurve: "ease-out", sizeFrom: 3, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 0.95, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.emitter}@1`,
    });
    f.render();
  }

  // ---------------------------------------------------------- discharge ring
  {
    const f = new Fx(b, "discharge_ring", { w: 200, h: 200, durationMs: 700 });
    // the ring itself: a disc of particles shoved hard outward and braked
    f.emitter("ring", {
      shape: "disc", radius: 6, x: 100, y: 100, burst: 74, at: 0,
      lifetime: 430, lifetimeSpread: 40, speed: 300, speedSpread: 18,
      cone: 360, seed: 5,
    });
    f.particle("ring", {
      sizeCurve: "linear", sizeFrom: 2.6, sizeTo: 0.4,
      opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.arcnode}@0.4,#3a1c05@1`,
      stretch: 2.6,
    });
    f.forces({ drag: 5.2 }, "ring");
    f.emitter("inner", {
      shape: "disc", radius: 22, x: 100, y: 100, burst: 30, at: 30,
      lifetime: 330, lifetimeSpread: 110, speed: 110, speedSpread: 70,
      cone: 360, seed: 6,
    });
    f.particle("inner", {
      sizeCurve: "ease-out", sizeFrom: 3.2, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 0.9, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.charge}@0.4,${PAL.arcnode}@1`,
      stretch: 1.8,
    });
    f.forces({ drag: 3.4, turbulence: "180,0.07" }, "inner");
    f.emitter("core", {
      shape: "point", x: 100, y: 100, burst: 8, at: 0,
      lifetime: 220, speed: 4, cone: 360, seed: 7,
    });
    f.particle("core", {
      sizeCurve: "ease-out", sizeFrom: 8, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.arcnode}@1`,
    });
    f.render();
  }

  // ------------------------------------------------------- spark-burst impact
  {
    const f = new Fx(b, "impact_burst", { w: 90, h: 90, durationMs: 420 });
    f.emitter("burst", {
      shape: "point", x: 45, y: 45, burst: 22, at: 0,
      lifetime: 250, lifetimeSpread: 90, speed: 190, speedSpread: 90,
      cone: 360, seed: 13,
    });
    f.particle("burst", {
      sizeCurve: "ease-out", sizeFrom: 1.6, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 0.95, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.capacitor}@0.4,#0a1626@1`,
      stretch: 3.4,
    });
    f.forces({ drag: 4.5, gravity: 120 }, "burst");
    f.emitter("pop", {
      shape: "point", x: 45, y: 45, burst: 5, at: 0,
      lifetime: 150, speed: 4, cone: 360, seed: 14,
    });
    f.particle("pop", {
      sizeCurve: "ease-out", sizeFrom: 4.5, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.entry}@1`,
    });
    f.render();
  }

  // ------------------------------------------------------ death / EMP bursts
  for (const [name, scale, color, tail] of [
    // a charge unit pops in its own blue; the Dynamo's EMP is a violet shockwave
    ["death_burst", 1, PAL.entry, "#06202e"],
    ["death_burst_big", 2.2, PAL.dynamo, "#0a0612"],
  ]) {
    const f = new Fx(b, name, {
      w: Math.round(110 * scale), h: Math.round(110 * scale),
      durationMs: name === "death_burst" ? 620 : 1300,
    });
    const c = Math.round(55 * scale);
    f.emitter("shards", {
      shape: "disc", radius: 4 * scale, x: c, y: c,
      burst: Math.round(26 * scale), at: 0,
      lifetime: 400 * scale, lifetimeSpread: 160, speed: 180 * scale, speedSpread: 110,
      cone: 360, seed: 21,
    });
    f.particle("shards", {
      sizeCurve: "ease-out", sizeFrom: 2 * Math.sqrt(scale), sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
      gradient: `${WHITE}@0,${color}@0.35,${tail}@1`,
      stretch: 3,
    });
    f.forces({ drag: 3.2, gravity: 90, turbulence: `${120 * scale},0.06` }, "shards");
    f.emitter("emp", {
      shape: "disc", radius: 3 * scale, x: c, y: c,
      burst: Math.round(30 * scale), at: 20,
      lifetime: 440 * scale, lifetimeSpread: 40, speed: 200 * scale, speedSpread: 20,
      cone: 360, seed: 22,
    });
    f.particle("emp", {
      sizeCurve: "linear", sizeFrom: 2.4 * Math.sqrt(scale), sizeTo: 0.3,
      opacityCurve: "ease-out", opacityFrom: 0.95, opacityTo: 0,
      gradient: `${WHITE}@0,${color}@0.42,${tail}@1`,
      stretch: 2.2,
    });
    f.forces({ drag: 5.4 }, "emp");
    f.emitter("flash", {
      shape: "point", x: c, y: c, burst: 6, at: 0,
      lifetime: 260 * scale, speed: 3, cone: 360, seed: 23,
    });
    f.particle("flash", {
      sizeCurve: "ease-out", sizeFrom: 7 * scale, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
      gradient: `${WHITE}@0,${color}@1`,
    });
    f.render();
  }

  // ---------------------------------------------------------------- leak alarm
  {
    const f = new Fx(b, "leak_alarm", { w: 160, h: 160, durationMs: 1100 });
    f.emitter("surge", {
      shape: "disc", radius: 10, x: 80, y: 80, burst: 44, at: 0,
      lifetime: 620, lifetimeSpread: 160, speed: 22, speedSpread: 16,
      cone: 360, seed: 31,
    });
    f.particle("surge", {
      sizeCurve: "ease-in", sizeFrom: 3.2, sizeTo: 0.2,
      opacityCurve: "ease-in", opacityFrom: 0.5, opacityTo: 1,
      gradient: `${PAL.alert}@0,${PAL.charge}@0.6,${WHITE}@1`,
      stretch: 2,
    });
    f.forces({ radial: -300, vortex: 190, drag: 0.6 }, "surge");
    f.emitter("flare", {
      shape: "disc", radius: 8, x: 80, y: 80, burst: 26, at: 500,
      lifetime: 520, lifetimeSpread: 150, speed: 170, speedSpread: 80,
      cone: 360, seed: 32,
    });
    f.particle("flare", {
      sizeCurve: "ease-out", sizeFrom: 3.6, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.alert}@0.45,#2c0605@1`,
      stretch: 2.4,
    });
    f.forces({ drag: 2.4, gravity: -40 }, "flare");
    f.render();
  }

  // ------------------------------------------------------------- status effects
  {
    const f = new Fx(b, "slow_snap", { w: 80, h: 80, durationMs: 620 });
    f.emitter("clamp", {
      shape: "disc", radius: 17, x: 40, y: 40, burst: 22, at: 0,
      lifetime: 430, lifetimeSpread: 120, speed: 34, speedSpread: 22,
      cone: 360, seed: 41,
    });
    f.particle("clamp", {
      sizeCurve: "ease-out", sizeFrom: 2.4, sizeTo: 0.4,
      opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.choke}@0.4,#06333b@1`,
      rotation: 220,
    });
    f.forces({ radial: -140, vortex: 120, drag: 3.6 }, "clamp");
    f.emitter("frost", {
      shape: "disc", radius: 9, x: 40, y: 40, burst: 12, at: 60,
      lifetime: 520, lifetimeSpread: 160, speed: 14, speedSpread: 12,
      cone: 360, seed: 42,
    });
    f.particle("frost", {
      sizeCurve: "linear", sizeFrom: 1.2, sizeTo: 2.6,
      opacityCurve: "ease-out", opacityFrom: 0.8, opacityTo: 0,
      gradient: `${PAL.choke}@0,#0b2b33@1`,
    });
    f.render();
  }
  {
    const f = new Fx(b, "burn_flare", { w: 80, h: 90, durationMs: 700 });
    f.emitter("ignite", {
      shape: "disc", radius: 8, x: 40, y: 38, burst: 16, at: 0,
      lifetime: 340, lifetimeSpread: 120, speed: 90, speedSpread: 50,
      cone: 360, seed: 51,
    });
    f.particle("ignite", {
      sizeCurve: "ease-out", sizeFrom: 2.4, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 1, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.rectifier}@0.4,#2d0a02@1`,
      stretch: 2,
    });
    f.forces({ drag: 3, gravity: -110 }, "ignite");
    f.emitter("embers", {
      shape: "disc", radius: 10, x: 40, y: 40, rate: 30,
      lifetime: 640, lifetimeSpread: 220, speed: 34, speedSpread: 24,
      cone: 360, seed: 52,
    });
    f.particle("embers", {
      sizeCurve: "ease-out", sizeFrom: 1.5, sizeTo: 0.2,
      opacityCurve: "ease-in-out", opacityFrom: 0.95, opacityTo: 0,
      gradient: `${PAL.charge}@0,${PAL.rectifier}@0.5,#210500@1`,
    });
    f.forces({ gravity: -70, drag: 1.6, turbulence: "70,0.12" }, "embers");
    f.render();
  }
  {
    const f = new Fx(b, "aura_pulse", { w: 200, h: 200, durationMs: 1800, loop: true });
    f.emitter("pulse", {
      shape: "disc", radius: 5, x: 100, y: 100, burst: 22, at: 0,
      lifetime: 1500, lifetimeSpread: 60, speed: 66, speedSpread: 5,
      cone: 360, seed: 81,
    });
    f.particle("pulse", {
      sizeCurve: "linear", sizeFrom: 1.6, sizeTo: 0.5,
      opacityCurve: "ease-out", opacityFrom: 0.75, opacityTo: 0,
      gradient: `${PAL.regulator}@0,#22350c@1`,
    });
    f.forces({ drag: 0.05 }, "pulse");
    f.emitter("motes", {
      shape: "disc", radius: 44, x: 100, y: 100, rate: 6,
      lifetime: 1100, lifetimeSpread: 300, speed: 12, speedSpread: 8,
      cone: 360, seed: 82,
    });
    f.particle("motes", {
      sizeCurve: "ease-in-out", sizeFrom: 0.9, sizeTo: 0.1,
      opacityCurve: "ease-in-out", opacityFrom: 0.85, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.regulator}@1`,
    });
    f.forces({ vortex: 26, drag: 0.6 }, "motes");
    f.render();
  }

  // ------------------------------------------------------------ welcome extras
  {
    const f = new Fx(b, "muzzle_glow", { w: 60, h: 60, durationMs: 260 });
    f.emitter("flash", {
      shape: "point", x: 30, y: 30, burst: 9, at: 0,
      lifetime: 170, lifetimeSpread: 50, speed: 60, speedSpread: 40,
      cone: 360, seed: 71,
    });
    f.particle("flash", {
      sizeCurve: "ease-out", sizeFrom: 3, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 0.95, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.capacitor}@1`,
      stretch: 1.6,
    });
    f.forces({ drag: 5 }, "flash");
    f.render();
  }
  {
    const f = new Fx(b, "sink_ambience", { w: 100, h: 100, durationMs: 2200, loop: true });
    f.emitter("lick", {
      shape: "disc", radius: 15, x: 50, y: 50, rate: 15,
      lifetime: 620, lifetimeSpread: 240, speed: 40, speedSpread: 26,
      cone: 360, seed: 95,
    });
    f.particle("lick", {
      sizeCurve: "ease-out", sizeFrom: 1.4, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 0.75, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.collector}@0.5,#2a0705@1`,
      stretch: 2.4,
    });
    f.forces({ radial: -120, vortex: 60, drag: 1.4, turbulence: "60,0.1" }, "lick");
    f.render();
  }
  {
    const f = new Fx(b, "vent_ambience", { w: 100, h: 100, durationMs: 2200, loop: true });
    f.emitter("spill", {
      shape: "disc", radius: 10, x: 50, y: 50, rate: 17,
      lifetime: 700, lifetimeSpread: 260, speed: 55, speedSpread: 30,
      cone: 360, seed: 96,
    });
    f.particle("spill", {
      sizeCurve: "ease-out", sizeFrom: 1.5, sizeTo: 0,
      opacityCurve: "ease-out", opacityFrom: 0.8, opacityTo: 0,
      gradient: `${WHITE}@0,${PAL.entry}@0.5,#06202e@1`,
      stretch: 2.6,
    });
    f.forces({ drag: 1.8, turbulence: "90,0.09" }, "spill");
    f.render();
  }

  b.run();
  console.log("  fx systems:", fs.readdirSync(OUT).filter((n) => n.endsWith(".json")).length);
}

if (import.meta.url === `file://${process.argv[1]}`) generateFx();
