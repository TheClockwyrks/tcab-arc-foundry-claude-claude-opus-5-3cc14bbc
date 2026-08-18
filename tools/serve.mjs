// A tiny static server that mounts dist/ under a sub-path, so the built site is
// verified exactly the way it is played back (`/runs/<id>/build/`).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = process.argv[2] || "dist";
const base = process.argv[3] || "/runs/demo/build";
const port = Number(process.argv[4] || 8099);

const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".png": "image/png", ".wav": "audio/wav", ".json": "application/json",
  ".mid": "audio/midi", ".webm": "video/webm", ".svg": "image/svg+xml",
};

http.createServer((req, res) => {
  let url = decodeURIComponent((req.url || "/").split("?")[0]);
  if (!url.startsWith(base)) {
    res.writeHead(404).end("outside base");
    return;
  }
  let rel = url.slice(base.length) || "/";
  if (rel === "" || rel === "/") rel = "/index.html";
  const file = path.join(root, rel);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404).end("not found: " + rel);
    return;
  }
  res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}).listen(port, () => console.log(`serving ${root} at http://127.0.0.1:${port}${base}/`));
