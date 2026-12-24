import { STEADY, TICK } from '../shared/steady';

/** Thrown inside a round when the host skips it. Rounds never need to catch it. */
export class Skip extends Error { constructor() { super('skip'); this.name = 'Skip'; } }

/**
 * Show time. Everything in the show waits on this clock, never on setTimeout, so the host can pause
 * the entire evening with one tap and the automated tests can run it at ten times the speed.
 */
export class Clock {
  /** seconds since the page opened, minus pauses */
  now = 0;
  speed = 1;
  paused = false;
  /** told how much time was lost whenever the computer stopped for more than a second */ onSlip: ((ms: number) => void) | null = null;
  private last = performance.now();
  private waits: { at: number; bg: boolean; ok: () => void; no: (e: unknown) => void }[] = [];
  private loops: { fn: (dt: number, t: number) => boolean | void; t: number; bg: boolean; ok: () => void; no: (e: unknown) => void }[] = [];

  /** steps made so far, in a show that runs on several phones */ n = 0;
  /** what a phone hears when it asks for the time: right now, and not when the last step was made */
  get live(): number { return STEADY && !this.paused ? this.now * 1000 + Math.min(TICK * 1000, (performance.now() - this.last) * this.speed) : this.ms; }
  /** the same clock in milliseconds, exact at the moment of asking. This is what phones sync to. */
  get ms(): number { return this.now * 1000 + (this.paused || STEADY ? 0 : (performance.now() - this.last) * this.speed); }

  /** Called once per animation frame. Returns the time step for animations. */
  tick(): number {
    const n = performance.now();
    // a long gap means the laptop slept or the tab was hidden: treat it as a pause
    const gone = (n - this.last) / 1000, real = Math.min(1, gone);
    this.last = n;
    if (this.paused) return 0;
    if (gone > 1) this.onSlip?.((gone - 1) * 1000 * this.speed);
    return this.go(real * this.speed);
  }
  /** In a show that runs on several phones every step is exactly the same length. */
  step(): number { this.n++; this.last = performance.now(); return this.go(TICK); }
  private go(dt: number): number {
    this.now += dt;
    for (const w of this.waits.filter(w => w.at <= this.now)) { this.waits.splice(this.waits.indexOf(w), 1); w.ok(); }
    // physics never sees more than a thirtieth of a second at once
    const steps = Math.min(24, Math.max(1, Math.ceil(dt / (1 / 30)))), h = dt / steps;
    for (const l of [...this.loops]) {
      try {
        for (let i = 0; i < steps; i++) { l.t += h; if (l.fn(h, l.t) === true) { this.drop(l); l.ok(); break; } }
      } catch (e) { this.drop(l); l.no(e); }
    }
    return dt;
  }
  private drop(l: (typeof this.loops)[number]) { const i = this.loops.indexOf(l); if (i >= 0) this.loops.splice(i, 1); }

  /** `bg` marks background work that is dropped when the event ends. */
  wait(s: number, bg = false): Promise<void> { return new Promise((ok, no) => { if (s <= 0) ok(); else this.waits.push({ at: this.now + s, bg, ok, no }); }); }
  /** Run every frame until it returns true. */
  loop(fn: (dt: number, t: number) => boolean | void, bg = false): Promise<void> { return new Promise((ok, no) => this.loops.push({ fn, t: 0, bg, ok, no })); }
  /** Forget everybody who waits, without telling them: another scene begins, and nothing of the old one goes on. */
  forget() { this.waits = []; this.loops = []; }
  /** Abandon everything that is waiting, or only the background work. */
  abort(onlyBg = false) { const go = (x: { bg: boolean }) => !onlyBg || x.bg; const out = [...this.waits.filter(go), ...this.loops.filter(go)]; this.waits = this.waits.filter(x => !go(x)); this.loops = this.loops.filter(x => !go(x)); const e = new Skip(); for (const x of out) x.no(e); }
}
