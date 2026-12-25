import '../shared/old';
import { ALONE, NEAR } from '../shared/near';
import { STEADY } from '../shared/steady';
import { Beat } from './beat';
import { clamp } from '../shared/rng';
import { Clock, Skip } from './clock';
import { Sound } from './audio/audio';
import { Net } from './net';
import { Show, type Options } from './show';
import { h, Hud } from './ui/hud';
import { World } from './world/world';
import { choose } from './acts/choose';
import { duel, trial } from './acts/objection';
import { FINALS, ROUNDS } from './programme';
import { Follow, Lead, type Stage } from './tape';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const opt: Options = { bots: num('bots', 0), stars: q.has('stars') ? num('stars', 0) : undefined, auto: q.has('auto'), only: (q.get('only') ?? '').split(',').filter(Boolean), host: q.get('host') ?? '', code: q.get('code') ?? undefined, seed: q.has('seed') ? num('seed', 1) : undefined, events: num('events', ALONE ? 3 : 4), fill: q.has('fill'), edition: q.get('edition') ?? undefined, venue: q.has('venue') ? num('venue', 0) : undefined, traps: (q.get('traps') ?? '').split(',').filter(Boolean), finale: q.get('final') ?? undefined, own: q.has('own'), played: (q.get('played') ?? '').split(',').filter(Boolean), rules: { ...Object.fromEntries((q.get('rules') ?? '').split(',').filter(Boolean).map(s => s.split(':')).map(([k, v]) => [k, Number(v)])), ...(q.has('level') ? { lvl: num('level', 0) } : {}), ...(q.has('length') ? { len: num('length', 0) } : {}) }, help: (q.get('help') ?? '').split(',').filter(Boolean) };

document.getElementById('boot')?.remove();
// whoever was still waiting for something when the host moved on: nothing is wrong
addEventListener('unhandledrejection', e => { if (e.reason instanceof Skip) e.preventDefault(); });
const clock = new Clock(), hud = new Hud(clock), sound = new Sound(), world = stage();
clock.speed = num('speed', 1); world.blind = q.has('blind');
let show: Show;
/** In a show on several phones the time comes in equal steps. One phone runs it and tells the others what happens, and they follow (src/stage/tape.ts). */
const act: Stage = {
  step() { const dt = clock.step(); show.frame(dt); world.step(dt); hud.frame(); }, hear: h => show.hear(h), print: parts => show.print(parts),
  snap: () => show.snap(), load: text => show.place(text), leave: () => show.leave(), rush: on => sound.rush(on),
};
/** which version of the show a page has: the name of its script */
const version = (page: string) => /stage-\w+(?=\.js)/.exec(page)?.[0] ?? '', mine = version(document.documentElement.innerHTML);
const lead = NEAR?.many === 'lead' ? new Lead(clock, () => show.snap(), () => show.net.pass, mine) : null, follow = NEAR?.many === 'follow' ? new Follow(clock, world, act, (k, i) => NEAR!.ask!(k, i), p => NEAR!.trust!(p), mine, () => void mixed()) : null;
const beat = follow ?? (STEADY ? new Beat(clock, world, act) : null);
if (follow) { opt.agree = text => follow.agree(text); opt.next = async () => (await follow.next()).free; }
else if (beat) {
  opt.hear = h => beat.hear(h); opt.agree = async text => { lead?.mark(text); return text; }; opt.rest = () => lead?.rest();
  if (lead) { beat.note = h => lead.note(h); opt.look = (slot, k, i) => lead.look(slot, k, i); opt.gone = slot => lead.gone(slot); }
}
/** Why nothing moves on this phone, or everything at once. */
let word: HTMLElement | null = null, said = '', hush = 0, heard = 0, /** the cover of this phone is gone */ seated = false;
function explain(f: Follow, real: number) {
  // seconds without a word from the leader. Those in which this phone was asleep itself do not count
  if (heard !== f.last) { heard = f.last; hush = 0; } else hush += real;
  // in the middle of an event nobody goes away for long. In a break, or while they send somebody the link, it takes a little more patience
  const on = show.phase === 'show', who = show.leader?.name, gone = hush > (on && !clock.paused ? 25 : 75), carry = gone ? NEAR!.heir!() : null;
  const says = gone ? `The show runs on ${who ? `the phone of ${who}` : 'another phone'}, and it cannot be reached. ${carry ? 'Wait for it, or carry on from here.' : 'Ask them to open it again!'}` : clock.paused ? '' : hush > (on ? 4.5 : 12) ? `Waiting for ${who ?? 'the show'}.` : f.behind > 260 || (f.rushing && said) ? 'Catching up with the others.' : ''; if (says === said) return; said = says;
  word?.remove(); word = says ? h(gone ? 'div.pause.gone' : 'div.pause', null, h('b.show', null, 'One moment!'), says) : null; if (!word) return;
  if (carry) word.append(h('div', null, h('button.go.on', { onclick: carry }, `Carry on without ${who ?? 'them'}`))); hud.root.append(word);
}
/** The phone that runs the show has another version of it: one of the two pages has been open since before the last repairs, and they would play slightly different shows. */
let asked = -1e9;
async function mixed() {
  if (performance.now() - asked < 60000) return; asked = performance.now();
  const now = version(await fetch('/tv', { cache: 'no-store' }).then(r => (r.ok ? r.text() : ''), () => '')); if (!now) return;
  if (now !== mine) NEAR!.renew!(now); else hud.toast(`${show.leader?.name ? 'The phone of ' + show.leader.name : 'The first phone'} still has an old page open. Reload it there once!`, '#ff7f1f', 12);
}
/** the leader tells the others what they have missed */
function post() { if (lead && show) for (const l of lead.letters(performance.now())) show.net.tell(l.to, l.line); }
if (beat && q.has('trail')) { beat.trail = []; beat.every = num('trail', 30) || 30; }
/** No graphics, no show: say so instead of leaving an empty red screen. */
function stage(): World {
  try { return new World(document.getElementById('world') as HTMLCanvasElement, q.has('draft')); }
  catch (e) { hud.root.append(h('div.gate', null, h('h1.logo', { html: 'Worst<i>IN</i>Show' }), h('div', null, 'This browser cannot draw the show.'), h('div', { style: 'font-size:calc(40*var(--u));max-width:70%' }, 'Switch on graphics acceleration in its settings and restart it, or open this page in another browser or on another computer.'))); NEAR?.broken(); throw e; }
}

// ------------------------------------------------------------ frame loop, with an eye on slow laptops
let last = performance.now(), slowFrames = 0, okFrames = 0, pace = 1 / 60, lull = 0, missed = 0;
function frame() {
  requestAnimationFrame(frame);
  const n = performance.now(), real = Math.min(0.1, (n - last) / 1000); last = n;
  const dt = beat ? 0 : clock.tick();
  if (!beat) show?.frame(dt);
  // before drawing, never after: changing the size wipes the picture
  // the start page is an empty stage, so its pace is the pace of the screen itself: a TV with 30 pictures a second is not a slow laptop
  if (show?.phase === 'gate') { if (!document.hidden) pace += (real - pace) * 0.1; }
  else if (!q.has('auto') && !document.hidden) { if (real > Math.max(0.03, Math.min(pace, 0.036) * 1.2)) { slowFrames++; okFrames = 0; } else if (++okFrames > 90) slowFrames = 0; if (slowFrames > 45 && world.quality > 0.5 && !world.pinned) { world.setQuality(Math.max(0.5, world.quality - 0.2)); slowFrames = 0; } }
  if (NEAR) world.blind = NEAR.covered || q.has('blind'); // nobody can see it, so save the battery
  // the picture shows where the last step has led to, and the next steps come right after it
  if (beat) {
    if (show) beat.frame(real);
    // a pause has no steps, but whoever waits for a host who has left wants to know how long
    if (!follow && clock.paused) { if ((lull += real) > 1) { beat.hear(['tock', lull]); lull = 0; } } else lull = 0;
    post(); if (follow && seated) explain(follow, real); if (!follow?.rushing || ++missed % 4 === 0) world.draw(); return;
  }
  world.frame(dt === 0 && clock.paused ? 0 : Math.min(dt || real, 0.1)); hud.frame();
}

async function begin() {
  await Promise.all([document.fonts.load('400 40px Abril'), document.fonts.load('800 40px Shantell'), STEADY ? sound.sure() : null]).catch(() => {});
  show = new Show(clock, world, hud, sound, opt); clock.onSlip = ms => show.slipped(ms);
  Object.assign(window, { wis: { show, beat, lead, follow, clock, world, sound, hud, acts: { choose, trial, duel }, ROUNDS, FINALS } });
  hud.shut = true; const curtain = document.querySelector('.curtain')!; curtain.classList.add('shut', 'moving');
  requestAnimationFrame(frame);
  if (NEAR?.many === 'lead' && NEAR.room) { const tellRoom = () => { if (show.joinInfo.code) NEAR!.room!(show.joinInfo.code, show.players.filter(p => !p.bot).map(p => p.name)); else setTimeout(tellRoom, 60); }; tellRoom(); }
  if (NEAR) await cue(NEAR); else if (!opt.auto) await gate();
  seated = true;
  void show.run();
  if (follow) NEAR!.mirror!({ take: l => follow.take(l), back: () => follow.back(), time: () => follow.when, silent: () => (performance.now() - follow.last) / 1000, late: () => follow.rushing });
}

/** On one phone the page around us has the button that opens the doors, and every press down there keeps the sound awake up here. */
function cue(near: NonNullable<typeof NEAR>): Promise<void> {
  return new Promise(ok => near.enter({
    unlock() { if (near.loud !== false && (!sound.ctx || !clock.paused)) void sound.unlock(); }, noise(on) { sound.mute(!on); },
    begin() { if (near.loud === false) sound.mute(true); else void sound.unlock().then(() => sound.play('fanfare')); ok(); },
  }));
}

/** Browsers stay silent until somebody clicks, so make the click feel like opening night. */
function gate(): Promise<void> {
  return new Promise(ok => {
    const go = () => { removeEventListener('keydown', key); void sound.unlock().then(() => sound.play('fanfare')); void awake(); if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); el.remove(); ok(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    const open = h('button.go', { onclick: go }, 'Open the doors'), hint = h('div', { style: 'font-size:calc(40*var(--u));opacity:.9' }, 'Put this on the biggest screen you have and turn the sound up');
    const el = h('div.gate', null, h('h1.logo', { html: 'Worst<i>IN</i>Show' }), h('div', null, 'The most prestigious competition for terrible drawings'), open, hint, h('a.on', { href: '/host', target: '_blank', style: 'position:absolute;top:calc(34*var(--u));right:calc(44*var(--u));color:#ffe9b8;font-size:calc(32*var(--u))' }, 'How to host, and rosettes to print'));
    // a phone can be the big screen for people around a table, but most likely there is no television here
    if (matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600) el.append(h('div.notv', null, h('a.go.on', { href: '/phones' }, 'No TV? Play on your phones'), h('a.go.on.pale', { href: '/solo' }, 'Only you?')));
    hud.root.append(el); addEventListener('keydown', key);
    // the same people as last time, or a new crowd? The relay needs a moment to remember
    let looks = 0; const look = setInterval(() => {
      const l = show.players.filter(p => !p.bot).map(p => p.name); if (!el.isConnected || ++looks > 40) { clearInterval(look); return; } if (!l.length) return; clearInterval(look);
      open.textContent = 'Welcome back!'; hint.replaceChildren(`${l.slice(0, 5).join(', ')}${l.length > 5 ? ` and ${l.length - 5} more` : ''} ${l.length > 1 ? 'are' : 'is'} still here from last time.`, h('br'), h('button.go.small.on', { style: 'margin-top:calc(22*var(--u))', onclick: () => { Net.forget(); location.reload(); } }, 'No, start fresh with new people'));
    }, 250);
  });
}

// ------------------------------------------------------------ keyboard and mouse for whoever sits by the laptop
let sleepy = 0;
addEventListener('mousemove', () => { document.body.classList.remove('idle'); if (show?.phase === 'show') document.body.classList.add('awake'); clearTimeout(sleepy); sleepy = window.setTimeout(() => { document.body.classList.remove('awake'); document.body.classList.add('idle'); }, 2600); });
const ctl = h('div.card.ctl', null, h('button', { onclick: () => show.pause(!clock.paused) }, 'Pause'), h('button', { onclick: () => show.command('skip') }, 'Skip event'), h('button', { onclick: () => show.command('vol-') }, 'Quieter'), h('button', { onclick: () => show.command('vol+') }, 'Louder'), h('button', { onclick: () => show.openSettings() }, 'Settings'), h('button', { onclick: () => { if (document.fullscreenElement) void document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); } }, 'Full screen'));
if (!NEAR) hud.root.append(ctl);
/** whatever is pressed at the laptop */
const tell = (what: string) => { if (opt.hear) opt.hear(['do', what]); else show.command(what); };
addEventListener('keydown', e => {
  if (!show || show.phase === 'gate' || e.repeat || follow) return;
  if (document.querySelector('.setup')) { if (e.key === 'Escape' || e.key === 's') show.openSettings(); return; }
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (clock.paused) show.pause(false); else if (show.phase === 'show' || (show.phase === 'end' && e.key === ' ')) show.pause(true); else tell('start'); }
  else if (e.key === 'n' || e.key === 'ArrowRight') tell('skip'); else if (e.key === 'b') tell('bots'); else if (e.key === 's') show.openSettings(); else if (e.key === 'g') tell('menu'); else if (e.key === 'Escape') tell('menu-'); else if (e.key === 'ArrowUp') tell('vol+'); else if (e.key === 'ArrowDown') tell('vol-'); else if (e.key === 'f') document.documentElement.requestFullscreen?.().catch(() => {});
});
// a hidden tab stops animating: pause properly instead of falling behind
let away = false;
document.addEventListener('visibilitychange', () => {
  if (!show || opt.auto || follow) return;
  if (document.hidden) {
    if (show.phase !== 'show' || clock.paused) return; if (!lead) { show.pause(true); return; }
    // the others hear about it before this phone falls asleep, and when it is back everything goes on by itself
    away = true; show.pause(true, 'One moment!', `${(lead ? show.leader : show.host)?.name ?? 'The host'} has to look at something else.`); beat!.settle(); lead.hurry(); post();
  } else if (away) back(1700);
});
/** Everything goes on by itself, as soon as somebody can hear it: the line is often dead after a nap, and it takes a second and a half to find that out */
function back(ms: number) { setTimeout(() => { if (document.hidden || !away) return; if (!show.net.up) { back(250); return; } away = false; show.pause(false); }, ms); }
// a phone in a pocket keeps on playing the band, so between two shows the sound goes away with the page
if (NEAR) document.addEventListener('visibilitychange', () => { if (show && (follow || show.phase !== 'gate') && !clock.paused) sound.pause(document.hidden); });
let lock: { released: boolean } | null = null;
async function awake() { if (document.hidden || (lock && !lock.released)) return; try { lock = await (navigator as unknown as { wakeLock: { request(t: string): Promise<{ released: boolean }> } }).wakeLock.request('screen'); } catch { /* not allowed */ } }
document.addEventListener('visibilitychange', () => void awake()); addEventListener('click', () => { void awake(); if (sound.ctx && !clock.paused) void sound.unlock(); });
void clamp;
void begin();
