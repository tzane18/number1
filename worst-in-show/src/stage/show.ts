import { DOT, REGINALD } from '../content/cast';
import { choose } from './acts/choose';
import { anyObjections, duel, trial } from './acts/objection';
import { addLines } from '../content/lines';
import { bodyOf } from '../shared/body';
import { cleanDoodle, inkBox, type Doodle } from '../shared/doodle';
import { cleanName, colourOf, COLOURS, PROTO, type FromPhone, type ToPhone } from '../shared/proto';
import { clamp, damp, ordinal, plural, Rng } from '../shared/rng';
import type { Sound } from './audio/audio';
import { botDoodle, CAST, newBot, testerName } from './bots';
import { Skip, type Clock } from './clock';
import { Game, type Finish, type Round, type Trap } from './game';
import { Net } from './net';
import { blankPlayer, isHouse, redress, type Player } from './players';
import { FINALE, ROUNDS } from './programme';
import { Talk } from './talk';
import { h, pic, qrSvg, type Hud } from './ui/hud';
import { slab } from './world/kit';
import { green } from './world/sets';
import type { Puppet } from './world/puppet';
import type { World } from './world/world';

export interface Options {
  /** robots to add at once, for tests */ bots: number;
  /** start without anybody pressing anything */ auto: boolean;
  /** play only these events */ only: string[];
  /** where phones should go, when this page was opened as localhost */ host: string;
  code?: string; seed?: number; events: number;
  /** let house contestants fill the stage even in automated tests of single events */ fill?: boolean;
}
/** Honours for the people in between. All of them are true. */
const MIDDLING = ['Most Adequate', 'Exactly in the Middle', 'Best at Not Being Worst', 'Completely Acceptable', 'Present Throughout'];
/** Every show is somewhere bigger than the last. */
const VENUES: [name: string, from: string][] = [['The Village Show', 'Live from the village hall'], ['The County Show', 'Live from a much bigger field'], ['The Nationals', 'Live on every channel, sadly'], ['The World Finals', 'Live from everywhere at once'], ['The Galactic Finals', 'Live from the moon']];
/** Things to shout about after an event, besides the two prizes. */
interface News { fell?: { p: Player; say: string; was: string }; better?: { p: Player; say: string } }
interface Best { name: string; n: number; say: string }
interface Save { v: 3; shows: number; champ?: number; visits: Record<string, number>; seen: Record<string, number>; slot: number; records: Record<string, Best>; fave?: string; banned?: string[]; at: number; prog: string[]; players: { pid: string; slot: number; name: string; c: string; cn: string; d: Doodle | null; bot: boolean; score: number; wear: Player['wear']; prizes: Player['prizes']; medals?: Player['medals']; marks?: Player['marks']; fill?: boolean }[] }

/** Runs the evening: lets people in, picks the events, hands out the prizes, and starts again. */
export class Show {
  readonly players: Player[] = [];
  readonly game: Game; readonly talk: Talk; readonly rng: Rng; readonly net: Net;
  phase: 'gate' | 'lobby' | 'show' | 'end' = 'gate';
  /** what is on right now, for tests */
  now = '';
  errors: string[] = [];
  history: { id: string; secs: number; order: string[][] }[] = [];
  private shows = 0; private prog: Round[] = []; private at = 0;
  /** how often each event has been on tonight, and at which turn it was last on */ private visits: Record<string, number> = {}; private seen: Record<string, number> = {}; private slot = 0;
  /** tonight's records */ private records: Record<string, Best> = {};
  /** the event most people wanted to see again */ private fave = '';
  /** whose idea the next event was */ private idea = '';
  /** the last show in three sentences */ private recap: { p: Player; title: string; why: string }[] = [];
  /** automated tests of single events skip the pomp */
  private get quick() { return this.opt.auto && this.opt.only.length > 0; }
  private hostSlot = -1; private go: (() => void) | null = null; private toLobby: (() => void) | null = null; private quitting = false;
  private current: Round | null = null; private startedAt = 0;
  /** somebody has already objected in this show */ private objected = false;
  /** sleepwalkers we have already made fun of */ private noted = new Set<Player>();
  /** slot of whoever won the last show */ private champ = -1;
  /** one event on its own, picked by the host */ private single: Round | null = null;
  /** events per show, when the host wants it shorter or longer */ private length = 0;
  /** events the host never wants to see again tonight */ private banned: string[] = [];

  constructor(readonly clock: Clock, readonly world: World, readonly hud: Hud, readonly sound: Sound, readonly opt: Options) {
    this.rng = new Rng(opt.seed);
    this.talk = new Talk(clock, hud, sound, this.rng);
    this.game = new Game(clock, world, hud, sound, this.talk, this.rng, (to, m) => this.net.send(to, m), this.players);
    hud.mugs = { R: { name: 'Sir Reginald', d: REGINALD, c: '#f5b52e' }, D: { name: 'Dot', d: DOT, c: '#f3a5b5' } };
    hud.onTick = n => { sound.play(n % 2 ? 'tick' : 'tock', { vol: 0.7 }); };
    for (const r of [...ROUNDS, FINALE]) if (r.lines) addLines(r.lines);
    this.net = new Net({
      ready: (code, here, save) => this.onReady(code, here, save), join: j => { const p = this.bySlot(j.slot); if (p) this.back(p); }, leave: s => this.onLeave(s),
      msg: (s, m) => this.onMsg(s, m), status: up => { if (!up && this.phase !== 'gate') hud.toast('The internet wobbled. Hold on.', '#ff7f1f', 2); }, replaced: () => { this.clock.paused = true; hud.root.append(h('div.pause', null, h('b.show', null, 'Moved!'), 'The show is running on another screen now.')); },
    }, opt.code);
  }

  // ================================================================ people
  bySlot(s: number) { return this.players.find(p => p.slot === s); }
  private get humans() { return this.players.filter(p => !p.bot || p.extra === 'walk'); }
  /** here right now: the phone is on, or only just went off */
  private here(p: Player) { return !!p.bot || p.on || this.clock.now - p.offAt < 40; }
  /** real people who are playing. In automated games the test robots count as people */
  private get people() { return this.players.filter(p => !isHouse(p) && this.here(p)); }
  /** everybody who can win something: the house never does, unless you are here all alone */
  private get rivals() { return this.people.length < 2 ? this.players.filter(p => this.here(p) || p.score > 0) : this.players.filter(p => !isHouse(p) && (this.here(p) || p.score > 0)); }

  /**
   * Three people look lonely on a big stage, so below five the house fills it to six: first with the creatures of
   * anybody who has gone to bed, who carry on in their sleep, then with the regulars. They leave when real people arrive.
   */
  private fillStage() {
    const n = this.people.length; if (!n || (this.quick && !this.opt.fill)) return;
    const want = n >= 5 ? 0 : 6 - n; let have = this.players.filter(isHouse).length;
    for (const p of [...this.players].reverse()) if (have > want && isHouse(p) && p.extra) { have--; if (p.extra === 'walk') this.wake(p); else { this.players.splice(this.players.indexOf(p), 1); this.onGone?.(p); } }
    for (const p of this.players) if (have < want && !p.bot && !this.here(p) && p.d) { p.bot = newBot(this.rng, true); p.extra = 'walk'; have++; }
    while (have < want) { this.addBot(true).extra = 'fill'; have++; }
  }
  /** the real owner of a sleepwalker is back */
  private wake(p: Player) { if (p.extra === 'walk') { p.bot = null; p.extra = undefined; } }
  get host() { return this.bySlot(this.hostSlot) ?? null; }

  private onReady(code: string, here: { slot: number; pid: string }[], save: string | null) {
    const base = this.opt.host || location.host, plain = /^(localhost|127\.|\d+\.\d+\.\d+\.\d+|.*:\d+$)/.test(base), url = ((location.protocol === 'https:' && !plain ? 'https://' : 'http://') + base + '/' + code).toUpperCase();
    this.hud.join(code, base, url); this.joinInfo = { code, base, url };
    if (!this.players.length && save && !this.opt.auto) { try { this.restore(JSON.parse(save) as Save); } catch { /* old format */ } }
    for (const p of this.players) if (!p.bot) { const on = here.some(x => x.slot === p.slot); p.on = on; if (on) this.greet(p); }
    this.drawLobby(); this.electHost();
  }
  joinInfo = { code: '', base: '', url: '' };

  private back(p: Player) { this.wake(p); p.on = true; p.asleep = false; p.missed = 0; }
  private onLeave(slot: number) { const p = this.bySlot(slot); if (!p) return; p.on = false; p.offAt = this.clock.now; p.held = false; }

  private onMsg(slot: number, m: FromPhone) {
    const p = this.bySlot(slot);
    if (m.t === 'clk') { if (typeof m.a === 'number') this.net.send(slot, { t: 'clk', a: m.a, b: this.clock.ms }); return; }
    if (m.t === 'hi') { this.onHi(slot, p, m); return; }
    if (!p) return;
    if (m.t === 'in') { if (m.i && typeof m.i === 'object') this.game.receive(p, m.id, m.i); }
    else if (m.t === 'boop') { p.asleep = false; this.onBoop?.(p); }
    else if (m.t === 'host' && p.slot === this.hostSlot) this.command(String(m.do));
  }
  private onHi(slot: number, p: Player | undefined, m: Extract<FromPhone, { t: 'hi' }>) {
    if (m.v !== PROTO) { /* an old page from the phone's cache: it still understands the basics */ }
    if (!p && typeof m.was === 'number') {
      const old = this.bySlot(m.was);
      if (old && !old.on && !old.bot) { const from = old.slot; old.slot = slot; if (this.hostSlot === from) this.hostSlot = slot; if (this.champ === from) this.champ = slot; this.net.forgetPhone(from); p = old; }
    }
    const name = cleanName(m.n), d = m.d ? cleanDoodle(m.d) : null;
    if (!p) {
      if (!name) { this.net.send(slot, { t: 'ask', who: this.humans.filter(q => !q.on).slice(0, 12).map(q => ({ slot: q.slot, name: q.name, c: q.c, d: q.d })) }); return; }
      p = blankPlayer(slot, ''); this.dressUp(p, name); this.players.push(p);
      p.late = this.phase === 'show'; this.onNew?.(p);
      this.sound.play('join'); if (this.phase === 'show') this.hud.toast(`${p.name} has arrived!`, p.c);
      if (this.phase === 'lobby') void this.talk.say('join', { p });
      this.sendMe(p); this.welcome(p);
      this.electHost();
    } else if (name && name !== p.name) { p.name = this.unique(name, p); this.onRename?.(); if (this.phase === 'lobby') this.welcome(p); }
    if (d && inkBox(d)) { const first = !p.d; if (first || JSON.stringify(d) !== JSON.stringify(p.d)) { p.d = d; redress(p); this.onDrawn?.(p, first); } }
    this.back(p); this.greet(p); this.drawLobby(); this.keep();
  }
  /** "You are in!" Also the moment to say that the commentator has never heard of a Xanthippe. */
  private welcome(p: Player) { const known = this.sound.knows(p.name); this.game.pad(p, { k: 'wait', msg: 'You are in!', sub: p.late ? 'You join at the next event.' : known ? 'Tap your creature. Look at the TV!' : `The announcer cannot say “${p.name}”. Tap your face up there to try a nickname.`, boop: true }); }
  /** Everything a phone needs after it connects. The phone ignores a pad it already has. */
  private greet(p: Player) { this.sendMe(p); if (this.clock.paused) this.net.send(p.slot, { t: 'hold', on: true, b: this.clock.ms }); if (p.pad) this.net.send(p.slot, { t: 'pad', id: p.padId, pad: p.pad }); this.sendHost(p); }
  private sendMe(p: Player) { if (p.bot) return; const order = [...new Set([...this.rivals, p])].sort((a, b) => b.score - a.score); this.net.send(p.slot, { t: 'me', me: { name: p.name, c: p.c, cn: p.cn, d: p.look ?? p.d, score: p.score, rank: order.findIndex(q => q.score === p.score) + 1, of: order.length, host: p.slot === this.hostSlot } }); }
  private unique(name: string, me?: Player) { let n = name, k = 2; while (this.players.some(q => q !== me && q.name.toLowerCase() === n.toLowerCase())) n = name.slice(0, 13) + ' ' + k++; return n; }
  private dressUp(p: Player, name: string) { p.name = this.unique(name, p); let i = 0; const taken = new Set(this.players.map(q => q.c)); while (i < COLOURS.length - 1 && taken.has(COLOURS[i]![1])) i++; const [cn, c] = colourOf(i < COLOURS.length - 1 || !taken.has(COLOURS[i]![1]) ? i : this.players.length); p.c = c; p.cn = cn; }

  addBot(npc: boolean): Player {
    let slot = 100; while (this.bySlot(slot)) slot++;
    const p = blankPlayer(slot, 'bot' + slot), n = this.players.filter(q => q.bot).length;
    p.bot = newBot(this.rng, npc);
    const cast = CAST.filter(c => !this.players.some(q => q.name === c.name));
    if (npc && cast.length) { const c = this.rng.pick(cast); this.dressUp(p, c.name); p.d = botDoodle(new Rng(c.d + 5), c.d); } else { this.dressUp(p, testerName(n)); p.d = botDoodle(this.rng); }
    redress(p); this.players.push(p); p.late = this.phase === 'show' && !!this.current; this.onNew?.(p); this.onDrawn?.(p, true); this.drawLobby(); return p;
  }
  dropBots() { for (const p of this.players.filter(q => q.bot && q.extra !== 'walk')) { this.players.splice(this.players.indexOf(p), 1); this.onGone?.(p); } this.drawLobby(); }

  private electHost() {
    const h0 = this.host; if (h0 && (h0.on || this.clock.now - h0.offAt < 25)) return;
    const n = this.humans.filter(p => p.on).sort((a, b) => a.slot - b.slot)[0]; if (!n || n === h0) return;
    this.hostSlot = n.slot; if (h0) { this.sendMe(h0); this.sendHost(h0); } this.sendMe(n); this.sendHost(n); this.drawLobby();
  }
  private sendHost(p: Player) {
    const me = p.slot === this.hostSlot, free = this.phase === 'lobby' || this.phase === 'end', robots = this.players.some(q => q.bot);
    const can = !me ? [] : this.clock.paused ? ['resume'] : this.phase === 'lobby' ? ['start', 'short', 'long', 'one', 'bots', ...(robots ? ['nobots'] : [])] : this.phase === 'end' ? ['again', 'one', 'lobby'] : ['pause', 'skip', ...(this.current && this.current !== FINALE ? ['ban'] : []), 'end'];
    const n = Math.max(3, this.people.length); this.net.send(p.slot, { t: 'host', can, free, note: me && this.phase === 'lobby' ? `${plural(this.people.length, 'player')} so far` : undefined, list: can.includes('one') ? [...ROUNDS, FINALE].filter(r => n >= r.min && n <= r.max).map(r => [r.id, r.name]) : undefined });
  }
  private hostNews(all = false) { for (const p of this.players) if (!p.bot && p.on && (all || p.slot === this.hostSlot)) this.sendHost(p); }

  command(what: string) {
    const free = this.phase === 'lobby' || this.phase === 'end', one = what.startsWith('one:') && free ? [...ROUNDS, FINALE].find(r => r.id === what.slice(4)) : undefined;
    if (one) { this.single = one; this.go?.(); }
    else if ((what === 'start' || what === 'short' || what === 'long') && free) { this.single = null; this.length = what === 'short' ? 3 : what === 'long' ? 6 : 0; this.go?.(); }
    else if (what === 'again') this.go?.();
    else if (what === 'lobby' && this.phase === 'end') this.toLobby?.();
    else if (what === 'pause' && this.phase === 'show') this.pause(true);
    else if (what === 'resume') this.pause(false);
    else if (what === 'skip' && this.phase === 'show') { this.hud.toast('The host moves us along.', '#24305e', 2); this.clock.abort(); }
    else if (what === 'ban' && this.phase === 'show') { const r = this.current; if (r && r !== FINALE) { this.banned.push(r.id); this.hud.toast(`${r.name} has been put in the bin.`, '#24305e', 2.4); } this.clock.abort(); }
    else if (what === 'end' && this.phase === 'show') { this.quitting = true; this.clock.abort(); }
    else if (what === 'bots' && this.players.length < 30) { this.addBot(true); this.sound.play('join'); this.hostNews(); }
    else if (what === 'nobots') { this.dropBots(); this.hostNews(); }
    else if (what === 'vol+' || what === 'vol-') { const v = this.sound.setVolume(this.sound.vol + (what === 'vol+' ? 0.12 : -0.12)); this.sound.play('ding'); this.hud.toast(`Volume ${Math.round(v * 100)}`, '#24305e', 1.2); }
  }
  private veil: HTMLElement | null = null;
  pause(on: boolean) {
    if (on === this.clock.paused) return;
    this.clock.paused = on; this.sound.pause(on); this.net.send('*', { t: 'hold', on, b: this.clock.ms });
    this.veil?.remove(); this.veil = null; if (on) { this.veil = h('div.pause', null, h('b.show', null, 'Paused'), 'Put the kettle on.'); this.hud.root.append(this.veil); }
    this.hostNews();
  }

  // ================================================================ memory
  private keep() { const s: Save = { v: 3, shows: this.shows, champ: this.champ, visits: this.visits, seen: this.seen, slot: this.slot, records: this.records, fave: this.fave, banned: this.banned, at: this.phase === 'show' ? this.at : 0, prog: this.prog.map(r => r.id), players: this.players.map(p => ({ pid: p.pid, slot: p.slot, name: p.name, c: p.c, cn: p.cn, d: p.d, bot: !!p.bot && p.extra !== 'walk', fill: p.extra === 'fill' || undefined, score: p.score, wear: p.wear, prizes: p.prizes, medals: p.medals, marks: p.marks })) }; this.net.save(JSON.stringify(s)); }
  private restore(s: Save) {
    if (s.v !== 3) return;
    this.shows = s.shows; this.champ = s.champ ?? -1; this.visits = s.visits; this.seen = s.seen; this.slot = s.slot; this.records = s.records; this.fave = s.fave ?? ''; this.banned = s.banned ?? []; this.at = s.at; this.prog = s.prog.map(id => ROUNDS.find(r => r.id === id)).filter((r): r is Round => !!r); if (this.prog.length !== s.prog.length) { this.at = 0; this.prog = []; }
    for (const q of s.players) { const p = blankPlayer(q.slot, q.pid); Object.assign(p, { name: q.name, c: q.c, cn: q.cn, d: q.d, score: q.score, wear: q.wear, prizes: q.prizes, medals: q.medals ?? { best: 0, worst: 0 }, marks: q.marks ?? {}, on: q.bot }); if (q.bot) p.bot = newBot(this.rng, true); if (q.fill) p.extra = 'fill'; redress(p); this.players.push(p); }
  }

  // ================================================================ the evening
  /** Called once per animation frame. */
  frame(dt: number) { if (dt > 0) { this.game.think(dt); if (this.host && !this.host.on) this.electHost(); else if (!this.host && this.humans.length) this.electHost(); this.watchdog(); } }
  private watchdog() { if (this.current && this.clock.now - this.startedAt > this.current.secs * 3 + 90) { this.errors.push('stuck: ' + this.current.id); console.error('stuck', this.current.id); this.current = null; this.clock.abort(); } }

  /** Run one part of the evening. A skip or a crash ends the part, never the evening. */
  private async part(name: string, fn: () => Promise<void>): Promise<boolean> {
    this.now = name;
    try { await fn(); return true; } catch (e) { if (!(e instanceof Skip)) { this.errors.push(name + ': ' + String((e as Error)?.stack ?? e)); console.error(name, e); this.hud.toast('Technical difficulties. Carry on!', '#ff7f1f'); this.clock.abort(); } this.talk.hush(); return false; }
  }

  async run() {
    for (;;) {
      if (!this.opt.auto || !this.players.length) for (let i = 0; i < this.opt.bots; i++) this.addBot(false);
      await this.lobby();
      do { this.quitting = false; await this.performance(); } while (await this.encore());
    }
  }

  // ---------------------------------------------------------------- lobby
  private onRename: (() => void) | null = null; private onNew: ((p: Player) => void) | null = null; private onDrawn: ((p: Player, first: boolean) => void) | null = null; private onGone: ((p: Player) => void) | null = null; private onBoop: ((p: Player) => void) | null = null;
  private lobbyEl: HTMLElement | null = null; private footEl: HTMLElement | null = null;

  private drawLobby() {
    if (this.phase !== 'lobby') return;
    const { code, base, url } = this.joinInfo, n = this.players.length, h0 = this.host;
    if (this.lobbyEl?.dataset.url !== url) { this.lobbyEl?.remove(); this.lobbyEl = h('div.card.lobby', null, h('h1.logo', { html: 'Worst<i>IN</i>Show' }), h('div.qr', { html: qrSvg(url) }), h('div.url', null, 'Point your camera here, or go to', h('br'), h('b', null, base)), h('div.code', null, code || '····')); this.lobbyEl.dataset.url = url; this.hud.root.append(this.lobbyEl); }
    this.footEl?.remove();
    const msg = n === 0 ? 'Everybody grab a phone!' : h0 && this.humans.some(p => !p.d) ? `${this.humans.filter(p => !p.d).map(p => p.name).slice(0, 3).join(', ')} still drawing…` : h0 ? (this.at > 0 ? `${h0.name}, press Start to carry on where we were!` : `${plural(n, 'contestant')}. ${h0.name}, press Start on your phone!`) : `${plural(n, 'contestant')}`;
    this.footEl = h('div.foot', null, h('div.card.msg', null, msg), n ? h('button.go.small.on', { onclick: () => this.go?.() }, 'Start') : null); this.hud.root.append(this.footEl); this.hostNews();
  }

  private async lobby() {
    this.phase = 'lobby'; this.now = 'lobby'; this.single = null; this.hostNews(true);
    const w = this.world; w.strike(); w.light('day'); this.hud.showJoin(false); this.sound.music('lobby');
    green(w, { width: 24 });
    // the queue panel covers the left third, so everybody gathers right of centre
    w.look({ x: -2.4, y: 6.4, z: 25, lx: -3.1, ly: 3.7, lz: 0, fov: 31 }, 0);
    const spots = new Map<Player, { x: number; y: number; z: number }>(), hop = new Map<Puppet, { v: number }>();
    // hay bales to stand on, so the back row can see (and be seen)
    for (let r = 1; r < 4; r++) for (let i = 0; i < 6; i++) { const b = slab(2.95, 1.15 * r, 1.7, (i + r) % 2 ? '#e2bd62' : '#d8b055'); w.add(b, -5.2 + i * 3.02 + (r % 2) * 0.5, 0, 3.4 - r * 1.9); }
    const place = () => {
      const l = this.players.filter(p => w.puppetOf(p)), n = l.length, [per, sc] = n <= 4 ? [4, 1.8] : n <= 10 ? [5, 1.38] : n <= 18 ? [6, 1.12] : n <= 24 ? [8, 0.9] : [10, 0.8];
      l.forEach((p, i) => { const r = Math.floor(i / per), c = i % per, inRow = Math.min(per, n - r * per); spots.set(p, { x: 2.5 + ((c - (inRow - 1) / 2) * 16.4) / Math.max(per, 3.4) + (r % 2) * 0.5, y: r * 1.15, z: 3.7 - r * 1.9 }); w.puppetOf(p)!.scale = sc; });
      w.tagAll(l, 30);
    };
    const enter = (p: Player) => { if (!p.d) return; const had = w.puppetOf(p), at = had ? { x: had.x, y: had.y, z: had.z } : null; const u = w.puppet(p, p.look); hop.set(u, { v: at ? 6 : 0 }); place(); const s = spots.get(p)!; if (at) u.place(at.x, at.y, at.z); else { u.place(s.x, 13, s.z); u.mood = 'flail'; this.sound.play('whoosh'); } };
    for (const p of this.players) enter(p);
    this.onRename = place; this.onDrawn = p => enter(p); this.onNew = () => {}; this.onGone = p => { const u = w.puppetOf(p); if (u) { w.bits.burst('puff', u.x, 1, u.z, 14); hop.delete(u); w.removePuppet(u); } spots.delete(p); place(); };
    this.onBoop = p => { const u = w.puppetOf(p), k = u && hop.get(u); if (u && k && u.y < (spots.get(p)?.y ?? 0) + 0.05) { k.v = 7.5; u.punch(0.2); this.sound.play('boing', { vol: 0.5, rate: 0.8 + (p.slot % 8) * 0.09 }); } };
    let next = 6, chat = 14;
    w.every((dt, t) => {
      if (t > chat) { chat = t + this.rng.range(20, 32); if (!this.talk.busy) void this.talk.say(spots.size > 11 && this.rng.chance(0.3) ? 'lobby.full' : 'lobby.idle').catch(() => {}); }
      for (const [p, s] of spots) {
        const u = w.puppetOf(p); if (!u) continue; const k = hop.get(u); if (!k) continue;
        const ox = u.x; u.x = damp(u.x, s.x, 3, dt); u.z = damp(u.z, s.z, 3, dt); u.vx = (u.x - ox) / Math.max(dt, 1e-3);
        k.v -= 24 * dt; u.y += k.v * dt; u.vy = k.v;
        if (u.y <= s.y && k.v <= 0) { if (k.v < -9) { w.bits.burst('puff', u.x, s.y + 0.2, u.z + 0.3, 8); u.punch(-0.35); this.sound.play('land', { vol: 0.6 }); this.sound.ladder(this.players.indexOf(p), 0.35); w.shake(0.12); } else if (k.v < -3) u.punch(-0.12); u.y = s.y; k.v = 0; u.vy = 0; u.mood = Math.abs(u.vx) > 0.8 ? 'run' : p.on ? 'idle' : 'sad'; } else if (u.mood !== 'flail') u.mood = 'air';
      }
      if (t > next && spots.size) { next = t + this.rng.range(1.2, 3); const l = [...spots.keys()].filter(p => p.bot || this.rng.chance(0.2)); if (l.length) this.onBoop?.(this.rng.pick(l)); }
    });
    this.drawLobby(); await this.hud.open();
    const start = new Promise<void>(ok => { this.go = () => { if (this.players.length) ok(); }; });
    for (const p of this.players) this.welcome(p);
    if (this.opt.auto) await this.clock.wait(this.quick ? 0.2 : 1.5).catch(() => {}); else await start;
    this.go = null; this.onRename = null; this.onDrawn = this.onNew = this.onGone = this.onBoop = null;
    this.phase = 'show'; this.lobbyEl?.remove(); this.footEl?.remove(); this.lobbyEl = this.footEl = null;
  }

  // ---------------------------------------------------------------- one show
  /** Tonight's events: nothing repeats until everything has been seen, then whatever was on longest ago, and neighbours never feel alike. */
  private pickProgramme(n: number): Round[] {
    const count = this.people.length;
    if (this.opt.only.length) return this.opt.only.map(id => [...ROUNDS, FINALE].find(r => r.id === id)).filter((r): r is Round => !!r);
    let fits = ROUNDS.filter(r => count >= r.min && count <= r.max && !this.banned.includes(r.id)); if (fits.length < n) fits = ROUNDS.filter(r => r.max >= count);
    const age = new Map(fits.map(r => [r, (this.seen[r.id] ?? -99) + this.rng.next()])), l = [...fits].sort((a, b) => age.get(a)! - age.get(b)!), fresh = l.filter(r => !this.visits[r.id]), pool = fresh.length >= n ? fresh : l.slice(0, n + 2);
    let best: Round[] = [], score = -Infinity;
    for (let t = 0; t < 400; t++) {
      const s = this.rng.shuffle(pool).slice(0, n); let v = 0;
      s.forEach((r, i) => { const q = s[i - 1]; if (q) { if (q.mood === r.mood) v -= 5; if (q.thumb === r.thumb) v -= 3; } if (!this.visits[r.id]) v += 2; });
      // the first event of the evening is one that nobody can misunderstand: hold, let go, bang
      if (s[0] && this.shows === 0) v += s[0].id === 'blow' ? 12 : s[0].mood === 'chaos' ? 4 : 0; else if (s[0]?.mood === 'chaos') v += 3;
      v -= 6 * Math.max(0, s.filter(r => r.mood === 'art').length - 1); v += new Set(s.map(r => r.mood)).size * 2;
      if (v > score) { score = v; best = s; }
    }
    return best;
  }
  /** What is different this time. The first visit is always the plain one, and so is every visit after the twists run out. */
  private twist(r: Round) { const n = this.visits[r.id] ?? 0, l = r.editions ?? []; return n && l.length ? l[(n - 1) % (l.length + 1)] ?? null : null; }

  private venue(n = this.shows) { const i = Math.min(n, VENUES.length - 1); return { i, name: VENUES[i]![0] + (n > i ? ` ${n - i + 1}` : ''), from: VENUES[i]![1] }; }

  private async performance() {
    const one = this.single, resume = !one && this.at > 0 && this.prog.length >= this.at, kept = one ? { at: this.at, prog: this.prog } : null;
    if (!resume) {
      this.at = 0; this.prog = one ? [one] : this.pickProgramme(this.length || this.opt.events); this.objected = false;
      const champ = this.bySlot(this.champ); for (const p of this.players) { p.score = 0; p.gain = 0; p.prizes = []; p.spot = 0; p.wear = { plasters: Math.max(0, p.wear.plasters - 1), crown: p === champ }; redress(p); }
    }
    this.phase = 'show'; this.hud.showJoin(true); this.fillStage(); this.hostNews(true);
    for (const p of this.players) p.late = false;
    if (one) { this.keep(); await this.event(one, 'By special request', false); this.at = kept!.at; this.prog = kept!.prog; this.keep(); return; }
    if (!resume && !this.quick) await this.part('opening', () => this.opening());
    const half = Math.ceil(this.prog.length / 2) - 1;
    for (; this.at < this.prog.length && !this.quitting; this.at++) {
      const r = this.prog[this.at]!; this.keep();
      await this.event(r, `Event ${this.at + 1} of ${this.prog.length + 1}`, r === FINALE);
      if (this.opt.only.length === 0 && this.at === half && !this.quitting) await this.part('makeover', () => this.makeover());
    }
    if (!this.quitting && !this.quick) { this.keep(); await this.event(FINALE, 'The Grand Final', true); }
    this.shows++; this.tonight = this.prog.map(r => r.id);
    if (!this.quitting && !this.quick) {
      const l = this.rivals.sort((a, b) => b.score - a.score), flop = this.flop(); if (l[0]) { l[0].medals.best++; this.champ = l[0].slot; } if (flop) flop.medals.worst++; this.recap = this.remember(l[0], flop);
      await this.part('ceremony', () => this.ceremony());
    }
    this.at = 0; this.prog = []; this.keep();
  }
  /** The evening's most decorated disaster. */
  private flop(): Player | null { const n = (p: Player) => p.prizes.filter(q => q.title === 'Worst in Show').length; return this.rivals.sort((a, b) => n(b) - n(a) || a.score - b.score)[0] ?? null; }
  private tonight: string[] = [];
  /** Three sentences for "previously" at the start of the next show. */
  private remember(win: Player | undefined, flop: Player | null) {
    const out: { p: Player; title: string; why: string }[] = [], l = this.rng.shuffle(this.rivals), add = (who: (Player | null | undefined)[], title: string) => { for (const p of who) { const q = p?.prizes.filter(z => z.why && z.title === title).pop(); if (p && q && out.length < 3 && !out.some(o => o.p === p)) { out.push({ p, title: q.title, why: q.why }); return; } } };
    add([flop, ...l], 'Worst in Show'); add(l, 'Worst in Show'); add([win, ...l], 'Best in Show'); add(l, 'Best in Show'); return out;
  }

  private async opening() {
    const v = this.venue(), champ = this.bySlot(this.champ);
    this.sound.music('overture', 0.2); this.sound.play('fanfare'); await this.hud.close();
    this.hud.title(v.name, v.from, this.shows ? `Show number ${this.shows + 1} tonight` : 'Worst in Show presents'); this.game.rest('The show is starting!');
    this.talk.prime([`venue.${v.i}`, 'show.open2', 'champion.back', 'previously', 'edition', this.prog[0]!.id + '.title', 'best', 'worst'], this.players);
    await this.clock.wait(1.4); await this.talk.say(`venue.${v.i}`, { now: true });
    if (this.recap.length > 1) {
      // everybody loves a story they were in
      this.hud.untitle(); const wrap = h('div.board', { style: 'z-index:40;background:none' }, h('h3.show', null, 'Previously, on Worst in Show'), h('div.recap', null, ...this.recap.map((q, i) => h('div.card', { style: `--c:${q.title.startsWith('Best') ? '#f5b52e' : '#8a3fd1'};--i:${i}` }, h('div.pic', null, pic(q.p.look ?? q.p.d, 320)), h('b', null, q.p.name), h('span', null, q.why)))));
      this.hud.root.append(wrap); this.recap.forEach((_, i) => this.sound.play('stamp', { delay: i * 0.55 }));
      try { await this.talk.say('previously', { now: true }); await this.clock.wait(3.2); } finally { wrap.remove(); this.recap = []; }
    }
    if (champ && this.shows) await this.talk.say('champion.back', { p: champ, now: true }); else await this.talk.say('show.open2', { now: true });
  }

  /** Title card, scenery, event, prizes, standings. */
  private async event(r: Round, no: string, final: boolean) {
    this.fillStage(); const g = this.game, all = this.players;
    for (const p of all) { p.gain = 0; p.late = false; }
    g.players = all.filter(p => this.here(p)); if (g.players.length < 2) g.players = [...all]; this.sound.room = this.people.length;
    g.result = null; g.onInput = null; g.botPlay = null; g.robotArt = null; g.rng = new Rng((this.opt.seed ?? Math.floor(Math.random() * 1e9)) + this.at * 77 + this.shows * 1009);
    const t0 = this.clock.now, before = new Map(all.map(p => [p, p.score])), ed = this.twist(r), rec = this.records[r.id];
    g.edition = ed?.id ?? ''; g.venue = this.venue().i; g.played = this.prog.slice(0, this.at).map(q => q.id); if (!final) g.traps = [];
    if (this.idea) { no += `, ${this.idea}’s idea`; this.idea = ''; }
    const ok = await this.part(r.id, async () => {
      this.current = r; this.startedAt = t0; this.hostNews();
      await this.hud.close(); this.world.strike(); this.hud.clear(); this.world.light(r.light ?? 'day'); this.world.crew.update(0.016);
      this.sound.hurry(1); this.sound.dip(1, 0.3); this.sound.music(r.music);
      this.hud.title(ed?.name ?? r.name, r.how, no, { twist: ed?.note, record: rec ? `Record tonight: ${rec.name}, ${rec.say}` : undefined }); this.sound.play('stamp'); g.rest(r.how, g.players, r.name); if (ed) this.sound.play('gasp', { delay: 1 });
      const shown = this.clock.now; await r.set?.(g); void this.talk.say(ed ? 'edition' : r.id + '.title', { now: true }).then(() => { const z = g.players.find(p => p.extra === 'walk' && !this.noted.has(p)); if (z) { this.noted.add(z); return this.talk.say('house.sleep', { p: z }); } }).catch(() => {});
      await this.clock.wait(Math.max(0.6, (ed ? 4 : 3.4) - (this.clock.now - shown))); await this.hud.open();
      await r.play(g);
      this.clock.abort(true); this.world.flushMoments(); this.world.slow = 1;
      const w = (g.result as Finish | null)?.worst, m = w && this.world.moments.get(w.p);
      if (m) await this.replay(m.p.name, this.world.startReplay(m));
    });
    this.clock.abort(true); this.hud.replay(null); this.hud.showJoin(true); this.current = null; g.onInput = null; g.botPlay = null; this.hud.timer(null); this.hud.prompt(null); this.sound.hurry(1); this.sound.dip(1, 0.3);
    const raw = g.result as Finish | null;
    this.history.push({ id: r.id, secs: Math.round(this.clock.now - t0), order: raw?.order.map(q => q.map(p => p.name)) ?? [] });
    if (!raw) { if (ok) this.errors.push(r.id + ': ended without a result'); return; }
    this.visits[r.id] = (this.visits[r.id] ?? 0) + 1; this.seen[r.id] = ++this.slot;
    const { f, staff } = this.honest(raw), news = this.measure(r, f);
    const undo = this.players.map(p => ({ p, gain: p.gain, prizes: p.prizes.length, wear: { ...p.wear } }));
    this.points(f, final); if (this.quitting) return;
    let sulk: Player | null = null; const moan = !final && !this.quick && !this.single && !this.objected && this.at >= 1 && f.order.length > 1;
    await this.part(r.id + ' verdict', async () => { sulk = await this.verdict(f, moan ? this.sulkers(f) : [], staff, news); });
    if (sulk) {
      this.objected = true; let won = false; await this.part('objection', async () => { won = this.people.length < 5 ? await duel(g, sulk!, f.order[0]![0]!) : await trial(g, sulk!); });
      this.clock.abort(true); g.onInput = null; this.world.canvas.style.transform = '';
      if (won) {
        for (const u of undo) { u.p.gain = u.gain; u.p.score = before.get(u.p) ?? 0; u.p.prizes.length = u.prizes; u.p.wear = u.wear; redress(u.p); }
        const was = f.order[0]![0]!, over: Finish = { ...f, order: [...f.order].reverse(), best: 'Won it on appeal', worst: { p: was, why: 'Had already won. Then this happened' } };
        this.points(over, final); await this.part(r.id + ' verdict again', async () => { await this.verdict(over, []); });
      }
    }
    if (!final && !this.quick && !this.quitting) {
      const next = this.at + 1, pick = !this.single && !this.opt.only.length && next < this.prog.length && this.at !== Math.ceil(this.prog.length / 2) - 1;
      if (pick) await this.part('choice', () => this.choice(next)); else await this.part(r.id + ' standings', () => this.standings(before));
    }
    for (const p of all) this.sendMe(p);
  }
  /** Did tonight's record fall, and who has beaten their own last go by the most? */
  private measure(r: Round, f: Finish): News {
    const m = f.marks, out: News = {}; if (!m) return out;
    const l = [...m.of].filter(([p, n]) => !isHouse(p) && Number.isFinite(n)).sort((a, b) => (m.less ? a[1] - b[1] : b[1] - a[1])); if (!l.length) return out;
    const [p, n] = l[0]!, old = this.records[r.id];
    if (!old || (m.less ? n < old.n : n > old.n)) { if (old) out.fell = { p, say: m.say(n), was: `${old.name === p.name ? 'their own' : old.name + '’s'} ${old.say}` }; this.records[r.id] = { name: p.name, n, say: m.say(n) }; }
    let top = 0.12; for (const [q, v] of l) { const last = q.marks[r.id]; q.marks[r.id] = v; if (last === undefined) continue; const k = ((v - last) * (m.less ? -1 : 1)) / Math.max(Math.abs(last), Math.abs(v), 1e-6); if (k > top) { top = k; out.better = { p: q, say: `${m.say(last)} last time, ${m.say(v)} now` }; } }
    return out;
  }
  /** House contestants may cross the line first, but the prizes go to people. */
  private honest(f: Finish): { f: Finish; staff: Player | null } {
    if (this.people.length < 2 || !f.order.some(q => q.some(isHouse))) return { f, staff: null };
    const order = f.order.map(q => q.filter(p => !isHouse(p))).filter(q => q.length), first = f.order[0]!; if (!order.length) return { f, staff: null };
    const last = order[order.length - 1]![0]!, worst = f.worst && isHouse(f.worst.p) ? (order.length > 1 ? { p: last, why: 'Worst of the contestants who are real' } : undefined) : f.worst;
    return { f: { ...f, order, worst }, staff: first.every(isHouse) ? first[0]! : null };
  }
  /** Whoever did worst, and might want to say something about it. */
  private sulkers(f: Finish): Player[] { const l = f.order.slice(1).flat().filter(p => p.bot ? this.opt.auto : p.on && !p.asleep); return l.slice(-(l.length > 8 ? 3 : l.length > 3 ? 2 : 1)); }

  /** Instead of a scoreboard: the person who needs it most decides what we play next. */
  private async choice(next: number) {
    const n = this.people.length, awake = this.players.filter(p => !p.bot && p.on && !p.asleep), who = [...(awake.length ? awake : this.rivals)].sort((a, b) => a.score - b.score || a.spot - b.spot)[0]; if (!who) return;
    const last = this.prog[next - 1]!, plan = this.prog[next]!, later = this.prog.slice(next + 1), out = new Set([...this.prog.slice(0, next), ...later, plan].map(r => r.id));
    const pool = this.rng.shuffle(ROUNDS.filter(r => n >= r.min && n <= r.max && !out.has(r.id) && !this.banned.includes(r.id))).sort((a, b) => (this.seen[a.id] ?? -1) - (this.seen[b.id] ?? -1) || (Number(a.mood === last.mood || a.thumb === last.thumb) - Number(b.mood === last.mood || b.thumb === last.thumb)));
    const fave = ROUNDS.find(r => r.id === this.fave && n >= r.min && n <= r.max && !out.has(r.id)), three = fave ? [plan, fave] : [plan]; for (const r of pool) if (three.length < 3 && !three.some(q => q.mood === r.mood)) three.push(r); for (const r of pool) if (three.length < 3 && !three.includes(r)) three.push(r);
    if (three.length < 2) return; who.spot++;
    const got = await choose(this.game, who, this.rng.shuffle(three), { twist: r => this.twist(r), again: fave?.id }); this.prog[next] = got.r; if (got.said) this.idea = who.name; if (fave) this.fave = ''; this.talk.prime([got.r.id + '.title', 'edition']);
  }

  /** One disaster, once more, slowly. */
  private async replay(name: string, step: (k: number) => void) {
    this.hud.prompt(null); this.hud.timer(null); this.hud.showJoin(false); this.hud.replay(name); this.game.rest('Watch this again', this.players); this.sound.dip(0.35, 0.2); this.sound.play('zap'); step(0);
    const secs = 3.6; let hit = false;
    await this.clock.loop((_, t) => { const k = t / secs; step(k); if (!hit && k > 0.42) { hit = true; this.sound.play('ooh', { rate: 0.72 }); this.sound.play('thud', { rate: 0.5, vol: 0.8 }); } return k >= 1; });
    this.sound.dip(1, 0.4);
  }

  /**
   * First place takes the lot, second three quarters, and so on down to a tenth. The Worst prize is glory and a little
   * something for the bruises: if it paid well, falling over on purpose would be the best plan.
   */
  private points(f: Finish, final: boolean) {
    const top = f.top ?? (final ? 2500 : 1000), n = f.order.reduce((s, q) => s + q.length, 0), round = (v: number) => Math.round(v / 10) * 10; let at = 0;
    for (const q of f.order) { const k = n > 2 ? (at - 1) / (n - 2) : 0.5, pts = at === 0 ? top : round(top * (0.75 - 0.65 * clamp(k))); for (const p of q) p.gain += pts; at += q.length; }
    if (f.worst) { f.worst.p.gain += round(top * (n <= 5 ? 0.2 : 0.1)); f.worst.p.prizes.push({ title: 'Worst in Show', why: f.worst.why }); f.worst.p.wear.plasters = Math.min(7, f.worst.p.wear.plasters + 1); redress(f.worst.p); }
    for (const p of f.order[0] ?? []) p.prizes.push({ title: 'Best in Show', why: f.best ?? '' });
    for (const p of this.players) p.score += p.gain;
    const lead = this.rivals.sort((a, b) => b.score - a.score)[0]; for (const p of this.players) { const c = p === lead && p.score > 0; if (c !== p.wear.crown) { p.wear.crown = c; redress(p); } }
  }

  /** Best and Worst get exactly the same honours. */
  private async verdict(f: Finish, sulkers: Player[], staff: Player | null = null, news: News = {}): Promise<Player | null> {
    const g = this.game, best = f.order[0] ?? [], b = best[0]; if (!b) return null;
    g.rest('The judges have decided', this.players); await this.hud.close();
    const card = (p: Player, title: string, why: string, colour: string, extra = 0) => h('div.card.prize', { style: `--c:${colour}` }, h('div.ribbon.show', null, title), h('div.pic', null, pic(p.look ?? p.d, 420)), h('b', null, extra > 0 ? `${p.name} and ${plural(extra, 'other')}` : p.name), h('span', null, why));
    // leave room underneath when more is coming, so that nothing jumps
    const tight = !!news.fell || sulkers.length > 0 || (f.order.flat().length <= 6 && !this.quick) || !!news.better, box = h('div.verdict' + (tight ? '.tight' : '')); this.hud.layer.replaceChildren(box); this.hud.untitle();
    const wrap = h('div.board' + (tight ? '.tight' : ''), { style: 'z-index:40;background:none' }, box); this.hud.root.append(wrap);
    try {
      this.sound.dip(0.35, 0.2); this.sound.play('roll'); if (staff) await this.talk.say(staff.extra === 'walk' ? 'house.asleep' : 'house.first', { p: staff, now: true }); else await this.clock.wait(0.9);
      box.append(card(b, 'Best in Show', f.best ?? 'The judges are unanimous', '#f5b52e', best.length - 1)); this.sound.play('stamp'); this.sound.play('win', { delay: 0.12 }); this.world.shake(0.4);
      g.fx(best, { f: '#f5b52e', m: 'BEST!', sub: 'Best in Show', s: 'win', v: [60, 40, 60, 40, 160], ms: 1800 }); await this.talk.say(best.length > 2 ? 'best.many' : 'best', { p: b, now: true }); await this.clock.wait(0.3);
      if (f.worst) { box.append(card(f.worst.p, 'Worst in Show', f.worst.why, '#8a3fd1')); this.sound.play('stamp'); this.sound.play('horn', { delay: 0.12 }); g.fx(f.worst.p, { f: '#8a3fd1', m: 'WORST!', sub: 'An equal honour', s: 'win', v: [200, 60, 200], ms: 1800 }); await this.talk.say('worst', { p: f.worst.p, now: true }); }
      this.sound.dip(1, 0.6);
      if (news.fell) { const { p, say, was } = news.fell; wrap.append(h('div.card.fell', null, h('b.show', null, 'A new record!'), `${p.name}: ${say}`, h('br'), h('small', null, `Better than ${was}`))); this.sound.play('zap'); this.sound.play('gasp', { delay: 0.2 }); this.world.shake(0.4); g.fx(p, { f: '#ffc61a', m: 'RECORD!', sub: say, s: 'win', v: [60, 30, 60, 30, 60, 30, 200], ms: 1800 }); await this.talk.say('record', { p, now: true }); }
      else {
        // in a small room nobody goes home empty handed, and in a big one whoever got better does not either
        const all = f.order.flat(), rest = all.filter(p => !best.includes(p) && p !== f.worst?.p), small = all.length <= 6 && !this.quick, tiny = (p: Player, t: string) => h('div.card.tiny', { style: `--c:${p.c}` }, pic(p.look ?? p.d, 120), h('div', null, h('b', null, p.name), h('span', null, t))), up = news.better && rest.includes(news.better.p) ? news.better : null;
        const l = (small ? rest : up ? [up.p] : []).map(p => { const i = all.indexOf(p); return tiny(p, p === up?.p ? (small ? 'Most Improved' : `Most Improved: ${up.say}`) : i === 1 ? 'Nearly Best in Show' : i === all.length - (f.worst ? 2 : 1) ? 'Nearly Worst in Show' : MIDDLING[(i + this.at) % MIDDLING.length]!); });
        if (l.length) { wrap.append(h('div.also', null, ...l)); this.sound.play('pop'); if (up) g.fx(up.p, { m: 'Most Improved!', s: 'chime', v: [40, 30, 40], ms: 1400 }); }
      }
      if (!sulkers.length) { await this.clock.wait(1.9); return null; }
      wrap.append(h('div.card.msg.any', null, 'Any objections?')); this.sound.play('bell'); return await anyObjections(g, sulkers, 4.2);
    } finally { wrap.remove(); this.hud.layer.replaceChildren(); this.sound.dip(1, 0.3); }
  }

  private async standings(before: Map<Player, number>) {
    const g = this.game, l = this.rivals.sort((a, b) => b.score - a.score);
    for (const p of l) { this.sendMe(p); g.pad(p, { k: 'wait', msg: `${ordinal(l.findIndex(q => q.score === p.score) + 1)} of ${l.length}`, sub: p.gain ? `+${p.gain.toLocaleString()} points` : 'No points. Character building.', boop: true }); }
    const was = [...l].sort((a, b) => (before.get(b) ?? 0) - (before.get(a) ?? 0)), climb = l.map(p => ({ p, n: was.indexOf(p) - l.indexOf(p) })).sort((a, b) => b.n - a.n)[0], lead = l[0]!, next = this.at + 1 < this.prog.length || !!this.single;
    const [key, p] = !next ? ['final.next'] as const : climb && climb.n >= 3 ? ['standings.climb', climb.p] as const : l[1] && lead.score > 0 && lead.score - l[1].score < lead.score * 0.06 ? ['standings.close'] as const : this.rng.chance(0.55) && lead.score > 0 ? ['standings.lead', lead] as const : ['standings'] as const;
    // whoever was Worst in Show tonight may spoil the final, while everybody else reads the scores
    const wrecks = next ? [] : l.filter(q => (q.bot || q.on) && q.prizes.some(z => z.title === 'Worst in Show')).slice(0, 6), traps: [Trap, string, string][] = [['goose', 'An angry goose', '#23994a'], ['jelly', 'A wobbly jelly', '#d31b8f'], ['piano', 'A falling piano', '#24305e']];
    if (wrecks.length) { g.pads({ k: 'pick', ask: 'Choose a trap for the final!', cols: 1, opts: traps.map(t => ({ t: t[1], c: t[2] })), change: true }, wrecks); g.fx(wrecks, { m: 'REVENGE!', sub: 'You were Worst. Now choose', v: [80, 40, 80], s: 'chime', ms: 1100 }); }
    this.clock.wait(1.6, true).then(() => this.talk.say(wrecks.length ? 'traps' : key, { p, now: true })).catch(() => {});
    await this.hud.board(l, { before, secs: next ? 2.6 : wrecks.length ? 5 : 3.4, sub: next ? undefined : wrecks.length ? `${list(wrecks.map(q => q.name))} may now ruin the final` : 'One event left, and it is worth a fortune', onStep: i => this.sound.ladder(i, 0.4) });
    g.traps = wrecks.map(q => ({ p: q, what: traps[q.choice]?.[0] ?? this.rng.pick(traps)[0] }));
  }

  /** Halfway through everybody may add to their masterpiece. */
  private async makeover() {
    const g = this.game, w = this.world, ps = this.players.filter(p => p.bot || p.on); g.players = ps;
    await this.hud.close(); w.strike(); this.hud.clear(); w.light('day'); green(w, { width: 24 }); w.look({ x: 0, y: 5.4, z: 21, lx: 0, ly: 2.5, lz: 0, fov: 30 }, 0);
    this.sound.music('draw'); this.hud.title('The Makeover', 'Add one thing to your contestant.', 'Half time'); void this.talk.say('makeover', { now: true }).catch(() => {});
    const per = ps.length > 16 ? 10 : ps.length > 8 ? 8 : 8, sc = ps.length > 16 ? 0.72 : ps.length > 8 ? 0.85 : 1.1;
    const stand = (p: Player, i: number) => { const r = Math.floor(i / per), c = i % per, n = Math.min(per, ps.length - r * per), u = w.puppet(p, p.look); u.scale = sc; u.place((c - (n - 1) / 2) * 2.5 * sc + (r % 2) * 0.8, 0, 3 - r * 2.3); u.mood = 'idle'; return u; };
    ps.forEach(stand); w.tagAll(ps, 30); await this.clock.wait(2.2); await this.hud.open();
    for (const p of ps) if (p.d) { p.d = { s: p.d.s.slice(0, 120), e: p.d.e }; }
    this.hud.prompt('Add one thing!', 'A hat. Wings. A bigger bottom.');
    const out = await g.draw({ who: ps.filter(p => p.extra !== 'walk'), ask: 'Add one thing!', sub: 'It changes how they perform', secs: 25, under: p => p.d ?? undefined, eyes: false, keep: false, done: 'Lovely!' });
    this.hud.prompt(null);
    for (const [p, d] of out) { p.d = cleanDoodle({ s: d.s, e: p.d?.e ?? d.e }); redress(p); }
    let i = 0; for (const p of ps) { const u = stand(p, i); w.bits.burst('puff', u.x, 1, u.z + 0.3, 10); u.punch(0.4); this.sound.ladder(i, 0.4); u.mood = 'cheer'; w.tag(u, p.name, { c: p.c }); await this.clock.wait(Math.min(0.14, 1.8 / ps.length)); i++; }
    void this.talk.say('makeover.done', { now: true }).catch(() => {}); await this.clock.wait(3.2);
  }

  /** Podium, trophies, and everybody gets something. */
  private async ceremony() {
    const g = this.game, w = this.world, l = [...this.players].sort((a, b) => b.score - a.score); g.players = this.players; const win = l[0]; if (!win) return;
    const wreck = [...this.players].sort((a, b) => b.prizes.filter(q => q.title === 'Worst in Show').length - a.prizes.filter(q => q.title === 'Worst in Show').length || b.wear.plasters - a.wear.plasters || a.score - b.score)[0]!;
    await this.hud.close(); w.strike(); this.hud.clear(); w.light('day'); green(w, { width: 24 }); this.sound.music('awards'); g.rest('And the winner is…', this.players);
    this.hud.title('Prize Giving', '', 'The moment of truth');
    const { slab, rosette, TINT, sign } = await import('./world/kit');
    const spots: [Player | undefined, number, number, string][] = [[l[1], -3.1, 1.3, '2'], [l[0], 0, 2.1, '1'], [l[2], 3.1, 0.8, '3']];
    const cheer: Puppet[] = [];
    for (const [p, x, y, n] of spots) { w.add(slab(2.7, y, 2, TINT.paper), x, 0, 0); w.add(rosette(n === '1' ? '#f5b52e' : n === '2' ? '#9fb0bd' : '#c07a45', n, 0.46), x, y * 0.56 + 0.1, 1.06); if (p) { const u = w.puppet(p, p.look); u.place(x, 16, 0); u.visible = false; } }
    const rest = l.slice(3); rest.forEach((p, i) => { const r = Math.floor(i / 9), c = i % 9, n = Math.min(9, rest.length - r * 9), side = c % 2 ? 1 : -1; const u = w.puppet(p, p.look); u.scale = 0.72; u.place(side * (6 + Math.floor(c / 2) * 1.5) * (n > 0 ? 1 : 1), 0, 1.5 - r * 1.9); u.face = -side; u.mood = 'idle'; cheer.push(u); });
    w.look({ x: 0, y: 4.6, z: 17, lx: 0, ly: 3, lz: 0, fov: 34 }, 0); await this.clock.wait(1.2); await this.hud.open(); w.look({ z: 15 }, 6);
    const land = async (p: Player | undefined, x: number, y: number, tier: 1 | 2 | 3) => { if (!p) return; const u = w.puppet(p); u.visible = true; u.mood = 'flail'; let v = 0; await this.clock.loop(dt => { v -= 34 * dt; u.y += v * dt; u.vy = v; if (u.y <= y) { u.y = y; u.vy = 0; return true; } }); void x; u.mood = 'cheer'; u.punch(-0.5); g.hit(u, tier, p.c); this.sound.play('land'); w.tag(u, p.name, { c: p.c, size: 1.2 }); };
    await land(l[2], 3.1, 0.8, 1); this.sound.play('clap'); await this.clock.wait(0.9); await land(l[1], -3.1, 1.3, 2); this.sound.play('clap'); await this.clock.wait(0.7);
    void this.talk.say('winner.wait', { now: true }).catch(() => {}); await g.hush(2); await land(win, 0, 2.1, 3); w.bits.confetti(); this.sound.play('fanfare'); this.sound.play('cheer'); w.punch(1.4); for (const u of cheer) u.mood = 'cheer';
    g.fx(win, { f: '#f5b52e', m: 'CHAMPION', sub: 'Best in Show', s: 'win', v: [100, 50, 100, 50, 300], ms: 4000 }); await this.talk.say('winner', { p: win, now: true }); await this.clock.wait(2.4);
    // the other top prize
    const cup = w.add(sign('Worst in Show', 4.6, 1.1, { bg: '#8a3fd1', colour: '#fffaf0', font: 'Abril, serif' }), 0, 6.6, 1.6); cup.scale.setScalar(0.01); let k = 0; void this.clock.loop(dt => { k = clamp(k + dt * 3); cup.scale.setScalar(k * (1 + Math.sin(k * Math.PI) * 0.2)); return k >= 1; }).catch(() => {});
    this.sound.play('horn'); const u = w.puppet(wreck); w.tag(u, wreck.name, { c: '#8a3fd1', size: 1.5 }); u.punch(0.5); g.fx(wreck, { f: '#8a3fd1', m: 'WORST IN SHOW', sub: 'The highest honour there is', s: 'win', v: [300], ms: 3500 });
    await this.talk.say('wreck', { p: wreck, now: true }); w.bits.burst('star', u.x, u.y + 1.4, u.z + 0.5, 50, { speed: 7 }); await this.clock.wait(2.2);
  }

  /** Straight into another show unless somebody objects. Resolves false to go back to the green. */
  private async encore(): Promise<boolean> {
    this.phase = 'end'; this.hostNews(true); this.quitting = false; if (this.opt.auto) { this.now = 'done'; await this.clock.wait(1).catch(() => {}); if (this.opt.only.length) { await new Promise(() => {}); } return true; }
    const one = this.single, v = this.venue(); let left = one ? 40 : this.people.length > 6 ? 25 : 16, stop = false, now = false;
    if (one) { this.game.rest('Again?', this.players, 'The host can play it again'); this.sound.music('lobby'); await this.hud.close(); this.hud.untitle(); this.hud.title(one.name, 'Same again?', 'By special request'); } else { this.sound.music('credits'); void this.talk.say('encore').catch(() => {}); }
    const label = h('b.show'), box = h('div.encore' + (one ? '.one' : ''), null, h('div.card.msg', null, one ? 'Back to the green in ' : `Next stop: ${v.name}, in `, label), h('button.go.small.on', { onclick: () => { now = true; } }, one ? 'Same again!' : 'Go now'), h('button.go.small.on.pale', { onclick: () => { stop = true; } }, 'Back to the green'));
    this.hud.root.append(box); this.go = () => { now = true; }; this.toLobby = () => { stop = true; };
    // the certificate has the phones to itself for a moment, then one question while the clock runs down
    const menu = one ? [] : this.tonight.map(id => ROUNDS.find(r => r.id === id)).filter((r): r is Round => !!r), voters = this.people; let asked = menu.length < 2, ran = 0; this.fave = '';
    await this.clock.loop(dt => { left -= dt; ran += dt; if (!asked && ran > 7) { asked = true; this.game.pads({ k: 'pick', ask: 'Which one again?', cols: 1, opts: menu.map(r => ({ t: r.name })), change: true }, voters); box.append(h('div.card.msg.vote', null, 'On your phone: which one again?')); } const t = String(Math.max(0, Math.ceil(left))); if (label.textContent !== t) { label.textContent = t; if (left < 5.5 && !one) this.sound.play('tick', { vol: 0.5 }); } return now || stop || left <= 0; }).catch(() => {});
    if (asked && menu.length > 1) { const n = menu.map((_, i) => voters.filter(p => p.choice === i && p.pad?.k === 'pick').length), top = Math.max(...n); if (top) { this.fave = this.rng.pick(menu.filter((_, i) => n[i] === top)).id; if (!stop) this.hud.toast(`${ROUNDS.find(r => r.id === this.fave)!.name} will be back!`, '#23994a', 3); } this.game.rest('Next show!', voters); this.keep(); }
    box.remove(); this.go = this.toLobby = null; if (one && this.single === one && !now) stop = true;
    return !stop;
  }
}
void bodyOf;
/** Mum, Theo and Ruth */
function list(l: string[]) { return l.length < 2 ? l.join('') : l.length > 4 ? `${l.slice(0, 3).join(', ')} and ${l.length - 3} others` : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`; }
