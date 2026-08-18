// Drives the game the way a player does: real mouse events on the canvas.
import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errs = [];
p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(400);
const rect = await p.evaluate(() => { const r = document.getElementById("stage").getBoundingClientRect(); return { x: r.x, y: r.y, s: r.width / 1280 }; });
const C = (x, y) => [rect.x + x * rect.s, rect.y + y * rect.s];
const clickAt = async (x, y) => { await p.mouse.click(...C(x, y)); await p.waitForTimeout(90); };
const at = async (a) => { const btn = await p.evaluate((a)=>window.__foundry.menuButtons().find(b=>b.action===a), a); await clickAt(btn.x+btn.w/2, btn.y+btn.h/2); };
await at("salvage"); await at("map-switchyard"); await at("difficulty-easy");
console.log("started:", await p.evaluate(()=>{const s=window.__foundry.snapshot();return{screen:s.screen,map:s.map,diff:s.difficulty,waves:s.totalWaves};}));
// STAMP by mouse, then place three rocks by clicking the board
await clickAt(1140, 200);
console.log("held after STAMP:", await p.evaluate(()=>window.__foundry.snapshot().held));
await p.mouse.move(...C(400, 400)); await p.waitForTimeout(80);
await p.screenshot({ path: "/tmp/m_held.png" });
for (const [x, y] of [[400, 400], [470, 400], [540, 400]]) await clickAt(x, y);
let s = await p.evaluate(()=>window.__foundry.snapshot());
console.log("after 3 placements:", { stamps: s.stampsLeft, cands: s.towers.filter(t=>t.kind==="candidate").length, held: !!s.held?.active });
// right-click cancels
await p.mouse.click(...C(600, 400), { button: "right" }); await p.waitForTimeout(100);
s = await p.evaluate(()=>window.__foundry.snapshot());
console.log("after right-click:", { held: s.held, stamps: s.stampsLeft });
// select a candidate by clicking it, then KEEP via the panel button
await clickAt(400, 400);
s = await p.evaluate(()=>window.__foundry.snapshot());
console.log("selected:", s.selected);
const keep = await p.evaluate(()=>window.__foundry.panelButtons().find(b=>b.action==="keep"));
await clickAt(keep.x + keep.w/2, keep.y + keep.h/2);
s = await p.evaluate(()=>window.__foundry.snapshot());
console.log("after KEEP:", { phase: s.phase, wave: s.wave, comps: s.towers.filter(t=>t.kind==="component").length });
await p.waitForTimeout(1200);
await p.screenshot({ path: "/tmp/m_wave.png" });
console.log("errors", errs.slice(0,5));
await b.close();
