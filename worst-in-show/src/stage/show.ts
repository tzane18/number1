import { DOT, REGINALD } from '../content/cast';
import { ceremony, ceremonyLines } from './acts/ceremony';
import { lobby, lobbyLines } from './acts/lobby';
import { makeover } from './acts/makeover';
import { opening, openingLines } from './acts/opening';
import { choose } from './acts/choose';
import { SIGN } from './signs';
import { anyObjections, duel, trial } from './acts/objection';
import { addLines } from '../content/lines';
import { bodyOf } from '../shared/body';
import { cleanDoodle, inkBox, type Doodle } from '../shared/doodle';
import { NEAR } from '../shared/near';
import { cleanName, colourOf, COLOURS, PROTO, type FromPhone, type Me, type ToPhone } from '../shared/proto';
import { clamp, ordinal, plural, Rng } from '../shared/rng';
import type { Sound } from './audio/audio';
import { botDoodle, CAST, newBot, testerName } from './bots';
import { Skip, type Clock } from './clock';
import { Game, type Finish, type Round, type Trap } from './game';
import { Net } from './net';
import { blankPlayer, isHouse, redress, type Player } from './players';
import { FINALE, ROUNDS } from './programme';
import { Talk } from './talk';
import { h, pic, qrSvg, type Hud } from './ui/hud';
import { green } from './world/sets';
import type { World } from './world/world';

export interface Options {
  /** robots to add at once, for tests */ bots: number;
  /** start without anybody pressing anything */ auto: boolean;
  /** play only these events */ only: string[];
  /** where phones should go, when this page was opened as localhost */ host: string;
  code?: string; seed?: number; events: number;
  /** for tests: which edition is on, how far the evening has come, what the grand final has been given */ edition?: string; venue?: number; traps?: string[]; played?: string[];
  /** let house contestants fill the stage even in automated tests of single events */ fill?: boolean;
  /** for tests: difficulty and length from -1 to 1, and names of people who get a helping hand */ level?: number; length?: number; help?: string[];
}
/** Honours for the people in between. All of them are true. */
const MIDDLING = ['Most Adequate', 'Exactly in the Middle', 'Best at Not Being Worst', 'Completely Acceptable', 'Present Throughout'];
/** Every show is somewhere bigger than the last. */
const VENUES: [name: string, from: string][] = [['The Village Show', 'Live from the village hall'], ['The County Show', 'Live from a much bigger field'], ['The Nationals', 'Live on every channel, sadly'], ['The World Finals', 'Live from everywhere at once'], ['The Galactic Finals', 'Live from the moon']];
/** Things to shout about after an event, besides the two prizes. */
interface News { fell?: { p: Player; say: string; was: string }; better?: { p: Player; say: string } }
interface Best { name: string; n: number; say: string }
interface Save { v: 3; shows: number; champ?: number; visits: Record<string, number>; seen: Record<string, number>; slot: number; records: Record<string, Best>; fave?: string; banned?: string[]; host?: number; at: number; prog: string[]; players: { pid: string; slot: number; name: string; c: string; cn: string; d: Doodle | null; bot: boolean; score: number; wear: Player['wear']; prizes: Player['prizes']; medals?: Player['medals']; marks?: Player['marks']; fill?: boolean }[] }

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
  private current: Round | null = null; private startedAt = 0; /** still known while the prizes are handed out */ private lastOn: Round | null = null;
  /** somebody has already objected in this show */ private objected = false;
  /** sleepwalkers we have already made fun of */ private noted = new Set<Player>();
  /** slot of whoever won the last show */ private champ = -1;
  /** one event on its own, picked by the host */ private single: Round | null = null;
  /** events per show, when the host wants it shorter or longer */ private length = 0;
  /** events the host never wants to see again tonight */ private banned: string[] = [];
  /** the last show ended early because somebody said so */ private stopped = false;

  constructor(readonly clock: Clock, readonly world: World, readonly hud: Hud, readonly sound: Sound, readonly opt: Options) {
    this.rng = new Rng(opt.seed);
    this.talk = new Talk(clock, hud, sound, this.rng);
    this.game = new Game(clock, world, hud, sound, this.talk, this.rng, (to, m) => this.net.send(to, m), this.players);
    hud.mugs = { R: { name: 'Sir Reginald', d: REGINALD, c: '#f5b52e' }, D: { name: 'Dot', d: DOT, c: '#f3a5b5' } };
    hud.onTick = n => { sound.play(n % 2 ? 'tick' : 'tock', { vol: 0.7 }); };
    this.shows = opt.venue ?? 0;
    // the rule is also spoken, for those who cannot read yet and those whose glasses are on the other table
    for (const r of [...ROUNDS, FINALE]) { if (r.lines) addLines(r.lines); addLines({ [r.id + '.how']: [{ w: 'D', t: r.how }] }); for (const e of r.editions ?? []) addLines({ [`${r.id}.ed.${e.id}`]: [{ w: 'D', t: e.note }] }); }
    for (const l of [ceremonyLines, lobbyLines, openingLines]) addLines(l);
    this.net = new Net({
      ready: (code, here, save) => this.onReady(code, here, save), join: j => { const p = this.bySlot(j.slot); if (p) this.back(p); }, leave: s => this.onLeave(s),
      msg: (s, m) => this.onMsg(s, m), status: up => this.line(up), replaced: () => { this.clock.paused = true; sound.pause(true); hud.root.append(h('div.pause', null, h('b.show', null, 'Moved!'), 'The show is running on another screen now.')); },
    }, opt.code);
  }

  // ================================================================ people
  bySlot(s: number) { return this.players.find(p => p.slot === s); }
  private get humans() { return this.players.filter(p => !p.bot || p.extra === 'walk'); }
  /** here right now: the phone is on, or only just went off */
  private here(p: Player) { return !!p.bot || p.on || this.clock.now - p.offAt < 40; }
  /** real people who are playing. In automated games the test robots count as people */
  private get people() { return this.players.filter(p => !isHouse(p) && this.here(p)); }
  /** how many people an event has to be made for: whoever is alone plays the events for two, with the house creatures as rivals */
  private get heads() { return Math.max(2, this.people.length); }
  /** everybody who can win something: the house never does, unless you are here all alone */
  /** Everybody who counts, best first. A tie is always broken the same way, so that the crown, the medal and the podium agree. */
  private get table() { return this.rivals.sort((a, b) => b.score - a.score || a.slot - b.slot); }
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
  /**
   * With one person the house creatures are the whole competition, so they have to be worth beating: a little better at every
   * bigger venue, better still when somebody wins everything, and they look the other way on a bad evening.
   */
  private train() {
    const me = this.people.length === 1 ? this.people[0]! : null, n = (t: string) => me?.prizes.filter(q => q.title === t).length ?? 0;
    const up = me ? clamp(0.02 + 0.07 * Math.min(4, this.shows) + 0.06 * (n('Best in Show') - n('Worst in Show')), -0.12, 0.5) : 0;
    for (const p of this.players) if (isHouse(p)) { const b = p.bot!, o = (b.born ??= { skill: b.skill, speed: b.speed }); b.skill = Math.min(0.95, o.skill + up); b.speed = Math.min(1, o.speed + up * 0.6); }
  }
  /** the real owner of a sleepwalker is back */
  private wake(p: Player) { if (p.extra === 'walk') { p.bot = null; p.extra = undefined; } }
  get host() { return this.bySlot(this.hostSlot) ?? null; }

  private onReady(code: string, here: { slot: number; pid: string }[], save: string | null) {
    const base = this.opt.host || location.host, plain = /^(localhost|127\.|\d+\.\d+\.\d+\.\d+|.*:\d+$)/.test(base), url = ((location.protocol === 'https:' && !plain ? 'https://' : 'http://') + base + '/' + code).toUpperCase();
    if (!NEAR) this.hud.join(code, base, url); this.joinInfo = { code, base, url };
    if (!this.players.length && save && !this.opt.auto) { try { this.restore(JSON.parse(save) as Save); } catch { /* old format */ } }
    for (const p of this.players) if (!p.bot) { const on = here.some(x => x.slot === p.slot); if (p.on && !on) this.onLeave(p.slot); p.on = on; if (on) this.greet(p); }
    this.drawLobby(); this.electHost(); clearTimeout(this.adrift);
    if (this.marooned) { this.marooned = false; this.veil?.replaceChildren(h('b.show', null, 'Here we go!'), 'The phones can hear us again.'); setTimeout(() => this.pause(false), 1500); }
  }
  /** a timer for when the TV has no line, and whether the show is waiting because of it */ private adrift = 0; private marooned = false;
  /** A short wobble is nobody's business. After a few seconds without a line nobody can press anything any more, so the show waits, and carries on by itself. */
  private line(up: boolean) { if (up || this.phase === 'gate') return; this.hud.toast('The internet wobbled. Hold on.', '#ff7f1f', 2); this.search(4); }
  private search(secs: number) {
    clearTimeout(this.adrift);
    this.adrift = window.setTimeout(() => {
      if (this.clock.paused) return;
      this.pause(true, 'One moment!', 'Looking for the phones.'); this.marooned = true;
      void this.blame().then(t => { if (this.marooned && this.veil) this.veil.lastChild!.textContent = t; });
    }, secs * 1000);
  }
  /** The page itself comes from another place than the line to the phones. If that place still answers, it is not the Wi-Fi */
  private async blame() {
    const web = await fetch('/icon.svg?' + Date.now(), { cache: 'no-store' }).then(r => r.ok, () => false), wait = this.phase === 'lobby' ? 'As soon as it is back, the doors open.' : 'The show waits, and carries on by itself.';
    if (web) return 'The free server does not answer. If that lasts, today\u2019s allowance is used up: it starts afresh at midnight UTC. The host guide knows two ways around it.';
    return (/^(localhost$|[\d.]+$|\[)/.test(location.hostname) ? 'The server on this laptop has stopped. Start it again. ' : 'The laptop has lost the internet. ') + wait;
  }
  joinInfo = { code: '', base: '', url: '' };

  private back(p: Player) { this.wake(p); p.on = true; p.asleep = false; p.missed = 0; }
  /** when the host's phone went off, in real time: the evening may be on hold */ private hostGone = 0;
  /** seconds until somebody else gets the job. Longer during a pause: people put their phone away when they make tea */ patience = { show: 25, pause: 90 };
  private onLeave(slot: number) { const p = this.bySlot(slot); if (!p) return; if (slot === this.hostSlot) this.hostGone = performance.now(); p.on = false; p.offAt = this.clock.now; p.held = false; }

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
      if (old && !old.on && (!old.bot || old.extra === 'walk')) { const from = old.slot; old.slot = slot; if (this.hostSlot === from) this.hostSlot = slot; if (this.champ === from) this.champ = slot; this.net.forgetPhone(from); p = old; }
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
    this.back(p); if (NEAR && this.phase === 'lobby' && p.d) this.fillStage(); this.greet(p); this.drawLobby(); this.keep();
  }
  /** "You are in!" Also the moment to say that the commentator has never heard of a Xanthippe. */
  private welcome(p: Player) { const known = this.sound.knows(p.name); this.game.pad(p, { k: 'wait', msg: 'You are in!', sub: p.late ? 'You join at the next event.' : known ? (NEAR ? 'Tap your creature and look up!' : 'Tap your creature. Look at the TV!') : `The announcer cannot say “${p.name}”. Tap your ${NEAR ? 'little face' : 'face up there'} to try a nickname.`, boop: true }); }
  /** The TV lost time (it was asleep, or very busy): tell the phones, or they would run ahead of it. */
  slipped(ms: number) { this.net.send('*', { t: 'slip', ms: Math.round(ms) }); }
  /** Everything a phone needs after it connects. The phone ignores a pad it already has. */
  private greet(p: Player) { this.sendMe(p); this.sendHost(p); this.net.send(p.slot, { t: 'hold', on: this.clock.paused, b: this.clock.ms }); if (p.pad) this.net.send(p.slot, { t: 'pad', id: p.padId, pad: p.pad }); }
  private sendMe(p: Player) {
    if (p.bot) return; const order = [...new Set([...this.rivals, p])].sort((a, b) => b.score - a.score), old = this.told ? undefined : this.said.get(p), me: Me = { name: p.name, c: p.c, cn: p.cn, d: p.look ?? p.d, raw: p.look && p.look !== p.d ? p.d : undefined, score: p.score, rank: order.findIndex(q => q.score === p.score) + 1, of: order.length, host: p.slot === this.hostSlot };
    // a phone that comes back before the winner has been crowned hears what it knew before
    if (!old) this.said.set(p, me); this.net.send(p.slot, { t: 'me', me: old ? { ...old, host: me.host } : me });
  }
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
    const h0 = this.host; if (h0 && (h0.on || performance.now() - this.hostGone < 1000 * (this.clock.paused ? this.patience.pause : this.patience.show))) return;
    const n = this.humans.filter(p => p.on).sort((a, b) => a.slot - b.slot)[0]; if (!n || n === h0) return;
    this.hostSlot = n.slot; if (h0) { this.sendMe(h0); this.sendHost(h0); } this.crowned(n);
  }
  /** the new host needs the menu, and the button that ends a pause */
  private crowned(p: Player) { this.sendMe(p); if (this.clock.paused) this.net.send(p.slot, { t: 'hold', on: true, b: this.clock.ms }); this.sendHost(p); this.drawLobby(); }
  private sendHost(p: Player) {
    const me = p.slot === this.hostSlot, free = this.phase === 'lobby' || this.phase === 'end', robots = this.players.some(q => q.bot), heirs = me ? this.humans.filter(q => q !== p && q.on && !q.bot && q.name).map((q): [number, string] => [q.slot, q.name]) : [], pass = heirs.length ? ['pass'] : [];
    const can = !me ? [] : this.clock.paused ? ['resume'] : NEAR && free ? (this.phase === 'lobby' && !this.at ? ['short', 'long'] : []) : this.phase === 'lobby' ? ['start', 'short', 'long', 'one', 'bots', ...(robots ? ['nobots'] : []), ...pass] : this.phase === 'end' ? ['again', 'pause', 'one', 'lobby', ...pass] : ['pause', 'skip', ...(this.lastOn && this.lastOn !== FINALE ? ['ban'] : []), ...pass, 'end'];
    // on one phone these are the big buttons underneath, because there is no television with a button on it
    const go: [string, string][] = !NEAR || !me || this.clock.paused ? [] : this.phase === 'lobby' ? (this.at > 0 ? [['start', 'Carry on with the show!'], ['new', 'New show']] : [['start', 'Start the show!'], ['one', 'Just one event']]) : this.phase === 'end' ? [['again', this.single ? 'Same again!' : this.stopped ? 'Another show!' : `On to ${this.venue().name}!`], ...(this.single ? [['one', 'Another event'] as [string, string]] : []), ['lobby', 'Back to the green']] : [];
    const n = NEAR ? this.heads : Math.max(3, this.people.length); this.net.send(p.slot, { t: 'host', can, free, go: go.length ? go : undefined, note: me && this.phase === 'lobby' && !NEAR ? `${plural(this.people.length, 'player')} so far` : undefined, list: can.includes('one') || go.some(q => q[0] === 'one') ? [...ROUNDS, FINALE].filter(r => n >= r.min && n <= r.max).map(r => [r.id, r.name]) : undefined, heirs: heirs.length ? heirs : undefined });
  }
  private hostNews(all = false) { for (const p of this.players) if (!p.bot && p.on && (all || p.slot === this.hostSlot)) this.sendHost(p); }

  command(what: string) {
    const free = this.phase === 'lobby' || this.phase === 'end', one = what.startsWith('one:') && free ? [...ROUNDS, FINALE].find(r => r.id === what.slice(4)) : undefined;
    if (one) { this.single = one; this.go?.(); }
    else if ((what === 'start' || what === 'short' || what === 'long') && free) { this.single = null; this.length = what === 'short' ? 3 : what === 'long' ? 6 : 0; this.go?.(); }
    else if (what === 'new' && this.phase === 'lobby') { this.single = null; this.length = 0; this.at = 0; this.prog = []; this.go?.(); }
    else if (what === 'again') this.go?.();
    else if (what === 'lobby' && this.phase === 'end') this.toLobby?.();
    else if (what === 'pause' && (this.phase === 'show' || this.phase === 'end')) this.pause(true);
    else if (what === 'resume') this.pause(false);
    else if (what === 'skip' && this.phase === 'show') { this.clock.abort(); this.hud.toast(NEAR ? 'We shall never speak of it again.' : 'The host moves us along.', '#24305e', 2); }
    else if (what === 'ban' && this.phase === 'show') { const r = this.lastOn; if (!r || r === FINALE) return; if (!this.banned.includes(r.id)) this.banned.push(r.id); if (this.current) this.clock.abort(); this.hud.toast(`${r.name} has been put in the bin.`, '#24305e', 2.4); this.keep(); }
    else if (what === 'end' && this.phase === 'show') { this.quitting = true; this.clock.abort(); }
    else if (what.startsWith('to:')) {
      // the first one in is often the smallest one in, so the job can be handed on
      const q = this.bySlot(Number(what.slice(3))), old = this.host; if (!q || q.bot || !q.on || q === old) return;
      this.hostSlot = q.slot; if (old) { this.sendMe(old); this.sendHost(old); } this.crowned(q); this.hud.toast(`${q.name} is the host now.`, '#24305e', 2.4);
    }
    else if (what === 'bots' && this.players.length < 30) { this.addBot(true); this.sound.play('join'); this.hostNews(); }
    else if (what === 'nobots') { this.dropBots(); this.hostNews(); }
    else if (what === 'vol+' || what === 'vol-') { const v = this.sound.setVolume(this.sound.vol + (what === 'vol+' ? 0.12 : -0.12)); this.sound.play('ding'); this.hud.toast(`Volume ${Math.round(v * 100)}`, '#24305e', 1.2); }
  }
  private veil: HTMLElement | null = null;
  pause(on: boolean, big = 'Paused', small = NEAR ? 'Everybody is holding their breath.' : 'Put the kettle on. The host or the space bar carries on.') {
    if (on === this.clock.paused) return; if (!on) this.marooned = false;
    this.clock.paused = on; this.sound.pause(on); this.net.send('*', { t: 'hold', on, b: this.clock.ms });
    this.veil?.remove(); this.veil = null; if (on) { this.veil = h('div.pause', null, h('b.show', null, big), small); this.hud.root.append(this.veil); }
    this.hostNews();
  }

  // ================================================================ memory
  /** everything that has to survive a restart of the laptop. Thirty phones may say hello at once, and one letter is enough for that */
  private keep() { this.keeping ||= window.setTimeout(() => { this.keeping = 0; this.write(); }, 250); }
  private keeping = 0;
  /** the points of the event at `at` have been handed out, so a restart must not play it again */ private paid = false;
  /** a show that waits while one event is played on its own */ private aside: { at: number; prog: Round[] } | null = null;
  private write() { const s: Save = { v: 3, shows: this.shows, champ: this.champ, visits: this.visits, seen: this.seen, slot: this.slot, records: this.records, fave: this.fave, banned: this.banned, host: this.hostSlot, at: this.aside ? this.aside.at : this.at + (this.paid ? 1 : 0), prog: (this.aside ? this.aside.prog : this.prog).map(r => r.id), players: this.players.map(p => ({ pid: p.pid, slot: p.slot, name: p.name, c: p.c, cn: p.cn, d: p.d, bot: !!p.bot && p.extra !== 'walk', fill: p.extra === 'fill' || undefined, score: p.score, wear: p.wear, prizes: p.prizes, medals: p.medals, marks: p.marks })) }; this.net.save(JSON.stringify(s)); }
  private restore(s: Save) {
    if (s.v !== 3) return;
    this.shows = s.shows; this.champ = s.champ ?? -1; this.visits = s.visits; this.seen = s.seen; this.slot = s.slot; this.records = s.records; this.fave = s.fave ?? ''; this.banned = s.banned ?? []; this.hostSlot = s.host ?? -1; this.hostGone = performance.now(); this.at = s.at; this.prog = s.prog.map(id => ROUNDS.find(r => r.id === id)).filter((r): r is Round => !!r); if (this.prog.length !== s.prog.length) { this.at = 0; this.prog = []; }
    for (const q of s.players) { const p = blankPlayer(q.slot, q.pid); Object.assign(p, { name: q.name, c: q.c, cn: q.cn, d: q.d, score: q.score, wear: q.wear, prizes: q.prizes, medals: q.medals ?? { best: 0, worst: 0 }, marks: q.marks ?? {}, on: q.bot }); if (q.bot) p.bot = newBot(this.rng, true); if (q.fill) p.extra = 'fill'; redress(p); this.players.push(p); }
  }

  // ================================================================ the evening
  /** Called once per animation frame. */
  frame(dt: number) { if (this.host ? !this.host.on : this.humans.length) this.electHost(); if (dt > 0) { this.game.think(dt); this.watchdog(); } }
  private watchdog() { if (this.current && this.clock.now - this.startedAt > this.current.secs * 3 + 90) { this.errors.push('stuck: ' + this.current.id); console.error('stuck', this.current.id); this.current = null; this.clock.abort(); } }

  /** Run one part of the evening. A skip or a crash ends the part, never the evening. */
  private async part(name: string, fn: () => Promise<void>): Promise<boolean> {
    this.now = name;
    // nothing that was going on in the background outlives its scene, except the party after the podium
    try { await fn(); if (name !== 'ceremony') this.clock.abort(true); return true; } catch (e) { if (!(e instanceof Skip)) { this.errors.push(name + ': ' + String((e as Error)?.stack ?? e)); console.error(name, e); this.clock.abort(); this.hud.toast('Technical difficulties. Carry on!', '#ff7f1f'); } this.talk.hush(); return false; }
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
    if (!NEAR && this.lobbyEl?.dataset.url !== url) { this.lobbyEl?.remove(); this.lobbyEl = h('div.card.lobby', null, h('h1.logo', { html: 'Worst<i>IN</i>Show' }), h('div.qr', { html: qrSvg(url) }), h('div.url', null, 'Point your camera here, or go to', h('br'), h('b', null, base)), h('div.code', null, code || '····')); this.lobbyEl.dataset.url = url; this.hud.root.append(this.lobbyEl); }
    this.footEl?.remove();
    if (NEAR) { this.footEl = h('div.foot', null, h('div.card.msg', null, !this.people.some(p => p.d) ? 'The judges are waiting for you.' : this.at > 0 ? 'Your show has been waiting for you.' : 'You against the house!')); this.hud.root.append(this.footEl); this.hostNews(); return; }
    const msg = n === 0 ? 'Everybody grab a phone!' : h0 && this.humans.some(p => !p.d) ? `${this.humans.filter(p => !p.d).map(p => p.name).slice(0, 3).join(', ')} still drawing…` : h0 ? (this.at > 0 ? `${h0.name}, press Start to carry on where we were!` : `${plural(n, 'contestant')}. ${h0.name}, press Start on your phone!`) : `${plural(n, 'contestant')}`;
    this.footEl = h('div.foot', null, h('div.card.msg', null, msg), n ? h('button.go.small.on', { onclick: () => this.go?.() }, 'Start') : null); this.hud.root.append(this.footEl); this.hostNews();
  }

  private async lobby() {
    this.phase = 'lobby'; this.now = 'lobby'; this.single = null; this.hostNews(true);
    this.world.strike(); this.hud.clear(); this.hud.showJoin(false); this.hud.root.classList.add('green');
    const set = lobby(this.game); this.onDrawn = p => set.drawn(p); this.onGone = p => set.gone(p); this.onRename = () => set.renamed(); this.onBoop = p => set.tap(p); this.onNew = () => {};
    if (NEAR && this.people.some(p => p.d)) this.fillStage(); // whoever plays alone meets the rivals before the show
    this.drawLobby(); if (!this.joinInfo.code) this.search(5); await this.hud.open(); this.hud.untitle();
    const start = new Promise<void>(ok => { this.go = () => { if (NEAR ? this.people.some(p => p.d) : this.players.length) ok(); }; });
    for (const p of this.players) this.welcome(p);
    if (this.opt.auto) await this.clock.wait(this.quick ? 0.2 : 1.5).catch(() => {}); else await start;
    this.go = null; this.onRename = null; this.onDrawn = this.onNew = this.onGone = this.onBoop = null;
    this.phase = 'show'; this.hud.root.classList.remove('green'); this.lobbyEl?.remove(); this.footEl?.remove(); this.lobbyEl = this.footEl = null; this.hostNews(true);
    // everybody runs into the tent. A skip only shortens the run
    if (!this.quick && set.ready) await set.ready().catch(e => { if (!(e instanceof Skip)) console.error('lobby', e); });
  }

  // ---------------------------------------------------------------- one show
  /** Tonight's events: nothing repeats until everything has been seen, then whatever was on longest ago, and neighbours never feel alike. */
  private pickProgramme(n: number): Round[] {
    const count = this.heads;
    if (this.opt.only.length) return this.opt.only.map(id => [...ROUNDS, FINALE].find(r => r.id === id)).filter((r): r is Round => !!r);
    let fits = ROUNDS.filter(r => count >= r.min && count <= r.max && !this.banned.includes(r.id)); if (!fits.length) fits = ROUNDS.filter(r => r.max >= count);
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
  private twist(r: Round) { if (this.opt.edition) return r.editions?.find(e => e.id === this.opt.edition) ?? null; const n = this.visits[r.id] ?? 0, l = r.editions ?? []; return n && l.length ? l[(n - 1) % (l.length + 1)] ?? null : null; }

  private venue(n = this.shows) { const i = Math.min(n, VENUES.length - 1); return { i, name: VENUES[i]![0] + (n > i ? ` ${n - i + 1}` : ''), from: VENUES[i]![1] }; }

  private async performance() {
    this.clock.abort(true);
    const one = this.single, resume = !one && this.at > 0 && this.prog.length >= this.at, kept = this.aside = one ? { at: this.at, prog: this.prog } : null; this.paid = false;
    // a show that waits to be carried on keeps its points
    const purse = one && this.at > 0 ? this.players.map(p => ({ p, score: p.score, prizes: p.prizes, wear: { ...p.wear } })) : [];
    if (!resume) {
      this.at = 0; this.prog = one ? [one] : this.pickProgramme(this.length || this.opt.events); this.objected = false;
      const champ = this.bySlot(this.champ); for (const p of this.players) { p.score = 0; p.gain = 0; p.prizes = []; p.spot = 0; p.wear = { plasters: Math.max(0, p.wear.plasters - 1), crown: p === champ }; redress(p); }
      this.chose = []; this.darling = []; this.joked = false; for (const p of this.players) this.sendMe(p);
    }
    this.phase = 'show'; this.lastOn = null; this.hud.showJoin(true); this.fillStage(); this.hostNews(true);
    for (const p of this.players) p.late = false;
    if (one) { await this.event(one, 'By special request', false); this.at = kept!.at; this.prog = kept!.prog; this.aside = null; for (const u of purse) { u.p.score = u.score; u.p.prizes = u.prizes; u.p.wear = u.wear; redress(u.p); } this.keep(); return; }
    if (!resume && !this.quick) await this.part('opening', () => this.opening());
    const half = Math.ceil(this.prog.length / 2) - 1;
    for (; this.at < this.prog.length && !this.quitting; this.at++, this.paid = false) {
      const r = this.prog[this.at]!; this.keep();
      await this.event(r, `Event ${this.at + 1} of ${this.prog.length + 1}`, r === FINALE);
      if (this.opt.only.length === 0 && this.at === half && !this.quitting) await this.part('makeover', () => this.makeover());
    }
    if (!this.quitting && !this.quick) { this.keep(); await this.event(FINALE, 'The Grand Final: 2,500 points', true); }
    this.shows++; this.tonight = this.prog.slice(0, this.at).map(r => r.id).filter(id => !this.banned.includes(id));
    if (!this.quitting && !this.quick) {
      const l = this.table, flop = this.flop(); if (l[0]) { l[0].medals.best++; this.champ = l[0].slot; } if (flop) flop.medals.worst++; this.recap = this.remember(l[0], flop);
      // the books are closed: a laptop that restarts now must not play the final twice
      this.at = 0; this.prog = []; this.keep(); await this.part('ceremony', () => this.ceremony());
    }
    this.tell();
    this.at = 0; this.prog = []; this.keep();
  }
  /** The phones learn the final score when the TV says it, and not a moment before. */
  /** new rules of old events that Dot has already read out */
  private heard = new Set<string>();
  private told = true; private said = new Map<Player, Me>();
  private tell = () => { if (this.told) return; this.told = true; for (const p of this.players) this.sendMe(p); };
  /** who has already chosen an event in this show, and who won the last one: the next choice goes to somebody else */
  private chose: Player[] = []; private darling: Player[] = [];
  /** the house has already been laughed at in this show */
  private joked = false;
  /** The evening's most decorated disaster. */
  private flop(): Player | null { const n = (p: Player) => p.prizes.filter(q => q.title === 'Worst in Show').length; return this.rivals.sort((a, b) => n(b) - n(a) || a.score - b.score)[0] ?? null; }
  private tonight: string[] = [];
  /** Three sentences for "previously" at the start of the next show. */
  private remember(win: Player | undefined, flop: Player | null) {
    const out: { p: Player; title: string; why: string }[] = [], l = this.rng.shuffle(this.rivals), add = (who: (Player | null | undefined)[], title: string) => { for (const p of who) { const q = p?.prizes.filter(z => z.why && z.title === title).pop(); if (p && q && out.length < 3 && !out.some(o => o.p === p)) { out.push({ p, title: q.title, why: q.why }); return; } } };
    add([flop, ...l], 'Worst in Show'); add(l, 'Worst in Show'); add([win, ...l], 'Best in Show'); add(l, 'Best in Show'); return out;
  }

  private async opening() {
    const v = this.venue(), recap = this.recap; this.recap = [];
    this.talk.prime([`venue.${v.i}`, 'show.open2', 'champion.back', 'previously', 'edition', this.prog[0]!.id + '.title', this.prog[0]!.id + '.how', 'best', 'worst', ...Object.keys(openingLines)], this.players);
    await opening(this.game, v, this.shows, this.bySlot(this.champ), recap);
  }

  /** Title card, scenery, event, prizes, standings. */
  private async event(r: Round, no: string, final: boolean) {
    this.fillStage(); this.train(); const g = this.game, all = this.players;
    // the only person here has put the phone down, so the house does not play on by itself
    if (NEAR && !this.opt.auto && this.people[0]?.asleep) { const p = this.people[0]; p.asleep = false; p.missed = 0; this.pause(true, 'Hello?', 'The judges have noticed that nobody is here.'); }
    for (const p of all) { p.gain = 0; p.late = false; }
    g.players = all.filter(p => this.here(p)); if (g.players.length < 2) g.players = [...all]; this.sound.room = this.people.length;
    g.result = null; g.onInput = null; g.botPlay = null; g.robotArt = null; g.rng = new Rng((this.opt.seed ?? Math.floor(Math.random() * 1e9)) + this.at * 77 + this.shows * 1009);
    const t0 = this.clock.now, before = new Map(all.map(p => [p, p.score])), ed = this.twist(r), rec = this.records[r.id];
    g.level = this.opt.level ?? 0; g.length = this.opt.length ?? 0; if (this.opt.help?.length) for (const p of all) p.help = this.opt.help.includes('*') || this.opt.help.includes(p.name);
    g.edition = ed?.id ?? ''; g.venue = this.venue().i; g.played = this.prog.slice(0, this.at).map(q => q.id); if (!final) g.traps = []; else if (this.opt.traps?.length) g.traps = this.opt.traps.map((what, i) => ({ p: all[i % all.length]!, what: what as Trap })); if (this.opt.played?.length) g.played = this.opt.played;
    if (this.idea) { no += `, ${this.idea}’s idea`; this.idea = ''; }
    const ok = await this.part(r.id, async () => {
      this.current = this.lastOn = r; this.startedAt = t0; this.hostNews();
      await this.hud.close(); this.world.strike(); this.hud.clear(); this.world.light(r.light ?? 'day'); this.world.crew.update(0.016);
      this.sound.hurry(1); this.sound.dip(1, 0.3); this.sound.music(r.music);
      this.hud.title(ed?.name ?? r.name, r.how, no, { twist: ed?.note, record: rec ? `Record tonight: ${rec.name}, ${rec.say}` : undefined }); this.sound.play('stamp'); g.rest(r.how, g.players, r.name); if (ed) this.sound.play('gasp', { delay: 1 });
      const shown = this.clock.now; await r.set?.(g);
      // the first time an event is on, Dot also says the rule, and the card stays up until that is done
      const novel = !ed && !this.visits[r.id], fresh = !!ed && !this.heard.has(r.id + ed.id), rule = this.talk.say(ed ? 'edition' : r.id + '.title', { now: true }).then(() => (novel ? this.talk.say(r.id + '.how') : fresh ? this.talk.say(`${r.id}.ed.${ed.id}`) : undefined)).catch(() => {}); if (ed) this.heard.add(r.id + ed.id); void rule.then(() => { const z = g.players.find(p => p.extra === 'walk' && !this.noted.has(p)); if (z) { this.noted.add(z); return this.talk.say('house.sleep', { p: z }); } }).catch(() => {});
      await this.clock.wait(Math.max(0.6, (ed ? 4 : 3.4) - (this.clock.now - shown))); if (novel || fresh) await Promise.race([rule, this.clock.wait(4)]); this.hud.showJoin(false);
      // the event begins while the curtain is still moving: most of them put their people on the stage first, and nobody should see them pop up
      void this.hud.open().catch(() => {}); await r.play(g);
      this.clock.abort(true); this.world.flushMoments(); this.world.slow = 1;
      const w = (g.result as Finish | null)?.worst, m = w && this.world.moments.get(w.p);
      if (m) await this.replay(m.p.name, this.world.startReplay(m));
    });
    this.clock.abort(true); this.hud.replay(null); this.hud.showJoin(true); this.current = null; g.onInput = null; g.botPlay = null; this.hud.timer(null); this.hud.prompt(null); this.sound.hurry(1); this.sound.dip(1, 0.3);
    const raw = g.result as Finish | null;
    this.history.push({ id: r.id, secs: Math.round(this.clock.now - t0), order: raw?.order.map(q => q.map(p => p.name)) ?? [] });
    if (!raw) { this.hud.layer.replaceChildren(); if (ok) this.errors.push(r.id + ': ended without a result'); return; }
    this.visits[r.id] = (this.visits[r.id] ?? 0) + 1; this.seen[r.id] = ++this.slot;
    const { f, staff } = this.honest(raw), news = this.measure(r, f);
    const undo = this.players.map(p => ({ p, gain: p.gain, prizes: p.prizes.length, wear: { ...p.wear } }));
    this.points(f, final); this.paid = !this.single && !final; this.darling = f.order[0] ?? []; if (final) this.told = false; if (this.paid) this.keep(); if (this.quitting) return;
    let sulk: Player | null = null; const moan = !final && !this.quick && !this.single && !this.objected && this.at >= 1 && f.order.length > 1;
    await this.part(r.id + ' verdict', async () => { sulk = await this.verdict(f, moan ? this.sulkers(f) : [], staff, news); });
    if (sulk) {
      this.objected = true; let won = false; const two = this.people.length < 5; await this.part('objection', async () => { won = two ? await duel(g, sulk!, f.order[0]![0]!) : await trial(g, sulk!, `${f.order[0]!.length > 2 ? f.team ?? plural(f.order[0]!.length, 'person', 'people') : list(f.order[0]!.map(p => p.name))} won ${ed?.name ?? r.name}`); });
      this.clock.abort(true); g.onInput = null; this.world.canvas.style.transform = ''; this.hud.prompt(null); this.hud.timer(null); this.sound.dip(1, 0.3);
      if (won && !this.quitting) {
        for (const u of undo) { u.p.gain = u.gain; u.p.score = before.get(u.p) ?? 0; u.p.prizes.length = u.prizes; u.p.wear = u.wear; redress(u.p); }
        // two people settle it between the two of them. A whole jury turns the paper round for everybody
        const was = f.order[0]![0]!, me: Player = sulk, order = two ? f.order.map(q => q.map(p => (p === me ? was : p === was ? me : p))) : [[me], ...[...f.order].reverse().map(q => q.filter(p => p !== me)).filter(q => q.length)], over: Finish = { ...f, team: undefined, order, best: 'Won it on appeal', worst: { p: was, why: 'Had already won. Then this happened' } }; this.darling = order[0] ?? [];
        this.points(over, final); this.keep(); await this.part(r.id + ' verdict again', async () => { await this.verdict(over, [], null, {}, true); });
      }
    }
    if (!final && !this.quick && !this.quitting) {
      const next = this.at + 1, pick = !this.single && !this.opt.only.length && next < this.prog.length && this.at !== Math.ceil(this.prog.length / 2) - 1;
      if (pick) await this.part('choice', () => this.choice(next)); else await this.part(r.id + ' standings', () => this.standings(before));
    }
    if (!final) for (const p of all) this.sendMe(p);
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
    // the reasons were written for whoever really came first and last, so they only stand if that was a person
    const staff = first.every(isHouse) ? first[0]! : null, last = order[order.length - 1]![0]!, sad = f.worst && !isHouse(f.worst.p) && !(order.length > 1 && order[0]!.includes(f.worst.p)) ? f.worst : undefined;
    const worst = f.worst ? sad ?? (order.length > 1 ? { p: last, why: this.rng.pick(['Beaten by people who do not exist', 'Worst of everybody with a pulse', 'The staff send their sympathy']) } : undefined) : undefined;
    return { f: { ...f, order, worst, team: staff ? undefined : f.team, best: staff ? this.excuse(staff) : f.best }, staff };
  }
  private excuses = Math.floor(Math.random() * 5);
  /** why the best person here did not actually win. Never the same twice in a row */
  private excuse(s: Player) {
    const n = s.name; if (s.extra === 'walk') return `Only beaten by ${n}, who is asleep`;
    const l = [`Only beaten by ${n}, who lives here`, 'Best of everybody who is real', `${n} was better. ${n} is staff`, 'First among the living', `Second to ${n}, who does not count`]; return l[this.excuses++ % l.length]!;
  }
  /** Whoever did worst, and might want to say something about it. */
  private sulkers(f: Finish): Player[] { const l = f.order.slice(1).flat().filter(p => p.bot ? this.opt.auto : p.on && !p.asleep); return l.slice(-(l.length > 8 ? 3 : l.length > 3 ? 2 : 1)); }

  /** Instead of a scoreboard: the person who needs it most decides what we play next. */
  private async choice(next: number) {
    const n = this.heads, awake = this.players.filter(p => !p.bot && p.on && !p.asleep && !p.late), who = [...(awake.length ? awake : this.rivals)].sort((a, b) => Number(this.chose.includes(a)) - Number(this.chose.includes(b)) || Number(this.darling.includes(a)) - Number(this.darling.includes(b)) || a.score - b.score || a.spot - b.spot)[0]; if (!who) return; this.chose.push(who);
    const last = this.prog[next - 1]!, plan = this.prog[next]!, later = this.prog.slice(next + 1), out = new Set([...this.prog.slice(0, next), ...later, plan].map(r => r.id));
    const pool = this.rng.shuffle(ROUNDS.filter(r => n >= r.min && n <= r.max && !out.has(r.id) && !this.banned.includes(r.id))).sort((a, b) => (this.seen[a.id] ?? -1) - (this.seen[b.id] ?? -1) || (Number(a.mood === last.mood || a.thumb === last.thumb) - Number(b.mood === last.mood || b.thumb === last.thumb)));
    const fave = ROUNDS.find(r => r.id === this.fave && n >= r.min && n <= r.max && !out.has(r.id) && !this.banned.includes(r.id)), three = fave ? [plan, fave] : [plan]; for (const r of pool) if (three.length < 3 && !three.some(q => q.mood === r.mood)) three.push(r); for (const r of pool) if (three.length < 3 && !three.includes(r)) three.push(r);
    if (three.length < 2) return; who.spot++;
    const got = await choose(this.game, who, this.rng.shuffle(three), { twist: r => this.twist(r), again: fave?.id, low: this.rivals.every(p => p.score >= who.score) }); this.prog[next] = got.r; if (got.said) this.idea = who.name; if (fave) this.fave = ''; this.talk.prime([got.r.id + '.title', got.r.id + '.how', 'edition']);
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
    const lead = this.table[0]; for (const p of this.players) { const c = p === lead && p.score > 0; if (c !== p.wear.crown) { p.wear.crown = c; redress(p); } }
  }

  /** Best and Worst get exactly the same honours. `brief` when the room has just heard it once and only the names have changed. */
  private async verdict(f: Finish, sulkers: Player[], staff: Player | null = null, news: News = {}, brief = false): Promise<Player | null> {
    const g = this.game, best = f.order[0] ?? [], b = best[0]; if (!b) return null;
    g.rest(brief ? 'The judges changed their minds' : 'The judges have decided', this.players); await this.hud.close();
    const card = (p: Player, title: string, why: string, colour: string, extra = 0) => h('div.card.prize', { style: `--c:${colour}` }, h('div.ribbon.show', null, title), h('div.pic', null, pic(p.look ?? p.d, 420)), h('b', null, extra > 1 && f.team ? f.team : extra === 1 && best[1] ? `${p.name} and ${best[1].name}` : extra > 0 ? `${p.name} and ${plural(extra, 'other')}` : p.name), h('span', null, why));
    // leave room underneath when more is coming, so that nothing jumps
    const tight = !!news.fell || sulkers.length > 0 || (f.order.flat().length <= 6 && !this.quick) || !!news.better, box = h('div.verdict' + (tight && !brief ? '.tight' : '')); this.hud.layer.replaceChildren(box); this.hud.untitle();
    const wrap = h('div.board' + (tight && !brief ? '.tight' : ''), { style: 'z-index:40;background:none' }, box); this.hud.root.append(wrap);
    // roses and tomatoes: nobody sits through the prizes with idle thumbs
    const old = g.onInput; let next = 0; g.onInput = (p, i) => { if (p.pad?.k !== 'throw' || (i.w !== 'rose' && i.w !== 'tomato') || this.clock.now < next) return; next = this.clock.now + 0.13; this.hud.toss(box, i.w, Number(i.x) || 0, () => this.sound.play(i.w === 'rose' ? 'pop' : 'splat', { vol: 0.3, rate: 0.9 + (p.slot % 6) * 0.08 })); };
    const arm = () => g.pads({ k: 'throw', ask: 'Your opinion, please', things: ['rose', 'tomato'], note: 'Flick it at the TV', gap: Math.max(400, this.people.length * 60) }, this.players.filter(p => !p.late));
    try {
      if (brief) {
        box.append(card(b, 'Best in Show', f.best ?? '', '#f5b52e', best.length - 1)); if (f.worst) box.append(card(f.worst.p, 'Worst in Show', f.worst.why, '#8a3fd1')); this.sound.play('stamp'); this.sound.play('win', { delay: 0.12 }); this.sound.play('horn', { delay: 0.5 }); this.world.shake(0.5); arm();
        g.fx(best, { f: '#f5b52e', m: 'BEST!', sub: 'After all', s: 'win', v: [60, 40, 60, 40, 160], ms: 1600 }); if (f.worst) g.fx(f.worst.p, { f: '#8a3fd1', m: 'WORST!', sub: 'An equal honour', s: 'win', v: [200, 60, 200], ms: 1600 });
        await this.talk.say('best', { p: b, now: true }); await this.clock.wait(1.5); return null;
      }
      this.sound.dip(0.35, 0.2); this.sound.play('roll');
      // whoever works here is shown the door in front of everybody
      if (staff) { const c = card(staff, 'First', staff.extra === 'walk' ? 'Fast asleep. Does not count' : 'Works here. Does not count', '#8d8496'); box.append(c); this.sound.play('stamp', { vol: 0.6 }); if (this.joked) await this.clock.wait(0.9); else { this.joked = true; await this.talk.say(staff.extra === 'walk' ? 'house.asleep' : 'house.first', { p: staff, now: true }); } c.classList.add('fired'); this.sound.play('whoosh'); await this.clock.wait(0.3); c.remove(); } else await this.clock.wait(0.7);
      box.append(card(b, 'Best in Show', f.best ?? 'The judges are unanimous', '#f5b52e', best.length - 1)); this.sound.play('stamp'); this.sound.play('win', { delay: 0.12 }); this.world.shake(0.4);
      g.fx(best, { f: '#f5b52e', m: 'BEST!', sub: 'Best in Show', s: 'win', v: [60, 40, 60, 40, 160], ms: 1800 }); arm(); await this.talk.say(best.length > 2 ? 'best.many' : 'best', { p: b, now: true }); await this.clock.wait(0.2);
      if (f.worst) { box.append(card(f.worst.p, 'Worst in Show', f.worst.why, '#8a3fd1')); this.sound.play('stamp'); this.sound.play('horn', { delay: 0.12 }); g.fx(f.worst.p, { f: '#8a3fd1', m: 'WORST!', sub: 'An equal honour', s: 'win', v: [200, 60, 200], ms: 1800 }); await this.talk.say('worst', { p: f.worst.p, now: true }); }
      this.sound.dip(1, 0.6);
      if (news.fell) { const { p, say, was } = news.fell; wrap.append(h('div.card.fell', null, h('b.show', null, 'A new record!'), `${p.name}: ${say}`, h('br'), h('small', null, `Better than ${was}`))); this.sound.play('zap'); this.sound.play('gasp', { delay: 0.2 }); this.world.shake(0.4); g.fx(p, { f: '#ffc61a', m: 'RECORD!', sub: say, s: 'win', v: [60, 30, 60, 30, 60, 30, 200], ms: 1800 }); await this.talk.say('record', { p, now: true }); }
      else {
        // in a small room nobody goes home empty handed, and in a big one whoever got better does not either
        const all = f.order.flat(), rest = all.filter(p => !best.includes(p) && p !== f.worst?.p), small = all.length <= 6 && !this.quick, tiny = (p: Player, t: string) => h('div.card.tiny', { style: `--c:${p.c}` }, pic(p.look ?? p.d, 120), h('div', null, h('b', null, p.name), h('span', null, t))), up = news.better && rest.includes(news.better.p) ? news.better : null;
        // the lowest of those without a prize is never told to have been in the middle
        const low = rest.length > 1 ? rest[rest.length - 1] : rest[0] === all[all.length - 1] && all.length > 3 ? rest[0] : undefined;
        const l = (small ? rest : up ? [up.p] : []).map(p => { const i = all.indexOf(p); return tiny(p, p === up?.p ? (small ? 'Most Improved' : `Most Improved: ${up.say}`) : p === low ? 'Nearly Worst in Show' : i === 1 ? 'Nearly Best in Show' : MIDDLING[(i + this.at) % MIDDLING.length]!); });
        if (l.length) { wrap.append(h('div.also', null, ...l)); this.sound.play('pop'); if (up) g.fx(up.p, { m: 'Most Improved!', s: 'chime', v: [40, 30, 40], ms: 1400 }); }
      }
      if (!sulkers.length) { await this.clock.wait(1.7); return null; }
      wrap.append(h('div.card.msg.any', null, 'Any objections?')); this.sound.play('bell'); return await anyObjections(g, sulkers, 5);
    } finally { g.onInput = old; wrap.remove(); this.hud.layer.replaceChildren(); this.sound.dip(1, 0.3); }
  }

  private async standings(before: Map<Player, number>) {
    const g = this.game, l = this.table;
    for (const p of l) { this.sendMe(p); g.pad(p, { k: 'wait', msg: `${ordinal(l.findIndex(q => q.score === p.score) + 1)} of ${l.length}`, sub: p.gain ? `+${p.gain.toLocaleString()} points` : 'No points. Character building.', boop: true }); }
    const was = [...l].sort((a, b) => (before.get(b) ?? 0) - (before.get(a) ?? 0)), climb = l.map(p => ({ p, n: was.indexOf(p) - l.indexOf(p) })).sort((a, b) => b.n - a.n)[0], lead = l[0]!, next = this.at + 1 < this.prog.length || !!this.single;
    const [key, p] = !next ? ['final.next'] as const : climb && climb.n >= 3 ? ['standings.climb', climb.p] as const : l[1] && lead.score > 0 && lead.score - l[1].score < lead.score * 0.06 ? ['standings.close'] as const : this.rng.chance(0.55) && lead.score > 0 ? ['standings.lead', lead] as const : ['standings'] as const;
    // whoever was Worst in Show tonight may spoil the final, and so may whoever is last. In a small room that would leave one person out, so there everybody may
    const few = l.length <= 5 || this.people.length < 2, sad = (q: Player) => q.prizes.some(z => z.title === 'Worst in Show'), here = l.filter(q => q.bot || q.on), wrecks = next ? [] : few ? here : [...new Set([...here.slice(-1), ...here.filter(sad).slice(0, 5)])], traps: [Trap, string, string][] = [['goose', 'An angry goose', '#23994a'], ['jelly', 'A wobbly jelly', '#d31b8f'], ['piano', 'A falling piano', '#24305e']];
    if (wrecks.length) { g.pads({ k: 'pick', ask: 'Choose a trap for the final!', cols: 1, opts: traps.map(t => ({ t: t[1], c: t[2], e: SIGN[t[0]] })), change: true }, wrecks); for (const q of wrecks) g.fx(q, { m: 'REVENGE!', sub: !few && q === l[l.length - 1] ? 'You are last. Ruin it for them!' : sad(q) ? 'You were Worst. Now choose' : q === lead ? 'Before they get you' : 'Now it is your turn', v: [80, 40, 80], s: 'chime', ms: 1100 }); }
    this.clock.wait(1.6, true).then(() => this.talk.say(wrecks.length ? 'traps' : key, { p, now: true })).catch(() => {});
    try { await this.hud.board(l, { before: new Map(l.map(p => [p, before.get(p) ?? 0])), secs: next ? 2.6 : wrecks.length ? 5 : 3.4, sub: next ? undefined : wrecks.length ? `${few ? 'Everybody' : list(wrecks.map(q => q.name))} may now ruin the final` : 'One event left, and it is worth a fortune', onStep: i => this.sound.ladder(i, 0.4) }); }
    // whatever they chose stands, also when the host is in a hurry
    finally { g.traps = wrecks.map(q => ({ p: q, what: traps[q.choice]?.[0] ?? this.rng.pick(traps)[0] })); }
  }

  /** Halfway through everybody may add to their masterpiece. */
  private async makeover() { const g = this.game, ps = g.players = this.players.filter(p => p.bot || p.on); await makeover(g, ps, p => redress(p)); }

  /** Podium, trophies, and everybody gets something. */
  private async ceremony() { const all = this.rivals; if (all.length) { this.game.players = all; await ceremony(this.game, all, this.flop() ?? all[all.length - 1]!, this.tell); } }

  /** Straight into another show unless somebody objects. Resolves false to go back to the green. */
  private async encore(): Promise<boolean> {
    const ended = this.stopped = this.quitting; this.phase = 'end'; this.hostNews(true); this.quitting = false; if (this.opt.auto) { this.now = 'done'; await this.clock.wait(1).catch(() => {}); if (this.opt.only.length) { await new Promise(() => {}); } return true; }
    const one = this.single, v = this.venue(); let left = one ? 40 : 28, stop = false, now = false;
    if (one) { this.game.rest('Again?', this.players, NEAR ? 'You could do better. Probably' : 'The host can play it again'); this.sound.music('lobby'); await this.hud.close(); this.hud.untitle(); this.hud.title(one.name, 'Same again?', 'By special request'); }
    else if (ended) { this.game.rest('That was the show!', this.players, 'Thank you and good night'); this.sound.music('lobby'); await this.hud.close(); this.hud.untitle(); this.hud.title('That is all, folks!', 'Thank you and good night', NEAR ? 'Stopped by popular demand' : 'By order of the host'); }
    else { this.sound.music('credits'); void this.talk.say('encore').catch(() => {}); }
    // on one phone the buttons are underneath, and nobody is hurried away from their certificate
    if (NEAR) { this.go = () => { now = true; }; this.toLobby = () => { stop = true; }; await this.clock.loop(() => now || stop).catch(() => {}); this.go = this.toLobby = null; return now; }
    const label = h('b.show'), words = h('span', null, one || ended ? 'Back to the green in ' : `Next stop: ${v.name}, in `), box = h('div.encore' + (one || ended ? '.one' : ''), null, h('div.card.msg', null, words, label), h('button.go.small.on', { onclick: () => { now = true; } }, one ? 'Same again!' : ended ? 'Another show!' : 'Go now'), h('button.go.small.on.pale', { onclick: () => { stop = true; } }, 'Back to the green'));
    this.hud.root.append(box); this.go = () => { now = true; }; this.toLobby = () => { stop = true; };
    // the certificate has the phones to itself for a moment, then one question while the clock runs down
    const menu = one || ended ? [] : this.tonight.map(id => ROUNDS.find(r => r.id === id)).filter((r): r is Round => !!r), voters = this.people; let asked = menu.length < 2; this.fave = '';
    await this.clock.loop(dt => { left -= dt; if (!asked && left < 12) { asked = true; this.game.pads({ k: 'pick', ask: 'Which one again?', cols: 1, opts: menu.map(r => ({ t: r.name, e: SIGN[r.id] })), change: true }, voters); words.textContent = 'On your phones: which one again? '; void this.talk.say('again.vote').catch(() => {}); } const t = String(Math.max(0, Math.ceil(left))); if (label.textContent !== t) { label.textContent = t; if (left < 5.5 && !one && !ended) this.sound.play('tick', { vol: 0.5 }); } return now || stop || left <= 0; }).catch(() => {});
    if (asked && menu.length > 1) { const n = menu.map((_, i) => voters.filter(p => p.choice === i && p.pad?.k === 'pick').length), top = Math.max(...n); if (top) { this.fave = this.rng.pick(menu.filter((_, i) => n[i] === top)).id; if (!stop) this.hud.toast(`${ROUNDS.find(r => r.id === this.fave)!.name} will be back!`, '#23994a', 3); } this.game.rest('Next show!', voters); this.keep(); }
    box.remove(); this.go = this.toLobby = null; if ((ended || (one && this.single === one)) && !now) stop = true;
    return !stop;
  }
}
void bodyOf;
/** Mum, Theo and Ruth */
function list(l: string[]) { return l.length < 2 ? l.join('') : l.length > 4 ? `${l.slice(0, 3).join(', ')} and ${l.length - 3} others` : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`; }
