// Behavioural checks against the specification, driven through window.__foundry.
import { chromium } from "playwright";

const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errs = [];
p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(400);

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  if (ok) { pass++; console.log("  ok  " + name); }
  else { fail++; console.log("FAIL  " + name + "  " + detail); }
};

const ev = (fn, ...args) => p.evaluate(fn, ...args);

// ---------------------------------------------------------------- determinism
{
  const run = async () => ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 4242 });
    F.startRun({ map: "switchyard", difficulty: "hard" });
    const rolls = [];
    for (let i = 0; i < 5; i++) {
      const id = F.placeRock(10 + i * 3, 10);
      const t = F.snapshot().towers.find(t => t.id === id);
      rolls.push(`${t.type}${t.quality}`);
    }
    F.setRefinement(8);
    const ids = F.snapshot().towers.filter(t => t.kind === "candidate").map(t => t.id);
    F.keep(ids[0]);
    F.step(1200);
    const s = F.snapshot();
    return { rolls, charge: s.charge, units: s.units.length, sim: s.simTime,
      pos: s.units.map(u => `${u.type}:${u.x.toFixed(2)},${u.y.toFixed(2)}`).join("|") };
  });
  const a = await run(); const c = await run();
  check("seeded replay is identical", JSON.stringify(a) === JSON.stringify(c), JSON.stringify(a) + " vs " + JSON.stringify(c));
  check("R0 rolls are all Scrap", a.rolls.every(r => r.endsWith("1")), a.rolls.join(","));
}

// ------------------------------------------------------------------- step API
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 1 }); F.startRun({});
    const before = F.snapshot().simTime;
    F.step(0);
    const zero = F.snapshot().simTime === before;
    let threwFrac = false, threwNeg = false;
    try { F.step(1.5); } catch { threwFrac = true; }
    try { F.step(-1); } catch { threwNeg = true; }
    // stepping does nothing during the untimed build phase
    F.step(600);
    const idle = F.snapshot().simTime === before;
    return { zero, threwFrac, threwNeg, idle };
  });
  check("step(0) is a no-op", r.zero);
  check("step(1.5) fails loudly", r.threwFrac);
  check("step(-1) fails loudly", r.threwNeg);
  check("step does nothing on the untimed build phase", r.idle);
}

// -------------------------------------------------------------- never-seal
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 9 }); F.startRun({ map: "substation" });
    const wp = F.snapshot().waypoints[0];
    const onPlatform = F.placeRock(wp.col - 1, wp.row);   // covers platform tiles
    const stamps = F.snapshot().stampsLeft;
    // wall the entry in completely: the last placement must be refused
    F.setIntegrity(9999);
    let refusals = 0, placed = 0;
    for (const [c, r2] of [[1, 1], [1, 3], [1, 5], [1, 7], [2, 9]]) {
      const id = F.placeRock(c, r2);
      if (id) placed++; else refusals++;
    }
    return { onPlatform, stamps, refusals, placed };
  });
  check("a rock may not cover a waypoint platform", r.onPlatform === null);
  check("a refused placement spends no stamp", r.stamps === 5);
}
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 9 }); F.startRun({ map: "substation" });
    F.setIntegrity(9999);
    // seal the Entry corner: four 2x2 blocks would close every route out of (0,5)
    const anchors = [[1, 3], [1, 5], [1, 7]];
    const results = [];
    for (const [c, r2] of anchors) {
      // give ourselves stamps by clearing the level each time
      while (F.snapshot().stampsLeft === 0) { }
      results.push(F.placeRock(c, r2));
    }
    const before = F.snapshot().mazeLength;
    return { results, before, seg: F.snapshot().mazeLength };
  });
  check("walling near the Entry keeps a route open", r.before > 0, JSON.stringify(r));
}

// --------------------------------------------------------- harvest + blockers
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 5 }); F.startRun({});
    for (let i = 0; i < 5; i++) { F.setNextRoll("capacitor", 1); F.placeRock(10 + i * 3, 12); }
    const cands = F.snapshot().towers.filter(t => t.kind === "candidate").map(t => t.id);
    F.keep(cands[0]);
    const s = F.snapshot();
    return {
      phase: s.phase, wave: s.wave,
      comps: s.towers.filter(t => t.kind === "component").length,
      blockers: s.towers.filter(t => t.kind === "blocker").length,
      candidates: s.towers.filter(t => t.kind === "candidate").length,
      blockerType: s.towers.find(t => t.kind === "blocker").type,
      blockerDmg: s.towers.find(t => t.kind === "blocker").damage,
    };
  });
  check("KEEP sends the wave", r.phase === "wave" && r.wave === 1);
  check("exactly one component per level", r.comps === 1);
  check("unkept rolls harden into blockers", r.blockers === 4 && r.candidates === 0);
  check("a blocker reports null type and zero damage", r.blockerType === null && r.blockerDmg === 0);
}

// ------------------------------------------------------------------- downgrade
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 5 }); F.startRun({});
    F.setNextRoll("coil", 4); const a = F.placeRock(10, 12);
    F.setNextRoll("coil", 1); F.placeRock(14, 12);
    const okScrap = F.downgrade(F.snapshot().towers.find(t => t.quality === 1).id);
    const ok = F.downgrade(a);
    const t = F.snapshot().towers.find(x => x.id === a);
    return { okScrap, ok, quality: t.quality, kind: t.kind, phase: F.snapshot().phase, dmg: t.damage };
  });
  check("a Scrap candidate cannot be downgraded", r.okScrap === false);
  check("DOWNGRADE harvests one tier lower and sends the wave",
    r.ok && r.quality === 3 && r.kind === "component" && r.phase === "wave" && r.dmg === 45,
    JSON.stringify(r));
}

// --------------------------------------------------------------- combining
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 5 }); F.startRun({});
    F.setNextRoll("capacitor", 2); const a = F.placeRock(10, 12);
    F.setNextRoll("capacitor", 2); const b2 = F.placeRock(14, 12);
    F.select(a);
    const btns = F.panelButtons();
    const combineBtn = btns.find(x => x.action === "combine");
    const ok = F.combine(a);
    const s = F.snapshot();
    const t = s.towers.find(x => x.id === a);
    const partner = s.towers.find(x => x.id === b2);
    return { label: combineBtn.label, disabled: combineBtn.disabled, ok,
      quality: t.quality, kind: t.kind, dmg: t.damage,
      partnerKind: partner.kind, phase: s.phase, wave: s.wave };
  });
  check("a matching pair offers COMBINE", !r.disabled && /CHARGED/.test(r.label), r.label);
  check("quality-combine climbs a tier at the initiator",
    r.ok && r.quality === 3 && r.kind === "component" && r.dmg === 54, JSON.stringify(r));
  check("the consumed partner hardens into a blocker", r.partnerKind === "blocker");
  check("a fresh-consuming combine is the harvest", r.phase === "wave" && r.wave === 1);
}
{
  // a plain COMBINE of only standing towers is allowed mid-wave and does not send
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 5 }); F.startRun({});
    F.setNextRoll("emitter", 2); const a = F.placeRock(10, 12);
    F.keep(a);                       // wave 1 starts
    // wave 1 running; stand up a second Tuned emitter by stepping to build and keeping
    let guard = 0;
    while (F.snapshot().phase !== "build" && guard++ < 900) { F.step(120); F.setIntegrity(9999); }
    F.setNextRoll("emitter", 2); const b2 = F.placeRock(14, 12);
    F.keep(b2);                      // wave 2 starts; now two standing Tuned Emitters
    const waveBefore = F.snapshot().wave;
    const ok = F.combine(a);
    const s = F.snapshot();
    return { ok, waveBefore, wave: s.wave, phase: s.phase,
      quality: s.towers.find(t => t.id === a).quality };
  });
  check("a standing-only combine works mid-wave and does not send",
    r.ok && r.wave === r.waveBefore && r.phase === "wave" && r.quality === 3, JSON.stringify(r));
}
{
  // recipe combine: Static Web = Coil@1 + Capacitor@1 + Choke@1
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 5 }); F.startRun({});
    F.setNextRoll("coil", 1); const a = F.placeRock(10, 12);
    F.setNextRoll("capacitor", 1); F.placeRock(14, 12);
    F.setNextRoll("choke", 1); F.placeRock(18, 12);
    F.select(a);
    const btn = F.panelButtons().find(x => x.action === "comborecipe" && !x.disabled);
    const ok = F.combine(a, "staticweb");
    const s = F.snapshot();
    const t = s.towers.find(x => x.id === a);
    return { label: btn?.label, ok, kind: t.kind, type: t.type, level: t.level,
      dmg: t.damage, range: t.range, quality: t.quality,
      blockers: s.towers.filter(x => x.kind === "blocker").length, phase: s.phase,
      abilities: t.abilities };
  });
  check("a reachable recipe is offered by name", /STATIC WEB/.test(r.label ?? ""), r.label);
  check("recipe combine lands the combo at level 0 at half reference damage",
    r.ok && r.kind === "combo" && r.type === "staticweb" && r.level === 0 &&
    r.dmg === 17 && r.range === 120 && r.quality === null, JSON.stringify(r));
  check("combo abilities are carried", r.abilities.includes("chain") && r.abilities.includes("slow"));
  check("every consumed ingredient hardens into a blocker", r.blockers === 2);
}
{
  // combo upgrade track
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 5 }); F.startRun({});
    F.setNextRoll("coil", 1); const a = F.placeRock(10, 12);
    F.setNextRoll("capacitor", 1); F.placeRock(14, 12);
    F.setNextRoll("choke", 1); F.placeRock(18, 12);
    F.combine(a, "staticweb");
    F.setCharge(0);
    F.select(a);
    const poor = F.panelButtons().find(x => x.action === "comboupgrade");
    F.setCharge(1000);
    const steps = [];
    for (let i = 0; i < 4; i++) {
      const before = F.snapshot().charge;
      const ok = F.upgradeCombo(a);
      const t = F.snapshot().towers.find(x => x.id === a);
      steps.push({ ok, spent: before - F.snapshot().charge, level: t.level, dmg: t.damage, range: t.range });
    }
    return { poorDisabled: poor.disabled, steps };
  });
  check("a combo upgrade is disabled when unaffordable", r.poorDisabled);
  check("combo levels cost 0.8/1.5/2.8 x reference damage",
    r.steps[0].spent === 27 && r.steps[1].spent === 51 && r.steps[2].spent === 95, JSON.stringify(r.steps));
  check("combo level 3 is the cap",
    r.steps[2].level === 3 && r.steps[3].ok === false, JSON.stringify(r.steps));
  check("combo damage/range scale by level",
    r.steps[0].dmg === 21 && r.steps[2].dmg === 35 && r.steps[2].range === 132, JSON.stringify(r.steps));
}

// ------------------------------------------------------------------ refinement
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 5 }); F.startRun({});
    const costs = []; const odds = [];
    F.setCharge(10000);
    for (let i = 0; i < 9; i++) {
      const before = F.snapshot().charge;
      const ok = F.upgradeQuality();
      costs.push(ok ? before - F.snapshot().charge : null);
      odds.push(F.snapshot().qualityOdds.join(","));
    }
    return { costs, odds, level: F.snapshot().refinement };
  });
  check("the Refinement track costs 20/50/80/110/140/170/200/230",
    JSON.stringify(r.costs.slice(0, 8)) === JSON.stringify([20, 50, 80, 110, 140, 170, 200, 230]),
    JSON.stringify(r.costs));
  check("R8 is the cap", r.level === 8 && r.costs[8] === null);
  check("R8 odds are 0/.3/.3/.3/.1", r.odds[7] === "0,0.3,0.3,0.3,0.1", r.odds[7]);
}

// ------------------------------------------------------------------- targeting
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 5 }); F.startRun({});
    F.setNextRoll("capacitor", 1); const a = F.placeRock(10, 12);
    const cand = F.snapshot().towers.find(t => t.id === a);
    const candBtns = F.panelButtons.call(F);
    F.select(a);
    const candHasTarget = F.panelButtons().some(x => x.action === "targeting");
    F.keep(a);
    F.select(a);
    const compHasTarget = F.panelButtons().some(x => x.action === "targeting");
    const order = [];
    for (let i = 0; i < 6; i++) { order.push(F.snapshot().towers.find(t => t.id === a).targeting); F.press("KeyT"); }
    // a Regulator never has a targeting control
    let guard = 0;
    while (F.snapshot().phase !== "build" && guard++ < 900) { F.step(120); F.setIntegrity(9999); }
    F.setNextRoll("regulator", 1); const g = F.placeRock(14, 12);
    F.keep(g); F.select(g);
    const regHasTarget = F.panelButtons().some(x => x.action === "targeting");
    const regSnap = F.snapshot().towers.find(t => t.id === g);
    return { candTargeting: cand.targeting, candHasTarget, compHasTarget, order,
      regHasTarget, regTargeting: regSnap.targeting, regAura: regSnap.auraRadius,
      regBonus: regSnap.auraBonus, regDmg: regSnap.damage };
  });
  check("a candidate reports targeting: null and has no targeting control",
    r.candTargeting === null && !r.candHasTarget, JSON.stringify(r));
  check("a kept firing component gains the targeting control", r.compHasTarget);
  check("targeting cycles first→last→nearest→strongest→weakest",
    JSON.stringify(r.order) === JSON.stringify(["first", "last", "nearest", "strongest", "weakest", "first"]),
    JSON.stringify(r.order));
  check("a Regulator has no targeting control and reports its aura",
    !r.regHasTarget && r.regTargeting === null && r.regAura === 90 &&
    Math.abs(r.regBonus - 0.1) < 1e-9 && r.regDmg === 0, JSON.stringify(r));
}

console.log(`\n${pass} passed, ${fail} failed`);
console.log("errors", errs.slice(0, 6));
await b.close();
process.exit(fail ? 1 : 0);
