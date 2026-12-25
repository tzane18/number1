/**
 * Without a television every phone shows the show itself: the first one runs it, writes down what everybody presses, and all the
 * others work out the very same show from that list. This only goes well if nothing in it depends on the browser, so there the
 * dice are thrown the same way everywhere, and sines are counted the same way (src/stage/first.ts). On a TV none of this happens.
 */
export interface First {
  STEADY: boolean;
  chance(): number;
  dice: { at: number; aside<T>(fn: () => T): T };
}
const first = (window as unknown as { wisFirst?: First }).wisFirst;
/** is this a show that runs on several phones? */
export const STEADY = !!first?.STEADY;
/** one step of such a show, in seconds */
export const TICK = 1 / 60;
/** real chance, for whatever nobody else has to see or hear the same way: noises, splashes, room codes */
export const chance: () => number = first?.chance ?? (() => Math.random());
/** The dice that every phone throws in the same order. `aside` is for things that others may do more often or not at all, such as drawing the picture. */
export const dice: First['dice'] = first?.dice ?? { at: 0, aside: fn => fn() };
