import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errs = [];
p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
p.on("console", (m) => { if (m.type()==="error") errs.push(m.text()); });
await p.goto("http://127.0.0.1:8099/runs/demo/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(600);

const t0 = Date.now();
const res = await p.evaluate(() => {
  const F = window.__foundry;
  F.reset({ seed: 11 });
  F.startRun({ map: "substation", difficulty: "medium" });
  F.setRefinement(6);
  F.setCharge(4000);
  F.setIntegrity(20);
  const runWave = () => {
    let guard = 0;
    while (F.snapshot().phase !== "build" && guard++ < 600) F.step(60);
    return guard;
  };
  // 16 levels: five rocks each, keep the first
  const plan = [
    [[10,3,"capacitor",3],[14,3,"coil",2],[18,3,"emitter",4],[22,3,"arcnode",3],[26,3,"discharge",2]],
    [[30,3,"choke",3],[34,3,"rectifier",2],[38,3,"regulator",4],[10,7,"capacitor",5],[14,7,"coil",4]],
    [[18,7,"discharge",4],[22,7,"arcnode",5],[26,7,"choke",1],[30,7,"rectifier",1],[34,7,"emitter",1]],
    [[38,7,"capacitor",1],[10,11,"coil",3],[14,11,"emitter",2],[18,11,"arcnode",2],[22,11,"discharge",3]],
    [[26,11,"regulator",3],[30,11,"choke",4],[34,11,"rectifier",3],[38,11,"capacitor",4],[12,15,"coil",5]],
    [[16,15,"emitter",3],[20,15,"arcnode",4],[24,15,"discharge",5],[28,15,"choke",5],[32,15,"rectifier",4]],
  ];
  let waves = 0;
  for (const level of plan) {
    for (const [c,r,t,q] of level) { F.setNextRoll(t,q); F.placeRock(c,r); }
    const cands = F.snapshot().towers.filter(t=>t.kind==="candidate");
    if (!cands.length) break;
    F.keep(cands[0].id);
    waves += runWave();
  }
  const s = F.snapshot();
  return { towers: s.towers.length, comps: s.towers.filter(t=>t.kind==="component").length,
    blockers: s.towers.filter(t=>t.kind==="blocker").length, wave: s.wave,
    charge: Math.round(s.charge), integrity: s.integrity, maze: s.mazeLength, waves };
});
console.log("setup:", res, `${((Date.now()-t0)/1000).toFixed(1)}s`);

// now run a live dense wave and capture mid-fire
await p.evaluate(() => {
  const F = window.__foundry;
  F.setAutoStep(true);
  F.setWave(22);
  F.spawnUnit("mote", { count: 16, wave: 22 });
  F.spawnUnit("cluster", { count: 14, wave: 22 });
  F.spawnUnit("slug", { count: 4, wave: 22 });
  F.spawnUnit("dynamo", { count: 1, wave: 22 });
});
await p.waitForTimeout(5000);
let snap = await p.evaluate(()=>window.__foundry.snapshot());
console.log("live:", { units: snap.units.length, proj: snap.projectiles.length, integrity: snap.integrity });
await p.screenshot({ path: "/tmp/scene1.png" });
await p.waitForTimeout(2200);
await p.screenshot({ path: "/tmp/scene2.png" });
snap = await p.evaluate(()=>window.__foundry.snapshot());
console.log("later:", { units: snap.units.length, dmg: snap.towers.reduce((a,t)=>a+t.damageDealt,0).toFixed(0) });
console.log("errors", errs.slice(0,8));
await b.close();
