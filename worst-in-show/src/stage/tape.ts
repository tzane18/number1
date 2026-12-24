import type { Pass } from '../shared/near';
import { hash } from '../shared/rng';
import { chance, TICK } from '../shared/steady';
import { Beat, type Heard } from './beat';
import type { Clock } from './clock';
import type { World } from './world/world';

/**
 * A show on several phones. One of them runs it, like the television in the big game: it leads. All the others get a list of
 * everything that happens to it from outside, step by step, and work out the very same show from that: they follow. So the
 * picture never has to travel, and nobody plays on anything but their own phone.
 *
 * What travels, always in one piece and in this order (every line begins with a tilde, and a phone that has no picture ignores them):
 *
 *   ~3,1234,17|[[1230,["msg",2,{...}]],...]    scene 3 is 1234 steps old, and these are the things that happened in it, from number 17 on
 *   ~!{"k":4,"n":1250,"sum":77}               a new scene has begun. Whoever comes to the same description with that sum simply goes on
 *   ~!{"k":4,"n":1250,"text":"{...}",...}     the same with the whole description, for everybody who cannot know it
 *
 * Between two shows nobody keeps step, because there may be minutes in which nothing happens: that is a "free" scene.
 */
type Item = [n: number, h: Heard];
export interface Turn { k: number; n: number; free: boolean; /** the show after this many steps, as Show.snap writes it, or only its sum */ text?: string; sum?: number; /** what has happened since, and how far the scene is by now */ log?: Item[]; up?: number; /** for the day when the leader is gone */ pass?: Pass; /** which version of the show the leader has */ v?: string }
/** how often the others hear from the leader when nothing happens, in ms */
const EVERY = 40, QUIET = 1500;

/** The phone that runs the show. */
export class Lead {
  /** nobody hears anything before the first scene. The number is a new one every time, so that nobody mistakes a restarted show for the old one */
  private k = Math.floor(chance() * 1e6) * 1000; private open = false; private free = true; private start = 0; private text = ''; private log: Item[] = [];
  /** how many of them have been sent, and until when everybody knows the show */ private sent = 0; private told = -1; private at = 0;
  /** new scenes that still have to be announced */ private news: string[] = [];
  /** phones with a picture, and those among them that have asked, with what they know already */ private seats = new Set<number>(); private asked = new Map<number, [number, number]>();
  constructor(private clock: Clock, private describe: () => string, private pass: () => Pass, private v = '') {}

  /** Everything that happens to the show is written down before it happens. */
  note(h: Heard) { if (!this.open) return; this.log.push([this.clock.n, h[0] === 'ready' ? ['ready', h[1], h[2].map(p => ({ slot: p.slot, pid: '' })), null] : h[0] === 'join' ? ['join', { ...h[1], pid: '' }] : h]); }
  /** A scene begins in which everybody keeps step. */
  mark(text: string) { this.turn(false, text, this.free); }
  /** Between two shows everybody only hears what happens. */
  rest() { this.turn(true, this.describe(), this.free); }
  /** Whoever has kept step only needs the sum, to see that it is the same show. After a free scene nobody can know it. */
  private turn(free: boolean, text: string, full: boolean) {
    const last = this.open ? this.line() : ''; if (last) this.news.push(last);
    this.k++; this.open = true; this.free = free; this.text = text; this.start = this.clock.n; this.log = []; this.sent = 0; this.told = this.start;
    this.news.push('~!' + JSON.stringify((full ? { k: this.k, n: this.start, free, text } : { k: this.k, n: this.start, free, sum: hash(text) }) satisfies Turn));
  }
  /** A phone with a picture has missed something, or has only just come in. */
  look(slot: number, k: number, i: number) { this.seats.add(slot); this.asked.set(slot, [k, i]); }
  gone(slot: number) { this.seats.delete(slot); this.asked.delete(slot); }
  /** the next letter leaves at once */ hurry() { this.at = -1e9; }

  /** the end of the log that nobody has heard yet */
  private line(): string { const l = this.log.slice(this.sent), n = this.clock.n; if (!l.length && (this.free || n === this.told)) return ''; const s = `~${this.k},${n},${this.sent}${l.length ? '|' + JSON.stringify(l) : ''}`; this.sent = this.log.length; this.told = n; return s; }
  /** Is it time to say something? New scenes and questions cannot wait, everything else goes out some twenty times a second: the free hosting plan counts letters. */
  due(now: number): boolean { return this.open && this.seats.size > 0 && (this.news.length > 0 || this.asked.size > 0 || (now - this.at >= EVERY && (this.log.length > this.sent || (!this.free && this.clock.n !== this.told))) || now - this.at > QUIET); }
  /** Everything that has to be said now, and to whom. */
  letters(now: number): { to: number[]; line: string }[] {
    if (!this.due(now)) return []; this.at = now;
    const out: { to: number[]; line: string }[] = [], old = [...this.seats].filter(s => !this.asked.has(s)), news = this.news; this.news = []; const line = this.line() || `~${this.k},${this.clock.n},${this.sent}`, all: number[] = [];
    if (old.length) for (const l of [...news, line]) out.push({ to: old, line: l });
    // whoever asks gets everything up to now, so what is new at this very moment is in it already
    for (const [slot, [k, i]] of this.asked) if (k === this.k && i <= this.log.length) out.push({ to: [slot], line: `~${k},${this.clock.n},${i}|${JSON.stringify(this.log.slice(i))}` }); else all.push(slot);
    if (all.length) out.push({ to: all, line: '~!' + JSON.stringify({ v: this.v, pass: this.pass(), k: this.k, ...(this.free ? { n: this.clock.n, free: true, text: this.describe(), up: this.log.length } : { n: this.start, free: false, text: this.text, log: this.log, up: this.clock.n }) } satisfies Turn) });
    this.asked.clear(); return out;
  }
}

/** What the show has to offer a phone that follows it. */
export interface Stage {
  step(): void; hear(h: Heard): void; print(parts?: Record<string, unknown>): number;
  /** where the show is, as text */ snap(): string; /** put everything in place for the scene that is described here */ load(text: string): void;
  /** end whatever is going on. Called again and again until nothing is left of it */ leave(): void;
  /** the sound rests while the picture runs to catch up */ rush(on: boolean): void;
}

/**
 * The beat of a phone that follows. It makes the same steps as the leader, a moment later, and hears the same things between them.
 * Four things can come next: a step, a happening, a new scene that is known here already, and a scene that has to be fetched.
 */
export class Follow extends Beat {
  /** scenes and happenings that have arrived and are not over yet, in their order */ private list: (Item | Turn)[] = [];
  /** the scene that has arrived last, how many happenings of it are here, and how many steps the leader has made in it */ private k = -1; private have = 0; private up = 0;
  /** the scene that is on */ private on: Turn | null = null;
  /** the show stands between two scenes, with this description, and waits */ private gap: { text: string; ok: (text: string) => void } | null = null;
  /** the show has nothing to do until a scene comes */ private idle: ((t: Turn) => void) | null = null;
  /** the show is being sent off the stage */ private leaving = 0;
  private asked = -1e9; private hurry = false; private until = 0;
  /** the scene this phone cannot get right, and how often it has tried */ private bad = -1; private tries = 0;
  /** steps to keep in hand, so that a late packet does not make the picture stutter */ spare = 4; private low = 99; private since = 0;
  /** for the tests: how often this phone had to be put right, and how many lines have come */ odd = 0; lines = 0; /** when the leader was last heard */ last = performance.now();
  constructor(private time: Clock, world: World, private show: Stage, private ask: (k: number, i: number) => void, private trust: (p: Pass) => void, private v = '', private mixed: () => void = () => {}) { super(time, world, show); }

  /** Something is missing here: the rest of this scene, or everything. */
  private more(all: boolean) { const now = performance.now(); if (now - this.asked < 1500) return; this.asked = now; this.ask(all ? -1 : this.k, all ? 0 : this.have); }
  /** This phone is not where it should be. After two goes at the same scene it waits for the next one. */
  private lost(): false { if (performance.now() - this.asked < 1500) return false; if (this.bad !== this.k) { this.bad = this.k; this.tries = 0; } if (this.tries++ < 2) { this.odd++; this.more(true); } return false; }
  /** The line is there, or somebody at the other end, for the first time or again. */
  back() { this.asked = -1e9; this.last = performance.now(); this.more(this.k < 0); }
  /** A line from the leader. */
  take(line: string) {
    this.last = performance.now(); this.lines++;
    if (line[1] === '!') {
      const t = JSON.parse(line.slice(2)) as Turn; if (t.pass) this.trust(t.pass);
      // the whole story up to this moment: nothing that is still waiting here matters any more
      if (t.up !== undefined) { if ((t.v ?? '') !== this.v) this.mixed(); this.asked = -1e9; this.list = [t, ...(t.log ?? [])]; this.have = t.log ? t.log.length : t.up; this.up = t.free ? 0 : t.up; }
      else if (this.k !== t.k - 1) { this.more(true); return; }
      else { this.list.push(t); this.have = 0; this.up = t.n; }
      this.k = t.k; this.ring(); return;
    }
    const bar = line.indexOf('|'), [k, n, i] = line.slice(1, bar < 0 ? undefined : bar).split(',').map(Number) as [number, number, number], l = bar < 0 ? [] : JSON.parse(line.slice(bar + 1)) as Item[];
    if (k !== this.k || i > this.have) { this.more(k !== this.k); return; }
    this.list.push(...l.slice(this.have - i)); this.have = Math.max(this.have, i + l.length); this.up = Math.max(this.up, n); this.asked = -1e9; this.ring();
  }

  /** The show has come to the end of a scene and says where it is. The answer is where it should be. */
  agree(text: string): Promise<string> { return new Promise(ok => { this.gap = { text, ok }; this.ring(); }); }
  /** The show has nothing to do. Answers with the scene that is on at the leader's, when everything is in place for it. */
  next(): Promise<Turn> { return new Promise(ok => { this.idle = ok; this.leaving = 0; this.ring(); }); }
  /** steps that the leader has made and this phone has not */ get behind() { return this.on && !this.on.free ? this.up - this.time.n : 0; }
  /** the picture runs to catch up */ get rushing() { return this.hurry; }
  /** What the buttons of this phone should take for the time in the show: what the picture above them shows, so that everybody is judged by what they have seen. Only a picture that is far behind does not count. */
  get when(): number | null { return this.on ? this.time.live + (this.behind > 24 ? this.behind * TICK * 1000 : 0) : null; }

  override frame(real: number) {
    if (this.on?.free !== false) { super.frame(real); return; }
    const b = this.behind, now = performance.now(), fast = b > (this.hurry ? 12 : 90); if (fast !== this.hurry) { this.hurry = fast; this.show.rush(fast); }
    if (fast) {
      // another scene has begun meanwhile: whoever is so late need not see how this one ends
      if (b > 420 && this.list.some(e => !Array.isArray(e))) this.more(true);
      // a phone that draws slowly gets as much time for this as a picture takes
      this.until = now + Math.min(60, Math.max(b > 600 ? 40 : 14, real * 700)); this.ring(); return;
    }
    // a little faster or slower, and nobody sees it. When a packet has come too late, more steps are kept in hand from now on
    this.low = Math.min(this.low, b); if (now - this.since > 2500) { this.since = now; this.spare = Math.max(3, Math.min(14, this.spare + (this.low <= 0 ? 2 : this.low > 4 ? -1 : 0))); this.low = 99; }
    this.owed = Math.min(this.owed + real * this.time.speed * (1 + Math.max(-0.35, Math.min(0.5, (b - this.spare) / 30))), 0.25 * this.time.speed); this.ring();
  }
  protected override turn(): boolean {
    if (this.leaving) { this.show.leave(); if (++this.leaving < 300) return true; this.leaving = 1; setTimeout(() => this.ring(), 60); return false; }
    const e = this.list[0], t = e && !Array.isArray(e) ? e : null, n = this.time.n;
    // the show waits between two scenes, or has none
    if (this.gap || this.idle) {
      // between two shows this one may be through a moment before the leader's is. Whatever still happens there does not matter here any more: the next scene comes with everything
      if (e && !t && this.idle) { this.list.shift(); return true; }
      if (!t) return this.gap && this.up > n ? this.lost() : false;
      if (t.text !== undefined) { this.enter(t); return true; }
      if (t.n !== n || t.free !== !this.gap || t.sum !== hash(this.gap ? this.gap.text : this.show.snap())) return this.lost();
      const g = this.gap, i = this.idle; this.gap = this.idle = null; this.list.shift(); this.on = t; if (g) g.ok(g.text); else i!(t); return true;
    }
    // everybody else is in another scene by now
    if (t && (t.text !== undefined || this.on?.free)) { this.leaving = 1; return true; }
    if (t && n >= t.n) return this.lost();
    if (e && !t && (this.on?.free || (e as Item)[0] <= n)) { this.list.shift(); this.show.hear((e as Item)[1]); return true; }
    if (this.on?.free !== false) return super.turn();
    if (this.time.paused || n >= this.up) { this.owed = Math.min(this.owed, TICK); return false; }
    if (this.hurry) { if (performance.now() > this.until) return false; } else { if (this.owed < TICK) return false; this.owed -= TICK; }
    this.step(); return true;
  }
  /** Everything is put in place for this scene, and the show goes on from there. */
  private enter(t: Turn) {
    // it waits inside of a show, but the show is over: out with it first
    if (this.gap && t.free) { const g = this.gap; this.gap = null; this.leaving = 1; g.ok(g.text); return; }
    this.list.shift(); this.on = t; this.owed = 0; this.show.load(t.text!); const g = this.gap, i = this.idle; this.gap = this.idle = null; if (g) g.ok(t.text!); else i!(t);
  }
}
