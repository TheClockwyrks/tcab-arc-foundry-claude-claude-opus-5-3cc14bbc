import { chromium } from "playwright";
import fs from "node:fs";
const src = fs.readFileSync("tools/proof.mjs","utf8");
const SCENE = eval("(" + src.slice(src.indexOf("const SCENE = ")+14, src.indexOf("`;\n\n", src.indexOf("const SCENE = "))+1) + ")");
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(400);
await p.evaluate(SCENE(5, 14));
for (const w of [40, 46, 50]) {
  const r = await p.evaluate((w) => {
    const F = window.__foundry;
    F.setAutoStep(false); F.setIntegrity(60); F.setWave(25);
    F.spawnUnit("mote", { count: 26, wave: w });
    F.spawnUnit("cluster", { count: 26, wave: w });
    F.spawnUnit("slug", { count: 8, wave: w });
    F.spawnUnit("spark", { count: 14, wave: w });
    F.spawnUnit("filament", { count: 10, wave: w });
    F.spawnUnit("dynamo", { count: 2, wave: w });
    const marks = [];
    for (let i = 0; i < 60; i++) { F.step(60); marks.push(F.snapshot().integrity); }
    let g = 0; while (F.snapshot().units.length && g++ < 400) F.step(60);
    return { at60s: marks[59], final: F.snapshot().integrity, first: marks.findIndex(v => v < 60) };
  }, w);
  console.log("wave", w, r);
}
await b.close();
