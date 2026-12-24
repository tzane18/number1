import type { Doodle } from './doodle';
import { ALONE } from './near';
import type { GameCard, Rules } from './rules';

/**
 * What the TV and the phones say to each other, on top of the raw wire format.
 *
 * A phone always shows exactly one "pad": one verb, one big target. The TV decides which.
 * Every pad has an id, and whatever the thumb does is sent back tagged with that id,
 * so an input that arrives after the pad has changed can never be mistaken for a new one.
 *
 * All times called `t`, `t0` or `end` are TV milliseconds. Phones convert with a synced clock,
 * which is what makes timing fair no matter whose Wi-Fi is worse.
 */

/** Look at the TV. The phone goes quiet and shows your own creature. Tapping it makes it hop on the TV. */
export interface WaitPad { k: 'wait'; msg?: string; sub?: string; /** big arrow, "look up" */ up?: boolean; /** offer the tap-to-hop toy */ boop?: boolean }

/** Draw with a finger. Sent in at `end` whatever state it is in. */
export interface DrawPad {
  k: 'draw'; ask: string; sub?: string; end: number;
  /** drawing already on the paper, cannot be erased */
  under?: Doodle;
  /** faint grey help lines */
  guide?: Doodle;
  /** let people place googly eyes, default true */
  eyes?: boolean;
  /** ink colours to offer, default all */
  inks?: number[];
  /** start from this drawing (their previous one) */
  start?: Doodle;
  /** a pair of eyes is already on the paper, and follows the drawing about until somebody grabs one */
  look?: boolean;
  /** save it after every stroke: there is nobody at the other end who would mind */
  keep?: boolean;
  /** a wardrobe full of things to put on. `start` is what they are wearing already. A phone that does not know about it draws */
  dress?: boolean;
  /** text on the finish button */
  done?: string;
}

/** The one giant button. hold: press and let go both matter. tap: count. once: a single commitment. */
export interface BtnPad {
  k: 'btn'; mode: 'hold' | 'tap' | 'once'; label: string; sub?: string; icon?: string; tone?: string;
  lock?: boolean; /** 0..1 fills the button */ meter?: number; note?: string; /** this lands under a thumb that is busy with something else, and it counts at once: the phone ignores the first moment */ calm?: boolean;
}

/**
 * How long a phone gathers taps before it sends them. A single tap leaves at once and so does everybody who jumps in a rhythm.
 * Whoever hammers for seconds is gathered into fewer messages: thirty happy thumbs would otherwise eat a day's allowance of the relay in an evening.
 */
export const gather = (burst: number) => (ALONE ? 30 : burst < 4 ? 210 : burst < 10 ? 330 : 480);
/** after so long without a message a burst is over */
export const CALM = 1100;

/** Hold to run, let go to breathe. The phone itself runs the puff so a slow connection cannot cost anyone the race. */
export interface PuffPad { k: 'puff'; label: string; rest: string; /** seconds of running in a full chest */ drain: number; /** seconds to refill */ fill: number; /** seconds lying on the floor when it hits zero */ faint: number; lock?: boolean }

/** Pull back, aim, let go. Can be changed until `end`, then everybody launches together. */
export interface SlingPad { k: 'sling'; label: string; sub?: string; end: number; /** arrow points away from the pull, default true */ back?: boolean; /** what flies is a cabbage and not the owner of the phone */ veg?: boolean }

export interface Choice { t?: string; d?: Doodle; c?: string; e?: string; off?: boolean }
/** Choose one (or `max` of them). */
export interface PickPad { k: 'pick'; ask: string; opts: Choice[]; cols?: number; max?: number; /** the drawings appear at this time. Their room is kept free from the start, so that nothing moves under a thumb */ pics?: number; /** may change their mind until the pad goes away */ change?: boolean; end?: number; /** as for a button */ calm?: boolean }

/** Flick things at the TV. */
export interface ThrowPad { k: 'throw'; ask: string; things: ('rose' | 'tomato' | 'cheer' | 'boo')[]; note?: string; /** tell the TV at most once in so many milliseconds. The phone itself always shows the throw */ gap?: number }

/** Drag a fat slider. */
export interface SlidePad { k: 'slide'; ask: string; lo: string; hi: string; v?: number; end?: number }

/** Tap along. Judged on the phone's own clock. */
export interface BeatPad { k: 'beat'; label: string; t0: number; /** ms between beats */ gap: number; beats: number[]; /** how late this person is allowed to be, because of the television or by nature: only for the words on the phone */ lean?: number; /** how far from the beat still counts, in ms */ near?: number }

/** One straight cut with a finger through a shape. */
export interface CutPad { k: 'cut'; ask: string; shape: number[]; fill: string; end: number }

export interface TextPad { k: 'text'; ask: string; hint?: string; max: number; end?: number; d?: Doodle; ideas?: string[] }

/** Pads that only one round uses. `kind` finds the widget in src/phone/pads/<kind>.ts */
export interface CustomPad { k: 'custom'; kind: string; [x: string]: unknown }

export type Pad = WaitPad | DrawPad | BtnPad | PuffPad | SlingPad | PickPad | ThrowPad | SlidePad | BeatPad | CutPad | TextPad | CustomPad;
export type PadKind = Pad['k'];

/** What a pad sends back. Only the fields that make sense for the pad are present. */
export interface Input {
  /** hold: 1 down, 0 up, 2 fainted */ v?: number;
  /** tap: taps since the last message. draw: strokes so far */ n?: number;
  /** when it happened, TV time in ms */ t?: number;
  /** pick: chosen index */ i?: number;
  /** pick with max > 1 */ m?: number[];
  /** sling: angle in radians, 0 is right and positive is up; power 0..1 */ a?: number; p?: number;
  d?: Doodle; done?: 1; s?: string; w?: string; x?: number; y?: number;
  /** cut: x0,y0,x1,y1 in shape units */ c?: number[];
  /** beat: error in ms for each beat, null if missed */ e?: (number | null)[];
  [k: string]: unknown;
}

/** One-shot effect on a phone. */
export interface Fx { /** full screen flash */ f?: string; /** big word */ m?: string; sub?: string; /** vibration pattern */ v?: number[]; /** sound name */ s?: string; ms?: number }

export interface Me { name: string; c: string; cn: string; /** as seen on the TV tonight, plasters, crown and all */ d: Doodle | null; /** the drawing itself, when the TV has dressed it up */ raw?: Doodle | null; score: number; rank: number; of: number; host: boolean; /** kinder rules, asked for by this person or by the host */ help?: boolean }

export type ToPhone =
  | { t: 'me'; me: Me }
  | { t: 'pad'; id: number; pad: Pad }
  | { t: 'up'; id: number; up: Record<string, unknown> }
  | { t: 'fx'; fx: Fx }
  | { t: 'ask'; /** the TV has no idea who this is */ who: { slot: number; name: string; c: string; d: Doodle | null }[] }
  | { t: 'host'; /** controls shown on the host's phone */ can: string[]; note?: string; /** who could take over as the host */ heirs?: [slot: number, name: string][]; /** nothing is running, so anybody may redraw their contestant */ free?: boolean; /** the big buttons between two shows, and what each of them does */ go?: [does: string, says: string][] }
  /** the games menu, sent when the host opens it and whenever something in it changes. `now` when a game can start at once, otherwise it is the next one */
  | { t: 'games'; all: GameCard[]; now: boolean; /** a show is on and its grand final is still to come */ end?: boolean; /** already chosen to come next */ next?: string }
  | { t: 'rules'; rules: Rules; /** everybody here, and who gets a helping hand */ who: [slot: number, name: string, colour: string, helped: boolean][]; /** a game is on, so changes count from the next one */ busy: boolean }
  /** who has picked which of the ready made characters. `late`: the one you wanted has just gone to this person */
  | { t: 'taken'; by: [star: string, name: string, slot: number][]; late?: string }
  /** the curtain opens in a second: whoever is still choosing has to be somebody now */
  | { t: 'now' }
  | { t: 'clk'; a: number; b: number }
  /** the host paused the show at TV time b, or it carries on from b */
  | { t: 'hold'; on: boolean; b: number; /** if nobody has pressed pause */ why?: string }
  /** the TV stopped for a while and its clock fell behind by this much */
  | { t: 'slip'; ms: number }
  | { t: 'gone' }
  /** there is no television here: this phone should open the page with the show on it */
  | { t: 'phones' }
  /** and here there is one, so the page with the show on it has nothing to show */
  | { t: 'tv' }
  /** the TV has learned something since this phone opened its page: open it afresh */
  | { t: 'renew'; v: number };

export type FromPhone =
  | { t: 'hi'; n?: string; d?: Doodle | null; v: number; /** saved seat token from another life */ was?: number; /** there is a page with the show on it around these buttons, and perhaps it is the very phone that runs it */ pic?: 1; lead?: 1; /** still choosing who to be */ mind?: 1 }
  /** somebody is choosing who they are, or has made up their mind */
  | { t: 'mind'; on: boolean }
  /** a phone that shows the show itself knows so many (i) of the things that happened in scene k, and would like the rest */
  | { t: 'look'; k: number; i: number }
  | { t: 'in'; id: number; i: Input }
  | { t: 'boop' }
  /** the answer to `renew` from a page that is as new as the TV */
  | { t: 'v'; v: number }
  | { t: 'host'; do: string }
  | { t: 'help'; on: boolean }
  | { t: 'clk'; a: number };

/** Goes up whenever phones have to know something new, for example the buttons of a new game. Whoever still has an older page open gets the new one by itself. */
export const PROTO = 3;

/** Thirty shoe colours. The first dozen are as far apart as possible, because most games use only those. */
export const COLOURS: [name: string, hex: string][] = [
  ['Red', '#e5342b'], ['Blue', '#2563d9'], ['Yellow', '#ffc61a'], ['Green', '#23994a'], ['Purple', '#8a3fd1'], ['Orange', '#ff7f1f'], ['Pink', '#f56fae'], ['Teal', '#0f9b9b'],
  ['Brown', '#8b5a34'], ['Sky', '#58b9f0'], ['Lime', '#9bd12f'], ['Navy', '#223069'], ['Maroon', '#8d1f3c'], ['Mint', '#6fdcae'], ['Peach', '#ffab7a'], ['Charcoal', '#4a4a57'],
  ['Violet', '#5a4be0'], ['Olive', '#7f8a24'], ['Coral', '#ff6b5e'], ['Gold', '#d79a1c'], ['Lavender', '#b9a0f2'], ['Forest', '#175c38'], ['Magenta', '#d31b8f'], ['Rust', '#b4491c'],
  ['Turquoise', '#27cfc3'], ['Plum', '#662a6b'], ['Sand', '#d2b27a'], ['Steel', '#6d88a6'], ['Cherry', '#c00f3f'], ['Pea', '#5faf3a'],
];
export const colourOf = (i: number) => COLOURS[((i % COLOURS.length) + COLOURS.length) % COLOURS.length]!;

/** black or white, whichever reads better on this colour */
export function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const l = 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
  return l > 0.33 ? '#1d1a26' : '#ffffff';
}

/** People type anything into a name box. Keep it short, printable and on one line. */
export function cleanName(raw: unknown): string {
  return String(raw ?? '').normalize('NFC').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 15);
}
