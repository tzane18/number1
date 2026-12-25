import { LINES, pieces, voiceKey, type Line } from '../content/lines';
import { Bag, hash, type Rng } from '../shared/rng';
import type { Sound } from './audio/audio';
import type { Clock } from './clock';
import type { Player } from './players';
import type { Hud } from './ui/hud';

export interface SayOpts {
  p?: Player; q?: Player;
  /** speak over whoever is talking now */ now?: boolean;
  /** wait for the current line to finish instead of being dropped */ queue?: boolean;
}

/** The commentary box. Picks a fresh variant, shows the subtitle, plays the recording. */
export class Talk {
  private bags = new Map<string, Bag<Line>>();
  /** what has already been said about whom: the same words for the same person twice in an evening sound like a machine */
  private told = new WeakMap<Player, Set<number>>();
  /** bags from the phone that runs the show, until they are needed here */ private packed: Record<string, number[]> = {};
  private until = 0;
  /** who was named last, and when */
  private named: Player | null = null; private namedAt = -99;
  /** everything said this session, for the tests and the critics */
  log: { at: number; who: string; text: string }[] = [];
  constructor(private clock: Clock, private hud: Hud, private sound: Sound, private rng: Rng) {}

  /** 0 nobody speaks, 1 only what matters, 2 all of it */ chat = 2;
  /** the words are on the screen as well */ caps = true;

  get busy() { return this.clock.now < this.until; }
  /** Resolves when the line is over. Unknown keys are ignored so that content can lag behind code. */
  async say(key: string, o: SayOpts = {}): Promise<void> {
    if (this.chat < 2 && !o.now && !o.queue) return;
    if (this.busy && !o.now) { if (!o.queue) return; await this.clock.wait(this.until - this.clock.now + 0.12); if (this.busy) return; }
    // nobody is picked on: a remark about the same person again so soon has to do without the name
    const spare = !!o.p && !o.now && !o.queue && o.p === this.named && this.clock.now - this.namedAt < 14, line = this.choose(key, spare ? { ...o, p: undefined } : o); if (!line) return;
    if (o.p && line.t.includes('{p}')) { this.named = o.p; this.namedAt = this.clock.now; }
    const fill = (v: string) => (v === 'q' ? o.q : o.p);
    const text = line.t.replace(/\{([a-z])\}/g, (_, v: string) => fill(v)?.name ?? '');
    const parts = pieces(line).flatMap((b): { line?: string; name?: string }[] => { if ('s' in b) return [{ line: voiceKey(line.w, b.s) }]; const p = fill(b.v)!, k = this.sound.nameKeys(p.name); return k.length ? k.map(name => ({ name })) : [{ line: '_' + p.cn.toLowerCase() }]; });
    // reading speed as a stand-in when there is no recording
    let secs = Math.max(1.1, 0.35 + text.length * 0.058);
    const known = parts.reduce((s, b) => { const d = this.sound.duration(b); return d === null ? NaN : s + d; }, 0);
    if (!Number.isNaN(known)) secs = known;
    // without a commentator there is still a moment to look at whatever they would have spoken about
    if (!this.chat) { secs = Math.min(1.5, secs * 0.6); this.until = this.clock.now + secs; await this.clock.wait(secs); return; }
    this.until = this.clock.now + secs + 0.08;
    this.log.push({ at: this.clock.now, who: line.w, text }); if (this.log.length > 600) this.log.shift();
    if (this.caps || Number.isNaN(known)) this.hud.caption(line.w, text, secs + 0.35);
    void this.sound.speak(parts);
    await this.clock.wait(secs + 0.08);
  }
  /** Everything the two of them remember, as plain data: which lines are still in which bag, and what has been said about whom. */
  pack(ps: Player[]) { return { bags: { ...this.packed, ...Object.fromEntries([...this.bags].map(([k, b]) => [k, b.state])) }, told: ps.map(p => [p.slot, ...(this.told.get(p) ?? [])]) }; }
  /** The same memory as on another phone. */
  unpack(s: ReturnType<Talk['pack']>, ps: Player[]) { this.bags.clear(); this.packed = s.bags; this.until = 0; this.named = null; this.namedAt = -99; for (const [slot, ...l] of s.told) { const p = ps.find(q => q.slot === slot); if (p) this.told.set(p, new Set(l)); } }
  hush() { this.until = 0; this.sound.shush(); this.hud.hush(); }
  /** Fetch recordings for lines that are about to be needed. */
  prime(keys: string[], ps: Player[] = []) {
    const want: { line?: string; name?: string }[] = [];
    for (const k of keys) for (const l of LINES[k] ?? []) for (const b of pieces(l)) if ('s' in b) want.push({ line: voiceKey(l.w, b.s) });
    for (const p of ps) { const k = this.sound.nameKeys(p.name); want.push(...(k.length ? k.map(name => ({ name })) : [{ line: '_' + p.cn.toLowerCase() }])); }
    this.sound.prime(want);
  }

  private choose(key: string, o: SayOpts): Line | null {
    const all = LINES[key]; if (!all?.length) return null;
    // a line that needs a name we were not given cannot be used
    const ok = all.filter(l => (!l.t.includes('{p}') || o.p) && (!l.t.includes('{q}') || o.q)); if (!ok.length) return null;
    const bk = key + (o.p ? 'p' : '') + (o.q ? 'q' : '');
    let bag = this.bags.get(bk); if (!bag) { this.bags.set(bk, (bag = new Bag(ok, this.rng))); const was = this.packed[bk]; if (was) { bag.state = was; delete this.packed[bk]; } }
    let l = bag.next(); if (!o.p) return l;
    const old = this.told.get(o.p) ?? new Set<number>(); this.told.set(o.p, old);
    for (let i = 1; i < ok.length && old.has(hash(l.t)); i++) l = bag.next();
    old.add(hash(l.t)); return l;
  }
}
