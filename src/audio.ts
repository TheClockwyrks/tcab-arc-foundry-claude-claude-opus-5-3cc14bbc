/**
 * Web Audio playback of the produced `.wav` cues and the sequenced reactor bed.
 * Nothing sounds until the player has interacted (browsers block autoplay), and the
 * mute toggle silences everything (`specs/assets.md`, `specs/controls.md`).
 */

import { audioUrls } from "./assets";

/** Per-cue mix, in linear gain. */
const GAIN: Record<string, number> = {
  fire_capacitor: 0.3,
  fire_emitter: 0.16,
  fire_coil: 0.32,
  fire_arcnode: 0.36,
  fire_discharge: 0.42,
  fire_choke: 0.22,
  fire_rectifier: 0.24,
  stamp_clunk: 0.7,
  rock_settle: 0.65,
  combine_chime: 0.75,
  kill_pop: 0.24,
  death_big: 0.8,
  leak_alarm: 0.85,
  slow_hum: 0.2,
  burn_sizzle: 0.22,
  ui_click: 0.4,
  ui_deny: 0.45,
  wave_start: 0.65,
  victory: 0.8,
  overload_end: 0.8,
};

/** Minimum seconds between repeats of a cue, so a firing line does not machine-gun. */
const THROTTLE: Record<string, number> = {
  fire_capacitor: 0.09,
  fire_emitter: 0.07,
  fire_coil: 0.13,
  fire_arcnode: 0.14,
  fire_discharge: 0.17,
  fire_choke: 0.12,
  fire_rectifier: 0.12,
  kill_pop: 0.05,
  slow_hum: 0.5,
  burn_sizzle: 0.6,
  leak_alarm: 0.25,
};

export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private lastAt = new Map<string, number>();
  private musicSource: AudioBufferSourceNode | null = null;
  private started = false;
  muted = false;
  ready = false;

  /** Called on the first real user gesture. */
  async unlock(): Promise<void> {
    if (this.started) {
      if (this.ctx && this.ctx.state === "suspended") await this.ctx.resume();
      return;
    }
    this.started = true;
    const Ctor: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.42;
    this.musicGain.connect(this.master);
    await this.loadAll();
    this.ready = true;
    this.startMusic();
  }

  private async loadAll(): Promise<void> {
    const ctx = this.ctx!;
    await Promise.all(
      Object.entries(audioUrls).map(async ([name, url]) => {
        try {
          const res = await fetch(url);
          const buf = await res.arrayBuffer();
          this.buffers.set(name, await ctx.decodeAudioData(buf));
        } catch {
          /* a cue that fails to decode simply stays silent */
        }
      }),
    );
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx!.currentTime, 0.02);
    }
  }

  private startMusic(): void {
    const buf = this.buffers.get("reactor_bed");
    if (!buf || !this.ctx || this.musicSource) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.musicGain!);
    src.start();
    this.musicSource = src;
  }

  /** Duck the bed while an end-of-run stinger plays. */
  duckMusic(to: number, over = 0.6): void {
    if (!this.musicGain || !this.ctx) return;
    this.musicGain.gain.setTargetAtTime(to, this.ctx.currentTime, over);
  }

  play(name: string, volume = 1, rate = 1): void {
    if (!this.ready || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const gate = THROTTLE[name];
    if (gate !== undefined) {
      const last = this.lastAt.get(name) ?? -1e9;
      if (t - last < gate) return;
      this.lastAt.set(name, t);
    }
    const buf = this.buffers.get(name);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = (GAIN[name] ?? 0.5) * volume;
    src.connect(g);
    g.connect(this.master!);
    src.start();
  }
}
