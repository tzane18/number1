import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { corrugated, paint } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { Balloon, cheeksFor } from './_blow_body';
import { CEIL, M, POLES, ROOF, tent, type Target, type Tent } from './_blow_set';

/**
 * The Big Blow. Hold and your contestant swells up, let go and it whizzes down the tent with a rude noise.
 * Everybody has a few goes, each one starting where the last one ended, so the distances add up by themselves
 * and whoever is furthest to the right is winning.
 *
 * Nobody knows how much they can hold. To be fair everybody gets the same sets of lungs tonight
 * (from small to enormous, one for each go) in a different order.
 *
 * All heights in here are counted from whatever people stand on. On the upside down evening that is the ceiling:
 * `wy` turns a height into a place in the world, and back again.
 */
type Phase = 'ready' | 'blow' | 'fly' | 'flop' | 'rest' | 'doze' | 'bow';
interface Stop { v: THREE.Vector3; r: number; fn: () => void }
interface Act {
  p: Player; u: Puppet; b: Balloon; phase: Phase; house: boolean;
  x: number; y: number; z: number; /** which way up, before the evening turns it over */ rot: number; face: 1 | -1;
  /** metres so far, metres of each go, bangs, seconds of breath held, and how long this breath has lasted */
  total: number; goes: number[]; bangs: number; breath: number; lungs: number[];
  t0: number; limit: number; /** free air from a sneeze, and when it came */ puff: number; puffAt: number; size: number; danger: number; seed: number; creak: number; buzzAt: number; panic: number;
  path: THREE.CatmullRomCurve3 | null; at: number; secs: number; from: number; stops: Stop[]; trail: number; screen: number; sky: number; left: boolean; to: { x: number; z: number };
  since: number; rude: number; rag: number; tagAt: number;
  worst: { v: number; why: string } | null;
}
const FULL = 7; // seconds from empty to the biggest anybody can ever be
const GRACE = 0.5; // how long the bang waits for a late message from a slow phone. Robots are never late
const NUM = ['no', 'one', 'two', 'three', 'four', 'five'], times = (n: number) => (n === 2 ? 'twice' : `${NUM[n]} times`), big = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const TH = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');

/** what somebody has put in the bottles for the last go. They all fly the same distance, and nothing else is the same */
interface Gas { word: string; sub: string; c: string; trail: string[]; pitch: number; rise: number; bit: 'puff' | 'dot' }
const GASES: Gas[] = [
  { word: 'HELIUM!', sub: 'Last go. Everybody flies further.', c: '#ffd6e6', trail: ['#ffd6e6', '#d8f3ff', '#fff3c4'], pitch: 1.45, rise: 4.6, bit: 'puff' },
  { word: 'BEANS!', sub: 'Last go. Everybody flies further.', c: '#c4e86b', trail: ['#c4e86b', '#dff2a0', '#a9cf52'], pitch: 0.68, rise: 0, bit: 'puff' },
  { word: 'FIZZY POP!', sub: 'Last go. Everybody flies further.', c: '#ffb04d', trail: ['#ffffff', '#ffd79a', '#ff9f43'], pitch: 1.15, rise: 1.7, bit: 'dot' },
];

let stage: Tent, spots: { x: number; y: number; z: number }[] = [], SC = 1, over = false;
const wy = (y: number) => (over ? CEIL - y : y);

/** where everybody stands to begin with: a choir on risers */
function line(n: number) {
  SC = n <= 4 ? 1.2 : n <= 7 ? 1.08 : n <= 12 ? 0.94 : n <= 20 ? 0.88 : 0.8;
  const rows = n <= 5 ? 1 : n <= 12 ? 2 : over ? 3 : n <= 21 ? 3 : 4, per = Math.ceil(n / rows), gap = SC * (n <= 5 ? 2.5 : 2.05), deep = 1.35, step = n > 12 ? 0.85 : 0.95;
  const x0 = -per * gap - (rows > 1 ? gap * 0.5 : 0) - 0.4; spots = [];
  for (let i = 0; i < n; i++) { const r = Math.floor(i / per), k = i % per, inRow = Math.min(per, n - r * per); spots.push({ x: -0.8 - (rows > 1 && r % 2 ? gap * 0.5 : 0) - gap * (k + 0.35 + (per - inRow) / 2), y: 0.45 + r * step, z: 1.5 - r * deep }); }
  return { x0, rows, deep, step };
}

const blow: Round = {
  id: 'blow', name: 'The Big Blow', how: 'Hold to inflate. Let go before you burst.', mood: 'nerve', thumb: 'btn', min: 2, max: 40, secs: 60, music: 'chaos2', light: 'day',
  editions: [
    { id: 'roof', name: 'The Upside Down Blow', note: 'Gravity is broken. The ceiling is the floor.' },
    { id: 'sneeze', name: 'The Big Sneeze', note: 'One giant nose. Its sneeze pumps you up.' },
    { id: 'wind', name: 'The Windy Blow', note: 'A giant fan. First against you, then behind you.' },
  ],
  lines: {
    'blow.title': [{ w: 'R', t: 'The Big Blow. A noble sport, ruined by the noise.' }, { w: 'D', t: 'I brought an umbrella. You will see why.' }, { w: 'R', t: 'My grandfather burst at this event. Twice.' }],
    'blow.hold': [{ w: 'R', t: 'Magnificent. They are entirely full of air.' }, { w: 'D', t: 'Is anybody else holding their breath?' }, { w: 'R', t: 'Nobody is breathing. Splendid.' }, { w: 'D', t: 'Is that creaking normal, Reginald?' }],
    'blow.last': [{ w: 'R', t: 'Quiet, please, for {p}.' }, { w: 'D', t: 'Nobody sneeze.' }, { w: 'R', t: 'Stand well back from {p}.' }, { w: 'D', t: 'Somebody has something to prove.' }],
    'blow.burst': [{ w: 'R', t: '{p} has gone off.' }, { w: 'R', t: 'There is now slightly less of {p}.' }, { w: 'R', t: 'Somebody fetch a dustpan for {p}.' }, { w: 'D', t: 'They are fine! They are just flat!' }],
    'blow.many': [{ w: 'R', t: 'It is like a firework display, with relatives.' }, { w: 'R', t: 'Greed. Pure greed. I love this sport.' }, { w: 'D', t: 'I am going to need more glue.' }],
    'blow.far': [{ w: 'R', t: 'What a noise. What a distance. Well done, {p}.' }, { w: 'R', t: '{p} flew beautifully, and sounded dreadful.' }, { w: 'D', t: 'My mother would have left the room.' }],
    'blow.small': [{ w: 'R', t: 'That was barely a hiccup, {p}.' }, { w: 'R', t: 'I have sneezed further than {p}.' }, { w: 'D', t: 'Aw. It was a very polite little puff.' }],
    'blow.screen': [{ w: 'D', t: 'Hello! You are on the television!' }, { w: 'R', t: 'Kindly get off the glass, {p}.' }, { w: 'R', t: 'We shall need a cloth for {p}.' }],
    'blow.sky': [{ w: 'R', t: '{p} has left the building.' }, { w: 'D', t: 'Wait for it.' }, { w: 'R', t: 'The tent was rented, {p}.' }],
    'blow.judge': [{ w: 'R', t: 'That went straight through my tea.' }, { w: 'R', t: 'I have been struck by a contestant.' }, { w: 'D', t: 'Reginald! They parted your moustache!' }],
    'blow.gas': [{ w: 'D', t: 'Who swapped the bottles? It was me!' }, { w: 'R', t: 'That is not regulation air.' }, { w: 'R', t: 'I was promised ordinary air.' }],
    'blow.sneeze': [{ w: 'D', t: 'Bless you!' }, { w: 'R', t: 'Cover your nose, madam. All of it.' }, { w: 'D', t: 'Is it just me, or is it damp in here?' }],
  },

  set(g) {
    const n = g.players.length; over = g.edition === 'roof'; M.u = n > 12 ? 0.56 : 0.6; M.end = 91 * M.u; const stand = line(n); stage = tent(g, stand, g.edition);
    const W = Math.max(13, -stand.x0 + 5); g.world.look({ ...frame(stand.x0 - 0.8, stand.x0 - 0.8 + W, n), fov: 30 }, 0); g.world.light('day', { sky: '#1d4a57', spread: 20 });
    if (stage.nose) stage.nose.position.x = stand.x0 / 2;
  },

  async play(g) {
    const w = g.world, n = g.players.length, few = n <= 12, R = g.rng, windy = g.edition === 'wind', snotty = g.edition === 'sneeze', TOP = over ? CEIL - 0.3 : ROOF;
    // How many goes, how fast each one fills up, everybody's lungs, and how far a breath carries: a long evening has to fit in the same tent.
    const GO = g.span(2, 3, 5), SPEED = g.span([1, 1.25], [1, 1.12, 1.25], [0.9, 0.97, 1.05, 1.14, 1.25]), LUNGS = g.span([3.2, 5], [3.2, 4.8, 6.5], [3.4, 4.3, 5.2, 6, 6.6]), CARRY = g.span(1.55, 1, 0.62);
    /** how much the giant fan helps in each go, on the evening when there is one. Below 1 it blows the wrong way */
    const WIND = g.span([0.74, 1.2], [0.74, 1.35, 1.1], [0.74, 0.82, 1.35, 1.25, 1.1]);
    // How fast the air comes in, at which part of a full breath the three creaks come, and how many seconds after the bang a thumb is still in time.
    const PUMP = g.tough(0.85, 1, 1.4), SIGNS = g.tough([0.34, 0.56, 0.74], [0.48, 0.72, 0.9], [0.58, 0.84, 0.96]), SLACK = g.tough(0.3, 0.05, 0.05), SLIP = g.tough(0.7, 0.28, 0.28);
    const cheeks = cheeksFor(g, n);
    // the same sets of lungs for everybody, shuffled
    const acts: Act[] = g.players.map((p, i) => {
      const u = w.puppet(p), s = spots[i]!, b = new Balloon(g, p, u, SC, cheeks, i); u.place(s.x, s.y, s.z);
      // names hang below the chin when the feet are on the ceiling
      if (over) Object.defineProperty(u, 'tall', { get: () => -0.62 * u.scale });
      return { p, u, b, phase: 'rest', house: g.extra(p), x: s.x, y: s.y, z: s.z, rot: 0, face: 1, total: 0, goes: [], bangs: 0, breath: 0, lungs: R.shuffle(LUNGS).map(v => v + R.range(-0.35, 0.35)), t0: 0, limit: 5, puff: 0, puffAt: 0, size: 0, danger: 0, seed: R.next() * 50, creak: 0, buzzAt: 0, panic: 0.9, path: null, at: 0, secs: 1, from: 0, stops: [], trail: 0, screen: 0, sky: 0, left: false, to: { x: 0, z: 0 }, since: 9, rude: 0, rag: 0, tagAt: 0, worst: null };
    });
    /** how fast somebody fills up. Whoever has asked for a helping hand takes a little longer over the same breath */
    const pace = (a: Act) => rate * g.kind(a.p, 1, 0.76);
    /** 0 in the first go, 2 in the last one, however many there are */
    const heat = () => (go * 2) / (GO - 1), against = (i = go) => windy && WIND[i]! < 1;
    const act = new Map(acts.map(a => [a.p, a])), tall = (a: Act) => a.b.tall;
    /** put the paper where the numbers say, the right way up or not */
    const pose = (a: Act) => { const u = a.u; u.x = a.x; u.z = a.z; if (over) { u.face = a.face === 1 ? -1 : 1; u.spin = a.rot + Math.PI; u.y = CEIL - a.y - 2 * a.b.waist; } else { u.face = a.face; u.spin = a.rot; u.y = a.y; } };
    for (const a of acts) pose(a);
    const old = g.memo('blow.gas', () => ({ last: -1 })), gas = GASES[(old.last = R.pick(GASES.map((_, i) => i).filter(i => i !== old.last && !(over && i === 0))))]!, turns = R.shuffle(over ? ['glass', 'glass'] : ['glass', 'sky']);
    let go = 0, rate = 1, goAt = Infinity, closing = Infinity, last = false, talkAt = 0, star: Act | null = null, starred = -1, judged = false, burstsNow = 0, record = 0, flagX = 0, noiseAt = 0, wind = 0, blast = 0, final = false, view = { a: 0, b: 13 }, eye = frame(0, 13, n), leader: Act | null = null, lone: Act | null = null, beatAt = 0, rushed = 0, hushes = 0, sneezeAt = 0, sniff = 0, busy = new Set<string>(); const shown: number[] = [], famous = new Set<Act>();
    /** where somebody belongs between goes. Nought metres means still standing at the edge of the risers */
    const floorOf = (a: Act) => { if (a.total) return { x: Math.min(M.end - 0.5, a.total * M.u), y: 0, z: a.to.z }; const up = n > 5 && Math.floor(a.seed * 7) % 2, f = spots[0]!, b = up ? spots.find(q => q.y > f.y) ?? f : f; return { x: -0.9 - (a.seed % 1) * Math.min(5, n * 0.35), y: b.y, z: b.z }; };
    const live = (a: Act) => a.phase === 'ready' || a.phase === 'blow' || a.phase === 'fly' || a.phase === 'flop';
    const say = (key: string, p?: Player, gap = 4.5, now = false) => { if ((!now && g.now < talkAt) || (p && g.extra(p))) return; talkAt = g.now + gap; void g.say(key, { p, now }).catch(() => {}); };
    const pan = (a: Act) => clamp((a.x - (view.a + view.b) / 2) / 16, -0.8, 0.8);
    const vol = clamp(1.15 - n * 0.022, 0.45, 1), pitch = () => (last ? gas.pitch : 1);
    /** seconds of air in somebody at the moment `t` */
    const air = (a: Act, t: number) => Math.max(0, (t - a.t0) / 1000) + (a.puff && t >= a.puffAt ? a.puff : 0);

    /** a place to lie down that nobody else is using */
    const bed = (a: Act, x: number) => { let best = 0, bs = Infinity; for (let i = 0; i < 11; i++) { const z = few ? -2.5 + i * 0.47 : -2.9 + i * 0.66; let s = Math.abs(z - 0.4) * 0.04 + R.next() * 0.04; for (const q of acts) if (q !== a) { const qx = q.phase === 'fly' ? q.to.x : q.x, qz = q.phase === 'fly' ? q.to.z : q.z, dx = Math.abs(qx - x) / (1.9 * SC), dz = Math.abs(qz - z) / 1.5; if (dx < 1 && dz < 1) s += (1 - dx) * (1.1 - dz); } if (s < bs) { bs = s; best = z; } } return best; };

    // ------------------------------------------------ let go!
    const letGo = (a: Act, held: number) => {
      const s = clamp((Math.min(held, a.limit / pace(a)) * pace(a)) / FULL), body = a.p.body, metres = Math.max(1, Math.round((2.5 + 21 * s ** 1.15) * (last ? 1.6 : 1) * (windy ? WIND[go]! : 1) * CARRY * (0.96 + body.round * 0.08) * (1 + (body.drag - 1) * -0.2) * 10) / 10);
      a.goes.push(metres); a.total += metres; a.breath += held; a.size = s; a.from = Math.max(s, 0.12); a.phase = 'fly'; a.at = 0; a.stops = []; a.trail = 0; a.screen = a.sky = 0; a.u.mood = 'flail';
      const x1 = Math.min(M.end - 0.5, a.total * M.u), z1 = bed(a, x1), P: THREE.Vector3[] = [], v = (x: number, y: number, z: number) => { const q = new THREE.Vector3(x, y, z); P.push(q); return q; };
      a.to = { x: x1, z: z1 };
      const x0 = a.x, y0 = a.y, dx = x1 - x0, high = Math.min(TOP, 3 + s * 9), loops = Math.max(1, Math.round(s * 4.4));
      const touch = (q: THREE.Vector3, r: number, fn: () => void) => a.stops.push({ v: q, r, fn });
      const boing = (q: THREE.Vector3) => touch(q, 0.8, () => { a.u.punch(-0.35); w.bits.burst('puff', a.x, wy(a.y + 1), a.z, 4); g.play('boing', { vol: 0.45 * vol, pan: pan(a), rate: 1.1 * pitch() }); });
      v(x0, y0, a.z); v(x0 + 0.3, y0 + 1.6 + s, a.z);
      // one flyer in a go is chosen for greatness, and it is somebody in the room
      const turn = go > 0 && starred < go && !star && s > 0.42 && !famous.has(a) && !a.house && !final ? turns[(go - 1) % 2]! : ''; if (turn) { starred = go; star = a; famous.add(a); }
      const boss = stage.judges, visit = !judged && s > 0.4 && x0 < boss.x - 0.5 && x1 > boss.x - 3;
      for (let i = 0; i < loops; i++) {
        const k = (i + 0.6) / (loops + 0.4), cx = x0 + dx * k + R.range(-1.4, 1.4) * s, r = R.range(0.9, 1.5) * (1.25 - k * 0.6), cy = clamp(high * (1 - k * 0.55) * R.range(0.6, 1), r + 0.5, TOP - 1.6), cz = R.range(-1.6, 2.4), sg = R.chance(0.72) ? 1 : -1, tilt = R.range(-0.6, 0.6);
        for (let j = 0; j < 5; j++) { const an = -Math.PI / 2 + sg * (j / 4) * Math.PI * 1.8; v(cx + Math.cos(an) * r * 1.15, cy + Math.sin(an) * r, cz + Math.sin(an) * r * tilt); }
        if (i === 0 && s > 0.55) boing(v(cx + dx * 0.08, TOP - 0.6, cz * 0.5));
        else if (R.chance(0.5)) boing(v(cx + dx * 0.06, 0.15, cz));
      }
      const crash = (t: Target, fn?: () => void) => touch(v(t.x, wy(t.y), t.z), t.r, () => { if (busy.has(t.id)) return; busy.add(t.id); g.later(1.2, () => { busy.delete(t.id); }); t.hit(); a.u.punch(-0.5); fn?.(); });
      if (visit) { judged = true; crash(boss, () => { g.fx(a.p, { m: 'Sorry, Reginald!', v: [60, 30, 60], ms: 1200 }); say('blow.judge', a.p, 4, true); }); }
      const p = POLES.find(q => q > x0 + 1.5 && q < x1 - 0.8);
      if (p && s > 0.5 && R.chance(0.45)) { for (let j = 0; j <= 9; j++) { const an = (j / 4) * Math.PI * 2 + Math.PI / 2; const q = v(p + Math.cos(an) * 1.25, 4.2 - j * 0.16, -4.2 + Math.sin(an) * 1.25); if (j === 1) touch(q, 0.9, () => g.play('squeak', { vol: 0.6 * vol, pan: pan(a) })); } }
      for (const t of stage.targets) if (x0 < t.x - 1 && x1 > t.x + 0.5 && R.chance(n > 12 ? 0.35 : 0.6)) crash(t);
      if (against()) v(x1 + Math.min(4, dx * 0.6), 3.4, z1 * 0.8); // nearly got away, and then the fan won
      v(x1 - Math.min(1.6, dx * 0.2) - 0.2, 1.7 + s, z1 * 0.7); v(x1, 0, z1);
      a.path = new THREE.CatmullRomCurve3(P, false, 'centripetal'); a.path.arcLengthDivisions = 160; const L = a.path.getLength(); a.secs = clamp(0.55 + L / 21, 0.9, 3.3); if (turn === 'glass') a.screen = 0.001; else if (turn === 'sky') { a.sky = 0.001; a.left = true; }
      g.play('deflate', { vol: 0.9 * vol, rate: (1.55 - s * 0.85) * pitch(), pan: pan(a) }); g.play('whoosh', { vol: 0.4 * vol, pan: pan(a) });
      g.moment(a.p, 0.5 + (1 - s) * 0.4);
      g.pad(a.p, { k: 'btn', mode: 'hold', label: 'PFFFT!', sub: 'Hold to be even ruder', tone: '#8a3fd1' });
      g.fx(a.p, { v: Array.from({ length: Math.ceil(s * 7) }, () => [45, 25]).flat(), s: 'up' });
    };

    // ------------------------------------------------ too much!
    const bang = (a: Act, late: number) => {
      const s = clamp(a.limit / FULL), was = [...acts].sort((q, r) => r.total - q.total)[0]!, led = was === a && a.total > 0, secs = a.limit / pace(a), sneezed = a.puff > 0;
      a.goes.push(0); a.bangs++; a.breath += a.limit / rate; a.phase = 'flop'; a.since = 0; a.b.pink = 0; a.y += tall(a) * 0.4; a.rag = 1; a.b.rag = 1; a.u.mood = 'float'; burstsNow++;
      const value = 1 + s + (led ? 1.2 : 0) + (last ? 0.6 : 0) + (sneezed ? 0.7 : 0) + (late > 0 && late < SLACK + 0.11 ? 0.5 : 0);
      if (!a.worst || value > a.worst.v) { a.worst = { v: value, why: led ? R.pick(['Was winning. Wanted more. Went bang', 'Had the lead. Needed one more breath']) : sneezed ? R.pick(['Finished off by a stranger\'s sneeze', 'Full already. Then the nose helped']) : late > 0 && late < SLACK + 0.11 ? 'Let go one blink after the bang' : s > 0.78 ? `Held on for ${secs.toFixed(1)} seconds. Then everywhere` : `Went bang after ${secs.toFixed(1)} seconds` }; g.moment(a.p, value + 1); }
      const y = wy(a.y + 0.4), cols = [a.p.c, a.p.c, '#ffffff', '#ff8fb0', '#ffc61a'], solo = lone === a;
      w.bits.burst('bang', a.x, y, a.z + 0.5, 1, { size: (solo ? 6 : 4.4) * SC, life: 0.22, speed: 0, up: 0, gravity: 0, colours: ['#fff3c4'] });
      w.bits.burst('bang', a.x, y, a.z + 1, 1, { size: (solo ? 3.8 : 2.7) * SC, life: 0.2, speed: 0, up: 0, gravity: 0, colours: ['#ff5a3c', '#ff7f1f', '#f0457c'] });
      w.bits.burst('paper', a.x, y, a.z + 0.3, n > 14 && !solo ? 18 : 38, { colours: cols, speed: 8, up: 6, life: 2.6, floor: 0.08, size: 0.28 }); w.bits.burst('star', a.x, y, a.z + 0.4, n > 14 ? 5 : 10, { speed: 9, up: 5, colours: cols });
      g.play('bang', { vol: solo ? 1 : clamp(0.6 + s * 0.5) * vol, rate: 1.25 - s * 0.4, pan: pan(a) }); w.shake((n > 14 ? 0.16 : 0.32) + s * 0.1 + (solo ? 0.2 : 0)); if (few || solo) w.hitstop(solo ? 0.1 : 0.05); if (solo) g.play('gasp', { vol: 0.8 });
      for (const q of acts) if (q !== a && (solo || Math.hypot(q.x - a.x, q.z - a.z) < 3.4)) { q.u.jolt(q.x > a.x ? 0.4 : -0.4); q.u.punch(0.25); }
      for (const f of stage.fans) if (R.chance(0.4)) f.punch(0.35);
      g.fx(a.p, { m: 'BANG!', sub: sneezed ? 'Blame the nose.' : late > 0 && late < SLACK + 0.25 ? 'So close. So very flat.' : 'Too much. You are now flat.', f: '#ff4f7d', v: [160, 50, 60], s: 'hurt', ms: 1600 });
      g.pad(a.p, { k: 'btn', mode: 'hold', label: 'PFFFT!', sub: 'Put the others off', tone: '#8a3fd1' });
      say(burstsNow >= 3 ? 'blow.many' : 'blow.burst', a.p, 5);
    };

    // ------------------------------------------------ thumbs. The moment on the phone counts, not when we heard about it
    g.onInput = (p, i) => {
      const a = act.get(p); if (!a || typeof i.v !== 'number' || i.t === undefined) return;
      if (i.v === 1 && a.phase === 'ready' && g.ms >= goAt && i.t < closing + 300) start(a, i.t);
      else if (i.v === 0 && a.phase === 'blow') release(a, i.t);
      // lost in the crowd? Press, and your name jumps up
      else if (i.v === 1 && !few && !p.bot && !live(a) && !final) { w.tag(a.u, p.name, { c: p.c, secs: 1.3, size: 0.95 }); a.u.punch(0.4); }
    };
    const start = (a: Act, t: number) => { a.phase = 'blow'; a.t0 = Math.max(goAt, t); a.creak = 0; a.buzzAt = g.now + 0.8; a.panic = R.range(0.8, 0.9) + (SIGNS[2]! - 0.9); a.u.punch(0.3); g.play('inflate', { vol: 0.5 * vol, pan: pan(a), rate: pitch() }); g.up(a.p, { sub: 'Let go before you burst!' }); };
    const release = (a: Act, t: number) => {
      const held = air(a, t), lim = a.limit / pace(a);
      // a slip of the thumb is not a go
      if (held < SLIP) { a.phase = 'ready'; a.b.full = 0; a.b.pink = 0; g.play('squeak', { vol: 0.5, pan: pan(a) }); a.u.punch(0.3); g.up(a.p, { sub: 'Keep holding!' }); return; }
      if (held > lim + SLACK) bang(a, held - lim); else letGo(a, held);
    };

    // ------------------------------------------------ everything that moves
    const V = new THREE.Vector3(), Q = new THREE.Vector3();
    g.during((dt, t) => {
      const flying = acts.filter(a => a.phase === 'fly').length; let rude = 0; for (const a of acts) if (a.p.held && !live(a)) rude++;
      weather(dt, t); suspense();
      for (const a of acts) {
        const u = a.u, px = a.x, py = a.y, pz = a.z; a.since += dt;
        if (a.phase === 'ready') {
          u.mood = 'idle'; a.rot = damp(a.rot, wind * -0.1, 8, dt);
          if (g.ms >= goAt && a.p.held) start(a, a.p.heldAt);
          else if (g.ms > closing + 850) { a.phase = 'doze'; a.goes.push(0); u.mood = 'sad'; w.bits.burst('zed', a.x + 0.3, wy(a.y + tall(a)), a.z, 4, { colours: ['#ffffff'], speed: 0.8, up: 1.4, gravity: 0, life: 2.4, size: 0.5 }); g.play('snore', { vol: 0.4 }); g.fx(a.p, { m: 'Hello?', sub: 'You forgot to hold the button', v: [80, 60, 80], ms: 1800 }); }
        } else if (a.phase === 'blow') {
          const lim = a.limit / pace(a), held = air(a, g.ms);
          // somebody whose phone has gone lets go at the moment it went
          if (!a.p.bot && !a.p.on) { release(a, Math.max(a.t0 + SLIP * 1000 + 20, a.p.offAt * 1000)); continue; }
          const s = Math.min(held, lim) * pace(a) / FULL, d = clamp(held / lim); a.size = s; a.danger = d;
          a.b.full = damp(a.b.full, s ** 0.8 + Math.sin(t * 9 + a.seed) * 0.012, 14, dt); a.b.pink = smooth((d - 0.25) / 0.75);
          // rude noises nearby make everybody wobble, so the wobble cannot quite be trusted
          const tr = d ** 3 + Math.min(0.28, rude * 0.05) * (0.5 + 0.5 * Math.sin(t * 3 + a.seed));
          const hold = held >= lim;
          a.rot = hold ? 0 : Math.sin(t * (24 + d * 22) + a.seed) * 0.085 * tr + wind * -0.1;
          a.x += (Math.sin(t * 51 + a.seed) * tr * 0.5) * dt * (hold ? 0 : 1);
          u.mood = hold ? 'freeze' : d > a.panic ? 'flail' : d > 0.22 ? 'float' : 'brace';
          if (last && gas.rise) a.y = damp(a.y, floorOf(a).y + (gas.bit === 'dot' ? Math.abs(Math.sin(t * 5 + a.seed)) * (0.3 + s * gas.rise) : 0.2 + s * gas.rise + Math.sin(t * 1.8 + a.seed) * 0.25), gas.bit === 'dot' ? 9 : 3, dt);
          if (last && !gas.rise && R.chance(dt * 4 * d)) { u.jolt(R.range(-0.3, 0.3)); w.bits.burst('puff', a.x - 0.4 * SC, wy(a.y + 0.7), a.z - 0.1, 2, { colours: gas.trail, speed: 1.2, up: 0.6, size: 0.4 }); if (g.now > noiseAt) { noiseAt = g.now + 0.15; g.play('bubble', { vol: 0.4 * vol, rate: 0.6, pan: pan(a) }); } }
          const c = d > SIGNS[2]! ? 3 : d > SIGNS[1]! + (a.seed % 1) * 0.06 ? 2 : d > SIGNS[0]! + (a.seed % 1) * 0.1 ? 1 : 0;
          if (c > a.creak) { a.creak = c; if (g.now > noiseAt || lone === a) { noiseAt = g.now + 0.07; g.play(c === 3 ? 'stretch' : 'creak', { vol: lone === a ? 0.95 : (0.3 + c * 0.16) * vol, rate: (0.8 + c * 0.2) * pitch(), pan: pan(a) }); } u.punch(-0.12); g.up(a.p, { label: ['HOLD', 'Creak', 'CREAK!', 'EEEEK!'][c]!, tone: ['#2b8c87', '#f56fae', '#f0457c', '#e5342b'][c]! }); if (go === 0 && c === 1) say('blow.hold', undefined, 5); }
          if (g.now > a.buzzAt && !hold) { a.buzzAt = g.now + 0.32; if (d > 0.35) { const k = Math.round(15 + d * d * 150); g.fx(a.p, { v: d > 0.8 ? [k, 20, k] : [k], ...(d > 0.7 ? { s: 'squeak' } : {}) }); } }
          if (held > lim + SLACK + (a.p.bot ? 0.33 : GRACE)) { bang(a, 0); }
        } else if (a.phase === 'fly' && a.path) {
          let sp = dt; const k0 = a.at / a.secs;
          if (a.screen > 0 && k0 > 0.42) { glass(a, dt); if (a.screen > 0) sp = 0; }
          if (a.sky > 0 && k0 > 0.3) { sky(a, dt); sp = 0; }
          if (sp) {
            a.at += dt; const k = clamp(a.at / a.secs), q = ease(k); a.path.getPointAt(q, V); a.x = V.x; a.y = Math.max(0, V.y); a.z = V.z; a.b.full = a.from * (1 - q) ** 0.6; a.b.pink = damp(a.b.pink, 0, 5, dt);
            // point the way you are going, legs behind, like any balloon
            const want = Math.atan2(a.y - py, a.x - px) - Math.PI / 2, da = Math.atan2(Math.sin(want - a.rot), Math.cos(want - a.rot)); if (k < 0.9) a.rot += da * Math.min(1, dt * 13); else { const up = Math.round(a.rot / (Math.PI * 2)) * Math.PI * 2; a.rot = damp(a.rot, up, 12, dt); }
            a.trail -= dt; if (a.trail < 0) { a.trail = flying > 6 ? 0.13 : 0.06; w.bits.burst(last ? gas.bit : 'puff', a.x - (a.x - px) * 3, wy(a.y + 0.5), a.z - 0.1, 1, { speed: 0.6, up: 0.2, gravity: -0.6, size: (0.2 + a.from * 0.24) * SC, life: 0.45, colours: last ? gas.trail : ['#fff8ea', '#ffe3ea'] }); }
            for (const c of [...a.stops]) if (Math.hypot(c.v.x - a.x, c.v.y - a.y, c.v.z - a.z) < c.r) { a.stops.splice(a.stops.indexOf(c), 1); c.fn(); }
            if (k >= 1) landed(a);
          }
        } else if (a.phase === 'flop') {
          // a tiny flat version of you, coming down like a leaf
          a.y -= dt * (0.9 + a.since * 0.5); a.x += Math.cos(a.since * 3.4 + a.seed) * 1.5 * dt; a.z = damp(a.z, floorOf(a).z, 1.2, dt); a.rot = Math.sin(a.since * 3.4 + a.seed) * 0.75; u.turn = Math.sin(a.since * 5 + a.seed) * 1.1;
          const floor = floorOf(a).y; if (a.y <= floor) { a.y = floor; a.phase = 'rest'; a.since = 0; u.turn = 0; a.rot = 0; u.mood = 'sad'; g.play('squeak', { vol: 0.35, rate: 1.7, pan: pan(a) }); u.punch(-0.4); label(a, 'nothing'); }
        } else if (a.phase !== 'bow') {
          if (star && star.phase === 'bow') a.z = damp(a.z, Math.min(a.z, Math.abs(a.x - star.x) < 3.4 ? 0.2 : a.z), 5, dt);
          a.rot = damp(a.rot, a.rag ? 0 : wind * -0.1, 9, dt); if (a.phase === 'rest' && a.since > 1.5 && u.mood === 'dizzy') u.mood = 'idle';
        }
        // rude noises: what everybody does with their thumb once they have flown
        if (a.p.held && (a.phase === 'rest' || a.phase === 'flop' || a.phase === 'fly' || a.phase === 'doze')) {
          a.rude -= dt; if (a.rude < 0) { a.rude = few ? 0.17 : 0.34; u.jolt(R.range(-0.22, 0.22)); w.bits.burst('puff', a.x + 0.35 * SC * a.face, wy(a.y + tall(a) * 0.55), a.z + 0.2, 1, { speed: 1, up: 0.8, dx: 2 * a.face, size: 0.3 * SC, life: 0.5, colours: ['#d9f0a8', '#eef7cf'] }); if (g.now > noiseAt) { noiseAt = g.now + 0.12; g.play('deflate', { vol: 0.16 * vol, rate: R.range(1.5, 2.3), pan: pan(a) }); } }
        }
        const q = 1 / Math.max(dt, 1e-3); u.vx = clamp((a.x - px) * q, -14, 14); u.vy = clamp((a.y - py) * q, -14, 14) * (over ? -1 : 1); u.vz = clamp((a.z - pz) * q, -9, 9); pose(a);
        if (a.tagAt && g.now > a.tagAt) { a.tagAt = 0; if (few) w.tag(u, a.p.name, { c: a.p.c, size: n > 6 ? 0.88 : 1 }); else if (a === leader) crown(a); }
      }
      // swelling up takes room: the neighbours get shoved, and shuffle back when it is over
      for (let i = 0; i < n; i++) { const a = acts[i]!; if (a.phase === 'fly' || a.phase === 'flop' || a.phase === 'bow') continue; const home = a.goes.length ? floorOf(a).x : spots[i]!.x; a.x = damp(a.x, home, a.phase === 'blow' ? 1.1 : 2.4, dt); if (a.goes.length && a.phase !== 'blow') { a.y = damp(a.y, floorOf(a).y, 9, dt); if (!a.total) a.z = damp(a.z, floorOf(a).z, 4, dt); }
        for (let j = i + 1; j < n; j++) { const b = acts[j]!; if (b.phase === 'fly' || b.phase === 'flop' || b.phase === 'bow' || Math.abs(a.z - b.z) > 0.9 || Math.abs(a.y - b.y) > 1.6) continue; const fa = a.b.full, fb = b.b.full, min = (0.62 * 2 + (fa + fb) * 0.95) * SC, dx = b.x - a.x, over = min - Math.abs(dx); if (over <= 0 || fa + fb < 0.05) continue; const k = (dx >= 0 ? 1 : -1) * over * 6 * dt; a.x -= k * (fb + 0.2) / (fa + fb + 0.4); b.x += k * (fa + 0.2) / (fa + fb + 0.4); if (over > 0.25 && R.chance(dt * 2)) (fa > fb ? b : a).u.jolt((fa > fb ? 1 : -1) * Math.sign(k) * 0.3); }
      }
      // the band plays, the drum shakes, the crowd ducks
      const dk = (stage.drum.userData.k ?? 0) as number; stage.drum.userData.k = damp(dk, 0, 4, dt); stage.drum.rotation.z = Math.sin(t * 34) * dk * 0.16; stage.drum.scale.setScalar(1 + Math.sin(t * 40) * dk * 0.07);
      stage.flag.o.position.x = damp(stage.flag.o.position.x, flagX, 7, dt); for (const f of stage.fans) f.turn = damp(f.turn, 0, 2, dt);
      if (!final) camera(dt);
    });

    /** Fast out of the gate and slow to give up. */
    function ease(k: number) { return 1 - (1 - k) ** 1.65; }
    /** One flyer comes straight at the camera and has to be peeled off. */
    function glass(a: Act, dt: number) {
      const u = a.u; a.screen += dt; const S = a.screen, cam = eye, W0 = Math.hypot(cam.x - cam.lx, cam.y - cam.ly, cam.z - cam.lz), dist = 6.2 * SC; V.set((cam.lx - cam.x) / W0, (cam.ly - cam.y) / W0, (cam.lz - cam.z) / W0);
      const slip = Math.max(0, S - 0.75) * 1.5, gx = cam.x + V.x * dist + 0.5, gy = wy(cam.y + V.y * dist) - tall(a) * 0.62 + (over ? slip : -slip), gz = cam.z + V.z * dist;
      if (S < 0.34) { const k = smooth(S / 0.34); a.path!.getPointAt(ease(0.42), Q); a.x = lerp(Q.x, gx, k); a.y = lerp(Q.y, gy, k); a.z = lerp(Q.z, gz, k); a.rot += dt * 9; }
      else if (S < 1.6) { if (S - dt < 0.34) { u.punch(-0.6); w.shake(0.55); g.play('splat'); g.play('thud', { rate: 0.7 }); g.spot(a.p, a.p.name, 1.6); g.fx(a.p, { m: 'SPLAT!', sub: 'You hit the television', v: [140, 40, 60], s: 'thud', ms: 1500 }); say('blow.screen', a.p, 4, true); u.mood = 'dizzy'; g.moment(a.p, 1); } if (S > 0.75 && S - dt <= 0.75) g.play('squeak', { rate: 0.6, vol: 0.8 }); a.x = gx; a.y = gy; a.z = gz; a.rot = damp(a.rot, 0.24, 14, dt); }
      else { a.screen = 0; star = null; a.path = new THREE.CatmullRomCurve3([new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(lerp(a.x, a.to.x, 0.4), Math.max(3, a.y + 1), lerp(a.z, a.to.z, 0.55)), new THREE.Vector3(a.to.x, 0, a.to.z)]); a.at = 0; a.secs = 0.8; a.from = 0.15; u.mood = 'flail'; g.play('deflate', { rate: 1.5, vol: 0.6 }); }
      if (a.screen > 0) a.b.full = a.from * 0.55;
    }
    /** Another one goes out through the top of the tent. Everybody waits. */
    function sky(a: Act, dt: number) {
      const u = a.u, S0 = a.sky, S = (a.sky += dt), at = (s: number) => S >= s && S0 < s, UP = 0.5, BACK = 1.75, DOWN = 0.42;
      a.b.full = a.from * 0.4; a.b.pink = 0;
      if (S < UP) { a.y += dt * 34; a.x = damp(a.x, a.to.x, 4, dt); a.rot = damp(a.rot, 0, 14, dt); w.bits.burst('puff', a.x, a.y, a.z, 1, { size: 0.5, speed: 0.6, life: 0.6 }); }
      if (at(0.25)) { g.play('crack', { vol: 0.9, rate: 0.7 }); w.shake(0.25); say('blow.sky', a.p, 4, true); g.fx(a.p, { m: 'Bye!', sub: 'You have left the tent', v: [40, 40, 40, 40, 200], ms: 1500 }); for (const f of stage.fans) f.mood = 'air'; }
      if (S >= UP && S < BACK) { a.y = 60; a.x = a.to.x; a.z = a.to.z; if (at(BACK - 0.6)) g.play('slide', { vol: 0.8 }); if (S > 0.7 && R.chance(dt * 12)) w.bits.burst('paper', a.to.x, 9, a.to.z - 1, 1, { colours: ['#2b8c87', '#f6ead0'], speed: 1, up: 0, gravity: 2, life: 3, floor: 0.06, size: 0.4 }); }
      if (S >= BACK) { const k = clamp((S - BACK) / DOWN); a.y = 15 * (1 - k * k); u.mood = 'flail'; a.rot = Math.PI; }
      if (S >= BACK + DOWN) { a.sky = 0; star = null; a.rot = 0; g.moment(a.p, 1.6); g.spot(a.p, a.p.name, 1.4); landed(a); a.u.punch(-0.9); g.play('thud', { rate: 0.6 }); g.play('crash', { vol: 0.5 }); w.shake(0.45); w.hitstop(0.07); w.bits.burst('puff', a.x, 0.3, a.z + 0.3, 14, { speed: 5, size: 0.5, colours: ['#e3a95f', '#f6d594'] }); for (const f of stage.fans) { f.mood = 'sit'; f.punch(0.4); } for (const q of acts) if (q !== a && !live(q) && Math.abs(q.x - a.x) < 4) { q.u.punch(0.5); q.u.jolt(q.x > a.x ? 0.5 : -0.5); } }
    }
    /** The fan, the feathers and the nose. */
    function weather(dt: number, t: number) {
      const mid = (view.a + view.b) / 2;
      if (stage.fan) {
        const f = stage.fan, dir = against() ? -1 : 1, want = dir < 0 ? view.b - 2.1 : view.a + 2.1; wind = damp(wind, final ? 0 : dir * (last ? 1.5 : 1), 1.6, dt);
        f.o.position.x = damp(f.o.position.x, want, 2.4, dt); f.o.rotation.y = damp(f.o.rotation.y, dir * 0.95, 3, dt); f.blades.rotation.z -= dt * (final ? 2 : 13 + heat() * 5);
        if (!final && R.chance(dt * 26)) w.bits.burst(R.pick(['puff', 'puff', 'leaf', 'paper'] as const), dir > 0 ? view.a : view.b, R.range(0.6, 7), R.range(-2, 3), 1, { dx: dir, speed: 13 + heat() * 4, spread: 0.12, up: 0, gravity: 0, drag: 0.1, life: 1.5, size: 0.26, colours: ['#ffffff', '#d8f3ff', '#ffc61a', '#f56fae'] });
      }
      if (stage.nose) {
        const o = stage.nose; o.position.x = damp(o.position.x, clamp(mid + (view.b - view.a) * 0.12, -30, 70), 1.4, dt); blast = damp(blast, 0, 3.4, dt); sniff = damp(sniff, sneezeAt > 0 && g.ms < sneezeAt ? 1 : 0, 3, dt);
        o.scale.set(1 + sniff * 0.12 + Math.sin(t * 30) * sniff * 0.025 + blast * 0.24, 1 + sniff * 0.26 - blast * 0.3 + Math.sin(t * 1.3) * 0.012, 1); o.rotation.z = sniff * 0.08 - blast * 0.1;
        if (R.chance(dt * (n > 12 ? 7 : 9))) w.bits.burst('feather', mid + R.range(-0.5, 0.5) * (view.b - view.a), 9, R.range(-3, 3.5), 1, { colours: ['#ffffff', '#fff3c4', '#d8f3ff', '#ffd6e6'], speed: 1, up: 0, gravity: 1.6, drag: 1.2, life: 7, floor: 0.06, size: 0.5 });
        if (sneezeAt > 0 && g.ms >= sneezeAt) { sneezeAt = 0; achoo(); }
      }
    }
    /** Everybody who is holding on gets a bonus puff, and a bit more room to put it in. Not quite enough room. */
    function achoo() {
      const o = stage.nose!, x = o.position.x; blast = 1; g.play('whoosh', { rate: 0.6 }); g.play('horn', { rate: 0.7, vol: 0.6 }); g.play('splash', { vol: 0.5, rate: 1.3 }); w.shake(0.6); g.hud.prompt(null); void g.hud.big('ACHOO!', { secs: 0.7, c: '#ffd6e6' }).catch(() => {});
      for (const s of [-0.85, 0.85]) { w.bits.burst('drop', x + s, 2.9, -5.6, 26, { colours: ['#d8f3ff', '#ffffff', '#a8e4f5'], speed: 9, up: 3, dz: 1, spread: 0.7, size: 0.3, life: 1.6 }); w.bits.burst('puff', x + s, 2.9, -5.6, 12, { speed: 8, dz: 1, up: 1, size: 0.8, life: 0.9 }); } w.bits.burst('feather', x, 4, -4, 40, { speed: 9, up: 6, dz: 0.6, life: 4, gravity: 2.4, floor: 0.06, size: 0.5, colours: ['#ffffff', '#fff3c4', '#ffd6e6'] });
      for (const a of acts) { a.u.jolt(R.range(-0.6, 0.6)); a.u.punch(0.4); if (a.phase === 'blow') { a.puff = 0.85 / pace(a); a.puffAt = g.ms; a.limit += g.tough(0.8, 0.5, 0.4); g.play('inflate', { vol: 0.5 * vol, rate: 1.3 }); g.fx(a.p, { m: 'PUFF!', sub: 'Free air!', v: [120, 30, 60], ms: 800 }); } else if (a.phase === 'rest' || a.phase === 'doze') { a.u.mood = 'dizzy'; a.since = 0; } }
      for (const f of stage.fans) f.jolt(R.range(-0.5, 0.5)); say('blow.sneeze', undefined, 4);
    }
    /** When only one person is still holding on, the whole tent shuts up and looks at them. */
    function suspense() {
      const bl = acts.filter(a => a.phase === 'blow'), a = bl[0], ok = !!a && bl.length === 1 && n > 2 && a.danger > 0.3 && !acts.some(q => q.phase === 'ready') && acts.filter(q => q.phase === 'fly' && (q.at / q.secs < 0.22 || q.screen > 0 || q.sky > 0)).length === 0;
      if (ok && !lone) { lone = a!; beatAt = g.now; g.sound.dip(0.1, 0.25); g.hud.prompt(null); w.tag(a!.u, a!.p.name, { c: a!.p.c, size: 1.1 }); for (const q of acts) if (q !== a) q.face = q.x > a!.x ? -1 : 1; if (hushes++ < GO - 1) say('blow.last', a!.p, 4, true); }
      else if (lone && lone.phase !== 'blow') { const l = lone; lone = null; rushed = g.now + 1.1; g.sound.dip(1, 0.4); l.tagAt = l.tagAt || g.now + 2; g.later(1.2, () => { for (const q of acts) q.face = 1; }); }
      if (lone && g.now > beatAt) { const d = lone.danger; beatAt = g.now + lerp(0.62, 0.26, d); g.play('drum', { vol: 0.35 + d * 0.45, rate: 0.55 }); w.shake(0.05 + d * 0.06); for (const q of acts) if (!live(q) && R.chance(0.3)) q.u.jolt(R.range(-0.08, 0.08)); }
    }
    function crown(a: Act) { w.tag(a.u, `1st: ${a.p.name}`, { c: a.p.c, size: 0.95 }); }
    function label(a: Act, text: string) { const nm = a.p.name; if (!few) { if (shown.length > 2 && g.now - shown[shown.length - 3]! < 1.1 && a !== leader && a !== star) return; shown.push(g.now); } w.tag(a.u, few ? `${nm}: ${text}` : `${nm} ${text}`, { c: a.p.c, secs: few ? 2.5 : 1.2, size: few ? (n > 6 ? 0.92 : 1.05) : 0.85 }); a.tagAt = g.now + (few ? 2.45 : 1.25); }
    /** whoever is still in the air counts with what they had before, so that phones side by side always agree */
    const down = (a: Act) => a.total - (a.phase === 'fly' ? a.goes[a.goes.length - 1]! : 0), place = (a: Act) => `${TH(1 + acts.filter(q => down(q) > a.total).length)} so far, ${Math.round(a.total)} metres`;
    /** somebody has landed: tell everybody at rest whose place that has changed, and nobody else */
    const places = () => { for (const a of acts) { if (a.p.bot || !a.total || a.phase !== 'rest' || a.p.pad?.k !== 'btn') continue; const note = place(a); if (a.p.pad.note !== note) g.up(a.p, { note }); } };
    function landed(a: Act) {
      const m = Math.round(a.goes[a.goes.length - 1]!); a.phase = 'rest'; a.since = 0; a.path = null; a.y = 0; a.x = a.to.x; a.z = a.to.z; a.b.full = 0; a.b.pink = 0; a.u.mood = 'dizzy'; a.u.punch(-0.5);
      const best = a.total > record, was = leader; if (best) { record = a.total; leader = a; if (was && was !== a && !few) w.untag(was.u); }
      w.bits.burst('puff', a.x, wy(0.2), a.z, 5, { colours: ['#e3a95f', '#f6d594'] }); w.shake(0.07 + a.size * 0.1); g.play('land', { vol: 0.6 * vol, pan: pan(a) }); label(a, m + ' m');
      g.up(a.p, { label: m + ' metres!', sub: few ? 'Hold to put others off' : 'Press to find yourself', note: place(a) }); places(); g.fx(a.p, { v: [70], s: 'thud' });
      if (best) { flagX = Math.min(M.end, record * M.u); const f = stage.flag; if (!f.o.visible) { f.o.visible = true; f.o.position.x = flagX; } f.cloth.material = [paint(a.p.c), corrugated()]; g.play('ding', { vol: 0.7, rate: 1 + heat() * 0.12 }); if (a.size > 0.55) say('blow.far', a.p, 5); }
      else if (a.size < 0.3) say('blow.small', a.p, 5);
    }
    /** Keep everybody who is still in the air, or about to be, in the picture. */
    function camera(dt: number) {
      const who = acts.filter(a => live(a) || a.since < 1.3 || g.ms < goAt), list = lone ? [lone] : who.length ? who : acts; let a = Infinity, b = -Infinity, top = 0;
      for (const q of list) { if (q.screen > 0.002) continue; const fat = 1.1 * SC * (1 + q.b.full); a = Math.min(a, q.x - fat); b = Math.max(b, q.x + fat); let high = q.y; if (q.phase === 'fly' && q.path && !q.sky) high = Math.max(high, q.path.getPointAt(ease(clamp((q.at + 0.35) / q.secs)), Q).y); /* look where they are going, not where they were */ top = Math.max(top, Math.min(high, 7.5) + tall(q)); }
      if (!Number.isFinite(a)) { a = view.a; b = view.b; }
      const cap = over ? 25 : few ? 29 : 27, least = lone ? 9 - lone.danger * 1.6 : clamp(9 + n * 0.45, 11.5, 17); let W = Math.max(b - a + 1.6, least, (top + (lone ? 0.5 : 1.3)) / 0.46); // too wide to fit: stay with the ones in the air, they are having the better time
      const up = list.filter(q => q.phase === 'fly'), lead = up.length ? up.reduce((m, q) => m + q.x, 0) / up.length : (a + b) / 2, mid = (b - a + 1.6 > cap ? clamp(lead, a + cap / 2 - 0.8, b - cap / 2 + 0.8) : (a + b) / 2) + (go === 0 && g.ms < goAt ? 1 : 0); W = Math.min(W, cap);
      // after a hush the flyer is off like a rocket, so the camera is too
      const k = lone ? 3.4 : g.now < rushed ? 9 : W > view.b - view.a + 1 ? 5 : 2.6;
      view = { a: damp(view.a, mid - W / 2, k, dt), b: damp(view.b, mid + W / 2, k, dt) }; const to = frame(view.a, view.b, n), near = g.now < rushed ? 16 : 9; w.chase(to, near);
      // the same sums that the camera does, but in step with the show: somebody is about to be thrown at that spot
      for (const q of ['x', 'y', 'z', 'lx', 'ly', 'lz'] as const) eye[q] = damp(eye[q], to[q], near, dt);
    }

    // ------------------------------------------------ robots with nerves, or without
    g.botPlay = (p, dt, send) => {
      const a = act.get(p), b = p.bot!; if (!a || p.pad?.k !== 'btn') return false;
      if (b.plan !== p.padId) { b.plan = p.padId; b.t = a.phase === 'ready' ? R.range(0.05, 0.4) + (1 - b.speed) * 0.7 : R.range(0.4, 2.5); b.mood = clamp(0.6 + b.nerve * 0.28 + b.skill * 0.08 + R.bell() * (0.22 + (1 - b.skill) * 0.42), 0.08, 1.3) * (a.house ? 0.88 : 1); }
      if (a.phase === 'ready') { if (g.ms < goAt) return true; b.t -= dt; if (b.t < 0 && !p.held) send({ v: 1, t: g.ms }); }
      else if (a.phase === 'blow') { if (p.held && air(a, g.ms) > Math.max(g.tough(SLIP, 0, 0), (a.limit / pace(a)) * b.mood)) send({ v: 0, t: g.ms }); }
      else { b.t -= dt; if (b.t < 0) { send({ v: p.held ? 0 : 1, t: g.ms }); b.t = p.held ? R.range(0.3, 1.1) : R.range(0.6, 3); } }
      return true;
    };

    // ------------------------------------------------ the show
    /** In a crowd the names go by from left to right, never all at once. */
    const rollCall = () => { const l = [...acts].sort((a, b) => a.x - b.x); l.forEach((a, i) => g.later((i / l.length) * 1.5, () => { if (a !== leader) w.tag(a.u, a.p.name, { c: a.p.c, secs: 1.25, size: 0.8 }); })); };
    view = frameOf(acts); if (few) for (const a of acts) w.tag(a.u, a.p.name, { c: a.p.c, size: n > 6 ? 0.88 : 1 }); else w.tagAll(g.players);
    const HURRY = g.span([0.92, 1.08], [0.88, 0.97, 1.08], [0.88, 0.92, 0.97, 1.02, 1.08]);
    for (go = 0; go < GO; go++) {
      rate = SPEED[go]! * PUMP; last = go === GO - 1; burstsNow = 0; goAt = Infinity; closing = Infinity; g.sound.hurry(HURRY[go]!);
      const turned = go > 0 && against() !== against(go - 1);
      for (const a of acts) { a.phase = 'ready'; a.limit = a.lungs[go]!; a.puff = 0; a.since = 0; a.danger = 0; a.size = 0; a.u.mood = 'idle'; a.face = 1; }
      g.pads(() => ({ k: 'btn', mode: 'hold', label: 'HOLD', sub: last ? 'Last go!' : go ? 'Fill up again' : 'to blow yourself up', tone: '#2b8c87' }));
      if (go) {
        // everybody who went flat gets the bicycle pump
        const flat = acts.filter(a => a.rag > 0); if (flat.length) { g.play('inflate', { vol: 0.7 }); void g.loop((_, t) => { for (const a of flat) { const k = clamp(t / 0.6); a.rag = 1 - k; a.b.rag = 1 - k; } if (t >= 0.6) for (const a of flat) { a.u.punch(0.3); } return t >= 0.6; }).catch(() => {}); }
        if (!few && !last) rollCall();
      }
      if (windy && (!go || turned)) { g.play('wind', { vol: 0.8 }); w.shake(0.15); }
      if (last) { g.play('horn'); say('blow.gas', undefined, 4, true); await g.hud.big(gas.word, { sub: turned ? 'Last go. The fan has changed its mind.' : gas.sub, secs: 1.7, c: gas.c }); if (!few) rollCall(); }
      else { g.hud.prompt(go ? `Go ${NUM[go + 1]}: hold to inflate!` : 'Hold to inflate!', turned ? 'The fan has changed its mind' : 'Let go before you burst', true); await g.wait(go ? 1.5 : 1.9); }
      goAt = g.ms; closing = goAt + g.tough(6000, 4200, 4200); g.play('go'); g.fx(g.players, { v: [90] }); void g.hud.big('BLOW!', { secs: 0.5, c: '#ffd34d' }).catch(() => {});
      let nag = false, warned = false; const tickle = g.tough(1700, 1150, 900), itch = snotty ? goAt + R.range(1700, 3000) + tickle - 1150 : 0;
      await g.loop((_, t) => {
        if (t > 3.2 && !sneezeAt) g.hud.prompt(null);
        // half a second of tickle, a second of warning, and then it is too late
        if (itch && !warned && g.ms > itch - tickle) { warned = true; sneezeAt = itch; g.hud.prompt('Aah... aaah...', 'Hold on for free air', true); g.play('gasp', { rate: 0.6, vol: 0.9 }); g.play('stretch', { rate: 0.6, vol: 0.5 }); g.fx(acts.filter(a => a.phase === 'blow').map(a => a.p), { v: [20, 60, 20, 60, 20, 60, 20] }); }
        if (!nag && t > 1.8) { nag = true; for (const a of acts) if (a.phase === 'ready') { g.fx(a.p, { m: 'HOLD!', sub: 'Press and keep pressing', v: [60, 40, 60], ms: 1000 }); g.up(a.p, { sub: 'Press and keep pressing!' }); } }
        return !acts.some(live) || t > 28;
      });
      // others have landed since: a phone must not go on saying first when somebody has flown past
      places();
      sneezeAt = 0; g.hud.prompt(null); if (!last) await g.wait(g.span(1.5, n < 7 ? 2.6 : 2.1, n < 7 ? 2.7 : 2.3));
    }

    // ------------------------------------------------ who went furthest
    final = true; const by = [...acts].sort((a, b) => b.total - a.total), top = by[0]!, any = top.total > 0, real = by.filter(a => !a.house), champ = (real.find(a => a.total > 0) ?? top);
    const next = by.find(a => a !== champ && a.total <= champ.total), close = next && Math.round(next.total) === Math.round(champ.total), far = close ? champ.total.toFixed(1) : String(Math.round(champ.total)), least = (a: Act) => Math.min(...a.goes.filter(v => v));
    // nobody got anywhere: whoever lasted longest before the bang wins, so that there is still a best and a worst
    const order = g.rank(p => { const a = act.get(p)!; return a.total || -1 + a.breath / 1000; }, g.players, any ? 0.04 : 1e-4), firsts = new Set([...order[0]!, champ.p]), pool = acts.filter(a => g.cast.includes(a.p) && !firsts.has(a.p)), losers = pool.length ? pool : acts.filter(a => !order[0]!.includes(a.p));
    g.rest('Look at the TV!'); g.sound.hurry(1); await g.wait(0.4);
    if (any) await glory(); else { w.look(frame(-9, 5, n), 1); g.play('aww'); await g.wait(2); }

    /** Lights out, one lamp, a long look at everybody who did not win, and then the biggest breath of the night. */
    async function glory() {
      for (const a of acts) { a.face = champ.x >= a.x ? 1 : -1; a.tagAt = 0; w.untag(a.u); }
      w.light('night', { sky: '#0b1524' }); g.play('tock', { vol: 1, rate: 0.6 }); g.sound.dip(0.06, 0.1); g.play('roll', { vol: 0.9 });
      const W = clamp(8.5 + n * 0.16, 9, 13), from = by.filter(a => !a.house).pop() ?? by[by.length - 1]!, near = next && next.total > 0 && champ.x - next.x < 14 ? next : from, lamp = stage.lamp, beam = stage.beam;
      const keys = [from, near, champ], legs = near === from ? [0, 1.7] : [1.15, 0.8], L = new THREE.Vector3(from.x, wy(from.y), from.z), H = new THREE.Vector3(), D = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0), F = new THREE.Vector3();
      const shine = (k: number) => { const low = over ? CEIL - 0.05 : 0.05; F.set(L.x, low, L.z); H.set(L.x + 3, over ? -2 : 15, L.z + 5); lamp.position.copy(H); lamp.target.position.copy(F); lamp.intensity = 9 * k; lamp.angle = 0.115 + SC * 0.02; D.copy(H).sub(F); const len = D.length(); beam.visible = k > 0.01; (beam.material as THREE.MeshBasicMaterial).opacity = 0.16 * k; beam.scale.set(1, len, 1); beam.quaternion.setFromUnitVectors(UPV, D.multiplyScalar(1 / len)); beam.position.copy(H).add(F).multiplyScalar(0.5); };
      // the lamp slides along the faces, stops at the wrong person, and thinks again
      w.look(frame(from.x - W / 2, from.x + W / 2, n), 0.35); let leg = 0, at = 0, buzzed = false;
      await g.loop(dt => {
        while (leg < 2 && legs[leg] === 0) leg++;
        if (leg > 1) return true; at += dt; const k = clamp(at / legs[leg]!), a = keys[leg]!, b = keys[leg + 1]!, q = smooth(k); L.set(lerp(a.x, b.x, q), lerp(a.y, b.y, q), lerp(a.z, b.z, q)); shine(1);
        w.chase(frame(L.x - W / 2, L.x + W / 2, n), 7);
        if (leg === 0 && near !== from && k >= 1 && !buzzed) { buzzed = true; near.u.mood = 'cheer'; near.u.punch(0.4); g.play('ding', { vol: 0.6 }); g.fx(near.p, { v: [40, 30, 40] }); }
        if (k >= (leg === 0 ? 1 + 0.5 / legs[0]! : 1) || (leg === 0 && at > legs[0]! + 0.5)) { if (leg === 0) { near.u.mood = 'sad'; } leg++; at = 0; } return false;
      });
      // one enormous breath
      star = champ; champ.phase = 'bow'; const x0 = champ.x; champ.u.mood = 'float'; champ.rag = 0; let creak = 0; g.fx(champ.p, { m: 'YOU WON!', sub: 'Breathe in...', v: [30, 60, 30, 60, 60, 60, 90, 60, 150], s: 'win', ms: 2600 });
      // the bigger they get, the further back we have to stand
      const shot = () => { const h = tall(champ), s = h * 0.56, d = Math.max(8.5, h * 2.6); w.chase({ x: champ.x + 0.4, y: wy(s + (over ? 0.3 : 1)), z: champ.z + d, lx: champ.x, ly: wy(s), lz: champ.z, fov: 30 }, 11); };
      await g.loop((dt, t) => { const k = clamp(t / 1.5); champ.z = damp(champ.z, 2.4, 4, dt); champ.b.full = Math.min(1, k * 2.2); if (k > 0.45) champ.b.huge = (k - 0.45) / 0.55; champ.b.pink = k; champ.rot = Math.sin(t * 40) * 0.05 * k * k; L.set(champ.x, 0, champ.z); shine(1); shot(); const c = Math.floor(k * 5); if (c > creak) { creak = c; g.play(c > 3 ? 'stretch' : 'creak', { rate: 0.7 + c * 0.16, vol: 0.7 + c * 0.06 }); champ.u.punch(-0.1); } return k >= 1; });
      // and nothing at all
      g.sound.dip(0, 0.03); champ.u.mood = 'freeze'; champ.rot = 0; await g.loop((_, t) => { shine(1); shot(); return t > 0.7; });
      // there it goes
      w.light('day', { sky: '#1d4a57', spread: 20 }); shine(0); g.sound.dip(1, 0.3); g.moment(champ.p, 0.4);
      g.hit({ x: champ.x, y: wy(1.5), z: champ.z, tall: 2 }, 3, champ.p.c); g.play('deflate', { rate: 0.55, vol: 1 }); g.play('win'); g.play('cheer'); w.tag(champ.u, champ.p.name, { c: champ.p.c, size: 1.3 });
      w.bits.confetti(champ.x, 8, champ.z, 14, 170); for (const f of stage.fans) f.mood = 'cheer'; stage.dot.mood = 'cheer'; for (const a of acts) if (a !== champ) { a.u.mood = a.rag ? 'sad' : 'cheer'; a.u.punch(0.4); a.u.jolt(R.range(-0.5, 0.5)); }
      const P: [number, number, number][] = [[x0, 0, champ.z], [x0 + 0.5, 3.6, 2.2], [x0 + 3.6, 4.8, 0.2], [x0 + 1, 5.4, -1.4], [x0 - 3.6, 4.4, -0.4], [x0 - 3, 1.8, 2.6], [x0 + 1.6, 1.6, 3.2], [x0 + 3.2, 4.4, 1], [x0 + 0.4, 5.6, 0.6], [x0 - 0.6, 2.4, 1.8], [x0, 0, 2.2]];
      const lap = new THREE.CatmullRomCurve3(P.map(q => new THREE.Vector3(...q)), false, 'centripetal'); champ.u.mood = 'flail'; let puff = 0; const proud = { x: x0 + 0.6, y: wy(over ? 1.4 : 2.9), z: 2.2 + 10.5 * Math.max(1, SC), lx: x0, ly: wy(1.55 * SC), lz: 2.2, fov: 30 };
      await g.loop((dt, t) => {
        const k = clamp(t / 2.1), q = ease(k), px = champ.x, py = champ.y; lap.getPointAt(q, V); champ.x = V.x; champ.y = Math.max(0, V.y); champ.z = V.z; const left = (1 - q) ** 0.7; if (left > 0.4) champ.b.huge = (left - 0.4) / 0.6; else champ.b.full = left / 0.4; champ.b.pink = left;
        const want = Math.atan2(champ.y - py, champ.x - px) - Math.PI / 2, da = Math.atan2(Math.sin(want - champ.rot), Math.cos(want - champ.rot)); if (k < 0.88) champ.rot += da * Math.min(1, dt * 12); else champ.rot = damp(champ.rot, Math.round(champ.rot / (Math.PI * 2)) * Math.PI * 2, 12, dt);
        puff -= dt; if (puff < 0) { puff = 0.05; w.bits.burst('star', champ.x, wy(champ.y + 0.6), champ.z - 0.1, 2, { colours: [champ.p.c, '#ffc61a', '#ffffff'], speed: 1.6, up: 0.6, life: 0.9, size: 0.34 }); w.bits.burst('puff', champ.x, wy(champ.y + 0.5), champ.z - 0.2, 1, { size: 0.5 * SC * (0.4 + left), life: 0.5, speed: 0.6 }); }
        w.chase(k < 0.8 ? frame(x0 - 11.5, x0 + 11.5, n) : proud, k < 0.8 ? 7 : 4); return k >= 1; // wide, or the biggest head of the night is cut off
      });
      champ.y = 0; champ.rot = 0; champ.b.full = 0; champ.b.pink = 0; champ.u.punch(-0.7); champ.u.mood = 'cheer'; g.play('land'); g.play('ding', { rate: 1.3 }); w.shake(0.15); w.tag(champ.u, `${champ.p.name}: ${far} metres`, { c: champ.p.c, size: 1.9 });
      w.bits.confetti(champ.x, 8, champ.z, 9, 80); await g.loop((_, t) => { w.chase(proud, 4); return t > 1.8; }); w.tag(champ.u, champ.p.name, { c: champ.p.c });
    }

    const burst = losers.filter(a => a.worst).sort((a, b) => b.bangs - a.bangs + (b.worst!.v - a.worst!.v))[0], splat = losers.find(a => famous.has(a)), small = losers.filter(a => a.total > 0).sort((a, b) => least(a) - least(b))[0], none = losers.find(a => a.total === 0);
    const worst = burst ? { p: burst.p, why: burst.bangs === GO ? R.pick([`Burst ${times(GO)}. Travelled nowhere`, `${big(NUM[GO]!)} goes, ${NUM[GO]} bangs, nought metres`]) : burst.bangs > 1 && burst.worst!.v < 2.6 ? R.pick([`Burst ${times(burst.bangs)}. Learned nothing`, 'Went bang, came back, went bang again', `${big(NUM[burst.bangs]!)} bangs, ${Math.round(burst.total)} metres, no regrets`]) : burst.worst!.why } : splat ? { p: splat.p, why: splat.left ? 'Left the tent. Came back worse' : 'Landed on the television. Left a mark' } : small ? { p: small.p, why: `Flew ${Math.round(least(small))} metres. Sounded like forty` } : none ? { p: none.p, why: 'Refused to be inflated by anybody' } : undefined;
    g.finish({ order, worst, best: !any ? (acts.some(a => a.bangs) ? 'Exploded more slowly than anybody else' : 'Nobody took a single breath') : champ.bangs ? `Flew ${far} metres, despite exploding` : R.pick([`Flew ${far} metres on hot air`, `${far} metres, every one of them rude`, `Made one noise for ${far} metres`]), marks: any ? { of: new Map(acts.filter(a => a.total > 0).map(a => [a.p, Math.round(a.total * 10) / 10])), say: v => `${v.toFixed(1)} metres` } : undefined });
  },
};

/** A low, wide shot of the runway from x = a to x = b. Upside down evenings are seen from below, with the ceiling near the top of the picture. */
function frame(a: number, b: number, n: number) {
  const W = b - a, d = W / 0.9526, x = (a + b) / 2; if (over) { const H = W * 0.5625, ly = CEIL + H * 0.2 - H / 2; return { x, y: Math.max(1.1, ly - d * (n > 12 ? 0.16 : 0.1)), z: d * 0.98, lx: x, ly, lz: 0, fov: 30 }; }
  const tilt = n > 12 ? 0.4 : n > 6 ? 0.34 : 0.24, ly = W * (n > 12 ? 0.165 : n > 6 ? 0.176 : 0.195); // from higher up, names in the back stand clear of names in front
  return { x, y: ly + d * tilt, z: d * 0.96, lx: x, ly, lz: 0, fov: 30 };
}
function frameOf(acts: Act[]) { const a = Math.min(...acts.map(q => q.x)) - 1.6, b = Math.max(...acts.map(q => q.x)) + 3; return { a, b }; }
export type { Game };
export default blow;
