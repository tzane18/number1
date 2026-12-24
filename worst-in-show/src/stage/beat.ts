import { TICK } from '../shared/steady';
import type { FromPhone } from '../shared/proto';
import type { JoinInfo } from '../shared/wire';
import type { Clock } from './clock';
import type { World } from './world/world';

/** Everything that can happen to a show from outside. Plain data, because it travels to the other phones. */
export type Heard =
  | ['ready', code: string, here: { slot: number; pid: string }[], save: string | null]
  | ['join', JoinInfo] | ['leave', slot: number] | ['msg', slot: number, m: FromPhone]
  | ['do', what: string] | ['hold', on: boolean, big?: string, small?: string] | ['tock', secs: number];

/**
 * The beat of a show that runs on several phones. Every step is one sixtieth of a second, and every step, and everything that is
 * heard from outside, gets a turn of its own: whatever it sets free is finished before the next one begins. That makes the
 * order of things the same on every phone, however fast or slow it is.
 */
export class Beat {
  private inbox: Heard[] = []; protected owed = 0; private rung = false; private bell = new MessageChannel();
  /** a fingerprint of the show every half second, for the tests, and after how many steps it was taken */ trail: number[] | null = null; steps: number[] = []; every = 30; /** the same, part by part */ parts: Record<string, unknown>[] = [];
  /** called with everything that has been heard, before anything is done about it */ note: ((h: Heard) => void) | null = null;
  constructor(private clock: Clock, private world: World, private act: { step(): void; hear(h: Heard): void; print(parts?: Record<string, unknown>): number }) { this.bell.port1.onmessage = () => { this.rung = false; if (this.turn()) this.ring(); }; }
  hear(h: Heard) { this.inbox.push(h); this.ring(); }
  /** once for every picture, with the time that has passed */
  frame(real: number) { if (!this.clock.paused) this.owed = Math.min(this.owed + real * this.clock.speed, 0.25 * this.clock.speed); this.ring(); }
  /** this phone is about to fall asleep: whatever has been heard is dealt with right now */
  settle() { while (this.inbox.length) this.turn(); }
  protected ring() { if (!this.rung) { this.rung = true; this.bell.port2.postMessage(0); } }
  /** One piece of work. False when there is nothing to do. */
  protected turn(): boolean {
    const h = this.inbox.shift(); if (h) { this.note?.(h); this.act.hear(h); return true; }
    if (this.clock.paused || this.owed < TICK) return false; this.owed -= TICK; this.step(); return true;
  }
  protected step() { this.act.step(); if (this.trail && this.clock.n % this.every === 0) { const p = {}; this.trail.push(this.act.print(p)); this.steps.push(this.clock.n); this.parts.push(p); } }
}

const buf = new Float64Array(1), bits = new Uint32Array(buf.buffer);
/** Many numbers become one, and a difference in the very last digit of any of them changes it. */
export class Print {
  h = 0x811c9dc5;
  num(v: number) { buf[0] = v; this.h = Math.imul(this.h ^ bits[0]!, 0x01000193); this.h = Math.imul(this.h ^ (this.h >>> 15) ^ bits[1]!, 0x01000193); return this; }
  text(t: string) { for (let i = 0; i < t.length; i++) this.h = Math.imul(this.h ^ t.charCodeAt(i), 0x01000193); return this; }
}
