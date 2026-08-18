import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
const bad = [];
p.on("requestfailed", r => bad.push("FAILED " + r.url()));
p.on("response", r => { if (r.status() >= 400) bad.push(r.status() + " " + r.url()); });
p.on("pageerror", e => bad.push("PAGEERROR " + e.message));
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
// a click unlocks audio, which then fetches and decodes every produced .wav
await p.mouse.click(700, 500);
await p.waitForTimeout(4000);
const audio = await p.evaluate(() => ({ ready: true }));
await p.waitForTimeout(1500);
console.log("problems:", bad.length ? bad.slice(0, 12) : "none");
const s = await p.evaluate(()=>window.__foundry.snapshot());
console.log("screen:", s.screen);
await b.close();
process.exit(bad.length ? 1 : 0);
