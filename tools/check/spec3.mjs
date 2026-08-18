import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errs = [];
p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(400);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log("  ok  " + n); } else { fail++; console.log("FAIL  " + n + "  " + d); } };
const ev = (fn, ...a) => p.evaluate(fn, ...a);

// --------------------------------------------------------- the Coil's chain
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 3 }); F.startRun({});
    F.setNextRoll("coil", 5); const c = F.placeRock(2, 4);   // 4 extra leaps at T5
    F.keep(c);
    F.setIntegrity(9999);
    F.spawnUnit("cluster", { count: 8, wave: 40 });          // a tight pack to fork through
    const start = F.snapshot().units.map(u => u.hp);
    let hitCount = 0;
    for (let i = 0; i < 400; i++) {
      F.step(1);
      const s = F.snapshot();
      const damaged = s.units.filter((u, k) => u.hp < u.maxHp).length;
      if (damaged > 1) { hitCount = damaged; break; }
    }
    const s = F.snapshot();
    const hps = s.units.filter(u => u.hp < u.maxHp).map(u => Math.round(u.maxHp - u.hp));
    return { hitCount, hps: hps.sort((a, b) => b - a) };
  });
  check("a Coil bolt forks to several units at once", r.hitCount >= 3, JSON.stringify(r));
  check("each chain leap deals x0.7 of the previous",
    r.hps.length >= 3 && Math.abs(r.hps[1] / r.hps[0] - 0.7) < 0.02, JSON.stringify(r));
}

// ------------------------------------------------------ the Arc-Node's splash
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 3 }); F.startRun({});
    F.setNextRoll("arcnode", 3); const a = F.placeRock(2, 4);
    F.keep(a);
    F.setIntegrity(9999);
    F.spawnUnit("cluster", { count: 8, wave: 40 });
    for (let i = 0; i < 400; i++) {
      F.step(1);
      const s = F.snapshot();
      const dmg = s.units.filter(u => u.hp < u.maxHp).map(u => Math.round(u.maxHp - u.hp));
      if (dmg.length > 1) return { n: dmg.length, dmg, splash: s.towers.find(t => t.id === a).abilities };
    }
    return { n: 0 };
  });
  check("an Arc-Node deals flat full damage to everything in the splash",
    r.n >= 2 && r.dmg.every(d => d === 45), JSON.stringify(r));
  check("the Arc-Node reports its splash ability", (r.splash ?? []).includes("splash"));
}

// ------------------------------------------- multishot and crit on a combo
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 3 }); F.startRun({});
    // Fork Array = Emitter@3 + Capacitor@3 + Coil@2, multishot(3)
    F.setNextRoll("emitter", 3); const e = F.placeRock(2, 4);
    F.setNextRoll("capacitor", 3); F.placeRock(2, 8);
    F.setNextRoll("coil", 2); F.placeRock(2, 12);
    const ok = F.combine(e, "forkarray");
    F.setCharge(9999);
    F.upgradeCombo(e); F.upgradeCombo(e); F.upgradeCombo(e);
    F.setIntegrity(9999);
    F.spawnUnit("slug", { count: 6, wave: 45 });
    let maxProj = 0;
    for (let i = 0; i < 600; i++) {
      F.step(1);
      const s = F.snapshot();
      maxProj = Math.max(maxProj, s.projectiles.filter(pr => pr.type === "emitter" || true).length);
      if (maxProj >= 3) break;
    }
    const t = F.snapshot().towers.find(x => x.id === e);
    return { ok, maxProj, level: t.level, dmg: t.damage, abilities: t.abilities };
  });
  check("a multishot combo fires several projectiles at once",
    r.ok && r.maxProj >= 3 && r.abilities.includes("multishot"), JSON.stringify(r));
  check("a level-3 combo reaches 1.02x its reference damage", r.dmg === 102, JSON.stringify(r));
}
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 3 }); F.startRun({});
    // Slag Driver = Discharge@2 + Discharge@1 + Emitter@1, crit(0.25, x2)
    F.setNextRoll("discharge", 2); const d = F.placeRock(2, 4);
    F.setNextRoll("discharge", 1); F.placeRock(2, 8);
    F.setNextRoll("emitter", 1); F.placeRock(2, 12);
    F.combine(d, "slagdriver");
    F.setIntegrity(9999);
    F.spawnUnit("slug", { count: 30, wave: 55 });
    const seen = new Set();
    for (let i = 0; i < 4000; i++) {
      F.step(1);
      for (const pr of F.snapshot().projectiles) seen.add(pr.damage);
    }
    return { damages: [...seen].sort((a, b) => a - b) };
  });
  check("crit shots deal x2 damage some of the time",
    r.damages.length === 2 && r.damages[1] === r.damages[0] * 2, JSON.stringify(r));
}

// -------------------------------------------------- explicit shift-selection
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 3 }); F.startRun({});
    F.setNextRoll("capacitor", 2); const a = F.placeRock(2, 4);
    F.keep(a);
    let g = 0; while (F.snapshot().phase !== "build" && g++ < 900) { F.step(120); F.setIntegrity(9999); }
    F.setNextRoll("capacitor", 2); const b2 = F.placeRock(2, 8);
    F.keep(b2);
    g = 0; while (F.snapshot().phase !== "build" && g++ < 900) { F.step(120); F.setIntegrity(9999); }
    // a third Tuned Capacitor as a fresh candidate; auto-resolve would eat it
    F.setNextRoll("capacitor", 2); const c = F.placeRock(2, 12);
    const waveBefore = F.snapshot().wave;
    // shift-select the two STANDING towers only: a plain combine that keeps the phase open
    F.select(a);
    F.setCombineSet([b2]);
    const ok = F.combine(a);
    const s = F.snapshot();
    return { ok, wave: s.wave, waveBefore, phase: s.phase,
      aq: s.towers.find(t => t.id === a).quality,
      bkind: s.towers.find(t => t.id === b2).kind,
      ckind: s.towers.find(t => t.id === c).kind };
  });
  check("an explicit combine set folds exactly those pieces and keeps the phase open",
    r.ok && r.aq === 3 && r.bkind === "blocker" && r.ckind === "candidate" &&
    r.phase === "build" && r.wave === r.waveBefore, JSON.stringify(r));
}

// ------------------------------------------------- auto-resolve prefers fresh
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 3 }); F.startRun({});
    F.setNextRoll("choke", 2); const a = F.placeRock(2, 4);
    F.keep(a);
    let g = 0; while (F.snapshot().phase !== "build" && g++ < 900) { F.step(120); F.setIntegrity(9999); }
    F.setNextRoll("choke", 2); const fresh = F.placeRock(2, 8);
    F.setNextRoll("choke", 2); const standingLater = F.placeRock(2, 12);
    // combining from the standing tower must consume the fresh candidate first
    const ok = F.combine(a);
    const s = F.snapshot();
    return { ok, aq: s.towers.find(t => t.id === a).quality,
      freshKind: s.towers.find(t => t.id === fresh).kind,
      otherKind: s.towers.find(t => t.id === standingLater).kind,
      phase: s.phase };
  });
  check("auto-resolve consumes a fresh candidate before a standing tower",
    r.ok && r.aq === 3 && r.freshKind === "blocker" && r.phase === "wave", JSON.stringify(r));
}

// ------------------------------------------------------ speed changes nothing
{
  const r = await ev(() => {
    const F = window.__foundry;
    const run = (speed) => {
      F.reset({ seed: 77 }); F.startRun({});
      for (let i = 0; i < speed; i++) F.press("KeyF");
      F.setNextRoll("capacitor", 3); const c = F.placeRock(2, 4);
      F.keep(c);
      F.setIntegrity(9999);
      F.step(2400);
      const s = F.snapshot();
      return { charge: s.charge, integrity: s.integrity, units: s.units.length,
        pos: s.units.map(u => `${u.x.toFixed(3)},${u.y.toFixed(3)}`).join("|"),
        dealt: s.towers.find(t => t.id === c).damageDealt };
    };
    return { a: run(0), b: run(3) };
  });
  check("the speed control changes only how fast the game plays, never the outcome",
    JSON.stringify(r.a) === JSON.stringify(r.b), JSON.stringify(r).slice(0, 300));
}

console.log(`\n${pass} passed, ${fail} failed`);
console.log("errors", errs.slice(0, 5));
await b.close();
process.exit(fail ? 1 : 0);
