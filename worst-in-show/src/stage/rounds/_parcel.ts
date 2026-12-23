/** What the TV and the phones both need to know about a parcel. No scenery in here: phones load this too. */

/** Coins earned by holding one parcel for `t` seconds. Slow at first, then greed sets in. */
export const haul = (t: number, mult = 1) => Math.max(0, Math.round(mult * (12 * t + 7 * t * t)));

export type Mode = 'grab' | 'hold' | 'sky';
/** Everything the phone shows. The pad stays the same from start to finish and only these fields change. */
export interface ParcelPad {
  k: 'custom'; kind: 'parcel'; mode: Mode;
  /** coins safely in the pocket */ pocket: number;
  /** grab: who has a parcel that can be snatched, or null */ from: { s: number; n: string; c: string } | null;
  /** grab: TV time when the arms work again */ cool: number;
  /** hold: which parcel, when it arrived, how well it pays, how many are being juggled */ box: { id: number; at: number; mult: number; n: number; from: string; s0: number; s1: number } | null;
  /** hold: seats to throw it to */ to: number[];
  /** faces and names by seat, filled in as they are needed */ who: Record<number, { n: string; c: string; d: unknown }>;
  /** sky: coins just lost */ lost: number;
  [x: string]: unknown;
}
