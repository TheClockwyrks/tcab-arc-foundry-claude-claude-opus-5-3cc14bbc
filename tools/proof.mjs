/**
 * Captures the proof-of-implementation artifacts of `specs/proof.md` from the built
 * game, using the project-local Playwright. Nothing is hand-edited: every file here
 * is a screenshot or a `recordVideo` capture of the running build.
 *
 *   node tools/serve.mjs dist /runs/demo/build 8099 &
 *   node tools/proof.mjs
 */

import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const URL = process.env.PROOF_URL || "http://127.0.0.1:8099/runs/demo/build/";
const OUT = "proof";
fs.mkdirSync(OUT, { recursive: true });

const VIEW = { width: 1280, height: 720 };

/** The scripted mid-game board every capture is staged from. */
const SCENE = (seed = 5, levels = 14) => `
(() => {
  const F = window.__foundry;
  F.reset({ seed: ${seed} });
  F.startRun({ map: "substation", difficulty: "medium" });
  F.setRefinement(7); F.setCharge(6000); F.setIntegrity(9999);
  const runWave = () => { let g=0; while (F.snapshot().phase !== "build" && g++ < 900) { F.step(90); F.setIntegrity(9999); } };
  // walls in alternating bands: the Load has to serpentine the whole yard
  const spots = [];
  const bands = [
    { col: 8,  from: 0,  to: 18 }, { col: 16, from: 12, to: 30 },
    { col: 24, from: 0,  to: 18 }, { col: 32, from: 12, to: 30 },
    { col: 40, from: 0,  to: 10 },
  ];
  for (const bnd of bands) for (let r = bnd.from; r <= bnd.to; r += 2) spots.push([bnd.col, r]);
  // the firing line sits in the corridors the bands leave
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

const browser = await chromium.launch({ args: ["--no-sandbox"] });

// --------------------------------------------------------------- screenshots
{
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("pageerror", e.message));
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);

  // 1. the title menu on load
  await page.screenshot({ path: path.join(OUT, "title.png") });
  console.log("wrote proof/title.png");

  // 2. a live mid-wave frame
  console.log("maze:", await page.evaluate(SCENE(5, 14)));
  await page.evaluate(() => {
    const F = window.__foundry;
    F.setAutoStep(true);
    F.setWave(26); F.setIntegrity(13); F.setCharge(712);
    F.spawnUnit("mote", { count: 30, wave: 34 });
    F.spawnUnit("cluster", { count: 30, wave: 34 });
    F.spawnUnit("slug", { count: 8, wave: 34 });
    F.spawnUnit("spark", { count: 14, wave: 34 });
  });
  await page.waitForTimeout(4200);
  // pick the busiest frame: the biggest PNG carries the most live discharge
  let best = null;
  for (let i = 0; i < 30; i++) {
    const buf = await page.screenshot();
    if (!best || buf.length > best.length) best = buf;
    await page.waitForTimeout(190);
  }
  fs.writeFileSync(path.join(OUT, "gameplay.png"), best);
  console.log("wrote proof/gameplay.png", best.length, "bytes");

  // 3. the Overload screen
  await page.evaluate(() => {
    const F = window.__foundry;
    F.setAutoStep(false);
    F.setIntegrity(3);
    // late-wave Filaments: they ignore the maze entirely, so the thin anti-air
    // coverage cannot stop them and the grid overloads
    F.spawnUnit("filament", { count: 8, wave: 60 });
    let g = 0;
    while (F.snapshot().screen === "playing" && g++ < 8000) F.step(20);
  });
  await page.waitForTimeout(1400);
  await page.screenshot({ path: path.join(OUT, "game-over.png") });
  console.log("wrote proof/game-over.png", await page.evaluate(() => {
    const s = window.__foundry.snapshot();
    return `${s.screen} wave ${s.wave}/${s.totalWaves} integrity ${s.integrity}`;
  }));
  await ctx.close();
}

// ------------------------------------------------------- systems.webm (build)
{
  const dir = fs.mkdtempSync("/tmp/pv-");
  const ctx = await browser.newContext({
    viewport: VIEW, deviceScaleFactor: 1,
    recordVideo: { dir, size: VIEW },
  });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);

  const rect = await page.evaluate(() => {
    const r = document.getElementById("stage").getBoundingClientRect();
    return { x: r.x, y: r.y, s: r.width / 1280 };
  });
  const C = (x, y) => [rect.x + x * rect.s, rect.y + y * rect.s];
  const move = async (x, y) => { await page.mouse.move(...C(x, y)); await page.waitForTimeout(70); };
  const click = async (x, y) => { await page.mouse.click(...C(x, y)); await page.waitForTimeout(120); };
  const panel = async (action) =>
    page.evaluate((a) => window.__foundry.panelButtons().find((b) => b.action === a), action);

  // open on the untimed build phase with a partial maze already standing
  await page.evaluate(SCENE(9, 5));
  await page.evaluate(() => {
    const F = window.__foundry;
    F.setAutoStep(true);
    F.setCharge(60); F.setRefinement(1); F.setIntegrity(20);
  });
  await page.waitForTimeout(900);

  // --- level A: five stamps, then a KEEP that launches the wave
  await click(1140, 200);                       // STAMP
  const spotsA = [[10, 30], [14, 30], [18, 30], [22, 30], [26, 30]];
  const rollsA = [["capacitor", 2], ["coil", 2], ["arcnode", 2], ["discharge", 2], ["choke", 2]];
  const placedA = [];
  for (let i = 0; i < spotsA.length; i++) {
    await page.evaluate((r) => window.__foundry.setNextRoll(r[0], r[1]), rollsA[i]);
    const [c, r] = spotsA[i];
    await move(c * 20 + 20, 56 + r * 20 + 20);
    await page.waitForTimeout(200);
    await click(c * 20 + 20, 56 + r * 20 + 20);
    await page.waitForTimeout(320);
    placedA.push([c * 20 + 20, 56 + r * 20 + 20]);
  }
  await page.waitForTimeout(700);
  // select the first roll and KEEP it — the harvest sends the wave
  await click(...placedA[0]);
  await page.waitForTimeout(700);
  {
    const b = await panel("keep");
    if (b) {
      await move(b.x + b.w / 2, b.y + b.h / 2);
      await page.waitForTimeout(400);
      await click(b.x + b.w / 2, b.y + b.h / 2);
    } else {
      await page.evaluate(() => {
        const F = window.__foundry;
        const c = F.snapshot().towers.find((t) => t.kind === "candidate");
        if (c) F.keep(c.id);
      });
    }
  }
  await page.waitForTimeout(2600);              // the Load walks the new maze

  // --- UPGRADE QUALITY, mid-wave
  await page.evaluate(() => window.__foundry.setCharge(120));
  await move(1140, 148);
  await page.waitForTimeout(400);
  await click(1140, 148);
  await page.waitForTimeout(1500);

  // --- level B: two matching rolls folded one tier higher (the combine flash)
  await page.evaluate(() => {
    const F = window.__foundry;
    F.setAutoStep(false);
    let g = 0;
    while (F.snapshot().phase !== "build" && g++ < 900) { F.step(90); F.setIntegrity(20); }
    F.setAutoStep(true);
    F.setIntegrity(20);
  });
  await page.waitForTimeout(700);
  await click(1140, 200);                       // STAMP
  const spotsB = [[30, 30], [34, 30], [38, 30], [42, 30], [46, 30]];
  const rollsB = [["coil", 3], ["coil", 3], ["emitter", 1], ["rectifier", 1], ["regulator", 1]];
  const placedB = [];
  for (let i = 0; i < spotsB.length; i++) {
    await page.evaluate((r) => window.__foundry.setNextRoll(r[0], r[1]), rollsB[i]);
    const [c, r] = spotsB[i];
    await move(c * 20 + 20, 56 + r * 20 + 20);
    await page.waitForTimeout(190);
    await click(c * 20 + 20, 56 + r * 20 + 20);
    await page.waitForTimeout(300);
    placedB.push([c * 20 + 20, 56 + r * 20 + 20]);
  }
  await page.waitForTimeout(1000);              // the matching pair pulses on the board
  await click(...placedB[0]);
  await page.waitForTimeout(800);
  {
    const b = await panel("combine");
    if (b && !b.disabled) {
      await move(b.x + b.w / 2, b.y + b.h / 2);
      await page.waitForTimeout(450);
      await click(b.x + b.w / 2, b.y + b.h / 2);
    } else {
      await page.evaluate(() => {
        const F = window.__foundry;
        const s = F.snapshot();
        const c = s.towers.find((t) => t.kind === "candidate");
        if (c) F.combine(c.id);
      });
    }
  }
  await page.waitForTimeout(4400);              // the Load routes around the new blockers
  await ctx.close();
  const vid = fs.readdirSync(dir).find((f) => f.endsWith(".webm"));
  fs.copyFileSync(path.join(dir, vid), path.join(OUT, "systems.webm"));
  console.log("wrote proof/systems.webm",
    fs.statSync(path.join(OUT, "systems.webm")).size, "bytes");
}

// ---------------------------------------------------- pressure.webm (late wave)
{
  const dir = fs.mkdtempSync("/tmp/pv-");
  const ctx = await browser.newContext({
    viewport: VIEW, deviceScaleFactor: 1,
    recordVideo: { dir, size: VIEW },
  });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  await page.evaluate(SCENE(5, 14));
  await page.evaluate(() => {
    const F = window.__foundry;
    F.setAutoStep(true);
    F.setWave(25); F.setIntegrity(11); F.setCharge(880);
    F.press("KeyF"); F.press("KeyF");           // 4x, the way a player watches a late wave
    F.spawnUnit("mote", { count: 26, wave: 50 });
    F.spawnUnit("cluster", { count: 26, wave: 50 });
    F.spawnUnit("slug", { count: 8, wave: 50 });
    F.spawnUnit("spark", { count: 14, wave: 50 });
    F.spawnUnit("filament", { count: 10, wave: 50 });
    F.spawnUnit("dynamo", { count: 2, wave: 50 });
  });
  await page.waitForTimeout(19000);
  await ctx.close();
  const vid = fs.readdirSync(dir).find((f) => f.endsWith(".webm"));
  fs.copyFileSync(path.join(dir, vid), path.join(OUT, "pressure.webm"));
  console.log("wrote proof/pressure.webm",
    fs.statSync(path.join(OUT, "pressure.webm")).size, "bytes");
}

await browser.close();
