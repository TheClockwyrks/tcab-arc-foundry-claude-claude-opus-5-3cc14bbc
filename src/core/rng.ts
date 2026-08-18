/**
 * The simulation's only source of randomness: a seedable 32-bit generator.
 *
 * `specs/instrumentation.md` requires every random draw the game makes — the
 * scrap-press type and quality roll, wave composition and spawn order, and the crit
 * roll — to run off a seedable generator so reseeding and replaying the same calls
 * reproduces the same state exactly.
 */
export class Rng {
  private s: number;

  constructor(seed: number) {
    this.s = seed >>> 0 || 0x9e3779b9;
  }

  /** Re-seed in place, so `reset({seed})` replays identically. */
  reseed(seed: number): void {
    this.s = seed >>> 0 || 0x9e3779b9;
  }

  /** A float in `[0, 1)`. */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** An integer in `[0, n)`. */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  /** A float in `[lo, hi)`. */
  range(lo: number, hi: number): number {
    return lo + this.next() * (hi - lo);
  }

  /** Pick one entry of `arr`. */
  pick<T>(arr: readonly T[]): T {
    return arr[this.int(arr.length)];
  }

  /** Draw an index from a weight table (weights need not be normalized). */
  weighted(weights: readonly number[]): number {
    let total = 0;
    for (const w of weights) total += w;
    let r = this.next() * total;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r < 0) return i;
    }
    return weights.length - 1;
  }
}
