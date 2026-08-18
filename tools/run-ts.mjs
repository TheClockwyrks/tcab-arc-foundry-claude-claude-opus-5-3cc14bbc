// Bundles and runs a TypeScript entry so the render-free core can be exercised
// headlessly from Node. A development aid; the shipped build uses Vite.
import { build } from "rolldown";
import { pathToFileURL } from "node:url";
const entry = process.argv[2];
const out = "/tmp/_run.mjs";
await build({
  input: entry,
  platform: "node",
  output: { file: out, format: "esm" },
  logLevel: "warn",
});
await import(pathToFileURL(out).href);
