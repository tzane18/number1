import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { h } from '../ui/hud';
import type { Puppet } from '../world/puppet';
import { Album, Darkroom } from './_photo_frame';
import { plan, studio, wallTop, type Studio, type Thing } from './_photo_set';

/**
 * Say Cheese! Hold, and your noodle legs grow until your knees fold. Be tall at the instant of the flash.
 * How tall somebody is, is never stored: `legs` works it out from the moments at which the thumb really moved, so a press that
 * arrives late changes the past and nothing else. The flash is planned, and the TV waits in the white until everybody has been heard.
 */
interface Press { t: number; v: boolean }
/** what the legs were doing at one instant. `up` is when they left the bench, `fell` when the knees folded, both in ms */
interface Legs { st: 'sit' | 'up' | 'fell'; /** 0 on the bench, 1 as long as they get */ f: number; up: number; fell: number; /** how high they were when it went wrong */ from: number; /** 0..1 how tired */ tired: number }
interface Sitter {
  p: Player; u: Puppet; i: number; row: number; x: number; z: number; base: number; cap: number; slack: number;
  ev: Press[]; start: Legs; t0: number; held: boolean; now: Legs; /** what is drawn, which catches up with the truth in a tenth of a second */ f: number; dir: number; seen: number; warned: number; folds: number; sad: number;
  marks: { f: number; flat: boolean; age: number; pts: number; over: string; /** where they stood in the picture */ x: number }[]; sum: number;
  toldAt: number; /** the meter on the phone, as last sent */ told: number; last: string;
}
type Trick = 'steady' | 'hiccup' | 'sneeze' | 'nap' | 'half' | 'peek';
interface Cue { at: number; say: string; do?: 'count' | 'hic' | 'ah' | 'choo' | 'nap' | 'wake' | 'out' | 'in' }
interface Shoot { trick: Trick; thing: Thing['id'] | null; beat: number; last: boolean }

/** back on the bench this long after the knees have folded: a fall, a while over the wall, and the way back */
const FALL = 520, LIE = 1250, BACK = 1750, SINK = 420, LATE = 0.42;
const SIT: Legs = { st: 'sit', f: 0, up: 0, fell: 0, from: 0, tired: 0 };

/** The whole game. Pure arithmetic on stamps: from state `s` at `t0`, through everything the thumb did, to `t`. */
function legs(s: Legs, t0: number, held: boolean, ev: readonly Press[], t: number, cap: number, slack: number): Legs {
  let { st, f, up, fell, from } = s, a = t0, on = held;
  const run = (b: number) => {
    while (a < b) {
      if (st === 'fell') { const e = fell + BACK; if (b < e) { a = b; return; } a = Math.max(a, e); st = 'sit'; f = 0; }
      else if (st === 'sit') { if (!on) { a = b; return; } st = 'up'; up = a; f = 0; }
      else if (on) { const e = Math.max(a, up + cap + slack); if (b < e) { f = Math.min(1, f + (b - a) / cap); a = b; return; } f = Math.min(1, f + (e - a) / cap); from = f; fell = e; a = e; st = 'fell'; }
      else { const e = a + f * SINK; if (b < e) { f -= (b - a) / SINK; a = b; return; } f = 0; st = 'sit'; a = e; }
    }
  };
  for (const q of ev) { if (q.t >= t) break; if (q.t > a) run(q.t); on = q.v; }
  run(t);
  return { st, f: st === 'fell' ? from : f, up, fell, from, tired: st === 'up' ? clamp((t - up) / cap) : 0 };
}

const NUMBER = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
let S: Studio;

const photo: Round = {
  id: 'photo', name: 'Say Cheese!', how: 'Hold to stretch. Be tall when it flashes.', mood: 'rhythm', thumb: 'btn', min: 2, max: 40, secs: 65, music: 'waltz', light: 'theatre',
  editions: [
    { id: 'wedding', name: 'The Wedding', note: 'Bride and groom are geese. Very tall geese.' },
    { id: 'ship', name: 'All Aboard', note: 'On a ship. Everything sways.' },
    { id: 'burst', name: 'The Moving Picture', note: 'Three flashes in a row. Stay up!' },
  ],
  lines: {
    'photo.title': [{ w: 'R', t: 'The photographer is a goat. He is very good.' }, { w: 'D', t: 'Everybody smile! Not like that.' }, { w: 'R', t: 'One wall. One family. No dignity.' }, { w: 'D', t: 'This one is going on the piano!' }],
    'photo.goat': [{ w: 'D', t: 'Did that goat go to school?' }, { w: 'R', t: 'He learned to count last Tuesday.' }, { w: 'R', t: 'An artist. Do not feed him the pictures.' }, { w: 'R', t: 'He was struck off for eating a hat.' }],
    'photo.still': [{ w: 'R', t: 'The family, relaxed.' }, { w: 'R', t: 'An ordinary Tuesday.' }, { w: 'R', t: 'Everybody at their best, sadly.' }, { w: 'R', t: 'Portrait of a wall, with visitors.' }, { w: 'R', t: 'The good one. For the piano.' }],
    'photo.fell': [{ w: 'R', t: 'The family, with a falling {p}.' }, { w: 'R', t: 'A lovely evening, and {p}.' }, { w: 'R', t: '{p}, resting.' }, { w: 'R', t: '{p} leaves early.' }, { w: 'R', t: 'Gravity, demonstrated by {p}.' }],
    'photo.heap': [{ w: 'R', t: 'The family, lying down.' }, { w: 'R', t: 'After lunch.' }, { w: 'R', t: 'Nobody was hurt. Several were surprised.' }],
    'photo.low': [{ w: 'R', t: 'A very nice wall.' }, { w: 'R', t: 'Wall, with ears.' }, { w: 'R', t: 'They were here a moment ago.' }],
    'photo.line': [{ w: 'R', t: 'Trousers, with relatives.' }, { w: 'R', t: 'Washing day at the castle.' }],
    'photo.goose': [{ w: 'R', t: 'The tall one is not related to us.' }, { w: 'R', t: 'Goose, with family.' }, { w: 'R', t: 'The goose takes after its mother.' }],
    'photo.hat': [{ w: 'R', t: 'A lovely hat. And some people.' }, { w: 'R', t: 'Down in front, madam.' }],
    'photo.cow': [{ w: 'R', t: 'Cow, with family.' }, { w: 'R', t: 'The cow and her staff.' }, { w: 'R', t: 'All of the cow. Some of the family.' }],
    'photo.last': [{ w: 'D', t: 'That is a lot of powder.' }, { w: 'R', t: 'Last picture. Do try to be in it.' }, { w: 'D', t: 'Is that a cow? That is a cow.' }],
    'photo.top': [{ w: 'R', t: 'Head and shoulders above us all, {p}.' }, { w: 'R', t: '{p}! Mostly leg.' }, { w: 'R', t: 'The tallest of the family: {p}.' }],
  },

  set(g) {
    const P = plan(g.players.length); S = studio(g, P); const w = g.world;
    w.look({ x: 0, y: 4.2, z: P.D * 0.25 + 9, lx: 0.4, ly: 2.2, lz: P.D * 0.25, fov: 32 }, 0); w.spread(P.W * 0.62);
  },

  async play(g) { const room = new Darkroom(g); try { await shoot(g, room); } finally { room.clear(); g.world.slow = 1; } },
};
export default photo;

async function shoot(g: Game, room: Darkroom) {
  const w = g.world, r = g.rng, { P, goat } = S, n = P.n, ship = g.edition === 'ship', burst = g.edition === 'burst', folk = new Set(g.cast);
  /** how large everybody is, and where the middle of a body is above its feet */
  const K = P.sc, middle = (u: Puppet) => (u.legLen * 0.86 + u.h * 0.42) * K;
  const CAP = g.tough(2800, 2350, 1950), quick = g.tough(1.12, 1, 0.92);

  // ---- tonight's pictures: the first is honest, the last is the great one, and what goes wrong in between is dealt out afresh
  const seen = g.memo('photo.seen', () => ({ times: 0 })), shoots: Shoot[] = [{ trick: 'steady', thing: null, beat: 1000, last: false }], mid = g.span(1, 2, 3);
  { const plain = seen.times === 0, tricks: Trick[] = plain ? ['hiccup', 'sneeze', ...r.shuffle<Trick>(['nap', 'half'])] : r.shuffle<Trick>(['hiccup', 'sneeze', 'nap', 'half']), things: (Thing['id'] | null)[] = plain ? ['line', 'goose', 'hat', null] : r.shuffle<Thing['id'] | null>(['line', 'goose', 'hat']).concat(null); if (g.length < 0 && plain && r.chance(0.5)) { tricks.reverse(); things.reverse(); tricks.sort((a, b) => Number(b === 'sneeze') - Number(a === 'sneeze')); things.sort((a, b) => Number(b === 'goose') - Number(a === 'goose')); }
    for (let i = 0; i < mid; i++) shoots.push({ trick: tricks[i]!, thing: g.edition === 'wedding' && things[i] === 'goose' ? 'hat' : things[i]!, beat: 840, last: false }); shoots.push({ trick: 'peek', thing: 'cow', beat: 1000, last: true }); seen.times++; }
  for (const s of shoots) s.beat *= quick;

  // ---- everybody behind the wall
  const order = r.shuffle(g.players), at: { row: number; x: number }[] = [];
  for (let i = 0; i < n; i++) { const row = Math.floor(i / P.per), here = Math.min(P.per, n - row * P.per); at.push({ row, x: ((i % P.per) - (here - 1) / 2) * P.gap + (P.rows > 1 ? (row % 2 ? 0.25 : -0.25) * P.gap : 0) }); }
  // people in the room get the front of the picture, extras fill what is left
  order.sort((a, b) => Number(folk.has(b)) - Number(folk.has(a))); const seats = order.map((p, i) => ({ p, ...at[i]! })); if (P.rows === 1) { const xs = r.shuffle(seats.map(s => s.x)); seats.forEach((s, i) => { s.x = xs[i]!; }); }
  const by = new Map(seats.map(s => [s.p, s]));
  const cs: Sitter[] = g.players.map((p, i) => { const s = by.get(p)!, u = w.puppet(p); u.scale = K; u.legLen = 0.62; const base = wallTop(P, s.row) + (0.46 - (u.h + 0.533)) * K, z = -P.deep * s.row; u.place(s.x, base, z); u.face = s.x > 0 ? -1 : 1; return { p, u, i, row: s.row, x: s.x, z, base, cap: CAP * lerp(1, p.body.grip, 0.18), slack: g.tough(220, 0, 0) + g.kind(p, 0, 650), ev: [], start: SIT, t0: g.ms, held: false, now: SIT, f: 0, dir: i % 2 ? 1 : -1, seen: 0, warned: 0, folds: 0, sad: 0, marks: [], sum: 0, toldAt: 0, told: 0, last: '' }; });
  const of = new Map(cs.map(c => [c.p, c])), real = cs.filter(c => folk.has(c.p));
  // replays do not know about legs. A few invisible things on the film do
  const spool = Array.from({ length: Math.ceil(n / 3) }, () => { const o = new THREE.Group(); w.set.add(o); w.film(o); return o; }), axis = ['x', 'y', 'z'] as const;
  w.every(() => { if (w.replaying) { room.clear(); cs.forEach((c, i) => { c.u.legLen = spool[Math.floor(i / 3)]!.position[axis[i % 3]!]; }); } });

  // ---- time stands still in a photograph. `mode` says who moves: everybody, nobody for a moment (white), or nobody at all
  let mode: 'live' | 'white' | 'still' | 'off' = 'live', stop = 0, flashAt = 0, guess = 0, count = 0, hot = false, sway = 0, fallSound = 0;
  const all = (c: Sitter, t: number) => legs(c.start, c.t0, c.held, c.ev, t, c.cap, c.slack);
  g.onInput = (p, i) => { const c = of.get(p); if (!c || typeof i.v !== 'number') return; const q = { t: i.t!, v: i.v === 1 }; let k = c.ev.length; while (k && c.ev[k - 1]!.t > q.t) k--; c.ev.splice(k, 0, q); if (q.v && mode === 'live') { c.u.punch(0.16); if (n < 13 || c.i % 3 === 0) g.play('stretch', { vol: 0.16, rate: 1.1 + (c.i % 6) * 0.1, pan: c.x / P.W }); } };
  /** begin a new page: whoever hangs in the air goes on hanging there */
  const thaw = (old: number) => { const now = g.ms; for (const c of cs) { const s = all(c, old), d = now - old; c.start = { ...s, up: s.up + d, fell: s.fell + d }; c.t0 = now; c.held = c.p.held && (c.p.on || !!c.p.bot); c.ev = []; c.now = c.start; } };

  /** put somebody where their legs say. `t` only wobbles */
  const pose = (c: Sitter, s: Legs, now: number, t: number, dt: number, snap: boolean) => {
    const u = c.u, half = (0.533 + u.h * 0.42) * K;
    if (s.st !== 'fell') {
      c.f = snap ? s.f : damp(c.f, s.f, 22, dt); const f = c.f, k = clamp((s.tired - 0.7) / 0.3), live = mode === 'live' ? 1 : 0;
      u.legLen = 0.62 + (P.S * f) / 0.86 / K; const lean = Math.sin(t * 1.9 + c.i * 1.7) * 0.035 * f + Math.sin(t * 23 + c.i) * 0.035 * k + c.dir * -0.13 * k * k, piv = middle(u);
      u.spin = lean; u.x = c.x - Math.sin(lean) * piv + live * Math.sin(t * 47 + c.i) * 0.05 * k; u.y = c.base; u.z = damp(u.z, c.z, 14, dt); if (snap) u.z = c.z;
      u.mood = f < 0.03 ? (c.sad > g.now ? 'dizzy' : 'idle') : k > 0.25 ? 'cheer' : 'float'; u.vx = u.vy = 0;
    } else {
      const a = now - s.fell, top = wallTop(P, c.row), high = c.base + P.S * s.from + half, over = top + 0.12 + u.w * 0.4 * K, q = clamp(a / FALL), b = smooth((a - LIE) / (BACK - LIE)), sit = c.base + half;
      u.legLen = lerp(0.62 + (P.S * s.from) / 0.86 / K, 1.05, smooth(clamp(a / 330))) - b * 0.43; const piv = middle(u), bounce = a > FALL && a < FALL + 260 ? Math.sin(((a - FALL) / 260) * Math.PI) * 0.3 : 0, mid = lerp(lerp(high, over, q * q) + bounce, sit, b);
      u.spin = -c.dir * 1.62 * (q < 1 ? q * (0.55 + 0.45 * q) : 1) * (1 - b); u.x = c.x + c.dir * lerp(0.85 * q, 0, b); u.y = mid - piv; u.z = lerp(c.z + 0.62 * clamp(q * 1.6), c.z, b); u.mood = a < FALL + 200 ? 'flail' : 'dizzy'; u.vx = 0; u.vy = -4 * (1 - q); c.f = 0;
    }
    if (ship) { const X = u.x, Y = u.y, cs2 = Math.cos(sway), sn = Math.sin(sway), piv = middle(u), cx = X * cs2 - (Y + piv) * sn, cy = X * sn + (Y + piv) * cs2; u.x = cx; u.y = cy - piv; u.spin += sway; }
  };
  const label = (c: Sitter, l: string, sub: string, tone = c.p.c) => { if (c.last === l) return; c.last = l; g.up(c.p, { label: l, sub, tone }); };
  let free = false, idx = 0;
  g.during((dt, t) => {
    if (mode === 'off') return; if (mode === 'still') return;
    if (ship) { sway = Math.sin(t * 1.15) * 0.075; S.deck.rotation.z = sway; } S.visitors(g.now); if (ship) for (const u of S.geese) if (u.visible) { u.x -= Math.sin(sway) * u.y; u.spin = sway; }
    const now = mode === 'white' ? stop : g.ms;
    for (const c of cs) {
      // a phone that has gone away lets go of the button
      if (!c.p.bot && !c.p.on && mode === 'live' && (c.ev.length ? c.ev[c.ev.length - 1]!.v : c.held)) c.ev.push({ t: g.ms, v: false });
      const s = all(c, now), old = c.now; c.now = s; pose(c, s, now, g.now, dt, mode === 'white'); spool[Math.floor(c.i / 3)]!.position[axis[c.i % 3]!] = c.u.legLen;
      if (mode !== 'live') continue;
      if (s.st === 'up' && s.tired > 0.72 && c.warned !== s.up) { c.warned = s.up; g.fx(c.p, { v: [30, 50, 40, 40, 50, 30, 60, 30, 70] }); label(c, 'Wobbly!', 'Your knees are going', '#d8392f'); g.play('creak', { vol: 0.25, rate: 1.3, pan: c.x / P.W }); }
      if (s.st === 'fell' && c.seen !== s.fell && now - s.fell < 900) {
        c.seen = s.fell; c.folds++; c.dir = r.chance(0.5) ? 1 : -1; if (Math.abs(c.x + c.dir * 2) > P.W * 0.45) c.dir = c.x > 0 ? -1 : 1; c.sad = g.now + 2.4; label(c, 'Timber!', 'Up again in a moment', '#6a6472'); g.fx(c.p, { v: [160], s: 'thud' });
        if (g.now - fallSound > 0.18) { fallSound = g.now; g.play('whistle', { rate: 1.3, vol: 0.22, pan: c.x / P.W }); g.play('thud', { delay: FALL / 1000, vol: 0.6, pan: c.x / P.W }); g.play('squeak', { delay: FALL / 1000 + 0.05, rate: 0.7, vol: 0.4 }); }
        for (const o of cs) if (o !== c && o.row === c.row && Math.abs(o.x - c.x - c.dir * P.gap) < 0.5) { o.u.jolt(c.dir * 0.4); o.u.punch(-0.12); }
        const born = s.fell; g.later(FALL / 1000, () => { if (mode === 'live' && c.now.fell === born) { w.bits.burst('puff', c.u.x, wallTop(P, c.row) + 0.4, c.z + 1, 4, { speed: 2 }); c.u.punch(-0.35); w.bits.burst('star', c.u.x, wallTop(P, c.row) + 1.3, c.z + 1, 4, { speed: 2, up: 3 }); g.moment(c.p, 1 + s.from); } });
      }
      if (s.st === 'sit' && old.st !== 'sit') label(c, 'Hold!', free ? 'Hold to stretch' : 'Be tall when it flashes');
      if (s.st === 'up' && old.st !== 'up') label(c, 'Up!', 'Let go to sit down');
      const full = s.st === 'fell' ? 0 : Math.round(s.f * 50) / 50; if (!c.p.bot && g.now - c.toldAt > 0.28 && full !== c.told) { c.toldAt = g.now; c.told = full; g.up(c.p, { meter: full }); }
    }
  });

  // ---- the goat's words, next to him, on every phone inside the picture
  const bubble = h('div.card', { style: 'position:absolute;left:0;top:0;min-width:calc(150*var(--u));text-align:center;padding:calc(4*var(--u)) calc(44*var(--u)) calc(20*var(--u));font-weight:800;line-height:1;white-space:nowrap;transform-origin:0 100%;opacity:0' }), tail = h('div', { style: 'position:absolute;left:calc(-34*var(--u));bottom:calc(34*var(--u));border:calc(20*var(--u)) solid transparent;border-right-color:var(--paper)' }), said = h('span'); bubble.append(said, tail); g.hud.layer.prepend(bubble);
  let word = '', wordAt = 0; const speak = (t: string) => { word = t; wordAt = g.now; if (t) { said.textContent = t; bubble.style.fontSize = `calc(${t.length < 2 ? 260 : t.length < 8 ? 150 : 104}*var(--u))`; } bubble.style.opacity = t ? '1' : '0'; };
  w.every(() => { if (!word) return; const s = w.screen(goat.mouth.x, goat.mouth.y, goat.mouth.z), top = w.screen(0, P.wall + 0.05, 0).y, a = Math.min(1, (g.now - wordAt) * 6), k = 0.6 + a * 0.4 + Math.sin(a * Math.PI) * 0.12, bw = bubble.offsetWidth, bh = bubble.offsetHeight; bubble.style.transform = `translate(${Math.max(innerWidth * 0.02, Math.min(innerWidth * 0.97 - bw * Math.max(1, k), s.x)).toFixed(1)}px,${Math.max(innerHeight * 0.3, Math.min(innerHeight * (word.length > 1 ? 0.8 : 0.96) - bh, Math.max(top, s.y - bh * 0.7))).toFixed(1)}px) scale(${k.toFixed(3)})`; });

  // ---- lenses
  const ly = -P.low + P.H / 2, wide = { x: 0, y: ly + P.D * 0.13, z: P.D, lx: 0, ly, lz: 0, fov: 30 };
  const own = (u: Puppet) => { const z = n > 16 ? 0.62 : n > 8 ? 0.76 : 0.86, c = cs.find(q => q.u === u), x = (c?.x ?? 0) * (1 - z * 0.55), y = c ? wallTop(P, c.row) + P.S * 0.36 : ly; return { x: x * 0.8, lx: x, ly: lerp(Math.max(y, P.wall + 1), ly, n > 16 ? 0.35 : 0.6), y: ly + P.D * 0.1, fov: 30 * z }; };
  const portrait = (() => { const x = P.per * P.gap + (P.rows > 1 ? P.gap / 2 : 0) + 1.7, lo = P.wall - 1.1, hi = P.top + 0.5, hh = Math.max((hi - lo) / 0.8, (Math.max(x, 11) * 0.5625) / 0.93), my = (lo + hi) / 2 - hh * 0.05; return { x: 0, y: my + hh * 0.12, z: hh * 1.866 + 0.4, lx: 0, ly: my, lz: 0, fov: 30 }; })();

  // ---- robots who can count, more or less
  const mind = new Map<Player, { no: number; on: number; off: number }>();
  // The house aims low: the best of five lucky creatures is hard to beat. Worked out so that one person who counts along wins about every second time
  g.botPlay = (p, _dt, send) => {
    const c = of.get(p), b = p.bot!; if (!c || p.pad?.k !== 'btn') return false; const now = g.ms; let m = mind.get(p); if (!m) mind.set(p, (m = { no: -1, on: now + r.range(300, 1500), off: 0 }));
    if (hot && m.no !== count) { // a new count, or the goat has changed his mind
      m.no = count; const aim = Math.min(1.12, (b.npc ? lerp(0.31, 0.52, b.skill) : lerp(0.66, 0.93, b.skill)) + r.bell() * (b.npc ? 0.07 + (1 - b.skill) * 0.16 : 0.1 + (1 - b.skill) * 0.3)), want = guess - c.cap * Math.max(0.12, aim) + (burst ? 1000 : 0);
      if (p.held && guess + (burst ? 1000 : 0) - c.now.up > c.cap * 0.97 && r.chance(0.25 + b.skill * 0.7)) m.off = now + r.range(200, 600); else if (!p.held) m.off = 0;
      m.on = Math.max(want, now + r.range(150, 420)); if (p.held && !m.off) m.on = 1e15; if (r.chance(0.03 + (1 - b.skill) * 0.06)) m.on = guess + 300;
    } else if (!hot && m.no >= 0) { m.no = -1; m.on = now + r.range(500, 2600) + (b.nerve < 0.4 ? 1400 : 0); m.off = now + r.range(100, 700); }
    if (p.held && (m.off ? now >= m.off : !hot && now > m.on + 1500)) { m.off = 0; if (!hot) m.on = now + r.range(900, 3000); send({ v: 0, t: now }); return true; }
    if (!p.held && now >= m.on) { send({ v: 1, t: now }); if (!hot) { m.off = now + r.range(500, 1300) + (r.chance(0.16) ? 1500 : 0); m.on = 1e15; } }
    return true;
  };

  /** what the goat is going to say, in beats, and the beat on which it flashes */
  const script = (s: Shoot): { cues: Cue[]; flash: number } => {
    const c = (at: number, say: string, d: Cue['do'] = 'count'): Cue => ({ at, say, do: d });
    if (s.trick === 'hiccup') return { cues: [c(0, '3'), c(1, '2'), c(2, 'HIC!', 'hic'), c(3, '1')], flash: 4 };
    if (s.trick === 'half') return { cues: [c(0, '3'), c(1, '2'), c(2, 'Nearly 1', 'hic'), c(3, '1')], flash: 4 };
    if (s.trick === 'nap') return { cues: [c(0, '3'), c(1, '2'), c(2, 'Zzzz', 'nap'), c(3.6, 'Oh! 2', 'wake'), c(4.6, '1')], flash: 5.6 };
    if (s.trick === 'sneeze') return { cues: [c(0, '3'), c(1, '2'), c(1.8, 'Ah... ah...', 'ah'), c(2.7, 'CHOO!', 'choo'), c(4.1, '3'), c(5.1, '2'), c(6.1, '1')], flash: 7.1 };
    if (s.trick === 'peek') return { cues: [c(0, '3'), c(1, '2'), c(1.9, 'Wait...', 'out'), c(3.3, '', 'in'), c(4.3, '1')], flash: 5.3 };
    return { cues: [c(0, '3'), c(1, '2'), c(2, '1')], flash: 3 };
  };
  const ordinary = (p: Player) => { p.spot++; g.fx(p, { v: [40, 30, 40] }); };
  const album = new Album(g, shoots.length, P.W * 6 + 60), inLine = [...cs].sort((a, b) => a.x - b.x), wave = (k: number, secs: number) => inLine.forEach((c, i) => { if (i % 2 === k) w.tag(c.u, c.p.name, { c: c.p.c, secs, size: 0.8 }); });
  /** in a crowd every second name, and the others the next time */
  const names = () => { if (n <= 12) w.tagAll(g.players); else wave(idx % 2, 1.9); };
  const legsOf = (f: number) => (0.8 + f * 3.2);

  // ---- lights up
  g.pads(p => ({ k: 'btn', mode: 'hold', label: 'Hold!', sub: 'Hold to stretch', tone: p.c, meter: 0, note: 'Tall is good. Too long is not.' })); free = true;
  await g.wait(0.55); goat.out(true); g.play('pop'); speak('Smile!'); await g.wait(0.95); speak(''); w.look(wide, 1.3); g.play('whoosh', { vol: 0.4 }); g.hud.prompt('Hold to stretch!', 'Let go before your knees fold'); if (n > 6) w.own = own; await g.wait(0.7);
  if (n <= 12) names(); else { wave(0, 2.2); g.later(2.2, () => wave(1, 2.2)); }
  await g.wait(g.span(2.6, 3, 3.8)); g.hud.prompt(null);

  for (const s of shoots) {
    // ---- everything gets ready, and something gets in the way
    free = false; if (s.thing) S.things[s.thing].come();
    if (idx) { if (s.last) { goat.heap(3.6); g.play('rattle', { vol: 0.4 }); g.hud.prompt('Last picture! It counts double!', undefined, true); void g.say('photo.last').catch(() => {}); await g.wait(1.9); g.hud.prompt(null); } else { g.hud.prompt(`Picture ${NUMBER[idx + 1]!.toLowerCase()} of ${NUMBER[shoots.length]!.toLowerCase()}`, undefined, true); if (idx !== 2 || shoots.length > 4) void g.say('photo.goat').catch(() => {}); await g.wait(1.05); g.hud.prompt(null); } }
    goat.out(false); g.play('whoosh', { vol: 0.35, rate: 1.4 }); g.sound.dip(0.35, 0.3); await g.wait(0.5); speak('Ready?'); await g.wait(r.range(0.7, 1.15)); speak('');
    const { cues, flash } = script(s), T0 = g.ms + 120; flashAt = T0 + flash * s.beat; const flashes = burst ? [flashAt, flashAt + 560, flashAt + 1120] : [flashAt], final = flashes[flashes.length - 1]!;
    // what anybody who can count to three would expect
    guess = T0 + 3 * s.beat; if (s.trick === 'peek') guess = T0 + 3.1 * s.beat; hot = true; count++;
    let ci = 0, lit = 0;
    await g.loop(() => {
      while (ci < cues.length && g.ms >= T0 + cues[ci]!.at * s.beat) {
        const c = cues[ci++]!; speak(c.say); goat.bump(1); const k = Number(c.say) || 0;
        if (c.do === 'count') { g.play('drum', { vol: 0.9, rate: 1.5 - k * 0.16 }); g.play('tock', { vol: 0.8, rate: 1.4 - k * 0.12 }); g.fx(g.players, { v: [22] }); w.punch(0.25); if (s.trick === 'sneeze' && k === 3 && ci > 2) { count++; guess = flashAt; } if (k === 1 && guess !== flashAt) { guess = flashAt; count++; } if (s.last && k === 1) { g.sound.dip(0, 0.05); w.look({ fov: 28.4 }, 1); } }
        else if (c.do === 'hic') { g.play('squeak', { rate: 1.5 }); g.play('pop', { delay: 0.05, rate: 0.7 }); goat.bump(2); w.shake(0.14); guess = flashAt; count++; }
        else if (c.do === 'ah') { g.play('gasp', { rate: 0.8 }); g.play('stretch', { rate: 0.7, delay: 0.3 }); }
        else if (c.do === 'choo') { goat.out(true); g.play('bang', { rate: 1.6, vol: 0.6 }); g.play('wind', { vol: 0.8 }); w.shake(0.4); w.bits.burst('puff', goat.lens.x, goat.lens.y, goat.lens.z, 16, { dz: -1.4, speed: 9, up: 2, size: 0.8 }); w.bits.burst('paper', goat.lens.x, goat.lens.y, goat.lens.z, 26, { colours: ['#ffffff', '#ffe9b0'], dz: -1.2, speed: 11, up: 6 }); for (const c2 of cs) c2.u.jolt(c2.x > 0 ? 0.35 : -0.35); g.later(0.75, () => { speak('Again!'); goat.out(false); }); }
        else if (c.do === 'nap') { g.play('snore', { vol: 0.8 }); w.bits.burst('zed', goat.mouth.x, goat.mouth.y + 0.6, goat.mouth.z, 5, { colours: ['#ffffff', '#fff0c0'], speed: 0.9, up: 2.4, gravity: -0.4, size: 0.6, life: 1.7 }); guess = flashAt; count++; }
        else if (c.do === 'wake') { g.play('horn', { rate: 1.6, vol: 0.5 }); w.shake(0.12); }
        else if (c.do === 'out') { goat.out(true); g.play('squeak', { rate: 0.7 }); guess = flashAt; count++; }
        else if (c.do === 'in') { goat.out(false); g.play('whoosh', { vol: 0.4 }); }
      }
      if (lit < flashes.length - 1 && g.ms >= flashes[lit]!) { lit++; g.play('bang', { rate: 1.5, vol: 0.5 }); g.play('crack'); speak(''); w.bits.burst('puff', goat.tray.x, goat.tray.y, goat.tray.z, 6, { speed: 3 }); const a = g.now; g.during(() => { const q = (g.now - a) / 0.38; if (mode === 'live') room.light(Math.max(0, 0.5 * (1 - q))); return q >= 1; }); }
      return g.ms >= final;
    });

    // ---- the flash. In the white the world is put exactly where it was, and the last thumbs are heard
    stop = final; mode = 'white'; hot = false; speak(''); room.light(1); g.sound.dip(0, 0.02); g.play('bang', { vol: s.last ? 1 : 0.8, rate: s.last ? 0.7 : 1.15 }); g.play('crack', { vol: 0.7 }); if (s.last) { g.play('crash', { vol: 0.6, delay: 0.05 }); w.shake(0.5); }
    g.fx(g.players, { f: '#fff4dc', v: s.last ? [220] : [70] }); w.own = null; await g.wait(0.06); goat.show(false); w.bits.clear(); for (const c of cs) w.untag(c.u); w.look(portrait, 0);
    await g.wait(LATE - 0.06 + (s.last ? 0.55 : 0));
    // ---- what the plate has seen
    const got = cs.map(c => { const l = flashes.map(t => all(c, t)), e = l[l.length - 1]!, f = l.reduce((q, z) => q + (z.st === 'fell' ? 0 : z.f), 0) / l.length, flat = e.st === 'fell', m = { f, flat, age: final - e.fell, pts: f * 100 * (s.last ? 2 : 1), over: s.thing ? S.things[s.thing].over(c.x, c.row, flat ? 0.2 : e.f) : '', x: c.u.x / ((portrait.z - c.z) * 0.4764) }; c.marks.push(m); c.sum += m.pts; return { c, m }; });
    // close to the wall nobody can tell two ears apart
    const mine = got.filter(q => folk.has(q.c.p)), tall = [...mine].filter(q => !q.m.flat && q.m.f > 0.06).sort((a, b) => b.m.f - a.m.f), flat = mine.filter(q => q.m.flat && q.m.age < 1350).sort((a, b) => Math.abs(a.m.age - 260) - Math.abs(b.m.age - 260)), low = [...mine].filter(q => !q.m.flat).sort((a, b) => a.m.f - b.m.f), best = tall[0], third: typeof got = [], named = new Set<Sitter>();
    if (best) named.add(best.c); const poor = flat[0] ?? low.find(q => !named.has(q.c)); if (poor) named.add(poor.c); const rest = mine.filter(q => !named.has(q.c)); if (rest.length) { const least = Math.min(...rest.map(q => q.c.p.spot)), pool = rest.filter(q => q.c.p.spot === least); third.push(pool.find(q => (q.m.flat && q.m.age < 1350) || q.m.over) ?? r.pick(pool)); }
    const role = (q: (typeof got)[number]) => q === best ? 'the tall one' : q.m.flat ? q.m.over || (q.m.age < 170 ? r.pick(['going', 'losing the knees']) : q.m.age < FALL ? r.pick(['leaving us', 'in mid air']) : q.m.age > 1350 ? 'behind the wall' : r.pick(['resting', 'over the wall', 'lying down'])) : q.m.over || (q.m.f < 0.05 ? r.pick(['one ear', 'also here', 'just the hair']) : q.m.f < 0.35 ? r.pick(['short today', 'came up late']) : q.m.f < 0.7 ? r.pick(['in the middle', 'nearly there']) : r.pick(['very nearly', 'on tiptoe']));
    // everybody's own piece of the picture
    for (const { c, m } of got) { c.last = ''; c.told = -1; const how = m.flat ? 'Horizontal. A classic.' : m.f > 0.93 ? 'Magnificent!' : m.f > 0.75 ? 'Very tall' : m.over ? 'Hidden ' + m.over : m.f > 0.45 ? 'Good. Start sooner!' : m.f > 0.06 ? 'Late. Start sooner!' : 'Only your hair is in it'; g.up(c.p, { label: m.flat ? 'Flat!' : m.f < 0.02 ? 'Down!' : `${legsOf(m.f).toFixed(1)}\u00a0m`, sub: how, tone: c.p.c, meter: m.f }); if (!c.p.bot) g.fx(c.p, { m: m.flat ? 'FLAT!' : best && c === best.c ? 'TALLEST!' : '', sub: m.flat || (best && c === best.c) ? how : undefined, s: m.flat ? 'hurt' : m.f > 0.75 ? 'win' : 'pop', ms: 1300 }); }
    const spot = (c: Sitter) => { const piv = middle(c.u); return { x: c.u.x, y: c.u.y + piv, z: c.u.z }; }, size = (c: Sitter) => Math.max(c.u.w, c.u.h) * K * 0.5;

    // ---- the picture. Nothing on earth moves for five seconds
    mode = 'still'; w.slow = 0; room.still(true); const t1 = g.now, HOLD = g.span(4.4, 4.8, 5.3) + (s.last ? 1 : 0) - (burst ? 0.7 : 0), slow = s.last ? 1.5 : 0.55;
    album.take(idx, '', new Map(got.map(({ c, m }) => { const q = spot(c); return [c.p, { x: q.x, y: q.y, spin: c.u.spin, f: m.f }] as const; })));
    let said1 = false, pins = 0, laughed = false; const list = [poor, ...third, best].filter((q): q is (typeof got)[number] => !!q); room.crowd(got.map(q => ({ at: spot(q.c), r: size(q.c) * (s.last && q === best ? 1.7 : 1), k: list.includes(q) ? 4 : q.m.f < 0.05 && !q.m.flat ? 0.1 : 1 })));
    await g.loop(() => {
      const t = g.now - t1; if (s.last) { room.light(Math.max(0, 1 - t * 9)); room.develop(1 - smooth(t / slow)); } else room.light(1 - smooth(t / slow));
      if (!said1 && t > (s.last ? 1.9 : 0.6)) {
        said1 = true; const fell = flat.length, low2 = got.filter(q => q.m.f < 0.25 && !q.m.flat).length;
        const key = fell > Math.max(2, n * 0.45) ? 'heap' : low2 >= n * 0.75 ? 'low' : s.thing && (s.last || r.chance(0.55)) && g.edition !== 'wedding' ? s.thing : fell && flat[0] ? 'fell' : s.thing && r.chance(0.6) ? s.thing : 'still';
        const was = g.talk.log.length; void g.say('photo.' + key, { p: flat[0]?.c.p, now: true }).catch(() => {}); const text = g.talk.log.length > was || g.talk.log.length >= 600 ? g.talk.log[g.talk.log.length - 1]!.text : 'The family, relaxed.'; g.hud.hush(); room.title(text); album.name(idx, text); g.play('stamp', { vol: 0.4 });
      }
      while (pins < list.length && t > (s.last ? 2.1 : 1) + pins * 0.55) { const q = list[pins++]!; room.pin({ name: q.c.p.name, role: role(q), at: spot(q.c), r: size(q.c), c: q.c.p.c }); g.play(q === best ? 'ding' : 'pop', { vol: 0.5 }); ordinary(q.c.p); }
      if (!laughed && t > (s.last ? 2.8 : 1.5)) { laughed = true; g.play(flat.length ? 'laugh' : 'ooh', { vol: 0.6 }); if (flat[0]) g.play('squeak', { rate: 0.6, vol: 0.3 }); }
      const gold = s.last && best && t > 3.1 ? smooth((t - 3.1) / 0.6) : 0; room.place(gold ? { ...spot(best!.c), r: best!.c.u.h * K * (2.1 - gold * 1.3) } : null); if (gold && !lit) lit = 1; if (gold && lit < 9) { lit = 9; g.play('win', { vol: 0.8 }); g.play('cheer', { vol: 0.7 }); }
      return t > HOLD;
    });

    idx++; if (s.last) break;
    // ---- and everybody carries on falling from where they were
    album.shut(); room.still(false); room.light(0); w.slow = 1; goat.show(true); goat.out(true); w.look(wide, 0); if (n > 6) w.own = own; thaw(stop); mode = 'live'; free = true; g.play('whoosh', { vol: 0.5 }); g.sound.dip(1, 0.4); names(); for (const c of cs) label(c, c.now.st === 'fell' ? 'Timber!' : 'Hold!', c.now.st === 'fell' ? 'Up again in a moment' : 'Stretch as you like'); if (s.thing) { const was = s.thing; g.later(0.35, () => S.things[was].go()); } await g.wait(0.75);
  }

  // ---- the album: four pictures of this very family, side by side, and not one number
  mode = 'off'; const table = g.rank(p => of.get(p)!.sum, g.players, 0.01), first = table.find(l => l.some(p => folk.has(p)))!, star = of.get(first.find(p => folk.has(p))!)!, moved = real.some(c => c.marks.some(m => m.f > 0.02 || m.flat));
  g.rest('The family album!'); room.still(false); room.light(1); await g.wait(0.12); w.slow = 1; w.own = null; goat.show(false); album.recall(P.W, 0.2, P.top); for (const c of cs) { w.untag(c.u); c.u.visible = false; }
  { const X = album.X; w.look({ x: X, y: 1.4, z: 25.5, lx: X, ly: 0, lz: 0, fov: 30 }, 0); w.look({ z: 23.6 }, 4); w.spread(14); g.sound.dip(1, 0.5); let off = 0; const a = g.now; g.during(() => { off = (g.now - a) / 0.4; room.light(Math.max(0, 1 - off)); return off >= 1; });
    for (let i = 0; i < album.many; i++) { const m = album.prints[i]!.mesh, q = album.spot(i), side = i % 2 ? 1 : -1; m.visible = true; g.play('paper', { vol: 0.7 }); const t = 0.34; g.during((_, k) => { const e = clamp(k / t), z = 1 - e; m.position.set(q.x + side * 5 * z, q.y + 3 * z, 0.05 + i * 0.02 + 7 * z * z); m.rotation.z = q.r + side * 1.1 * z; m.scale.setScalar(q.s * (1 + z * 0.5)); if (e >= 1) { g.play('stamp', { vol: 0.5, rate: 0.9 + i * 0.06 }); w.shake(0.08); return true; } }); await g.wait(g.span(0.4, 0.45, 0.42)); }
    await g.wait(0.6);
    if (moved) {
      // close to every page, and red pencil round the same head, again and again
      for (let i = 0; i < album.many; i++) { const at2 = album.prints[i]!.who.get(star.p), mk = star.marks[i]!; if (!at2 || (mk.f < 0.02 && !mk.flat)) continue; const q = album.spot(i); w.look({ x: X + q.x + q.s * 0.25 * clamp(mk.x, -1, 1), y: q.y + q.s * 0.33, z: q.s * 1.36, lx: X + q.x + q.s * 0.25 * clamp(mk.x, -1, 1), ly: q.y + q.s * 0.31 }, i ? 0.26 : 0.4); g.play('whoosh', { vol: 0.25, rate: 1.3 }); await g.wait(i ? 0.2 : 0.34); const ring = album.ring(i, at2); g.play('pencil', { vol: 0.8 }); g.sound.ladder(i, 0.4); const s0 = g.now; g.during(() => { const e = clamp((g.now - s0) / 0.25); ring.geometry.setDrawRange(0, Math.floor((ring.geometry.index!.count * e) / 3) * 3); return e >= 1; }); await g.wait(0.42); }
      w.look({ x: X, y: 1.4, z: 23.6, lx: X, ly: 0, lz: 0 }, 0.55); await g.hush(0.8);
      const u = star.u; u.visible = true; const big = clamp(3.2 / Math.max(u.h, u.w * 0.75), 2.7, 4); u.scale = big; u.legLen = 0.62; u.spin = 0; u.face = 1; u.mood = 'cheer'; const low = -13.6, rise = 7.7 / 0.86 / big - 0.62; u.place(X, low, 2.6); star.u.punch(0.4); g.play('stretch', { rate: 0.7 }); g.play('whoosh');
      await g.loop((_, t) => { const e = clamp(t / 0.55), k = 1 - (1 - e) ** 3; u.y = low + 5 * k; u.legLen = 0.62 + rise * k; return e >= 1; });
      w.tag(u, star.p.name, { c: star.p.c, size: 1.9 }); star.p.spot++; g.fx(star.p, { v: [60, 40, 160], s: 'win' }); g.play('win'); g.play('cheer'); g.hit({ x: X, y: 1, z: 3, tall: 3 }, 3, star.p.c); w.bits.confetti(X, 8, 3.4, 18, 150); void g.say('photo.top', { p: star.p, now: true }).catch(() => {}); await g.wait(2.3);
    } else { g.play('aww'); await g.wait(1.6); }
  }

  // ---- prizes
  const lead = new Set(first), crowd = real.filter(c => !lead.has(c.p)), flats = (c: Sitter) => c.marks.filter(m => m.flat).length, hid = (c: Sitter) => c.marks.filter(m => !m.flat && m.f < 0.06).length, veiled = (c: Sitter) => c.marks.find(m => m.over)?.over ?? '';
  const sad = [...crowd].sort((a, b) => (flats(b) * 3 + hid(b) * 1.6 + b.folds * 0.4 + (veiled(b) ? 0.7 : 0)) - (flats(a) * 3 + hid(a) * 1.6 + a.folds * 0.4 + (veiled(a) ? 0.7 : 0)) || a.sum - b.sum)[0], many = shoots.length, NUM = NUMBER;
  const why = !sad ? '' : flats(sad) > 1 ? r.pick([`Horizontal in ${NUM[flats(sad)]!.toLowerCase()} pictures out of ${NUM[many]!.toLowerCase()}`, `${NUM[flats(sad)]} pictures. All of them lying down.`]) : flats(sad) ? r.pick(['Fell over exactly when it mattered', 'In the album as a horizontal line', 'Was photographed on the way down']) : hid(sad) > 1 ? r.pick([`${NUM[hid(sad)]} pictures of the top of a head`, 'The wall has never looked better']) : veiled(sad) ? r.pick([`Spent the picture ${veiled(sad)}`, `Is certainly in there, ${veiled(sad)}`]) : sad.folds > 1 ? r.pick([`${NUM[Math.min(6, sad.folds)]} falls, and none of them in the picture`, 'Fell over for nobody to see']) : sad.sum / (many + 1) < 40 ? r.pick(['In every picture, but only up to the eyebrows', 'Always a little shorter than planned']) : r.pick(['In every picture, and nobody can remember where', 'Perfectly fine. That was the problem.']);
  const high = (c: Sitter) => Math.max(0, ...c.marks.map(m => m.f)), top = legsOf(high(star)).toFixed(2);
  g.finish({ order: table, best: !moved ? 'Sat still for a very long time' : r.pick([`${top} metres, nearly all of it leg`, `Up to ${top} metres, and still smiling`, `Knees of steel. ${top} metres of them.`]), worst: sad ? { p: sad.p, why } : undefined, marks: moved ? { of: new Map(cs.filter(c => high(c) > 0.02).map(c => [c.p, legsOf(high(c))])), say: q => `${q.toFixed(2)} metres tall` } : undefined });
}
