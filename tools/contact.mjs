// Renders a contact sheet of produced PNGs so they can be eyeballed at a glance.
// A development aid only; nothing in the shipped build uses it.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const globs = process.argv.slice(2, -1);
const out = process.argv[process.argv.length - 1];

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.name.endsWith(".png")) acc.push(p);
  }
  return acc;
}

const files = [];
for (const g of globs) {
  if (fs.existsSync(g) && fs.statSync(g).isDirectory()) files.push(...walk(g));
  else files.push(g);
}
files.sort();

const scale = Number(process.env.SCALE || 3);
const cells = files
  .map(
    (f) =>
      `<div class=c><img src="file://${path.resolve(f)}"><div class=l>${path
        .basename(f)
        .replace(".png", "")}</div></div>`,
  )
  .join("");

const html = `<!doctype html><meta charset=utf8><style>
body{background:#12161b;color:#93a2b2;font:9px monospace;margin:0;padding:8px;
 display:flex;flex-wrap:wrap;gap:6px}
.c{background:#080a0d;padding:3px;text-align:center}
img{image-rendering:pixelated;transform:scale(${scale});transform-origin:top left}
.c{width:calc(var(--w));}
.l{margin-top:4px;white-space:nowrap}
</style>${cells}<script>
for (const c of document.querySelectorAll('.c')) {
  const img = c.querySelector('img');
  img.onload = () => {
    c.style.width = (img.naturalWidth*${scale})+'px';
    img.style.height=(img.naturalHeight)+'px';
    img.parentNode.style.height=(img.naturalHeight*${scale}+18)+'px';
    img.style.marginBottom=(img.naturalHeight*(${scale}-1))+'px';
  };
}
</script>`;

const tmp = path.join("/tmp", "contact.html");
fs.writeFileSync(tmp, html);
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
await page.goto("file://" + tmp);
await page.waitForTimeout(600);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log("wrote", out);
