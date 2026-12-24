import '../shared/old';
import { NEAR } from '../shared/near';
import { STEADY } from '../shared/steady';
import { Beat } from './beat';
import { clamp } from '../shared/rng';
import { Clock } from './clock';
import { Sound } from './audio/audio';
import { Net } from './net';
import { Show, type Options } from './show';
import { h, Hud } from './ui/hud';
import { World } from './world/world';
import { choose } from './acts/choose';
import { duel, trial } from './acts/objection';
import { ROUNDS } from './programme';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const opt: Options = { bots: num('bots', 0), auto: q.has('auto'), only: (q.get('only') ?? '').split(',').filter(Boolean), host: q.get('host') ?? '', code: q.get('code') ?? undefined, seed: q.has('seed') ? num('seed', 1) : undefined, events: num('events', NEAR ? 3 : 4), fill: q.has('fill'), edition: q.get('edition') ?? undefined, venue: q.has('venue') ? num('venue', 0) : undefined, traps: (q.get('traps') ?? '').split(',').filter(Boolean), played: (q.get('played') ?? '').split(',').filter(Boolean), rules: { ...Object.fromEntries((q.get('rules') ?? '').split(',').filter(Boolean).map(s => s.split(':')).map(([k, v]) => [k, Number(v)])), ...(q.has('level') ? { lvl: num('level', 0) } : {}), ...(q.has('length') ? { len: num('length', 0) } : {}) }, help: (q.get('help') ?? '').split(',').filter(Boolean) };

document.getElementById('boot')?.remove();
const clock = new Clock(), hud = new Hud(clock), sound = new Sound(), world = stage();
clock.speed = num('speed', 1); world.blind = q.has('blind');
let show: Show;
/** in a show on several phones the time comes in equal steps */
const beat = STEADY ? new Beat(clock, world, { step() { const dt = clock.step(); show.frame(dt); world.step(dt); hud.frame(); }, hear: h => show.hear(h), print: parts => show.print(parts) }) : null;
if (beat) opt.hear = h => beat.hear(h);
if (beat && q.has('trail')) { beat.trail = []; beat.every = num('trail', 30) || 30; }
/** No graphics, no show: say so instead of leaving an empty red screen. */
function stage(): World {
  try { return new World(document.getElementById('world') as HTMLCanvasElement, q.has('draft')); }
  catch (e) { hud.root.append(h('div.gate', null, h('h1.logo', { html: 'Worst<i>IN</i>Show' }), h('div', null, 'This browser cannot draw the show.'), h('div', { style: 'font-size:calc(40*var(--u));max-width:70%' }, 'Switch on graphics acceleration in its settings and restart it, or open this page in another browser or on another computer.'))); NEAR?.broken(); throw e; }
}

// ------------------------------------------------------------ frame loop, with an eye on slow laptops
let last = performance.now(), slowFrames = 0, okFrames = 0, pace = 1 / 60;
function frame() {
  requestAnimationFrame(frame);
  const n = performance.now(), real = Math.min(0.1, (n - last) / 1000); last = n;
  const dt = beat ? 0 : clock.tick();
  if (!beat) show?.frame(dt);
  // before drawing, never after: changing the size wipes the picture
  // the start page is an empty stage, so its pace is the pace of the screen itself: a TV with 30 pictures a second is not a slow laptop
  if (show?.phase === 'gate') { if (!document.hidden) pace += (real - pace) * 0.1; }
  else if (!q.has('auto') && !document.hidden) { if (real > Math.max(0.03, Math.min(pace, 0.036) * 1.2)) { slowFrames++; okFrames = 0; } else if (++okFrames > 90) slowFrames = 0; if (slowFrames > 45 && world.quality > 0.5 && !world.pinned) { world.setQuality(Math.max(0.5, world.quality - 0.2)); slowFrames = 0; } }
  if (NEAR) world.blind = NEAR.covered; // nobody can see it, so save the battery
  // the picture shows where the last step has led to, and the next steps come right after it
  if (beat) { if (show) beat.frame(real); world.draw(); return; }
  world.frame(dt === 0 && clock.paused ? 0 : Math.min(dt || real, 0.1)); hud.frame();
}

async function begin() {
  await Promise.all([document.fonts.load('400 40px Abril'), document.fonts.load('800 40px Shantell')]).catch(() => {});
  show = new Show(clock, world, hud, sound, opt); clock.onSlip = ms => show.slipped(ms);
  Object.assign(window, { wis: { show, beat, clock, world, sound, hud, acts: { choose, trial, duel }, ROUNDS } });
  hud.shut = true; const curtain = document.querySelector('.curtain')!; curtain.classList.add('shut', 'moving');
  requestAnimationFrame(frame);
  if (NEAR) await cue(NEAR); else if (!opt.auto) await gate();
  void show.run();
}

/** On one phone the page around us has the button that opens the doors, and every press down there keeps the sound awake up here. */
function cue(near: NonNullable<typeof NEAR>): Promise<void> {
  return new Promise(ok => near.enter({ unlock() { if (!sound.ctx || !clock.paused) void sound.unlock(); }, begin() { void sound.unlock().then(() => sound.play('fanfare')); ok(); } }));
}

/** Browsers stay silent until somebody clicks, so make the click feel like opening night. */
function gate(): Promise<void> {
  return new Promise(ok => {
    const go = () => { removeEventListener('keydown', key); void sound.unlock().then(() => sound.play('fanfare')); void awake(); if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); el.remove(); ok(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    const open = h('button.go', { onclick: go }, 'Open the doors'), hint = h('div', { style: 'font-size:calc(40*var(--u));opacity:.9' }, 'Put this on the biggest screen you have and turn the sound up');
    const el = h('div.gate', null, h('h1.logo', { html: 'Worst<i>IN</i>Show' }), h('div', null, 'The most prestigious competition for terrible drawings'), open, hint, h('a', { href: '/host', target: '_blank', style: 'position:absolute;top:calc(34*var(--u));right:calc(44*var(--u));color:#ffe9b8;font-size:calc(32*var(--u))' }, 'How to host, and rosettes to print'));
    // a phone can be the big screen for people around a table, but most likely somebody is here alone
    if (matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600) el.append(h('a.go.on.solo', { href: '/solo' }, 'Only you? Play on this phone'));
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
addEventListener('keydown', e => {
  if (!show || show.phase === 'gate' || e.repeat) return;
  if (document.querySelector('.setup')) { if (e.key === 'Escape' || e.key === 's') show.openSettings(); return; }
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (clock.paused) show.pause(false); else if (show.phase === 'show' || (show.phase === 'end' && e.key === ' ')) show.pause(true); else show.command('start'); }
  else if (e.key === 'n' || e.key === 'ArrowRight') show.command('skip'); else if (e.key === 'b') show.command('bots'); else if (e.key === 's') show.openSettings(); else if (e.key === 'g') show.command('menu'); else if (e.key === 'Escape') show.command('menu-'); else if (e.key === 'ArrowUp') show.command('vol+'); else if (e.key === 'ArrowDown') show.command('vol-'); else if (e.key === 'f') document.documentElement.requestFullscreen?.().catch(() => {});
});
// a hidden tab stops animating: pause properly instead of falling behind
document.addEventListener('visibilitychange', () => { if (document.hidden && show?.phase === 'show' && !opt.auto) show.pause(true); });
// a phone in a pocket keeps on playing the band, so between two shows the sound goes away with the page
if (NEAR) document.addEventListener('visibilitychange', () => { if (show && show.phase !== 'gate' && !clock.paused) sound.pause(document.hidden); });
let lock: { released: boolean } | null = null;
async function awake() { if (document.hidden || (lock && !lock.released)) return; try { lock = await (navigator as unknown as { wakeLock: { request(t: string): Promise<{ released: boolean }> } }).wakeLock.request('screen'); } catch { /* not allowed */ } }
document.addEventListener('visibilitychange', () => void awake()); addEventListener('click', () => { void awake(); if (sound.ctx && !clock.paused) void sound.unlock(); });
void clamp;
void begin();
