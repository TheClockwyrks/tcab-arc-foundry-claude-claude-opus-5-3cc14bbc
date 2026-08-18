// Regenerates every produced asset with the six on-PATH tools. This is a one-time
// authoring step: `npm run build` only bundles what these write into `assets/`.
import { generateComponents } from "./gen-components.mjs";
import { generateBoard } from "./gen-board.mjs";
import { generateLoad } from "./gen-load.mjs";
import { generateFx } from "./gen-fx.mjs";
import { generateAudio } from "./gen-audio.mjs";

console.log("producing assets…");
generateComponents();
generateBoard();
generateLoad();
generateFx();
generateAudio();
console.log("done.");
