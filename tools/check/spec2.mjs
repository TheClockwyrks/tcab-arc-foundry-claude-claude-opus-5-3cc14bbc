import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errs = [];
p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
await p.goto("http://127.0.0.1:8101/runs/xyz123/build/", { waitUntil: "networkidle" });
await p.waitForTimeout(400);
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { if (ok) { pass++; console.log("  ok  " + n); } else { fail++; console.log("FAIL  " + n + "  " + d); } };
const ev = (fn, ...a) => p.evaluate(fn, ...a);

// -------------------------------------------------- menus are click-navigable
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset();
    const path = [];
    const clickAction = (a) => {
      const btn = F.menuButtons().find(x => x.action === a);
      if (!btn) return false;
      F.click(btn.x + btn.w / 2, btn.y + btn.h / 2);
      path.push(F.snapshot().screen);
      return true;
    };
    const ok1 = clickAction("salvage");
    const empty = F.menuButtons().map(x => x.action);
    const ok2 = clickAction("map-transformer");
    const ok3 = clickAction("difficulty-hard");
    const s = F.snapshot();
    const inMatchMenus = F.menuButtons().length;
    return { ok1, ok2, ok3, path, empty, map: s.map, difficulty: s.difficulty,
      totalWaves: s.totalWaves, charge: s.charge, integrity: s.integrity,
      stamps: s.stampsLeft, inMatchMenus };
  });
  check("menuButtons centres activate the whole path",
    r.ok1 && r.ok2 && r.ok3 &&
    JSON.stringify(r.path) === JSON.stringify(["mapselect", "difficultyselect", "playing"]),
    JSON.stringify(r));
  check("map select lists the three maps",
    JSON.stringify(r.empty) === JSON.stringify(["map-substation", "map-switchyard", "map-transformer", "back"]));
  check("the run starts on the chosen map + difficulty",
    r.map === "transformer" && r.difficulty === "hard" && r.totalWaves === 60);
  check("SALVAGE starts at 10 Charge / 20 Integrity / 5 stamps",
    r.charge === 10 && r.integrity === 20 && r.stamps === 5);
  check("menuButtons is empty in match", r.inMatchMenus === 0);
}
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset();
    const back = (from) => {
      const btn = F.menuButtons().find(x => x.action === "back");
      F.click(btn.x + btn.w / 2, btn.y + btn.h / 2);
      return F.snapshot().screen;
    };
    let btn = F.menuButtons().find(x => x.action === "salvage");
    F.click(btn.x + btn.w / 2, btn.y + btn.h / 2);
    const a = back();
    btn = F.menuButtons().find(x => x.action === "salvage");
    F.click(btn.x + btn.w / 2, btn.y + btn.h / 2);
    btn = F.menuButtons().find(x => x.action === "map-switchyard");
    F.click(btn.x + btn.w / 2, btn.y + btn.h / 2);
    const c = back();
    btn = F.menuButtons().find(x => x.action === "howto");
    F.reset();
    btn = F.menuButtons().find(x => x.action === "howto");
    F.click(btn.x + btn.w / 2, btn.y + btn.h / 2);
    const d = F.snapshot().screen;
    const e = back();
    return { a, c, d, e };
  });
  check("BACK returns map→title, difficulty→map, howto→title",
    r.a === "title" && r.c === "mapselect" && r.d === "howto" && r.e === "title", JSON.stringify(r));
}

// ------------------------------------------------------------ status controls
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset(); F.startRun({});
    const read = () => Object.fromEntries(F.statusControls().map(c => [c.action, c.state]));
    const before = read();
    const clickA = (a) => { const c = F.statusControls().find(x => x.action === a); F.click(c.x + c.w / 2, c.y + c.h / 2); };
    clickA("speed"); const s1 = read().speed;
    clickA("speed"); clickA("speed"); const s3 = read().speed;
    clickA("speed"); const s4 = read().speed;
    clickA("mute"); const muted = read().mute;
    clickA("mute"); const unmuted = read().mute;
    F.spawnUnit("mote", { count: 1 });
    clickA("pause"); const paused = read().pause;
    const screenWhilePaused = F.snapshot().screen;
    const t0 = F.snapshot().simTime;
    F.step(60);
    const frozen = F.snapshot().simTime === t0;
    clickA("pause");
    return { before, s1, s3, s4, muted, unmuted, paused, screenWhilePaused, frozen,
      count: F.statusControls().length };
  });
  check("statusControls reports speed/pause/mute", r.count === 3);
  check("the speed control cycles 1→2→4→8→1", r.s1 === 2 && r.s3 === 8 && r.s4 === 1, JSON.stringify(r));
  check("the mute control toggles its reported state", r.muted === true && r.unmuted === false);
  check("in-place pause keeps screen 'playing' and freezes the tick",
    r.paused === true && r.screenWhilePaused === "playing" && r.frozen, JSON.stringify(r));
}

// ------------------------------------------- the panel never reflows on its own
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 2 }); F.startRun({});
    F.setNextRoll("capacitor", 3); const a = F.placeRock(10, 12);
    F.keep(a); F.select(a);
    const geom = () => F.panelButtons().map(b => `${b.action}@${b.x},${b.y},${b.w},${b.h}`).join("|");
    const g0 = geom();
    F.setCharge(9999);                     // Charge accruing
    const g1 = geom();
    F.spawnUnit("mote", { count: 3 });     // a wave starting
    F.step(120);
    const g2 = geom();
    // a combinable partner appearing must not move a control either
    let guard = 0;
    while (F.snapshot().phase !== "build" && guard++ < 900) { F.step(120); F.setIntegrity(9999); }
    F.setNextRoll("capacitor", 3); F.placeRock(14, 12);
    const g3 = geom();
    return { g0, g1, g2, g3 };
  });
  check("panel geometry is unchanged by Charge, a wave, or a new partner",
    r.g0 === r.g1 && r.g1 === r.g2 && r.g2 === r.g3, `${r.g0}\n${r.g3}`);
}

// -------------------------------------------------------------- the mechanics
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 2 }); F.startRun({ map: "substation" });
    const base = F.snapshot().mazeLength;
    // a wall the route must round lengthens the maze
    for (const [c, rr] of [[6, 4], [6, 6], [6, 2], [6, 0], [6, 8]]) F.placeRock(c, rr);
    const after = F.snapshot().mazeLength;
    return { base, after };
  });
  check("building lengthens the ground route", r.after > r.base, JSON.stringify(r));
}
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 2 }); F.startRun({});
    F.setNextRoll("coil", 1); const a = F.placeRock(10, 12);
    const before = F.snapshot().mazeLength;
    const ok = F.dismantle(a);
    const after = F.snapshot().mazeLength;
    const gone = !F.snapshot().towers.some(t => t.id === a);
    const stamps = F.snapshot().stampsLeft;
    // dismantle is refused during a live wave
    F.setNextRoll("coil", 1); const b2 = F.placeRock(10, 12);
    F.keep(b2);
    const midWave = F.dismantle(b2);
    return { ok, gone, stamps, before, after, midWave };
  });
  check("DISMANTLE clears the footprint and refunds no stamp",
    r.ok && r.gone && r.stamps === 4, JSON.stringify(r));
  check("DISMANTLE is refused during a live wave", r.midWave === false);
}
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 2 }); F.startRun({});
    F.setNextRoll("coil", 1); const a = F.placeRock(10, 12);
    F.setNextRoll("capacitor", 1); F.placeRock(14, 12);
    F.keep(a);                                  // wave 1; the other hardens
    let guard = 0;
    while (F.snapshot().phase !== "build" && guard++ < 900) { F.step(120); F.setIntegrity(9999); }
    const blocker = F.snapshot().towers.find(t => t.kind === "blocker");
    F.setNextRoll("discharge", 2);
    const id = F.placeRock(blocker.col, blocker.row);
    const s = F.snapshot();
    const t = s.towers.find(x => x.id === id);
    return { id, kind: t?.kind, type: t?.type, quality: t?.quality,
      stamps: s.stampsLeft, count: s.towers.length };
  });
  check("a rock dropped on a blocker rerolls it in place",
    r.kind === "candidate" && r.type === "discharge" && r.quality === 2 && r.stamps === 4,
    JSON.stringify(r));
}
{
  // the aura buff, and that it never buffs its own source
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 2 }); F.startRun({});
    F.setNextRoll("capacitor", 3); const cap = F.placeRock(10, 12);
    F.keep(cap);
    let guard = 0;
    while (F.snapshot().phase !== "build" && guard++ < 900) { F.step(120); F.setIntegrity(9999); }
    const before = F.snapshot().towers.find(t => t.id === cap).damage;
    F.setNextRoll("regulator", 5); const reg = F.placeRock(12, 12);
    F.keep(reg);
    const s = F.snapshot();
    return { before, after: s.towers.find(t => t.id === cap).damage,
      regDmg: s.towers.find(t => t.id === reg).damage,
      regRadius: s.towers.find(t => t.id === reg).auraRadius };
  });
  check("a Regulator aura lifts a covered tower's damage",
    r.before === 54 && r.after === 66 && r.regRadius === 114, JSON.stringify(r));
  check("the aura source is not buffed by itself", r.regDmg === 0);
}
{
  // slow + burn statuses, and the flyer ignoring the maze
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 2 }); F.startRun({});
    F.setNextRoll("choke", 3); const ch = F.placeRock(2, 4);
    F.keep(ch);
    F.spawnUnit("slug", { count: 1, wave: 1 });
    let slowed = null;
    for (let i = 0; i < 600 && !slowed; i++) {
      F.step(1);
      const u = F.snapshot().units[0];
      if (u && u.slowFactor < 1) slowed = u;
    }
    return { slowFactor: slowed?.slowFactor, speed: slowed?.speed, baseSpeed: slowed?.baseSpeed };
  });
  check("a Charged Choke slows to x0.72",
    Math.abs((r.slowFactor ?? 0) - 0.72) < 1e-9 && Math.abs(r.speed - 27.36) < 0.02, JSON.stringify(r));
}
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 2 }); F.startRun({});
    F.setNextRoll("rectifier", 3); const rc = F.placeRock(2, 4);
    F.keep(rc);
    F.spawnUnit("slug", { count: 1, wave: 1 });
    let burning = null;
    for (let i = 0; i < 600 && !burning; i++) {
      F.step(1);
      const u = F.snapshot().units[0];
      if (u && u.burnDps > 0) burning = u;
    }
    return { burnDps: burning?.burnDps };
  });
  check("a Charged Rectifier lights a burn at half its shot damage",
    Math.abs((r.burnDps ?? 0) - 9) < 1e-6, JSON.stringify(r));
}
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 2 }); F.startRun({ map: "substation" });
    F.setIntegrity(9999);
    F.spawnUnit("filament", { count: 1, wave: 1 });
    const path = [];
    for (let i = 0; i < 60 * 40; i++) {
      F.step(1);
      const u = F.snapshot().units[0];
      if (!u) break;
      if (i % 120 === 0) path.push([Math.round(u.x), Math.round(u.y), u.waypointIndex]);
    }
    const s = F.snapshot();
    return { path, flying: true, gone: s.units.length === 0, integrity: s.integrity };
  });
  check("the Filament flies straight through the chain and grounds out",
    r.gone && r.path.length > 3 && r.integrity === 9998, JSON.stringify(r).slice(0, 240));
}
{
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 2 }); F.startRun({});
    F.setIntegrity(3);
    F.spawnUnit("slug", { count: 2, wave: 1 });
    let guard = 0;
    while (F.snapshot().screen === "playing" && guard++ < 4000) F.step(30);
    const s = F.snapshot();
    return { screen: s.screen, integrity: s.integrity, wave: s.wave, rating: s.mazeRating };
  });
  check("integrity reaching 0 ends the run in Overload with no Maze Rating",
    r.screen === "overload" && r.integrity === 0 && r.rating === 0, JSON.stringify(r));
}
{
  // the post-final finale: an invincible boss whose damage is the Maze Rating
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 2 }); F.startRun({});
    F.setNextRoll("discharge", 5); const d = F.placeRock(2, 4);
    F.keep(d);
    let guard = 0;
    while (F.snapshot().phase !== "build" && guard++ < 900) { F.step(120); F.setIntegrity(9999); }
    F.spawnUnit("overload", { count: 1 });
    const first = F.snapshot();
    const boss = first.units[0];
    F.step(240);
    const mid = F.snapshot();
    let g2 = 0;
    while (F.snapshot().screen === "playing" && g2++ < 4000) F.step(30);
    const end = F.snapshot();
    return { phase: first.phase, invincible: boss.invincible, hp0: boss.hp,
      hpMid: mid.units[0]?.hp, ratingMid: mid.mazeRating,
      screen: end.screen, rating: end.mazeRating, integrity: end.integrity };
  });
  check("the Overload Dynamo runs the finale phase", r.phase === "finale" && r.invincible === true);
  check("its HP never falls; damage tallies into the Maze Rating",
    r.hpMid === r.hp0 && r.ratingMid > 0, JSON.stringify(r));
  check("grounding out ends in Victory, costing no integrity",
    r.screen === "victory" && r.rating > 0 && r.integrity === 9999, JSON.stringify(r));
}
{
  // wave-clear bonus and kill bounty
  const r = await ev(() => {
    const F = window.__foundry;
    F.reset({ seed: 2 }); F.startRun({});
    F.setNextRoll("discharge", 5); const d = F.placeRock(2, 4);
    F.setCharge(0);
    F.keep(d);
    let guard = 0;
    while (F.snapshot().phase !== "build" && guard++ < 2000) { F.step(60); F.setIntegrity(9999); }
    const s = F.snapshot();
    const kills = s.towers.find(t => t.id === d).kills;
    return { charge: s.charge, kills, wave: s.wave };
  });
  check("clearing wave 1 pays 10 plus 1 per Mote killed",
    r.charge === 10 + r.kills, JSON.stringify(r));
}

console.log(`\n${pass} passed, ${fail} failed`);
console.log("errors", errs.slice(0, 6));
await b.close();
process.exit(fail ? 1 : 0);
