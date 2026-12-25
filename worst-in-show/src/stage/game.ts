import type { Lines } from '../content/lines';
import { cleanDoodle, dressUp, inkBox, type Doodle } from '../shared/doodle';
import type { Choice, DrawPad, Fx, Input, Pad, PadKind, ToPhone } from '../shared/proto';
import { Rng } from '../shared/rng';
import { STEADY } from '../shared/steady';
import type { Sfx, Sound } from './audio/audio';
import { botDoodle, botThink } from './bots';
import type { Clock } from './clock';
import { isHouse, resetPad, type Player } from './players';
import type { SayOpts, Talk } from './talk';
import type { Hud } from './ui/hud';
import { PARTY } from './world/bits';
import type { Puppet } from './world/puppet';
import type { Mix, World } from './world/world';

/** A return visit: same thumb, same goal, and one change you could shout across the room. The first visit is always the plain one. */
export interface Edition { id: string; /** goes on the title card: "The Foggy Derby" */ name: string; /** what is different, nine words or fewer */ note: string; /** it makes no sense with fewer than this many on the stage */ min?: number }

/** The number behind a result, so that there is a record to beat and everybody can beat their own last go. */
export interface Marks { of: Map<Player, number>; /** small is good */ less?: boolean; /** "11.2 metres" */ say(n: number): string }

/** One event on tonight's programme. Every file in rounds/ exports one of these. */
export interface Round {
  id: string;
  /** title card, three words or fewer */
  name: string;
  /** the whole rule in twelve words or fewer, starting with a verb */
  how: string;
  /** two events in a row never share a mood or a gesture */
  mood: 'chaos' | 'nerve' | 'art' | 'wits' | 'rhythm' | 'team';
  thumb: PadKind;
  min: number; max: number;
  /** One of the grand finals: it only ever comes last, for all the points, and takes the traps (`g.traps`, src/stage/rounds/_final.ts) */ final?: true;
  /** rough length in seconds with ten players */
  secs: number;
  /** track name in the audio manifest */
  music: string;
  light?: Mix;
  lines?: Lines;
  /** twists for return visits, best first. `g.edition` says which one is on */
  editions?: Edition[];
  /** build the scenery. Runs behind the closed curtain, so take the time to make it lovely */
  set?(g: Game): void | Promise<void>;
  /** curtain up. Resolve when the event is decided, having called g.finish */
  play(g: Game): Promise<void>;
}

export interface Finish {
  /** best first. People who tie share an inner array */
  order: Player[][];
  /** why the winner won, eight words or fewer, no full stop */
  best?: string;
  /** a side that won together goes on the prize card under its own name, such as The Turnips */
  team?: string;
  /** the most glorious disaster, honoured as much as the winner */
  worst?: { p: Player; why: string };
  /** points for the winner, default 1000 */
  top?: number;
  /** a number worth remembering for each player: metres flown, seconds out */
  marks?: Marks;
}

/** What people who were Worst in Show tonight may do to the grand final. */
export type Trap = 'goose' | 'jelly' | 'piano';

/**
 * What a round sees of the world. A round never touches the network, the DOM outside `hud.layer`,
 * or real time: everything goes through here, so pausing, skipping, replaying and robot players just work.
 */
export class Game {
  /** everybody on stage in this event, house contestants included. Use it for layout */
  players: Player[] = [];
  /** the real people among them. Use this for rules, votes and turns: a house contestant has nobody in the room to cheer for */
  get people(): Player[] { const l = this.players.filter(p => !isHouse(p)); return l.length ? l : this.players; }
  /** Who an event is about: the people in the room, or everybody on the stage when somebody plays alone against the house. */
  get cast(): Player[] { return this.people.length < 2 ? this.players : this.people; }
  /** A house creature that only fills the stage, and therefore takes no prize and no bow. Against somebody who plays alone nobody is an extra. */
  extra(p: Player) { return isHouse(p) && this.people.length > 1; }
  result: Finish | null = null;
  /** id of the edition that is on, or '' for the plain first visit */
  edition = '';
  /** how far tonight has come: 0 the village, 1 the county, 2 the Nationals, 3 the World Finals, 4 the moon */
  venue = 0;
  /** ids of the events already played in this show, for props in the grand final */
  played: string[] = [];
  /** traps for the grand final, each chosen by somebody who was Worst in Show tonight. Label them: "Goose, by Ruth" */
  traps: { p: Player; what: Trap }[] = [];
  /** Several phones work out this show, each for itself. Then nothing may depend on what only one of them can know, such as how late its loudspeaker is. */
  readonly steady = STEADY;
  /** how hard it should be: -1 gentle, 0 as it was made, 1 brutal. Events read it with `tough` */
  level = 0;
  /** how long it should take: -1 quick, 0 as it was made, 1 long. Events read it with `span` */
  length = 0;
  /** One value for each difficulty. The one in the middle is the game as it was made. */
  tough<T>(gentle: T, normal: T, brutal: T): T { return this.level < 0 ? gentle : this.level > 0 ? brutal : normal; }
  /** One value for each length. */
  span<T>(quick: T, normal: T, long: T): T { return this.length < 0 ? quick : this.length > 0 ? long : normal; }
  /** Somebody small, or somebody who would rather not, may ask for a helping hand: their own rules are a little kinder, and nobody is told. */
  kind<T>(p: Player, usual: T, helped: T): T { return p.help ? helped : usual; }
  /**
   * What an event remembers from one time to the next, such as the riddles that have been used. Plain data only (no Map, no Set):
   * it is copied to other screens. Change what you get, it is the original.
   */
  memo<T extends object>(key: string, fresh: () => T): T { return (this.memory[key] ??= fresh()) as T; }
  memory: Record<string, object> = {};
  /** What is left of an event when the curtain has closed, as plain data for the other phones. */
  pack() { return { seq: this.padSeq, memory: this.memory, edition: this.edition, venue: this.venue, played: this.played, level: this.level, length: this.length }; }
  unpack(s: ReturnType<Game['pack']>) { this.padSeq = s.seq; this.memory = s.memory; this.edition = s.edition; this.venue = s.venue; this.played = s.played; this.level = s.level; this.length = s.length; }
  /** set by a round to react the instant a thumb moves */
  onInput: ((p: Player, i: Input) => void) | null = null;
  /** set by a round to make robots play it properly. Return true when handled, false to use the general one */
  botPlay: ((p: Player, dt: number, send: (i: Input) => void) => boolean) | null = null;
  /** never starts at the same number: a phone must not take the first question of a restarted show for the one it has already answered */
  private padSeq = Math.floor(Math.random() * 9e5);

  constructor(
    readonly clock: Clock, readonly world: World, readonly hud: Hud, readonly sound: Sound, readonly talk: Talk, public rng: Rng,
    private out: (to: number[], m: ToPhone) => void,
    /** everybody in the room, including people who arrived too late for this event */
    readonly all: Player[],
  ) {}

  // ------------------------------------------------------------ time
  /** show time in seconds */
  get now() { return this.clock.now; }
  /** the same in milliseconds, for `t`, `t0` and `end` in pads */
  get ms() { return this.clock.ms; }
  wait(s: number) { return this.clock.wait(s); }
  /** every frame until it returns true. dt never exceeds a thirtieth of a second */
  loop(fn: (dt: number, t: number) => boolean | void) { return this.clock.loop(fn); }
  /** every frame in the background until the event ends or it returns true */
  during(fn: (dt: number, t: number) => boolean | void) { this.clock.loop(fn, true).catch(e => { if ((e as Error)?.name !== 'Skip') console.error(e); }); }
  /** run something later without waiting for it */
  later(s: number, fn: () => void) { this.clock.wait(s, true).then(fn).catch(e => { if ((e as Error)?.name !== 'Skip') console.error(e); }); }

  // ------------------------------------------------------------ phones
  /** Put a pad on somebody's phone. Clears their previous input. */
  pad(p: Player, pad: Pad, id = ++this.padSeq) { resetPad(p); p.pad = pad; p.padId = id; if (!p.bot) this.out([p.slot], { t: 'pad', id: p.padId, pad }); }
  pads(pad: Pad | ((p: Player) => Pad), who: Player[] = this.players) { const id = ++this.padSeq; for (const p of who) this.pad(p, typeof pad === 'function' ? pad(p) : { ...pad }, id); }
  /** Change fields of the pad they already have (label, note, meter, lock...) without losing their thumb. */
  up(p: Player, up: Record<string, unknown>) { if (p.pad) Object.assign(p.pad, up); if (!p.bot && p.pad) this.out([p.slot], { t: 'up', id: p.padId, up }); }
  ups(up: Record<string, unknown> | ((p: Player) => Record<string, unknown>), who: Player[] = this.players) { for (const p of who) this.up(p, typeof up === 'function' ? up(p) : up); }
  /** The same change for many people in one message, for something big like a photograph. They must have been given their pads together, with `pads`. */
  share(up: Record<string, unknown>, who: Player[] = this.players) { const id = who.find(p => p.pad)?.padId ?? -1, l = who.filter(p => p.pad && p.padId === id); for (const p of l) Object.assign(p.pad!, up); const to = l.filter(p => !p.bot && p.on).map(p => p.slot); if (to.length) this.out(to, { t: 'up', id, up }); }
  /** "Look at the TV." */
  rest(msg = 'Look at the TV!', who: Player[] = this.players, sub?: string) { this.pads({ k: 'wait', msg, sub, up: true }, who); }
  /** Flash, word, buzz or sound on phones. */
  fx(to: Player | Player[], fx: Fx) { if (fx.f && this.world.calm) fx = { ...fx, f: undefined }; const s = (Array.isArray(to) ? to : [to]).filter(p => !p.bot && p.on).map(p => p.slot); if (s.length) this.out(s, { t: 'fx', fx }); }

  /** Everything a phone or a robot sends arrives here. */
  receive(p: Player, padId: number, i: Input) {
    p.asleep = false; p.missed = p.quiet = 0;
    if (padId !== p.padId || !p.pad) return;
    p.touched = true;
    const k = p.pad.k, now = this.ms, t = typeof i.t === 'number' && Number.isFinite(i.t) ? Math.min(now, Math.max(now - 1500, i.t)) : now; i.t = t;
    if (k === 'btn' || k === 'puff') {
      if (typeof i.v === 'number') { p.held = i.v === 1; p.heldAt = t; p.fainted = i.v === 2; if (k === 'btn' && p.pad.mode === 'once' && i.v === 1) p.done = true; }
      if (typeof i.n === 'number' && k === 'btn') p.taps += Math.min(12, Math.max(0, i.n | 0));
    } else if (k === 'draw') { if (i.d) { const d = cleanDoodle(i.d); if (inkBox(d) || (p.pad as DrawPad).dress) p.draft = d; /* somebody may have taken everything off */ } if (i.done) p.done = true; else if (i.w === 'again') p.done = false; }
    else if (k === 'sling') { if (typeof i.a === 'number' && typeof i.p === 'number' && Number.isFinite(i.a + i.p)) { p.aim = { a: i.a, p: Math.min(1, Math.max(0, i.p)) }; p.done = true; } }
    else if (k === 'pick') { const n = p.pad.opts.length; if (Array.isArray(i.m)) { p.choices = [...new Set(i.m.filter(x => Number.isInteger(x) && x >= 0 && x < n))].slice(0, p.pad.max ?? 1); p.choice = p.choices[0] ?? -1; } else if (Number.isInteger(i.i) && i.i! >= 0 && i.i! < n) { p.choice = i.i!; p.choices = [i.i!]; } p.done = p.choices.length > 0; }
    else if (k === 'slide') { if (typeof i.v === 'number' && Number.isFinite(i.v)) p.slide = Math.min(1, Math.max(0, i.v)); }
    else if (k === 'text') { if (typeof i.s === 'string') p.words = i.s.replace(/[\p{C}<>]/gu, '').slice(0, p.pad.max); if (i.done) p.done = true; }
    else if (i.done || k === 'cut') p.done = true;
    p.last = i;
    this.onInput?.(p, i);
  }
  /** Robots think once a frame. */
  think(dt: number) {
    for (const p of this.all) if (p.bot && p.pad) {
      const send = (i: Input) => this.receive(p, p.padId, i);
      if (!this.botPlay?.(p, dt, send)) botThink(p, dt, this.ms, this.rng, (q, i) => this.receive(q, q.padId, i), q => this.robotArt?.(q) ?? botDoodle(this.rng));
    }
  }
  /** what robots draw, when the round wants something particular */
  robotArt: ((p: Player) => Doodle) | null = null;

  // ------------------------------------------------------------ asking everybody something
  /**
   * Wait for answers. Shows the clock, ends early once everyone who is awake has finished,
   * and never waits for somebody who has wandered off.
   */
  async gather(o: { secs: number; who?: Player[]; done?: (p: Player) => boolean; clock?: boolean; grace?: number; /** hurry the last few along once nearly everybody has answered, default true */ last?: boolean }) {
    const who = o.who ?? this.players, done = o.done ?? (p => p.done), from = this.now, end = from + o.secs;
    if (o.clock !== false) this.hud.timer(end);
    // a phone that has only lost the line for a second is still thinking
    const awake = () => who.filter(p => (p.bot || p.on || this.now - p.offAt < 4) && !p.asleep);
    let hurry = end;
    await this.loop(() => {
      const a = awake(), left = a.filter(p => !done(p)), people = a.filter(p => !p.bot);
      if (!left.length && a.length) return true;
      // nobody waits for a robot
      if (people.length && people.every(done)) for (const p of left) if (p.bot) p.bot.t = Math.min(p.bot.t, this.rng.range(0, 0.6)); // a person can have finished in this very moment
      // most people have answered: last call for the rest, but never before a slow reader has had ten seconds
      if (o.last !== false && a.length > 4 && left.length <= Math.floor(a.length * 0.2) && hurry === end && this.now - from > 10 && end - this.now > 7) { hurry = this.now + 7; if (o.clock !== false) this.hud.timer(hurry); for (const p of left) this.fx(p, { m: 'Last call!', v: [60, 50, 60], ms: 900 }); }
      return this.now >= hurry;
    });
    if (o.grace) { const g = this.now + o.grace; await this.loop(() => this.now >= g || awake().every(done)); }
    this.hud.timer(null);
    // twice in a row without a touch: they are in the kitchen, so stop waiting for them. Any tap wakes them up
    for (const p of who) if (!p.bot && !p.touched && !done(p)) { p.missed++; if (!p.on || p.missed > 1) p.asleep = true; }
  }

  /** Everybody draws. Resolves with a drawing for each player, whatever happened to their phone. */
  async draw(o: Omit<DrawPad, 'k' | 'ask' | 'end' | 'under' | 'guide' | 'start'> & { ask: string | ((p: Player) => string); secs: number; who?: Player[]; under?: (p: Player) => Doodle | undefined; guide?: (p: Player) => Doodle | undefined; start?: (p: Player) => Doodle | undefined; what?: string | ((p: Player) => string); keep?: boolean }): Promise<Map<Player, Doodle>> {
    const { ask, secs, who = this.players, under, guide, start, what, keep, ...rest } = o, end = this.ms + secs * 1000;
    this.pads(p => ({ ...rest, k: 'draw', ask: typeof ask === 'function' ? ask(p) : ask, end, under: under?.(p), guide: guide?.(p), start: start?.(p) }), who);
    await this.gather({ secs, who, done: p => p.done, last: false });
    // phones hand their paper in by themselves when the time is up: give the slow ones a moment
    const till = this.now + 1.4; await this.loop(() => this.now > till || who.every(p => p.done || p.bot || !p.on));
    const out = new Map<Player, Doodle>();
    for (const p of who) {
      const mine = p.draft, u = under?.(p); let d = mine;
      // whoever has not touched the wardrobe keeps on what they came in
      if (o.dress && u) { const w = mine ?? (p.bot ? this.robotArt?.(p) : null) ?? start?.(p); d = w ? dressUp(u, w.s, w.o) : u; }
      else if (d && u) d = { s: [...u.s, ...d.s], e: d.e };
      d ??= p.bot ? (this.robotArt?.(p) ?? botDoodle(this.rng)) : (u ?? BLOB); out.set(p, d); if (mine && keep !== false) p.art.push({ d, what: typeof what === 'function' ? what(p) : what ?? (typeof ask === 'function' ? ask(p) : ask) });
    }
    this.rest('Pencils down! Look up!', who);
    return out;
  }
  /** Everybody chooses. Resolves with the index each player picked, or -1. */
  async choose(o: { ask: string | ((p: Player) => string); opts: Choice[] | ((p: Player) => Choice[]); secs: number; cols?: number; who?: Player[]; clock?: boolean }): Promise<Map<Player, number>> {
    const who = o.who ?? this.players, end = this.ms + o.secs * 1000;
    this.pads(p => ({ k: 'pick', ask: typeof o.ask === 'function' ? o.ask(p) : o.ask, opts: typeof o.opts === 'function' ? o.opts(p) : o.opts, cols: o.cols, end }), who);
    await this.gather({ secs: o.secs, who, clock: o.clock });
    return new Map(who.map(p => [p, p.choice]));
  }

  // ------------------------------------------------------------ show business
  say(key: string, o: SayOpts = {}) { return this.talk.say(key, o); }
  play(name: Sfx, o?: Parameters<Sound['play']>[1]) { this.sound.play(name, o); }
  puppet(p: Player, d?: Doodle | null): Puppet { return this.world.puppet(p, d); }
  /** 3, 2, 1. Phones buzz along. */
  async countdown(word = 'GO!') { for (const n of ['3', '2', '1']) { this.play('drum', { vol: 0.8 }); this.fx(this.players, { v: [18] }); await this.hud.big(n, { secs: 0.62, c: '#ffd34d' }); } this.play('go'); this.fx(this.players, { v: [90] }); void this.hud.big(word, { secs: 0.55 }).catch(() => {}); }
  /** Hold everybody's breath: music drops, drums roll. Follow it with a reveal. */
  async hush(secs = 1.6) { this.sound.dip(0.12, 0.2); this.play('roll', { vol: 0.9 }); await this.wait(secs); this.sound.dip(1, 0.6); }
  /** An impact. 1 small, 2 good, 3 once an event. */
  hit(u: { x: number; y: number; z: number; tall?: number }, tier: 1 | 2 | 3 = 1, colour?: string) {
    const y = u.y + (u.tall ?? 1) * 0.5, crowd = this.players.length > 20 ? 0.6 : this.players.length > 8 ? 0.8 : 1;
    this.world.bits.burst('puff', u.x, y, u.z + 0.2, tier * 5, { speed: 2 + tier });
    if (tier > 1) this.world.bits.burst('star', u.x, y, u.z + 0.3, tier * 6, { speed: 4 + tier * 2, colours: colour ? [colour, '#ffffff', '#ffc61a'] : PARTY });
    this.world.shake([0.12, 0.3, 0.6][tier - 1]! * crowd); this.world.hitstop([0.03, 0.06, 0.12][tier - 1]!);
  }
  /** Name somebody on the TV and buzz their phone. Counts towards everybody getting a turn in the light. */
  spot(p: Player, text?: string, secs = 1.6) { p.spot++; const u = this.world.puppetOf(p); if (u) this.world.tag(u, text ?? p.name, { c: p.c, secs, size: 1.15 }); this.fx(p, { v: [40, 30, 40] }); }
  /**
   * Remember this instant for the slow motion replay. Call it the moment a disaster happens to somebody.
   * When the event ends, the best one belonging to the "worst" player is shown again up close.
   */
  moment(p: Player, how = 1) { this.world.moment(p, how); }
  /** Somebody who has not been picked for a while. */
  leastSeen(from: Player[] = this.people): Player { const m = Math.min(...from.map(p => p.spot)); return this.rng.pick(from.filter(p => p.spot === m)); }

  /** A small extra on top of placing: a bet that came in, a trick, a knock-out. Keep it under 250 or it upsets the evening. */
  bonus(p: Player, points: number, why: string) { p.gain += Math.round(points / 10) * 10; this.fx(p, { m: '+' + Math.round(points / 10) * 10, sub: why, s: 'coin', ms: 1100 }); }

  // ------------------------------------------------------------ deciding it
  /** Declare the result. The show takes it from here: awards, points, standings. */
  finish(f: Finish) { this.result = f; }
  /** Turn numbers into an order, highest first. Equal numbers share a place. */
  rank(score: Map<Player, number> | ((p: Player) => number), who: Player[] = this.players, eps = 1e-6): Player[][] {
    const f = typeof score === 'function' ? score : (p: Player) => score.get(p) ?? -Infinity;
    const list = who.map(p => ({ p, v: f(p) })).sort((a, b) => b.v - a.v), out: Player[][] = []; let last = NaN;
    for (const { p, v } of list) { if (out.length && Math.abs(v - last) <= eps) out[out.length - 1]!.push(p); else out.push([p]); last = v; }
    return out;
  }
  /** Split into teams of roughly equal size, mixing strong and weak so far. */
  teams(n: number, who: Player[] = this.players): Player[][] { const s = this.rng.shuffle(who).sort((a, b) => b.score - a.score), t: Player[][] = Array.from({ length: n }, () => []); s.forEach((p, i) => { const r = Math.floor(i / n), k = i % n; t[r % 2 ? n - 1 - k : k]!.push(p); }); return t; }
}
/** When a phone dies in the middle of drawing: a very disappointing blob. */
export const BLOB: Doodle = { s: [{ c: 0, w: 40, p: [420, 520, 460, 440, 560, 430, 600, 520, 540, 590, 450, 580, 420, 520] }], e: [[480, 490, 1], [545, 500, 1]] };
