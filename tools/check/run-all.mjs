/**
 * Runs the behavioural check suites against a served build.
 *
 *   npm run build
 *   node tools/serve.mjs dist /runs/xyz123/build 8101 &
 *   node tools/check/run-all.mjs
 */
import { execFileSync } from "node:child_process";

const suites = ["spec.mjs", "spec2.mjs", "spec3.mjs", "spec4.mjs"];
let failed = 0;
for (const s of suites) {
  console.log(`\n=== ${s} ===`);
  try {
    execFileSync("node", [`tools/check/${s}`], { stdio: "inherit" });
  } catch {
    failed++;
  }
}
console.log(failed ? `\n${failed} suite(s) failed` : "\nall suites passed");
process.exit(failed ? 1 : 0);
