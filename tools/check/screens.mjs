import { chromium } from "playwright";
import { SCENE } from "./scene2.mjs";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errs = [];
p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
p.on("console", (m) => { if (m.type()==="error") errs.push(m.text()); });
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(500);

const shot = async (n) => { await p.screenshot({ path: `/tmp/s_${n}.png` }); };

// menus
await p.evaluate(()=>window.__foundry.press("Enter"));
await p.waitForTimeout(150); await shot("mapselect");
await p.evaluate(()=>{const F=window.__foundry;const b=F.menuButtons().find(x=>x.action==="map-transformer");F.click(b.x+b.w/2,b.y+b.h/2);});
await p.waitForTimeout(150); await shot("difficulty");
await p.evaluate(()=>{const F=window.__foundry;F.reset();const b=F.menuButtons().find(x=>x.action==="howto");F.click(b.x+b.w/2,b.y+b.h/2);});
await p.waitForTimeout(150); await shot("howto");

// scene
await p.evaluate(SCENE({ levels: 14 }));
await p.evaluate(() => {
  const F = window.__foundry;
  F.setAutoStep(true); F.setWave(26); F.setIntegrity(14); F.setCharge(640);
  F.spawnUnit("mote", { count: 20, wave: 26 });
  F.spawnUnit("cluster", { count: 20, wave: 26 });
  F.spawnUnit("slug", { count: 6, wave: 26 });
  F.spawnUnit("dynamo", { count: 1, wave: 26 });
});
await p.waitForTimeout(7000);
await shot("wave");
// overlays
await p.evaluate(()=>{const F=window.__foundry;F.select(F.snapshot().towers.find(t=>t.kind==="component").id);F.press("KeyV");});
await p.waitForTimeout(400); await shot("combos");
await p.evaluate(()=>{const F=window.__foundry;F.press("KeyV");F.press("KeyL");});
await p.waitForTimeout(400); await shot("dmgboard");
await p.evaluate(()=>{const F=window.__foundry;F.press("KeyL");F.press("Space");});
await p.waitForTimeout(300); await shot("pausedinplace");
await p.evaluate(()=>{const F=window.__foundry;F.press("Space");F.press("Escape");});
await p.waitForTimeout(300); await shot("pausemenu");
// fps under load
await p.evaluate(()=>{const F=window.__foundry;F.press("Escape");});
const fps = await p.evaluate(async () => {
  let n = 0; const t0 = performance.now();
  await new Promise(res => { const f = () => { n++; if (performance.now() - t0 > 2000) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  return n / ((performance.now() - t0) / 1000);
});
console.log("fps under load:", fps.toFixed(1));
console.log("errors", errs.slice(0,8));
await b.close();
