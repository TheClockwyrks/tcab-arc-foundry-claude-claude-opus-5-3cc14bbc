import { chromium } from "playwright";
import { SCENE } from "./scene2.mjs";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errs = [];
p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(400);
console.log(await p.evaluate(SCENE({ levels: 14, seed: 5 })));
await p.evaluate(() => {
  const F = window.__foundry;
  F.setAutoStep(true); F.setWave(30); F.setIntegrity(11); F.setCharge(720);
  F.spawnUnit("mote", { count: 26, wave: 20 });
  F.spawnUnit("cluster", { count: 26, wave: 20 });
  F.spawnUnit("slug", { count: 6, wave: 20 });
  F.spawnUnit("dynamo", { count: 1, wave: 20 });
});
for (let i = 0; i < 10; i++) {
  await p.waitForTimeout(900);
  await p.screenshot({ path: `/tmp/fx_${i}.png` });
}
const s = await p.evaluate(()=>window.__foundry.snapshot());
console.log({ units: s.units.length, integrity: s.integrity });
console.log("errors", errs.slice(0,5));
await b.close();
