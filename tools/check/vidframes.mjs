// Play a recorded clip in Chromium and screenshot it at intervals (a review aid).
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
const src = path.resolve(process.argv[2]);
const n = Number(process.argv[3] || 6);
const out = process.argv[4] || "/tmp/vf";
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
const p = await b.newPage({ viewport: { width: 1280, height: 740 } });
p.on("console", m => console.log("page:", m.text()));
await p.goto("file://" + path.dirname(src) + "/");
await p.setContent(`<body style="margin:0;background:#000"><video id=v width=1280 height=720 src="${path.basename(src)}" muted autoplay></video></body>`);
await p.waitForTimeout(600);
const info = await p.evaluate(() => {
  const v = document.getElementById("v");
  return { rs: v.readyState, dur: v.duration, err: v.error && v.error.code, w: v.videoWidth };
});
console.log("info", info);
const total = Number.isFinite(info.dur) ? info.dur : 20;
for (let i = 0; i < n; i++) {
  await p.waitForTimeout((total * 1000) / n);
  await p.locator("#v").screenshot({ path: `${out}/f${i}.png` });
}
await b.close();
console.log("wrote frames to", out);
