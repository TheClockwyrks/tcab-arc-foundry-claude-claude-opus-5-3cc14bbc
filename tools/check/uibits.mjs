import { chromium } from "playwright";
import { SCENE } from "./scene.mjs";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(400);
await p.evaluate(SCENE(5, 14));
await p.evaluate(()=>{const F=window.__foundry;F.setAutoStep(true);F.setWave(26);F.setIntegrity(16);
  F.spawnUnit("mote",{count:14,wave:26});F.spawnUnit("cluster",{count:10,wave:26});});
await p.waitForTimeout(2600);
// debug overlay
await p.evaluate(()=>{const F=window.__foundry;F.select(F.snapshot().towers.find(t=>t.kind==="component").id);F.press("Backquote");});
await p.waitForTimeout(300);
await p.screenshot({ path: "/tmp/u_debug.png" });
await p.evaluate(()=>window.__foundry.press("Backquote"));
// next-wave preview tooltip (nothing selected, hover a unit row)
await p.evaluate(()=>{const F=window.__foundry;F.select(null);});
await p.evaluate(()=>{const F=window.__foundry;F.setAutoStep(false);
  let g=0; while (F.snapshot().phase!=="build" && g++<900){F.step(120);F.setIntegrity(20);} F.setAutoStep(true);});
await p.waitForTimeout(400);
await p.evaluate(()=>window.__foundry.pointerMove(1100, 272));
await p.waitForTimeout(300);
await p.screenshot({ path: "/tmp/u_tooltip.png" });
// dmg board spotlight
await p.evaluate(()=>{const F=window.__foundry;F.press("KeyL");});
await p.waitForTimeout(200);
const row = await p.evaluate(()=>{const F=window.__foundry; return {x:500,y:88+56+15};});
await p.evaluate((r)=>window.__foundry.pointerMove(r.x, r.y), row);
await p.waitForTimeout(300);
await p.screenshot({ path: "/tmp/u_spotlight.png" });
// maze hover path
await p.evaluate(()=>{const F=window.__foundry;F.press("KeyL");F.pointerMove(754, 28);});
await p.waitForTimeout(300);
await p.screenshot({ path: "/tmp/u_maze.png" });
console.log("errors", errs.slice(0,4));
await b.close();
