import { clamp } from '../shared/rng';
import { Clock } from './clock';
import { Sound } from './audio/audio';
import { Show, type Options } from './show';
import { h, Hud } from './ui/hud';
import { World } from './world/world';
import { choose } from './acts/choose';
import { duel, trial } from './acts/objection';
import { ROUNDS } from './programme';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const opt: Options = { bots: num('bots', 0), auto: q.has('auto'), only: (q.get('only') ?? '').split(',').filter(Boolean), host: q.get('host') ?? '', code: q.get('code') ?? undefined, seed: q.has('seed') ? num('seed', 1) : undefined, events: num('events', 4), fill: q.has('fill') };

const clock = new Clock(), hud = new Hud(clock), sound = new Sound(), world = new World(document.getElementById('world') as HTMLCanvasElement);
clock.speed = num('speed', 1); world.blind = q.has('blind');
let show: Show;

// ------------------------------------------------------------ frame loop, with an eye on slow laptops
let last = performance.now(), slowFrames = 0, okFrames = 0;
function frame() {
  requestAnimationFrame(frame);
  const n = performance.now(), real = Math.min(0.1, (n - last) / 1000); last = n;
  const dt = clock.tick();
  show?.frame(dt);
  // before drawing, never after: changing the size wipes the picture
  if (!q.has('auto') && !document.hidden) { if (real > 0.03) { slowFrames++; okFrames = 0; } else if (++okFrames > 90) slowFrames = 0; if (slowFrames > 45 && world.quality > 0.5) { world.setQuality(Math.max(0.5, world.quality - 0.2)); slowFrames = 0; } }
  world.frame(dt === 0 && clock.paused ? 0 : Math.min(dt || real, 0.1)); hud.frame();
}

async function begin() {
  await Promise.all([document.fonts.load('400 40px Abril'), document.fonts.load('800 40px Shantell')]).catch(() => {});
  show = new Show(clock, world, hud, sound, opt);
  Object.assign(window, { wis: { show, clock, world, sound, hud, acts: { choose, trial, duel }, ROUNDS } });
  hud.shut = true; const curtain = document.querySelector('.curtain')!; curtain.classList.add('shut', 'moving');
  requestAnimationFrame(frame);
  if (!opt.auto) await gate();
  void show.run();
}

/** Browsers stay silent until somebody clicks, so make the click feel like opening night. */
function gate(): Promise<void> {
  return new Promise(ok => {
    const go = () => { removeEventListener('keydown', key); sound.unlock(); sound.play('fanfare'); if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); el.remove(); ok(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    const el = h('div.gate', null, h('h1.logo', { html: 'Worst<i>IN</i>Show' }), h('div', null, 'The most prestigious competition for terrible drawings'), h('button.go', { onclick: go }, 'Open the doors'), h('div', { style: 'font-size:calc(34*var(--u));opacity:.85' }, 'Put this on the biggest screen you have and turn the sound up'));
    hud.root.append(el); addEventListener('keydown', key);
  });
}

// ------------------------------------------------------------ keyboard and mouse for whoever sits by the laptop
let sleepy = 0;
addEventListener('mousemove', () => { document.body.classList.remove('idle'); if (show?.phase === 'show') document.body.classList.add('awake'); clearTimeout(sleepy); sleepy = window.setTimeout(() => { document.body.classList.remove('awake'); document.body.classList.add('idle'); }, 2600); });
const ctl = h('div.card.ctl', null, h('button', { onclick: () => show.pause(!clock.paused) }, 'Pause'), h('button', { onclick: () => show.command('skip') }, 'Skip event'), h('button', { onclick: () => show.command('vol-') }, 'Quieter'), h('button', { onclick: () => show.command('vol+') }, 'Louder'), h('button', { onclick: () => { if (document.fullscreenElement) void document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); } }, 'Full screen'));
hud.root.append(ctl);
addEventListener('keydown', e => {
  if (!show || show.phase === 'gate' || e.repeat) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (clock.paused) show.pause(false); else if (show.phase === 'show') show.pause(true); else show.command('start'); }
  else if (e.key === 'n' || e.key === 'ArrowRight') show.command('skip'); else if (e.key === 'b') show.command('bots'); else if (e.key === 'ArrowUp') show.command('vol+'); else if (e.key === 'ArrowDown') show.command('vol-'); else if (e.key === 'f') document.documentElement.requestFullscreen?.().catch(() => {});
});
// a hidden tab stops animating: pause properly instead of falling behind
document.addEventListener('visibilitychange', () => { if (document.hidden && show?.phase === 'show' && !opt.auto) show.pause(true); });
let lock: { released: boolean } | null = null;
async function awake() { if (document.hidden || (lock && !lock.released)) return; try { lock = await (navigator as unknown as { wakeLock: { request(t: string): Promise<{ released: boolean }> } }).wakeLock.request('screen'); } catch { /* not allowed */ } }
document.addEventListener('visibilitychange', () => void awake()); addEventListener('click', () => void awake());
void clamp;
void begin();
