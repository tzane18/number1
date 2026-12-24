import type { Input } from '../../shared/proto';
import { clamp, lerp, plural, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import type { Puppet } from '../world/puppet';
import { Hats, Limbs, NAMES, STILT, tip, type Move } from './_prance_pose';
import { ballroom, plan, type Hall, type Plan } from './_prance_set';

/**
 * Strictly Come Prancing. Sir Reginald and Dot show a step, then everybody does it together, on the beat.
 * On the beat you hit the pose with the whole line. Off the beat you kick your neighbour, who falls on the next one.
 * Somebody who is dancing perfectly cannot be knocked over, so a good dancer stops the dominoes.
 * After every dance the camera goes to whoever did the most damage. For the last dance the mirror ball comes loose, and anybody who does not duck goes with it.
 */
type State = 'line' | 'fall' | 'down' | 'up' | 'stuck' | 'fly' | 'star';
interface Chain { by: Dancer; n: number; last: number; done: boolean }
interface Dancer {
  p: Player; u: Puppet; l: Limbs; row: number; col: number; x: number; y: number; z: number; st: State; t: number; th: number; om: number; dir: number; passed: boolean; chain: Chain | null; until: number; hop: number;
  errs: (number | null)[]; /** corrected error of the latest beat */ e: number; side: number; felled: number; best: number; falls: number; stuck: number; rides: number; ang: number; plan: { t: number }[]; late: { at: number; m: Move } | null;
  fx: number; fy: number; fz: number; tx: number; ty: number; tz: number; T: number; spin: number; good: number; held: number; pct: number; quiet: number; /** what their face does until `quiet` */ mood: Puppet['mood']; /** how early or late this person always is, on top of the room */ own: number; lean: number; /** where the ice has taken them */ slip: number; sv: number;
}
interface Beat { t: number; i: number; m: Move; side: number; star: number; res: Map<Dancer, number | null>; closed: boolean }

const WINDOW = 320;
/** Which taps make a bar: easy ones first, then trickier ones. */
const PATTERNS: number[][][] = [[[0, 2], [0, 1, 2]], [[0, 1, 2], [0, 1.5, 3], [0, 2, 3]], [[0, 1, 1.5, 2], [0, 0.5, 1, 2], [0, 1, 2, 2.5]]];
const SIMPLE: number[][][] = [[[0, 2]], [[0, 1, 2], [0, 2, 3]], [[0, 1, 3], [0, 1, 2, 3]]];
const BUSY: number[][][] = [[[0, 1.5, 3], [0, 2, 3]], [[0, 1, 1.5, 2], [0, 0.5, 1, 2], [0, 1, 2, 2.5]], [[0, 0.5, 1.5, 2, 3], [0, 1, 1.5, 2.5, 3], [0, 0.5, 1, 2, 2.5]]];
/** how fast the band plays, before it gets excited */
const tempo = (g: Game) => g.tough(0.9, 1, 1.12);
/** The last dance, three jokes for whoever caused the pile, and what goes wrong with the teachers: taken from a drawer, and never the same twice until the drawer is empty. */
const FINALS: { name: string; mv: Move[] }[] = [{ name: 'Kick, kick, DUCK!', mv: ['kick', 'kick', 'duck'] }, { name: 'Bump, bump, DUCK!', mv: ['bump', 'bump', 'duck'] }, { name: 'Twirl, kick, DUCK!', mv: ['twirl', 'kick', 'duck'] }, { name: 'Jazz, jazz, DUCK!', mv: ['jazz', 'jazz', 'duck'] }];
const drawers = (g: Game) => g.memo('prance.drawers', () => ({} as Record<string, number[]>));
const draw = <T,>(g: Game, name: string, all: readonly T[]): T => { const d = drawers(g); let l = d[name]; if (!l?.length) l = d[name] = g.rng.shuffle(all.map((_, i) => i)); return all[l.shift()!]!; };
let P: Plan, S: Hall, hats: Hats, placed: { p: Player; row: number; col: number; x: number }[] = [];

const prance: Round = {
  id: 'prance', name: 'Strictly Come Prancing', how: 'Tap when the rings meet.', mood: 'rhythm', thumb: 'beat', min: 2, max: 40, secs: 62, music: 'dance', light: 'theatre',
  editions: [{ id: 'dark', name: 'Dancing in the Dark', note: 'Somebody found the light switch.' }, { id: 'stilts', name: 'Strictly on Stilts', note: 'The same steps, from much higher up.' }, { id: 'ice', name: 'Prancing on Ice', note: 'The floor is ice. Falling goes further.' }],
  lines: {
    'prance.title': [{ w: 'R', t: 'Dancing. The noblest form of falling over.' }, { w: 'D', t: 'I have been stretching since Tuesday!' }, { w: 'R', t: 'Straight backs. Pointed toes. Insured hips.' }, { w: 'R', t: 'I trained for this. In Paris. By post.' }],
    'prance.show': [{ w: 'R', t: 'Observe the master.' }, { w: 'D', t: 'Watch his little legs go!' }, { w: 'R', t: 'Like so. With dignity.' }, { w: 'D', t: 'Ooh, I love this one!' }, { w: 'R', t: 'I shall do this only once.' }],
    'prance.domino': [{ w: 'R', t: 'That was a relative, {p}. Not a football.' }, { w: 'D', t: 'Down they go, like dominoes!' }, { w: 'R', t: 'Wrong foot, {p}. Wrong dance, too.' }, { w: 'R', t: 'All of this is the work of {p}.' }],
    'prance.wall': [{ w: 'R', t: 'Nothing moves {p}. Magnificent.' }, { w: 'D', t: 'Somebody stopped the dominoes!' }, { w: 'R', t: 'Solid as a sideboard, {p}.' }],
    'prance.dark': [{ w: 'R', t: 'I can hear dancing. And some furniture.' }, { w: 'D', t: 'I can only see shoes! Lovely shoes!' }, { w: 'R', t: 'Nobody move. Except everybody.' }],
    'prance.good': [{ w: 'R', t: 'They moved as one. I may weep.' }, { w: 'D', t: 'That was actually beautiful!' }, { w: 'R', t: 'Is this really the same family?' }, { w: 'D', t: 'I have got goosebumps!' }],
    'prance.bad': [{ w: 'R', t: 'I have seen better dancing in a tumble dryer.' }, { w: 'D', t: 'Lots of energy! In lots of directions!' }, { w: 'R', t: 'Every one of those was a different dance.' }, { w: 'D', t: 'Nothing is broken, and that is what counts!' }],
    'prance.ball': [{ w: 'R', t: 'That mirror ball was only borrowed.' }, { w: 'D', t: 'The mirror ball is loose! Duck!' }, { w: 'R', t: 'Dance, dance, duck. Mainly duck.' }, { w: 'D', t: 'That should not be swinging like that!' }],
    'prance.stuck': [{ w: 'R', t: '{p} has joined the decorations.' }, { w: 'D', t: 'They stuck! They really stuck!' }, { w: 'R', t: 'Do come down, {p}.' }, { w: 'D', t: 'Look, it is a ride now!' }],
    'prance.star': [{ w: 'R', t: 'The floor belongs to {p}.' }, { w: 'R', t: 'I have waited my whole life for {p}.' }, { w: 'D', t: 'That is what a dancer looks like!' }],
  },

  set(g) {
    P = plan(g.players.length, g.edition); S = ballroom(g, P); hats = new Hats(g, g.players.length + 2); S.lamps('lit'); S.hang(0, S.top + S.R + P.d * 0.2, -1);
    S.sign('Watch, then dance', [], 4, '#7c1f45');
    // a band with another tempo starts again behind the curtain, so that it has settled when everybody can see it
    if (tempo(g) !== 1) { g.sound.hurry(tempo(g)); g.sound.music(null, 0.12); g.sound.music('dance', 0.04); }
    // the people who are really here stand in front and in the middle
    const n = g.players.length, slots = Array.from({ length: n }, (_, i) => { const row = Math.floor(i / P.per), inRow = Math.min(P.per, n - row * P.per); return { row, col: i % P.per, x: (i % P.per - (inRow - 1) / 2 + (P.rows > 1 && inRow === P.per ? (row % 2 ? 0.25 : -0.25) : 0)) * P.gap }; }).sort((a, b) => a.row - b.row || Math.abs(a.x) - Math.abs(b.x));
    placed = g.rng.shuffle(g.players).sort((a, b) => Number(!!a.bot) - Number(!!b.bot)).map((p, i) => ({ p, ...slots[i]! }));
    for (const s of placed) { const u = g.puppet(s.p); u.scale = P.sc; if (P.lift) u.legLen = STILT; u.place(s.x, P.step * s.row + 0.03, -P.deep * s.row); u.mood = 'cheer'; hats.wear(u); }
    g.world.look({ ...wide(), x: -P.wide * 0.32, y: 1.5, z: P.d * 0.6, lx: -P.wide * 0.16, ly: (1.7 + P.lift) * P.sc, lz: 0 }, 0);
  },

  // whatever happens, the lights are on again when the next event begins
  async play(g) { try { await evening(g); } finally { S.lamps('lit'); } },
};

async function evening(g: Game) {
    const w = g.world, n = g.players.length, { sc } = P, ice = g.edition === 'ice', dark = g.edition === 'dark', stilts = P.lift > 0, base = tempo(g);
    /** Phones that run this show in step cannot ask the band for the beat: each of them hears its own, or none at all. Then the clock of the show beats time, and the band follows. */
    const clocked = !!(g as unknown as { steady?: boolean }).steady;
    /** Milliseconds from the beat that still count as on it, as good, and as a duck. The first dance is there to get to know every thumb and every phone, so nobody is strict yet. */
    let OFF = g.tough(230, 140, 120); const FINE = g.tough(115, 70, 50), DUCK = g.tough(260, 170, 120), [TOP, NIL] = g.tough([70, 330], [38, 230], [26, 170]) as [number, number];
    /** when a beat is over for good, and how long the ball waits: a tap that was in time may still be in the post */
    const SHUT = clocked ? 560 : g.tough(460, 390, 390), SLOW = clocked ? 0.25 : g.tough(0.12, 0, 0);
    /** how long each dance goes on, in bars, and the same for the one with the ball */
    const BARS = g.span([3], [2, 2, 3], [2, 2, 3, 3, 4]), D = BARS.length, ENCORE = g.span(4, 4, 6), WAYS = g.tough(SIMPLE, PATTERNS, BUSY), /* the house tries harder when nobody is generous */ AIM = g.tough(1, 1, 0.64);
    const ds: Dancer[] = placed.map(s => { const p = s.p, u = w.puppet(p); return { p, u, l: new Limbs(u), row: s.row, col: s.col, x: s.x, y: P.step * s.row + 0.03, z: -P.deep * s.row, st: 'line', t: 0, th: 0, om: 0, dir: 1, passed: false, chain: null, until: 0, hop: 0, errs: [], e: 0, side: 1, felled: 0, best: 0, falls: 0, stuck: 0, rides: 0, ang: 0, plan: [], late: null, fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, T: 1, spin: 0, good: 0, held: 0, pct: 0, quiet: 0, mood: 'sad', own: 0, lean: p.bot ? g.rng.bell() * (1 - p.bot.skill) * 90 : 0, slip: 0, sv: 0 }; });
    const of = new Map(ds.map(d => [d.p, d])), grid = Array.from({ length: P.rows }, (_, r) => ds.filter(d => d.row === r).sort((a, b) => a.col - b.col)), next = (d: Dancer, dir: number) => grid[d.row]![grid[d.row]!.indexOf(d) + dir];
    const teach = [S.reg, S.dot].map(u => new Limbs(u)); 
    const beats: Beat[] = [], chains: Chain[] = [], cues: { t: number; fn: () => void }[] = [], busy = [0, 0, 0, 0], seen = new Set<Dancer>();
    let phase: 'open' | 'demo' | 'dance' | 'react' | 'ball' | 'end' = 'open', gap = 588 / base, t0 = 0, span = 4, headOn = false, lag = 0, pulse = 0, nextPulse = 0, together = 0, counted = 0, wall: Dancer | null = null, ticks = 0, lastTick = 0, tossed = 0, lit = false, ballT = -1, ballDir = 1, over = false, shout = -9, starNow: Dancer | null = null;
    const cue = (t: number, fn: () => void) => { cues.push({ t, fn }); cues.sort((a, b) => a.t - b.t); }, until = (ms: number) => g.loop(() => g.ms >= ms);
    /** play something exactly on time: asked for a little early, with the rest as a delay */
    const onBeat = (t: number, name: Parameters<Game['play']>[0], o: { vol?: number; rate?: number } = {}) => cue(t - 80, () => g.play(name, { ...o, vary: 0.02, delay: Math.max(0, (t - g.ms) / 1000) } as never));

    // ------------------------------------------------ the band
    /** the first downbeat after a moment. Without a band we count for ourselves */
    const downbeat = (after: number): number => {
      const b = clocked ? null : g.sound.beat(); if (!b) return after; gap = b.gap;
      const s = g.sound as unknown as { cur?: { at: number } | null; ctx?: { currentTime: number } | null }, played = s.cur && s.ctx ? ((s.ctx.currentTime - s.cur.at) * 1000) / gap : 0, k = Math.floor(played + 0.02) + 1;
      let t = g.ms + b.next + ((4 - (k % 4)) % 4) * gap; while (t < after - gap * 0.3) t += gap * 4; return t;
    };
    const band = async (rate: number) => { g.sound.hurry(rate); g.sound.music(null, 0.12); gap = 588 / rate; if (clocked) return; g.sound.music('dance', 0.04); const end = g.now + 0.9; await g.loop(() => !!g.sound.beat() || g.now > end); };
    /** A band that follows the clock starts again on the first beat of the first dance, and later whenever it is out of time. That is only for the ears: nothing in the show may depend on it */
    let tune = 0, joined = false; const follow = () => {
      const c = g.sound.ctx, away = tune - g.ms; if (!tune || away > (c?.outputLatency || c?.baseLatency || 0) * 1000 + 8) return; tune = 0;
      const b = g.sound.beat(), off = b ? (((b.next - away) % b.gap) + b.gap) % b.gap : 0; if (b && joined && Math.min(off, b.gap - off) < 45) return; joined = true; g.sound.music(null, 0.05); g.sound.music('dance', 0.02);
    };

    // ------------------------------------------------ falling over
    const fall = (d: Dancer, dir: number, c: Chain) => { if (d.st !== 'line') return; d.st = 'fall'; d.dir = dir; d.th = -dir * 0.08; d.om = -dir * 1.7; d.passed = false; d.chain = c; d.falls++; d.late = null; d.l.hold = 0; d.u.mood = 'flail'; g.play('squeak', { vol: 0.4 }); };
    const steady = (d: Dancer) => d.st === 'line' && Math.abs(d.e) <= FINE * d.p.body.grip && d.good >= 2;
    /** the wrong foot at the wrong time */
    const boot = (d: Dancer, side: number) => {
      if (d.st !== 'line' || g.now < busy[d.row]! || phase === 'ball') return; let dir = side, q = next(d, dir); if (!q || q.st !== 'line') { dir = -side; q = next(d, dir); }
      busy[d.row] = g.now + (gap / 1000) * (n > 16 ? 2.4 : 1.7);
      const c: Chain = { by: d, n: 0, last: g.now, done: false }; chains.push(c); g.moment(d.p, 1);
      if (!q || q.st !== 'line') { fall(d, side, c); return; }
      d.l.strike('kick', dir, 0.3, 0.4); g.play('boing', { vol: 0.7 }); g.hit({ x: (d.x + q.x) / 2, y: d.y, z: d.z, tall: d.u.tall }, 1);
      if (steady(q)) hold(q, dir, c); else { q.x = q.x; fall(q, dir, c); c.n = 1; d.felled++; }
    };
    const hold = (q: Dancer, dir: number, c: Chain) => {
      q.u.jolt(dir * 0.35); q.u.punch(-0.25); q.u.flash = 0.7; q.u.flashColour.set('#ffe27a'); g.play('ding', { vol: 0.7 }); w.bits.burst('spark', q.x, q.y + 1.4 * sc, q.z + 0.4, 8, { colours: ['#ffe27a', '#ffffff'], speed: 4, size: 0.34, life: 0.6 });
      if (c.n >= 2) { if (g.now - shout > 1.6) { shout = g.now; g.spot(q.p, `${q.p.name} stands firm!`, 1.5); } if (q.held++ < 2) g.bonus(q.p, 50, 'Held the line'); wall = q; }
    };
    /** the replay should show the third one going over, not the silence afterwards */
    const pile = (c: Chain) => { if (!c.done && c.n <= 3) g.moment(c.by.p, c.n === 3 ? 6 : c.n); };
    const settle = (c: Chain) => {
      c.done = true; const d = c.by; d.best = Math.max(d.best, c.n); if (c.n < 2) return;
      d.quiet = g.now + 0.9; d.mood = 'sad'; if (g.now - shout > (c.n >= 4 ? 0.5 : 1.6)) { shout = g.now; g.spot(d.p, `${d.p.name} flattened ${c.n}!`, 1.8); g.play(c.n >= 4 ? 'laugh' : 'ooh', { vol: 0.7 }); }
    };

    // ------------------------------------------------ a tap
    /** how far from the beat, after taking off what is only the room, the phone or a habit. For somebody with a helping hand it counts a little less */
    const miss = (d: Dancer, e: number) => Math.abs(e - lag - d.own) * g.kind(d.p, 1, 0.72);
    const pose = (d: Dancer, b: Beat, off: number) => { if (d.st === 'stuck' || d.st === 'fly' || d.st === 'star') return; d.l.strike(b.m, b.side, b.m === 'duck' ? (gap / 1000) * 1.55 + SLOW : (gap / 1000) * 0.5, off); if (b.m !== 'duck') d.hop = 0.12; if (ice) d.sv += b.side * (off ? 4.6 : 3) * sc; };
    /** whoever hammers hits every beat somewhere, and nobody can learn anything from that. It only matters alone against the house: in a family a child may drum along */ const taps = new Map<Dancer, number>();
    const judge = (d: Dancer, t: number) => {
      taps.set(d, (taps.get(d) ?? 0) + 1);
      const c = g.level > 0 ? lag + d.own : 0; // where the beats are close together, a slow phone must not hit the next one
      let b: Beat | null = null, e = 1e9; for (const q of beats) { const x = t - q.t; if (Math.abs(x - c) < Math.abs(e - c) && Math.abs(x - c) < WINDOW && (q.res.get(d) ?? null) === null) { e = x; b = q; } }
      if (!b) { d.hop = 0.16; if (d.st === 'star') solo(d); return; }
      b.res.set(d, e); d.errs[b.i] = e; const a = miss(d, e); d.e = a; d.late = null;
      if (a <= OFF) { d.good++; pose(d, b, 0); if (a <= FINE) { d.u.punch(0.12); if (n <= 12 || g.rng.chance(0.3)) w.bits.burst('star', d.u.x, d.y + d.u.tall + 0.3, d.z + 0.2, 2, { colours: ['#ffd034'], speed: 1.5, up: 3, size: 0.3, life: 0.6 }); } }
      else { d.good = 0; if (b.m === 'duck') pose(d, b, 0.6); else { pose(d, b, 1); boot(d, b.side); } }
    };
    /** nothing came: they notice, late, and panic */
    const close = (b: Beat) => {
      b.closed = true; let ok = 0, here = 0;
      for (const d of ds) { const r = b.res.get(d) ?? null; if (d.p.bot || d.p.on) here++; if (r === null) { b.res.set(d, null); d.errs[b.i] = null; d.e = 999; d.good = 0; if (d.st === 'line' && b.m !== 'duck') { d.late = { at: g.now + g.rng.range(0, 0.12), m: b.m }; } } else if (miss(d, r) <= OFF) ok++; }
      const k = ok / Math.max(1, here); together += k; counted++; if (b.star >= 0 && k > 0.7) S.star(b.star, 2); if (k > 0.8 && n > 3) g.play('clap', { vol: 0.45 });
    };
    g.onInput = (p, i: Input) => { const d = of.get(p); if (!d) return; if (i.w === 'hit' && p.pad?.k === 'beat') judge(d, i.t as number); else if (d.st === 'star' && typeof i.n === 'number') solo(d); else if (p.pad?.k === 'throw' && (i.w === 'rose' || i.w === 'tomato')) toss(i.w, (i.x as number) || 0); };
    g.botPlay = (p, _dt, send) => { if (p.pad?.k !== 'beat') return false; const d = of.get(p)!; while (d.plan.length && d.plan[0]!.t <= g.ms) send({ w: 'hit', x: 0, t: d.plan.shift()!.t }); return true; };

    // ------------------------------------------------ roses and showing off
    const toss = (what: string, x: number) => { const d = starNow; if (!d || g.now < tossed) return; tossed = g.now + 0.11; x = (x < 0 ? -1 : 1) * (0.42 + Math.abs(x) * 0.6); const rose = what === 'rose'; w.bits.burst(rose ? 'petal' : 'splat', d.u.x + x * 2.4, d.y + 3.2 * sc, d.u.z + 1, rose ? 6 : 3, { colours: rose ? ['#e5342b', '#f56fae'] : ['#d8392f', '#ff6b4a'], speed: 1.6, up: 1, size: 0.34, life: 1.8, floor: 0.08 }); g.play(rose ? 'paper' : 'splat', { vol: 0.3 }); };
    const JOKES = ['revenge', 'proud', 'hat'] as const, MORE = [...JOKES, 'hide', 'dizzy'] as const, BLUNDERS = ['boot', 'up', 'splits', 'spin'] as const, endless = g.length > 0; if (endless) for (const k of ['jokes', 'blunder']) delete drawers(g)[k]; // full drawers, so that nothing comes twice in one long evening
    const SHOW: Move[] = ['kick', 'jazz', 'splits', 'chicken', 'bump'];
    const solo = (d: Dancer) => { d.side = -d.side; d.l.strike(g.rng.pick(SHOW), d.side, 0.34); g.play('step', { vol: 0.5 }); };

    // ------------------------------------------------ every frame
    const home = (d: Dancer) => { d.l.release(); d.st = 'line'; d.u.spin = 0; d.th = 0; d.u.mood = 'idle'; };
    const fly = (d: Dancer, x: number, y: number, z: number, T: number, spin = 0) => { d.st = 'fly'; d.t = 0; d.T = T; d.fx = d.u.x; d.fy = d.u.y; d.fz = d.u.z; d.tx = x; d.ty = y; d.tz = z; d.spin = spin; d.th = d.u.spin; d.u.mood = 'flail'; };
    w.film(S.ball, S.rope);
    let landed: ((d: Dancer) => void) | null = null;
    g.during(dt => {
      while (cues.length && cues[0]!.t <= g.ms) cues.shift()!.fn(); if (clocked) follow();
      for (const b of beats) if (!b.closed && g.ms > b.t + SHUT) close(b);
      while (nextPulse && g.ms >= nextPulse) { pulse++; S.beat((phase === 'dance' || phase === 'ball') && pulse % 4 === 1); nextPulse += gap; for (const d of ds) if (d.st === 'line') d.hop = Math.max(d.hop, 0.05); }
      if (headOn) S.head((((g.ms - t0) / gap) % span + span) % span / span); else S.head(null);
      for (const c of chains) if (!c.done && g.now - c.last > 0.7) settle(c);
      for (const l of teach) { l.update(dt); const u = l.u, bx = S.podX + (u === S.reg ? -1.3 : 1.3); u.x = bx + l.dx; u.y = S.podY + l.dy + (l.w > 0 ? 0 : Math.abs(Math.sin(((g.ms - t0) / gap) * Math.PI)) * 0.08); u.spin = l.tilt; u.turn = l.spin;
        if (slapstick?.u === u) { const q = slapstick; q.t += dt; if (q.what === 'boot') { u.mood = 'dizzy'; const k = clamp(q.t / 0.45); tip(u, bx - k * 0.5, S.podY, 1.5 * k * k); if (q.t - dt < 0.45 && q.t >= 0.45) { g.play('thud'); w.shake(0.12); } } else if (q.what === 'up') { u.mood = 'flail'; u.y = S.podY + Math.max(0, 15 * q.t - 9 * q.t * q.t); } else if (q.what === 'spin') u.mood = 'dizzy'; if (q.t > 2.2) { slapstick = null; u.mood = 'idle'; } } }
      // the ball
      if (ballT >= 0 && phase === 'ball') {
        const G = gap / 1000; if (g.now !== lastTick) { lastTick = g.now; ticks++; } ballT += dt; // a machine that stumbles must not sweep up people whose tap is still in the post
        if (ticks < 4) ballT = Math.min(ballT, 0.4 * G);
        const A = P.wide / 2 + S.R + 5, k = clamp((ballT - 0.3 * G - SLOW) / (1.45 * G)), x = lerp(-A, A, k) * ballDir, low = (1.55 + P.lift * 0.55) * sc + S.R + (P.rows - 1) * P.step * 0.2, z = 0.75 * sc;
        const y = low + (x / A) ** 2 * 4.2; S.hang(x, y, z); S.ball.rotation.z -= (dt * ballDir * 9) / S.R;
        if (k > 0 && k < 1) for (const d of ds) {
          if (d.st === 'stuck') continue; if ((x - d.x) * ballDir < -S.R * 0.55 || (x - d.x) * ballDir > S.R * 1.6) continue;
          if (d.stuck === ballN) continue; const b = duck, r = b ? b.res.get(d) ?? null : null;
          if (r !== null && miss(d, r) <= DUCK) continue; d.stuck = ballN; if (d.st !== 'line') continue;
          d.st = 'stuck'; d.rides++; d.l.release(); d.ang = Math.atan2(d.u.y + 1 - y, d.x - x) - S.ball.rotation.z; d.u.mood = 'flail'; hats.toss(d.u, ballDir * 5); d.falls++; g.moment(d.p, d.rides > 1 ? 9 + d.rides : 3); g.play('splat', { vol: 0.7 }); g.play('squeak'); w.shake(0.16); g.fx(d.p, { m: 'STUCK!', sub: 'Duck to get off', v: [80, 40, 80], s: 'hurt', ms: 1100 });
          if (d.p.on && g.now - shout > 0.5) { shout = g.now; g.spot(d.p, undefined, 1.8); } else w.tag(d.u, d.p.name, { c: d.p.c, secs: 1.8, size: n > 16 ? 0.86 : 1 });
        }
        // a good duck shakes you loose on the way past your own place
        for (const d of ds) if (d.st === 'stuck' && d.stuck !== ballN && k > 0 && (x - d.x) * ballDir > 0) { const r = duck?.res.get(d) ?? null; if (r !== null && miss(d, r) <= DUCK) { fly(d, d.x, d.y, d.z, 0.5, ballDir * 6.3); g.play('pop'); } d.stuck = ballN; }
      }
      const sb = S.ball.position; for (const d of ds) if (d.st === 'stuck') { const a = d.ang + S.ball.rotation.z, R = S.R * 0.9; d.u.x = sb.x + Math.cos(a) * R; d.u.y = sb.y + Math.sin(a) * R - 1.2 * sc; d.u.z = sb.z + S.R * 0.55 + (d.ang % 1) * 0.3; d.u.spin = a - Math.PI / 2; d.u.vx = ballDir * 6; }
      for (const d of ds) {
        const u = d.u; d.t += dt; u.flash = Math.max(0, u.flash - dt * 3); d.hop = Math.max(0, d.hop - dt * 0.9); if (ice) { d.sv += (-d.slip * 22 - d.sv * 2.6) * dt; d.slip = clamp(d.slip + d.sv * dt, -0.8 * sc, 0.8 * sc); }
        if (d.late && g.now > d.late.at) { const m = d.late.m; d.late = null; if (d.st === 'line') { d.side = -d.side; d.l.strike(m, d.side, 0.22, 1); if (d.p.on && g.rng.chance(0.75)) boot(d, d.side); } }
        d.l.update(dt, 0.75 + d.p.body.stride * 0.25);
        if (d.st === 'line' || d.st === 'star') {
          const y = d.y + d.l.dy + Math.sin(Math.min(1, d.hop / 0.12) * Math.PI * 0.5) * d.hop * 1.6 * sc; u.z = d.z; if (stilts) { tip(u, d.x + d.l.dx, y, Math.sin(g.now * 2.1 + d.col * 1.9 + d.row) * 0.055); u.spin += d.l.tilt * 0.7; } else { u.x = d.x + d.slip + d.l.dx; u.y = y; u.spin = d.l.tilt; } u.turn = d.l.spin; u.vx = u.vz = 0;
          if (d.st === 'line' && !over) u.mood = g.now < d.quiet ? d.mood : 'idle';
        } else if (d.st === 'fall') {
          d.om += -d.dir * (4 + 26 * Math.abs(Math.sin(d.th))) * dt; d.th += d.om * dt; tip(u, d.x + d.slip, d.y, d.th);
          if (!d.passed && Math.abs(d.th) > 0.42) { d.passed = true; const q = next(d, d.dir); if (q && q.st === 'line' && d.chain) { d.chain.last = g.now; if (steady(q)) hold(q, d.dir, d.chain); else { fall(q, d.dir, d.chain); d.chain.n++; d.chain.by.felled++; pile(d.chain); if (d.chain.n === 4) w.punch(0.8); } } }
          if (Math.abs(d.th) > 1.45) { d.th = -d.dir * 1.5; d.st = 'down'; d.until = g.now + 1.25; u.punch(-0.3); u.mood = 'dizzy'; hats.toss(u, d.dir * 3.2); g.play('thud', { vol: 0.55 }); w.shake(0.06); w.bits.burst('puff', u.x + d.dir * 0.4, d.y + 0.2, d.z + 0.4, 3, { speed: 2, up: 1 }); d.fx = ice ? d.dir * 5.5 * sc : 0; d.tx = 0; }
        } else if (d.st === 'down') {
          if (d.fx) { d.tx += d.fx * dt; d.fx *= 1 - 1.5 * dt; u.vx = d.fx; for (const q of ds) if (q !== d && q.st === 'line' && q.row === d.row && Math.abs(q.x - (d.x + d.tx + d.dir * sc)) < 0.35 && Math.abs(d.fx) > 1 && d.chain && !steady(q)) { fall(q, d.dir, d.chain); d.chain.n++; d.chain.by.felled++; d.chain.last = g.now; } }
          tip(u, d.x + d.tx, d.y, d.th + Math.sin(d.t * 9) * 0.03);
          if (g.now > d.until && !over) { d.st = 'up'; d.t = 0; d.fz = d.x + d.tx; d.fx = d.tx = 0; u.mood = 'air'; hats.back(u); g.play('jump', { vol: 0.3 }); }
        } else if (d.st === 'up') { const k = clamp(d.t / 0.42); tip(u, lerp(d.fz, d.x, k), d.y + Math.sin(k * Math.PI) * 0.9 * sc, d.th * (1 - smooth(k))); if (k >= 1) { home(d); u.turn = d.l.spin; u.punch(-0.2); g.play('land', { vol: 0.3 }); } }
        else if (d.st === 'fly') { const k = clamp(d.t / d.T); u.x = lerp(d.fx, d.tx, k); u.z = lerp(d.fz, d.tz, k); u.y = lerp(d.fy, d.ty, k) + Math.sin(k * Math.PI) * 2.2 * sc; u.spin = lerp(d.th + d.spin, 0, k); if (k >= 1) { u.spin = 0; if (landed) landed(d); else { home(d); hats.back(u); u.punch(-0.35); g.play('land'); } } }
      }
    });

    const rest0 = () => (S.top + S.R) * 0.5 + 0.4;
    // ------------------------------------------------ one dance
    const swing = g.rng.chance(0.5) ? 1 : -1; let ballN = 0, duck: Beat | null = null, index = 0;
    const perform = (moves: Move[], pattern: number[], bars: number, start: number, label: string): Beat[] => {
      const made: Beat[] = [];
      for (let b = 0; b < bars; b++) pattern.forEach((x, k) => { const bt: Beat = { t: start + (b * 4 + x) * gap, i: index++, m: moves[k % moves.length]!, side: (k + b) % 2 ? -1 : 1, star: k, res: new Map(), closed: false }; made.push(bt); beats.push(bt); onBeat(bt.t, bt.m === 'duck' ? 'whoosh' : 'stamp', { vol: 0.8 }); onBeat(bt.t, 'clap', { vol: 0.35 }); cue(bt.t, () => S.star(k, 1)); });
      for (let b = 0; b < bars; b++) cue(start + (b * 4 - 0.35) * gap, () => pattern.forEach((_, k) => S.star(k, 0)));
      for (const d of ds) if (d.p.bot) { const q = d.p.bot; d.plan = made.filter(b => !g.rng.chance(0.015 + (1 - q.skill) * 0.15 + (b.m === 'duck' ? 0.05 + (1 - q.nerve) * 0.14 : 0))).map(b => ({ t: b.t + d.lean + g.rng.bell() * (55 + (1 - q.skill) * 380) * AIM })).sort((a, b) => a.t - b.t); }
      const own = new Map(ds.map(d => [d.p, Math.round(lag + d.own)])), beats1 = [...pattern.map(x => x - 4), ...made.map(b => (b.t - start) / gap)];
      g.pads(p => ({ k: 'beat', label, t0: start, gap, beats: beats1, lean: own.get(p) ?? 0, near: OFF / g.kind(p, 1, 0.72) })); // the rings meet during the demonstration too: practice that nobody marks
      return made;
    };
    const show = (moves: Move[], pattern: number[], start: number) => { pattern.forEach((x, k) => { const t = start + x * gap, m = moves[k % moves.length]!; onBeat(t, 'drum', { vol: 0.9 }); onBeat(t, 'clap', { vol: 0.5 }); cue(t, () => { S.star(k, 1); teach.forEach((l, i) => l.strike(m, (k % 2 ? -1 : 1) * (i ? -1 : 1), (gap / 1000) * 0.6)); }); }); };
    const learn = () => { const alone = ds.filter(q => !q.p.bot).length < 2, fair = (d: Dancer) => !alone || (taps.get(d) ?? 0) <= counted * 2 + 4, m = ds.filter(d => !d.p.bot && fair(d)).map(d => d.errs.filter((e): e is number => typeof e === 'number').sort((a, b) => a - b)).filter(l => l.length > 2).map(l => l[l.length >> 1]!).sort((a, b) => a - b); if (m.length) lag = clamp(m[m.length >> 1]!, -150, 180);
      // somebody who is always a little late is a dancer with a style, not a bad dancer: most of a steady habit is forgiven
      for (const d of ds) if (!fair(d)) d.own = 0; else { const l = d.errs.filter((e): e is number => typeof e === 'number').map(e => e - lag).sort((a, b) => a - b); if (l.length > 3) d.own = clamp(l[l.length >> 1]! * 0.75, -110, 110); } };
    /** 0..100, how much of the dance they were in step for */
    const mark = (d: Dancer, from = 0) => { let s = 0, k = 0; for (let i = from; i < index; i++) { const e = d.errs[i]; k++; if (typeof e === 'number') { const a = miss(d, e); s += a <= TOP ? 1 : a >= NIL ? 0 : 1 - (a - TOP) / (NIL - TOP); } } return k ? (s / k) * 100 : 0; };
    const W = wide(), tutor = { x: S.podX + 0.8, y: 3.6 + P.lift, z: S.podZ + 11 + P.lift * 2, lx: S.podX, ly: 2.95 + P.lift * 0.55, lz: S.podZ, fov: 30 };

    // ------------------------------------------------ who did that?
    /** real people first, and nobody twice while there are others */
    const care = (d: Dancer) => (g.cast.includes(d.p) ? 2.5 : 0) - (seen.has(d) ? 2 : 0);
    const mourn = (d: Dancer, mood: Puppet['mood'], secs: number) => { d.mood = mood; d.quiet = g.now + secs; };
    const closeUp = (c: Chain | undefined, from: number, secs: number) => {
      const fits = (d: Dancer) => d.st === 'line' || d.st === 'up', hero = c ? c.by : wall && fits(wall) ? wall : [...ds].filter(fits).sort((a, b) => mark(b, from) + care(b) * 6 - mark(a, from) - care(a) * 6)[0]; if (!hero) return; if (c) hero.best = Math.max(hero.best, c.n);
      const d = hero, by = [-1, 1].map(k => next(d, k)).filter((q): q is Dancer => !!q), big = n > 16 ? 1.12 : 1; seen.add(d); shout = g.now;
      w.look({ x: d.x * 0.94, y: d.y + (2.5 + P.lift) * sc, z: d.z + (8.4 + P.lift * 2.6) * sc * big, lx: d.x, ly: d.y + (1.12 + P.lift * 0.85) * sc, lz: d.z, fov: 30 }, 0.32); g.play('whoosh', { vol: 0.4, rate: 1.3 });
      if (!c) { g.spot(d.p, d === wall ? `${d.p.name} stands firm!` : `${d.p.name}: perfect!`, secs); if (d !== wall && mark(d, from) < 80) w.tag(d.u, `${d.p.name} was closest`, { c: d.p.c, secs }); d.l.strike('twirl', 1, 0.5); mourn(d, 'cheer', secs); for (const q of by) mourn(q, 'cheer', secs); w.bits.burst('petal', d.x, d.y + 3 * sc, d.z + 0.6, 14, { colours: ['#e5342b', '#f56fae'], speed: 2, up: 2, size: 0.34, life: 1.6 }); return; }
      g.spot(d.p, `${d.p.name} flattened ${c.n}!`, secs); mourn(d, 'sad', secs); if (!fits(d)) { g.play('laugh', { vol: 0.7 }); return; }
      const up = by.filter(q => q.st === 'line'), joke = endless ? draw(g, 'jokes', MORE) : draw(g, 'joke', JOKES);
      if (joke === 'revenge' && up.length) g.later(0.55, () => { const q = up[0]!; if (d.st !== 'line' || phase !== 'react') return; const k = Math.sign(d.x - q.x) || 1; q.l.strike('kick', k, 0.4); g.play('boing', { vol: 0.8 }); g.hit({ x: (d.x + q.x) / 2, y: d.y, z: d.z, tall: d.u.tall }, 1); fall(d, k, { by: q, n: 0, last: g.now, done: true }); d.passed = true; d.falls--; g.later(0.4, () => { if (phase === 'react') w.look({ x: d.u.x, lx: d.u.x + (d.x - d.u.x) * 0.3 }, 0.3); }); });
      else if (joke === 'proud') { mourn(d, 'cheer', secs); for (const k of [0.35, 0.75, 1.15]) g.later(k, () => { if (d.st === 'line' && phase === 'react') { d.side = -d.side; d.l.strike('jazz', d.side, 0.3); g.play('squeak', { vol: 0.5 }); } }); for (const q of up) mourn(q, 'sad', secs); }
      else if (joke === 'hide') g.later(0.45, () => { if (d.st !== 'line' || phase !== 'react') return; mourn(d, 'brace', secs); d.l.strike('duck', d.side, 1.1); g.play('squeak', { vol: 0.5 }); for (const q of up) q.u.jolt(q.x > d.x ? -0.3 : 0.3); }); // nobody can see me
      else if (joke === 'dizzy') g.later(0.4, () => { if (d.st !== 'line' || phase !== 'react') return; d.l.strike('twirl', 1, 0.45, 1); mourn(d, 'dizzy', secs); g.play('whoosh'); }); // it was all part of the dance
      else g.later(0.5, () => { if (phase !== 'react') return; hats.toss(d.u, 1.4, 9); g.play('pop'); g.later(0.8, () => { hats.back(d.u); d.u.punch(-0.35); g.play('land', { vol: 0.6 }); }); });
    };
    /** the teachers are only human, and one of them is a walrus. It happens as the camera leaves, and nobody ever mentions it */
    let slapstick: { u: Puppet; what: string; t: number } | null = null;
    const blunder = (what: string) => { const [r, o] = teach as [Limbs, Limbs]; slapstick = { u: what === 'spin' ? o.u : r.u, what, t: 0 }; if (what === 'boot') { o.strike('kick', -1, 0.35, 0.3); g.play('boing', { vol: 0.8 }); } else if (what === 'up') { r.u.punch(0.5); g.play('jump'); } else if (what === 'splits') { r.strike('splits', 1, 1.5, 1); g.play('stretch', { vol: 0.8 }); } else { o.strike('twirl', 1, 0.4, 1); g.play('whoosh'); } };

    // ------------------------------------------------ the evening
    const last = draw(g, 'last', FINALS);
    w.look(W, 1.5); const names = (secs: number) => { for (const d of ds) w.tag(d.u, d.p.name, n <= 7 ? { c: d.p.c } : { c: d.p.c, secs, size: n > 16 ? 0.86 : 1 }); };
    const NTH = ['the left end', '2nd from the left', '3rd from the left', '4th from the left'], ROW = ['Front row', 'Second row', 'Third row', 'Back row'];
    if (n > 7) for (const d of ds) if (!d.p.bot) { const l = grid[d.row]!, i = l.indexOf(d), j = l.length - 1 - i; g.fx(d.p, { m: d.row && d.row === P.rows - 1 ? 'Back row' : ROW[d.row]!, sub: i === j ? 'Right in the middle' : i < j ? NTH[i] ?? `${i + 1}th from the left` : (NTH[j] ?? `${j + 1}th from the left`).replace('left', 'right'), f: d.p.c, ms: 2400 }); }
    names(3.4); for (const d of ds) { d.u.mood = 'cheer'; d.hop = 0.2; } g.play('cheer', { vol: 0.6 });
    const used = g.memo('prance.used', () => ({ list: [] as Move[] })), first: Move = 'kick', rest = g.rng.shuffle((['twirl', 'bump', 'jazz', 'chicken', 'splits'] as Move[])).sort((a, b) => Number(used.list.includes(a)) - Number(used.list.includes(b))), later = !!g.edition || (D === 1 && used.list.includes(first)); // with a single dance the kick has to take turns as well
    const moves: Move[] = (later ? [rest[0]!, first, ...rest.slice(1)] : [first, ...rest]).slice(0, D), danced: number[][] = []; if (used.list.length >= 4) used.list = []; for (const m of moves) if ((m !== first || D === 1) && !used.list.includes(m)) used.list.push(m);
    const COL = ['#c03262', '#1f7f8c', '#6a3fa8', '#2f7d4a', '#b3541e']; let start = downbeat(g.ms + 1300); t0 = start; nextPulse = start;
    for (let i = 0; i < D; i++) {
      const ways = WAYS[D > 1 ? Math.round((i * 2) / (D - 1)) : 0]!, m = moves[i]!, pat = g.rng.pick(endless ? ways.filter(q => !danced.some(p => p.join() === q.join())) : ways), bars = BARS[i]!, closing = i === D - 1, from = index, go = start + 4 * gap, end = go + bars * 4 * gap; danced.push(pat);
      t0 = start; tune = start; nextPulse = start; perform([m], pat, bars, go, i ? NAMES[m] : 'Tap when the rings meet!'); show([m], pat, start);
      cue(start - 420, () => { phase = 'demo'; S.sign(NAMES[m], pat, 4, COL[i]!); headOn = true; w.look(tutor, 0.45); g.play('whoosh', { vol: 0.5 }); });
      cue(start - 380, () => { void g.say('prance.show').catch(() => {}); });
      cue(start + (pat[pat.length - 1]! + 0.3) * gap, () => { if (i) blunder(draw(g, 'blunder', BLUNDERS)); }); cue(go - 1.35 * gap, () => { w.look(W, 0.5); if (!i && n > 7) names(3); }); cue(go - 1.15 * gap, () => { void g.hud.big('Now you!', { secs: i ? 0.45 : 0.6, c: '#ffd34d', sub: i ? undefined : 'Tap on the beat, all together' }).catch(() => {}); }); cue(go - gap * 0.4, () => { phase = 'dance'; if (dark) { S.lamps('glow'); g.play('thud', { rate: 1.5 }); g.play('gasp', { vol: 0.6 }); if (!i) void g.say('prance.dark').catch(() => {}); } });
      cue(go + 3 * gap, () => w.look({ ...W, z: W.z * 0.96, y: W.y * 0.98 }, bars * 2.2));
      await until(end - gap * 0.25); learn(); await until(end + 40); phase = 'react'; headOn = false; if (dark) { S.lamps('lit'); g.play('thud', { rate: 1.5 }); }
      shout = g.now; for (const c of chains) if (!c.done) settle(c);
      const all = ds.reduce((s, d) => s + mark(d, from), 0) / n, worstC = chains.filter(c => c.n > 1).sort((a, b) => b.n + care(b.by) - a.n - care(a.by))[0]; chains.length = 0;
      const extra = closing ? 0.7 : 0; closeUp(worstC, from, 1.55 + extra);
      cue(end + 4 * gap, () => { wall = null; });
      for (const d of ds) if (!d.p.bot) { const l = d.errs.slice(from), k = l.filter(e => typeof e === 'number' && miss(d, e) <= OFF).length; g.fx(d.p, { m: `${k} of ${l.length}`, sub: k === l.length ? 'Flawless!' : k > l.length / 2 ? 'Rather good!' : 'So brave!', s: k > l.length / 2 ? 'win' : 'hurt', ms: 1300 }); }
      if (all > 68) { g.play('cheer'); w.bits.confetti(0, S.top + 4, 1, P.wide, 60); } else g.play(all > 45 ? 'clap' : 'laugh');
      if (worstC) void g.say('prance.domino', { p: worstC.by.p }).catch(() => {}); else if (wall) void g.say('prance.wall', { p: (wall as Dancer).p }).catch(() => {}); else void g.say(all > 62 ? 'prance.good' : 'prance.bad').catch(() => {});
      OFF = g.tough(230, 140, 90); start = downbeat(end + 4 * gap);
      if (closing) await until(end + gap * 3);
    }

    // ------------------------------------------------ the mirror ball comes loose
    phase = 'react'; g.sound.dip(0.1, 0.1); g.play('creak'); let y0 = S.ball.position.y; const ballZ = 0.75 * sc, seenAt = P.d * 0.557 - 1.1 - S.R * 0.95; /* all of it inside the picture, or nobody knows what came loose */
    w.look({ ...W, ly: W.ly + P.d * 0.035, y: W.y + P.d * 0.03 }, 0.5); S.sign('Uh oh', [], 4, '#1d1a26');
    await g.loop((_, t) => { S.hang(Math.sin(t * 14) * 0.25 * t, lerp(y0, seenAt, clamp((t - 0.6) / 0.22) ** 2), lerp(-1, ballZ, clamp(t))); S.ball.rotation.z = Math.sin(t * 14) * 0.2; return t > 1.65; });
    g.play('gasp'); g.play('crack'); void g.say('prance.ball', { now: true }).catch(() => {}); y0 = S.ball.position.y; names(3); const A = P.wide / 2 + S.R + 5;
    await g.loop((_, t) => { const k = smooth(t / 0.9); S.hang(-A * k * swing, lerp(y0, (1.62 + P.lift) * sc + S.R + 5, k), ballZ); return k >= 1; });
    w.look(W, 0.6); g.sound.dip(1, 0.1); await band(base * 1.17); start = downbeat(g.ms + 900);
    { const pat = [0, 1, 2], mv = last.mv, bars = ENCORE, go = start + 4 * gap, end = go + bars * 4 * gap; t0 = start; tune = start; nextPulse = start; phase = 'ball'; S.sign(last.name, pat, 4, '#d8392f'); headOn = true;
      const made = perform(mv, pat, bars, go, last.name); show(mv, pat, start); for (const x of [0, 1, 2, 3]) onBeat(start + x * gap, 'drum', { vol: 0.8 });
      for (let b = 0; b < bars; b++) { const q = made[b * 3 + 2]!; cue(q.t, () => { duck = q; ballN = b + 1; ballDir = b % 2 ? -swing : swing; ballT = 0; ticks = 0; g.play('whoosh', { rate: 0.55, delay: 0.15 }); }); }
      cue(go - gap * 1.1, () => { void g.hud.big('Now you!', { secs: 0.45, c: '#ffd34d' }).catch(() => {}); });
      cue(go + 7 * gap, () => { const s = ds.filter(d => d.st === 'stuck' && d.p.on); if (s.length) void g.say('prance.stuck', { p: (s.find(d => !d.p.bot) ?? s[0]!).p }).catch(() => {}); });
      cue(go + 4 * gap, () => w.look({ ...W, z: W.z * 0.96 }, 4)); if (dark) cue(go - gap * 0.4, () => { S.lamps('glow'); g.play('thud', { rate: 1.5 }); });
      await until(end - gap * 0.35);
    }
    // it swings back once more, and the ceiling gives up
    ballT = -1; headOn = false; w.look({ x: 0, y: W.ly + P.d * 0.02, z: P.d * 0.74, lx: 0, ly: rest0(), lz: 0 }, 0.8); const x1 = S.ball.position.x, y1 = S.ball.position.y, rest2 = S.R + 2.7 * sc; learn();
    await g.loop((_, t) => { const k = smooth(t / 0.7); S.hang(lerp(x1, 0, k), lerp(y1, rest2 + 1.6, k), ballZ + 1.4 * k); S.ball.rotation.z += 0.05; return t > 0.75; });
    nextPulse = 0; g.sound.dip(0, 0.03); g.talk.hush(); S.rope.visible = false; S.sign('Oh no', [], 4, '#1d1a26'); g.play('creak', { vol: 0.8 }); for (const d of ds) if (d.st === 'line') { d.quiet = g.now + 3; d.mood = 'brace'; } await g.wait(0.75);
    const y2 = S.ball.position.y; S.rope.visible = false; await g.loop((_, t) => { S.ball.position.y = y2 - 16 * t * t; return S.ball.position.y <= S.R * 0.6; }); if (dark) S.lamps('lit'); w.look(W, 0.5);
    S.ball.visible = false; phase = 'end'; over = true; const bx = S.ball.position; g.play('crash'); g.play('cymbal'); w.shake(0.7); w.hitstop(0.1); w.bits.burst('paper', bx.x, 1.2, bx.z, 110, { colours: ['#ffffff', '#dfe9f7', '#a9c0dc', '#fff2c2', '#f7d9e8'], speed: 9, up: 9, size: 0.3, life: 2.4, floor: 0.06, gravity: 14, drag: 0.8 }); w.bits.burst('puff', bx.x, 0.6, bx.z, 18, { speed: 6, size: 0.7 }); w.bits.burst('star', bx.x, 1.6, bx.z, 40, { colours: ['#ffd034', '#ffffff', '#f56fae'], speed: 11, up: 10, size: 0.42 });
    const riders = ds.filter(d => d.st === 'stuck'); landed = d => { d.st = 'down'; d.x = d.tx; d.y = d.ty; d.z = d.tz; d.tx = d.fx = 0; d.dir = d.x > 0 ? 1 : -1; d.th = -d.dir * 1.5; d.u.spin = d.th; d.u.mood = 'dizzy'; d.u.punch(-0.4); g.play('thud'); w.bits.burst('puff', d.u.x, 0.3, d.u.z, 3, { speed: 2 }); };
    riders.forEach((d, i) => { const s = i % 2 ? 1 : -1; fly(d, clamp(s * (2.2 + (i >> 1) * 1.5) * sc, -P.wide / 2, P.wide / 2), 0.05, 1.6 * sc + (i % 3) * 0.5, 0.6 + (i % 4) * 0.09, s * -9); });
    for (const d of ds) if (d.st === 'line') { d.u.punch(-0.4); d.u.jolt(d.x > 0 ? 0.4 : -0.4); hats.toss(d.u, (d.x > 0 ? 1 : -1) * g.rng.range(1, 5), g.rng.range(8, 13)); }
    await g.wait(1.3);

    // ------------------------------------------------ the best three get the floor
    for (const d of ds) { d.pct = mark(d); d.u.mood = d.st === 'down' ? 'dizzy' : 'idle'; }
    const order = g.rank(p => Math.round(of.get(p)!.pct * 10) - of.get(p)!.falls * 0.001), flat = order.flat().map(p => of.get(p)!), stars = [...flat.filter(d => g.cast.includes(d.p)), ...flat.filter(d => !g.cast.includes(d.p))].slice(0, Math.min(g.span(2, 3, 3), n));
    /** when two stars would show the same number, the decimals say who won */ const percent = (d: Dancer) => (stars.some(q => q !== d && Math.round(q.pct) === Math.round(d.pct)) ? d.pct.toFixed(1) : `${Math.round(d.pct)}`);
    g.pads(p => (stars.some(d => d.p === p) ? { k: 'btn', mode: 'tap', label: 'SHOW OFF!', sub: 'The spotlight is yours', tone: '#d79a1c' } : { k: 'throw', ask: 'Throw something at the stars!', things: ['rose', 'tomato'] }));
    if (n <= 7) for (const d of ds) w.untag(d.u); // from here on only the stars carry a label
    S.lamps('dim'); g.play('thud', { rate: 0.6 }); S.sign('And the stars are', [], 4, '#14182e'); w.look({ x: 0, y: 3.2, z: P.d * 0.85, lx: 0, ly: (2.1 + P.lift) * sc, lz: 1, fov: 30 }, 1); await g.wait(0.7); g.sound.hurry(1); g.sound.dip(0.7, 0.2);
    const podium = { x: 0, y: 3.2 * sc, z: 13.5 * sc + 0.5 + P.lift * 2.4, lx: 0, ly: (1.75 + P.lift * 0.8) * sc, lz: 3.1 * sc + 0.5, fov: 30 };
    for (let i = stars.length - 1; i >= 0; i--) {
      const d = stars[i]!, sx = i === 0 ? 0 : (i === 1 ? -1 : 1) * 3.2 * sc, z = 3.1 * sc + (i ? 0 : 0.5); if (i) S.boards('away'); else { w.look(podium, 0.45); g.later(0.45, () => { S.boards('crown', podium); S.sign('And the best is', [], 4, '#14182e'); }); await g.hush(1.5); }
      d.l.release(); landed = q => { q.x = q.tx; q.y = q.ty; q.z = q.tz; home(q); q.st = 'star'; q.u.mood = 'cheer'; q.u.punch(-0.35); hats.back(q.u); solo(q); };
      fly(d, sx, 0.06, z, 0.5, 6.3 * (i ? 1 : -1)); for (const q of ds) if (q !== d && q.st === 'down' && Math.abs(q.x + q.dir * 0.6 - sx) < 1.7 * sc) fly(q, clamp(q.x + Math.sign(q.x - sx || 1) * 3 * sc, -P.wide / 2, P.wide / 2), 0.05, q.z - 0.6, 0.4);
      await g.wait(0.5); starNow = d; S.spot(i, sx, 0.05, z, true); landed = q => { if (q === d) return; q.x = q.tx; q.y = q.ty; q.z = q.tz; q.st = 'down'; q.tx = q.fx = 0; q.u.mood = 'dizzy'; };
      if (i) w.look({ x: sx * 0.7, y: 2.6 + P.lift, z: z + 9.5 * sc + P.lift * 2.6, lx: sx, ly: (1.35 + P.lift * 0.8) * sc, lz: z, fov: 30 }, 0.4); g.spot(d.p, `${d.p.name}: ${percent(d)} percent`, 9); g.play(i ? 'cheer' : 'win'); g.play('clap');
      if (i === 0) { g.hit({ x: sx, y: 0, z: z - 1.2, tall: 2.4 * sc }, 3, d.p.c); w.bits.confetti(0, 7, z, 12, 160); g.play('cheer'); void g.say('prance.star', { p: d.p, now: true }).catch(() => {}); S.sign(d.p.name + '!', [], 4, '#c03262'); }
      for (let k = 0; k < (i ? 2 : 3); k++) { await g.wait(0.5); solo(d); if (i === 0 && k === 1) { for (const q of ds) if (q.st === 'line') q.u.mood = 'cheer'; } } 
    }
    await g.wait(1.1); for (const d of ds) d.l.release(); for (const d of stars) w.tag(d.u, d.p.name, { c: d.p.c, secs: 0.05 }); for (const l of teach) l.release();
    S.boards('up'); S.sign('Once more, slowly', [], 4, '#1d1a26'); S.lamps('lit'); for (const i of [0, 1, 2]) S.spot(i, 0, 0, 0, false);

    // ------------------------------------------------ prizes
    const real = (d: Dancer) => g.cast.includes(d.p), champs = new Set([...order[0]!, stars[0]!.p]), shame = (d: Dancer) => d.best * 1.2 + d.felled * 0.5 + d.rides * 1.4 + d.falls * 0.12, bad = ds.filter(d => !champs.has(d.p) && shame(d) > 0).sort((a, b) => Number(real(b)) - Number(real(a)) || shame(b) - shame(a))[0];
    const top = stars[0]!, pc = percent(top), why = (d: Dancer) => d.rides >= 2 ? `Rode the mirror ball ${times(d.rides)}` : d.best >= 3 && d.rides ? `Flattened ${d.best} relatives, then left by mirror ball` : d.best >= 3 ? `Flattened ${d.best} relatives with one kick` : d.rides ? 'Left the floor on a mirror ball' : d.felled ? `Kicked over ${plural(d.felled, 'innocent dancer')}` : `Fell over ${times(d.falls)}, beautifully`;
    g.finish({ order, best: `${pc} percent in step${top.falls ? `, fell over ${times(top.falls)}` : ' and never fell over'}`, worst: bad ? { p: bad.p, why: why(bad) } : undefined, marks: { of: new Map(ds.map(d => [d.p, Math.round(d.pct)])), say: k => `${Math.round(k)} percent in step` } });
}
const times = (k: number) => (k === 1 ? 'once' : k === 2 ? 'twice' : `${k} times`);
function wide() { const ly = P.d * 0.25 - 1.1; return { x: 0, y: ly + P.d * 0.16, z: P.d, lx: 0, ly, lz: -P.deep * (P.rows - 1) * 0.5, fov: 30 }; }
export default prance;
