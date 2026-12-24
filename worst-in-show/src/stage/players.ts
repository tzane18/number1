import type { Doodle } from '../shared/doodle';
import { bodyOf, dressed, type Body } from '../shared/body';
import type { Input, Pad } from '../shared/proto';

export interface Player {
  slot: number;
  pid: string;
  name: string;
  /** shoe colour, hex and spoken name */
  c: string; cn: string;
  /** their contestant, drawn when they joined */
  d: Doodle | null;
  /** what tonight has done to them: a sticking plaster per disaster, a crown for the leader */
  wear: { plasters: number; crown: boolean };
  /** the contestant as it looks right now, plasters and all */
  look: Doodle | null;
  /** how the shape they drew behaves */
  body: Body;
  /** phone connected right now */
  on: boolean;
  /** show time when the phone went away */
  offAt: number;
  /** a computer player */
  bot: Bot | null;
  score: number;
  /** points won in the round that is running */
  gain: number;
  /** how often the camera has picked them out, so the spotlight goes round everyone */
  spot: number;
  /** has not answered for a while: they are probably in the kitchen */
  asleep: boolean;
  /** questions in a row without touching the phone */
  missed: number;
  /** events in a row without touching the phone at all */
  quiet: number;
  /** on stage only because there are few of us: a house contestant, or somebody who went to bed and is sleepwalking */
  extra?: 'fill' | 'walk';
  /** has asked for a helping hand: see Game.kind */
  help?: boolean;
  /** their phone is choosing who they are at this moment: a character, a new drawing, or neither */
  mind?: boolean;
  /** joined after this round began */
  late: boolean;
  /** whole shows won tonight, and whole shows finished as the grandest disaster */
  medals: { best: number; worst: number };
  /** prizes collected in this show */
  prizes: { title: string; why: string }[];
  /** their own latest result in each event that has numbers, so that they can beat themselves */
  marks: Record<string, number>;
  /** everything they have drawn tonight */
  art: { d: Doodle; what: string }[];
  /** the noise their contestant makes, recorded or picked */
  voice: AudioBuffer | null;
  noise: number;

  // ---- live state of the pad on their phone, kept up to date by Game.receive
  pad: Pad | null; padId: number;
  /** thumb is down on a hold button */
  held: boolean;
  /** TV time in ms of the last press or release */
  heldAt: number;
  /** lying on the floor after running out of puff */
  fainted: boolean;
  /** taps not yet used by the round; read and reset it */
  taps: number;
  /** latest aim */
  aim: { a: number; p: number };
  /** latest choice, -1 for none */
  choice: number;
  choices: number[];
  /** latest slider position */
  slide: number;
  /** latest drawing or text sent from this pad */
  draft: Doodle | null; words: string;
  /** pressed Done, or committed */
  done: boolean;
  /** touched the current pad at all */
  touched: boolean;
  last: Input | null;
}

/** What makes one computer player different from another. All 0..1. */
export interface Bot { skill: number; nerve: number; speed: number; mood: number; t: number; plan: number; /** permanent cast member rather than a test robot */ npc: boolean; /** what it was born with, before the house starts to try harder */ born?: { skill: number; speed: number } }

/** Contestants run by the house. They fill the stage, but they never take a prize from a person. */
export const isHouse = (p: Player) => !!p.bot?.npc;

export function blankPlayer(slot: number, pid: string): Player {
  return {
    slot, pid, name: '', c: '#e5342b', cn: 'Red', d: null, wear: { plasters: 0, crown: false }, look: null, body: bodyOf(null), on: true, offAt: 0, bot: null, score: 0, gain: 0, spot: 0, asleep: false, missed: 0, quiet: 0, late: false, medals: { best: 0, worst: 0 }, prizes: [], marks: {}, art: [], voice: null, noise: slot,
    pad: null, padId: -1, held: false, heldAt: 0, fainted: false, taps: 0, aim: { a: Math.PI / 2, p: 0 }, choice: -1, choices: [], slide: 0.5, draft: null, words: '', done: false, touched: false, last: null,
  };
}

export function resetPad(p: Player) { p.held = false; p.fainted = false; p.taps = 0; p.aim = { a: Math.PI / 2, p: 0 }; p.choice = -1; p.choices = []; p.slide = 0.5; p.draft = null; p.words = ''; p.done = false; p.touched = false; p.last = null; }

/** Call after the drawing or what they are wearing changes. */
export function redress(p: Player) { p.look = p.d ? dressed(p.d, p.wear) : null; p.body = bodyOf(p.d); }
