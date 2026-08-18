import { chromium } from "playwright";
import fs from "node:fs";
const src = fs.readFileSync("tools/proof.mjs","utf8");
const SCENE = eval("(" + src.slice(src.indexOf("const SCENE = ")+14, src.indexOf("`;\n\n", src.indexOf("const SCENE = "))+1) + ")");
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errs=[]; p.on("pageerror", e=>errs.push(e.message));
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(400);
await p.evaluate(SCENE(5, 14));
// pause menu over the frozen yard
await p.evaluate(()=>{const F=window.__foundry;F.setWave(30);F.setIntegrity(12);F.spawnUnit("mote",{count:8,wave:24});F.setAutoStep(true);});
await p.waitForTimeout(1500);
await p.evaluate(()=>window.__foundry.press("Escape"));
await p.waitForTimeout(400);
await p.screenshot({ path: "/tmp/e_pause.png" });
console.log("pause menuButtons:", await p.evaluate(()=>window.__foundry.menuButtons().map(b=>b.action)));
console.log("pause statusControls:", await p.evaluate(()=>window.__foundry.statusControls().length));
// victory
await p.evaluate(()=>{
  const F=window.__foundry;
  F.press("Escape");
  F.setAutoStep(false);
  F.setIntegrity(9999); F.setWave(50);
  let g=0; while (F.snapshot().units.length && g++<3000) F.step(30);
  F.spawnUnit("overload",{count:1});
  g=0; while (F.snapshot().screen==="playing" && g++<8000) F.step(30);
});
await p.waitForTimeout(900);
await p.screenshot({ path: "/tmp/e_victory.png" });
console.log("victory:", await p.evaluate(()=>{const s=window.__foundry.snapshot();return {screen:s.screen,rating:Math.round(s.mazeRating),integ:s.integrity};}));
console.log("victory buttons:", await p.evaluate(()=>window.__foundry.menuButtons().map(b=>b.action+":"+b.label)));
// play again returns to a fresh run on the same map/difficulty
await p.evaluate(()=>{const F=window.__foundry;const b=F.menuButtons().find(x=>x.action==="again");F.click(b.x+b.w/2,b.y+b.h/2);});
await p.waitForTimeout(300);
console.log("after PLAY AGAIN:", await p.evaluate(()=>{const s=window.__foundry.snapshot();return{screen:s.screen,map:s.map,diff:s.difficulty,wave:s.wave,charge:s.charge,towers:s.towers.length};}));
console.log("errors", errs.slice(0,4));
await b.close();
