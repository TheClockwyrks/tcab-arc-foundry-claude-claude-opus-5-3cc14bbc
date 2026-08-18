import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1400, height: 820 } });
const errs = [];
p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(800);

// stage->client mapping
const map = await p.evaluate(() => {
  const c = document.getElementById("stage").getBoundingClientRect();
  return { x: c.x, y: c.y, s: c.width / 1280 };
});
const C = (x, y) => [map.x + x * map.s, map.y + y * map.s];

async function clickBtn(action) {
  const b = await p.evaluate((a) => (window.__foundry.menuButtons().find(b => b.action === a)), action);
  if (!b) throw new Error("no button " + action);
  await p.mouse.click(...C(b.x + b.w / 2, b.y + b.h / 2));
  await p.waitForTimeout(120);
}
await clickBtn("salvage");
await p.screenshot({ path: "/tmp/shot_map.png" });
await clickBtn("map-substation");
await p.screenshot({ path: "/tmp/shot_diff.png" });
await clickBtn("difficulty-medium");
await p.waitForTimeout(200);
console.log("after start:", await p.evaluate(()=>{const s=window.__foundry.snapshot(); return {screen:s.screen,phase:s.phase,charge:s.charge,integrity:s.integrity,maze:s.mazeLength,stamps:s.stampsLeft};}));

// place five rocks via the API and keep one
await p.evaluate(() => {
  const F = window.__foundry;
  F.setNextRoll("capacitor", 1); F.placeRock(10, 8);
  F.setNextRoll("coil", 1); F.placeRock(13, 8);
  F.setNextRoll("emitter", 1); F.placeRock(16, 8);
  F.setNextRoll("discharge", 1); F.placeRock(19, 8);
  F.setNextRoll("arcnode", 1); F.placeRock(22, 8);
});
await p.waitForTimeout(200);
const snap = await p.evaluate(()=>window.__foundry.snapshot());
console.log("towers:", snap.towers.map(t=>`${t.kind}:${t.type}:${t.quality}`).join(" "));
console.log("maze after:", snap.mazeLength, "stamps", snap.stampsLeft);
await p.evaluate(()=>{ const F=window.__foundry; const t=F.snapshot().towers[0]; F.select(t.id); });
console.log("panelButtons:", JSON.stringify(await p.evaluate(()=>window.__foundry.panelButtons()), null, 0));
await p.screenshot({ path: "/tmp/shot_build.png" });
await p.evaluate(()=>{ const F=window.__foundry; const t=F.snapshot().towers[0]; F.keep(t.id); });
await p.waitForTimeout(2500);
const s2 = await p.evaluate(()=>window.__foundry.snapshot());
console.log("wave:", s2.wave, "phase", s2.phase, "units", s2.units.length, "proj", s2.projectiles.length);
await p.screenshot({ path: "/tmp/shot_wave.png" });
console.log("errors:", errs.slice(0,10));
await b.close();
