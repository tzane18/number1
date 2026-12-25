import { DOT, REGINALD } from '../content/cast';
import { ceremony, ceremonyLines } from './acts/ceremony';
import { lobby, lobbyLines } from './acts/lobby';
import { makeover } from './acts/makeover';
import { opening, openingLines } from './acts/opening';
import { pastRides } from './acts/_opening_rides';
import { choose } from './acts/choose';
import { Wall } from './acts/wall';
import { SIGN } from './signs';
import { anyObjections, duel, trial } from './acts/objection';
import { addLines } from '../content/lines';
import { bodyOf } from '../shared/body';
import { cleanDoodle, inkBox, type Doodle } from '../shared/doodle';
import { ALONE, NEAR } from '../shared/near';
import { dice, STEADY, TICK } from '../shared/steady';
import { cleanName, colourOf, COLOURS, PROTO, type FromPhone, type Me, type ToPhone } from '../shared/proto';
import { qrSvg } from '../shared/qr';
import { clamp, hash, ordinal, plural, Rng } from '../shared/rng';
import { settings, type PanelInfo } from '../shared/panel';
import { mendRules, minutes, USUAL, type GameCard, type Rules } from '../shared/rules';
import type { Sound } from './audio/audio';
import { STARS, starOf } from '../content/stars';
import { botDoodle, CAST, newBot, testerName } from './bots';
import { Print, type Heard } from './beat';
import { Skip, type Clock } from './clock';
import { Game, type Edition, type Finish, type Round, type Trap } from './game';
import { Net } from './net';
import { blankPlayer, isHouse, redress, type Player } from './players';
import { FINALS, gameOf, GAMES, keepFinals, pastFinals, ROUNDS } from './programme';
import { Talk } from './talk';
import { h, pic, type Hud } from './ui/hud';
import { green } from './world/sets';
import type { World } from './world/world';

export interface Options {
  /** robots to add at once, for tests */ bots: number; /** they come as ready made characters, beginning with this one */ stars?: number;
  /** start without anybody pressing anything */ auto: boolean;
  /** play only these events */ only: string[];
  /** where phones should go, when this page was opened as localhost */ host: string;
  code?: string; seed?: number; events: number;
  /** for tests: which edition is on, how far the evening has come, what the grand final has been given */ edition?: string; venue?: number; traps?: string[]; played?: string[]; /** and which one that is */ finale?: string; /** the picture stays with the first contestant, as on a phone of one's own */ own?: boolean;
  /** let house contestants fill the stage even in automated tests of single events */ fill?: boolean;
  /** where everything goes that comes from outside, in a show that runs on several phones */ hear?: (h: Heard) => void;
  /** Several phones agree on where the show is before every scene. Takes this phone's idea of it and answers with the one that counts. */ agree?: (text: string) => Promise<string>;
  /** Between two shows nobody keeps step. The others hear of it here. */ rest?: () => void;
  /** a phone wants to see the show, or has gone */ look?: (slot: number, k: number, i: number) => void; gone?: (slot: number) => void;
  /** This phone only shows what another one runs. Answers when the next scene is in place, with whether it is one in which nobody keeps step. */ next?: () => Promise<boolean>;
  /** for tests: what the host has chosen, and names of people who get a helping hand */ rules?: Partial<Rules>; help?: string[];
}
/** The parts of an evening, in the order in which they come. Nothing means that the show is over. */
export type Scene = 'lobby' | 'opening' | 'event' | 'final' | 'prizes' | 'end' | '';
/** what `snap` writes, read back */
type Snap = { scene: Scene; quit: boolean; phase: Show['phase']; code: string; n: number; now: number; on: boolean; idle: number; dice: number; rng: number; time: number; shows: number; champ: number; visits: Record<string, number>; seen: Record<string, number>; slot: number; records: Record<string, Best>; fave: string; banned: string[]; rules: Rules; forms: Record<string, number>; won: Record<string, Won>; host: number; given: boolean; leads: number; gone: number; at: number; prog: string[]; aside: { at: number; prog: string[] } | null; purse: { p: number; score: number; prizes: Player['prizes']; wear: Player['wear'] }[]; paid: boolean; single?: string; length: number; wish: { r: string; ed?: string } | null; form: string; half: number; finale?: string; promised?: string; objected: boolean; noted: number[]; stopped: boolean; last?: string; idea: string; recap: { p: number; title: string; why: string }[]; heard: string[]; told: boolean; chose: number[]; darling: number[]; joked: boolean; tonight: string[]; excuses: number; game: ReturnType<Game['pack']> & { traps: { p: number; what: Trap }[] }; talk: ReturnType<Talk['pack']>; players: Player[] };
/** Honours for the people in between. All of them are true. */
/** what everybody is asked while the host chooses the next game */
const WISH = 'What do you want to play?';
const MIDDLING = ['Most Adequate', 'Exactly in the Middle', 'Best at Not Being Worst', 'Completely Acceptable', 'Present Throughout'];
/** Every show is somewhere bigger than the last. */
const VENUES: [name: string, from: string][] = [['The Village Show', 'Live from the village hall'], ['The County Show', 'Live from a much bigger field'], ['The Nationals', 'Live on every channel, sadly'], ['The World Finals', 'Live from everywhere at once'], ['The Galactic Finals', 'Live from the moon']];
/** Things to shout about after an event, besides the two prizes. */
interface News { fell?: { p: Player; say: string; was: string }; better?: { p: Player; say: string } }
interface Best { name: string; n: number; say: string }
interface Save { v: 3; /** how often it has changed hands, right after the version: Net looks for it */ gen?: number; shows: number; champ?: number; visits: Record<string, number>; seen: Record<string, number>; slot: number; records: Record<string, Best>; fave?: string; banned?: string[]; rules?: Partial<Rules>; forms?: Record<string, number>; won?: Record<string, Won>; memory?: Record<string, object>; host?: number; given?: boolean; finale?: string; /** the ending that the host has chosen */ vow?: string; at: number; prog: string[]; players: { pid: string; slot: number; name: string; c: string; cn: string; d: Doodle | null; bot: boolean; score: number; wear: Player['wear']; prizes: Player['prizes']; medals?: Player['medals']; marks?: Player['marks']; fill?: boolean; help?: boolean }[] }
/** who won a game last, and how many people shared it */
interface Won { name: string; c: string; more: number }
/** what every phone works out for itself about a player */
const OWN = new Set(['look', 'body', 'voice', 'art']);
/** games in which the band is not decoration */
const BAND = new Set(['chairs', 'prance']);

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
  private hostSlot = -1; /** somebody has handed the job on */ private given = false; private go: (() => void) | null = null; private toLobby: (() => void) | null = null; private quitting = false;
  private current: Round | null = null; private startedAt = 0; /** still known while the prizes are handed out */ private lastOn: Round | null = null;
  /** somebody has already objected in this show */ private objected = false;
  /** sleepwalkers we have already made fun of */ private noted = new Set<Player>();
  /** slot of whoever won the last show */ private champ = -1;
  /** one event on its own, picked by the host */ private single: Round | null = null;
  /** games in this one show, when it is not what the settings say */ private length = 0;
  /** everything the host can choose */ rules: Rules;
  /** how often every edition has been on: "derby.fog", and "derby." for the plain game */ private forms: Record<string, number> = {};
  /** who won each game last */ private won: Record<string, Won> = {};
  /** the game somebody has asked for, and in which edition, where '' is the plain one */ private wish: { r: Round; ed?: string } | null = null;
  /** the edition that was on last */ private form = '';
  /** how this show will end. Nobody is told before the card comes down */ private finale: Round | null = null; /** unless the host has chosen it */ private promised: Round | null = null;
  /** the event after which everybody gets their pencils back */ private half = 0;
  /** events the host never wants to see again tonight */ private banned: string[] = [];
  /** the last show ended early because somebody said so */ private stopped = false;

  constructor(readonly clock: Clock, readonly world: World, readonly hud: Hud, readonly sound: Sound, readonly opt: Options) {
    this.rng = new Rng(opt.seed);
    this.talk = new Talk(clock, hud, sound, this.rng);
    this.game = new Game(clock, world, hud, sound, this.talk, this.rng, (to, m) => this.net.send(to, m), this.players);
    hud.mugs = { R: { name: 'Sir Reginald', d: REGINALD, c: '#f5b52e' }, D: { name: 'Dot', d: DOT, c: '#f3a5b5' } };
    hud.onTick = n => { sound.play(n % 2 ? 'tick' : 'tock', { vol: 0.7 }); };
    this.shows = opt.venue ?? 0; this.rules = this.usual(); this.tune();
    // the rule is also spoken, for those who cannot read yet and those whose glasses are on the other table
    for (const r of GAMES) { if (r.lines) addLines(r.lines); addLines({ [r.id + '.how']: [{ w: 'D', t: r.how }] }); for (const e of r.editions ?? []) addLines({ [`${r.id}.ed.${e.id}`]: [{ w: 'D', t: e.note }] }); }
    for (const l of [ceremonyLines, lobbyLines, openingLines]) addLines(l);
    const hear = (h: Heard) => this.outside(h);
    this.net = new Net({
      ready: (code, here, save) => hear(['ready', code, here, save]), join: j => hear(['join', j]), leave: s => { this.opt.gone?.(s); hear(['leave', s]); },
      // what time it is needs an answer at once, and changes nothing
      msg: (s, m) => {
        if (m.t === 'clk') { if (typeof m.a === 'number') this.net.send(s, { t: 'clk', a: m.a, b: this.clock.live }); return; }
        if (m.t === 'look') { if (Number.isInteger(m.k) && Number.isInteger(m.i) && m.i >= 0) this.opt.look?.(s, m.k, m.i); return; }
        // somebody has typed the code into the page for people with a television in front of them
        if (m.t === 'hi' && !m.pic && NEAR?.many) this.net.send(s, { t: 'phones' });
        // or the other way round
        if (m.t === 'hi' && m.pic && !NEAR) this.net.send(s, { t: 'tv' });
        // a page that has been open since before the last update does not know the newest buttons
        else if (m.t === 'hi' && !NEAR && !m.mind) this.renew(s, m.v);
        if (m.t === 'v') { this.modern.add(s); return; }
        hear(['msg', s, m]);
      }, status: up => this.line(up), replaced: () => { this.clock.paused = true; sound.pause(true); hud.root.append(h('div.pause', null, h('b.show', null, 'Moved!'), 'The show is running on another screen now.')); },
    }, opt.code);
  }

  /** phones that have been told to open their page afresh: once is enough, or it would never end if they keep getting the old one */ private renewed = new Set<number>();
  /** phones whose page is as new as this one */ private modern = new Set<number>();
  /** The very first pages do not understand `renew`. They are sent to the page for people without a television, and that one sends them back here. */
  private renew(slot: number, v: number) { if (v >= PROTO) { this.modern.add(slot); return; } if (this.renewed.has(slot)) return; this.renewed.add(slot); this.net.send(slot, v < 2 ? { t: 'phones' } : { t: 'renew', v: PROTO }); }
  /** Whoever was here before this page was opened may not have heard of the last update. Pages that know this question answer it. */
  private roll(slots: number[]) { slots = slots.filter(s => !this.modern.has(s)); if (NEAR || !slots.length) return; for (const s of slots) this.net.send(s, { t: 'renew', v: PROTO }); setTimeout(() => { for (const s of slots) if (!this.modern.has(s) && !this.bySlot(s)?.mind) this.renew(s, 1); }, 4000); }
  /** Whatever comes from outside goes through one door. In a show on several phones it is written down on the way, and happens everywhere at the same step. */
  private outside(h: Heard) { if (this.opt.hear) this.opt.hear(h); else this.hear(h); }
  hear(h: Heard) {
    if (h[0] === 'ready') this.onReady(h[1], h[2], h[3]); else if (h[0] === 'join') { const p = this.bySlot(h[1].slot); if (p) this.back(p); } else if (h[0] === 'leave') this.onLeave(h[1]); else if (h[0] === 'msg') this.onMsg(h[1], h[2]);
    else if (h[0] === 'do') this.command(h[1]); else if (h[0] === 'hold') this.hold(h[1], h[2], h[3]); else this.idle += h[1];
    if (STEADY && this.clock.paused) this.frame(0);
  }
  /** seconds spent waiting in a pause, which the clock does not count */ private idle = 0;
  /** real time in ms, as far as a show on several phones can know it */
  private get real() { return STEADY ? (this.clock.now + this.idle) * 1000 : performance.now(); }
  /** Where everybody is, in one number. Two phones with the same number show the same thing. `parts` learns which part of it is what. */
  print(parts: Record<string, unknown> = {}): number {
    parts.scene = this.scene; parts.on = this.now; const all = new Print(), add = (name: string, f: Print) => { parts[name] = f.h; all.num(f.h); }, c = this.world.shot;
    add('time', new Print().num(this.clock.n).num(this.clock.now).text(this.now)); add('dice', new Print().num(dice.at)); add('rng', new Print().num(this.rng.s)); add('game', new Print().num(this.game.rng.s));
    const ps = new Print(); for (const p of this.players) ps.num(p.slot).num(p.score).num(p.gain).num(p.padId).num(p.choice).num(p.heldAt).num(p.spot).num(p.held ? 1 : 0).num(p.bot?.t ?? 0); add('players', ps);
    const us = new Print(); for (const u of this.world.crew.puppets) us.num(u.x).num(u.y).num(u.z).num(u.spin).num(u.scale).num(u.vx).num(u.vy).num(u.w).num(u.visible ? 1 : 0); add('puppets', us);
    add('camera', new Print().num(c.x).num(c.y).num(c.z).num(c.fov)); return all.h;
  }

  // ================================================================ people
  bySlot(s: number) { return this.players.find(p => p.slot === s); }
  private get humans() { return this.players.filter(p => !p.bot || p.extra === 'walk'); }
  /** here right now: the phone is on, or only just went off */
  private here(p: Player) { return !!p.bot || p.on || this.clock.now - p.offAt < 40; }
  /** A character stays with whoever has been here since this page was opened, even while their phone is asleep. There are enough of them for everybody */
  private holds(p: Player) { return this.here(p) || p.offAt > 0; }
  /** real people who are playing. In automated games the test robots count as people */
  private get people() { return this.players.filter(p => !isHouse(p) && this.here(p)); }
  /** how many people an event has to be made for: whoever is alone plays the events for two, with the house creatures as rivals */
  private get heads() { return Math.max(2, this.people.length); }
  /** how many there are on the stage, together with the creatures of the house. The robots of a test get no company */
  private get cast() { const n = this.people.length; return this.quick && !this.opt.fill ? this.players.length : Math.max(n, this.rules.house > 1 ? 10 : this.rules.house < 1 ? 3 : n < 5 ? 6 : 0); }
  /** the special editions of a game that make sense with so many */
  private kinds(r: Round) { return (r.editions ?? []).filter(e => this.cast >= (e.min ?? 0)); }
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
    const want = this.cast - n; let have = this.players.filter(isHouse).length;
    for (const p of [...this.players].reverse()) if (have > want && isHouse(p) && p.extra) { have--; if (p.extra === 'walk') this.wake(p); else { this.players.splice(this.players.indexOf(p), 1); this.onGone?.(p); } }
    for (const p of this.players) if (have < want && !p.bot && !this.here(p) && p.d && !(p.d.n && this.people.some(q => q.d?.n === p.d!.n))) { p.bot = newBot(this.rng, true); p.extra = 'walk'; have++; }
    while (have < want) { this.addBot(true).extra = 'fill'; have++; }
  }
  /**
   * With one person the house creatures are the whole competition, so they have to be worth beating: a little better at every
   * bigger venue, better still when somebody wins everything, and they look the other way on a bad evening.
   */
  private train() {
    const me = this.people.length === 1 ? this.people[0]! : null, n = (t: string) => me?.prizes.filter(q => q.title === t).length ?? 0;
    const up = (me ? clamp(0.02 + 0.07 * Math.min(4, this.shows) + 0.06 * (n('Best in Show') - n('Worst in Show')), -0.12, 0.5) : 0) + (this.rules.lvl < 0 ? -0.18 : this.rules.lvl > 0 ? 0.22 : 0);
    for (const p of this.players) if (isHouse(p)) { const b = p.bot!, o = (b.born ??= { skill: b.skill, speed: b.speed }); b.skill = clamp(o.skill + up, 0.04, 0.95); b.speed = clamp(o.speed + up * 0.6, 0.08, 1); }
  }
  /** the real owner of a sleepwalker is back */
  private wake(p: Player) { if (p.extra === 'walk') { p.bot = null; p.extra = undefined; } }
  get host() { return this.bySlot(this.hostSlot) ?? null; }
  /** whose phone runs the show, when there is no television. The job of the host may have gone to somebody else */
  get leader() { return (this.leads < 0 ? this.host : this.bySlot(this.leads)) ?? null; }
  private leads = -1;

  private onReady(code: string, here: { slot: number; pid: string }[], save: string | null) {
    const base = this.opt.host || location.host, plain = /^(localhost|127\.|\d+\.\d+\.\d+\.\d+|.*:\d+$)/.test(base), url = ((location.protocol === 'https:' && !plain ? 'https://' : 'http://') + base + '/' + code).toUpperCase();
    if (!NEAR) this.hud.join(code, base, url); this.joinInfo = { code, base, url };
    if (!this.players.length && save && !this.opt.auto) { try { this.restore(JSON.parse(save) as Save); } catch { /* old format */ } }
    // everybody who ran this show before has to see at once that it has changed hands
    if (this.net.gen) this.write();
    for (const p of this.players) if (!p.bot) { const on = here.some(x => x.slot === p.slot); if (p.on && !on) this.onLeave(p.slot); p.on = on; if (on) this.greet(p); }
    this.roll(here.map(x => x.slot)); this.drawLobby(); this.electHost(); clearTimeout(this.adrift);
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
    return (/^(localhost$|[\d.]+$|\[)/.test(location.hostname) ? 'The server on this laptop has stopped. Start it again. ' : NEAR ? 'This phone has lost the internet. ' : 'The laptop has lost the internet. ') + wait;
  }
  joinInfo = { code: '', base: '', url: '' };

  private back(p: Player) { this.wake(p); p.on = true; p.asleep = false; p.missed = p.quiet = 0; }
  /** when the host's phone went off, in real time: the evening may be on hold */ private hostGone = 0;
  /** seconds until somebody else gets the job. Longer during a pause: people put their phone away when they make tea */ patience = { show: 25, pause: 90 };
  private onLeave(slot: number) { const p = this.bySlot(slot); if (!p) return; if (slot === this.hostSlot) this.hostGone = this.real; p.on = false; p.offAt = this.clock.now; p.held = false; this.minds(p, false); }

  private onMsg(slot: number, m: FromPhone) {
    const p = this.bySlot(slot);
    if (m.t === 'hi') { this.onHi(slot, p, m); return; }
    if (!p) return;
    if (m.t === 'in') { if (m.i && typeof m.i === 'object') this.game.receive(p, m.id, m.i); }
    else if (m.t === 'boop') { p.asleep = false; p.quiet = 0; this.onBoop?.(p); }
    else if (m.t === 'mind') this.minds(p, !!m.on);
    else if (m.t === 'help') { p.help = !!m.on; this.sendMe(p); this.keep(); this.sendRules(); }
    else if (m.t === 'host' && p.slot === this.hostSlot) this.command(String(m.do));
    if (m.t === 'in' && this.wall && p.pad?.k === 'pick' && p.pad.ask === WISH && p.choice >= 0) this.fancy(p);
  }
  /** Somebody is choosing who they are, or knows it now. The others see whom they are waiting for. */
  private minds(p: Player, on: boolean) { if (!!p.mind === on) return; p.mind = on || undefined; this.drawLobby(); }
  private onHi(slot: number, p: Player | undefined, m: Extract<FromPhone, { t: 'hi' }>) {
    if (m.lead) this.leads = slot;
    if (!p && typeof m.was === 'number') {
      const old = this.bySlot(m.was);
      if (old && !old.on && (!old.bot || old.extra === 'walk')) { const from = old.slot; old.slot = slot; if (this.hostSlot === from) this.hostSlot = slot; if (this.champ === from) this.champ = slot; this.net.forgetPhone(from); p = old; }
    }
    const name = cleanName(m.n); let d = m.d ? cleanDoodle(m.d) : null;
    // two of the same on stage, and nobody would know which one to shout at. Whoever was quicker keeps it
    const quick = d?.n && d.n !== p?.d?.n ? this.humans.find(q => q !== p && q.d?.n === d!.n && this.holds(q)) : undefined; if (quick) d = null;
    if (!p) {
      if (!name) { this.net.send(slot, { t: 'ask', who: this.humans.filter(q => !q.on).slice(0, 12).map(q => ({ slot: q.slot, name: q.name, c: q.c, d: q.d })) }); return; }
      let id = 'p' + slot; while (this.players.some(q => q.pid === id)) id += '+';
      p = blankPlayer(slot, id); this.dressUp(p, name); this.players.push(p);
      p.late = this.phase === 'show'; this.onNew?.(p);
      this.sound.play('join'); if (this.phase === 'show') this.hud.toast(`${p.name} has arrived!`, p.c);
      if (this.phase === 'lobby') void this.talk.say('join', { p });
      this.sendMe(p); this.welcome(p);
      this.electHost();
    } else if (name && name !== p.name) { p.name = this.unique(name, p); this.onRename?.(); if (this.phase === 'lobby') this.welcome(p); }
    if (d && inkBox(d)) { const first = !p.d; if (first || JSON.stringify(d) !== JSON.stringify(p.d)) { p.d = d; redress(p); this.onDrawn?.(p, first); this.taken(); } }
    if (quick) this.taken(p, quick.name); p.mind = m.mind ? true : undefined;
    // a page that has just been opened, and does not know its name yet, shows neither the games nor the settings
    if (p.slot === this.hostSlot && !name) { this.browsing = this.setting = false; this.shutWall(); }
    // whoever runs the show is in charge of it, however slowly they type
    if (m.lead && !this.given && this.hostSlot !== slot) { const old = this.host; this.hostSlot = slot; if (old) { this.sendMe(old); this.sendHost(old); } this.crowned(p); }
    this.back(p); if (ALONE && this.phase === 'lobby' && p.d) this.fillStage(); this.greet(p); this.drawLobby(); this.poll(); this.keep();
  }
  private shelf = '[]';
  /** Which of the ready made characters are gone, and to whom. */
  private taken(to?: Player, late?: string) {
    if (ALONE) return; const by = this.humans.filter(q => q.d?.n && this.holds(q)).map((q): [string, string, number] => [q.d!.n!, q.name, q.slot]); const key = JSON.stringify(by); if (to ? by.length : key !== this.shelf) this.net.send(to ? to.slot : '*', { t: 'taken', by, late }); if (!to) this.shelf = key;
  }
  /** "You are in!" Also the moment to say that the commentator has never heard of a Xanthippe. */
  private welcome(p: Player) { const known = this.sound.knows(p.name); this.game.pad(p, { k: 'wait', msg: 'You are in!', sub: p.late ? 'You join at the next event.' : known ? (NEAR ? 'Tap your creature and look up!' : 'Tap your creature. Look at the TV!') : `The announcer cannot say “${p.name}”. Tap your ${NEAR ? 'little face' : 'face up there'} to try a nickname or another spelling.`, boop: true }); }
  /** The TV lost time (it was asleep, or very busy): tell the phones, or they would run ahead of it. */
  slipped(ms: number) { this.net.send('*', { t: 'slip', ms: Math.round(ms) }); }
  /** Everything a phone needs after it connects. The phone ignores a pad it already has. */
  private greet(p: Player) { this.taken(p); this.sendMe(p); this.sendHost(p); this.net.send(p.slot, { t: 'hold', on: this.clock.paused, b: this.clock.ms }); if (p.pad) this.net.send(p.slot, { t: 'pad', id: p.padId, pad: p.pad.k === 'draw' && p.pad.dress && p.draft ? { ...p.pad, start: p.draft } : p.pad }); /* a page that was thrown away finds the hat where it was */ }
  private sendMe(p: Player) {
    if (p.bot) return; const order = [...new Set([...this.rivals, p])].sort((a, b) => b.score - a.score), old = this.told ? undefined : this.said.get(p), me: Me = { name: p.name, c: p.c, cn: p.cn, d: p.look ?? p.d, raw: p.look && p.look !== p.d ? p.d : undefined, score: p.score, rank: order.findIndex(q => q.score === p.score) + 1, of: order.length, host: p.slot === this.hostSlot, help: p.help || undefined };
    // a phone that comes back before the winner has been crowned hears what it knew before
    if (!old) this.said.set(p, me); this.net.send(p.slot, { t: 'me', me: old ? { ...old, host: me.host, help: me.help } : me });
  }
  private unique(name: string, me?: Player) { let n = name, k = 2; while (this.players.some(q => q !== me && q.name.toLowerCase() === n.toLowerCase())) n = name.slice(0, 13) + ' ' + k++; return n; }
  private dressUp(p: Player, name: string) { p.name = this.unique(name, p); let i = 0; const taken = new Set(this.players.map(q => q.c)); while (i < COLOURS.length - 1 && taken.has(COLOURS[i]![1])) i++; const [cn, c] = colourOf(i < COLOURS.length - 1 || !taken.has(COLOURS[i]![1]) ? i : this.players.length); p.c = c; p.cn = cn; }

  addBot(npc: boolean): Player {
    let slot = 100; while (this.bySlot(slot)) slot++;
    const p = blankPlayer(slot, 'bot' + slot), n = this.players.filter(q => q.bot).length;
    p.bot = newBot(this.rng, npc);
    const cast = CAST.filter(c => !this.players.some(q => q.name === c.name));
    if (npc && cast.length) { const c = this.rng.pick(cast); this.dressUp(p, c.name); p.d = botDoodle(new Rng(c.d + 5), c.d); } else { this.dressUp(p, testerName(n)); p.d = this.opt.stars === undefined ? botDoodle(this.rng) : starOf(STARS[(this.opt.stars + n) % STARS.length]!.id); }
    redress(p); this.players.push(p); p.late = this.phase === 'show' && !!this.current; this.onNew?.(p); this.onDrawn?.(p, true); this.drawLobby(); return p;
  }
  dropBots() { for (const p of this.players.filter(q => q.bot && q.extra !== 'walk')) { this.players.splice(this.players.indexOf(p), 1); this.onGone?.(p); } this.drawLobby(); }

  private electHost() {
    const h0 = this.host; if (h0 && (h0.on || this.real - this.hostGone < 1000 * (this.clock.paused ? this.patience.pause : this.patience.show))) return;
    const n = this.humans.filter(p => p.on).sort((a, b) => a.slot - b.slot)[0]; if (!n || n === h0) return;
    this.hostSlot = n.slot; if (h0) { this.sendMe(h0); this.sendHost(h0); } this.crowned(n);
  }
  /** the new host needs the menu, and the button that ends a pause */
  private crowned(p: Player) { this.browsing = this.setting = false; this.shutWall(); this.wall?.draw(this.cards()); this.poll(); this.sendMe(p); if (this.clock.paused) this.net.send(p.slot, { t: 'hold', on: true, b: this.clock.ms }); this.sendHost(p); this.drawLobby(); }
  private sendHost(p: Player) {
    const me = p.slot === this.hostSlot, free = this.phase === 'lobby' || this.phase === 'end', robots = this.players.some(q => q.bot), heirs = me ? this.humans.filter(q => q !== p && q.on && !q.bot && q.name).map((q): [number, string] => [q.slot, q.name]) : [], pass = heirs.length ? ['pass'] : [];
    const show = this.phase === 'show', can = !me ? [] : this.clock.paused ? ['resume', ...(show ? ['menu', 'rules'] : [])] : ALONE && free ? ['rules'] : this.phase === 'lobby' ? ['rules', 'bots', ...(robots ? ['nobots'] : []), ...pass] : this.phase === 'end' ? ['rules', 'pause', ...pass] : ['pause', 'skip', 'menu', ...(this.lastOn && !this.lastOn.final ? ['ban'] : []), 'rules', ...pass, 'end'];
    // the big buttons underneath, so that nobody needs a mouse, or has to know what a gear is for
    const ready = this.players.filter(q => !isHouse(q) && q.d && !q.mind && this.here(q)).length, menu: [string, string] = ['menu', 'Pick a game'], green: [string, string] = ['lobby', 'Back to the start'];
    const more: [string, string][] = NEAR?.many ? [['invite', ready > 1 ? 'Invite more people' : 'Invite the others']] : [], start: [string, string] = ['start', ALONE || !ready || (NEAR && ready < 2) ? 'Start the show!' : `Start with ${plural(ready, 'player')}!`];
    const go: [string, string][] = !me || !free || this.clock.paused ? [] : this.phase === 'lobby' ? (this.at > 0 ? [['start', 'Carry on with the show!'], menu, ['new', 'New show']] : ready > 1 ? [start, ...more, menu] : [...more, start, menu]) : this.single ? [menu, ['again', 'Same again!'], green] : [['again', this.wish ? `Next: ${this.wish.r.name}!` : this.stopped ? 'Another show!' : `On to ${this.venue().name}!`], menu, green];
    this.net.send(p.slot, { t: 'host', can, free, go: go.length ? go : undefined, note: me && this.phase === 'lobby' ? this.plan() : undefined, heirs: heirs.length ? heirs : undefined });
  }
  private hostNews(all = false) { for (const p of this.players) if (!p.bot && p.on && (all || p.slot === this.hostSlot)) this.sendHost(p); }

  /** "4 games and the grand final, about 12 minutes" */
  private plan() { return this.at > 0 ? `${plural(Math.max(0, this.prog.length - this.at), 'game')} and the grand final to go` : `${plural(this.some, 'game')} and ${this.promised?.name ?? 'the grand final'}, about ${minutes({ ...this.rules, n: this.some })} minutes`; }
  /** a show has as many games as somebody has asked for, unless most of them are struck out */
  private get some() { const n = this.heads, l = ROUNDS.filter(r => n >= r.min && n <= r.max), left = l.filter(r => !this.banned.includes(r.id)); return Math.min(this.rules.n, left.length || l.length || this.rules.n); }

  /** Whatever the host does, on the phone or at the laptop, comes through here. */
  command(what: string) {
    for (const p of this.players) p.quiet = 0; // somebody is there
    const free = this.phase === 'lobby' || this.phase === 'end', [verb, id = '', more] = what.split(':');
    if (verb === 'one' || verb === 'next') this.ask(id, more, verb === 'one' && free);
    else if ((what === 'start' || what === 'short' || what === 'long') && free) { this.single = null; this.length = what === 'short' ? 3 : what === 'long' ? 6 : 0; this.go?.(); }
    else if (what === 'new' && this.phase === 'lobby') { this.single = null; this.length = 0; this.at = 0; this.prog = []; this.go?.(); }
    else if (what === 'again' && free) { if (this.single) this.wish = { r: this.single, ed: this.form }; this.go?.(); }
    else if (what === 'lobby' && this.phase === 'end') this.toLobby?.();
    else if (what === 'menu') { this.browsing = true; if (free && !ALONE) this.openWall(); this.sendGames(); }
    else if (what === 'menu-') { this.browsing = false; this.shutWall(); }
    else if (what === 'rules') { this.setting = true; this.sendRules(); }
    else if (what === 'rules-') this.setting = false;
    else if (verb === 'set') { const r = mendRules({ [id]: Number(more) }, this.rules); if (r[id as keyof Rules] !== this.rules[id as keyof Rules]) { this.rules = r; this.tune(id); this.keep(); } this.sendRules(); }
    else if (what === 'usual') { const { n, house } = this.rules; this.rules = this.usual(); if (house !== this.rules.house) this.tune('house'); this.tune(n === this.rules.n ? '' : 'n'); this.keep(); this.sendRules(); }
    else if (verb === 'help') { const p = this.bySlot(Number(id)); if (p) { p.help = !p.help; this.sendMe(p); this.keep(); } this.sendRules(); }
    else if (verb === 'bin') { const r = gameOf(id); if (r) { this.banned = this.banned.includes(id) ? this.banned.filter(q => q !== id) : [...this.banned, id]; if (this.banned.includes(id)) this.swap(r); this.keep(); } this.sendGames(); }
    else if (verb === 'last') { const r = this.games.find(q => q.id === id && q.final); if (r && this.pledge) { this.finale = this.promised = r; this.hud.toast(`${this.phase === 'end' ? 'The next show' : 'Tonight'} ends with ${r.name}!`, '#23994a', 2.6); this.sound.play('ding'); this.hostNews(); this.keep(); } this.sendGames(); }
    else if (what === 'pause' && (this.phase === 'show' || this.phase === 'end')) this.hold(true);
    else if (what === 'resume') this.hold(false);
    else if (what === 'skip' && this.phase === 'show') { this.clock.abort(); this.hud.toast(ALONE ? 'We shall never speak of it again.' : 'The host moves us along.', '#24305e', 2); }
    else if (what === 'ban' && this.phase === 'show') { const r = this.lastOn; if (!r || r.final) return; if (!this.banned.includes(r.id)) this.banned.push(r.id); if (this.current) this.clock.abort(); this.hud.toast(`${r.name} has been put in the bin.`, '#24305e', 2.4); this.keep(); }
    else if (what === 'end' && this.phase === 'show') { this.quitting = true; this.wish = null; this.clock.abort(); }
    else if (verb === 'to') {
      // the first one in is often the smallest one in, so the job can be handed on
      const q = this.bySlot(Number(id)), old = this.host; if (!q || q.bot || !q.on || q === old) return;
      this.hostSlot = q.slot; this.given = true; if (old) { this.sendMe(old); this.sendHost(old); } this.crowned(q); this.hud.toast(`${q.name} is the host now.`, '#24305e', 2.4);
    }
    else if (what === 'bots' && this.players.length < 30) { this.addBot(true); this.sound.play('join'); this.hostNews(); }
    else if (what === 'nobots') { this.dropBots(); this.hostNews(); }
    else if ((what === 'vol+' || what === 'vol-') && !this.opt.next) { const v = this.sound.setVolume(this.sound.vol + (what === 'vol+' ? 0.12 : -0.12)); this.sound.play('ding'); this.hud.toast(`Volume ${Math.round(v * 100)}`, '#24305e', 1.2); }
  }

  // ---------------------------------------------------------------- what the host has chosen
  private usual(): Rules { return mendRules(this.opt.rules, { ...USUAL, n: this.opt.events }); }
  /** the host's phone shows the settings, or the games, right now */ private setting = false; private browsing = false;
  /** Put the rules to work. Most of them are read when they are needed, and the rest live in the sound, the picture and the commentary box. */
  private tune(what = '') {
    const r = this.rules; this.mix(); this.talk.chat = r.chat; this.talk.caps = !!r.caps; this.world.calm = !!r.calm; if (!this.opt.next) this.world.pin(r.pic); this.hud.root.classList.toggle('calm', !!r.calm);
    if (what === 'n') this.replan();
    if (what === 'house' && this.phase === 'lobby' && ALONE && this.people.some(p => p.d)) this.fillStage();
    if (what) this.sound.play('pop'); this.drawLobby();
  }
  private mix(r = this.current) { this.sound.setMix(r && BAND.has(r.id) ? Math.max(1, this.rules.music) : this.rules.music, this.rules.fx); }
  /** The number of games changed while a show is on, or waits: what has been played stays, and the rest is planned again. */
  private replan() {
    if (this.aside || !this.prog.length || this.opt.only.length) return; const had = this.prog.slice(0, this.used);
    const ids = new Set(had.map(r => r.id)), rest = this.prog.slice(had.length), new_ = this.pickProgramme(this.rules.n).filter(r => !ids.has(r.id) && !rest.includes(r));
    this.prog = [...had, ...[...rest, ...new_].slice(0, Math.max(0, this.rules.n - had.length))]; if (had.length <= this.half) this.half = Math.max(had.length - 1, Math.ceil(this.prog.length / 2) - 1);
  }
  /** Somebody does not want to see this game again, but it is still planned for this show: another one takes its place. */
  private swap(r: Round) {
    if (r.final) { if (r === this.promised) { this.promised = null; this.hostNews(); } if (r === this.finale && this.phase === 'show' && this.lastOn !== r) this.finale = this.pickFinale(); return; }
    const l = this.aside?.prog ?? this.prog, k = l.indexOf(r, this.aside ? this.aside.at : this.used); if (k < 0 || this.opt.only.length) return;
    const q = this.rng.shuffle(this.games.filter(q => !q.final && !l.includes(q) && !this.banned.includes(q.id))).sort((a, b) => (this.seen[a.id] ?? -1) - (this.seen[b.id] ?? -1))[0]; l.splice(k, 1, ...(q ? [q] : []));
  }
  /** What the grand final is worth: anybody can still win, however many games there were before it. */
  private get pot() { return Math.max(2500, Math.round(this.at * 0.6) * 1000); }
  /** how many games of this show have been on, the one that is on right now included */
  private get used() { return this.at + (this.current || this.paid ? 1 : 0); }
  private info(): PanelInfo { return { rules: this.rules, who: this.humans.filter(p => p.name && this.here(p)).map(p => [p.slot, p.name, p.c, !!p.help]), busy: this.phase === 'show' }; }
  private sendRules() { const p = this.host; if (p && this.setting) this.net.send(p.slot, { t: 'rules', ...this.info() }); if (this.setup?.el.isConnected) this.setup.take(this.info()); }
  /** The same settings on the big screen, for whoever sits at the laptop. A game that is on waits meanwhile. */
  private setup: { el: HTMLElement; take(i: PanelInfo): void } | null = null;
  openSettings() {
    if (NEAR || this.phase === 'gate') return; const old = this.hud.root.querySelector('.setup'); if (old) { old.querySelector<HTMLElement>('.go')?.click(); return; }
    const held = this.phase === 'show' && !this.clock.paused; if (held) this.pause(true, 'Paused', '');
    const p = (this.setup = settings({ info: this.info(), tap: (el, fn) => { el.addEventListener('click', fn); return el; }, tell: w => this.command(w) }));
    const box = h('div.setup', null, h('div.card.on', null, h('div.head', null, h('h3.show', null, 'Settings'), h('button.go.small', { onclick: () => { box.remove(); this.setup = null; if (held) this.pause(false); } }, 'Done')), p.el)); this.hud.root.append(box);
  }

  // ---------------------------------------------------------------- any game, whenever somebody wants it
  /** every game there is for as many people as we are */
  private get games() { const n = this.heads; return GAMES.filter(r => n >= r.min && n <= r.max); }
  /** the host may say how it ends: during a show until the final begins, and before the next one starts */
  private get pledge() { return this.ahead || this.phase === 'lobby' || this.phase === 'end'; }
  /** the show still has its grand final ahead of it */
  private get ahead() { return this.phase === 'show' && !this.single && !this.quitting && this.now !== 'ceremony' && !this.lastOn?.final; }
  /** At once when nothing is on, otherwise straight after this one. A question mark leaves it to chance, and no name at all takes the wish back. */
  private ask(id: string, ed: string | undefined, now: boolean) {
    if (now && this.wall?.busy) return; const show = this.ahead;
    const r = id === '?' ? this.surprise(!show) : this.games.find(q => q.id === id), form = ed === undefined ? undefined : ed === 'plain' ? '' : r && this.kinds(r).some(e => e.id === ed) ? ed : undefined;
    if (now) {
      const go = this.go; if (!r || !go) return; const start = () => { if (this.go !== go) return; this.single = r; this.wish = { r, ed: form }; go(); };
      if (id === '?' && this.wall) void this.wall.spin(r.id).then(start).catch(() => {}); else start(); return;
    }
    if (this.phase !== 'show') return;
    if (!id) this.wish = null; else if (!r) return;
    else if (r.final && show) { this.finale = this.promised = r; this.wish = form === undefined ? null : { r, ed: form }; this.prog = this.prog.slice(0, this.used); this.hud.toast(`Next: the grand final! ${r.name}!`, '#23994a', 2.6); this.talk.prime([r.id + '.title', r.id + '.how']); }
    else { this.wish = { r, ed: form }; this.hud.toast(`Next: ${r.editions?.find(e => e.id === form)?.name ?? r.name}!`, '#23994a', 2.6); this.talk.prime([r.id + '.title', r.id + '.how', 'edition']); }
    this.sound.play('ding'); this.sendGames();
    // somebody is still choosing, but the host has just decided
    if (id && this.now === 'choice') this.clock.abort();
  }
  /** one that nobody has seen yet, as long as there are any */
  private surprise(final: boolean): Round | undefined { const l = this.games.filter(r => (final || !r.final) && !this.banned.includes(r.id) && r !== this.lastOn && r !== this.wish?.r), n = (r: Round) => this.visits[r.id] ?? 0, least = Math.min(...l.map(n)); return l.length ? this.fate().pick(l.filter(r => n(r) === least)) : undefined; }
  /** Chance for the time between two shows. Nobody keeps step then, so it comes from what every phone knows. */
  private fate() { return this.opt.agree ? new Rng(hash([this.joinInfo.code, this.shows, this.slot, this.lastOn?.id, this.wish?.r.id].join())) : this.rng; }
  /** A record at another difficulty or length is one of its own. */
  private tab(id: string, lvl = this.rules.lvl, len = this.rules.len) { return lvl || len ? `${id}:${lvl}:${len}` : id; }
  private cards(): GameCard[] {
    return this.games.map(r => {
      const w = this.won[r.id], rec = this.records[this.tab(r.id)], fans = [...this.fans].filter(([p, id]) => id === r.id && p.on).map(([p]) => p.name);
      return { id: r.id, name: r.name, how: r.how, sign: SIGN[r.id] ?? '⭐', n: this.visits[r.id] ?? 0, by: w ? [w.name + (w.more ? ` and ${plural(w.more, 'other')}` : ''), w.c] : undefined, rec: rec ? `${rec.name}, ${rec.say}` : undefined, eds: this.kinds(r).map(e => [e.id, e.name, e.note, this.forms[`${r.id}.${e.id}`] ?? 0]), next: this.turn(r)?.id ?? '', out: this.banned.includes(r.id) || undefined, last: r.final, due: (r.final && this.promised === r) || undefined, fans: fans.length ? fans : undefined };
    });
  }
  private sendGames() { const p = this.host, w = this.wish; if (p && this.browsing) this.net.send(p.slot, { t: 'games', all: this.cards(), now: this.phase !== 'show', end: this.pledge || undefined, next: w && this.phase === 'show' ? w.r.editions?.find(e => e.id === w.ed)?.name ?? w.r.name : undefined }); this.wall?.draw(this.cards()); }

  /** the board with all the games, and whether it belongs to the end of a game, where it stays until something has been chosen */
  private wall: Wall | null = null; private fixed = false;
  /** who would like which one */ private fans = new Map<Player, string>();
  private openWall(fixed = false, land = '') {
    if (this.wall) return; this.fixed = fixed; this.fans.clear();
    this.wall = new Wall(this.hud, this.sound, this.clock, {
      title: fixed ? 'What next?' : 'What shall we play?', sub: (n, all) => (n < all ? `${n} of ${all} played` : `All ${all} played!`) + (this.host && !ALONE ? `. ${this.host.name}, pick one on your phone!` : ''),
      face: name => { const p = this.players.find(q => q.name === name); return p?.look ?? p?.d; }, pick: id => this.command('one:' + id),
      keys: NEAR ? [] : [['Surprise us!', '', () => this.command('one:?')], ...(fixed ? [['Same again!', 'pale', () => this.command('again')], ['Back to the start', 'pale', () => this.command('lobby')]] as [string, string, () => void][] : [['Close', 'pale', () => this.command('menu-')]] as [string, string, () => void][])],
    });
    this.wall.draw(this.cards(), land || undefined); if (land) void this.wall.land(land).catch(() => {});
    if (ALONE) { if (fixed) this.game.rest('What next?', this.humans, 'Pick a game below'); return; } this.hud.showJoin(true);
    this.poll();
  }
  /** Nobody looks at an empty screen while the host chooses. After a whole show everybody has a certificate to look at. */
  private poll() {
    if (!this.wall || ALONE || (this.phase === 'end' && !this.single)) return; const h0 = this.host, has = (p: Player) => p.pad as { ask?: string; msg?: string } | undefined, who = this.humans.filter(p => p !== h0 && !p.bot && has(p)?.ask !== WISH);
    if (who.length) this.game.pads({ k: 'pick', ask: WISH, cols: 2, opts: this.cards().map(c => ({ t: c.name, e: c.sign })), change: true }, who);
    if (h0 && this.fixed && has(h0)?.msg !== 'What next?') this.game.rest('What next?', [h0], 'Everybody is telling you what they want');
  }
  /** somebody has pointed at a game */
  private fancy(p: Player) { const l = this.cards(), c = l[p.choice]; if (!c || this.fans.get(p) === c.id) return; this.fans.set(p, c.id); this.wall?.wants(this.fans); this.sound.play('pop', { vol: 0.4, rate: 0.9 + (p.slot % 6) * 0.07 }); this.asking ||= window.setTimeout(() => { this.asking = 0; if (this.browsing) this.sendGames(); }, 500); }
  private asking = 0;
  private shutWall(always = false) {
    if (!this.wall || ((this.fixed || this.wall.busy) && !always)) return; this.wall.close(); this.wall = null; this.fixed = false; if (ALONE || always) return;
    if (this.phase === 'lobby') { this.hud.showJoin(false); for (const p of this.humans) if (p.pad?.k === 'pick') this.welcome(p); }
  }
  private veil: HTMLElement | null = null;
  /** Somebody outside wants everything to wait, or to go on. */
  pause(on: boolean, big?: string, small?: string) { if (this.opt.hear) this.opt.hear(['hold', on, big, small]); else this.hold(on, big, small); }
  private hold(on: boolean, big = 'Paused', small = NEAR ? 'Everybody is holding their breath.' : 'Put the kettle on. The host or the space bar carries on.', why?: string) {
    if (on === this.clock.paused) return; if (!on) this.marooned = false;
    this.clock.paused = this.lull = on; this.sound.pause(on); this.net.send('*', { t: 'hold', on, b: this.clock.ms, why });
    this.drape(on, big, small); this.hostNews();
  }
  /** the sound is on hold */ private lull = false;
  private drape(on: boolean, big = 'Paused', small = 'Everybody is holding their breath.') { this.veil?.remove(); this.veil = null; if (on) { this.veil = h('div.pause', null, h('b.show', null, big), small); this.hud.root.append(this.veil); } }

  // ================================================================ memory
  /** everything that has to survive a restart of the laptop. Thirty phones may say hello at once, and one letter is enough for that */
  private keep() { this.keeping ||= window.setTimeout(() => { this.keeping = 0; this.write(); }, 250); }
  private keeping = 0;
  /** the points of the event at `at` have been handed out, so a restart must not play it again */ private paid = false;
  /** a show that waits while one event is played on its own */ private aside: { at: number; prog: Round[] } | null = null;
  private write() { const s: Save = { v: 3, gen: this.net.gen || undefined, shows: this.shows, champ: this.champ, visits: this.visits, seen: this.seen, slot: this.slot, records: this.records, fave: this.fave, banned: this.banned, rules: this.rules, forms: this.forms, won: this.won, memory: this.game.memory, host: this.hostSlot, given: this.given || undefined, finale: this.finale?.id, vow: this.promised?.id, at: this.aside ? this.aside.at : this.at + (this.paid ? 1 : 0), prog: (this.aside ? this.aside.prog : this.prog).map(r => r.id), players: this.players.map(p => ({ pid: p.pid, slot: p.slot, name: p.name, c: p.c, cn: p.cn, d: p.d, bot: !!p.bot && p.extra !== 'walk', fill: p.extra === 'fill' || undefined, help: p.help || undefined, score: p.score, wear: p.wear, prizes: p.prizes, medals: p.medals, marks: p.marks })) }; this.net.save(JSON.stringify(s)); }
  private restore(s: Save) {
    if (s.v !== 3) return;
    this.shows = s.shows; this.champ = s.champ ?? -1; this.visits = s.visits; this.seen = s.seen; this.slot = s.slot; this.records = s.records; this.fave = s.fave ?? ''; this.banned = s.banned ?? []; this.rules = mendRules(this.opt.rules, mendRules(s.rules, this.rules)); this.won = s.won ?? {}; Object.assign(this.game.memory, s.memory ?? {}); this.forms = s.forms ?? this.guess(s.visits); this.tune(); this.hostSlot = s.host ?? -1; this.given = !!s.given; this.hostGone = this.real; this.at = s.at; this.finale = gameOf(s.finale); this.promised = gameOf(s.vow); this.prog = s.prog.map(gameOf).filter((r): r is Round => !!r); if (this.prog.length !== s.prog.length) { this.at = 0; this.prog = []; }
    for (const q of s.players) { const p = blankPlayer(q.slot, q.pid || 'p' + q.slot); Object.assign(p, { name: q.name, c: q.c, cn: q.cn, d: q.d, score: q.score, wear: q.wear, prizes: q.prizes, medals: q.medals ?? { best: 0, worst: 0 }, marks: q.marks ?? {}, help: q.help, on: q.bot }); if (q.bot) p.bot = newBot(this.rng, true); if (q.fill) p.extra = 'fill'; redress(p); this.players.push(p); }
  }

  /** A save from before the editions were counted: they always came in the same order. */
  private guess(visits: Record<string, number>) { const out: Record<string, number> = {}; for (const r of ROUNDS) { const l = ['', ...(r.editions ?? []).map(e => e.id)]; for (let i = 0; i < Math.min(60, visits[r.id] ?? 0); i++) { const k = `${r.id}.${l[i % l.length]}`; out[k] = (out[k] ?? 0) + 1; } } return out; }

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
    if (this.opt.next) { await this.tagAlong(this.opt.next); return; }
    for (;;) {
      if (!this.opt.auto || !this.players.length) for (let i = 0; i < this.opt.bots; i++) this.addBot(false);
      this.scene = 'lobby'; this.opt.rest?.(); await this.lobby();
      do { await this.performance(); this.finish(); this.opt.rest?.(); } while (await this.encore());
    }
  }
  private finish() { this.scene = 'end'; this.stopped = this.quitting; this.quitting = false; }
  /** A phone that follows goes from scene to scene as the first phone does. Nothing begins here before it has begun there. */
  private async tagAlong(next: () => Promise<boolean>) {
    for (;;) {
      if (!(await next())) { this.fresh = true; await this.performance(this.scene).catch(this.oops); this.finish(); continue; }
      await (this.scene === 'end' ? this.encore() : this.lobby()).catch(this.oops); await this.hud.close().catch(() => {});
    }
  }
  /** Something has gone wrong between two scenes. It is written down, and this phone waits for the next scene like everybody else. */
  private oops = (e: unknown) => { if (e instanceof Skip) return; this.errors.push('between: ' + String((e as Error)?.stack ?? e)); console.error('between', e); };
  /** Another scene is on elsewhere, so this one has to end. Called again and again until nothing is left of it. */
  leave() { this.quitting = true; this.wish = null; this.clock.paused = false; this.clock.abort(); this.out?.(); }
  /** ends the wait on the green */ private out: (() => void) | null = null;

  // ---------------------------------------------------------------- lobby
  private onRename: (() => void) | null = null; private onNew: ((p: Player) => void) | null = null; private onDrawn: ((p: Player, first: boolean) => void) | null = null; private onGone: ((p: Player) => void) | null = null; private onBoop: ((p: Player) => void) | null = null;
  private lobbyEl: HTMLElement | null = null; private footEl: HTMLElement | null = null;

  private drawLobby() {
    if (this.phase !== 'lobby') return;
    const { code, base, url } = this.joinInfo, n = this.players.length, h0 = this.host;
    if (!NEAR && this.lobbyEl?.dataset.url !== url) { this.lobbyEl?.remove(); this.lobbyEl = h('div.card.lobby', null, h('h1.logo', { html: 'Worst<i>IN</i>Show' }), h('div.qr', { html: qrSvg(url) }), h('div.url', null, 'Point your camera here, or go to', h('br'), h('b', null, base)), h('div.code', null, code || '····')); this.lobbyEl.dataset.url = url; this.hud.root.append(this.lobbyEl); }
    this.footEl?.remove();
    if (NEAR) {
      const l = this.people, late = l.filter(p => !p.d || p.mind).map(p => p.name), says = ALONE ? (!l.some(p => p.d) ? 'The judges are waiting for you.' : this.at > 0 ? 'Your show has been waiting for you.' : 'You against the house!')
        : !l.length ? 'The judges are waiting for you.' : late.length ? `${list(late.slice(0, 3))} still getting ready…` : l.length < 2 ? `Waiting for the others. The code is ${code}` : h0 ? `${plural(l.length, 'contestant')}. ${h0.name} starts the show` : plural(l.length, 'contestant');
      this.footEl = h('div.foot', null, h('div.card.msg', null, says)); this.hud.root.append(this.footEl); this.hostNews(); this.sendRules(); return;
    }
    const msg = n === 0 ? 'Everybody grab a phone!' : h0 && this.humans.some(p => !p.d || p.mind) ? `${this.humans.filter(p => !p.d || p.mind).map(p => p.name).slice(0, 3).join(', ')} still getting ready…` : h0 ? (this.at > 0 ? `${h0.name}, press Start to carry on where we were!` : `${plural(n, 'contestant')}. ${h0.name}, press Start on your phone!`) : `${plural(n, 'contestant')}`;
    this.footEl = h('div.foot', null, h('div.card.msg', null, msg, n ? h('small', null, this.plan()) : null), n ? h('button.go.small.on', { onclick: () => this.command('start') }, 'Start') : null, n ? h('button.go.small.on.pale', { onclick: () => this.command('menu') }, 'Pick a game') : null, h('button.go.small.on.pale.gear', { onclick: () => this.openSettings(), 'aria-label': 'settings' }, '⚙')); this.hud.root.append(this.footEl); this.hostNews(); this.sendRules();
  }

  private async lobby() {
    this.phase = 'lobby'; this.now = 'lobby'; this.quitting = false; this.single = this.wish = null; this.shutWall(true); this.mix(); this.hostNews(true);
    this.world.strike(); this.hud.clear(); this.hud.showJoin(false); this.hud.root.classList.add('green');
    const set = lobby(this.game); this.onDrawn = p => set.drawn(p); this.onGone = p => set.gone(p); this.onRename = () => set.renamed(); this.onBoop = p => set.tap(p); this.onNew = () => {};
    if (ALONE && this.people.some(p => p.d)) this.fillStage(); // whoever plays alone meets the rivals before the show
    const start = new Promise<void>(ok => { this.out = ok; this.go = () => { if (ALONE ? this.people.some(p => p.d) : this.players.length) ok(); }; });
    this.drawLobby(); if (!this.joinInfo.code && !this.opt.next) this.search(5); await this.hud.open().catch(() => {}); this.hud.untitle();
    for (const p of this.players) this.welcome(p);
    if (this.opt.auto) await this.clock.wait(this.quick ? 0.2 : 1.5).catch(() => {}); else await start;
    this.shutWall(true); this.go = this.out = null; this.onRename = null; this.onDrawn = this.onNew = this.onGone = this.onBoop = null;
    this.phase = 'show'; this.hud.root.classList.remove('green'); this.lobbyEl?.remove(); this.footEl?.remove(); this.lobbyEl = this.footEl = null; this.hostNews(true);
    // everybody runs into the tent. A skip only shortens the run
    if (!this.quick && set.ready) await set.ready().catch(e => { if (!(e instanceof Skip)) console.error('lobby', e); });
  }

  // ---------------------------------------------------------------- one show
  /** Tonight's events: nothing repeats until everything has been seen, then whatever was on longest ago, and neighbours never feel alike. */
  private pickProgramme(n: number): Round[] {
    const count = this.heads;
    if (this.opt.only.length) return this.opt.only.map(gameOf).filter((r): r is Round => !!r);
    let fits = ROUNDS.filter(r => count >= r.min && count <= r.max && !this.banned.includes(r.id)); if (!fits.length) fits = ROUNDS.filter(r => r.max >= count);
    const age = new Map(fits.map(r => [r, (this.seen[r.id] ?? -99) + this.rng.next()])), l = [...fits].sort((a, b) => age.get(a)! - age.get(b)!), fresh = l.filter(r => !this.visits[r.id]), pool = fresh.length >= n ? fresh : l.slice(0, n + 2);
    let best: Round[] = [], score = -Infinity;
    for (let t = 0; t < 400; t++) {
      const s = this.rng.shuffle(pool).slice(0, n); let v = 0;
      s.forEach((r, i) => { const q = s[i - 1]; if (q) { if (q.mood === r.mood) v -= 5; if (q.thumb === r.thumb) v -= 3; } if (!this.visits[r.id]) v += 12; });
      // the first event of the evening is one that nobody can misunderstand: hold, let go, bang
      if (s[0] && this.shows === 0) v += s[0].id === 'blow' ? 12 : s[0].mood === 'chaos' ? 4 : 0; else if (s[0]?.mood === 'chaos') v += 3;
      v -= 6 * Math.max(0, s.filter(r => r.mood === 'art').length - 1); v += new Set(s.map(r => r.mood)).size * 2;
      if (v > score) { score = v; best = s; }
    }
    return best;
  }
  /**
   * How the show ends: with something else every time. First whatever this family has never seen, then whatever was on longest ago, and if
   * there is a choice, nothing that feels like the event before it. The Climb was there before all the others, so they get to go first.
   */
  private pickFinale(): Round {
    if (this.opt.finale) return gameOf(this.opt.finale) ?? FINALS[0]!;
    const n = this.heads, past = this.game.memo('finals', pastFinals).l, fits = FINALS.filter(r => n >= r.min && n <= r.max), left = fits.filter(r => !this.banned.includes(r.id)), l = left.length ? left : fits.length ? fits : FINALS;
    const age = (r: Round) => { const k = past.lastIndexOf(r.id); return k < 0 && r.id === 'climb' ? -0.5 : k; }, first = Math.min(...l.map(age)), old = l.filter(r => age(r) === first), last = this.prog[this.prog.length - 1], other = old.filter(r => r.thumb !== last?.thumb && r.mood !== last?.mood), some = other.length ? other : old.filter(r => r.thumb !== last?.thumb);
    return this.rng.pick(some.length ? some : old);
  }
  /** What is different this time: what somebody has asked for, or whatever has been on least often. */
  private twist(r: Round): Edition | null { const w = this.wish; return w?.r === r && w.ed !== undefined ? this.kinds(r).find(e => e.id === w.ed) ?? null : this.turn(r); }
  /** The first visit is the plain game, then the editions take turns. The host may want none of them, or nothing else. */
  private turn(r: Round): Edition | null {
    if (this.opt.edition) return r.editions?.find(e => e.id === this.opt.edition) ?? null;
    const l = this.kinds(r), n = (e: Edition | null) => this.forms[`${r.id}.${e?.id ?? ''}`] ?? 0, all: (Edition | null)[] = !l.length || !this.rules.twist ? [null] : this.rules.twist > 1 ? l : [null, ...l];
    return all.reduce((a, b) => (n(b) < n(a) ? b : a));
  }

  private venue(n = this.shows) { const i = Math.min(n, VENUES.length - 1); return { i, name: VENUES[i]![0] + (n > i ? ` ${n - i + 1}` : ''), from: VENUES[i]![1] }; }

  /**
   * One show, scene by scene. Every scene begins behind the closed curtain, and what comes after it follows from what is written
   * down in the fields of this class and from nothing else. So a phone that comes in late can begin with any of them.
   */
  private async performance(from?: Scene) {
    this.clock.abort(true); this.shutWall(true); if (this.setup) this.openSettings(); /* somebody has left them open at the laptop: this closes them */ let s = from ?? this.prepare();
    while (s) {
      s = await this.mark(s); const one = this.single, r = this.prog[this.at];
      if (this.quitting) s = one ? '' : this.books();
      else if (s === 'opening') { await this.part('opening', () => this.opening()); s = this.after(); }
      else if (s === 'event' && one) { await this.event(one, 'By special request', false); s = ''; }
      else if (s === 'event' && r) {
        await this.event(r, `Event ${this.at + 1} of ${this.prog.length + 1}`, !!r.final);
        if (this.opt.only.length === 0 && this.at === this.half && this.rules.half && !this.quitting) await this.part('makeover', () => this.makeover());
        this.at++; this.paid = false; s = this.after();
      }
      else if (s === 'final') { await this.event((this.finale ??= this.pickFinale()), `The Grand Final: ${this.pot.toLocaleString('en')} points`, true); this.promised = null; s = this.books(); }
      else { if (s === 'prizes') await this.part('ceremony', () => this.ceremony()); s = ''; }
    }
    if (this.aside) { this.putBack(); return; }
    this.tell(); this.at = 0; this.prog = []; this.keep();
  }
  /** Everything a new show needs, or an old one that is carried on, or one game on its own. */
  private prepare(): Scene {
    const one = this.single, resume = !one && this.at > 0 && this.prog.length >= this.at; this.aside = one ? { at: this.at, prog: this.prog } : null; this.paid = false;
    // a show that waits to be carried on keeps its points
    this.purse = one && this.at > 0 ? this.players.map(p => ({ p, score: p.score, prizes: p.prizes, wear: { ...p.wear } })) : [];
    if (!resume) {
      this.at = 0; this.prog = one ? [one] : this.pickProgramme(this.length || this.rules.n); this.objected = false;
      const champ = this.bySlot(this.champ); for (const p of this.players) { p.score = 0; p.gain = 0; p.prizes = []; p.spot = 0; p.wear = { plasters: Math.max(0, p.wear.plasters - 1), crown: p === champ }; redress(p); }
      this.chose = []; this.darling = []; this.joked = false; for (const p of this.players) this.sendMe(p);
    }
    this.phase = 'show'; this.lastOn = null; this.hud.showJoin(true); this.fillStage(); this.hostNews(true); this.sendGames();
    for (const p of this.players) p.late = false;
    if (one) return 'event';
    if (!resume) this.finale = this.promised ?? this.pickFinale();
    // what this phone knows of earlier evenings, all the others have to know as well
    if (this.opt.agree) this.game.memo('rides', pastRides);
    this.half = Math.ceil(this.prog.length / 2) - 1; if (!resume && !this.quick) return 'opening';
    return this.after();
  }
  /** What comes after the scene that has just ended. */
  private after(): Scene {
    if (this.quitting) return this.books();
    // somebody has asked for a certain game: it takes the place of whatever was planned, or comes on top at the end
    const w = this.wish; if (w && !w.r.final) { const k = this.prog.indexOf(w.r, this.at); if (k > this.at) this.prog.splice(k, 1); else if (k < 0 && this.at < this.prog.length) this.prog.splice(this.at, 1); if (k !== this.at) this.prog.splice(this.at, 0, w.r); }
    if (!this.prog[this.at] && this.quick) return this.books();
    this.keep(); return this.prog[this.at] ? 'event' : 'final';
  }
  /** Everything has been played, or somebody has had enough. */
  private books(): Scene {
    this.shows++; this.tonight = this.prog.slice(0, this.at).map(r => r.id).filter(id => !this.banned.includes(id)); if (this.quitting || this.quick) return '';
    const l = this.table, flop = this.flop(); if (l[0]) { l[0].medals.best++; this.champ = l[0].slot; } if (flop) flop.medals.worst++; this.recap = this.remember(l[0], flop);
    // the books are closed: a laptop that restarts now must not play the final twice
    this.at = 0; this.prog = []; this.keep(); return 'prizes';
  }
  /** After a single game the show that has been waiting goes on where it was, with the points it had. */
  private putBack() { const a = this.aside!; this.at = a.at; this.prog = a.prog; this.aside = null; for (const u of this.purse) { u.p.score = u.score; u.p.prizes = u.prizes; u.p.wear = u.wear; redress(u.p); } this.purse = []; this.keep(); }
  private purse: { p: Player; score: number; prizes: Player['prizes']; wear: Player['wear'] }[] = [];

  // ---------------------------------------------------------------- the same show on several phones
  /** the scene that is on, or was on last */ scene: Scene = '';
  /** the next scene comes from another phone and is already in place */ private fresh = false;
  /**
   * The place between two scenes. Everything is put away behind the curtain, until all that is left of the evening is plain data, and
   * with that every phone goes on: the one that runs the show with its own, all others with the same (src/stage/tape.ts). On a
   * television, and when somebody plays alone, there is nobody to agree with.
   */
  private async mark(s: Scene): Promise<Scene> {
    const agree = this.opt.agree; if (!agree || !s) return s; if (this.fresh) { this.fresh = false; return s; }
    await this.hud.close().catch(() => {}); this.tidy(); await this.clock.wait(TICK / 2).catch(() => {});
    if (this.quitting) return s; this.scene = s; this.load(await agree(this.snap())); return this.scene;
  }
  /** Nothing of the last scene goes on, neither on the stage nor behind it. */
  private tidy() {
    const g = this.game; this.clock.abort(); this.talk.hush(); this.hud.clear(); this.hud.replay(null); this.hud.untitle(); this.hud.root.classList.remove('green'); this.world.strike(); this.world.still(); this.sound.hurry(1); this.sound.dip(1, 0.3); this.current = null;
    g.onInput = g.botPlay = g.robotArt = g.result = null; g.rng = this.rng; this.onRename = this.onNew = this.onDrawn = this.onGone = this.onBoop = this.go = this.toLobby = null;
  }
  /** The whole evening as text. Two phones with the same text go on in the same way. */
  snap(): string {
    const n = (p?: Player | null) => p?.slot ?? -1, ns = (l: Iterable<Player>) => [...l].map(n), g = this.game;
    const s = {
      scene: this.scene, quit: this.quitting, phase: this.phase, code: this.joinInfo.code, n: this.clock.n, now: this.clock.now, on: this.clock.paused, idle: this.idle, dice: dice.at, rng: this.rng.s, time: this.world.time,
      shows: this.shows, champ: this.champ, visits: this.visits, seen: this.seen, slot: this.slot, records: this.records, fave: this.fave, banned: this.banned, rules: this.rules, forms: this.forms, won: this.won, host: this.hostSlot, given: this.given, leads: this.leads, gone: this.hostGone,
      at: this.at, prog: this.prog.map(r => r.id), aside: this.aside && { at: this.aside.at, prog: this.aside.prog.map(r => r.id) }, purse: this.purse.map(u => ({ ...u, p: n(u.p) })), paid: this.paid, single: this.single?.id, length: this.length, wish: this.wish && { r: this.wish.r.id, ed: this.wish.ed }, form: this.form, half: this.half, finale: this.finale?.id, promised: this.promised?.id,
      objected: this.objected, noted: ns(this.noted), stopped: this.stopped, last: this.lastOn?.id, idea: this.idea, recap: this.recap.map(q => ({ ...q, p: n(q.p) })), heard: [...this.heard], told: this.told, chose: ns(this.chose), darling: ns(this.darling), joked: this.joked, tonight: this.tonight, excuses: this.excuses,
      game: { ...g.pack(), traps: g.traps.map(t => ({ ...t, p: n(t.p) })) }, talk: this.talk.pack(this.players),
      // always in the same order, or the same people would look different
      players: this.players.map(p => Object.fromEntries(Object.entries(p).filter(([k, v]) => v !== undefined && !OWN.has(k)).sort(([a], [b]) => (a < b ? -1 : 1)))),
    };
    // everybody takes their own family photo, and it is far too big for a letter
    return JSON.stringify(s, (k, v) => (k === 'photo' ? '' : v));
  }
  /** The stage of a phone that follows, made ready for a scene that has been on elsewhere for a while. */
  place(text: string) { this.tidy(); this.hud.root.querySelectorAll('.board, .big, .encore, .setup').forEach(e => e.remove()); this.shutWall(true); this.lobbyEl?.remove(); this.footEl?.remove(); this.lobbyEl = this.footEl = null; this.hud.drop(); this.load(text); }
  /** And back again. Whatever can stay stays: a contestant that has not changed keeps its pictures. */
  load(text: string) {
    const s = JSON.parse(text) as Snap, old = new Map(this.players.map(p => [p.slot, p])), same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b), ev = gameOf, g = this.game;
    this.players.length = 0;
    for (const q of s.players) {
      const p = old.get(q.slot) ?? blankPlayer(q.slot, q.pid), d = same(p.d, q.d) ? p.d : q.d, as = d === p.d && same(p.wear, q.wear) && !!p.look === !!d;
      Object.assign(p, { extra: undefined, help: undefined, mind: undefined }, q, { d }); if (!as) redress(p); this.players.push(p);
    }
    const p = (slot: number) => this.bySlot(slot)!, ps = (l: number[]) => l.map(p).filter(Boolean);
    Object.assign(this.clock, { n: s.n, now: s.now, paused: s.on }); dice.at = s.dice; this.rng.s = s.rng; this.world.still(s.time);
    this.joinInfo.code = s.code; this.quitting = s.quit; this.drape(s.on); if (this.lull !== s.on) this.sound.pause((this.lull = s.on)); Object.assign(this, { scene: s.scene, phase: s.phase, idle: s.idle, shows: s.shows, champ: s.champ, visits: s.visits, seen: s.seen, slot: s.slot, records: s.records, fave: s.fave, banned: s.banned, rules: s.rules, forms: s.forms, won: s.won, hostSlot: s.host, given: s.given, leads: s.leads, hostGone: s.gone });
    Object.assign(this, { at: s.at, prog: s.prog.map(ev), aside: s.aside && { at: s.aside.at, prog: s.aside.prog.map(ev) }, purse: s.purse.map(u => ({ ...u, p: p(u.p) })), paid: s.paid, single: ev(s.single), length: s.length, wish: s.wish && { r: ev(s.wish.r), ed: s.wish.ed }, form: s.form, half: s.half, finale: ev(s.finale), promised: ev(s.promised) });
    Object.assign(this, { objected: s.objected, noted: new Set(ps(s.noted)), stopped: s.stopped, lastOn: ev(s.last), idea: s.idea, recap: s.recap.map(q => ({ ...q, p: p(q.p) })), heard: new Set(s.heard), told: s.told, chose: ps(s.chose), darling: ps(s.darling), joked: s.joked, tonight: s.tonight, excuses: s.excuses });
    g.unpack(s.game); g.traps = s.game.traps.map(t => ({ ...t, p: p(t.p) })); g.rng = this.rng; this.talk.unpack(s.talk, this.players); this.tune();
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

  /** Whoever is still choosing when the curtain opens gets a surprise now. Otherwise a blank card would have to play for them. */
  private async faces() {
    const who = this.game.players.filter(p => !p.d && !p.bot && p.on); for (const p of who) this.net.send(p.slot, { t: 'now' });
    for (let i = 0; i < 12 && who.some(p => !p.d && p.on); i++) await this.clock.wait(0.1);
  }
  /** Which final will it be? A fruit machine on the closed curtain goes through all of them, slows down and stops at tonight's. */
  private async which(r: Round) {
    const l = this.games.filter(q => q.final && q !== r), n = this.world.calm ? 4 : 11; if (l.length < 2) return;
    this.sound.music(null); this.sound.play('roll'); void this.talk.say('final.which').catch(() => {}); this.game.rest('Which one will it be?', this.players, 'The Grand Final');
    for (let i = 0; i < n; i++) { const q = l[(this.shows * 3 + i) % l.length]!; this.hud.reel('Tonight’s grand final', SIGN[q.id] ?? '⭐', q.name); this.sound.play('tick', { rate: 0.85 + i * 0.03, vol: 0.8 }); await this.clock.wait((this.world.calm ? 0.45 : 0.1 + 0.02 * i) + (i > n - 4 ? 0.13 * (i - n + 4) : 0)); }
    this.hud.reel('Tonight’s grand final', SIGN[r.id] ?? '⭐', r.name, true); this.sound.play('stamp'); this.sound.play('cymbal', { vol: 0.7 }); this.sound.play('ooh', { delay: 0.1 }); await this.clock.wait(1.5);
  }
  /** Title card, scenery, event, prizes, standings. */
  private async event(r: Round, no: string, final: boolean) {
    this.fillStage(); this.train(); const g = this.game, all = this.players; this.world.owner = this.opt.own ? all[0]! : ALONE ? this.humans[0] ?? null : NEAR?.me ? all.find(p => p.pid === NEAR!.me!()) ?? null : null;
    // everybody has gone to the kitchen, or home: the house does not play on by itself
    const crowd = this.humans; if (!this.opt.auto && crowd.length && crowd.every(p => p.extra === 'walk' || !p.on || p.asleep || p.quiet > 0)) { for (const p of crowd) { p.asleep = false; p.missed = 0; } this.hold(true, 'Hello?', 'The judges have noticed that nobody is here.' + (NEAR ? '' : ' The host or the space bar carries on.'), 'Hello? Is anybody there?'); }
    for (const p of crowd) p.quiet++;
    for (const p of all) { p.gain = 0; p.late = false; }
    g.players = all.filter(p => this.here(p)); if (g.players.length < 2) g.players = [...all]; this.sound.room = this.people.length;
    g.result = null; g.onInput = null; g.botPlay = null; g.robotArt = null; g.rng = new Rng((this.opt.seed ?? Math.floor(Math.random() * 1e9)) + this.at * 77 + this.shows * 1009);
    const t0 = this.clock.now, before = new Map(all.map(p => [p, p.score])), ed = this.twist(r), rec = this.records[this.tab(r.id)];
    this.form = ed?.id ?? ''; if (this.wish?.r === r) this.wish = null; g.level = this.rules.lvl; g.length = this.rules.len; if (this.opt.help?.length) for (const p of all) p.help = this.opt.help.includes('*') || this.opt.help.includes(p.name);
    g.edition = ed?.id ?? ''; g.venue = this.venue().i; g.played = this.prog.slice(0, this.at).map(q => q.id); if (!final) g.traps = []; else if (this.opt.traps?.length) g.traps = this.opt.traps.map((what, i) => ({ p: all[i % all.length]!, what: what as Trap })); if (this.opt.played?.length) g.played = this.opt.played;
    if (this.idea) { no += `, ${this.idea}’s idea`; this.idea = ''; }
    const ok = await this.part(r.id, async () => {
      this.current = this.lastOn = r; this.startedAt = t0; this.mix(); this.hostNews(); this.sendRules();
      await this.hud.close(); this.world.strike(); this.hud.clear(); this.world.light(r.light ?? 'day'); this.world.crew.update(0.016);
      this.sound.hurry(1); this.sound.dip(1, 0.3); if (final && !this.single && !this.opt.finale && !this.opt.only.length && this.promised !== r) await this.which(r); this.sound.music(r.music);
      this.hud.title(ed?.name ?? r.name, r.how, no, { twist: ed?.note, record: rec ? `Record tonight: ${rec.name}, ${rec.say}` : undefined }); this.sound.play('stamp'); g.rest(r.how, g.players, r.name); if (ed) this.sound.play('gasp', { delay: 1 });
      const shown = this.clock.now; await r.set?.(g);
      // the first time an event is on, Dot also says the rule, and the card stays up until that is done
      const novel = !ed && !this.visits[r.id], fresh = !!ed && !this.heard.has(r.id + ed.id), rule = this.talk.say(ed ? 'edition' : r.id + '.title', { now: true }).then(() => (novel ? this.talk.say(r.id + '.how') : fresh ? this.talk.say(`${r.id}.ed.${ed.id}`) : undefined)).catch(() => {}); if (ed) this.heard.add(r.id + ed.id); void rule.then(() => { const z = g.players.find(p => p.extra === 'walk' && !this.noted.has(p)); if (z) { this.noted.add(z); return this.talk.say('house.sleep', { p: z }); } }).catch(() => {});
      await this.clock.wait(Math.max(0.6, (ed ? 4 : 3.4) - (this.clock.now - shown))); if (novel || fresh) await Promise.race([rule, this.clock.wait(4)]); await this.faces(); this.hud.showJoin(false);
      // the event begins while the curtain is still moving: most of them put their people on the stage first, and nobody should see them pop up
      void this.hud.open().catch(() => {}); await r.play(g);
      this.clock.abort(true); this.world.flushMoments(); this.world.slow = 1;
      const w = (g.result as Finish | null)?.worst, m = w && this.world.moments.get(w.p);
      if (m && this.rules.again) await this.replay(m.p.name, this.world.startReplay(m));
    });
    this.clock.abort(true); this.hud.replay(null); this.hud.showJoin(true); this.current = null; this.mix(); g.onInput = null; g.botPlay = null; this.hud.timer(null); this.hud.prompt(null); this.sound.hurry(1); this.sound.dip(1, 0.3);
    const raw = g.result as Finish | null;
    this.history.push({ id: r.id, secs: Math.round(this.clock.now - t0), order: raw?.order.map(q => q.map(p => p.name)) ?? [] });
    if (!raw) { this.hud.layer.replaceChildren(); if (ok) this.errors.push(r.id + ': ended without a result'); return; }
    // a game that nobody has touched is still to be played
    const real = !crowd.length || crowd.some(p => !p.quiet); if (real) { const form = `${r.id}.${this.form}`; this.visits[r.id] = (this.visits[r.id] ?? 0) + 1; this.forms[form] = (this.forms[form] ?? 0) + 1; this.seen[r.id] = ++this.slot; if (r.final) { const m = this.game.memo('finals', pastFinals); m.l = [...m.l.filter(id => id !== r.id), r.id]; keepFinals(m.l); } }
    const { f, staff } = this.honest(raw), news = this.measure(r, f);
    const undo = this.players.map(p => ({ p, gain: p.gain, prizes: p.prizes.length, wear: { ...p.wear } }));
    this.points(f, final, real); this.paid = !this.single && !final; this.darling = f.order[0] ?? []; if (final) this.told = false; if (this.paid) this.keep(); if (this.quitting) return;
    let sulk: Player | null = null; const moan = !!this.rules.moan && !final && !this.quick && !this.single && !this.objected && this.at >= 1 && f.order.length > 1;
    await this.part(r.id + ' verdict', async () => { sulk = await this.verdict(f, moan ? this.sulkers(f) : [], staff, news); });
    if (sulk) {
      this.objected = true; let won = false; const two = this.people.length < 5; await this.part('objection', async () => { won = two ? await duel(g, sulk!, f.order[0]![0]!) : await trial(g, sulk!, `${f.order[0]!.length > 2 ? f.team ?? plural(f.order[0]!.length, 'person', 'people') : list(f.order[0]!.map(p => p.name))} won ${ed?.name ?? r.name}`); });
      this.clock.abort(true); g.onInput = null; this.world.canvas.style.transform = ''; this.hud.prompt(null); this.hud.timer(null); this.sound.dip(1, 0.3);
      if (won && !this.quitting) {
        for (const u of undo) { u.p.gain = u.gain; u.p.score = before.get(u.p) ?? 0; u.p.prizes.length = u.prizes; u.p.wear = u.wear; redress(u.p); }
        // two people settle it between the two of them. A whole jury turns the paper round for everybody
        const was = f.order[0]![0]!, me: Player = sulk, order = two ? f.order.map(q => q.map(p => (p === me ? was : p === was ? me : p))) : [[me], ...[...f.order].reverse().map(q => q.filter(p => p !== me)).filter(q => q.length)], over: Finish = { ...f, team: undefined, order, best: 'Won it on appeal', worst: { p: was, why: 'Had already won. Then this happened' } }; this.darling = order[0] ?? [];
        this.points(over, final, real); this.keep(); await this.part(r.id + ' verdict again', async () => { await this.verdict(over, [], null, {}, true); });
      }
    }
    if (!final && !this.quick && !this.quitting) {
      const next = this.at + 1, pick = !this.single && !this.opt.only.length && next < this.prog.length && !(this.rules.half && this.at === this.half) && this.rules.pick < 3 && !this.wish && !(this.prog.length > 5 && next % 4 === 0);
      // where there is nothing left to choose from, everybody sees the points instead, and in a long show every now and then
      if (pick) await this.part('choice', async () => { if (!(await this.choice(next))) await this.standings(before); }); else await this.part(r.id + ' standings', () => this.standings(before));
    }
    if (!final) for (const p of all) this.sendMe(p);
    this.sendGames();
  }
  /** Did tonight's record fall, and who has beaten their own last go by the most? */
  private measure(r: Round, f: Finish): News {
    const m = f.marks, out: News = {}; if (!m) return out;
    const l = [...m.of].filter(([p, n]) => !isHouse(p) && Number.isFinite(n)).sort((a, b) => (m.less ? a[1] - b[1] : b[1] - a[1])); if (!l.length) return out;
    const [p, n] = l[0]!, tab = this.tab(r.id, this.game.level, this.game.length), old = this.records[tab];
    if (!old || (m.less ? n < old.n : n > old.n)) { if (old) out.fell = { p, say: m.say(n), was: `${old.name === p.name ? 'their own' : old.name + '’s'} ${old.say}` }; this.records[tab] = { name: p.name, n, say: m.say(n) }; }
    let top = 0.12; for (const [q, v] of l) { const last = q.marks[tab]; q.marks[tab] = v; if (last === undefined) continue; const k = ((v - last) * (m.less ? -1 : 1)) / Math.max(Math.abs(last), Math.abs(v), 1e-6); if (k > top) { top = k; out.better = { p: q, say: `${m.say(last)} last time, ${m.say(v)} now` }; } }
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
  private async choice(next: number): Promise<boolean> {
    const n = this.heads, awake = this.players.filter(p => !p.bot && p.on && !p.asleep && !p.late), who = [...(awake.length ? awake : this.rivals)].sort((a, b) => Number(this.chose.includes(a)) - Number(this.chose.includes(b)) || Number(this.darling.includes(a)) - Number(this.darling.includes(b)) || a.score - b.score || a.spot - b.spot)[0]; if (!who) return false;
    const boss = this.rules.pick === 1 && this.host && awake.includes(this.host) ? this.host : who, room = this.rules.pick === 2 && awake.length > 1 ? awake : undefined; if (boss === who && !room) this.chose.push(who);
    const last = this.prog[next - 1]!, plan = this.prog[next]!, later = this.prog.slice(next + 1), out = new Set([...this.prog.slice(0, next), ...later, plan].map(r => r.id));
    const pool = this.rng.shuffle(ROUNDS.filter(r => n >= r.min && n <= r.max && !out.has(r.id) && !this.banned.includes(r.id))).sort((a, b) => (this.seen[a.id] ?? -1) - (this.seen[b.id] ?? -1) || (Number(a.mood === last.mood || a.thumb === last.thumb) - Number(b.mood === last.mood || b.thumb === last.thumb)));
    const fave = ROUNDS.find(r => r.id === this.fave && n >= r.min && n <= r.max && !out.has(r.id) && !this.banned.includes(r.id)), three = fave ? [plan, fave] : [plan]; for (const r of pool) if (three.length < 3 && !three.some(q => q.mood === r.mood)) three.push(r); for (const r of pool) if (three.length < 3 && !three.includes(r)) three.push(r);
    // in a show with every game in it, they choose which of the others comes first
    for (const r of this.rng.shuffle([...later])) if (three.length < 3 && !this.banned.includes(r.id)) three.push(r);
    if (three.length < 2) return false; if (!room) boss.spot++;
    const got = await choose(this.game, boss, this.rng.shuffle(three), { twist: r => this.twist(r), again: fave?.id, low: boss === who && this.rivals.every(p => p.score >= who.score), room });
    // the host may have changed the plan meanwhile: a shorter show, or a game that nobody wants to see again
    const due = this.prog[next], k = this.prog.indexOf(got.r, next); if (!due || this.banned.includes(got.r.id)) return true; if (k > next) this.prog[k] = due; this.prog[next] = got.r; if (got.said && !room) this.idea = boss.name; if (fave) this.fave = ''; this.talk.prime([got.r.id + '.title', got.r.id + '.how', 'edition']); return true;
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
  private points(f: Finish, final: boolean, real = true) {
    const top = f.top ?? (final ? this.pot : 1000), n = f.order.reduce((s, q) => s + q.length, 0), round = (v: number) => Math.round(v / 10) * 10; let at = 0;
    for (const q of f.order) { const k = n > 2 ? (at - 1) / (n - 2) : 0.5, pts = at === 0 ? top : round(top * (0.75 - 0.65 * clamp(k))); for (const p of q) p.gain += pts; at += q.length; }
    if (f.worst) { f.worst.p.gain += round(top * (n <= 5 ? 0.2 : 0.1)); f.worst.p.prizes.push({ title: 'Worst in Show', why: f.worst.why }); f.worst.p.wear.plasters = Math.min(7, f.worst.p.wear.plasters + 1); redress(f.worst.p); }
    const best = f.order[0] ?? [], r = this.lastOn; for (const p of best) p.prizes.push({ title: 'Best in Show', why: f.best ?? '' });
    if (r && real && best[0]) this.won[r.id] = { name: best[0].name, c: best[0].c, more: best.length - 1 };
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
    for (const p of l) { this.sendMe(p); g.pad(p, { k: 'wait', msg: `${ordinal(l.findIndex(q => q.score === p.score) + 1)} of ${l.length}`, sub: p.gain ? `+${p.gain.toLocaleString('en')} points` : 'No points. Character building.', boop: true }); }
    const was = [...l].sort((a, b) => (before.get(b) ?? 0) - (before.get(a) ?? 0)), climb = l.map(p => ({ p, n: was.indexOf(p) - l.indexOf(p) })).sort((a, b) => b.n - a.n)[0], lead = l[0]!, next = this.at + 1 < this.prog.length || !!this.single || (!!this.wish && !this.wish.r.final);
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
  private async makeover() { const g = this.game, ps = g.players = this.players.filter(p => p.bot || p.on); await makeover(g, ps, p => { redress(p); this.sendMe(p); }); }

  /** Podium, trophies, and everybody gets something. */
  private async ceremony() { const all = this.rivals; if (all.length) { this.game.players = all; await ceremony(this.game, all, this.flop() ?? all[all.length - 1]!, this.tell); } }

  /** Straight into another show unless somebody objects. Resolves false to go back to the green. */
  private async encore(): Promise<boolean> {
    const ended = this.stopped; this.phase = 'end'; if (this.opt.auto) { this.hostNews(true); this.now = 'done'; await this.clock.wait(1).catch(() => {}); if (this.opt.only.length) { await new Promise(() => {}); } return true; }
    const one = this.single, v = this.venue(), w = this.wish; let left = w ? 12 : 28, stop = false, now = false;
    // somebody has already said what comes after this one
    if (one && w && !ended) { this.single = w.r; return true; }
    this.go = () => { now = true; }; this.toLobby = () => { stop = true; }; this.hostNews(true); this.sendGames();
    if (one) {
      // the board with all the games, and nobody is hurried
      this.now = 'what next'; this.sound.music('lobby'); this.hud.clear(); await this.hud.close().catch(() => {}); this.hud.untitle(); this.openWall(true, ended ? '' : one.id);
      await this.clock.loop(() => now || stop).catch(() => {}); this.go = this.toLobby = null; this.shutWall(true); return now;
    }
    if (ended) { this.game.rest('That was the show!', this.players, 'Thank you and good night'); this.sound.music('lobby'); await this.hud.close().catch(() => {}); this.hud.untitle(); this.hud.title('That is all, folks!', 'Thank you and good night', ALONE ? 'Stopped by popular demand' : 'By order of the host'); }
    else { this.sound.music('credits'); void this.talk.say('encore').catch(() => {}); }
    // on a phone the certificate covers the picture and its clock, and nobody is hurried away from it: the host's buttons are underneath
    if (NEAR) { await this.clock.loop(() => now || stop).catch(() => {}); this.go = this.toLobby = null; this.shutWall(true); if (w && now && !this.single) this.single = w.r; return now; }
    const crowd = this.humans, label = h('b.show'), words = h('span'), box = h('div.encore' + (ended ? '.one' : ''), null, h('div.card.msg', null, words, label), ...(NEAR ? [] : [h('button.go.small.on', { onclick: () => { now = true; } }, ended ? 'Another show!' : 'Go now'), h('button.go.small.on.pale', { onclick: () => this.command('menu') }, 'Pick a game'), h('button.go.small.on.pale', { onclick: () => { stop = true; } }, 'Back to the start')]));
    let usual = ended ? 'Back to the start in ' : w ? `Next: ${w.r.name}, in ` : `Next stop: ${v.name}, in `, grace = 45; words.textContent = usual;
    this.hud.root.append(box);
    // the certificate has the phones to itself for a moment, then one question while the clock runs down
    const menu = ended || w ? [] : this.tonight.map(id => ROUNDS.find(r => r.id === id)).filter((r): r is Round => !!r).slice(-6), voters = this.people; let asked = menu.length < 2; this.fave = '';
    await this.clock.loop(dt => {
      if (now || stop) return true; if (this.wall || (this.setting && this.host?.on) || this.setup?.el.isConnected || (crowd.length && !crowd.some(p => !p.bot && p.on))) { left = Math.max(left, 9); return; } // somebody is choosing, or changes the settings, or nobody is here: the countdown waits
      // and it waits a little for whoever would rather be somebody else, but not for a phone that is lying on the sofa
      const slow = grace > 0 ? this.humans.filter(p => p.on && p.mind).map(p => p.name) : []; if (slow.length) { grace -= dt; left = Math.max(left, asked ? 9 : 14); words.textContent = `${list(slow)} ${slow.length > 1 ? 'are' : 'is'} getting changed…`; label.textContent = ''; return; }
      if (words.textContent !== usual) words.textContent = usual;
      left -= dt; if (!asked && left < 12) { asked = true; this.game.pads({ k: 'pick', ask: 'Which one again?', cols: 1, opts: menu.map(r => ({ t: r.name, e: SIGN[r.id] })), change: true }, voters); words.textContent = usual = 'On your phones: which one again? '; void this.talk.say('again.vote').catch(() => {}); }
      const t = String(Math.max(0, Math.ceil(left))); if (label.textContent !== t) { label.textContent = t; if (left < 5.5 && !ended) this.sound.play('tick', { vol: 0.5 }); } return left <= 0;
    }).catch(() => {});
    if (asked && menu.length > 1) { const n = menu.map((_, i) => voters.filter(p => p.choice === i && p.pad?.k === 'pick').length), top = Math.max(...n); if (top) { this.fave = this.fate().pick(menu.filter((_, i) => n[i] === top)).id; if (!stop) this.hud.toast(`${ROUNDS.find(r => r.id === this.fave)!.name} will be back!`, '#23994a', 3); } this.game.rest('Next show!', voters); this.keep(); }
    box.remove(); this.go = this.toLobby = null; this.shutWall(true); if (w && !stop && !this.single) this.single = w.r; if (ended && !now) stop = true;
    return !stop;
  }
}
void bodyOf;
/** Mum, Theo and Ruth */
function list(l: string[]) { return l.length < 2 ? l.join('') : l.length > 4 ? `${l.slice(0, 3).join(', ')} and ${l.length - 3} others` : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`; }
