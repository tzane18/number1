/** Small fast seeded random numbers, so a round can be replayed exactly in a test. */
export class Rng {
  s: number;
  constructor(seed = (Math.random() * 2 ** 32) >>> 0) { this.s = seed >>> 0 || 1; }
  /** 0 up to 1 */
  next = (): number => { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return Math.floor(this.range(a, b + 1)); }
  chance(p: number) { return this.next() < p; }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.next() * a.length)]!; }
  shuffle<T>(a: readonly T[]): T[] { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [r[i], r[j]] = [r[j]!, r[i]!]; } return r; }
  /** bell shaped, mean 0, about -1..1 */
  bell() { return (this.next() + this.next() + this.next()) / 1.5 - 1; }
}

/** A sentence as a number. */
export function hash(t: string): number { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193); return h >>> 0; }

/** Hands out every item once in random order before repeating any, and never the same twice running. */
export class Bag<T> {
  private left: T[] = []; private last: T | undefined;
  constructor(private all: readonly T[], private rng: Rng) {}
  /** what came out last and what is still inside, as numbers, so that another phone can go on with the very same bag */
  get state(): number[] { return [this.last === undefined ? -1 : this.all.indexOf(this.last), ...this.left.map(x => this.all.indexOf(x))]; }
  set state(l: number[]) { this.last = this.all[l[0] ?? -1]; this.left = l.slice(1).map(i => this.all[i]).filter((x): x is T => x !== undefined); }
  next(): T {
    if (!this.left.length) { this.left = this.rng.shuffle(this.all); if (this.left.length > 1 && this.left[this.left.length - 1] === this.last) this.left.unshift(this.left.pop()!); }
    return (this.last = this.left.pop()!);
  }
}
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
/** frame rate independent approach: `k` is roughly "how many times per second" */
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export function ordinal(n: number) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]!); }
