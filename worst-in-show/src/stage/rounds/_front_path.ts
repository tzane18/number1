/**
 * Where the open windows of a house front are at any moment. Plain sums and nothing else, because the television and the phones work it out
 * each for themselves: the phone draws the very same windows on its little pavement without a single message.
 */
export interface Ride {
  /** show time in ms at which the choosing begins */ t0: number;
  /** seconds until the feet are nailed down */ T: number;
  /** seconds until the front has come to rest: always later than T, so that you have to judge where it stops */ rest: number;
  /** where the middle of the front stops */ c: number;
  /** how far it slides to get there, from which side */ a: number;
  /** how far it swings, how fast (radians a second) and from where */ b: number; o: number; ph: number;
  /** the middles of the windows, measured from the middle of the front */ xs: number[];
  /** half the width of a window */ w: number;
  /** the second at which the shutter of each window bangs shut, 0 for never */ shut: number[];
  /** one round window instead of square ones */ round?: boolean;
}
/** Middle of the front after s seconds. */
export function rideAt(r: Ride, s: number): number {
  const k = Math.max(0, 1 - Math.max(0, s) / r.rest); if (k <= 0) return r.c;
  return r.c + r.a * k ** 1.45 + r.b * k ** 1.15 * Math.cos(r.o * Math.max(0, s) + r.ph);
}
/** 0 open, 1 shut. It takes a fifth of a second. */
export function shutAt(r: Ride, i: number, s: number): number { const t = r.shut[i] ?? 0; return t ? Math.min(1, Math.max(0, (s - t) * 5)) : 0; }
