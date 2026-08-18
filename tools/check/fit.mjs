import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox"] });
for (const [w, h, dpr] of [[1920,1080,1],[1280,720,1],[1024,640,2],[800,600,1],[2560,1440,2],[900,1200,1.5],[640,360,3]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
  await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    const c = document.getElementById("stage");
    const b = c.getBoundingClientRect();
    return { x: b.x, y: b.y, w: b.width, h: b.height, bw: c.width, bh: c.height,
      vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio };
  });
  const fits = r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= r.vw + 0.5 && r.y + r.h <= r.vh + 0.5;
  const aspect = Math.abs(r.w / r.h - 1280 / 720) < 0.01;
  const centred = Math.abs((r.vw - r.w) / 2 - r.x) < 1 && Math.abs((r.vh - r.h) / 2 - r.y) < 1;
  console.log(`${w}x${h}@${dpr}`, { fits, aspect, centred, css: `${Math.round(r.w)}x${Math.round(r.h)}`, backing: `${r.bw}x${r.bh}` });
  await p.screenshot({ path: `/tmp/fit_${w}x${h}.png` });
  await p.close();
}
await b.close();
