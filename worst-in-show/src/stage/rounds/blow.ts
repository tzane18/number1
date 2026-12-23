import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { corrugated, paint } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { Balloon, cheeksFor } from './_blow_body';
import { DRUM, JUDGES, M, POLES, ROOF, tent, type Tent } from './_blow_set';

/**
 * The Big Blow. Hold and your contestant swells up, let go and it whizzes down the tent with a rude noise.
 * Everybody has three goes, each one starting where the last one ended, so the distances add up by themselves
 * and whoever is furthest to the right is winning.
 *
 * Nobody knows how much they can hold. To be fair everybody gets the same three sets of lungs tonight
 * (small, middling, enormous) in a different order.
 */
type Phase = 'ready' | 'blow' | 'fly' | 'flop' | 'rest' | 'doze';
interface Stop { v: THREE.Vector3; r: number; fn: () => void }
interface Act {
  p: Player; u: Puppet; b: Balloon; phase: Phase;
  x: number; y: number; z: number;
  /** metres so far, metres of each go, bangs, and how long this breath has lasted */
  total: number; goes: number[]; bangs: number; lungs: number[];
  t0: number; limit: number; size: number; danger: number; seed: number; creak: number; buzzAt: number; panic: number;
  path: THREE.CatmullRomCurve3 | null; at: number; secs: number; from: number; stops: Stop[]; spin: number; trail: number; screen: number; to: { x: number; z: number };
  since: number; rude: number; rag: number; tagAt: number;
  worst: { v: number; why: string } | null;
}
const FULL = 7; // seconds from empty to the biggest anybody can ever be
const GRACE = 0.38; // how long the bang waits for a late message from a slow phone
const N0 = ['One', 'Two', 'Three'];

let stage: Tent, spots: { x: number; y: number; z: number }[] = [], SC = 1;

/** where everybody stands to begin with: a choir on risers */
function line(n: number) {
  SC = n <= 4 ? 1.2 : n <= 7 ? 1.08 : n <= 12 ? 0.94 : n <= 20 ? 0.88 : 0.8;
  const rows = n <= 5 ? 1 : n <= 12 ? 2 : n <= 21 ? 3 : 4, per = Math.ceil(n / rows), gap = SC * (n <= 5 ? 2.5 : 2.05), deep = 1.35, step = n > 12 ? 0.85 : 0.95;
  const x0 = -per * gap - (rows > 1 ? gap * 0.5 : 0) - 0.4; spots = [];
  for (let i = 0; i < n; i++) { const r = Math.floor(i / per), k = i % per, inRow = Math.min(per, n - r * per); spots.push({ x: -0.8 - (rows > 1 && r % 2 ? gap * 0.5 : 0) - gap * (k + 0.35 + (per - inRow) / 2), y: 0.45 + r * step, z: 1.5 - r * deep }); }
  return { x0, rows, deep, step };
}

const blow: Round = {
  id: 'blow', name: 'The Big Blow', how: 'Hold to inflate. Let go before you burst.', mood: 'nerve', thumb: 'btn', min: 2, max: 40, secs: 60, music: 'nerve', light: 'day',
  lines: {
    'blow.title': [{ w: 'R', t: 'The Big Blow. A noble sport, ruined by the noise.' }, { w: 'D', t: 'I brought an umbrella. You will see why.' }, { w: 'R', t: 'My grandfather burst at this event. Twice.' }],
    'blow.hold': [{ w: 'D', t: 'Look at those cheeks!' }, { w: 'R', t: 'Magnificent. They are entirely full of air.' }, { w: 'D', t: 'Oh, I cannot watch. I am watching.' }, { w: 'R', t: 'Nobody is breathing. Splendid.' }, { w: 'D', t: 'Is that creaking normal, Reginald?' }],
    'blow.burst': [{ w: 'R', t: '{p} has gone off.' }, { w: 'R', t: 'There is now slightly less of {p}.' }, { w: 'D', t: 'Pop! Oh, that was so greedy!' }, { w: 'R', t: 'Somebody fetch a dustpan for {p}.' }, { w: 'D', t: 'They are fine! They are just flat!' }],
    'blow.many': [{ w: 'R', t: 'It is like a firework display, with relatives.' }, { w: 'D', t: 'They are all going off at once!' }, { w: 'R', t: 'Greed. Pure greed. I love this sport.' }],
    'blow.far': [{ w: 'R', t: 'What a noise. What a distance. Well done, {p}.' }, { w: 'R', t: '{p} flew beautifully, and sounded dreadful.' }, { w: 'D', t: 'That was the longest rude noise I ever heard!' }, { w: 'R', t: 'A new record for {p}.' }],
    'blow.small': [{ w: 'R', t: 'That was barely a hiccup, {p}.' }, { w: 'R', t: 'I have sneezed further than {p}.' }, { w: 'D', t: 'Aw. It was a very polite little puff.' }],
    'blow.screen': [{ w: 'D', t: 'Hello! You are on the television!' }, { w: 'R', t: 'Kindly get off the glass, {p}.' }, { w: 'R', t: 'We shall need a cloth for {p}.' }],
    'blow.judge': [{ w: 'R', t: 'That went straight through my tea.' }, { w: 'R', t: 'I have been struck by a contestant.' }, { w: 'D', t: 'Reginald! They parted your moustache!' }],
    'blow.gas': [{ w: 'D', t: 'Who swapped the air for helium? It was me!' }, { w: 'R', t: 'Helium. The champagne of gases.' }, { w: 'D', t: 'Last go! And now everybody floats!' }],
  },

  set(g) {
    M.u = g.players.length > 12 ? 0.46 : 0.64; M.end = 91 * M.u; const stand = line(g.players.length); stage = tent(g, stand);
    const W = Math.max(13, -stand.x0 + 5); g.world.look({ ...frame(stand.x0 - 0.8, stand.x0 - 0.8 + W, g.players.length), fov: 30 }, 0); g.world.light('day', { sky: '#1d4a57', spread: 20 });
  },

  async play(g) {
    const w = g.world, n = g.players.length, few = n <= 12;
    const cheeks = cheeksFor(g, n);
    // the same three sets of lungs for everybody, shuffled
    const acts: Act[] = g.players.map((p, i) => {
      const u = w.puppet(p), s = spots[i]!, b = new Balloon(g, p, u, SC, cheeks, i); u.place(s.x, s.y, s.z); u.face = 1;
      return { p, u, b, phase: 'rest', x: s.x, y: s.y, z: s.z, total: 0, goes: [], bangs: 0, lungs: g.rng.shuffle([3.2, 4.8, 6.5]).map(v => v + g.rng.range(-0.35, 0.35)), t0: 0, limit: 5, size: 0, danger: 0, seed: g.rng.next() * 50, creak: 0, buzzAt: 0, panic: 0.9, path: null, at: 0, secs: 1, from: 0, stops: [], spin: 0, trail: 0, screen: 0, to: { x: 0, z: 0 }, since: 9, rude: 0, rag: 0, tagAt: 0, worst: null };
    });
    const act = new Map(acts.map(a => [a.p, a]));
    let go = 0, rate = 1, goAt = Infinity, closing = Infinity, gas = false, talkAt = 0, lens: Act | null = null, lensUsed = -1, judged = false, burstsNow = 0, record = 0, flagX = 0, noiseAt = 0; const shown: number[] = [], glazed = new Set<Act>(); let final = false, bow: Act | null = null as Act | null, view = { a: 0, b: 13 };
    /** where somebody belongs between goes. Nought metres means still standing at the edge of the risers */
    const floorOf = (a: Act) => { if (a.total) return { x: Math.min(M.end - 0.5, a.total * M.u), y: 0, z: a.to.z }; const up = n > 5 && Math.floor(a.seed * 7) % 2, f = spots[0]!, b = up ? spots.find(q => q.y > f.y) ?? f : f; return { x: -0.9 - (a.seed % 1) * Math.min(5, n * 0.35), y: b.y, z: b.z }; };
    const live = (a: Act) => a.phase === 'ready' || a.phase === 'blow' || a.phase === 'fly' || a.phase === 'flop';
    const say = (key: string, p?: Player, gap = 4.5, now = false) => { if (!now && g.now < talkAt) return; talkAt = g.now + gap; void g.say(key, { p, now }).catch(() => {}); };
    const pan = (a: Act) => clamp((a.x - (view.a + view.b) / 2) / 16, -0.8, 0.8);
    const vol = clamp(1.15 - n * 0.022, 0.45, 1);

    /** a place to lie down that nobody else is using */
    const bed = (a: Act, x: number) => { let best = 0, bs = Infinity; for (let i = 0; i < 9; i++) { const z = few ? -2.5 + i * 0.58 : -2.8 + i * 0.72; let s = Math.abs(z - 0.4) * 0.05 + g.rng.next() * 0.05; for (const q of acts) if (q !== a) { const qx = q.phase === 'fly' ? q.to.x : q.x, qz = q.phase === 'fly' ? q.to.z : q.z, dx = Math.abs(qx - x) / (1.7 * SC), dz = Math.abs(qz - z) / 1.3; if (dx < 1 && dz < 1) s += (1 - dx) * (1.1 - dz); } if (s < bs) { bs = s; best = z; } } return best; };

    // ------------------------------------------------ let go!
    const letGo = (a: Act, held: number) => {
      const s = clamp((Math.min(held, a.limit / rate) * rate) / FULL), body = a.p.body, metres = Math.max(1, Math.round((2.5 + 21 * s ** 1.15) * (gas ? 1.6 : 1) * (0.96 + body.round * 0.08) * (1 + (body.drag - 1) * -0.2) * 10) / 10);
      a.goes.push(metres); a.total += metres; a.size = s; a.from = Math.max(s, 0.12); a.phase = 'fly'; a.at = 0; a.stops = []; a.trail = 0; a.screen = 0; a.u.mood = 'flail';
      const x1 = Math.min(M.end - 0.5, a.total * M.u), z1 = bed(a, x1), R = g.rng, P: THREE.Vector3[] = [], v = (x: number, y: number, z: number) => { const q = new THREE.Vector3(x, y, z); P.push(q); return q; };
      a.to = { x: x1, z: z1 };
      const x0 = a.x, y0 = a.y, dx = x1 - x0, high = Math.min(ROOF, 3 + s * 9), loops = Math.max(1, Math.round(s * 4.4));
      const touch = (q: THREE.Vector3, r: number, fn: () => void) => a.stops.push({ v: q, r, fn });
      const boing = (q: THREE.Vector3) => touch(q, 0.8, () => { a.u.punch(-0.35); w.bits.burst('puff', a.x, a.y + 1, a.z, 4); g.play('boing', { vol: 0.45 * vol, pan: pan(a), rate: gas ? 1.7 : 1.1 }); });
      v(x0, y0, a.z); v(x0 + 0.3, y0 + 1.6 + s, a.z);
      const glass = lensUsed < go && go > 0 && !lens && s > 0.42 && !glazed.has(a) && !final; if (glass) { lensUsed = go; lens = a; glazed.add(a); }
      const visit = !judged && s > 0.4 && x0 < JUDGES - 1 && x1 > JUDGES - 4;
      for (let i = 0; i < loops; i++) {
        const k = (i + 0.6) / (loops + 0.4), cx = x0 + dx * k + R.range(-1.4, 1.4) * s, r = R.range(0.9, 1.5) * (1.25 - k * 0.6), cy = clamp(high * (1 - k * 0.55) * R.range(0.6, 1), r + 0.5, ROOF - 1.6), cz = R.range(-1.6, 2.4), sg = R.chance(0.72) ? 1 : -1, tilt = R.range(-0.6, 0.6);
        for (let j = 0; j < 5; j++) { const an = -Math.PI / 2 + sg * (j / 4) * Math.PI * 1.8; v(cx + Math.cos(an) * r * 1.15, cy + Math.sin(an) * r, cz + Math.sin(an) * r * tilt); }
        if (i === 0 && s > 0.55) boing(v(cx + dx * 0.08, ROOF - 0.6, cz * 0.5));
        else if (R.chance(0.5)) boing(v(cx + dx * 0.06, 0.15, cz));
      }
      if (visit) { judged = true; const q = v(JUDGES - 0.6, 1.5, -3.6); touch(q, 1.1, () => { stage.reg.punch(-0.5); stage.reg.jolt(0.6); stage.reg.mood = 'flail'; stage.dot.mood = 'cheer'; g.later(1.5, () => { stage.reg.mood = 'dizzy'; }); g.later(3.2, () => { stage.reg.mood = stage.dot.mood = 'idle'; }); w.bits.burst('paper', JUDGES, 1.8, -3, 26, { colours: ['#fffaf0', '#f3e6cd'], speed: 5, floor: 0.05 }); w.bits.burst('drop', JUDGES - 0.8, 1.8, -3, 14, { colours: ['#9b5a2b'], speed: 4, up: 6 }); g.play('crash', { vol: 0.8 }); g.play('gasp'); w.shake(0.25); g.fx(a.p, { m: 'Sorry, Reginald!', v: [60, 30, 60], ms: 1200 }); say('blow.judge', a.p, 4, true); }); }
      const p = POLES.find(q => q > x0 + 1.5 && q < x1 - 0.8);
      if (p && s > 0.5 && R.chance(0.45)) { for (let j = 0; j <= 9; j++) { const an = (j / 4) * Math.PI * 2 + Math.PI / 2; const q = v(p + Math.cos(an) * 1.25, 4.2 - j * 0.16, -4.2 + Math.sin(an) * 1.25); if (j === 1) touch(q, 0.9, () => g.play('squeak', { vol: 0.6 * vol, pan: pan(a) })); } }
      if (x0 < DRUM - 1 && x1 > DRUM + 0.5 && R.chance(0.6)) { const q = v(DRUM, 1.5, -3.3); touch(q, 1, () => { g.play('drum', { rate: 0.7 }); g.play('cymbal', { vol: 0.5 }); a.u.punch(-0.5); stage.drum.userData.k = 1; w.bits.burst('star', DRUM, 2, -3, 10); for (const u of stage.band) u.punch(0.4); }); }
      v(x1 - Math.min(1.6, dx * 0.2) - 0.2, 1.7 + s, z1 * 0.7); v(x1, 0, z1);
      a.path = new THREE.CatmullRomCurve3(P, false, 'centripetal'); a.path.arcLengthDivisions = 160; const L = a.path.getLength(); a.secs = clamp(0.55 + L / 21, 0.9, 3.3); if (glass) a.screen = 0.001;
      g.play('deflate', { vol: 0.9 * vol, rate: (1.55 - s * 0.85) * (gas ? 1.45 : 1), pan: pan(a) }); g.play('whoosh', { vol: 0.4 * vol, pan: pan(a) });
      g.moment(a.p, 0.5 + (1 - s) * 0.4);
      g.pad(a.p, { k: 'btn', mode: 'hold', label: 'PFFFT!', sub: 'Hold to be even ruder', tone: '#8a3fd1' });
      g.fx(a.p, { v: Array.from({ length: Math.ceil(s * 7) }, () => [45, 25]).flat(), s: 'up' });
    };

    // ------------------------------------------------ too much!
    const bang = (a: Act, late: number) => {
      const s = clamp(a.limit / FULL), was = [...acts].sort((q, r) => r.total - q.total)[0]!, led = was === a && a.total > 0, secs = a.limit / rate;
      a.goes.push(0); a.bangs++; a.phase = 'flop'; a.since = 0; a.b.pink = 0; a.y += a.u.tall * 0.4; a.rag = 1; a.b.rag = 1; a.u.mood = 'float'; burstsNow++;
      const value = 1 + s + (led ? 1.2 : 0) + (final ? 0.6 : 0) + (late > 0 && late < 0.16 ? 0.5 : 0);
      if (!a.worst || value > a.worst.v) { a.worst = { v: value, why: led ? 'Was winning. Wanted more. Went bang' : late > 0 && late < 0.16 ? 'Let go one blink after the bang' : s > 0.78 ? `Held on for ${secs.toFixed(1)} seconds. Then everywhere` : `Went bang after ${secs.toFixed(1)} seconds` }; g.moment(a.p, value + 1); }
      const y = a.y + 0.4, cols = [a.p.c, a.p.c, '#ffffff', '#ff8fb0', '#ffc61a'];
      w.bits.burst('bang', a.x, y, a.z + 0.5, 1, { size: 4.4 * SC, life: 0.22, speed: 0, up: 0, gravity: 0, colours: ['#fff3c4'] });
      w.bits.burst('bang', a.x, y, a.z + 1, 1, { size: 2.7 * SC, life: 0.2, speed: 0, up: 0, gravity: 0, colours: ['#ff5a3c', '#ff7f1f', '#f0457c'] });
      w.bits.burst('paper', a.x, y, a.z + 0.3, n > 14 ? 18 : 34, { colours: cols, speed: 8, up: 6, life: 2.6, floor: 0.08, size: 0.28 }); w.bits.burst('star', a.x, y, a.z + 0.4, n > 14 ? 5 : 10, { speed: 9, up: 5, colours: cols });
      g.play('bang', { vol: clamp(0.6 + s * 0.5) * vol, rate: 1.25 - s * 0.4, pan: pan(a) }); w.shake((n > 14 ? 0.16 : 0.32) + s * 0.1); if (few) w.hitstop(0.05);
      for (const q of acts) if (q !== a && Math.hypot(q.x - a.x, q.z - a.z) < 3.4) { q.u.jolt(q.x > a.x ? 0.4 : -0.4); q.u.punch(0.25); }
      for (const f of stage.fans) if (g.rng.chance(0.4)) f.punch(0.35);
      g.fx(a.p, { m: 'BANG!', sub: late > 0 && late < 0.3 ? 'So close. So very flat.' : 'Too much. You are now flat.', f: '#ff4f7d', v: [160, 50, 60], s: 'hurt', ms: 1600 });
      g.pad(a.p, { k: 'btn', mode: 'hold', label: 'PFFFT!', sub: 'Put the others off', tone: '#8a3fd1' });
      say(burstsNow >= 3 ? 'blow.many' : 'blow.burst', a.p, 5);
    };

    // ------------------------------------------------ thumbs. The moment on the phone counts, not when we heard about it
    g.onInput = (p, i) => {
      const a = act.get(p); if (!a || typeof i.v !== 'number' || i.t === undefined) return;
      if (i.v === 1 && a.phase === 'ready' && g.ms >= goAt && i.t < closing + 300) start(a, i.t);
      else if (i.v === 0 && a.phase === 'blow') release(a, i.t);
    };
    const start = (a: Act, t: number) => { a.phase = 'blow'; a.t0 = Math.max(goAt, t); a.creak = 0; a.buzzAt = g.now + 0.8; a.panic = g.rng.range(0.8, 0.9); a.u.punch(0.3); g.play('inflate', { vol: 0.5 * vol, pan: pan(a), rate: gas ? 1.5 : 1 }); g.up(a.p, { sub: 'Let go before you burst!' }); };
    const release = (a: Act, t: number) => {
      const held = Math.max(0, (t - a.t0) / 1000), lim = a.limit / rate;
      // a slip of the thumb is not a go
      if (held < 0.28) { a.phase = 'ready'; a.b.full = 0; a.b.pink = 0; g.play('squeak', { vol: 0.5, pan: pan(a) }); a.u.punch(0.3); g.up(a.p, { sub: 'Keep holding!' }); return; }
      if (held > lim + 0.05) bang(a, held - lim); else letGo(a, held);
    };

    // ------------------------------------------------ everything that moves
    const V = new THREE.Vector3(), Q = new THREE.Vector3();
    g.during((dt, t) => {
      const flying = acts.filter(a => a.phase === 'fly').length; let rude = 0; for (const a of acts) if (a.p.held && !live(a)) rude++;
      for (const a of acts) {
        const u = a.u, px = a.x, py = a.y, pz = a.z; a.since += dt;
        if (a.phase === 'ready') {
          u.mood = 'idle'; u.spin = damp(u.spin, 0, 8, dt);
          if (g.ms >= goAt && a.p.held) start(a, a.p.heldAt);
          else if (g.ms > closing + 380) { a.phase = 'doze'; a.goes.push(0); u.mood = 'sad'; w.bits.burst('zed', a.x + 0.3, a.y + u.tall, a.z, 4, { colours: ['#ffffff'], speed: 0.8, up: 1.4, gravity: 0, life: 2.4, size: 0.5 }); g.play('snore', { vol: 0.4 }); g.fx(a.p, { m: 'Hello?', sub: 'You forgot to hold the button', v: [80, 60, 80], ms: 1800 }); }
        } else if (a.phase === 'blow') {
          const lim = a.limit / rate, held = Math.max(0, (g.ms - a.t0) / 1000);
          // somebody whose phone has gone lets go at the moment it went
          if (!a.p.bot && !a.p.on) { release(a, Math.max(a.t0 + 300, a.p.offAt * 1000)); continue; }
          const s = Math.min(held, lim) * rate / FULL, d = clamp(held / lim); a.size = s; a.danger = d;
          a.b.full = s ** 0.8 + Math.sin(t * 9 + a.seed) * 0.012; a.b.pink = smooth((d - 0.25) / 0.75);
          // rude noises nearby make everybody wobble, so the wobble cannot quite be trusted
          const tr = d ** 3 + Math.min(0.28, rude * 0.05) * (0.5 + 0.5 * Math.sin(t * 3 + a.seed));
          const hold = held >= lim;
          u.spin = hold ? 0 : Math.sin(t * (24 + d * 22) + a.seed) * 0.085 * tr; u.x = 0;
          a.x += (Math.sin(t * 51 + a.seed) * tr * 0.5) * dt * (hold ? 0 : 1);
          u.mood = hold ? 'freeze' : d > a.panic ? 'flail' : d > 0.22 ? 'float' : 'brace';
          if (gas) a.y = damp(a.y, floorOf(a).y + 0.2 + s * 4.6 + Math.sin(t * 1.8 + a.seed) * 0.25, 3, dt);
          const c = d > 0.9 ? 3 : d > 0.72 + (a.seed % 1) * 0.06 ? 2 : d > 0.48 + (a.seed % 1) * 0.1 ? 1 : 0;
          if (c > a.creak) { a.creak = c; if (g.now > noiseAt) { noiseAt = g.now + 0.07; g.play(c === 3 ? 'stretch' : 'creak', { vol: (0.3 + c * 0.16) * vol, rate: (0.8 + c * 0.2) * (gas ? 1.4 : 1), pan: pan(a) }); } u.punch(-0.12); g.up(a.p, { label: ['HOLD', 'Creak', 'CREAK!', 'EEEEK!'][c]!, tone: ['#2b8c87', '#f56fae', '#f0457c', '#e5342b'][c]! }); if (go === 0 && c === 1) say('blow.hold', undefined, 5); }
          if (g.now > a.buzzAt && !hold) { a.buzzAt = g.now + 0.32; if (d > 0.35) { const k = Math.round(15 + d * d * 150); g.fx(a.p, { v: d > 0.8 ? [k, 20, k] : [k], ...(d > 0.7 ? { s: 'squeak' } : {}) }); } }
          if (held > lim + GRACE) { bang(a, 0); }
        } else if (a.phase === 'fly' && a.path) {
          let sp = dt; const k0 = a.at / a.secs;
          // one flyer a go comes straight at the camera and has to be peeled off
          if (a.screen > 0 && k0 > 0.42) {
            a.screen += dt; const S = a.screen, cam = w.shot, W0 = Math.hypot(cam.x - cam.lx, cam.y - cam.ly, cam.z - cam.lz), dist = 6.2 * SC; V.set((cam.lx - cam.x) / W0, (cam.ly - cam.y) / W0, (cam.lz - cam.z) / W0);
            const gx = cam.x + V.x * dist + 0.5, gy = cam.y + V.y * dist - u.tall * 0.62 - Math.max(0, S - 0.75) * 1.5, gz = cam.z + V.z * dist;
            if (S < 0.34) { const k = smooth(S / 0.34); a.path.getPointAt(ease(0.42), Q); a.x = lerp(Q.x, gx, k); a.y = lerp(Q.y, gy, k); a.z = lerp(Q.z, gz, k); u.spin += dt * 9; }
            else if (S < 1.5) { if (S - dt < 0.34) { u.punch(-0.6); w.shake(0.55); g.play('splat'); g.play('thud', { rate: 0.7 }); g.spot(a.p, a.p.name, 1.5); g.fx(a.p, { m: 'SPLAT!', sub: 'You hit the television', v: [140, 40, 60], s: 'thud', ms: 1500 }); say('blow.screen', a.p, 4, true); a.u.mood = 'dizzy'; g.moment(a.p, 1); } if (S > 0.75 && S - dt <= 0.75) g.play('squeak', { rate: 0.6, vol: 0.8 }); a.x = gx; a.y = gy; a.z = gz; u.spin = damp(u.spin, 0.24, 14, dt); u.vx = u.vy = 0; }
            else { a.screen = 0; lens = null; a.path = new THREE.CatmullRomCurve3([new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(lerp(a.x, a.to.x, 0.4), Math.max(3, a.y + 1), lerp(a.z, a.to.z, 0.55)), new THREE.Vector3(a.to.x, 0, a.to.z)]); a.at = 0; a.secs = 0.8; a.from = 0.15; a.u.mood = 'flail'; g.play('deflate', { rate: 1.5, vol: 0.6 }); }
            if (a.screen > 0) { a.b.full = a.from * 0.55; sp = 0; }
          }
          if (sp) {
            a.at += dt; const k = clamp(a.at / a.secs), q = ease(k); a.path.getPointAt(q, V); a.x = V.x; a.y = Math.max(0, V.y); a.z = V.z; a.b.full = a.from * (1 - q) ** 0.6; a.b.pink = damp(a.b.pink, 0, 5, dt);
            // point the way you are going, legs behind, like any balloon
            const want = Math.atan2(a.y - py, a.x - px) - Math.PI / 2, da = Math.atan2(Math.sin(want - u.spin), Math.cos(want - u.spin)); if (k < 0.9) u.spin += da * Math.min(1, dt * 13); else { const up = Math.round(u.spin / (Math.PI * 2)) * Math.PI * 2; u.spin = damp(u.spin, up, 12, dt); }
            a.trail -= dt; if (a.trail < 0) { a.trail = flying > 6 ? 0.13 : 0.06; w.bits.burst('puff', a.x - (a.x - px) * 3, a.y + 0.5, a.z - 0.1, 1, { speed: 0.6, up: 0.2, size: (0.2 + a.from * 0.24) * SC, life: 0.45, colours: gas ? ['#ffd6e6', '#d8f3ff', '#fff3c4'] : ['#fff8ea', '#ffe3ea'] }); }
            for (const c of [...a.stops]) if (Math.hypot(c.v.x - a.x, c.v.y - a.y, c.v.z - a.z) < c.r) { a.stops.splice(a.stops.indexOf(c), 1); c.fn(); }
            if (k >= 1) landed(a);
          }
        } else if (a.phase === 'flop') {
          // a tiny flat version of you, coming down like a leaf
          a.y -= dt * (0.9 + a.since * 0.5); a.x += Math.cos(a.since * 3.4 + a.seed) * 1.5 * dt; a.z = damp(a.z, floorOf(a).z, 1.2, dt); u.spin = Math.sin(a.since * 3.4 + a.seed) * 0.75; u.turn = Math.sin(a.since * 5 + a.seed) * 1.1;
          const floor = floorOf(a).y; if (a.y <= floor) { a.y = floor; a.phase = 'rest'; a.since = 0; u.turn = 0; u.spin = 0; u.mood = 'sad'; g.play('squeak', { vol: 0.35, rate: 1.7, pan: pan(a) }); u.punch(-0.4); label(a, 'nothing'); }
        } else {
          if (bow) a.z = damp(a.z, a === bow ? 3 : Math.min(a.z, Math.abs(a.x - bow.x) < 3 ? 0.4 : a.z), 7, dt);
          u.spin = damp(u.spin, 0, 9, dt); if (a.phase === 'rest' && a.since > 1.5 && u.mood === 'dizzy') u.mood = 'idle';
        }
        // rude noises: what everybody does with their thumb once they have flown
        if (a.p.held && (a.phase === 'rest' || a.phase === 'flop' || a.phase === 'fly' || a.phase === 'doze')) {
          a.rude -= dt; if (a.rude < 0) { a.rude = few ? 0.17 : 0.34; u.jolt(g.rng.range(-0.22, 0.22)); w.bits.burst('puff', a.x + 0.35 * SC * u.face, a.y + u.tall * 0.55, a.z + 0.2, 1, { speed: 1, up: 0.8, dx: 2 * u.face, size: 0.3 * SC, life: 0.5, colours: ['#d9f0a8', '#eef7cf'] }); if (g.now > noiseAt) { noiseAt = g.now + 0.12; g.play('deflate', { vol: 0.16 * vol, rate: g.rng.range(1.5, 2.3), pan: pan(a) }); } }
        }
        u.x = a.x; u.y = a.y; u.z = a.z; const q = 1 / Math.max(dt, 1e-3); u.vx = clamp((a.x - px) * q, -14, 14); u.vy = clamp((a.y - py) * q, -14, 14); u.vz = clamp((a.z - pz) * q, -9, 9);
        if (a.tagAt && g.now > a.tagAt) { a.tagAt = 0; if (few) w.tag(u, a.p.name, { c: a.p.c }); }
      }
      // swelling up takes room: the neighbours get shoved, and shuffle back when it is over
      for (let i = 0; i < n; i++) { const a = acts[i]!; if (a.phase === 'fly' || a.phase === 'flop') continue; const home = a.goes.length ? floorOf(a).x : spots[i]!.x; a.x = damp(a.x, home, a.phase === 'blow' ? 1.1 : 2.4, dt); if (a.goes.length && a.phase !== 'blow') { a.y = damp(a.y, floorOf(a).y, 9, dt); if (!a.total) a.z = damp(a.z, floorOf(a).z, 4, dt); }
        for (let j = i + 1; j < n; j++) { const b = acts[j]!; if (b.phase === 'fly' || b.phase === 'flop' || Math.abs(a.z - b.z) > 0.9 || Math.abs(a.y - b.y) > 1.6) continue; const fa = a.b.full, fb = b.b.full, min = (0.62 * 2 + (fa + fb) * 0.95) * SC, dx = b.x - a.x, over = min - Math.abs(dx); if (over <= 0 || fa + fb < 0.05) continue; const k = (dx >= 0 ? 1 : -1) * over * 6 * dt; a.x -= k * (fb + 0.2) / (fa + fb + 0.4); b.x += k * (fa + 0.2) / (fa + fb + 0.4); if (over > 0.25 && g.rng.chance(dt * 2)) (fa > fb ? b : a).u.jolt((fa > fb ? 1 : -1) * Math.sign(k) * 0.3); }
      }
      // the band plays, the drum shakes, the crowd ducks
      const dk = (stage.drum.userData.k ?? 0) as number; stage.drum.userData.k = damp(dk, 0, 4, dt); stage.drum.rotation.z = Math.sin(t * 34) * dk * 0.16; stage.drum.scale.setScalar(1 + Math.sin(t * 40) * dk * 0.07);
      stage.flag.o.position.x = damp(stage.flag.o.position.x, flagX, 7, dt); for (const f of stage.fans) f.turn = damp(f.turn, 0, 2, dt);
      if (!final) camera(dt);
    });

    /** Fast out of the gate and slow to give up. */
    function ease(k: number) { return 1 - (1 - k) ** 1.65; }
    function label(a: Act, text: string) { const nm = a.p.name; if (!few) { if (shown.length > 5 && g.now - shown[shown.length - 5]! < 1.3 && a.total < record) return; shown.push(g.now); } w.tag(a.u, few ? `${nm}: ${text}` : `${nm} ${text}`, { c: a.p.c, secs: few ? 2.5 : 1.3, size: few ? 1 : 0.8 }); a.tagAt = g.now + 2.45; }
    function landed(a: Act) {
      const m = Math.round(a.goes[a.goes.length - 1]!); a.phase = 'rest'; a.since = 0; a.path = null; a.y = 0; a.x = a.to.x; a.z = a.to.z; a.b.full = 0; a.b.pink = 0; a.u.mood = 'dizzy'; a.u.punch(-0.5);
      w.bits.burst('puff', a.x, 0.2, a.z, 5, { colours: ['#e3a95f', '#f6d594'] }); w.shake(0.07 + a.size * 0.1); g.play('land', { vol: 0.6 * vol, pan: pan(a) }); label(a, m + ' m');
      const rank = 1 + acts.filter(q => q.total > a.total).length; g.up(a.p, { label: m + ' metres!', sub: 'Hold to put others off', note: `${Math.round(a.total)} metres so far` }); g.fx(a.p, { v: [70], s: 'thud' });
      if (a.total > record) { record = a.total; flagX = Math.min(M.end, record * M.u); const f = stage.flag; if (!f.o.visible) { f.o.visible = true; f.o.position.x = flagX; } f.cloth.material = [paint(a.p.c), corrugated()]; g.play('ding', { vol: 0.7, rate: 1 + go * 0.12 }); if (rank === 1 && a.size > 0.55) say('blow.far', a.p, 5); }
      else if (a.size < 0.3) say('blow.small', a.p, 5);
    }
    /** Keep everybody who is still in the air, or about to be, in the picture. */
    function camera(dt: number) {
      const who = acts.filter(a => live(a) || a.since < 1.3 || g.ms < goAt), list = who.length ? who : acts; let a = Infinity, b = -Infinity, top = 0;
      for (const q of list) { if (q.screen > 0) continue; const fat = 1.1 * SC * (1 + q.b.full); a = Math.min(a, q.x - fat); b = Math.max(b, q.x + fat); top = Math.max(top, q.y + q.u.tall); }
      if (!Number.isFinite(a)) { a = view.a; b = view.b; }
      const least = clamp(9 + n * 0.45, 11.5, 17); let W = Math.max(b - a + 1.6, least, (top + 1.3) / 0.46); // too wide to fit: stay with the ones in the air, they are having the better time
      const up = list.filter(q => q.phase === 'fly'), cap = few ? 36 : 29, lead = up.length ? up.reduce((m, q) => m + q.x, 0) / up.length : (a + b) / 2, mid = (b - a + 1.6 > cap ? clamp(lead, a + cap / 2 - 0.8, b - cap / 2 + 0.8) : (a + b) / 2) + (go === 0 && g.ms < goAt ? 1 : 0); W = Math.min(W, few ? 36 : 29);
      view = { a: damp(view.a, mid - W / 2, 2.6, dt), b: damp(view.b, mid + W / 2, 2.6, dt) }; w.chase(frame(view.a, view.b, n), 9);
    }

    // ------------------------------------------------ robots with nerves, or without
    g.botPlay = (p, dt, send) => {
      const a = act.get(p), b = p.bot!; if (!a || p.pad?.k !== 'btn') return false;
      if (b.plan !== p.padId) { b.plan = p.padId; b.t = a.phase === 'ready' ? g.rng.range(0.05, 0.4) + (1 - b.speed) * 0.7 : g.rng.range(0.4, 2.5); b.mood = clamp(0.6 + b.nerve * 0.28 + b.skill * 0.08 + g.rng.bell() * (0.22 + (1 - b.skill) * 0.42), 0.08, 1.3); }
      if (a.phase === 'ready') { if (g.ms < goAt) return true; b.t -= dt; if (b.t < 0 && !p.held) send({ v: 1, t: g.ms }); }
      else if (a.phase === 'blow') { if (p.held && (g.ms - a.t0) / 1000 > (a.limit / rate) * b.mood) send({ v: 0, t: g.ms }); }
      else { b.t -= dt; if (b.t < 0) { send({ v: p.held ? 0 : 1, t: g.ms }); b.t = p.held ? g.rng.range(0.3, 1.1) : g.rng.range(0.6, 3); } }
      return true;
    };

    // ------------------------------------------------ the show
    const first = frameOf(acts); view = first; w.tagAll(g.players, 12);
    for (go = 0; go < 3; go++) {
      rate = [1, 1.12, 1.25][go]!; gas = go === 2; burstsNow = 0; goAt = Infinity; closing = Infinity; if (go) g.sound.hurry(1 + go * 0.08);
      for (const a of acts) { a.phase = 'ready'; a.limit = a.lungs[go]!; a.since = 0; a.danger = 0; a.size = 0; a.u.mood = 'idle'; }
      g.pads(() => ({ k: 'btn', mode: 'hold', label: 'HOLD', sub: go === 2 ? 'It is helium!' : go ? 'Fill up again' : 'to blow yourself up', tone: '#2b8c87' }));
      if (go) {
        // everybody who went flat gets the bicycle pump
        const flat = acts.filter(a => a.rag > 0); if (flat.length) { g.play('inflate', { vol: 0.7 }); void g.loop((_, t) => { for (const a of flat) { const k = clamp(t / 0.6); a.rag = 1 - k; a.b.rag = 1 - Math.min(1, k * 1.0); } if (t >= 0.6) for (const a of flat) { a.u.punch(0.3); } return t >= 0.6; }).catch(() => {}); }
      }
      if (gas) { g.play('horn'); say('blow.gas', undefined, 4, true); await g.hud.big('HELIUM!', { sub: 'Last go. Everybody flies further.', secs: 1.7, c: '#ffd6e6' }); }
      else { g.hud.prompt(go ? `Go ${N0[go]!.toLowerCase()}: hold to inflate!` : 'Hold to inflate!', 'Let go before you burst', true); await g.wait(go ? 1.3 : 1.9); }
      goAt = g.ms; closing = goAt + 4200; g.play('go'); g.fx(g.players, { v: [90] }); void g.hud.big('BLOW!', { secs: 0.5, c: '#ffd34d' }).catch(() => {});
      if (go && !few) for (const a of acts) w.tag(a.u, a.p.name, { c: a.p.c, secs: 2, size: 0.62 });
      let nag = false;
      await g.loop((_, t) => {
        if (t > 3.2) g.hud.prompt(null);
        if (!nag && t > 1.8) { nag = true; for (const a of acts) if (a.phase === 'ready') { g.fx(a.p, { m: 'HOLD!', sub: 'Press and keep pressing', v: [60, 40, 60], ms: 1000 }); g.up(a.p, { sub: 'Press and keep pressing!' }); } }
        return !acts.some(live) || t > 19;
      });
      g.hud.prompt(null); if (go < 2) await g.wait(n < 7 ? 2.6 : 2.1);
    }

    // ------------------------------------------------ who went furthest
    final = true; const by = [...acts].sort((a, b) => b.total - a.total), champ = by[0]!, any = champ.total > 0;
    const close = by[1] && Math.round(by[1].total) === Math.round(champ.total), far = close ? champ.total.toFixed(1) : String(Math.round(champ.total)), least = (a: Act) => Math.min(...a.goes.filter(v => v));
    g.rest('Look at the TV!'); await g.wait(0.5);
    const order = g.rank(p => act.get(p)!.total, g.players, 0.04), losers = acts.filter(a => !order[0]!.includes(a.p));
    // back along the runway from the pile of failures to the flag
    const back = by[by.length - 1]!, W = clamp(10 + n * 0.2, 11, 15); w.look(frame(back.x - W * 0.4, back.x + W * 0.6, n), 0.9); g.sound.dip(0.15, 0.2); g.play('roll', { vol: 0.9 }); await g.wait(1.1);
    w.look(frame(champ.x - W * 0.5, champ.x + W * 0.5, n), 1.5); await g.wait(1.65); g.sound.dip(1, 0.6);
    if (any) { bow = champ; champ.u.mood = 'cheer'; w.look({ x: champ.x + 0.6, y: champ.y + 3.6, z: 14, lx: champ.x, ly: champ.y + 1.7, lz: 3 }, 0.5); g.hit(champ.u, 3, champ.p.c); g.play('win'); g.play('cheer'); w.bits.confetti(champ.x, 8, champ.z + 1, 10, 120); w.tag(champ.u, `${champ.p.name}: ${far} m`, { c: champ.p.c, size: 1.4 }); for (const f of stage.fans) f.mood = 'cheer'; await g.wait(2.1); }
    const burst = losers.filter(a => a.worst).sort((a, b) => b.bangs - a.bangs + (b.worst!.v - a.worst!.v))[0], splat = losers.find(a => glazed.has(a)), small = losers.filter(a => a.total > 0).sort((a, b) => least(a) - least(b))[0], none = losers.find(a => a.total === 0);
    const worst = burst ? { p: burst.p, why: burst.bangs === 3 ? g.rng.pick(['Burst three times. Travelled nowhere', 'Three goes, three bangs, nought metres']) : burst.bangs === 2 && burst.worst!.v < 2.6 ? g.rng.pick(['Burst twice. Learned nothing', 'Went bang, came back, went bang again', `Two bangs, ${Math.round(burst.total)} metres, no regrets`]) : burst.worst!.why } : splat ? { p: splat.p, why: 'Landed on the television. Left a mark' } : small ? { p: small.p, why: `Flew ${Math.round(least(small))} metres. Sounded like forty` } : none ? { p: none.p, why: 'Refused to be inflated by anybody' } : undefined;
    g.finish({ order, best: !any ? (acts.some(a => a.bangs) ? 'Everybody exploded. Equally' : 'Nobody took a single breath') : champ.bangs ? `Flew ${far} metres, despite exploding` : g.rng.pick([`Flew ${far} metres on hot air`, `${far} metres, every one of them rude`, `Made one noise for ${far} metres`]), worst });
  },
};

/** A low, wide shot of the runway from x = a to x = b. */
function frame(a: number, b: number, n: number) { const W = b - a, d = W / 0.9526, tilt = n > 12 ? 0.4 : 0.24, x = (a + b) / 2, ly = W * (n > 12 ? 0.165 : 0.195); return { x, y: ly + d * tilt, z: d * 0.96, lx: x, ly, lz: 0, fov: 30 }; }
function frameOf(acts: Act[]) { const a = Math.min(...acts.map(q => q.x)) - 1.6, b = Math.max(...acts.map(q => q.x)) + 3; return { a, b }; }
export type { Game };
export default blow;
