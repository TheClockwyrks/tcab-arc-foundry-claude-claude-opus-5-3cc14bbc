import { chromium } from "playwright";

export const SCENE = ({ map = "substation", levels = 14, seed = 3 } = {}) => `
(() => {
  const F = window.__foundry;
  F.reset({ seed: ${seed} });
  F.startRun({ map: ${JSON.stringify(map)}, difficulty: "medium" });
  F.setRefinement(7); F.setCharge(6000); F.setIntegrity(9999);
  const runWave = () => { let g=0; while (F.snapshot().phase !== "build" && g++ < 900) { F.step(90); F.setIntegrity(9999); } };
  // a pillar field: 2x2 blocks on a 4-tile lattice, so the Load weaves between them
  const spots = [];
  for (let c = 6; c <= 42; c += 4) for (let r = 2; r <= 26; r += 4) spots.push([c, r]);
  const towerPlan = [
    ["discharge",5],["capacitor",5],["coil",4],["arcnode",5],["regulator",4],
    ["choke",4],["rectifier",3],["emitter",4],["capacitor",3],["coil",3],
    ["discharge",3],["arcnode",2],["choke",2],["emitter",2],["rectifier",1],
    ["capacitor",1],["coil",1],["regulator",2],["arcnode",1],["discharge",1],
  ];
  let si = 0, ti = 0, done = 0;
  while (si < spots.length && done < ${levels}) {
    let harvest = null;
    for (let k = 0; k < 5 && si < spots.length; k++) {
      const [c, r] = spots[si++];
      const last = (k === 4);
      const tp = towerPlan[ti % towerPlan.length];
      F.setNextRoll(last ? tp[0] : "capacitor", last ? tp[1] : 1);
      const id = F.placeRock(c, r);
      if (id && last) harvest = id;
      if (id && !harvest && k === 4) harvest = id;
    }
    const cands = F.snapshot().towers.filter(t => t.kind === "candidate");
    if (!cands.length) break;
    ti++;
    F.keep(harvest ?? cands[cands.length - 1].id);
    done++;
    runWave();
  }
  const s = F.snapshot();
  return { maze: s.mazeLength, levels: done,
    comps: s.towers.filter(t=>t.kind==="component").length,
    blockers: s.towers.filter(t=>t.kind==="blocker").length, wave: s.wave };
})()
`;

if (import.meta.url === `file://${process.argv[1]}`) {
  const b = await chromium.launch({ args: ["--no-sandbox"] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
  await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
  await p.waitForTimeout(500);
  console.log(await p.evaluate(SCENE({ levels: 14 })));
  await p.evaluate(() => {
    const F = window.__foundry;
    F.setAutoStep(true); F.setWave(26); F.setIntegrity(18); F.setCharge(640);
    F.spawnUnit("mote", { count: 18, wave: 26 });
    F.spawnUnit("cluster", { count: 18, wave: 26 });
    F.spawnUnit("slug", { count: 5, wave: 26 });
    F.spawnUnit("spark", { count: 8, wave: 26 });
    F.spawnUnit("dynamo", { count: 1, wave: 26 });
  });
  await p.waitForTimeout(6000);
  await p.screenshot({ path: "/tmp/scene3.png" });
  const s = await p.evaluate(()=>window.__foundry.snapshot());
  console.log({ units: s.units.length, proj: s.projectiles.length, integrity: s.integrity,
    dmg: Math.round(s.towers.reduce((a,t)=>a+t.damageDealt,0)) });
  await p.waitForTimeout(3500);
  await p.screenshot({ path: "/tmp/scene4.png" });
  console.log("errors", errs.slice(0,6));
  await b.close();
}
