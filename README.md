# Arc Foundry

**An electro-industrial tower-defense game that runs entirely in the browser — and
whose art, animation, particle effects and audio were all produced during the build,
with the asset tools, and committed into this repository.**

A runaway surge of conductive scrap and charged debris — *the Load* — floods out of a
blown feeder vent and crawls across a derelict substation yard toward a grounding
collector. You defend the yard by feeding scrap into a **scrap-press** that stamps
salvaged electrical components into automated turrets. Every stamped component is
also a physical obstacle, so you build a **maze** of scrap the Load must crawl
around, buying your turrets time to burn it down before it grounds out.

The twist is what happens at the press. You never buy a component you choose. You
place a rock that **rolls a random component type at a random quality the instant it
lands**, weighted low. Each level you place five such rocks and take **exactly one**
new firing tower off the level; every rock you do not harvest hardens into an inert
blocker that walls the yard but never fires. There is no SEND button — committing
that one harvest is what starts the wave.

---

## Quick start

```bash
npm ci          # install (uses the committed package-lock.json)
npm run dev     # play at the URL Vite prints (hot reload)
```

To produce the static production build:

```bash
npm ci
npm run build   # writes the complete static site to dist/
```

`dist/` is a self-contained static site with `index.html` at its root. Serve it with
any static file server — it works from the server root **or from any sub-path**,
because every URL the build emits is page-relative:

```bash
npx vite preview            # or: python3 -m http.server -d dist
node tools/serve.mjs dist /runs/demo/build 8099   # verify under a sub-path
```

There is no backend, no account, no database, no network call at runtime, and no API
key or credential of any kind. Everything needed to play is in `dist/`.

Other scripts: `npm run typecheck` (`tsc --noEmit`), `npm run preview`.

---

## How to play

### The goal

Stop the Load from reaching the **Collector**. Every unit that grounds out there
costs **Grid Integrity**; at `0` the grid overloads and the run ends. Clear the final
wave with integrity left and you win — then an **invincible Overload Dynamo** walks
your maze once, and the total damage it takes is your **Maze Rating**, the run's only
score.

### The scrap-press

Each level you get **5 rock stamps**. *Placing is free* — Charge is never spent on
placement. A rock rolls a random component type (uniform, 12.5% each across the eight
base types) at a random quality **when it lands**, not when you pull the press, so
there is no re-pull for a better roll.

Then you take the level's **one harvest**, and committing it launches the wave:

| Harvest | What it does |
| --- | --- |
| **KEEP** | promotes the selected roll to a permanent firing component |
| **DOWNGRADE** | the same, one quality tier lower (for a low-tier recipe ingredient) |
| **COMBINE** (spending a fresh roll) | folds rolls into a stronger tower |

Every rock you did **not** harvest hardens into an inert blocker — a wall that shapes
the maze forever but never fires.

### The maze

There is no fixed track. Every component, candidate and blocker is a wall. The Load
must reach each **numbered waypoint in order**, taking the **shortest open route**
around whatever you have built, so building *lengthens* its route. Each waypoint is a
4-tile platform you can walk over but never build on, and a placement that would seal
any leg of the chain is refused outright. The **Filament** flyer appears on every
fourth wave and ignores the maze entirely — keep some coverage on its straight-line
path.

### Climbing

Two matching components (**same type and same quality**) COMBINE into one a tier
higher, for free:

`Scrap → Tuned → Charged → Primed → Tesla-Prime`, with damage climbing
`×3 / ×9 / ×40 / ×110`.

A recipe of specific `(type, quality)` parts assembles a **combination tower** — the
strongest structure in the game, landing weak at level 0 and upgraded with Charge to
level 3. **UPGRADE QUALITY** refines the press (R0…R8) so it rolls higher tiers to
begin with. Combining standing towers, refining the press, and upgrading combos all
work **mid-wave**; stamping, keeping, downgrading and dismantling are build-phase
only.

### The economy

Charge is scarce: a basic unit pays `1`, the wave-clear bonus is `8 + 2 × wave`, and
there is no interest and no selling. The only sinks are UPGRADE QUALITY and combo
upgrades.

---

## Controls

Mouse and keyboard. **Every menu and every action is reachable with the mouse
alone**; the keys below are accelerators.

| Input | Action |
| --- | --- |
| Left-click | select a piece / activate a control / drop the held rock |
| Right-click | cancel the held rock (free) / deselect |
| Shift-click | add or remove a piece from the explicit combine set |
| `B` | pull the scrap-press (STAMP) |
| `K` | keep the selected roll — the harvest, which sends the wave |
| `G` | downgrade it one quality tier — also the harvest |
| `C` | combine the selection (a quality pair, or a reachable recipe) |
| `U` | upgrade the selected combination tower, else UPGRADE QUALITY |
| `T` | cycle targeting: first → last → nearest → strongest → weakest |
| `X`, `Delete`, `Backspace` | dismantle (build phase; returns nothing) |
| `Space` | pause in place while a wave is live |
| `F` | game speed `1×` → `2×` → `4×` → `8×` |
| `V` | combination-tower recipe book |
| `L` | live tower damage leaderboard |
| `M` | mute |
| `` ` `` | debug overlay |
| `Esc` | cancel held rock / deselect / open the pause menu |
| `↑ ↓ ← →` or `W A S D`, `Enter` | menu navigation and confirm |

Hovering the **MAZE** readout in the status bar draws the full ground route. Hovering
a row of the damage board spotlights that tower on the yard. Hovering a unit in the
next-wave preview explains what it does.

---

## The produced assets

Arc Foundry ships with **no** pre-made art, effects or sound. Everything the game
draws or plays was produced during this build with the six asset tools and committed
under `assets/`:

| Tool | What it produced | Where |
| --- | --- | --- |
| `draw` | the yard substrate, feeder vent, grounding sink, waypoint pylon, transformer housings, inert blocker rocks, **8 component types × 5 quality tiers** (a fixed mount and a rotatable head each), 12 combination towers, 5 traveling projectiles, and the HUD icons | `assets/board/`, `assets/components/`, `assets/combos/`, `assets/projectiles/`, `assets/icons/` |
| `draw-sheet` | a charge/crackle cycle per Load type (including the Dynamo's unstable wobble), a discharge cycle per firing component type and per combination tower, the Regulator's aura idle, and the scrap-press stamp cycle | `assets/load/`, `assets/components/*/fire_*.png`, `assets/combos/*/fire_*.png`, `assets/fx/press/` |
| `particle-2d` | **20 simulated particle systems** — build spark, combine flash, five arc-bolt families, chain-lightning, spark spray, discharge ring, impact burst, unit death and the Dynamo's EMP, leak alarm, slow snap, burn flare, aura pulse, muzzle glow, and the vent/sink ambience | `assets/fx/*.json` |
| `sfx-synth` | the synthesized cues: Capacitor / Emitter / Choke / Rectifier fire, combine chime, kill pop, leak alarm, slow hum, UI blips, victory and overload stingers | `assets/audio/` |
| `sfx-sample` | the sampled cues layered over the baked pack: press clunk, rock settle, Coil chain, Arc-Node and Discharge Rig booms, burn sizzle, Dynamo death, wave start | `assets/audio/` |
| `music` | the industrial-electro reactor bed that loops under the board (with its `.mid` score alongside) | `assets/audio/reactor_bed.wav` |

The electrical effects are **live simulations**, not canned frames: each
`system.json` is played through `@test-cabinet/particle-runtime`'s canvas binding,
placed at the event (a bolt is laid from the firing head to its target; a chain is
threaded through every unit it forks to), with its emission scaled by the firing
component's quality tier so the ladder reads in the effects as well as the sprites.

The HUD, build panel, menus, map previews, placement cues, range rings, grid and
selection feedback are drawn in code, in the palette the specification fixes.

### Re-producing them

The generators live under `tools/` and are committed for provenance:

```bash
node tools/gen-all.mjs      # regenerates everything under assets/
```

They require the six asset binaries (`draw`, `draw-sheet`, `particle-2d`,
`sfx-synth`, `sfx-sample`, `music`) on `PATH`. **`npm run build` never invokes
them** — it only bundles the committed files, so the build is self-contained
wherever those tools are absent.

---

## Debugging and automation

The build exposes `window.__foundry` (version `2`) — a deterministic, steppable
driver over the same systems normal play uses — and a read-only debug overlay toggled
with the backtick key. See `specs/instrumentation.md` for the full surface.

```js
const F = window.__foundry;
F.reset({ seed: 42 });                       // seed every random draw; autoStep off
F.startRun({ map: "switchyard", difficulty: "hard" });
F.setRefinement(6);
F.setNextRoll("coil", 4);                    // arm the next roll
const id = F.placeRock(12, 10);              // through the real placement path
F.keep(id);                                  // the harvest — which sends the wave
F.step(600);                                 // exactly 600 fixed ticks = 10s of game time
F.snapshot();                                // plain JSON: units, towers, projectiles, economy
F.panelButtons(); F.menuButtons(); F.statusControls();   // the real hit regions
```

The simulation is render-free and runs on a fixed 60 Hz tick, so the same seed and
the same sequence of calls reproduce the same state exactly.

---

## Checks

The behavioural suites drive the built game through `window.__foundry` in a real
browser and assert the specification's numbers and rules — the roll odds, the
Refinement track, the combine paths, the quality and combo stat tables, the chain
and splash geometry, the status effects, the never-seal rule, the fixed-slot panel,
the menu and status-bar hit regions, seeded determinism, and that the speed control
never changes an outcome:

```bash
npm run build
node tools/serve.mjs dist /runs/xyz123/build 8101 &
node tools/check/run-all.mjs          # 80 behavioural checks
node tools/check/autoplay.mjs substation medium   # plays a whole campaign
node tools/check/fit.mjs              # the stage fits and centres at any size
node tools/check/nofourohfour.mjs     # no root-absolute URLs under a sub-path
node tools/proof.mjs                  # rewrites proof/
```

## Project layout

```
index.html            the page shell
src/core/             the deterministic, render-free simulation
  data.ts             every fixed number the specification pins
  board.ts            the tile grid, waypoint platforms, and A* over open tiles
  game.ts             the state machine, build loop, combat, and economy
  rng.ts              the seedable generator every random draw runs off
src/ui/               canvas rendering: board, HUD, menus, overlays, layout, theme
src/assets.ts         loads every produced file with page-relative URLs
src/fx.ts             places and plays the particle systems live
src/audio.ts          Web Audio playback of the produced cues and the reactor bed
src/app.ts            canvas fitting, the frame loop, input routing, event wiring
src/debug.ts          window.__foundry
assets/               the produced sprites, sheets, particle systems and audio
tools/                the asset generators, a sub-path static server, and checks
proof/                proof-of-implementation captures
specs/                the specification this build implements
```

## Tech

Plain TypeScript and Canvas 2D, bundled by Vite (`base: './'`). The only runtime
dependency is `@test-cabinet/particle-runtime`, which plays the produced particle
systems. The stage is a fixed `1280 × 720` logical surface that scales uniformly to
fit any window, letterboxed and always fully visible.
