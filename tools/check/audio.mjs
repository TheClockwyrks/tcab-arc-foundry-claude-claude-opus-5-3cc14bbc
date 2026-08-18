import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const wavs = [];
p.on("response", r => { if (r.url().endsWith(".wav")) wavs.push([r.status(), r.url().split("/").pop()]); });
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.mouse.click(640, 400);
await p.waitForTimeout(4500);
console.log("wav responses:", wavs.length, "all 200:", wavs.every(w => w[0] === 200));
const st = await p.evaluate(() => {
  const ctxs = [];
  return { state: (window.__foundry ? "api-ok" : "no-api") };
});
console.log(st);
await b.close();
