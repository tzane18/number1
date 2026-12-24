/**
 * Everything the host can choose. The stage keeps the rules and saves them with the evening; the host's phone and the big
 * screen show them. Every rule is a small number, and only the numbers listed here are ever accepted.
 */
export interface Rules {
  /** games before the grand final */ n: number;
  /** -1 quick, 0 as it was made, 1 long */ len: number;
  /** -1 easy, 0 as it was made, 1 hard */ lvl: number;
  /** special editions: 0 never, 1 after the plain one, 2 always */ twist: number;
  /** who picks the next game: 0 whoever is behind, 1 the host, 2 everybody, 3 nobody */ pick: number;
  /** half time, when everybody may add to their contestant */ half: number;
  /** objections */ moan: number;
  /** slow motion replays */ again: number;
  /** house players: 0 as few as possible, 1 just enough, 2 a crowd */ house: number;
  /** 0 off, 1 quiet, 2 normal, 3 loud */ music: number; fx: number;
  /** commentary: 0 off, 1 only what matters, 2 all of it */ chat: number;
  /** subtitles */ caps: number;
  /** no shaking and no flashing */ calm: number;
  /** picture: 0 automatic, 1 sharp, 2 fast */ pic: number;
}
export type RuleId = keyof Rules;

export const USUAL: Rules = { n: 4, len: 0, lvl: 0, twist: 1, pick: 0, half: 1, moan: 1, again: 1, house: 1, music: 2, fx: 2, chat: 2, caps: 1, calm: 0, pic: 0 };

export interface Knob { id: RuleId; name: string; /** one line underneath */ note?: string; opts: [value: number, label: string][] }
const YES: [number, string][] = [[1, 'On'], [0, 'Off']], LOUD: [number, string][] = [[0, 'Off'], [1, 'Quiet'], [2, 'Normal'], [3, 'Loud']];
export const KNOBS: { name: string; all: Knob[] }[] = [
  { name: 'The show', all: [
    { id: 'n', name: 'Games in a show', opts: [[3, '3'], [4, '4'], [6, '6'], [10, '10'], [20, 'All 20']] },
    { id: 'len', name: 'Length of each game', opts: [[-1, 'Quick'], [0, 'Normal'], [1, 'Long']] },
    { id: 'lvl', name: 'Difficulty', opts: [[-1, 'Easy'], [0, 'Normal'], [1, 'Hard']] },
    { id: 'pick', name: 'Who picks the next game?', opts: [[0, 'Last place'], [1, 'The host'], [2, 'Everybody'], [3, 'Luck']] },
    { id: 'twist', name: 'Special editions', note: 'The same game with one new rule', opts: [[0, 'Never'], [1, 'Sometimes'], [2, 'Always']] },
    { id: 'half', name: 'Half time makeover', note: 'Hats, wings and glasses for everybody', opts: YES },
    { id: 'moan', name: 'Objections', note: 'The loser may argue with the judges', opts: YES },
    { id: 'again', name: 'Slow motion replays', opts: YES },
  ] },
  { name: 'The players', all: [
    { id: 'house', name: 'House players', note: 'They fill the stage when you are few', opts: [[0, 'Few'], [1, 'Just enough'], [2, 'A crowd']] },
  ] },
  { name: 'Sound and picture', all: [
    { id: 'music', name: 'Music', opts: LOUD },
    { id: 'fx', name: 'Sound effects', opts: LOUD },
    { id: 'chat', name: 'Commentary', opts: [[0, 'Off'], [1, 'Short'], [2, 'Full']] },
    { id: 'caps', name: 'Subtitles', opts: YES },
    { id: 'calm', name: 'Calm picture', note: 'No shaking and no flashing', opts: YES },
    { id: 'pic', name: 'Picture quality', note: 'Fast helps a slow laptop or a hot phone', opts: [[0, 'Automatic'], [1, 'Sharp'], [2, 'Fast']] },
  ] },
];
const ALL = KNOBS.flatMap(g => g.all);

/** Takes over whatever makes sense in `from`, which may come from an old save, a phone or a stranger. */
export function mendRules(from: unknown, base: Rules = USUAL): Rules {
  const out = { ...base }, src = (from ?? {}) as Record<string, unknown>;
  for (const k of ALL) if (k.opts.some(([v]) => v === src[k.id])) out[k.id] = src[k.id] as number;
  // "all of them" used to be fifteen
  if (src.n === 15) out.n = 20;
  return out;
}

/** About how many minutes a show takes: a game with everything around it, the opening, the final and the prizes. */
export const minutes = (r: Rules) => Math.round(1.6 + r.n * (2.2 + [-0.4, 0, 0.65][r.len + 1]!) + [-0.4, 0, 0.5][r.len + 1]!);

/** What the games menu knows about a game. */
export interface GameCard {
  id: string; name: string; how: string; sign: string;
  /** how often it has been played, on its own or in a show */ n: number;
  /** who won it last: name and colour */ by?: [name: string, colour: string];
  /** the number to beat, with a name */ rec?: string;
  /** special editions: id, name, what is different, how often played */ eds: [id: string, name: string, note: string, n: number][];
  /** the edition that comes when nobody asks for a certain one, '' for the plain game */ next: string;
  /** never comes up in a show */ out?: boolean;
  /** one of the grand finals */ last?: boolean;
  /** the host has decided that this show ends with it */ due?: boolean;
  /** who in the room would like this one */ fans?: string[];
}
