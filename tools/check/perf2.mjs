import { chromium } from "playwright";
import fs from "node:fs";
const src = fs.readFileSync("tools/proof.mjs","utf8");
const SCENE = eval("(" + src.slice(src.indexOf("const SCENE = ")+14, src.indexOf("`;\n\n", src.indexOf("const SCENE = "))+1) + ")");
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(400);
await p.evaluate(SCENE(5, 20));
const r = await p.evaluate(async () => {
  const F = window.__foundry;
  F.setAutoStep(true); F.setWave(40); F.setIntegrity(99999);
  F.spawnUnit("mote", { count: 40, wave: 40 });
  F.spawnUnit("cluster", { count: 40, wave: 40 });
  F.spawnUnit("slug", { count: 10, wave: 40 });
  await new Promise(r => setTimeout(r, 2500));
  const samples = [];
  let n = 0; const t0 = performance.now();
  await new Promise(res => { const f = () => { n++; if (n % 10 === 0) samples.push(F.perf().particles);
    if (performance.now() - t0 > 3000) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const s = F.snapshot();
  return { fps: n / ((performance.now() - t0) / 1000), particles: samples,
    inst: F.perf().fxInstances, units: s.units.length };
});
console.log("render fps", r.fps.toFixed(1), "instances", r.inst, "units", r.units);
console.log("live particles samples:", r.particles.join(","));
// now measure with the simulation frozen (no new effects) to isolate the cost
const r2 = await p.evaluate(async () => {
  const F = window.__foundry;
  F.setAutoStep(false);
  await new Promise(r => setTimeout(r, 1800));  // let every effect decay
  let n = 0; const t0 = performance.now();
  await new Promise(res => { const f = () => { n++; if (performance.now() - t0 > 2000) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  return { fps: n / ((performance.now() - t0) / 1000), particles: F.perf().particles };
});
console.log("fps with no live effects:", r2.fps.toFixed(1), "particles", r2.particles);
await b.close();
