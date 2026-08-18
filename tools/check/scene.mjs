/**
 * The scripted mid-game board the visual checks stage from: a serpentine of walls
 * built level by level through the real build loop, with a firing line of mixed
 * types and quality tiers standing in the corridors it leaves.
 */
export const SCENE = (seed = 5, levels = 14) => `
(() => {
  const F = window.__foundry;
  F.reset({ seed: ${seed} });
  F.startRun({ map: "substation", difficulty: "medium" });
  F.setRefinement(7); F.setCharge(6000); F.setIntegrity(9999);
  const runWave = () => { let g=0; while (F.snapshot().phase !== "build" && g++ < 900) { F.step(90); F.setIntegrity(9999); } };
  const spots = [];
  const bands = [
    { col: 8,  from: 0,  to: 18 }, { col: 16, from: 12, to: 30 },
    { col: 24, from: 0,  to: 18 }, { col: 32, from: 12, to: 30 },
    { col: 40, from: 0,  to: 10 },
  ];
  for (const bnd of bands) for (let r = bnd.from; r <= bnd.to; r += 2) spots.push([bnd.col, r]);
  const towerSpots = [
    [11,21],[19,9],[27,21],[35,9],[43,21],[11,25],[19,5],[27,25],[35,5],[43,25],
    [12,13],[20,25],[28,13],[36,25],[44,13],[12,29],[20,17],[28,29],[36,17],[44,17],
  ];
  const plan = [
    ["discharge",5],["capacitor",5],["coil",4],["arcnode",5],["regulator",4],
    ["choke",4],["rectifier",3],["emitter",4],["capacitor",3],["coil",3],
    ["discharge",3],["arcnode",2],["choke",2],["emitter",2],["rectifier",1],
    ["capacitor",1],["coil",1],["regulator",2],["arcnode",1],["discharge",1],
  ];
  let si = 0, ti = 0, done = 0;
  while (done < ${levels}) {
    for (let k = 0; k < 4 && si < spots.length; k++) {
      const [c, r] = spots[si++];
      F.setNextRoll("capacitor", 1);
      F.placeRock(c, r);
    }
    const tp = plan[ti % plan.length];
    const ts = towerSpots[ti % towerSpots.length];
    F.setNextRoll(tp[0], tp[1]);
    let harvest = F.placeRock(ts[0], ts[1]);
    ti++;
    const cands = F.snapshot().towers.filter(t => t.kind === "candidate");
    if (!cands.length) break;
    F.keep(harvest ?? cands[cands.length - 1].id);
    done++;
    runWave();
  }
  return F.snapshot().mazeLength;
})()`;

export const URL = process.env.CHECK_URL || "http://127.0.0.1:8101/runs/xyz123/build/";
