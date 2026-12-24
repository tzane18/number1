import type { Input, Me, Pad } from '../../shared/proto';

/** Everything a pad may touch. */
export interface PadCtx {
  me: Me;
  /** TV time in ms, already corrected for this phone's clock and connection */
  now(): number;
  send(i: Input): void;
  boop(): void;
  play(name: string): void;
  buzz(p: number | number[]): void;
  /** back to "Who are you tonight?", which is only offered between the games */
  swap?(): void;
}
export interface Widget {
  el: HTMLElement;
  /** the TV changed something about this pad */
  update?(up: Record<string, unknown>): void;
  /** the pad is about to be replaced: last chance to send */
  close?(): void;
}
export type Make<P extends Pad = Pad> = (pad: P, ctx: PadCtx) => Widget;

/** Run something every frame until the element leaves the page. */
export function frames(el: HTMLElement, fn: (dt: number) => void) {
  let last = 0, seen = false;
  const go = (n: number) => { if (el.isConnected) seen = true; else if (seen) return; requestAnimationFrame(go); const dt = last ? Math.min(0.1, (n - last) / 1000) : 0; last = n; fn(dt); };
  requestAnimationFrame(go);
}
