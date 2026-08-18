import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errs = [];
p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(400);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log("  ok  " + n); } else { fail++; console.log("FAIL  " + n + "  " + d); } };
const ev = (fn, ...a) => p.evaluate(fn, ...a);

// -------------------------------------------------- waypointIndex, per the spec
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 8 }); F.startRun({ map: "transformer" });
    F.setIntegrity(9999);
    F.spawnUnit("mote", { count: 1, wave: 1 });
    const seen = [];
    let last = 0, monotone = true;
    for (let i = 0; i < 60 * 300; i++) {
      F.step(1);
      const u = F.snapshot().units[0];
      if (!u) break;
      if (u.waypointIndex !== last) { seen.push(u.waypointIndex); if (u.waypointIndex < last) monotone = false; last = u.waypointIndex; }
    }
    const k = F.snapshot().waypoints.length;
    return { seen, monotone, k, wps: F.snapshot().waypoints.map(w => w.index) };
  });
  check("waypointIndex runs 1..k+1 and never decreases",
    r.monotone && r.seen[0] === 1 && r.seen[r.seen.length - 1] === r.k + 1, JSON.stringify(r));
  check("waypoints are numbered from 1",
    JSON.stringify(r.wps) === JSON.stringify([1, 2, 3, 4, 5, 6]), JSON.stringify(r.wps));
}

// ------------------------------------------------------------- snapshot purity
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 8 }); F.startRun({});
    F.setNextRoll("coil", 3); const c = F.placeRock(10, 10);
    F.select(c);
    const a = JSON.stringify(F.snapshot());
    F.snapshot(); F.panelButtons(); F.menuButtons(); F.statusControls();
    const b2 = JSON.stringify(F.snapshot());
    const s = JSON.parse(a);
    const t = s.towers[0];
    return { pure: a === b2, oddsSum: s.qualityOdds.reduce((x, y) => x + y, 0),
      t, keys: Object.keys(s).sort() };
  });
  check("snapshot / panelButtons / menuButtons / statusControls are pure reads", r.pure);
  check("qualityOdds sums to 1", Math.abs(r.oddsSum - 1) < 1e-9, String(r.oddsSum));
  check("a candidate reports live stats with no targeting",
    r.t.kind === "candidate" && r.t.damage === 45 && r.t.range === 126 &&
    r.t.fireRate === 1 && r.t.targeting === null && r.t.level === null &&
    r.t.abilities.includes("chain") && r.t.firing === false, JSON.stringify(r.t));
  check("the snapshot carries every documented field",
    ["charge","collector","combineSet","difficulty","entry","held","integrity","map",
     "mazeLength","mazeRating","muted","overlays","paused","phase","projectiles",
     "qualityOdds","refinement","screen","selected","simTime","speed","stampsLeft",
     "totalWaves","towers","units","version","wave","waveActive","waypoints"]
      .every(k => r.keys.includes(k)), JSON.stringify(r.keys));
}

// ------------------------------------------------- combos are never ingredients
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 8 }); F.startRun({});
    F.setNextRoll("coil", 1); const a = F.placeRock(10, 10);
    F.setNextRoll("capacitor", 1); F.placeRock(14, 10);
    F.setNextRoll("choke", 1); F.placeRock(18, 10);
    F.combine(a, "staticweb");
    F.select(a);
    const btns = F.panelButtons().map(x => x.action);
    const combineOk = F.combine(a);
    const dg = F.downgrade(a);
    return { btns, combineOk, dg, kind: F.snapshot().towers.find(t => t.id === a).kind };
  });
  check("a combination tower offers only upgrade / targeting / dismantle",
    JSON.stringify(r.btns) === JSON.stringify(["comboupgrade", "targeting", "remove"]),
    JSON.stringify(r.btns));
  check("a combination tower can be neither combined nor downgraded",
    r.combineOk === false && r.dg === false && r.kind === "combo", JSON.stringify(r));
}

// ------------------------------------------ air waves land on every fourth wave
{
  const r = await ev(() => {
    const F = window.__foundry;
    const seen = { air: [], boss: [] };
    for (let w = 1; w <= 50; w++) {
      F.reset({ seed: 8 }); F.startRun({ difficulty: "medium" });
      F.setWave(w - 1); F.setIntegrity(9999);
      F.setNextRoll("capacitor", 1); const c = F.placeRock(10, 10);
      F.keep(c);
      F.step(300);   // five seconds is enough for the whole opening of the wave
      let guard = 0;
      const types = new Set();
      while (guard++ < 400) {
        for (const u of F.snapshot().units) types.add(u.type);
        if (F.snapshot().phase === "build") break;
        F.step(60); F.setIntegrity(9999);
      }
      if (types.has("filament")) seen.air.push(w);
      if (types.has("dynamo")) seen.boss.push(w);
    }
    return seen;
  });
  const expectAir = [];
  for (let w = 4; w <= 50; w += 4) expectAir.push(w);
  check("Filaments appear on every fourth wave and no other",
    JSON.stringify(r.air) === JSON.stringify(expectAir), JSON.stringify(r.air));
  check("a Dynamo anchors the midpoint and final waves",
    JSON.stringify(r.boss) === JSON.stringify([25, 50]), JSON.stringify(r.boss));
}

console.log(`\n${pass} passed, ${fail} failed`);
console.log("errors", errs.slice(0, 5));
await b.close();
process.exit(fail ? 1 : 0);
