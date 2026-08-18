// The canonical Arc Foundry palette (specs/overview.md), shared by every generator.
export const PAL = {
  void: "#080a0d",
  substrate: "#12161b",
  grid: "#1d242c",
  housing: "#2b333c",
  entry: "#4ac6ff",
  collector: "#ff5a52",
  flow: "#3d7fa8",
  cueOk: "#2b4a3a",
  cueBad: "#5a2b2b",
  charge: "#ffcf4a",
  integrity: "#46d6e6",
  arcCore: "#eaf6ff",
  capacitor: "#8fc4ff",
  coil: "#b98cff",
  emitter: "#7fe0c0",
  arcnode: "#ff9a46",
  discharge: "#ff5470",
  choke: "#66d9e8",
  rectifier: "#ff6b3d",
  regulator: "#b6e05a",
  combo: "#ffe9a8",
  q1: "#7a8794",
  q2: "#8fd0a0",
  q3: "#6cb6ff",
  q4: "#c78cff",
  q5: "#ffe45a",
  blocker: "#4a4640",
  load: "#c4cbd6",
  dynamo: "#a45cff",
  alert: "#ff5a52",
  panel: "#141a20",
  text: "#e8eef5",
  text2: "#93a2b2",
  text3: "#5d6b7a",
};

export const TYPES = [
  "capacitor",
  "coil",
  "emitter",
  "arcnode",
  "discharge",
  "choke",
  "rectifier",
  "regulator",
];

export const TIER_RIM = [PAL.q1, PAL.q2, PAL.q3, PAL.q4, PAL.q5];
export const TIER_NAMES = ["scrap", "tuned", "charged", "primed", "teslaprime"];

export const COMBOS = [
  { id: "fusecluster",  motif: "splash", color: PAL.arcnode },
  { id: "staticweb",    motif: "chain",  color: PAL.coil },
  { id: "slagdriver",   motif: "heavy",  color: PAL.discharge },
  { id: "corroder",     motif: "aura",   color: PAL.rectifier },
  { id: "ionprism",     motif: "splash", color: PAL.capacitor },
  { id: "forkarray",    motif: "multi",  color: PAL.emitter },
  { id: "nullcore",     motif: "aura",   color: PAL.regulator },
  { id: "rupturenode",  motif: "heavy",  color: PAL.arcnode },
  { id: "blightcoil",   motif: "chain",  color: PAL.rectifier },
  { id: "reactorpile",  motif: "multi",  color: PAL.coil },
  { id: "auroralance",  motif: "heavy",  color: PAL.choke },
  { id: "singularity",  motif: "splash", color: PAL.q4 },
];

export const LOAD_TYPES = [
  "mote",
  "spark",
  "slug",
  "cluster",
  "filament",
  "dynamo",
  "overload",
];
