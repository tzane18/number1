import '../shared/old';
import './style.css';
import { cleanDoodle, inkBox, type Doodle } from '../shared/doodle';
import { ALONE, NEAR } from '../shared/near';
import { cleanName, inkOn, PROTO, type FromPhone, type Fx, type Input, type Me, type Pad, type ToPhone } from '../shared/proto';
import { ordinal } from '../shared/rng';
import { CLOSE, cleanCode, randomId } from '../shared/wire';
import { Link, wsBase } from '../net/link';
import { h, press, SVG } from './dom';
import { still } from './mini';
import { CUSTOM, PADS } from './pads';
import type { PadCtx, Widget } from './pads/types';
import { toggle } from '../shared/panel';
import { gamesSheet, ownToggles, rulesSheet } from './menu';
import { STARS, starOf, type Star } from '../content/stars';
import { choice, gallery, type Gallery } from './stars';
import { buzz, play, rewakeSound, unlockSound } from './sound';

const app = document.getElementById('app')!;
if (NEAR) document.documentElement.classList.add('near');
/** Several people play without a television. This phone shows what another one runs: src/phones/main.ts */
const FOLLOW = NEAR?.many === 'follow';
const store = { get(k: string) { try { return localStorage.getItem('wis.' + k); } catch { return null; } }, set(k: string, v: string) { try { localStorage.setItem('wis.' + k, v); } catch { /* private window */ } } };

/**
 * This phone's identity. It survives reloads. Only where nothing can be stored does it live in the address bar: people send each
 * other the address of the page, and whoever opened it would then be the same person.
 */
const keeps = (() => { store.set('try', '1'); return store.get('try') === '1'; })();
const pid = (() => { const id = (keeps ? store.get('pid') : /[#&]s=([a-z0-9]{8,24})/.exec(location.hash)?.[1]) || randomId(); store.set('pid', id); return id; })();
const tail = keeps ? '' : '#s=' + pid;
let code = NEAR ? NEAR.code ?? 'SOLO' : cleanCode(/^\/([a-zA-Z]{4})\/?$/.exec(location.pathname)?.[1] || new URLSearchParams(location.search).get('c') || '');
let name = cleanName(store.get('name'));
let doodle: Doodle | null = null;
/** the last one that was drawn on this phone with a finger: trying on a character costs nobody their drawing */
let own: Doodle | null = null;
try { const d = cleanDoodle(JSON.parse(store.get('doodle') || 'null')); if (inkBox(d)) { doodle = starOf(d.n ?? '') ?? d; if (!doodle.n) own = doodle; } } catch { /* first visit */ }
/** the person has just drawn or confirmed `doodle`. Otherwise the TV knows better: it has seen the makeover */
let fresh = true;
/** A drawing from another evening stays in the pocket until its owner has said that it is still them: perhaps they could not stand it. */
let unsure = !(Date.now() - +(store.get('sure') || 0) < 4 * 3.6e6);
const sure = () => { unsure = false; store.set('sure', String(Date.now())); };

let link: Link | null = null, me: Me | null = null, slot = -1, tvHere = true;
let widget: Widget | null = null, padId = -1, view: HTMLElement | null = null, joined = false;
/** set while this person is still drawing their own contestant */
let selfie: Widget | null = null;
/** nothing to press at the moment */
let idle = true;

// ---------------------------------------------------------------- clock
/** TV time minus phone time, from the quickest of the last few round trips */
let offset = 0, samples: { rtt: number; off: number; at: number }[] = [], frozen: number | null = null;
const now = () => frozen ?? performance.now() + offset;
/** Where the picture is on this very phone, its own clock counts, a little behind the real one: everybody is judged by what they have seen. */
if (FOLLOW) setInterval(() => { const t = NEAR!.time?.(); if (t === null || t === undefined || frozen !== null) return; const off = t - performance.now(); offset = Math.abs(off - offset) > 90 ? off : offset + (off - offset) * 0.25; }, 90);
function hold(on: boolean, b: number, why?: string) {
  document.querySelector('.paused')?.remove();
  // between two shows there are pictures to look at and to save, so the pause only takes a corner
  if (on && free) { frozen = b; app.append(h('div.paused.corner', null, 'Paused', me?.host ? press(h('button.btn.go', null, 'Carry on'), () => tell({ t: 'host', do: 'resume' })) : null)); return; }
  if (on && NEAR && (ALONE || me?.host)) { frozen = b; app.append(rest(why ?? 'Paused')); return; }
  if (on) { frozen = b; app.append(h('div.flash.paused', { style: 'background:rgba(20,16,26,.86);color:#fff;animation:none' }, h('b', null, 'Paused'), h('span', null, why ?? 'Back in a moment'), ...(me?.host ? [press(h('button.btn.go', { style: 'pointer-events:auto;margin-top:18px' }, 'Carry on'), () => tell({ t: 'host', do: 'resume' }))] : []))); return; }
  if (frozen !== null || Math.abs(now() - b) > 3000) { frozen = null; samples = []; offset = b - performance.now(); syncClock(); }
}
/** On one phone the pause is also the menu: whoever wants to skip something has the show stopped while they look for the button. */
function rest(why: string) {
  const go = (t: string, tone: string, ...then: string[]) => press(h('button.btn.' + tone, null, t), () => { for (const k of ['resume', ...then]) tell({ t: 'host', do: k }); });
  return h('div.veil.paused', null, h('div.card.host.tall', null, h('div.mid', null, why), go('Carry on', 'go'), go('Skip this event', 'pale', 'skip'), press(h('button.btn.pale', null, 'Choose the next game…'), openGames), press(h('button.btn.pale', null, 'Settings…'), openRules), go('Never play this one again', 'pale', 'ban'), go('End the show here', 'warn', 'end')));
}
function sample() { tell({ t: 'clk', a: performance.now() }); }
function clocked(a: number, b: number) {
  if (frozen !== null || (FOLLOW && typeof NEAR!.time?.() === 'number')) return;
  const n = performance.now(), rtt = n - a;
  samples.push({ rtt, off: b - (a + n) / 2, at: n });
  samples = samples.filter(s => n - s.at < 240000).slice(-24);
  const best = samples.reduce((x, y) => (y.rtt < x.rtt ? y : x));
  // glide small corrections so nothing on screen jumps, jump big ones
  offset = Math.abs(best.off - offset) > 60 ? best.off : offset + (best.off - offset) * 0.5;
}
let clockTimer = 0;
function syncClock() { clearInterval(clockTimer); for (let i = 0; i < 7; i++) setTimeout(sample, 60 + i * 140); clockTimer = window.setInterval(() => { if (!document.hidden) sample(); }, 40000); }

const tell = (m: FromPhone) => link?.send(JSON.stringify(m)) ?? false;

// ---------------------------------------------------------------- staying awake
let lock: { released: boolean } | null = null;
async function awake() { if (document.hidden || (lock && !lock.released)) return; try { lock = await (navigator as unknown as { wakeLock: { request(t: string): Promise<{ released: boolean }> } }).wakeLock.request('screen'); } catch { /* low battery or old phone */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { void awake(); rewakeSound(); if (link?.up) { samples = []; syncClock(); } } });
addEventListener('pointerup', () => { unlockSound(); void awake(); NEAR?.touched(); }, { passive: true });

// ---------------------------------------------------------------- browser gestures that would steal the game
for (const e of ['gesturestart', 'contextmenu', 'dblclick', 'dragstart']) document.addEventListener(e, x => x.preventDefault());
document.addEventListener('touchmove', e => { if (!(e.target as HTMLElement).closest?.('.scroll,.pick,.join,.host')) e.preventDefault(); }, { passive: false });
if (!NEAR) history.replaceState(null, '', location.pathname + location.search + tail);

// ---------------------------------------------------------------- screens
const topBar = h('div.top'), body = h('div', { style: 'flex:1;min-height:0;display:flex;flex-direction:column;position:relative' }), grain = h('div.grain');
/** The end of a name is often what tells two people apart, so a long one gets smaller before it loses its tail. */
const snug = typeof ResizeObserver === 'function' ? new ResizeObserver(all => { for (const { target } of all) { const e = target as HTMLElement; e.style.fontSize = ''; for (let s = 20; e.scrollWidth > e.clientWidth && s > 12; s--) e.style.fontSize = s + 'px'; } }) : null;
function chrome() {
  if (!me) return;
  app.style.setProperty('--me', me.c); app.style.setProperty('--on', inkOn(me.c)); app.dataset.free = free ? '1' : ''; app.dataset.cn = me.cn;
  topBar.replaceChildren(press(h('button.face' + (free ? '.free' : ''), { 'aria-label': 'my contestant' }, still(me.d, 88)), openMe), h('div.id', null, h('div.who', null, me.name), me.score ? h('div.pts', null, me.score.toLocaleString('en') + (NEAR ? `, ${ordinal(me.rank)} of ${me.of}` : '')) : null), h('i.dot'), ...(FOLLOW ? [speaker()] : []), ...(!me.host ? [] : NEAR && !free ? [press(h('button.menu.halt', { 'aria-label': 'pause' }, h('i'), h('i')), () => tell({ t: 'host', do: 'pause' }))] : [press(h('button.menu', { 'aria-label': NEAR ? 'more' : 'host controls' }, '⚙'), openHost)]));
  snug?.disconnect(); snug?.observe(topBar.children[1]!.firstElementChild!);
}
/** Two shows next to each other in one room make a mess, so whoever sits with the others can switch theirs off, at any time. */
function speaker() { const b = press(h('button.menu.snd', null), () => { NEAR!.noise!(NEAR!.loud === false); say(); play('pop'); }), say = () => { const on = NEAR!.loud !== false; b.innerHTML = on ? SVG.loud : SVG.quiet; b.setAttribute('aria-label', on ? 'switch the show’s sound off' : 'switch the show’s sound on'); }; say(); return b; }
function show(el: HTMLElement, mode: 'plain' | 'mine' | 'dark') {
  app.className = mode === 'plain' ? '' : 'mine' + (mode === 'dark' ? ' dark' : '') + (link && !link.up ? ' off' : '');
  if (mode === 'plain') { view = null; widget?.close?.(); widget = null; padId = -1; app.replaceChildren(el); return; }
  if (!topBar.isConnected || !body.isConnected) app.replaceChildren(grain, topBar, body, doors);
  view = el; body.replaceChildren(el); knobs();
  // the second half of a double tap was meant for the page before
  if (selfie) { el.classList.add('deaf'); setTimeout(() => el.classList.remove('deaf'), el.classList.contains('duo') ? 650 : 400); }
  minds();
}
/** The others see whom they are waiting for, and the clock after the prizes waits a little. */
function minds() { if (mindful()) tell({ t: 'mind', on: choosing }); }
/** whether this phone is choosing, as far as the TV knows, and when that was over */ let choosing = false, chosen = -1e4;
const mindful = () => { const on = joined && !!selfie, news = on !== choosing; if (news && !on) chosen = performance.now(); choosing = on; return news; };
/** What comes next waits under everything else, for whoever is in charge: the first of these is big and green. */
const doors = h('div.doors'); let next: [string, string][] = [];
function knobs() {
  const list = free && !!me && !selfie ? next : [];
  // the big green one arrives exactly where a thumb has just pressed something else
  if (list.length && !doors.childElementCount) { doors.classList.add('calm'); setTimeout(() => doors.classList.remove('calm'), 900); }
  doors.replaceChildren(...list.map(([k, t], i) => press(h('button.btn.' + (i ? 'pale' : 'go'), null, t), () => { if (k === 'menu') openGames(); else if (k === 'invite') NEAR!.invite!(); else tell({ t: 'host', do: k }); })));
}
/** Whoever types, draws, reads a long list or looks at their certificate gets the whole phone. Everybody else sees the show above. */
if (NEAR) new MutationObserver(() => NEAR!.full(!!document.querySelector('.join, .pad.draw, .pad.keep, .tall, .field'))).observe(app, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

const ctx: PadCtx = {
  get me() { return me!; }, now,
  send(i: Input) {
    // kept until the next pad: when the TV asks the same thing again, it has missed the answer
    if (i.d || i.done || i.m || i.i !== undefined) answer = i; else if (i.w === 'again') answer = answer?.d ? { d: answer.d } : null;
    const m: FromPhone = { t: 'in', id: padId, i }; if (!tell(m)) queue.push(m);
  },
  boop() { const n = performance.now(); hops = Math.min(4, hops + (n - hopped) / 900); hopped = n; if (hops < 1) return; hops--; tell({ t: 'boop' }); }, play, buzz,
  // not in the same breath: two quick taps on "That's me!" are one decision
  swap() { if (free && !selfie && performance.now() - chosen > 900) { play('pop'); other(); } },
};
/** a hop and three flaps in quick succession, then about one a second: thirty bored thumbs must not flood the TV */
let hops = 4, hopped = 0;
let queue: FromPhone[] = [];

/** a pad that arrived before we knew who we are */
let early: [number, Pad] | null = null;
/** what the pad on screen has been told so far */
let shown: Record<string, unknown> = {}, answer: Input | null = null;
function mount(id: number, pad: Pad) {
  if (id === padId) {
    // the TV repeats the current pad after a reconnect. Whatever changed while we were away, such as a button that was unlocked, is news
    const news: Record<string, unknown> = {}; for (const [k, v] of Object.entries(pad)) if (JSON.stringify(v) !== JSON.stringify(shown[k])) news[k] = v;
    if (Object.keys(news).length) { Object.assign(shown, news); widget?.update?.(news); }
    if (answer) tell({ t: 'in', id, i: answer }); return;
  }
  if (!me) { early = [id, pad]; return; }
  idle = pad.k === 'wait';
  if (selfie) {
    // nothing is happening yet, so let them finish. Only without a television a page as tall as the phone hides the very picture that explains the game
    if (free || (idle && !(NEAR && me.d && selfie.el.classList.contains('tall')))) return;
    decide();
  } else if (!idle && !free && !me.d && !doodle) lucky();
  widget?.close?.();
  padId = id; shown = { ...pad }; answer = null;
  const make = pad.k === 'custom' ? CUSTOM[pad.kind] : PADS[pad.k];
  if (!make) { widget = null; return; }
  widget = make(pad as never, ctx);
  if ('calm' in pad && pad.calm) { const el = widget.el; el.classList.add('calm'); setTimeout(() => el.classList.remove('calm'), 900); }
  show(widget.el, pad.k === 'wait' && pad.up ? 'dark' : 'mine');
  if (pad.k !== 'wait') { play('chime'); buzz(35); }
  faceless();
}
/**
 * Nothing is going on, and this person has no contestant: the page was thrown away while they were drawing it. Or the TV remembers a
 * drawing from another evening, which nobody should have to wear a second time only because they were not asked.
 */
function faceless() { if (free && idle && me && !selfie && (me.d ? unsure && !me.d.n : !doodle || unsure)) askDoodle(); }

/** The curtain opens: whoever is nobody yet takes whatever is on the paper, the drawing from last time, or a surprise. */
function decide() {
  const s = selfie; selfie = null; s?.close?.();
  if (!doodle) { if (!asBefore()) lucky(); } else if (fresh && (NEAR || unsure)) { unsure = false; hello(); }
}

function fx(f: Fx) {
  if (f.v) buzz(f.v);
  if (f.s && (!NEAR || NEAR.loud === false)) play(f.s); // where the show itself can be heard, it makes the same noise at the same time
  // the longest word decides: CHAMPION has to fit on a small phone too
  const long = Math.max(1, ...(f.m ?? '').split(' ').map(x => x.length)), size = Math.floor(Math.min(150, innerWidth * Math.min(0.21, 1.2 / long), NEAR ? innerHeight * 0.3 : 999));
  if (f.f || f.m) { const el = h('div.flash', { style: `background:${f.f ?? 'rgba(20,16,26,.8)'};color:${f.f ? inkOn(f.f) : '#fff'}` }, f.m ? h('b', { style: `font-size:${size}px` }, f.m) : null, f.sub ? h('span', null, f.sub) : null); app.append(el); setTimeout(() => el.remove(), f.ms ?? 1100); }
}

// ---------------------------------------------------------------- host controls
let hostCan: string[] = [], hostNote = '', heirs: [number, string][] = [], free = false;
const HOST: Record<string, [string, string]> = { menu: ['Choose the next game…', 'pale'], rules: ['Settings…', 'pale'], pause: ['Pause', 'pale'], resume: ['Carry on', 'go'], skip: ['Skip this event', 'pale'], ban: ['Never play this one again', 'pale'], bots: ['Add a house player', 'pale'], nobots: ['Remove house players', 'pale'], pass: ['Change the host…', 'pale'], end: ['End the show here', 'warn'] };
function openHost() {
  const close = () => veil.remove();
  const one = (k: string) => { const [t, c] = HOST[k] ?? [k, 'pale']; return press(h('button.btn.' + c, null, t), () => { if (k === 'pass') { close(); openList('Who is in charge?', heirs.map(([s, n]) => ['to:' + s, n])); return; } if (k === 'menu' || k === 'rules') { close(); if (k === 'menu') openGames(); else openRules(); return; } tell({ t: 'host', do: k }); if (k !== 'bots') close(); }); };
  const veil = h('div.veil', { onclick: (e: Event) => { if (e.target === veil) close(); } }, h('div.card.host', null, h('div.who', null, h('div.mid', null, NEAR ? 'What shall we do?' : 'You are the host'), hostNote ? h('div.small', null, hostNote) : null),
    ...hostCan.filter(k => HOST[k]).map(one),
    h('div.row', null, press(h('button.btn.pale', null, 'Quieter'), () => tell({ t: 'host', do: 'vol-' })), press(h('button.btn.pale', null, 'Louder'), () => tell({ t: 'host', do: 'vol+' }))),
    press(h('button.btn', null, 'Close'), close)));
  app.append(veil);
}

/** the page with all the games, or the one with the settings, while it is open */
let games: ReturnType<typeof gamesSheet> | null = null, rules: ReturnType<typeof rulesSheet> | null = null;
const boss = (what: string) => { tell({ t: 'host', do: what }); };
function openGames() { games?.close(); games = gamesSheet(boss); app.append(games.el); }
function openRules() { rules?.close(); rules = rulesSheet(boss); app.append(rules.el); }
/** Somebody else is in charge now, or a show has begun. */
function shutSheets() { games?.close(); rules?.close(); }
/** closes the sheet behind the little face, which is of no use once a game is on */ let shutMe: (() => void) | null = null;

/** "Who are you tonight?" once more */
const other = () => { doodle = null; choose(); };
/** Somebody else in charge */
function openList(ask: string, list: [string, string][]) {
  const close = () => veil.remove(), veil = h('div.veil', { onclick: (e: Event) => { if (e.target === veil) close(); } }, h('div.card.host.scroll' + (NEAR ? '.tall' : ''), null, h('div.mid', null, ask), ...list.map(([id, n]) => press(h('button.btn.pale', null, n), () => { tell({ t: 'host', do: id }); close(); })), press(h('button.btn', null, 'Close'), close)));
  app.append(veil);
}
/** Between shows anybody may have a change of heart about their face. */
function openMe() {
  if (!free || selfie) { ctx.boop(); play('squeak'); return; }
  const close = shutMe = () => veil.remove(), veil = h('div.veil', { onclick: (e: Event) => { if (e.target === veil) close(); } }, h('div.card.host', null, h('div.mid', null, me?.name ?? ''), press(h('button.btn.go', null, 'Change my contestant'), () => { close(); if (free) other(); }), press(h('button.btn.pale', null, 'Change my name'), () => { close(); askName(); }), NEAR?.many ? press(h('button.btn.pale', null, 'Invite somebody else'), () => { close(); NEAR!.invite!(); }) : null, h('div.panel', null, toggle('Make it easier for me', 'Kinder rules, and nobody is told', !!me?.help, (el, fn) => press(el, fn), on => tell({ t: 'help', on })).el, ...ownToggles()), press(h('button.btn', null, 'Close'), close)));
  app.append(veil);
}

// ---------------------------------------------------------------- joining
const logo = (sm = false) => h('h1.logo' + (sm ? '.sm' : ''), { html: 'Worst<i>IN</i>Show' });

function askCode(err = '') {
  // the code belongs to the page around these buttons
  if (NEAR) { const away = (to: string) => press(h('button.btn', null, to ? 'Try again' : 'Start my own show'), () => { parent.location.href = to || '/phones'; }); show(h('div.join', null, logo(), h('div.mid', null, err || 'That did not work.'), away('/phones?' + code), away('')), 'plain'); return; }
  const box = h<HTMLInputElement>('input.field.code', { type: 'text', maxLength: 4, value: code, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, placeholder: 'ABCD', inputMode: 'text', enterKeyHint: 'go', 'aria-label': 'room code' });
  const go = () => { code = cleanCode(box.value); if (code.length === 4) { box.blur(); joined = false; fresh = true; connect(); } else play('no'); };
  box.addEventListener('input', () => { box.value = cleanCode(box.value); if (box.value.length === 4) go(); });
  box.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  // somebody who opens the short address on a laptop is most likely the one who is setting up the television
  const desk = innerWidth >= 900 && matchMedia('(pointer: fine)').matches;
  show(h('div.join', null, logo(), desk ? h('div.mid', null, 'Is this the big screen that everybody will look at?') : null, desk ? h('a.btn.go', { href: '/tv' }, 'Yes, open the show here') : null, h('div.mid', null, desk ? 'Or join in with the four letters of the show' : 'Type the four letters of the show'), box, h('div.err', null, err), press(h('button.btn' + (desk ? '.pale' : '.go'), null, 'Join'), go), desk ? null : h('div.small', null, 'No TV open yet? On the big screen go to ', h('b', null, location.host + '/tv')), h('a.btn.pale', { href: '/phones' }, 'Start a show without a TV'), h('a.btn.pale', { href: '/solo' }, 'Play alone here')), 'plain');
  if (!desk) setTimeout(() => box.focus(), 60);
}

const SILLY = ['Sir Wobbles', 'Big Mavis', 'Turbo Nan', 'Captain Gravy', 'Biscuit', 'Lord Socks', 'Pickle', 'Disco Ken', 'Aunty Chaos', 'Spud', 'Doctor Noodle', 'Princess Bus'];
function askName() {
  const box = h<HTMLInputElement>('input.field', { type: 'text', maxLength: 14, value: name, autocomplete: 'off', autocapitalize: 'words', spellcheck: false, placeholder: 'Your name', enterKeyHint: 'go', 'aria-label': 'your name' });
  const go = () => { const n = cleanName(box.value); if (!n) { play('no'); box.focus(); return; } name = n; store.set('name', n); box.blur(); scrollTo(0, 0); joined = true; const hold = selfie = { el: h('div') }; hello(); play('chime'); setTimeout(() => { if (selfie === hold) askDoodle(); /* or the TV has already said that this character is gone */ }, 180); };
  box.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  show(h('div.join', null, logo(true), h('div.mid', null, 'What should the announcer call you?'), box, press(h('button.btn.go', null, 'That is me'), go), press(h('button.btn.pale', null, 'Give me a silly one'), () => { box.value = SILLY[Math.floor(Math.random() * SILLY.length)]!; play('pop'); }), h('div.small', null, `Tip: use your real first name and the ${NEAR ? 'announcers' : 'TV'} will say it out loud.`)), 'plain');
  if (!name && !NEAR) setTimeout(() => box.focus(), 80); // on one phone the cover is still down, and a keyboard in front of it helps nobody
}

const SUBJECTS = ['Draw yourself as an animal', 'Draw yourself as a vegetable', 'Draw yourself as a monster', 'Draw yourself as a pudding', 'Draw yourself as a bird', 'Draw yourself as a robot', 'Draw yourself as a superhero', 'Draw yourself as a sandwich', 'Draw yourself as a fish', 'Draw yourself as a very important person'];
let subject = 0;
/** what waits on the paper: an unfinished portrait, in case the phone throws the page away while somebody answers a message, or the drawing of somebody who is trying on a character */
let draft: Doodle | null = null;
const put = (d: Doodle | null) => { draft = d; store.set('draft', d ? JSON.stringify({ at: Date.now(), d }) : ''); };
try { const q = JSON.parse(store.get('draft') || 'null') as { at: number; d: unknown } | null; if (q && Date.now() - q.at < 12 * 3.6e6) { const d = cleanDoodle(q.d); if (inkBox(d)) draft = d; } } catch { /* none */ }
/** Your contestant: picked, drawn, or the one from last time. */
function askDoodle() {
  widget?.close?.(); widget = null; // the certificate goes behind its button
  if (!me) { me = { name, c: '#e5342b', cn: 'Red', d: doodle, score: 0, rank: 0, of: 0, host: false }; }
  chrome();
  // whoever was the fox yesterday may find that somebody else is the fox today
  if (doodle?.n && gone.has(doodle.n)) { const s = STARS.find(q => q.id === doodle!.n), by = gone.get(doodle.n)!; doodle = null; pickOne(s && `${by} is the ${s.name} tonight. Pick somebody else!`); return; }
  if (doodle) {
    const keep = h('div.pad.still.tall', null, h('div.big', null, 'Is this still you?'), still(doodle, 420), press(h('button.btn.go', null, doodle.n ? 'Yes, that is me' : 'Yes, sadly'), () => { sure(); selfie = null; hello(); padId = -1; showWaiting(); }), ...(doodle.n ? [press(h('button.btn.pale', null, 'Somebody else tonight'), other)] // whoever did not like their drawing yesterday should see at once that there is another way
      : [h('div.two', null, press(h('button.btn.pale', null, 'Pick a character'), () => { doodle = null; pickOne(undefined, true); }), press(h('button.btn.pale', null, 'Draw again'), () => { doodle = null; drawOne(); }))]));
    selfie = { el: keep }; show(keep, 'mine'); return;
  }
  if (draft) drawOne(); else choose();
}
function choose() { widget?.close?.(); widget = null; const el = choice({ pick: () => pickOne(), draw: drawOne, stay: stay(), own: draft }); padId = -1; selfie = { el }; show(el, 'mine'); }
/** Whoever already is somebody can leave it at that. The TV then says once more what was on this phone. */
function stay() { return !me?.d ? undefined : () => { asBefore(); sure(); selfie = null; padId = -1; showWaiting(); hello(); }; }
/** Still the one that the TV knows. False for somebody who has not been anybody yet. */
function asBefore() { if (!me?.d) return false; doodle = me.raw ?? me.d; if (!doodle.n) own = doodle; fresh = false; return true; }
/** who has picked which of the ready made characters */
const gone = new Map<string, string>(); let shelf: Gallery | null = null;
function pickOne(sorry?: string, /** they have said that they do not want to be who they are */ keen = false) {
  const mine = shelf = gallery({ shoe: me!.c, gone, sorry, keen, draw: drawOne, stay: stay(), take(s) { shelf = null; if (s || !asBefore()) lucky(s); if (selfie !== mine) return; selfie = null; padId = -1; play('chime'); showWaiting(); } });
  widget?.close?.(); widget = null; padId = -1; selfie = mine; show(mine.el, 'mine');
}
/** how many strokes the character has that has just gone to the TV */ let sent = 0;
/** A page that has been open on the TV since before there were characters shows them as thin lines without any colour, and nobody would know why. */
function oldTv() { if (!sent || !me?.d || me.d.s.length !== sent) return; const old = !me.d.n; sent = 0; if (old && !document.querySelector('.oldtv')) { const el = press(h('div.card.oldtv', null, 'The TV is still showing an older page. Reload it there once, and everybody gets their colours!'), () => el.remove()); app.append(el); } }
/** This one, or whoever is still there when the show begins and nobody has been chosen. */
function lucky(s?: Star | null) {
  const left = STARS.filter(q => !gone.has(q.id)), one = s && !gone.has(s.id) ? s : left[Math.floor(Math.random() * left.length)];
  sent = one ? starOf(one.id)!.s.length : 0;
  // nobody left at all: then there are two of somebody, and the stage need not know
  const old = me?.raw ?? me?.d; put(old && !old.n ? old : draft ?? own);
  sure(); doodle = one ? starOf(one.id)! : { ...starOf(STARS[0]!.id)!, n: undefined }; fresh = true; store.set('doodle', JSON.stringify(doodle)); hello();
}
/** Drawn on the phone with a finger, before anything else. No timer: this one is yours to keep. */
function drawOne() {
  let leave = 0, w: Widget | null = null;
  const local: PadCtx = { ...ctx, me: me!, now: () => performance.now(), send(i) {
    if (i.w === 'again') { clearTimeout(leave); return; } // one more hat
    if (!i.d) return; const d = cleanDoodle(i.d); if (!inkBox(d)) return;
    // an unfinished one is put aside. When the show begins, only somebody who has nothing else goes on stage with it
    if (!i.done || (selfie !== w && me?.d)) { put(d); return; }
    sure(); own = doodle = d; fresh = true; put(null); store.set('doodle', JSON.stringify(d)); const mine = selfie;
    // on one phone the paper covers the green, and nobody should miss how their creature arrives there
    if (!NEAR) hello();
    clearTimeout(leave); leave = window.setTimeout(() => { if (padId < 0 && selfie === mine) { selfie = null; showWaiting(); hello(); } }, NEAR ? 1900 : 3000);
  }, boop() {}, play, buzz };
  const el = (w = PADS.draw({ k: 'draw', ask: SUBJECTS[subject]!, end: performance.now() + 3.6e6, done: 'Done!', look: true, keep: true, start: draft ?? undefined } as never, local)).el;
  // another question, never another sheet of paper. And a way out for whoever does not like what they see
  el.querySelector('.ask')!.append(h('div.links', null, press(h('button.link', null, 'Ask me something else'), () => { subject = (subject + 1) % SUBJECTS.length; el.querySelector('.ask b')!.textContent = SUBJECTS[subject]!; }), press(h('button.link', null, 'Pick a character'), () => pickOne())));
  el.querySelector<HTMLElement>('.bar')!.style.visibility = 'hidden';
  widget = null; padId = -1; selfie = w; show(el, 'mine');
}
function showWaiting() { const w = PADS.wait({ k: 'wait', msg: 'You are in!', sub: NEAR ? 'Tap your creature and look up.' : 'Tap your creature. Look at the TV.', boop: true } as never, fresh && doodle ? { ...ctx, me: { ...me!, d: doodle, raw: undefined } } : ctx); show(w.el, 'mine'); }

/** The TV does not recognise this phone but someone is missing: offer their seat back. */
function askWho(who: { slot: number; name: string; c: string; d: Doodle | null }[]) {
  show(h('div.join', null, h('div.big', null, 'Are you one of these?'), h('div.seats', null, ...who.map(w => press(h('button.card.seat', null, still(w.d, 160), w.name), () => { joined = true; name = w.name; doodle = w.d; tell({ t: 'hi', v: PROTO, was: w.slot }); }))), press(h('button.btn.go', null, 'No, I am new'), askName)), 'plain');
}

function hello() { mindful(); tell({ t: 'hi', v: PROTO, n: joined ? name : undefined, d: joined && fresh && (!unsure || doodle?.n) ? doodle : undefined, mind: choosing ? 1 : undefined, ...(NEAR?.many ? { pic: 1 as const, lead: FOLLOW ? undefined : 1 as const } : {}) }); }

// ---------------------------------------------------------------- connection
function connect() {
  link?.stop();
  me = null; padId = -1; early = null; selfie = null;
  const looking = h('div.mid', null, NEAR ? 'One moment…' : 'Finding the room…'); show(h('div.join', null, logo(), looking), 'plain');
  if (!ALONE) setTimeout(() => { if (looking.isConnected) looking.textContent = NEAR ? (link?.up ? 'The show is on somebody else’s phone, and they are looking at something else. Tell them to open it again!' : 'Still looking. Is this phone online?') : 'Still looking. Is this phone online? If it is, the TV knows what is wrong.'; }, 7000);
  // whoever ran the show does not come. A phone that has been in it before can do that just as well
  if (NEAR?.heir) setTimeout(() => { const carry = looking.isConnected && !tvHere ? NEAR!.heir!() : null; if (carry) looking.after(press(h('button.btn.go', null, 'Carry on from here'), carry)); }, 20000);
  link = new Link(() => `${wsBase()}/ws/${code}?role=phone&pid=${pid}`, {
    busy: !!NEAR?.many,
    open() { samples = []; hello(); syncClock(); if (games?.el.isConnected) games.again(); if (rules?.el.isConnected) rules.again(); },
    status(up) { app.classList.toggle('off', !up); if (up) document.querySelector('.lost')?.remove(); else if (me && !document.querySelector('.lost')) setTimeout(() => { if (link && !link.up && me && !document.querySelector('.lost')) app.append(h('div.card.lost', null, 'Reconnecting. Your seat is safe.')); }, 1200); },
    wedged() { location.reload(); },
    refused(c) {
      me = null; // no card about a lost line on top of this
      if (c === CLOSE.REPLACED) show(h('div.join', null, logo(), h('div.mid', null, 'You are playing in another tab on this phone.'), press(h('button.btn.go', null, 'Play here instead'), () => { /* the show has moved away as well */ if (NEAR?.many === 'lead') parent.location.reload(); else connect(); })), 'plain');
      else askCode(c === CLOSE.NO_ROOM ? (NEAR ? 'There is no show with this link any more.' : 'No show with these letters. Check them again!') : c === CLOSE.FULL ? 'That room is completely full.' : 'That did not work. Try again?');
    },
    text(raw) {
      if (raw === 'H0' || raw === 'H1') {
        tvHere = raw === 'H1'; document.querySelector('.lost')?.remove(); if (!tvHere) { if (me && !NEAR) app.append(h('div.card.lost', null, 'The TV has nodded off. Somebody poke the laptop!')); return; }
        // it may be a new page with a new clock that has never heard of whoever arrived while it was away. Nobody who is typing gets disturbed,
        // and whoever the TV has drawn already needs no introduction
        samples = []; syncClock(); if (joined ? fresh : !document.querySelector('.field')) hello(); return;
      }
      if (raw[0] === '~') return; // for the picture
      if (raw[0] === 'W') { const w = JSON.parse(raw.slice(1)) as { slot: number; stage: boolean }; slot = w.slot; tvHere = w.stage; if (!NEAR && location.pathname.slice(1).toUpperCase() !== code) history.replaceState(null, '', '/' + code + tail); return; }
      let m: ToPhone; try { m = JSON.parse(raw) as ToPhone; } catch { return; }
      if (m.t === 'clk') clocked(m.a, m.b);
      else if (m.t === 'me') { const back = !joined; me = m.me; joined = true; name = me.name; if (!selfie || !me.d) { if (!asBefore() && doodle && !selfie && !unsure && (back || !fresh)) { fresh = true; hello(); } } oldTv(); chrome(); flushQueue(); if (early) { const [i, p] = early; early = null; mount(i, p); } }
      else if (m.t === 'pad') mount(m.id, m.pad);
      else if (m.t === 'up') { if (m.id === padId) { Object.assign(shown, m.up); widget?.update?.(m.up); } }
      else if (m.t === 'fx') fx(m.fx);
      else if (m.t === 'host') { hostCan = m.can; hostNote = m.note ?? ''; heirs = m.heirs ?? []; next = m.go ?? []; if (!hostCan.length && !next.length) shutSheets(); if (free !== !!m.free) { free = !!m.free; if (!free) shutMe?.(); chrome(); } knobs(); faceless(); }
      else if (m.t === 'taken') {
        gone.clear(); for (const [id, n, s] of m.by) if (s !== slot) gone.set(id, n);
        if (m.late) { const s = STARS.find(q => q.id === doodle?.n); doodle = null; if (padId < 0 || free || idle) pickOne(`${m.late} was quicker${s ? ` and is the ${s.name} now` : ''}. Pick somebody else!`); else /* a game is on */ if (!asBefore()) lucky(); } else shelf?.news();
      }
      else if (m.t === 'now') { if (me && !me.d) { decide(); padId = -1; showWaiting(); } }
      else if (m.t === 'games') games?.take(m);
      else if (m.t === 'rules') rules?.take(m);
      else if (m.t === 'ask') { if (!joined) { if (m.who.length) askWho(m.who); else askName(); } }
      else if (m.t === 'hold') hold(m.on, m.b, m.why);
      // no television here: the show wants to be on this phone too
      else if (m.t === 'phones') { if (!NEAR) location.replace('/phones?' + code + tail); }
      else if (m.t === 'tv') { if (NEAR?.many) parent.location.replace('/' + code + tail); }
      else if (m.t === 'renew') { if (m.v <= PROTO) { tell({ t: 'v', v: PROTO }); return; } const v = String(m.v); try { if (sessionStorage.getItem('wis.v') === v) return; sessionStorage.setItem('wis.v', v); } catch { return; } location.reload(); }
      else if (m.t === 'slip') { offset -= m.ms; for (const s of samples) s.off -= m.ms; }
      else if (m.t === 'gone') { joined = false; fresh = true; me = null; askName(); }
    },
  });
}
function flushQueue() { const q = queue; queue = []; for (const m of q) if (m.t === 'in' && m.id === padId) tell(m); }

void slot; void view;
if (code.length === 4) connect(); else askCode();
// a stray back swipe should not throw anyone out of the game. On one phone the page around us sees to that
if (!NEAR) { addEventListener('pointerup', () => { if (!history.state) history.pushState({ in: 1 }, ''); }, { once: true }); addEventListener('popstate', () => { history.pushState({ in: 1 }, ''); }); }
