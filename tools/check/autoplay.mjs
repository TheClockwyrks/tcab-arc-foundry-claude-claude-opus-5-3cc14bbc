// Plays a whole campaign with a simple heuristic, to smoke-test the loop end to end.
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errs = [];
p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(400);

const map = process.argv[2] || "substation";
const diff = process.argv[3] || "medium";

const result = await p.evaluate(async ([map, diff]) => {
  const F = window.__foundry;
  F.reset({ seed: 20250818 });
  F.startRun({ map, difficulty: diff });
  const spots = [];
  for (let c = 6; c <= 42; c += 4) for (let r = 2; r <= 28; r += 4) spots.push([c, r]);
  let si = 0;
  const log = [];
  const snap = () => F.snapshot();

  const spendCharge = () => {
    let s = snap();
    // upgrade combos first (they are the firing line), then refine the press
    for (const t of s.towers.filter(t => t.kind === "combo" && t.level < 3)) {
      while (F.upgradeCombo(t.id)) { }
    }
    s = snap();
    while (s.refinement < 8 && F.upgradeQuality()) s = snap();
  };

  const standingCombines = () => {
    for (let n = 0; n < 8; n++) {
      const s = snap();
      const base = s.towers.filter(t => t.kind === "component" && t.quality !== null);
      let did = false;
      // recipes first: they are the real payoff
      for (const t of base) {
        F.select(t.id);
        const rec = F.panelButtons().find(x => x.action === "comborecipe" && !x.disabled);
        if (rec) { F.combine(t.id); did = true; break; }
      }
      if (!did) {
        const byKey = new Map();
        for (const t of base) {
          const k = `${t.type}:${t.quality}`;
          if (byKey.has(k) && t.quality < 5) { F.combine(byKey.get(k)); did = true; break; }
          byKey.set(k, t.id);
        }
      }
      if (!did) break;
    }
  };

  let guard = 0;
  while (snap().screen === "playing" && guard++ < 4000) {
    const s = snap();
    if (s.phase === "build") {
      spendCharge();
      standingCombines();
      // place the level's five rocks
      for (let k = 0; k < 5; k++) {
        let placed = null, tries = 0;
        while (!placed && tries++ < spots.length) {
          const [c, r] = spots[si++ % spots.length];
          placed = F.placeRock(c, r);
        }
        if (!placed) break;
      }
      const cands = snap().towers.filter(t => t.kind === "candidate");
      if (!cands.length) break;
      // harvest: a recipe if one is in reach, else a quality pair, else the best roll
      let done = false;
      for (const c of cands) {
        F.select(c.id);
        if (F.panelButtons().some(x => x.action === "comborecipe" && !x.disabled)) {
          F.combine(c.id); done = true; break;
        }
      }
      if (!done) {
        for (const c of cands) {
          F.select(c.id);
          const cb = F.panelButtons().find(x => x.action === "combine");
          if (cb && !cb.disabled) { F.combine(c.id); done = true; break; }
        }
      }
      if (!done) {
        cands.sort((a, b) => (b.quality - a.quality) || (b.damage - a.damage));
        F.keep(cands[0].id);
      }
      log.push({ wave: snap().wave, maze: Math.round(snap().mazeLength),
        integ: snap().integrity, charge: Math.round(snap().charge), R: snap().refinement,
        towers: snap().towers.filter(t => t.kind === "component" || t.kind === "combo").length,
        combos: snap().towers.filter(t => t.kind === "combo").length });
    } else {
      standingCombines();
      spendCharge();
      F.step(180);
    }
  }
  const s = snap();
  return { screen: s.screen, wave: s.wave, total: s.totalWaves, integrity: s.integrity,
    rating: Math.round(s.mazeRating), maze: Math.round(s.mazeLength), R: s.refinement,
    combos: s.towers.filter(t => t.kind === "combo").length,
    comps: s.towers.filter(t => t.kind === "component").length,
    blockers: s.towers.filter(t => t.kind === "blocker").length,
    log: log.filter((_, i) => i % 5 === 0 || i === log.length - 1) };
}, [map, diff]);

console.log(`${map}/${diff}:`, JSON.stringify({ ...result, log: undefined }));
console.table(result.log);
console.log("errors", errs.slice(0, 5));
await b.close();
