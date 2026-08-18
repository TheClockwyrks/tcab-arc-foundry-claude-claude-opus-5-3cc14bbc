import { chromium } from "playwright";
import fs from "node:fs";
const src = fs.readFileSync("tools/proof.mjs","utf8");
const SCENE = eval("(" + src.slice(src.indexOf("const SCENE = ")+14, src.indexOf("`;\n\n", src.indexOf("const SCENE = "))+1) + ")");
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(400);
await p.evaluate(SCENE(5, 20));
for (const speed of [1, 4, 8]) {
  const r = await p.evaluate(async (speed) => {
    const F = window.__foundry;
    F.setAutoStep(true); F.setWave(40); F.setIntegrity(99999);
    while (F.snapshot().speed !== speed) F.press("KeyF");
    const s0 = F.snapshot();
    F.spawnUnit("mote", { count: 50 - s0.units.length, wave: 40 });
    F.spawnUnit("cluster", { count: 40, wave: 40 });
    F.spawnUnit("slug", { count: 10, wave: 40 });
    await new Promise(r => setTimeout(r, 2500));
    let n = 0; const t0 = performance.now();
    await new Promise(res => { const f = () => { n++; if (performance.now() - t0 > 2500) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
    const perf = F.perf();
    return { fps: n / ((performance.now() - t0) / 1000), particles: perf.particles,
      inst: perf.fxInstances, units: F.snapshot().units.length,
      timings: Object.fromEntries(Object.entries(perf.timings).map(([k, v]) => [k, +v.toFixed(2)])) };
  }, speed);
  console.log(`${speed}x`, JSON.stringify(r));
}
await b.close();
