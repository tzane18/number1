import { addLines } from '../../content/lines';
import { drawerOf, outfit, thingOf, wearAll } from '../../content/wardrobe';
import { bare, cleanDoodle, type Doodle } from '../../shared/doodle';
import { roomy } from '../../shared/body';
import { clamp, lerp, smooth } from '../../shared/rng';
import { BLOB, type Game } from '../game';
import { isHouse, type Player } from '../players';
import { h } from '../ui/hud';
import { makeCutout } from '../world/cutout';
import type { Mood, Puppet } from '../world/puppet';
import { addOne, makeoverLines, nightcap, PRICE } from './_makeover_art';
import { buildBackstage, buildRunway, dim, floorAt, GOLD, GREEN, RED, RUN, type Booth, type Runway } from './_makeover_set';

export { makeoverLines };
addLines(makeoverLines);

/** what can go wrong on a runway */
type Oops = 'edge' | 'hood' | 'stairs' | 'backwards' | 'chicken';
const OOPS: Oops[] = ['edge', 'hood', 'stairs', 'backwards', 'chicken'];

/** Poses nobody has ever held on purpose. `up` is how far off the floor they hang while the picture is taken. */
const POSES: { mood: Mood; spin?: number; up?: number; punch?: number }[] = [
  { mood: 'air', up: 0.75, spin: 0.2 }, { mood: 'dance', spin: Math.PI }, { mood: 'sit', spin: 1.25, up: 0.45 }, { mood: 'cheer', spin: -0.45 }, { mood: 'flail', up: 0.5, spin: -0.3 }, { mood: 'float', spin: 0.55, up: 0.15 }, { mood: 'sit', up: 0.7 }, { mood: 'dizzy', spin: -0.7, up: 0.1 }, { mood: 'air', up: 0.6, spin: -1.2 }, { mood: 'brace', spin: 0.3, punch: 0.4 },
];

/**
 * Half time. Everybody goes through the wardrobe in a changing booth, then everybody walks the runway.
 * `dress` puts it all on the contestant (p.look) and changes how it performs (p.body).
 */
export async function makeover(g: Game, ps: Player[], dress: (p: Player) => void): Promise<void> {
  if (!ps.length) return;
  let over = false; const quiet = (q: Promise<unknown>) => { q.catch(() => {}); };
  const during = (fn: (dt: number, t: number) => boolean | void) => g.during((dt, t) => over || fn(dt, t));
  try {
    const late = await backstage(g, ps, dress, during, quiet);
    await catwalk(g, ps, late, during, quiet);
  } finally { over = true; g.onInput = null; g.botPlay = null; g.robotArt = null; g.hud.layer.querySelectorAll('.mk').forEach(e => e.remove()); g.sound.dip(1, 0.3); }
}
type During = (fn: (dt: number, t: number) => boolean | void) => void;
type Quiet = (q: Promise<unknown>) => void;

// ================================================================== 1. backstage
/** Resolves with whoever kept everybody waiting. */
async function backstage(g: Game, ps: Player[], dress: (p: Player) => void, during: During, quiet: Quiet): Promise<Player | null> {
  const w = g.world, r = g.rng;
  await g.hud.close(); w.strike(); g.hud.clear(); g.sound.hurry(1); g.sound.dip(1, 0.2); g.sound.music('sneaky');
  g.hud.title('The Makeover', 'Dress up your contestant.', 'Half time'); g.play('stamp'); quiet(g.say('makeover', { now: true }));
  const t0 = g.now, B = buildBackstage(g, ps), by = new Map(B.booths.map(b => [b.p, b])), { reginald, dot, chicken } = B;
  w.look({ ...B.shot, z: B.shot.z * 0.93, y: B.shot.y + 0.5 }, 0);
  await g.wait(Math.max(0.2, 2.2 - (g.now - t0))); w.look(B.shot, 1.6); await g.hud.open(); g.hud.prompt('Dress them up!', 'A hat. Wings. A tutu. All of it.');

  // some drawings are so rich, and some characters so big, that there would be no room for a hat
  for (const p of ps) if (p.d) p.d = roomy(p.d, 600, 640);
  /** what they came in, apart from their skin */ const wears = (d: Doodle | null): Doodle | undefined => { const s = d?.s.filter(q => q.a); return s?.length ? { s, e: [], o: d!.o } : undefined; };
  // robots have taste too, just not always
  g.robotArt = p => { const a = p.d ? wearAll(bare(p.d), outfit(r.pick([1, 2, 2, 3]), n => r.int(0, n - 1))) : { s: [], o: [] }; return { s: r.chance(0.16) || !a.s.length ? [...a.s, ...addOne(p.d, r).s] : a.s, e: [], o: a.o }; };
  const who = ps.filter(p => p.extra !== 'walk'), pool = who.filter(p => !isHouse(p)), from = g.now, SECS = 45, end = from + SECS;
  let count = 0, last: Player | null = null, final: Booth | null = null, roll = 0, slim = '', wrote = 0, hurry = false, bird = from + r.range(3, 4.5);
  const ready = (b: Booth) => {
    b.done = true; b.doneAt = g.now; b.shake = 0; for (const m of [b.lamp, b.halo]) (m.material as import('three').MeshBasicMaterial).color.copy(GREEN);
    b.thumb.visible = true; g.sound.ladder(count++, 0.4); g.play('pop', { vol: 0.4, pan: b.x / B.wide }); w.bits.burst('star', b.x + 0.6, b.y + 1.9, b.z + 1.1, 7, { speed: 3.4, life: 0.9, size: 0.2, colours: ['#5dff8a', '#ffffff', b.p.c] }); if (pool.includes(b.p)) last = b.p;
  };
  g.onInput = (p, i) => {
    const b = by.get(p); if (!b || p.pad?.k !== 'draw') return;
    // changed their mind: the light goes back to red
    if (i.w === 'again') { p.done = false; b.done = false; b.thumb.visible = false; for (const m of [b.lamp, b.halo]) (m.material as import('three').MeshBasicMaterial).color.copy(RED); }
    else if (typeof i.n === 'number') { b.shake = 1; if (b.next - g.now > 0.35) b.next = g.now + 0.05; }
  };
  /** last throw of anything, so that thirty booths do not bury the floor in one go */ let tossed = 0;
  const gap = clamp(1.5 / Math.sqrt(ps.length), 0.28, 0.9);
  // the chicken does not work here
  const flight = { on: false, vx: 0, vy: 0, dir: 1 };
  const release = (b: Booth) => { flight.on = true; flight.dir = b.x > 0 ? 1 : -1; if (r.chance(0.3)) flight.dir *= -1; flight.vx = flight.dir * 2.5; flight.vy = 7.5; chicken.visible = true; chicken.place(b.x, b.y + 2.4, b.z + 1.1); chicken.face = flight.dir; chicken.mood = 'flail'; b.shake = 1.6; g.play('squeak', { vol: 0.7, rate: 0.75 }); w.bits.burst('feather', b.x, b.y + 2.5, b.z + 1.2, 16, { colours: ['#ffffff', '#fff3d6'], speed: 4, life: 2.2 }); g.later(0.25, () => { reginald.punch(0.25); reginald.face = b.x > reginald.x ? 1 : -1; g.play('gasp', { vol: 0.4 }); }); };
  during((dt, t) => {
    const now = g.now; let left = 0, lone: Booth | null = null;
    for (const b of B.booths) {
      const sleeper = b.p.extra === 'walk', idle = sleeper || !b.p.pad;
      if (!idle && !b.done && b.p.pad?.k === 'draw' && b.p.done) ready(b);
      if (!b.done && !sleeper && pool.includes(b.p) && (b.p.bot || b.p.on) && !b.p.asleep) { left++; lone = b; }
      if (!b.done && !sleeper && now > b.next && now < end + 1) { b.shake = Math.max(b.shake, r.range(0.55, 1)); b.next = now + r.range(0.7, 2.1) * (b === final ? 0.45 : 1); if (now - tossed > gap) { tossed = now; B.toss(b); } }
      if (sleeper && now > b.next) { b.next = now + 1.7; w.bits.burst('zed', b.x + 0.4, b.y + 2.8, b.z + 1, 1, { colours: ['#cfe0ff'], speed: 0.4, up: 1.6, gravity: -0.4, life: 1.8, size: 0.6 }); }
      b.shake = Math.max(b.done || sleeper ? 0 : 0.12, b.shake - dt * 1.25); const s = Math.min(1.3, b.shake), f = t * 34 + b.x * 3;
      b.room.rotation.z = Math.sin(f) * 0.055 * s; b.room.position.x = b.x + Math.sin(f * 0.73) * 0.07 * s; b.room.position.y = b.y + Math.abs(Math.sin(f * 0.5)) * 0.14 * Math.max(0, s - 0.25);
      b.curtain.scale.set(1 + Math.sin(f * 0.4) * 0.05 * s, 1, 1 + Math.abs(Math.sin(f * 0.31)) * 2.6 * s); b.curtain.rotation.z = Math.sin(f * 0.6) * 0.06 * s; b.curtain.rotation.x = -Math.abs(Math.sin(f * 0.27)) * 0.16 * s;
      const u = b.u; u.mood = sleeper ? 'sit' : b.done ? 'idle' : b === final ? 'flail' : s > 0.35 ? 'run' : 'dance'; u.vx = u.mood === 'run' ? Math.sin(t * 3 + b.x) * 6 : 0; if (u.mood === 'run') u.face = u.vx > 0 ? 1 : -1;
      const k = b.done ? clamp((now - b.doneAt) * 4) : 0; if (b.done) { const pop = 1 + Math.sin(Math.min(1, (now - b.doneAt) * 2.4) * Math.PI) * 0.45; b.thumb.scale.setScalar(k * pop); b.thumb.rotation.z = Math.sin(t * 5 + b.x) * 0.12; } else (b.halo.material as import('three').MeshBasicMaterial).opacity = 0.22 + Math.sin(t * 7 + b.x * 2) * 0.16;
    }
    if (flight.on) { flight.vy -= 17 * dt; chicken.x += flight.vx * dt; chicken.z = Math.min(4.4, chicken.z + 2.4 * dt); chicken.y += flight.vy * dt; if (chicken.y < 0) { chicken.y = 0; if (flight.vy < -3) g.play('squeak', { vol: 0.3, rate: 0.9 }); flight.vy = r.chance(0.25) ? 4 : 0; chicken.mood = 'run'; flight.vx = flight.dir * 7.5; } chicken.vx = flight.vx; if (Math.abs(chicken.x) > B.wide + 2) { flight.on = false; chicken.visible = false; } }
    else if (now > bird && now < end - 3) { bird = now + r.range(6.5, 9); const l = B.booths.filter(b => !b.done && b.p.extra !== 'walk'); if (l.length) release(r.pick(l)); }
    if (now - from > 3.4 && now < end) {
      // the whole room should know who we are waiting for
      const names = B.booths.filter(b => !b.done && pool.includes(b.p) && (b.p.bot || b.p.on) && !b.p.asleep).map(b => b.p.name), text = !left ? 'All dressed!' : left <= 3 ? `Still in there: ${names.join(', ')}` : `Still in there: ${left}`; if (text !== slim && now - wrote > 0.6) { slim = text; wrote = now; g.hud.prompt(text, undefined, true); }
      if (!hurry && now > end - 10 && left > 1) { hurry = true; quiet(g.say('mk.hurry')); }
      if (left === 1 && pool.length > 1 && !final && end - now > 1.5) {
        final = lone; const b = final!; quiet(g.say('mk.last', { p: b.p, now: true })); g.sound.dip(0.35, 0.3); g.fx(b.p, { m: 'Everybody is waiting!', sub: 'No pressure.', v: [60, 40, 60, 40, 60], ms: 1500 });
        B.beam.visible = true; B.beam.position.set(b.x, b.y + 15.3, b.z + 0.8); B.beam.scale.set(1, 0.95, 1); const s = B.shot, k = 0.34; w.look({ x: s.x + b.x * k, y: lerp(s.y, b.y + 2.2, k), z: lerp(s.z, 6, k * 0.8), lx: b.x * k, ly: lerp(s.ly, b.y + 1.8, k) }, 1.6); reginald.face = b.x > reginald.x ? 1 : -1; dot.face = b.x > dot.x ? 1 : -1; dot.mood = 'brace';
      }
      if (final) { if (!final.done && now > roll) { roll = now + 1.9; g.play('roll', { vol: 0.55 }); } if (final.done && B.beam.visible) { B.beam.visible = false; g.sound.dip(1, 0.3); g.play('cymbal', { vol: 0.8 }); g.play('cheer', { vol: 0.6 }); w.bits.burst('paper', final.x, final.y + 2.6, final.z + 1, 24, { speed: 6 }); dot.mood = 'cheer'; w.look(B.shot, 0.8); } }
    }
  });
  g.later(5.2, () => quiet(g.say('mk.back')));

  const out = !who.length ? new Map<Player, Doodle>() : await g.draw({ who, dress: true, ask: 'Dress them up!', secs: SECS, under: p => bare(p.d ?? BLOB), start: p => wears(p.d), eyes: false, keep: false, done: 'Lovely!' });
  g.hud.prompt(null); g.sound.dip(1, 0.2);
  for (const [p, d] of out) { p.d = cleanDoodle(d, 7600); dress(p); }
  for (const b of B.booths) if (!b.done && b.p.extra !== 'walk') ready(b);
  g.rest('Straighten your hat!', ps, 'The runway is waiting'); g.play('whistle', { vol: 0.5 }); await g.wait(0.45);
  return last;
}

// ================================================================== 2. the catwalk
interface Walk { p: Player; u: Puppet; /** order in the squad */ i: number; n: number; group: number; x: number; z: number; pose: number; style: number; oops: Oops | null; state: 'wait' | 'walk' | 'pose' | 'dance' | 'fly' | 'out'; vx: number; vy: number; vz: number; vs: number; seat: { x: number; y: number; z: number }; real?: ReturnType<typeof makeCutout> }

async function catwalk(g: Game, ps: Player[], late: Player | null, during: During, quiet: Quiet): Promise<void> {
  const w = g.world, r = g.rng;
  await g.hud.close(); const t0 = g.now; w.strike(); g.hud.clear(); g.sound.music('dance', 0.3); g.hud.title('The Runway', '', 'Please hold on to your hats'); g.play('stamp');
  let stars = ps.filter(p => !isHouse(p) || p.extra === 'walk'); if (!stars.length) stars = [...ps]; const models = ps.filter(p => !stars.includes(p));
  // the one who kept us waiting closes the show
  stars = r.shuffle(stars); if (late && stars.includes(late)) stars = [...stars.filter(p => p !== late), late];
  const n = stars.length, size = Math.min(5, Math.ceil(n / 6)), G = Math.ceil(n / size), R = buildRunway(g, size, ps.length), sc = [1.42, 1.36, 1.22, 1.15, 1.1][size - 1]!, wide = [0, 3.1, 2.65, 2.45, 2.3][size - 1]!;
  /** seconds between two entrances: whole and half beats of the music */ const T = 0.588 * (G <= 3 ? 6 : 5), WALK = 1.45, FIRST = 1.95;
  const groups: Walk[][] = []; let at = 0;
  for (let k = 0; k < G; k++) { const m = Math.floor(n / G) + (k >= G - (n % G) ? 1 : 0); groups.push(stars.slice(at, at + m).map((p, i): Walk => {
    const u = w.puppet(p, p.extra === 'walk' ? nightcap(p.look ?? p.d) : p.look); u.scale = sc; u.visible = false; u.place(0, -9, 0);
    const s = at + i, side = m === 1 ? (k % 2 ? 1 : -1) : i < (m - 1) / 2 || (i === (m - 1) / 2 && k % 2 === 0) ? -1 : 1, col = Math.floor(s / 2) % 3, row = Math.floor(s / 6);
    return { p, u, i, n: m, group: k, x: m === 1 ? side * 1.5 : (i - (m - 1) / 2) * wide, z: 5.7 - (m > 2 ? (i % 2) * 0.55 : 0), pose: 0, style: r.int(0, 3), oops: null, state: 'wait', vx: 0, vy: 0, vz: 0, vs: 0, seat: { x: side * (4.85 + col * 1.25), y: 0.35 + row * 0.55, z: 2.6 - row * 1.1 } };
  })); at += m; }
  const all = groups.flat(), bag = r.shuffle(POSES.map((_, i) => i)); all.forEach((q, i) => { q.pose = bag[i % bag.length]!; });

  // somebody always has a bad evening: never the same person, never the same way, until everything has happened
  const able = all.filter(q => q.p.extra !== 'walk' && (n < 3 || q.group > 0)), wounds = n >= 5 ? 2 : 1, past = g.memo('makeover', () => ({ had: [] as Oops[], hurt: [] as string[] }));
  for (let k = 0, first = -1; k < wounds; k++) { if (OOPS.every(o => past.had.includes(o))) past.had = []; let l = able.filter(q => !q.oops && q.group !== first && !past.hurt.includes(q.p.pid)); if (!l.length) { past.hurt = []; l = able.filter(q => !q.oops && q.group !== first); } if (!l.length) break; const q = r.pick(l), o = r.pick(OOPS.filter(z => !past.had.includes(z))); past.had.push(o); past.hurt.push(q.p.pid); q.oops = o; first = q.group; }
  for (const q of all) if (q.oops === 'backwards') { q.real = q.u.cut; q.u.redraw(behind(q.p.extra === 'walk' ? null : q.p.look ?? q.p.d)); }

  // the house models have been standing here since Tuesday
  models.forEach((p, i) => { const u = w.puppet(p, p.look), s = i % 2 ? 1 : -1; u.scale = 1.15; u.place(s * (4 + Math.floor(i / 2) * 1.5), RUN.y + RUN.high, RUN.stairs - 0.5); u.face = -s; u.mood = 'idle'; });
  const strikeModels = () => models.forEach(p => { const v = w.puppetOf(p); if (!v || bowing) return; v.mood = r.pick(['air', 'cheer', 'dance', 'sit', 'dizzy', 'float'] as const); v.spin = r.range(-0.35, 0.35); v.punch(0.2); g.later(0.16, () => { if (!bowing) v.mood = 'freeze'; }); });

  // ---------------------------------------------------------------- phones: throw flowers, and dance when it is your turn
  const lastFlower = new Map<Player, number>(), mine = new Map(all.map(q => [q.p, q])); let bowing = false;
  const roses = { label: 'THROW!', sub: 'flowers in your colour', note: 'Tap, tap, tap' };
  g.onInput = (p, i) => {
    if (p.pad?.k !== 'btn' || !i.n) return; const q = mine.get(p); p.taps = 0;
    if (q && (q.state === 'dance' || q.state === 'walk') && !bowing) { q.u.punch(r.range(0.16, 0.3)); q.u.jolt(r.range(-0.2, 0.2)); w.bits.burst('star', q.u.x, q.u.y + q.u.tall * 0.7, q.u.z + 0.4, 3, { colours: [p.c, '#ffffff'], speed: 4, life: 0.7 }); g.play('squeak', { vol: 0.14, rate: 0.9 + (p.slot % 7) * 0.1 }); return; }
    if (g.now - (lastFlower.get(p) ?? -9) < 0.28) return; lastFlower.set(p, g.now);
    const t = (all.length ? all.filter(z => z.state === 'pose' || z.state === 'dance') : []), a = t.length ? r.pick(t) : null, x = clamp((a?.u.x ?? 0) + r.range(-1.8, 1.8), -R.tw + 0.3, R.tw - 0.3); R.throwRose((p.slot / Math.max(1, ps.length - 1) - 0.5) * 12, x, r.range(4.4, 7), RUN.y, p.c); if (r.chance(0.4)) R.flash(p.slot);
    g.play('whoosh', { vol: 0.07, rate: 1.7 });
  };
  g.botPlay = (p, dt, send) => { const b = p.bot!; if (p.pad?.k !== 'btn') return false; if (b.plan !== p.padId) { b.plan = p.padId; b.t = r.range(0.4, 2); } b.t -= dt; if (b.t <= 0) { b.t = r.range(0.5, 1.8) * Math.max(1, ps.length / 14); send({ n: 1, t: g.ms }); } return true; };

  // ---------------------------------------------------------------- magazine covers
  const small = r.shuffle(PRICE), u = (v: number) => g.hud.px(v); let issue = 0;
  /** the small print: what they have put on, from the top down */
  const print = (p: Player) => { const l = [...(p.d?.o ?? [])].reverse().map(id => thingOf(id)?.name ?? (id === 'drawn' ? 'Something handmade' : '')).filter(Boolean).map((t, i) => (i && /^[A-Z][a-z]/.test(t) ? t[0]!.toLowerCase() + t.slice(1) : t)); return !l.length ? small[issue++ % small.length]! : l.length < 2 ? l[0]! : l.length < 4 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : `${l.slice(0, 3).join(', ')} and more`; };
  /** Nobody hears the same remark about a hat twice in one show. */
  const said = new Set<string>(), remark = (q: Walk[]) => { const l = q.filter(z => z.p.extra !== 'walk').flatMap(z => { const o = z.p.d?.o ?? []; return o.length ? o.map(id => [z.p, 'mk.x.' + (drawerOf(id) || 'drawn')] as const) : [[z.p, 'mk.x.none'] as const]; }).filter(z => !said.has(z[1])); if (!l.length) return false; const [p, key] = r.pick(l); said.add(key); quiet(g.say(key, { p })); return true; };
  const cover = (q: Walk[]) => {
    const m = q.length, W = m === 1 ? 760 : Math.min(g.hud.wide - 130, 560 + m * 330), x0 = Math.min(...q.map(z => z.x)), x1 = Math.max(...q.map(z => z.x)), c = w.screen((x0 + x1) / 2, 2.6, 5.7), left = clamp((c.x / innerWidth) * g.hud.wide - W / 2, 26, g.hud.wide - 26 - W), names = [...q].sort((a, b) => a.x - b.x);
    const F = (t: string) => Math.min(m === 1 ? 92 : 66, ((W - 80) / m / Math.max(3, t.length)) * 1.62);
    const el = h('div.mk', { style: `position:absolute;left:${u(left)};top:${u(34)};width:${u(W)};height:${u(880)};border:${u(16)} solid #fffaf0;box-shadow:0 ${u(10)} ${u(30)} rgba(0,0,0,.45), inset 0 0 0 ${u(3)} rgba(29,26,38,.5);transform:rotate(${issue % 2 ? 1.6 : -1.6}deg);z-index:3` },
      h('div.show', { style: `position:absolute;left:0;right:0;top:${u(2)};text-align:center;font-size:${u(m === 1 ? 168 : 150)};line-height:1;letter-spacing:${u(m === 1 ? 6 : 26)};color:#fffaf0;opacity:.94;text-shadow:0 ${u(4)} ${u(10)} rgba(0,0,0,.45)` }, 'VAGUE'),
      h('div', { style: `position:absolute;left:${u(-2)};right:${u(-2)};bottom:${u(-2)};background:#fffaf0;display:flex;justify-content:space-around;padding:${u(8)} ${u(10)} ${u(4)};text-align:center;color:#1d1a26` }, ...names.map(z => h('div', { style: `flex:1 1 0;min-width:0;line-height:1.02;border-bottom:${u(12)} solid ${z.p.c};margin:0 ${u(8)}` }, h('b', { style: `display:block;white-space:nowrap;font-size:${u(F(z.p.name))};font-weight:800` }, z.p.name), m <= 2 ? (t => h('span', { style: `display:block;white-space:nowrap;font-size:${u(Math.min(42, ((W - 120) / m / Math.max(16, t.length)) * 1.75))};font-weight:700;opacity:.75;padding-bottom:${u(4)}` }, t))(z.p.extra === 'walk' ? 'Nightwear' : print(z.p)) : null))));
    if (m > 2) issue++;
    const white = h('div.mk', { style: 'position:absolute;inset:0;background:#fff;z-index:2' }); g.hud.layer.append(white, el);
    el.animate([{ transform: `scale(1.35) rotate(${issue % 2 ? 7 : -7}deg)`, opacity: 0 }, {}], { duration: 190 / g.clock.speed, easing: 'cubic-bezier(.2,1.5,.4,1)' }); white.animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 260 / g.clock.speed, fill: 'forwards' }); g.later(0.4, () => white.remove());
    return el;
  };

  // ---------------------------------------------------------------- walking
  const strut = (q: Walk, k: number, dt: number, t: number) => {
    const v = q.u, z0 = RUN.door + 0.5, px = v.x, pz = v.z; let e = k;
    // confident people do not hurry on the stairs and then remember there is a camera
    e = lerp(k, smooth(k), 0.35); const lane = (q.i - (q.n - 1) / 2) * Math.min(1.25, wide || 1), z = lerp(z0, q.z, e), fan = smooth(clamp((e - 0.55) / 0.45)); let x = lerp(lane, q.x, fan), y = floorAt(z);
    v.mood = q.p.extra === 'walk' ? 'float' : 'run'; let spin = Math.sin(t * 9.5 + q.i) * 0.13, turn = 0;
    if (q.p.extra === 'walk') { spin = Math.sin(t * 2) * 0.22; if (Math.floor(t * 2) !== Math.floor((t - dt) * 2)) w.bits.burst('zed', v.x + 0.6, v.y + v.tall, v.z, 1, { colours: ['#cfe0ff'], speed: 0.5, up: 1.6, gravity: -0.4, life: 1.4, size: 0.7 }); }
    else if (q.style === 1) y += Math.abs(Math.sin(t * 7)) * 0.4; else if (q.style === 2) turn = clamp((k - 0.45) / 0.4) * Math.PI * 2; else if (q.style === 3) x += Math.sin(k * Math.PI * 3) * 0.55 * (1 - fan);
    if (q.oops === 'stairs' && k > 0.12) { v.mood = 'flail'; spin = (k - 0.12) * -Math.PI * 2 * 3.4; y += Math.abs(Math.sin(k * 15)) * 0.8 * (1 - k); if (Math.floor(k * 15 / Math.PI) !== Math.floor((k - dt / WALK) * 15 / Math.PI)) { g.play('thud', { vol: 0.7 }); w.shake(0.12); w.bits.burst('puff', v.x, v.y + 0.3, v.z + 0.4, 6); } turn = 0; }
    if (q.oops === 'hood') { x += Math.sin(k * Math.PI * 4.5) * 1.15 * (1 - fan * 0.8); spin = Math.sin(t * 17) * 0.2; turn = 0; v.mood = 'flail'; }
    if (q.oops === 'backwards') { spin = Math.sin(t * 7) * 0.2; turn = 0; }
    if (q.oops === 'chicken') { v.mood = 'flail'; spin = Math.sin(t * 24) * 0.16; turn = 0; const c = R.chicken; c.visible = true; c.mood = 'run'; c.x = v.x + (v.x > 0 ? -1.1 : 1.1); c.z = v.z - 0.9; c.y = floorAt(c.z); c.vz = 9; c.vx = 3; c.face = v.x > c.x ? 1 : -1; if (r.chance(0.2)) w.bits.burst('feather', c.x, c.y + 1, c.z, 1, { colours: ['#fff'] }); }
    v.x = x; v.z = z; v.y = y; v.spin = spin; v.turn = turn; v.vx = clamp((x - px) / Math.max(dt, 1e-3), -5, 5); v.vz = clamp((z - pz) / Math.max(dt, 1e-3), 0, 9); if (q.oops === 'backwards') v.face = 1; else if (Math.abs(v.vx) > 0.6) v.face = v.vx > 0 ? 1 : -1;
    if (Math.floor(t * 6.8) !== Math.floor((t - dt) * 6.8)) g.play('step', { vol: 0.25, pan: x / 8 });
  };
  const strike = (q: Walk) => { const v = q.u, o = POSES[q.oops === 'stairs' ? 1 : q.pose]!; q.state = 'pose'; v.x = q.x; v.z = q.z; v.y = RUN.y + (o.up ?? 0) * v.scale; v.vx = v.vz = 0; v.turn = 0; v.spin = (q.p.extra === 'walk' ? 0.3 : o.spin ?? 0) * (q.x > 0 ? -1 : 1); v.mood = q.p.extra === 'walk' ? 'float' : o.mood; if (o.punch) v.punch(o.punch); v.face = q.x > 0 ? -1 : 1; };
  /** A helping hand from whoever is next. */
  const shove = (q: Walk) => { if (q.state === 'fly' || q.state === 'out') return; q.state = 'fly'; const v = q.u, T1 = 0.72, s = q.seat; v.mood = 'flail'; q.vx = (s.x - v.x) / T1; q.vz = (s.z - v.z) / T1; q.vy = (s.y - v.y + 0.5 * 26 * T1 * T1) / T1; q.vs = (s.x > 0 ? -1 : 1) * Math.PI * 2 / T1; v.spin = 0; v.punch(-0.3); w.bits.burst('puff', v.x, v.y + 1, v.z + 0.2, 5); };
  during((dt, t) => { for (const q of all) if (q.state === 'fly') { const v = q.u; q.vy -= 26 * dt; v.x += q.vx * dt; v.y += q.vy * dt; v.z += q.vz * dt; v.spin += q.vs * dt; v.scale += (0.86 - v.scale) * Math.min(1, dt * 5); v.vy = q.vy; v.vx = q.vx; if (v.y <= q.seat.y && q.vy < 0) { v.x = q.seat.x; v.y = q.seat.y; v.z = q.seat.z; v.spin = 0; v.vx = v.vy = 0; v.mood = r.chance(0.5) ? 'cheer' : 'dance'; v.face = v.x > 0 ? -1 : 1; v.punch(-0.35); dim(v); q.state = 'out'; g.play('land', { vol: 0.3, pan: v.x / 9 }); w.bits.burst('puff', v.x, 0.3, v.z + 0.3, 5); } }
    const hood = all.find(q => q.oops === 'hood'); if (hood && R.hood.visible && hood.state === 'walk') { R.hood.position.set(hood.u.x, hood.u.y + 0.45, hood.u.z + 0.02); R.hood.scale.setScalar(sc * 0.94); R.hood.rotation.z = Math.sin(t * 17) * 0.2; }
    R.crowd.forEach((c, i) => { if (Math.floor(t * 0.9 + i * 0.37) !== Math.floor((t - dt) * 0.9 + i * 0.37)) c.jolt(r.range(-0.12, 0.12)); });
    R.spots.forEach((s, i) => { const lead = all.find(q => q.state === 'walk') ?? all.find(q => q.state === 'pose' || q.state === 'dance'), x = lead ? lead.u.x : Math.sin(t * 1.3 + i * 2) * 5, z = lead ? lead.u.z : 1; s.lookAt(x, lead ? lead.u.y + 0.4 : 1, z); s.rotateX(-Math.PI / 2); if (i) return; const m = lead ? groups[lead.group]! : [], mid = m.length ? m.reduce((q, y) => q + y.u.x, 0) / m.length : 0, o = R.pool; o.visible = !bowing && !!lead; o.position.set(mid, floorAt(z + 0.4) + 0.03, z + 0.15); o.scale.set(m.length > 1 ? 0.9 + Math.max(...m.map(y => Math.abs(y.u.x - mid))) + 0.6 : 1.7, m.length > 1 ? 1.3 : 0.95, 1); }); });

  // ---------------------------------------------------------------- the show itself
  const S = R.shot; w.look({ x: 0, y: 5.4, z: S.z * 0.72, lx: 0, ly: 4.6, lz: -5, fov: 30 }, 0);
  g.pads(p => ({ k: 'btn', mode: 'tap', ...roses, tone: p.c }), ps);
  const next = (k: number) => { for (const q of groups[k] ?? []) { g.up(q.p, { label: 'YOU ARE NEXT', sub: 'breathe in', note: 'Look at the TV' }); g.fx(q.p, { m: 'YOU ARE NEXT!', sub: 'Walk tall.', v: [50, 40, 50], s: 'chime', ms: 1100 }); } };
  await g.wait(Math.max(0.1, 1.15 - (g.now - t0))); const start = g.now + 0.55; next(0); quiet(g.hud.open()); w.look({ ...S }, 2.4); g.play('ooh', { vol: 0.6 }); quiet(g.say('mk.open', { now: true }));
  during(() => { if (r.chance(0.09)) R.flash(); });

  /** when each squad arrives at the front */ const when = (k: number) => start + FIRST + k * T; let frame: HTMLElement | null = null;
  for (let k = 0; k < G; k++) {
    const q = groups[k]!, P = when(k), bad = q.find(z => z.oops);
    // shadow on the sheet
    quiet(g.wait(Math.max(0, P - WALK - 0.72 - g.now)).then(() => { R.shades.forEach((s, i) => { const z = q[i]; s.u = z ? { cut: z.real ?? z.u.cut, w: z.u.w, h: z.u.h } as Puppet : null; s.x = (i - (q.length - 1) / 2) * Math.min(1.7, 4.4 / q.length); s.g.scale.setScalar(q.length > 3 ? 0.95 : q.length > 2 ? 1.15 : q.length > 1 ? 1.4 : 1.75); }); next(k + 1); }));
    // and out they come
    await g.wait(Math.max(0, P - WALK - g.now));
    if (k === 0) { w.light('theatre', { sky: '#1b1130', spread: 13 }); g.play('cymbal', { vol: 0.8 }); g.play('cheer', { vol: 0.5 }); w.punch(0.8); }
    R.part = 1; g.play('curtain', { vol: 0.5, rate: 1.4 }); for (const z of q) { const v = z.u; v.visible = true; v.place((z.i - (z.n - 1) / 2) * 1.2, RUN.y + RUN.high, RUN.door + 0.5); z.state = 'walk'; g.up(z.p, { label: 'THIS IS YOU!', sub: 'tap to show off', note: 'Look at the TV' }); if (z.oops === 'hood') { R.hood.visible = true; g.play('stretch', { vol: 0.8 }); } }
    w.bits.burst('spark', 0, RUN.y + RUN.high + 2, RUN.door + 1, 12, { colours: [GOLD, '#ffffff'], speed: 5 }); g.later(0.45, () => { R.part = 0; for (const s of R.shades) s.u = null; });
    if (!bad && !g.talk.busy) { if (r.chance(0.72) && remark(q)) { /* that was about the hat */ } else if (q.length === 1) quiet(g.say('mk.walk', { p: q[0]!.p })); else if (k % 2) quiet(g.say('mk.squad')); }
    let bumped = k === 0;
    await g.loop((dt, t) => { const e = clamp(1 - (P - g.now) / WALK); for (const z of q) strut(z, e, dt, t); if (!bumped && e > 0.84) { bumped = true; g.play('boing', { vol: 0.6 }); g.play('thud', { vol: 0.5 }); for (const z of groups[k - 1]!) shove(z); } return e >= 1; });
    // click
    for (const z of q) { strike(z); if (z.oops === 'backwards' && z.real) { z.u.redraw(z.real); z.u.punch(0.5); w.bits.burst('bang', z.u.x, z.u.y + 2, z.u.z + 0.5, 2, { colours: ['#ffc61a'], speed: 1, size: 0.8, life: 0.5 }); } }
    if (q.some(z => z.oops === 'hood')) { const o = R.hood, x = o.position.x > 0 ? 1 : -1; let v = 9; g.play('whoosh'); quiet(g.loop(dt => { v -= 18 * dt; o.position.y += v * dt; o.position.x += x * 7 * dt; o.position.z += 2 * dt; o.rotation.z -= x * 5 * dt; if (o.position.y > -2) return false; o.visible = false; return true; })); }
    const edge = q.find(z => z.oops === 'edge');
    g.play('crack', { vol: 0.5, rate: 1.5 }); g.play('ding', { vol: 0.35, rate: 1.6 }); w.punch(1); R.flash(k * 3); R.flash(k * 3 + 2); R.flash(k * 3 + 5); for (const z of q) { g.fx(z.p, { f: '#ffffff', m: 'CLICK!', v: [90], ms: 700 }); z.p.spot++; }
    strikeModels(); frame = cover(q); const f0 = frame; g.later(0.08, () => { for (const z of q) if (z.state === 'pose' && z.p.extra !== 'walk') z.u.mood = 'freeze'; });
    await g.wait(Math.min(1.4, T - WALK - 0.05)); // the next ones must not be kept waiting behind the curtain
    f0.animate([{}, { transform: 'translateY(-115%) rotate(-9deg)' }], { duration: 230 / g.clock.speed, fill: 'forwards', easing: 'ease-in' }); g.later(0.3, () => f0.remove()); g.play('paper', { vol: 0.5 }); g.play(k % 2 ? 'clap' : 'cheer', { vol: 0.5 });
    for (const z of q) { const v = z.u; z.state = 'dance'; v.spin = 0; v.y = RUN.y; v.mood = 'dance'; v.punch(-0.25); g.up(z.p, { ...roses, sub: 'you were wonderful' }); }
    if (edge) { quiet(plunge(g, edge, R)); quiet(g.say('mk.oops', { now: true })); }
    else if (bad) { bad.u.mood = 'dizzy'; w.bits.burst('star', bad.u.x, bad.u.y + bad.u.tall, bad.u.z + 0.2, 8, { colours: ['#ffc61a'], speed: 2.5 }); quiet(g.say('mk.oops', { now: true })); g.play('laugh', { vol: 0.7 }); }
    if (R.chicken.visible && bad?.oops === 'chicken') { const c = R.chicken; quiet(g.loop((dt, t) => { c.x += (c.x > 0 ? 6 : -6) * dt; c.vx = c.x > 0 ? 6 : -6; c.face = c.x > 0 ? 1 : -1; c.y = t < 0.3 ? RUN.y : Math.max(0, c.y - 6 * dt); if (Math.abs(c.x) < R.tw + 6) return false; c.visible = false; c.vx = 0; return true; })); }
  }

  // ================================================================ 3. everybody, once more
  await g.wait(0.25); bowing = true; g.play('fanfare', { vol: 0.8 }); w.light('day', { sky: '#3a1d55', spread: 14 }); for (const o of R.spots) o.visible = false; for (const v of R.crowd) dim(v, false);
  const cast = [...ps].sort((a, b) => (mine.get(a)?.u.w ?? 1) - (mine.get(b)?.u.w ?? 1)), N = cast.length, per = N <= 6 ? N : N <= 14 ? Math.ceil(N / 2) : N <= 21 ? 7 : 8, order = r.shuffle(cast), rows = Math.ceil(N / per), zs = rows === 1 ? [-0.8] : rows === 2 ? [-0.8, -4.2] : rows === 3 ? [-0.8, -2.55, -4.2] : [-0.5, -1.75, -2.75, -4.2];
  const big = N <= 4 ? 1.42 : N <= 6 ? 1.3 : N <= 14 ? 1.32 : 0.98, step = Math.min((N <= 6 ? 1.95 : 2.2) * big, (N <= 6 ? 9 : 11.2) / Math.max(1, per - 1));
  order.forEach((p, i) => { const v = w.puppetOf(p); if (!v) return; const row = Math.floor(i / per), m = Math.min(per, N - row * per), c = i % per, z = zs[Math.min(zs.length - 1, row)]!, x = (c - (m - 1) / 2) * step + (row % 2) * 0.35, y = floorAt(z), a = { x: v.x, y: v.y, z: v.z, s: v.scale }, q = mine.get(p); if (q) q.state = 'out'; v.visible = true; dim(v, false); v.mood = 'run'; v.spin = 0; v.turn = 0; if (a.y < -2) { a.x = x > 0 ? 9 : -9; a.y = 0; a.z = z; }
    quiet(g.loop((_, t) => { const k = clamp((t - i * 0.012) / 0.85), hop = Math.sin(k * Math.PI) * 2.4; v.x = lerp(a.x, x, k); v.z = lerp(a.z, z, k); v.y = Math.max(lerp(a.y, y, k) + hop, 0); v.scale = lerp(a.s, big, k); v.vx = (x - a.x) * (k < 1 ? 1 : 0); if (k < 1) return false; v.vx = v.vz = 0; v.y = y; v.mood = 'cheer'; v.face = x > 0 ? -1 : 1; v.punch(-0.3); return true; })); });
  const c = R.chicken; c.visible = true; c.scale = 1.15; c.place(0, RUN.y + RUN.high, RUN.door + 0.4); c.mood = 'run'; c.spin = 0; c.face = 1; quiet(g.loop((dt, t) => { const k = clamp((t - 0.5) / 1.1); c.z = lerp(RUN.door + 0.4, 3.2, k); c.x = Math.min(1.5, step / 2) * k; c.y = floorAt(c.z); c.vz = k < 1 ? 7 : 0; if (k < 1) return false; c.mood = 'cheer'; return true; }));
  g.pads(p => ({ k: 'btn', mode: 'tap', label: 'THROW!', sub: 'one last bow', note: 'Bravo!', tone: p.c }), ps);
  w.look({ x: 0, y: 4.9, z: N <= 6 ? 14.4 : 16.4, lx: 0, ly: N <= 6 ? 3.8 : 3.5, lz: -1, fov: 30 }, 1.1); R.bags.forEach((b, i) => quiet(g.loop((_, t) => { const k = clamp((t - 0.2 - i * 0.08) / 0.7); b.position.y = lerp(13, (N <= 6 ? 7.5 : 8) - (i % 2) * 0.4, 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2); return k >= 1; }))); for (const v of [R.reginald, R.dot]) v.mood = 'cheer';
  // in a small family the judges come down and join in
  if (N <= 6) for (const v of [R.reginald, R.dot]) { const a = { x: v.x, y: v.y, z: v.z }, x = Math.sign(v.x) * Math.min(6.1, ((per - 1) / 2) * step + 2.4); quiet(g.loop((_, t) => { const k = clamp((t - 0.3) / 0.8); v.x = lerp(a.x, x, k); v.y = lerp(a.y, RUN.y, k) + Math.sin(k * Math.PI) * 1.4; v.z = lerp(a.z, -0.7, k); if (k < 1) return false; v.y = RUN.y; v.punch(-0.4); w.shake(0.1); g.play('land', { vol: 0.5 }); return true; })); }
  await g.wait(1.65); quiet(g.say(r.chance(0.5) ? 'mk.bow' : 'makeover.done', { now: true })); g.play('stretch', { vol: 0.6 });
  // one bow, more or less together
  const every = [...order.map(p => w.puppetOf(p)).filter((v): v is Puppet => !!v), c, R.reginald, R.dot];
  for (const v of every) { v.mood = 'sad'; v.jolt(0.5); v.punch(-0.35); } g.fx(ps, { m: 'BOW!', v: [120], ms: 900 });
  await g.loop((_, t) => { const s = 1 + Math.min(1, t / 0.7) * 0.35; R.bags.forEach((b, i) => b.scale.set(s + Math.sin(t * 40 + i) * 0.03, s, s)); return t > 0.75; });
  for (const v of every) { v.mood = 'cheer'; v.punch(0.4); }
  R.bags.forEach((b, i) => g.later(i * 0.09, () => { b.visible = false; g.play('bang', { vol: 0.7, rate: 1.1 + i * 0.08 }); w.shake(0.16); w.bits.burst('paper', b.position.x, b.position.y - 1.4, b.position.z, 70, { speed: 7, up: 4, life: 3.6, gravity: 3.4, drag: 1.5, size: 0.3 }); w.bits.burst('star', b.position.x, b.position.y - 1.4, b.position.z, 16, { speed: 8, life: 2 }); }));
  g.play('win', { delay: 0.1 }); g.play('cheer'); w.punch(1.2); for (let i = 0; i < 6; i++) g.later(i * 0.13, () => R.flash());
  await g.wait(2.7);
}

/** Straight on, because nobody mentioned the end of the runway. */
async function plunge(g: Game, q: Walk, R: Runway): Promise<void> {
  const v = q.u, w = g.world; q.state = 'fly'; q.vx = q.vy = q.vz = q.vs = 0; q.state = 'pose'; const x = v.x;
  v.mood = 'run'; let vy = 0, air = false;
  await g.loop((dt, t) => { if (q.state !== 'pose') return true; if (t < 0.36) { v.z = q.z + (RUN.front + 0.55 - q.z) * (t / 0.36); v.vz = 4; return false; } if (!air) { air = true; v.mood = 'flail'; v.vz = 0; g.play('whistle', { vol: 0.5, rate: 0.8 }); g.play('gasp'); } if (t < 0.64) return false; vy -= 26 * dt; v.y += vy * dt; v.vy = vy; v.spin += dt * 3; return v.y < -3; });
  if (q.state !== 'pose') return; q.state = 'out'; v.vy = 0; v.spin = 0; v.visible = false; g.play('crash'); g.play('laugh', { delay: 0.25 }); w.shake(0.4); w.bits.burst('puff', x, 0.6, RUN.front + 0.6, 16, { speed: 4 }); w.bits.burst('star', x, 0.8, RUN.front + 0.6, 12, { speed: 7 }); g.fx(q.p, { m: 'MIND THE GAP', v: [40, 40, 200], s: 'thud', ms: 1300 }); R.reginald.punch(-0.3);
  // back at the side a moment later, as if nothing had happened
  await g.wait(0.7); if (q.state !== 'out' || v.y > -2) return; v.place(q.seat.x, q.seat.y, q.seat.z); v.scale = 0.86; v.visible = true; dim(v); v.mood = 'dizzy';
}

/** The other side of a contestant is just cardboard. Somebody has written on it. */
function behind(d: Doodle | null): ReturnType<typeof makeCutout> {
  const src: Doodle = d ? { s: d.s.map(s => ({ ...s, c: s.c === 11 ? 11 : 12 })), e: d.e } : { s: [{ c: 12, w: 120, p: [350, 300, 650, 300, 650, 700, 350, 700, 350, 300] }], e: [] }, k = makeCutout(src, 320), c = k.sheet, x = c.getContext('2d')!, fw = c.width / 3;
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = '#c99a62'; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = 'rgba(120,78,36,.35)'; x.lineWidth = 2; for (let y = 4; y < c.height; y += 9) { x.beginPath(); x.moveTo(0, y); x.lineTo(c.width, y); x.stroke(); }
  x.fillStyle = '#3a2413'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (let i = 0; i < 3; i++) { const s = Math.min(fw * 0.2, c.height * 0.24); x.font = `800 ${s}px Shantell, sans-serif`; x.save(); x.translate((i + 0.5) * fw, c.height * 0.52); x.rotate(-0.08); x.fillText('BACK', 0, 0, fw * 0.8); x.restore(); } x.globalCompositeOperation = 'source-over';
  k.texture.needsUpdate = true; k.eyes = []; return k;
}
