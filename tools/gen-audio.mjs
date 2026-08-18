// The yard's sound: every cue produced with `sfx-synth` (raw synthesis) or
// `sfx-sample` (layered over the baked combat-core pack), and the reactor bed
// sequenced with `music`. All rendered to `.wav` under `assets/audio/`.

import fs from "node:fs";
import path from "node:path";
import { Batch, WORK } from "./lib/paint.mjs";

const OUT = "assets/audio";
const PACK = "/opt/sample-packs/pack";
const BANK = "/opt/instrument-banks/gm-lite";

class Sfx {
  constructor(batch, tool, name, { durMs, seed = 7, channels = "mono" }) {
    this.b = batch;
    this.tool = tool;
    this.name = name;
    this.cfg = path.join(WORK, "cfg", `${tool}_${name}.json`);
    fs.mkdirSync(path.dirname(this.cfg), { recursive: true });
    fs.mkdirSync(OUT, { recursive: true });
    fs.mkdirSync(path.join(WORK, "audprev"), { recursive: true });
    const cfg = {
      sample_rate: 44100,
      channels,
      max_duration_ms: durMs,
      seed,
      actions: path.join(WORK, "log", `${tool}_${name}.json`),
      preview: path.join(WORK, "audprev", `${name}.png`),
      wav: path.join(OUT, `${name}.wav`),
    };
    if (tool === "sfx-sample") {
      cfg.pack = "combat-core";
      cfg.pack_dir = PACK;
    }
    if (tool === "music") {
      cfg.bank = "gm-lite";
      cfg.bank_dir = BANK;
      cfg.mid = path.join(OUT, `${name}.mid`);
    }
    fs.writeFileSync(this.cfg, JSON.stringify(cfg));
    this.b.push([tool, "init", "--config", this.cfg]);
  }
  op(cmd, args) {
    this.b.push([this.tool, cmd, "--config", this.cfg, ...args]);
    return this;
  }
  voice(name, wave, { freq, gain = 0, start = 0, dur, pan = 0 }) {
    const a = ["--name", name, "--wave", wave, "--dur", dur, "--gain", gain,
      "--start", start, "--pan", pan];
    if (freq != null) a.push("--freq", freq);
    return this.op("add-voice", a);
  }
  env(voice, o) {
    const a = ["--voice", voice];
    if (o.env) a.push("--env", o.env);
    if (o.attack != null) a.push("--attack", o.attack);
    if (o.decay != null) a.push("--decay", o.decay);
    if (o.sustain != null) a.push("--sustain", o.sustain);
    if (o.release != null) a.push("--release", o.release);
    return this.op("set-envelope", a);
  }
  pitch(voice, to, over) {
    return this.op("set-pitch", ["--voice", voice, "--slide-to", to, "--over", over]);
  }
  filter(o) {
    const a = ["--type", o.type, "--cutoff", o.cutoff];
    if (o.voice) a.push("--voice", o.voice);
    if (o.bus) a.push("--bus", o.bus);
    if (o.sweepTo != null) a.push("--sweep-to", o.sweepTo, "--over", o.over ?? 0);
    if (o.q != null) a.push("--resonance", o.q);
    return this.op("add-filter", a);
  }
  fm(voice, modulator, index, carrier) {
    const a = ["--voice", voice, "--modulator", modulator, "--index", index];
    if (carrier != null) a.push("--carrier", carrier);
    return this.op("add-fm", a);
  }
  vibrato(voice, rate, depth) {
    return this.op("add-vibrato", ["--voice", voice, "--rate", rate, "--depth", depth]);
  }
  arpeggio(voice, rate, depth) {
    return this.op("add-arpeggio", ["--voice", voice, "--rate", rate, "--depth", depth]);
  }
  ringmod(freq, voice) {
    const a = ["--freq", freq];
    if (voice) a.push("--voice", voice);
    return this.op("add-ringmod", a);
  }
  bitcrush(bits, rate, voice) {
    const a = ["--bits", bits, "--rate", rate];
    if (voice) a.push("--voice", voice);
    return this.op("add-bitcrush", a);
  }
  distort(drive, voice) {
    const a = ["--drive", drive];
    if (voice) a.push("--voice", voice);
    return this.op("add-distortion", a);
  }
  reverb(size, mixv) {
    return this.op("add-reverb", ["--size", size, "--mix", mixv]);
  }
  delay(time, feedback, mixv) {
    return this.op("add-delay", ["--time", time, "--feedback", feedback, "--mix", mixv]);
  }
  comp(threshold, ratio) {
    return this.op("add-compressor", ["--threshold", threshold, "--ratio", ratio]);
  }
  sample(name, o) {
    const a = ["--name", name, "--t", o.t ?? 0, "--gain", o.gain ?? 0,
      "--pitch", o.pitch ?? 0];
    if (o.trim) a.push("--trim", o.trim);
    if (o.fadeIn) a.push("--fade-in", o.fadeIn);
    if (o.fadeOut) a.push("--fade-out", o.fadeOut);
    if (o.reverse) a.push("--reverse");
    return this.op("add-sample", a);
  }
  render() {
    return this.op("render", []);
  }
}

export function generateAudio() {
  const b = new Batch("audio");
  const synth = (n, o) => new Sfx(b, "sfx-synth", n, o);
  const samp = (n, o) => new Sfx(b, "sfx-sample", n, o);

  // ------------------------------------------------------- press / build cues
  {
    const s = samp("stamp_clunk", { durMs: 900, seed: 3 });
    s.sample("mech_clip_load", { t: 0, gain: -4 });
    s.sample("impact_metal_dry", { t: 10, gain: -2, pitch: -4 });
    s.sample("clang_metal", { t: 14, gain: -14, pitch: -6, trim: "0,420", fadeOut: 220 });
    s.voice("thump", "sine", { freq: 120, dur: 180, gain: -5 });
    s.pitch("thump", 44, 170);
    s.env("thump", { env: "pluck" });
    s.comp(-14, 3);
    s.render();
  }
  {
    const s = samp("rock_settle", { durMs: 1600, seed: 11 });
    s.sample("debris_rubble", { t: 0, gain: -7, trim: "0,900", fadeOut: 400 });
    s.sample("impact_metal_hollow", { t: 20, gain: -10, pitch: -7, trim: "0,700", fadeOut: 300 });
    s.voice("sub", "sine", { freq: 90, dur: 260, gain: -6 });
    s.pitch("sub", 38, 250);
    s.env("sub", { env: "pluck" });
    s.render();
  }

  // ------------------------------------------------------------- firing cues
  {
    // Capacitor: a crisp single bolt
    const s = synth("fire_capacitor", { durMs: 400, seed: 21 });
    s.voice("body", "saw", { freq: 940, dur: 110, gain: -10 });
    s.pitch("body", 210, 105);
    s.env("body", { env: "pluck" });
    s.filter({ voice: "body", type: "bandpass", cutoff: 2200, sweepTo: 700, over: 110, q: 3.2 });
    s.voice("crack", "noise", { dur: 70, gain: -11 });
    s.env("crack", { env: "pluck" });
    s.filter({ voice: "crack", type: "highpass", cutoff: 2600, q: 1.1 });
    s.voice("tail", "sine", { freq: 1800, dur: 90, gain: -16 });
    s.env("tail", { env: "pluck" });
    s.reverb(0.28, 0.14);
    s.render();
  }
  {
    // Emitter: the rapid, tiny spark
    const s = synth("fire_emitter", { durMs: 240, seed: 22 });
    s.voice("tick", "square", { freq: 1750, dur: 42, gain: -9 });
    s.pitch("tick", 820, 40);
    s.env("tick", { env: "pluck" });
    s.voice("hiss", "noise", { dur: 46, gain: -13 });
    s.env("hiss", { env: "pluck" });
    s.filter({ voice: "hiss", type: "bandpass", cutoff: 4200, q: 2.4 });
    s.bitcrush(8, 12000);
    s.render();
  }
  {
    // Coil: the crackling chain
    const s = samp("fire_coil", { durMs: 900, seed: 23 });
    s.sample("arc_electric", { t: 0, gain: -5, trim: "0,430", pitch: 3, fadeOut: 200 });
    s.sample("zap_electric", { t: 0, gain: -6, pitch: 5 });
    s.sample("zap_electric", { t: 120, gain: -11, pitch: 9 });
    s.sample("zap_electric", { t: 220, gain: -15, pitch: 12 });
    s.voice("ring", "triangle", { freq: 620, dur: 320, gain: -17 });
    s.env("ring", { env: "pluck" });
    s.ringmod(190);
    s.render();
  }
  {
    // Arc-Node: an area discharge
    const s = samp("fire_arcnode", { durMs: 1200, seed: 24 });
    s.sample("boom_low_kick", { t: 0, gain: -6, pitch: 2, trim: "0,700", fadeOut: 300 });
    s.sample("zap_electric", { t: 0, gain: -4 });
    s.sample("debris_glass", { t: 30, gain: -19, trim: "0,420", fadeOut: 250 });
    s.voice("sweep", "saw", { freq: 300, dur: 340, gain: -13 });
    s.pitch("sweep", 70, 330);
    s.env("sweep", { env: "pluck" });
    s.filter({ voice: "sweep", type: "lowpass", cutoff: 2600, sweepTo: 320, over: 340, q: 1.6 });
    s.comp(-13, 3.5);
    s.render();
  }
  {
    // Discharge Rig: the fat capacitor-bank crack
    const s = samp("fire_discharge", { durMs: 1500, seed: 25 });
    s.sample("cannon_body_heavy", { t: 0, gain: -5, pitch: -3, trim: "0,900", fadeOut: 380 });
    s.sample("zap_electric", { t: 0, gain: -3, pitch: -4 });
    s.sample("boom_sub_rumble", { t: 20, gain: -11, trim: "0,900", fadeOut: 420 });
    s.voice("snap", "noise", { dur: 60, gain: -7 });
    s.env("snap", { env: "pluck" });
    s.filter({ voice: "snap", type: "highpass", cutoff: 1800 });
    s.distort(1.5);
    s.comp(-15, 4);
    s.render();
  }
  {
    // Choke: a cold clamp-arc
    const s = synth("fire_choke", { durMs: 620, seed: 26 });
    s.voice("clamp", "sine", { freq: 1500, dur: 260, gain: -8 });
    s.pitch("clamp", 380, 250);
    s.env("clamp", { attack: 2, decay: 90, sustain: 0.35, release: 180 });
    s.fm("clamp", 2.51, 4.5);
    s.voice("shimmer", "triangle", { freq: 2400, dur: 300, gain: -18 });
    s.vibrato("shimmer", 17, 0.7);
    s.env("shimmer", { env: "swell" });
    s.ringmod(410);
    s.reverb(0.5, 0.24);
    s.render();
  }
  {
    // Rectifier: an overcurrent bite
    const s = synth("fire_rectifier", { durMs: 520, seed: 27 });
    s.voice("bite", "square", { freq: 420, dur: 150, gain: -12 });
    s.pitch("bite", 150, 145);
    s.env("bite", { env: "punch" });
    s.bitcrush(5, 7000, "bite");
    s.voice("burnup", "noise", { dur: 220, gain: -14 });
    s.env("burnup", { env: "linear" });
    s.filter({ voice: "burnup", type: "bandpass", cutoff: 900, sweepTo: 2600, over: 220, q: 2.2 });
    s.distort(1.8);
    s.render();
  }

  // ------------------------------------------------------------- combine chime
  {
    const s = synth("combine_chime", { durMs: 1800, seed: 31 });
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const n = `p${i}`;
      s.voice(n, "triangle", { freq: f, dur: 480 - i * 60, gain: -9 - i, start: i * 62 });
      s.env(n, { attack: 3, decay: 160, sustain: 0.25, release: 380 });
      s.fm(n, 2, 1.4 + i * 0.3);
    });
    s.voice("shine", "sine", { freq: 2093, dur: 420, gain: -18, start: 190 });
    s.env("shine", { env: "pluck" });
    s.voice("body", "sine", { freq: 130.8, dur: 520, gain: -12 });
    s.env("body", { env: "pluck" });
    s.reverb(0.62, 0.34);
    s.render();
  }

  // ------------------------------------------------------------ kill / ground
  {
    const s = synth("kill_pop", { durMs: 400, seed: 41 });
    s.voice("pop", "sine", { freq: 620, dur: 110, gain: -8 });
    s.pitch("pop", 120, 105);
    s.env("pop", { env: "pluck" });
    s.voice("fizz", "noise", { dur: 130, gain: -12 });
    s.env("fizz", { env: "pluck" });
    s.filter({ voice: "fizz", type: "bandpass", cutoff: 3000, sweepTo: 700, over: 130, q: 1.8 });
    s.render();
  }
  {
    const s = samp("death_big", { durMs: 2200, seed: 42 });
    s.sample("boom_sub_rumble", { t: 0, gain: -4, trim: "0,1200", fadeOut: 500 });
    s.sample("cannon_body_heavy", { t: 0, gain: -7, pitch: -5 });
    s.sample("arc_electric", { t: 40, gain: -9, trim: "0,900", fadeOut: 400, pitch: -4 });
    s.sample("debris_rubble", { t: 120, gain: -15, trim: "0,900", fadeOut: 400 });
    s.voice("emp", "sine", { freq: 180, dur: 700, gain: -6 });
    s.pitch("emp", 32, 690);
    s.env("emp", { env: "pluck" });
    s.comp(-16, 4);
    s.render();
  }

  // ---------------------------------------------------------------- leak alarm
  {
    const s = synth("leak_alarm", { durMs: 1400, seed: 51 });
    for (let i = 0; i < 3; i++) {
      const n = `beep${i}`;
      s.voice(n, "square", { freq: 740, dur: 160, gain: -12, start: i * 210 });
      s.pitch(n, 560, 155);
      s.env(n, { env: "gate" });
    }
    s.voice("surge", "saw", { freq: 90, dur: 620, gain: -13 });
    s.pitch("surge", 260, 600);
    s.env("surge", { env: "swell" });
    s.filter({ voice: "surge", type: "lowpass", cutoff: 400, sweepTo: 2200, over: 600, q: 3 });
    s.distort(1.6);
    s.reverb(0.4, 0.2);
    s.render();
  }

  // ----------------------------------------------------------- status effects
  {
    const s = synth("slow_hum", { durMs: 900, seed: 61 });
    s.voice("ice", "sine", { freq: 2400, dur: 420, gain: -13 });
    s.pitch("ice", 1500, 410);
    s.env("ice", { attack: 12, decay: 140, sustain: 0.3, release: 260 });
    s.vibrato("ice", 21, 0.9);
    s.voice("drag", "triangle", { freq: 300, dur: 480, gain: -16 });
    s.pitch("drag", 170, 470);
    s.env("drag", { env: "swell" });
    s.ringmod(770);
    s.reverb(0.55, 0.3);
    s.render();
  }
  {
    const s = samp("burn_sizzle", { durMs: 1200, seed: 62 });
    s.sample("fire_crackle", { t: 0, gain: -10, trim: "0,760", fadeIn: 40, fadeOut: 300 });
    s.voice("ember", "noise", { dur: 620, gain: -18 });
    s.env("ember", { env: "swell" });
    s.filter({ voice: "ember", type: "bandpass", cutoff: 1500, q: 2.6 });
    s.render();
  }

  // ---------------------------------------------------------------- UI / flow
  {
    const s = synth("ui_click", { durMs: 200, seed: 71 });
    s.voice("k", "square", { freq: 1300, dur: 26, gain: -13 });
    s.pitch("k", 780, 25);
    s.env("k", { env: "pluck" });
    s.render();
  }
  {
    const s = synth("ui_deny", { durMs: 300, seed: 72 });
    s.voice("d", "square", { freq: 180, dur: 120, gain: -15 });
    s.pitch("d", 96, 115);
    s.env("d", { env: "gate" });
    s.distort(1.4);
    s.render();
  }
  {
    const s = samp("wave_start", { durMs: 2000, seed: 73 });
    s.sample("mech_ratchet", { t: 0, gain: -8 });
    s.sample("boom_sub_rumble", { t: 60, gain: -8, trim: "0,1000", fadeOut: 450 });
    s.voice("horn", "saw", { freq: 130, dur: 700, gain: -10 });
    s.pitch("horn", 98, 680);
    s.env("horn", { attack: 40, decay: 200, sustain: 0.5, release: 400 });
    s.filter({ voice: "horn", type: "lowpass", cutoff: 900, q: 2.4 });
    s.distort(1.3);
    s.reverb(0.5, 0.22);
    s.render();
  }
  {
    const s = synth("victory", { durMs: 3200, seed: 74, channels: "stereo" });
    const chord = [[261.63, 0], [329.63, 120], [392.0, 240], [523.25, 360], [659.25, 480]];
    chord.forEach(([f, t], i) => {
      const n = `v${i}`;
      s.voice(n, "triangle", { freq: f, dur: 1400 - i * 90, gain: -10, start: t, pan: -0.4 + i * 0.2 });
      s.env(n, { attack: 8, decay: 300, sustain: 0.45, release: 900 });
      s.fm(n, 2, 1.1);
    });
    s.voice("bed", "sine", { freq: 65.4, dur: 1800, gain: -11 });
    s.env("bed", { env: "swell" });
    s.reverb(0.72, 0.4);
    s.render();
  }
  {
    const s = synth("overload_end", { durMs: 3200, seed: 75, channels: "stereo" });
    s.voice("fall", "saw", { freq: 220, dur: 1500, gain: -8 });
    s.pitch("fall", 41, 1480);
    s.env("fall", { attack: 10, decay: 400, sustain: 0.4, release: 900 });
    s.filter({ voice: "fall", type: "lowpass", cutoff: 1800, sweepTo: 180, over: 1500, q: 2.8 });
    s.voice("siren", "square", { freq: 300, dur: 1100, gain: -16 });
    s.pitch("siren", 150, 1080);
    s.env("siren", { env: "swell" });
    s.voice("sub", "sine", { freq: 55, dur: 2000, gain: -7 });
    s.env("sub", { env: "swell" });
    s.distort(1.7);
    s.reverb(0.8, 0.35);
    s.render();
  }

  // ------------------------------------------------------- the reactor bed
  {
    const bpm = 100;
    const bars = 12;
    const beats = bars * 4;
    const durMs = Math.round((beats * 60000) / bpm);
    const m = new Sfx(b, "music", "reactor_bed", { durMs, seed: 1337, channels: "stereo" });
    m.op("set-tempo", ["--bpm", bpm]);
    m.op("set-time-signature", ["--num", 4, "--den", 4]);
    const track = (name, inst) =>
      m.op("define-track", ["--name", name, "--instrument", inst]);
    const note = (t, pitch, at, dur, vel = 100) =>
      m.op("add-note", ["--track", t, "--pitch", pitch, "--t", at, "--dur", dur,
        "--velocity", vel]);
    const fx = (t, o) => {
      const a = ["--track", t];
      if (o.gain != null) a.push("--gain", o.gain);
      if (o.pan != null) a.push("--pan", o.pan);
      if (o.reverb != null) a.push("--reverb", o.reverb);
      if (o.env) a.push("--env", o.env);
      m.op("set-track-fx", a);
    };

    track("bass", "bass_electric");
    track("pad", "synth_pad");
    track("lead", "synth_lead");
    track("kick", "drum_kick");
    track("hat", "drum_hat_closed");
    track("clank", "drum_tom");
    track("bell", "vibraphone");
    fx("bass", { gain: -3, env: "punch", reverb: 0.05 });
    fx("pad", { gain: -13, reverb: 0.5, env: "swell" });
    fx("lead", { gain: -14, reverb: 0.34, pan: 0.25, env: "pluck" });
    fx("kick", { gain: -5, env: "punch" });
    fx("hat", { gain: -19, pan: -0.3, env: "pluck" });
    fx("clank", { gain: -15, pan: 0.4, env: "pluck" });
    fx("bell", { gain: -18, reverb: 0.55, pan: -0.2, env: "pluck" });

    // A minor / F / G / A minor — a driving industrial cycle
    const roots = ["A1", "A1", "F1", "F1", "G1", "G1", "A1", "A1",
      "C2", "C2", "F1", "F1"];
    const padChords = [
      ["A3", "C4", "E4"], ["A3", "C4", "E4"],
      ["F3", "A3", "C4"], ["F3", "A3", "C4"],
      ["G3", "B3", "D4"], ["G3", "B3", "D4"],
      ["A3", "C4", "E4"], ["A3", "C4", "E4"],
      ["C4", "E4", "G4"], ["C4", "E4", "G4"],
      ["F3", "A3", "C4"], ["F3", "A3", "C4"],
    ];
    for (let bar = 0; bar < bars; bar++) {
      const t0 = bar * 4;
      // driving eighth-note bass with a syncopated push
      const pattern = [0, 0.5, 1.5, 2, 2.75, 3.5];
      for (const off of pattern) {
        note("bass", roots[bar], t0 + off, 0.45, off === 0 ? 118 : 92);
      }
      // pad drone
      for (const p of padChords[bar]) note("pad", p, t0, 4, 62);
      // industrial pulse
      note("kick", "C2", t0, 0.5, 118);
      note("kick", "C2", t0 + 1.5, 0.5, 88);
      note("kick", "C2", t0 + 2.5, 0.5, 104);
      for (let e = 0; e < 8; e++) {
        note("hat", "F#3", t0 + e * 0.5, 0.2, e % 2 === 0 ? 74 : 52);
      }
      if (bar % 2 === 1) note("clank", "D3", t0 + 3.5, 0.4, 90);
      if (bar % 4 === 3) note("clank", "A2", t0 + 2, 0.5, 84);
      // a sparse lead that only enters in the second half
      if (bar >= 4) {
        const motif = [
          ["E5", 0, 1], ["G5", 1.5, 0.5], ["A5", 2, 1.5],
        ];
        const motif2 = [
          ["D5", 0, 0.75], ["C5", 1, 0.5], ["E5", 2.5, 1.5],
        ];
        const use = bar % 4 < 2 ? motif : motif2;
        if (bar % 2 === 0) {
          for (const [p, at, d] of use) note("lead", p, t0 + at, d, 78);
        }
      }
      if (bar % 4 === 0) note("bell", padChords[bar][2], t0 + 0.25, 1.5, 70);
    }
    m.render();
  }

  b.run();
  const files = fs.readdirSync(OUT);
  console.log("  audio files:", files.length,
    `(${(files.reduce((a, f) => a + fs.statSync(path.join(OUT, f)).size, 0) / 1048576).toFixed(1)} MB)`);
}

if (import.meta.url === `file://${process.argv[1]}`) generateAudio();
