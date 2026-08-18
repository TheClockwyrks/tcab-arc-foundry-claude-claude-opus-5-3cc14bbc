import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(400);
// stand up one of every combination tower, in a grid, and let them fire
await p.evaluate(() => {
  const F = window.__foundry;
  F.reset({ seed: 31 });
  F.startRun({ map: "substation", difficulty: "medium" });
  F.setRefinement(8); F.setCharge(90000); F.setIntegrity(99999);
  const defs = F.comboDefs();
  const runWave = () => { let g=0; while (F.snapshot().phase !== "build" && g++ < 900) { F.step(120); F.setIntegrity(99999); } };
  // drop a rock as near a target as the board allows
  const placeNear = (col, row) => {
    for (let rad = 0; rad < 10; rad++) {
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== rad) continue;
          const id = F.placeRock(col + dc, row + dr);
          if (id) return id;
        }
      }
    }
    return null;
  };
  let i = 0;
  for (const d of defs) {
    const col = 8 + (i % 4) * 10;
    const row = 3 + Math.floor(i / 4) * 9;
    let init = null, ok = true;
    d.recipe.forEach((ing, k) => {
      F.setNextRoll(ing.type, ing.tier);
      const id = placeNear(col + (k % 2) * 3, row + Math.floor(k / 2) * 3);
      if (!id) ok = false;
      if (k === 0) init = id;
    });
    if (init && ok) { if (!F.combine(init, d.id)) { const c = F.snapshot().towers.find(t => t.kind === "candidate"); if (c) F.keep(c.id); } runWave(); }
    else { const c = F.snapshot().towers.find(t => t.kind === "candidate"); if (c) { F.keep(c.id); runWave(); } }
    i++;
  }
  for (const t of F.snapshot().towers.filter(t => t.kind === "combo")) {
    while (F.upgradeCombo(t.id)) {}
  }
  F.setAutoStep(true); F.setWave(30); F.setIntegrity(30);
  F.spawnUnit("slug", { count: 12, wave: 44 });
  F.spawnUnit("mote", { count: 20, wave: 44 });
});
await p.waitForTimeout(4200);
const s = await p.evaluate(()=>window.__foundry.snapshot());
console.log("combos:", s.towers.filter(t=>t.kind==="combo").map(t=>`${t.type} L${t.level} ${t.damage}`).join(", "));
await p.screenshot({ path: "/tmp/combos_board.png" });
await p.screenshot({ path: "/tmp/combos_zoom.png", clip: { x: 40, y: 60, width: 560, height: 400 } });
console.log("errors", errs.slice(0,4));
await b.close();
