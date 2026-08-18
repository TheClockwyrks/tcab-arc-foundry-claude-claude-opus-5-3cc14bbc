import { chromium } from "playwright";
import fs from "node:fs";
const src = fs.readFileSync("tools/proof.mjs","utf8");
const SCENE = eval("(" + src.slice(src.indexOf("const SCENE = ")+14, src.indexOf("`;\n\n", src.indexOf("const SCENE = "))+1) + ")");
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(400);
await p.evaluate(SCENE(5, 14));
await p.evaluate(()=>{const F=window.__foundry;F.setAutoStep(true);F.setWave(26);F.setIntegrity(12);
  F.spawnUnit("mote",{count:22,wave:26});F.spawnUnit("cluster",{count:20,wave:26});F.spawnUnit("slug",{count:5,wave:26});});
await p.waitForTimeout(5200);
let best=null;
for (let i=0;i<10;i++){ const buf=await p.screenshot(); if(!best||buf.length>best.length) best=buf; await p.waitForTimeout(250); }
fs.writeFileSync("/tmp/hidpi.png", best);
await b.close();
console.log("ok");
