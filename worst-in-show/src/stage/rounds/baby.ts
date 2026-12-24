import * as THREE from 'three';
import { clamp, damp, lerp, plural, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import { isHouse, type Player } from '../players';
import type { Puppet } from '../world/puppet';
import { calm, Face, HY, type Pose } from './_baby_face';
import { Bib, CURTAIN, Cutlery, DISHES, kitchen, MESS, plan, size, tip, word, type Dish, type Kitchen, type Plan } from './_baby_set';

/**
 * Open Wide. A baby as big as a cathedral, and everybody on the tray of its high chair with a spoon.
 * The mouth keeps to a timetable that is written before each course, and a spoonful flies for exactly FLY seconds.
 * So what counts is the stamp of the flick plus the flight, and the result is known the moment the news arrives.
 * Return visits: two babies, a crocodile that opens twice and snaps between, and a baby that is nearly asleep.
 */
const FLY = 0.6, HOLD = 0.24, RET = 0.42, G = 26;
/** aah is honest. A yawn takes the food and gives it back. No shakes its head. A thumb gets there first. A feint thinks better of it */
type Kind = 'aah' | 'yawn' | 'no' | 'thumb' | 'snore' | 'feint';
interface Ev { kind: Kind; b: number; t: number; /** the mouth ought to open now */ open: number; /** when it is open, in seconds of the show */ wins: [number, number][]; /** what goes in counts */ real: boolean; /** everything comes back at this time */ back: number; end: number; got: C[]; lost: C[]; letters: number; told: boolean; shut: number }
interface C {
  p: Player; u: Puppet; x: number; y: number; z: number; px: number; vy: number; pts: number; ate: number; slaps: number; sneezed: number; owed: number; big: boolean; ready: number; spent: boolean; dish: Dish;
  flicked: number; mess: number; messC: string; wipe: number; hit: number; glad: number; bib: Bib; late: number; crime: Kind | ''; early: number;
  to: { x: number; y: number; z: number; spin: number; T: number; t0: number; up: number } | null; gone: boolean;
}
interface Bite { c: C; dish: Dish; big: boolean; t0: number; at: number; k: 'gulp' | 'slap' | 'back'; b: number; go: number; land: number; val: number; ev: Ev | null; ox: number; oy: number; in: boolean; film: THREE.Group | null; n: number }

let S: { face: Face[]; room: Kitchen; plan: Plan; cut: Cutlery };
const base = (n: number) => ({ x: 0, y: 9.3, z: 25.6, lx: 0, ly: n > 6 ? 6.7 : 7, lz: 0, fov: n > 6 ? 37.5 : 35.5 });

const baby: Round = {
  id: 'baby', name: 'Open Wide', how: 'Flick your spoon when the baby opens wide.', mood: 'chaos', thumb: 'custom', min: 2, max: 40, secs: 68, music: 'chaos2', light: 'day',
  editions: [
    { id: 'twins', name: 'Open Wide: The Twins', note: 'Two babies. They never open together.' },
    { id: 'croc', name: 'Open Wide: The Dentist', note: 'A crocodile. It opens twice, and snaps between.' },
    { id: 'bed', name: 'Open Wide: Bedtime', note: 'Yawns count tonight. Snores do not.' },
  ],
  lines: {
    'baby.title': [{ w: 'R', t: 'The most feared critic in the country. Age, one.' }, { w: 'R', t: 'Luncheon is served. From a safe distance.' }, { w: 'D', t: 'Oh, look at those cheeks! Run.' }, { w: 'R', t: 'It has one hair and no mercy.' }],
    'baby.gulp': [{ w: 'R', t: 'Straight down the hatch, {p}.' }, { w: 'R', t: '{p} has the wrist of a surgeon.' }, { w: 'D', t: 'Yum! Did you see that?' }, { w: 'R', t: 'The critic is chewing. A good sign.' }],
    'baby.many': [{ w: 'R', t: 'The kitchen is closed.' }, { w: 'D', t: 'Every parent in this room just twitched.' }, { w: 'R', t: 'A clear answer. The critic has declined.' }, { w: 'D', t: 'Well, the bibs are eating beautifully!' }, { w: 'R', t: 'Returned to the chef.' }],
    'baby.one': [{ w: 'R', t: '{p} is wearing lunch.' }, { w: 'R', t: '{p} has been served.' }, { w: 'R', t: 'With great confidence, and quite wrong: {p}.' }, { w: 'D', t: 'That is a lovely colour on you!' }],
    'baby.sneeze': [{ w: 'R', t: 'Bless you, sir.' }, { w: 'D', t: 'Well, that came back fast!' }, { w: 'R', t: 'And there is luncheon again.' }, { w: 'D', t: 'Somebody close a window!' }],
    'baby.thumb': [{ w: 'D', t: 'The thumb! Always the thumb!' }, { w: 'R', t: 'It had already eaten.' }, { w: 'R', t: 'Beaten by a thumb. Again.' }],
    'baby.course': [{ w: 'R', t: 'Remove the plates. Bring something worse.' }, { w: 'D', t: 'Nobody has ever liked this part.' }, { w: 'R', t: 'Next course. Please remain calm.' }],
    'baby.last': [{ w: 'R', t: 'One more spoon.' }, { w: 'R', t: 'It is full. One more spoon.' }, { w: 'D', t: 'Just one more. For Grandma.' }],
    'baby.burp': [{ w: 'R', t: 'Compliments to the chef.' }, { w: 'D', t: 'Better out than in!' }, { w: 'R', t: 'The curtains are full, I am afraid.' }, { w: 'R', t: 'Five stars.' }],
  },

  set(g) {
    const w = g.world, n = g.players.length, e = g.edition, p = plan(n), lift = e === 'croc' ? -0.75 : 0.2, face: Face[] = [];
    if (e === 'bed') w.light('dusk', { sky: '#2b2f66' }); else if (e === 'croc') w.scene.background = new THREE.Color('#aee2d4'); else w.scene.background = new THREE.Color('#ffdb74');
    const room = kitchen(w, p, e);
    if (e === 'twins') for (const s of [-1, 1]) { const f = new Face(s < 0 ? 'baby' : 'twin', 0.72, s < 0 ? 'FIRST' : 'ALSO FIRST'); w.add(f.g, s * 6.5, 2.5 + lift * 0.5, -2.6); face.push(f); }
    else { const f = new Face(e === 'croc' ? 'croc' : e === 'bed' ? 'tired' : 'baby', 1, e === 'croc' ? 'NEXT!' : 'CHAMPION'); w.add(f.g, 0, lift, -2.6); face.push(f); }
    S = { face, room, plan: p, cut: new Cutlery(w, n) };
    // the first thing anybody sees is the bib, and then what is above it
    w.look({ x: 0, y: 5.4, z: 15, lx: 0, ly: 3.2 + lift, lz: 0, fov: 30 }, 0); w.spread(18);
  },

  async play(g) {
    const w = g.world, r = g.rng, n = g.players.length, { face, room, plan: P, cut } = S, sc = P.sc, folk = new Set(g.cast), e = g.edition, twins = face.length > 1, croc = e === 'croc', bed = e === 'bed';
    const LOAD = g.tough(1.05, 1.2, 1.25), M = { x: 0, y: 0, z: 0 }, V = { x: 0, y: 0, z: 0 };
    let dish: Dish = 'porridge', evs: Ev[] = [], live = false, last = false, finale = false, tell = 0, saidAt = -9, hopAt = 0, seq = 0, bouncy = 0, shaking = 0;
    const say = (key: string, p?: Player, gap = 4.6) => { if (g.now - saidAt < gap || (p && !folk.has(p))) return; saidAt = g.now; void g.say('baby.' + key, { p }).catch(() => {}); };

    const order = r.shuffle(g.players), cs: C[] = order.map((p, i) => {
      const s = P.seats[i]!, u = w.puppet(p); u.scale = sc; u.place(s.x, s.y, s.z); u.face = s.x > 0 ? -1 : 1; const bib = new Bib(p.c); w.set.add(bib.m);
      return { p, u, x: s.x, y: s.y, z: s.z, px: s.x + (Math.min(u.w, 1.5) / 2 + 0.32) * sc, vy: 0, pts: 0, ate: 0, slaps: 0, sneezed: 0, owed: 0, big: false, ready: 1e9, spent: false, dish, flicked: -9, mess: 0, messC: MESS.porridge, wipe: 1, hit: -9, glad: -9, bib, late: 0, crime: '', early: 0, to: null, gone: false };
    });
    const of = (p: Player) => cs.find(c => c.p === p)!, real = cs.filter(c => folk.has(c.p));
    const bites: Bite[] = [], films = Array.from({ length: 12 }, () => { const o = cut.solo(); w.set.add(o); w.film(o); return o; }); let film = 0;

    // ---- the timetable
    const ease = g.tough(1.35, 1, 0.86);
    const put = (kind: Kind, t: number, a: number, wide: number, b = 0): Ev => {
      const o = t + a, ev: Ev = { kind, b, t, open: o, wins: [], real: kind === 'aah' || (kind === 'yawn' && bed), back: 0, end: 0, got: [], lost: [], letters: 0, told: false, shut: o };
      if (kind === 'aah' || kind === 'yawn' || kind === 'snore') { if (croc && kind === 'aah') { const q = Math.max(0.62, wide * 0.6); ev.wins.push([o, o + q], [o + q + 0.42, o + q * 2 + 0.42]); } else ev.wins.push([o, o + wide]); ev.shut = ev.wins[ev.wins.length - 1]![1]; if (!ev.real) ev.back = ev.shut + (kind === 'snore' ? 0.3 : 0.65); }
      ev.end = kind === 'no' ? o + 1.35 : kind === 'thumb' ? o + 1.5 : kind === 'feint' ? o + 1.1 : ev.back ? ev.back + 1.05 : ev.shut + 0.25; return ev;
    };
    const grace = (p: Player) => 0.12 + g.kind(p, 0, 0.16) + g.tough(0.08, 0, 0);
    /** What happens to food that arrives at this time. Nothing else in the event may decide that. */
    const judge = (at: number, p: Player): { k: Bite['k']; ev: Ev | null } => {
      const q = grace(p); for (const ev of evs) if (ev.real) for (const [a, b] of ev.wins) if (at >= a - q && at <= b + q) return { k: 'gulp', ev };
      for (const ev of evs) if (ev.back) for (const [a, b] of ev.wins) if (at >= a && at <= b + 0.1) return { k: 'back', ev };
      const near = evs.filter(ev => at >= ev.t - 0.2 && at <= ev.end + 0.4); return { k: 'slap', ev: near.find(ev => !ev.real) ?? near[0] ?? null };
    };
    const count = (c: C) => (c.pts ? `${plural(c.pts, 'spoonful')} so far` : 'Nothing eaten yet');

    // ---- the thumb
    const flick = (c: C, t: number) => {
      if (!live || c.spent || c.gone || t < c.ready - 0.06) return;
      const at = t + FLY, { k, ev } = judge(at, c.p), val = (last ? 3 : dish === 'fish' ? 2 : 1) * (c.big ? 2 : 1), dizzy = c.p.slot % 5, wipe = g.tough(1.5, 2, 2.3) * g.kind(c.p, 1, 0.65) * lerp(1, c.p.body.round, 0.4);
      const go = k === 'back' ? ev!.back + Math.min(ev!.lost.length * 0.07, 1) : at + (dish === 'fish' ? 0.42 : HOLD) + dizzy * 0.05, land = go + RET;
      const b: Bite = { c, dish, big: c.big, t0: t, at, k, b: ev?.b ?? (twins && c.x > 0 ? 1 : 0), go, land, val, ev, ox: ((c.p.slot * 37) % 100) / 50 - 1, oy: ((c.p.slot * 61) % 100) / 50 - 1, in: false, film: null, n: seq++ }; bites.push(b);
      if (k === 'gulp') { ev!.got.push(c); if (last) c.late = at - ev!.open; } else if (ev) ev.lost.push(c);
      c.flicked = Math.max(t, g.now - 0.15); c.big = false; c.dish = dish; c.wipe = wipe; if (last) c.spent = true; g.play('whoosh', { vol: n > 12 ? 0.12 : 0.25, rate: 1.3, pan: c.x / 13 });
      c.ready = k === 'gulp' ? t + LOAD : land + wipe; const owed = k === 'gulp' ? 0 : c.owed + 1, big = owed >= 3;
      if (k !== 'gulp') { c.owed = big ? 0 : owed; if (big) c.big = true; } // three times covered: the next spoon is a double one
      const pts = c.pts + bites.filter(q => q.c === c && q.k === 'gulp' && !q.in).reduce((s, q) => s + q.val, 0);
      g.up(c.p, { r: { k, at: Math.round((k === 'gulp' ? at : land) * 1000), n: val, seq: b.n + 1, note: last ? (k === 'gulp' ? 'In it went!' : 'Look up!') : pts ? `${plural(pts, 'spoonful')} so far` : 'Nothing eaten yet' }, ready: Math.round(c.ready * 1000), big: c.big });
    };
    g.onInput = (p, i) => { const c = of(p); if (!c) return; if (i.v === 1 && !finale) flick(c, i.t! / 1000); else if (c.gone) { c.u.jolt(c.u.x > 0 ? 0.6 : -0.6); c.u.punch(0.2); for (const q of room.curtains) if (Math.sign(q.position.x) === Math.sign(c.u.x)) q.userData.v = 0.4; } else if (i.n && !c.to) { c.u.jolt(c.u.x > 0 ? 0.35 : -0.35); if (c.mess > 0.1) w.bits.burst('drop', c.u.x, c.u.y + 1.1 * sc, c.u.z + 0.3, 3, { colours: [c.messC], speed: 3, up: 3, size: 0.2 * sc }); } };

    // ---- robots with a wrist
    const mind = new Map<Player, { ev: Ev | null; at: number; again: boolean }>();
    g.botPlay = (p, _, send) => {
      const c = of(p), b = p.bot!; if (!c || p.pad?.k !== 'custom') return false; if (!live || c.spent) return true;
      let m = mind.get(p); if (!m) mind.set(p, (m = { ev: null, at: 1e9, again: false }));
      const ev = evs.find(q => g.now >= q.t && g.now < q.end && (q.real || !twins || !evs.some(o => o.real && g.now >= o.t && g.now < o.end)));
      if (ev && ev !== m.ev) {
        m.ev = ev; m.again = false; m.at = 1e9; const helper = folk.has(p) ? (isHouse(p) ? 0.9 : 1) : 0.3, clever = r.chance(helper * (0.14 + b.skill * 0.66 + g.tough(0.1, 0, -0.1))), plan = ev.open - FLY + r.range(-0.02, 0.55) + r.bell() * (1.12 - b.skill) * 0.85;
        if (ev.real) { if (r.chance((0.72 + b.skill * 0.27) * (helper < 0.5 ? 0.5 : helper < 1 ? 0.92 : 1))) m.at = Math.max(ev.t + 0.18, plan); } else if (!clever) m.at = Math.max(ev.t + 0.3, plan); else if (r.chance((1 - b.skill) * 0.05)) m.at = ev.end - 0.2;
      }
      if (g.now >= m.at && g.now >= c.ready) { m.at = 1e9; send({ v: 1, t: g.ms }); if (m.ev?.real && !m.again && folk.has(p) && r.chance(b.skill * (isHouse(p) ? 0.55 : 0.75))) { m.again = true; m.at = c.ready + r.range(0.03, 0.3) + (1 - b.speed) * 0.3; if (m.at + FLY > m.ev.shut + 0.1 - (1 - b.skill) * 0.3) m.at = 1e9; } }
      else if (g.now >= m.at + 1.2) m.at = 1e9;
      return true;
    };

    // ---- what the baby does with its face
    const letters = face.map(() => ({ a: 'aaaAAA'.split('').map(q => word(q, '#e5342b')), y: 'haaaah'.split('').map(q => word(q, '#3a86d8')), z: 'zzzZZZ'.split('').map(q => word(q, '#8a7ff0')) })); for (const l of letters) w.set.add(...l.a, ...l.y, ...l.z);
    const cry = { no: word('NO!', '#e5342b'), choo: word('ACHOO!', '#3a86d8'), gulp: word('GULP!', '#23994a'), burp: word('BUUURP!', '#4f9e2f'), snap: word('SNAP!', '#e5342b'), hm: word('Hm.', '#5a4a6a') }; w.set.add(...Object.values(cry)); const pops: { s: THREE.Sprite; t0: number; T: number; h: number; x: number; y: number; z: number }[] = [];
    const pop = (s: THREE.Sprite, x: number, y: number, h: number, T = 1) => { const i = pops.findIndex(q => q.s === s); if (i >= 0) pops.splice(i, 1); pops.push({ s, t0: g.now, T, h, x, y, z: 3 }); };
    const chew = face.map(() => 0), laugh = face.map(() => 0), full = face.map(() => 0), peek = face.map(() => 0); let hand: ((f: Pose, i: number) => void) | null = null;
    const open1 = (ev: Ev, t: number) => { let o = 0; for (const [a, b] of ev.wins) { const k = Math.min(clamp((t - a + 0.07) / 0.12), clamp((b + 0.09 - t) / 0.1)); o = Math.max(o, k); } return o * (1 + 0.05 * Math.sin(t * 9)); };
    const act = (f: Face, i: number, t: number) => {
      const q = (f.want = calm()), ev = evs.find(z => z.b === i && t >= z.t && t < z.end);
      q.belly = Math.min(1, full[i]! * 0.5); q.bounce = bouncy ? Math.abs(Math.sin(t * 5.2)) * bouncy : 0; q.lid = croc ? 0.12 : bed ? 0.55 : 0.2;
      // nothing on: a long critical look along the row, and a blink now and then
      q.lookX = Math.sin(t * 0.9 + i * 2) * 0.85; q.lookY = -0.75; q.yaw = q.lookX * 0.25; q.mad = 0.25; q.up = Math.sin(t * 0.5) > 0.6 ? 0.5 : 0; if ((t * 0.37 + i * 0.4) % 1 < 0.045) q.lid = 1;
      if (t < laugh[i]!) { q.low = 0.62; q.lid = 0.1; q.smile = 1.5; q.mad = -0.3; q.up = 0.5; q.pitch = 0.3 + Math.abs(Math.sin(t * 11)) * 0.45; q.roll = Math.sin(t * 5.5) * 0.05; const c = Math.abs(Math.sin(t * 11)); q.l = [-2.2 - c * 1.6, 3.4, -0.5]; q.r = [2.2 + c * 1.6, 3.4, 0.5]; }
      else if (t < chew[i]!) { q.puff = 1.1; q.tight = 0.7; q.smile = 0.5; q.lid = 0.45; q.yaw = Math.sin(t * 15) * 0.2; q.mad = -0.15; q.lookY = -0.2; q.pitch = Math.sin(t * 15) * 0.1; }
      if (!ev) { hand?.(q, i); return; }
      const a = ev.open - ev.t, k = clamp((t - ev.t) / a), after = t - ev.shut, shake = Math.sin(t * 34) * 0.03 * k; q.puff *= 1 - k; q.belly = Math.min(1, full[i]! * 0.5);
      if (ev.kind === 'yawn' || ev.kind === 'snore') {
        const zz = ev.kind === 'snore'; q.lid = 1; q.low = 0.1; q.mad = -0.7; q.up = 0.9 * k; q.roll = (i ? -1 : 1) * 0.13 * smooth(k * 2); q.pitch = zz ? -0.4 : 0.9 * k; q.yaw = 0; q.tight = 0;
        if (t < ev.open) { q.open = zz ? 0.2 + 0.12 * Math.sin(t * 8) : 0.12 + 0.3 * k + shake; if (!zz) q.l = [lerp(-9.6, -4.6, smooth(k * 1.6)), lerp(2.3, 6.4, smooth(k * 1.6)), -0.35]; }
        else if (t < ev.shut + 0.09) { q.open = open1(ev, t) * (zz ? 0.72 + 0.2 * Math.sin((t - ev.open) * 7) : 1); if (!zz) q.l = [-5 + Math.sin(t * 12) * 0.35, 6.4, -0.35]; }
        else if (ev.back && t < ev.back) { q.open = 0.35 + 0.2 * Math.sin(t * 40) * 0.4; q.pitch = 1.7; q.low = 0.55; q.up = 1.3; q.roll = 0; }
        else if (ev.back) { const s = t - ev.back; q.open = clamp(1.1 - s * 2.2); q.pitch = s < 0.4 ? -1.5 : 0; q.roll = 0; q.low = s < 0.4 ? 0.6 : 0; q.lid = s < 0.4 ? 1 : 0; q.up = 1.3; q.smile = -0.4; q.lookY = -0.9; if (s > 0.5) q.open = 0; }
        else { q.lid = 0.7; q.smile = 0.7; }
        hand?.(q, i); return;
      }
      if (t < ev.open) { q.pitch = 1.1 * smooth(k * 1.5); q.lid = 0; q.up = 1.1 * k; q.mad = -0.25; q.lookY = lerp(-0.6, 0.35, k); q.lookX *= 1 - k; q.yaw = 0; q.open = 0.1 + 0.2 * k + shake; q.tight = 0; }
      if (ev.kind === 'aah') {
        if (t >= ev.open - 0.07) { const o = open1(ev, t); q.open = t > ev.shut + 0.09 ? 0 : Math.max(o, t < ev.open ? q.open : 0); q.lid = 0; q.up = 1.2; q.mad = -0.35; q.lookY = -0.9; q.pitch = 0.5; if (after > 0) { q.up = 0; q.pitch = -0.2; q.tight = 0.6; q.lid = 0.4; if (!ev.got.length) { q.smile = 0.9; q.mad = 0.5; } } }
      } else if (ev.kind === 'no') {
        // the brows give it away
        const s = smooth((k - 0.3) * 2.4); q.mad = lerp(-0.25, 1.15, s); q.up = lerp(q.up, -0.5, s); q.lid = 0.42 * s; q.lookX = 0.9 * s; q.pitch *= 1 - s * 0.7; if (t >= ev.open - 0.12) { const u = t - ev.open, h = clamp(1.35 - u * 0.9); q.open = 0; q.tight = 0.8; q.smile = -0.5; q.yaw = Math.sin(u * 15) * 1.35 * h; q.roll = Math.sin(u * 15) * 0.05 * h; q.lookX = 0; q.lookY = -0.7; }
      } else if (ev.kind === 'thumb') {
        const s = smooth((k - 0.12) * 1.45); q.r = [lerp(9.6, 1.95, s), lerp(2.3, 6.35, s) + Math.sin(s * Math.PI) * 1.2, lerp(-0.25, 0.5, s)]; q.lookX = 0.8 * s; q.lookY = -0.5 * s; if (t >= ev.open - 0.05) { q.open = 0.24 + 0.05 * Math.sin(t * 12); q.lid = 0.6; q.mad = -0.4; q.pitch = 0; q.puff = 0.6 + 0.4 * Math.sin(t * 12); q.lookY = -0.6; q.up = 0.4; if (t > ev.end - 0.3) { const z = (t - ev.end + 0.3) / 0.3; q.r = [lerp(1.95, 9.6, z), lerp(6.35, 2.3, z), 0]; } }
      } else if (t >= ev.open - 0.1) { q.open = 0; q.tight = 0.9; q.smile = 0.8; q.low = 0.45; q.lid = 0.35; q.mad = 0.5; q.lookY = -0.8; q.pitch = -0.2; q.roll = 0.05; }
      hand?.(q, i);
    };
    /** the noises, the letters and what is said about it all */
    const sounds = (ev: Ev, t: number) => {
      const f = face[ev.b]!, z = f.g.scale.x, set = letters[ev.b]!, l = ev.kind === 'yawn' ? set.y : ev.kind === 'snore' ? set.z : set.a, a = ev.open - ev.t, stop = ev.kind === 'no' ? ev.t + a * 0.72 : ev.kind === 'thumb' ? ev.open - 0.05 : ev.kind === 'feint' ? ev.open - 0.1 : ev.open + 0.35;
      l.forEach((s, i) => { const from = ev.t + (a * i) / 6, k = clamp((t - from) * 9), out = clamp((stop - t) * 8), h = (1.15 + i * 0.27) * (0.45 + 0.55 * z); size(s, t < ev.end ? h * k * out * (1 + Math.sin(k * Math.PI) * 0.3) : 0); s.position.set(f.g.position.x + (4.1 + i * (twins ? 1.05 : 1.2)) * z, f.g.position.y + (HY - 3.6 + i * 0.95) * z + Math.sin(t * 9 + i) * 0.08, 1.5); });
      const i = Math.min(6, Math.floor(((t - ev.t) / a) * 6) + 1); if (i > ev.letters && t < stop) { if (!ev.letters && n > 12) mine(); ev.letters = i; if (ev.kind === 'yawn') { if (i === 1) g.play('deflate', { rate: 0.62, vol: 0.8 }); } else if (ev.kind === 'snore') { if (i % 3 === 1) g.play('snore', { rate: 1.1 }); } else { if (i === 1) g.play('stretch', { rate: 0.8, vol: 0.5 }); g.sound.ladder(i - 1 + ev.b * 2, 0.42); } }
      if (ev.told) return; const once = (at: number) => t >= at;
      if (ev.kind === 'no' && once(ev.open - 0.1)) { ev.told = true; g.play('sting', { vol: 0.6 }); g.play('rattle', { vol: 0.5, rate: 0.8 }); pop(cry.no, f.g.position.x + 6.2 * z, f.g.position.y + (HY + 1) * z, 3.6 * (0.5 + z / 2), 1.1); }
      else if (ev.kind === 'thumb' && once(ev.open)) { ev.told = true; g.play('pop', { rate: 0.7 }); g.play('squeak', { rate: 0.6, delay: 0.25, vol: 0.5 }); g.play('squeak', { rate: 0.7, delay: 0.7, vol: 0.5 }); }
      else if (ev.kind === 'feint' && once(ev.open - 0.08)) { ev.told = true; g.play('pop', { rate: 1.5 }); g.play('gasp', { delay: 0.1 }); }
      else if (ev.back && once(ev.back)) { ev.told = true; g.play('bang', { vol: 0.9 }); g.play('wind', { vol: 1 }); g.play('splash', { vol: 0.5 }); w.shake(0.55); w.punch(1.2); f.mouth(M); pop(cry.choo, f.g.position.x + 5.4 * z, f.g.position.y + (HY + 1) * z, 3 * (0.5 + z / 2), 1.2); const { x, y, z: q } = M; g.during((_, s) => { w.bits.burst('puff', x, y, q + 0.5, 2, { dz: 1.5, dy: -0.5, speed: 11, spread: 0.6, up: 1, size: 1, life: 0.7, drag: 1 }); w.bits.burst('drop', x, y, q + 0.5, 3, { dz: 1.2, dy: -0.2, speed: 11, spread: 0.9, up: 3, size: 0.3, life: 1, colours: ['#d9f3ff', '#ffffff'] }); return s > 0.45; }); for (const c of cs) { c.u.jolt(c.x > 0 ? -0.5 : 0.5); if (!c.mess) c.vy = Math.max(c.vy, 3); } }
      else if (ev.kind === 'aah' && once(ev.open)) { ev.told = true; w.punch(0.35); }
    };
    /** what a mouthful came to, once it is over */
    const verdict = (ev: Ev) => {
      const f = ev.b, lost = ev.lost.filter(c => folk.has(c.p)), got = ev.got.filter(c => folk.has(c.p));
      if (ev.got.length) { chew[f] = g.now + 1.25; full[f]! += 0.12; g.play('munch', { vol: 0.8, rate: 0.75 }); g.play('munch', { vol: 0.7, rate: 0.85, delay: 0.4 }); }
      if (ev.lost.length && (!ev.real || !ev.got.length)) { laugh[f] = g.now + 1.5; g.play('laugh', { vol: 0.55, rate: 1.25 }); }
      if (ev.back && ev.lost.length) say('sneeze'); else if (ev.lost.length >= Math.max(3, n * 0.4)) say(ev.kind === 'thumb' && r.chance(0.6) ? 'thumb' : 'many'); else if (ev.lost.length === 1 && lost[0]) { g.spot(lost[0].p, lost[0].p.name, 1.8); say('one', lost[0].p); } else if (ev.kind === 'thumb') say('thumb'); else if (got.length && evs.indexOf(ev) > 1) { const c = of(g.leastSeen(got.map(z => z.p))); g.spot(c.p, c.p.name, 1.5); say('gulp', c.p, 7); }
    };

    // ---- where things are
    const lean = (c: C) => (c.to ? c.to.spin * clamp((g.now - c.to.t0) / c.to.T) : -0.1), loadedNow = (c: C) => !c.spent && !c.gone && g.now >= c.ready && !finale;
    const bendOf = (c: C) => { const s = g.now - c.flicked, on = clamp((g.now - c.ready) / 0.25); if (s < 1.1 && s >= 0) return -0.62 * Math.exp(-s * 4.2) * Math.cos(s * 27) ; return c.spent ? 0 : 0.34 * on + (c.big ? 0.12 * on : 0); };
    const from = (c: C, out: { x: number; y: number; z: number }) => { const q = tip(-0.1, 0.34, P.tall); out.x = c.px + q.x; out.y = c.y + q.y + 0.3 * sc; out.z = c.z + 0.1; };
    const FS = 0.86 * sc, HANG = P.rows > 2 ? 0.58 : 0.74;
    const splat = (b: Bite) => {
      const c = b.c, u = c.u; c.slaps++; if (b.k === 'back') c.sneezed++; c.crime = b.ev?.kind ?? ''; if (!b.ev || b.t0 < b.ev.t) c.early++; c.mess = 1; c.messC = MESS[b.dish]; c.hit = g.now; c.bib.stain(c.messC); c.bib.paint(c.pts); u.punch(-0.55); u.jolt(c.x > 0 ? 0.5 : -0.5); if (!c.to) c.vy = 5;
      if (g.now - hopAt > 0.05) { hopAt = g.now; g.play('splat', { vol: n > 12 ? 0.5 : 0.85, rate: r.range(0.75, 1.15), pan: c.x / 13 }); w.shake(b.big ? 0.3 : 0.12); }
      w.bits.burst('splat', u.x, u.y + 1.2 * sc, u.z + 0.5, b.big ? 9 : 5, { colours: [c.messC, c.messC, '#ffffff'], speed: 5, up: 5, size: 0.42 * sc }); g.moment(c.p, 1 + c.slaps * 0.2 + (b.k === 'back' ? 0.5 : 0) + (b.big ? 0.8 : 0)); if (c.big && !last && (n < 13 || w.owner === c.p)) g.later(0.7, () => { if (c.big) w.tag(u, 'Double portion!', { c: c.p.c, secs: 1.6 }); });
    };
    const swallow = (b: Bite) => {
      const c = b.c; c.pts += b.val; c.ate++; c.glad = g.now; c.bib.paint(c.pts); c.u.punch(0.35); const f = face[b.b]!, first = b.ev!.got.length < 2 || b.ev!.got[0] === c; f.mouth(M);
      if (g.now - tell > 0.07) { tell = g.now; g.play('pop', { rate: r.range(0.5, 0.75), vol: 0.7 }); g.play('bubble', { vol: 0.35, delay: 0.08 }); } w.bits.burst('drop', M.x, M.y + 0.4, M.z + 0.8, n > 12 ? 2 : 4, { colours: [MESS[b.dish]], speed: 3, up: 4, size: 0.26 }); if (first && !last) { const z = f.g.scale.x; pop(cry.gulp, f.g.position.x - (twins && b.b === 0 ? -5 : 6.2) * z, f.g.position.y + (HY - 3.2) * z, 1.9 * (0.5 + z / 2), 0.8); }
    };

    // ---- everything that moves
    g.during(dt => {
      const t = g.now;
      for (const b of [...bites]) {
        if (b.k === 'gulp') { if (t >= b.at) { swallow(b); bites.splice(bites.indexOf(b), 1); } continue; }
        if (!b.in && t >= b.at) { b.in = true; if (b.k === 'slap') { const f = face[b.b]!; f.mouth(M); if (t - peek[b.b]! > 0.06) { peek[b.b] = t; g.play('splat', { vol: 0.45, rate: 1.5 }); } w.bits.burst('drop', M.x + b.ox * 1.4, M.y + 1.6, M.z + 0.8, 3, { colours: [MESS[b.dish]], speed: 3, up: 3, size: 0.22 }); } }
        if (t >= b.go && !b.film && (folk.has(b.c.p) || n < 13)) { const o = films[film++ % films.length]!; b.film = o; o.children.forEach((m, i) => { m.visible = DISHES[i] === b.dish; }); }
        if (b.film && t >= b.go) { const k = clamp((t - b.go) / RET), f = face[b.b]!; f.mouth(M); const x0 = M.x + b.ox * 1.5, y0 = M.y + 1.5 + b.oy * 0.4, z0 = M.z + 0.6; b.film.visible = true; b.film.position.set(lerp(x0, b.c.u.x, k), lerp(y0, b.c.u.y + 1.15 * sc, k) + Math.sin(k * Math.PI) * 1.3, lerp(z0, b.c.u.z + 0.35 * sc, k)); b.film.rotation.z = k * 6 + b.ox; b.film.scale.setScalar(FS * (b.big ? 1.55 : 1.05)); }
        if (t >= b.land) { if (b.film) { const o = b.film; g.later(0.03, () => { if (!bites.some(q => q.film === o)) o.visible = false; }); } splat(b); bites.splice(bites.indexOf(b), 1); }
      }
      for (const ev of evs) { if (t >= ev.t && t < ev.end + 0.2) sounds(ev, t); if (!ev.shut || ev.end < 0) continue; const due = ev.real ? ev.shut + 0.2 : ev.back ? ev.back + 0.8 : ev.open + 0.85; if (t >= due) { ev.end = Math.max(ev.end, due); const once = ev as Ev & { over?: boolean }; if (!once.over) { once.over = true; if (!last) verdict(ev); } } }
      if (croc) for (const ev of evs) if (ev.real) for (const q of ev.wins) if (t >= q[1] + 0.06 && t < q[1] + 0.06 + dt) { g.play('crack', { vol: 0.9 }); w.shake(0.2); pop(cry.snap, -6.4, HY - 1.5, 2.2, 0.5); }
      face.forEach((f, i) => { act(f, i, t); f.update(dt); });
      for (const q of [...pops]) { const s = t - q.t0, k = clamp(s * 7), o = clamp((q.T - s) * 7); size(q.s, q.h * k * o * (1 + Math.sin(k * Math.PI) * 0.35)); q.s.position.set(q.x, q.y + s * 0.5, q.z); if (s > q.T) { q.s.visible = false; pops.splice(pops.indexOf(q), 1); } }
      // the fish course is served in an earthquake
      if (bouncy) { const beat = Math.floor((t * 5.2) / Math.PI); if (beat !== shaking) { shaking = beat; g.play('stamp', { vol: 0.35 }); w.shake(0.07); for (const c of cs) if (!c.to && c.y >= 0 && c.u.y <= c.y + 0.01) c.vy = 2.6 + (c.p.slot % 3) * 0.5; } }
      for (const c of cs) {
        const u = c.u;
        if (c.to) {
          const k = clamp((t - c.to.t0) / c.to.T); if (t < c.to.t0) { u.mood = 'brace'; continue; }
          if (k < 1) { u.mood = 'flail'; u.x = lerp(c.x, c.to.x, k); u.z = lerp(c.z, c.to.z, k); u.y = lerp(c.y, c.to.y, k) + Math.sin(k * Math.PI) * c.to.up; u.spin = c.to.spin * k; u.vx = (c.to.x - c.x) / c.to.T; }
          else { if (!c.gone) { c.gone = true; u.punch(-0.6); if (t - hopAt > 0.07) { hopAt = t; g.play('thud', { vol: 0.6, pan: Math.sign(u.x) * 0.8 }); g.play('paper', { vol: 0.4 }); } w.bits.burst('puff', u.x, u.y + 1, u.z + 0.3, 4, { speed: 3 }); for (const m of room.curtains) if (Math.sign(m.position.x) === Math.sign(u.x)) m.userData.v = 0.5; } u.vx = 0; u.mood = 'dizzy'; u.y = Math.max(-0.4, u.y - dt * lerp(0.2, 1.7, clamp((t - c.to.t0 - c.to.T) * 0.7))); u.spin = damp(u.spin, Math.round(c.to.spin / 6.283) * 6.283 + (c.p.slot % 3 - 1) * 0.35, 3, dt); }
          continue;
        }
        c.vy -= G * dt; u.y += c.vy * dt; if (u.y <= c.y) { u.y = c.y; c.vy = 0; } u.x = c.x; u.z = c.z; u.vy = c.vy;
        if (c.mess > 0) { const left = c.ready - t, was = c.mess; c.mess = c.spent ? Math.max(0.35, c.mess - dt * 0.25) : clamp(left / (c.wipe * 0.8)); if (was > 0 && c.mess <= 0) { u.punch(0.25); w.bits.burst('spark', u.x, u.y + 1.3 * sc, u.z + 0.4, 4, { colours: ['#ffffff'], speed: 2, size: 0.3 }); g.play('squeak', { vol: 0.2, rate: 1.3 }); } }
        if (finale) continue; const s = t - c.hit, any = evs.find(ev => t >= ev.t && t < ev.shut);
        u.mood = s < 0.45 ? 'flail' : c.mess > 0.05 ? (s < 1.1 ? 'freeze' : 'dizzy') : t - c.glad < 0.75 ? 'cheer' : any && loadedNow(c) ? 'brace' : 'idle';
      }
    });
    // spoons, food, bibs and the mess: drawn wherever everybody happens to be, also in the replay
    let tape = false; const wet = new Map<Puppet, string>();
    w.every(dt => {
      const t = g.now, re = w.replaying; if (re && !tape) { tape = true; for (const l of letters) for (const s of [...l.a, ...l.y, ...l.z]) s.visible = false; for (const s of Object.values(cry)) s.visible = false; room.bowl.visible = false; room.dim(0); face.forEach(f => { f.want = calm(); f.want.smile = 1.2; f.want.low = 0.4; for (let i = 0; i < 20; i++) f.update(0.05); }); }
      cut.begin();
      for (const c of cs) {
        const u = c.u, k = u.scale; if (re) { for (const o of films) if (o.visible && Math.hypot(o.position.x - u.x, o.position.y - u.y - 1.15 * k, o.position.z - u.z) < 0.75 * k) { const i = o.children.findIndex(m => m.visible); wet.set(u, MESS[DISHES[Math.max(0, i)]!]); } }
        const mess = re ? (wet.has(u) ? 1 : 0) : c.mess, eyes = u.cut.eyes, chin = clamp(Math.min(1, ...eyes.map(q => q.y - q.r)) - 0.03, 0.3, 0.62), wd = clamp(u.w, 0.75, 1.7); c.bib.m.visible = u.visible;
        u.toWorld(0, u.legLen * 0.86 + u.h * chin, 0.1, V); const bh = clamp(u.h * 0.52, 0.55, 0.95) * k, cs1 = Math.cos(u.spin), sn = Math.sin(u.spin); c.bib.m.position.set(V.x + (sn * bh) / 2, V.y - (cs1 * bh) / 2, u.z + 0.13 * k); c.bib.m.rotation.z = u.spin; c.bib.m.scale.set(clamp(wd * 0.62, 0.6, 0.95) * k, bh, 1);
        if (mess > 0.02 && u.visible) { const q = smooth(Math.min(1, mess * 1.15)), hh = (u.h * chin + 0.42) * k, drop = (1 - q) * hh * 0.75; cut.coat(V.x + sn * drop, V.y - cs1 * drop + 0.06 * k, u.z + 0.2 * k, wd * 1.06 * k * (0.75 + 0.25 * q), hh * (0.35 + 0.65 * q) * (1 + 0.03 * Math.sin(t * 9 + c.x)), u.spin, re ? wet.get(u)! : c.messC); }
        if (re || (c.to && c.gone) || !u.visible) continue;
        const tall = P.tall, b = bendOf(c), l = lean(c), ox = c.px - c.x, sx = c.to ? u.x + ox : c.px, sy = c.to ? u.y : c.y; cut.spoon(sx, sy, c.z + 0.05, l, b, tall, c.p.c);
        if (loadedNow(c)) { const q = tip(l, b, tall), on = clamp((t - c.ready) / 0.2); cut.bite(dish, sx + q.x, sy + q.y + (0.18 + (1 - on) * 1.6) * sc, c.z + 0.14 * sc, FS * (dish === 'fish' ? HANG : 1) * (c.big ? 1.6 : 1) * (0.6 + 0.4 * on), -b * 0.3, c.p.c); }
      }
      if (!re) for (const b of bites) {
        const f = face[b.b]!, s = FS * (b.big ? 1.6 : 1.1); f.mouth(M);
        if (t < b.at) { const k = clamp((t - b.t0) / FLY); from(b.c, V); const tx = M.x + b.ox * 0.9, ty = M.y + (b.k === 'slap' ? 1.1 : 0) + b.oy * 0.35; cut.bite(b.dish, lerp(V.x, tx, k), lerp(V.y, ty, k) + Math.sin(k * Math.PI) * 3.4, lerp(V.z, M.z + 0.5, k), s, b.dish === 'fish' ? (1 - k) * -5 : k * 7 + b.ox, b.c.p.c); }
        else if (b.k === 'slap' && t < b.go) { const q = clamp((t - b.at) / 0.08); cut.bite(b.dish, M.x + b.ox * 1.5, M.y + 1.5 + b.oy * 0.4 - (t - b.at) * (b.dish === 'fish' ? 0 : 0.8), M.z + 0.6, s, b.dish === 'fish' ? Math.sin((t - b.at) * 22) * 0.12 : b.ox, b.c.p.c, b.dish === 'fish' ? 1 : lerp(1, 0.5, q)); }
        else if (t >= b.go && !b.film) { const k = clamp((t - b.go) / RET); cut.bite(b.dish, lerp(M.x + b.ox * 1.5, b.c.u.x, k), lerp(M.y + 1.5, b.c.u.y + 1.15 * sc, k) + Math.sin(k * Math.PI) * 1.3, lerp(M.z + 0.6, b.c.u.z + 0.35 * sc, k), s, k * 6, b.c.p.c); }
      }
      cut.end();
      for (const m of room.curtains) { const v = (m.userData.v as number) ?? 0; if (v > 0.001) { m.userData.v = v * Math.exp(-dt * 1.6); m.rotation.z = Math.sin(t * 13 + m.position.x) * v * 0.12; } }
    });
    /** On a phone of one's own: near to one's own creature, with the face that matters above it. */
    const stay = () => { w.own = n < 5 && !twins ? null : (u, shot) => ({ x: u.x * 0.86, y: u.y + 6, z: u.z + 13.2, lx: u.x * 0.68, ly: 5.7 + u.y * 0.6, lz: -2, fov: Math.min(shot.fov, 36) + (twins ? 13 : 10) }); mine(); };
    /** and one's own name stays up there, in one's own picture only */
    const mine = () => { const c = w.owner && cs.find(q => q.p === w.owner); if (c) { w.untag(c.u); w.tag(c.u, c.p.name, { c: c.p.c, size: n > 12 ? 1.4 : 1.15 }); } };

    // ---- ladies and gentlemen, the critic
    g.pads(p => ({ k: 'custom', kind: 'baby', food: dish, tone: p.c, note: 'Swipe up, or just tap', ready: Math.round(g.ms + 9e6), load: LOAD * 1000, hold: 'Get ready!' }));
    const B = { ...base(n), ...(croc ? { fov: n > 6 ? 39.5 : 37.5 } : {}) }, lift = face[0]!.g.position.y; hand = q => { q.mad = 0.8; q.lid = 0.45; q.lookY = -0.95; q.lookX = Math.sin(g.now * 1.9) * 0.9; };
    await g.wait(0.7); w.look({ x: 0, y: 8, z: 17, lx: 0, ly: HY + 0.2 + (twins ? 0 : lift), lz: -2, fov: twins ? 46 : 38 }, 1.1); g.play('growl', { vol: 0.35, rate: 1.3 }); await g.wait(g.span(0.8, 1.1, 1.4)); pop(cry.hm, twins ? 0 : 8, HY + 2, 2, 1); g.play('creak', { vol: 0.5 }); await g.wait(0.5);
    w.look(B, 1); await g.wait(0.55); w.tagAll(g.players); hand = (q, i) => { const s = Math.sin((g.now + i * 0.1) * 13); q.l = [-9, 2.6 + Math.max(0, s) * 1.8, 0.2]; q.r = [9, 2.6 + Math.max(0, -s) * 1.8, -0.2]; q.smile = 1.2; q.mad = -0.2; q.lid = 0; };
    for (let i = 0; i < 3; i++) { g.play('stamp'); w.shake(0.16); for (const c of cs) c.vy = 4; await g.wait(0.27); } hand = null; stay();
    g.hud.prompt(croc ? 'Flick when it opens wide!' : 'Flick when the baby opens wide!', bed ? 'Yawns count tonight. Snores do not.' : 'Swipe up, or just tap', true);

    // ---- the menu
    const serve = async (food: Dish, kinds: Kind[], wide: (i: number) => number, a0: number, a1: number, gap: () => number, lead = 0.35) => {
      dish = food; let t = g.now + lead; const list: Ev[] = []; let side = r.chance(0.5) ? 1 : 0;
      kinds.forEach((k, i) => {
        if (twins) side = r.chance(0.72) ? 1 - side : side; const ev = put(k, t, r.range(a0, a1), wide(i) * ease, twins ? side : 0); list.push(ev);
        // the other one has something to say as well, and it is never the truth
        if (twins && k === 'aah' && food !== 'porridge' && r.chance(0.55)) { const o = put(r.chance(0.5) ? 'no' : 'thumb', t + r.range(-0.1, 0.35), r.range(a0, a1), 1, 1 - side); o.end = Math.min(o.end, Math.max(ev.end, o.open + 0.8)); list.push(o); }
        t = ev.end + gap() + (ev.real ? 0 : 0.12);
      });
      evs = list; for (const c of cs) { c.ready = Math.max(g.now + 0.1, c.ready > 1e8 ? 0 : c.ready); c.dish = food; } g.ups(p => ({ food, hold: null, ready: Math.round(of(p).ready * 1000), big: of(p).big })); live = true;
      await g.loop(() => g.now > t - 0.35); live = false; const till = g.now + 3; await g.loop(() => !bites.length || g.now > till);
    };
    const clear = async (title: string, sub: string) => {
      evs = []; g.ups({ hold: sub, ready: Math.round(g.ms + 9e6) }); for (const c of cs) { c.ready = 1e9; if (c.mess > 0) c.mess = 0; } g.play('ding'); g.play('bell', { delay: 0.15, vol: 0.6 });
      const top = [...real].sort((a, b) => b.pts - a.pts).slice(0, 3).filter(c => c.pts), wet = [...real].sort((a, b) => b.slaps - a.slaps)[0]; if (n > 12) w.tagAll(g.players); for (const c of top) w.tag(c.u, `${c.p.name}: ${c.pts}`, { c: c.p.c, secs: 2, size: 1.15 }); if (wet && wet.slaps && !top.includes(wet)) w.tag(wet.u, `${wet.p.name}: ${plural(wet.slaps, 'splat')}`, { c: wet.p.c, secs: 2 });
      if (g.now - saidAt > 2.5) { saidAt = g.now; void g.say('baby.course').catch(() => {}); } await g.hud.big(title, { sub, secs: 1.2, c: '#ffe05a' }); await g.wait(0.05);
    };
    const lies = r.shuffle(bed ? (['snore', 'no', 'thumb'] as const) : (['yawn', 'no', 'thumb'] as const)), honest = (): Kind => (bed && r.chance(0.6) ? 'yawn' : 'aah');
    /** honest at the front, honest at the back, never three lies in a row, and otherwise anybody's guess */
    const mix = (good: number, bad: Kind[]): Kind[] => { for (let k = 0; k < 40; k++) { const m = r.shuffle([...Array.from({ length: Math.max(0, good - 2) }, honest), ...bad]), l = [honest(), ...m, honest()]; if (!l.some((_, i) => i > 1 && [l[i], l[i - 1], l[i - 2]].every(q => bad.includes(q!)))) return l; } return [honest(), ...bad, honest()]; };
    g.later(5.5, () => g.hud.prompt(null));
    const nag = g.now; g.later(9, () => { if (real.every(c => c.flicked < nag)) { g.hud.prompt('Flick your phone: swipe up!', undefined, true); g.later(5, () => g.hud.prompt(null)); } });
    await serve('porridge', Array.from({ length: g.span(1, 2, croc ? 3 : 4) }, honest), i => [2.1, 1.8, 1.7, 1.6, 1.5][i]!, 1, 1.25, () => r.range(0.55, 0.9));
    await clear('Spinach!', 'Careful: it tells lies');
    await serve('spinach', mix(g.span(2, 3, 5), g.span([lies[0]!], [lies[0]!, lies[1]!], [...lies, lies[0]!])), () => 1.3, g.tough(1, 0.8, 0.7), 1.2, () => r.range(0.25, 0.65));
    await clear('Fish!', 'Each one counts double'); g.sound.hurry(1.12); bouncy = 0.75;
    await serve('fish', mix(g.span(2, croc ? 2 : 3, 5), g.span([lies[1]!], [lies[2]!], [lies[2]!, lies[1]!])), () => 0.98, g.tough(0.85, 0.65, 0.6), 1.05, () => r.range(0.15, 0.45)); bouncy = 0; g.sound.hurry(1);

    // ---- one more spoon
    evs = []; dish = 'peas'; g.sound.dip(0.1, 0.5); for (const c of cs) { c.mess = 0; c.ready = 1e9; } full.fill(1.5); g.ups(p => ({ food: 'peas', hold: 'One more spoon...', ready: Math.round(g.ms + 9e6), big: of(p).big, once: true, fresh: 1, note: 'You only get one flick' }));
    g.during((_, t) => { room.dim(smooth(t / 1.2)); return t > 1.2; }); g.play('creak', { rate: 0.6 }); g.play('deflate', { rate: 0.5, vol: 0.5, delay: 0.4 }); w.look({ ...B, y: 8.8, z: 24.6, ly: B.ly - 0.1, fov: 36 }, 1.8);
    hand = (q, i) => { const t = g.now; if (evs.some(ev => ev.b === i && t >= ev.t && t < ev.end)) return; q.tight = 1; q.puff = 0.8; q.lid = 0.5; q.mad = 0.35; q.lookX = Math.sin((t - t9) * 2.1 - 1.57); q.yaw = q.lookX * 0.6; q.lookY = -0.9; }; const t9 = g.now;
    await g.wait(0.75); saidAt = g.now; void g.say('baby.last', { now: true }).catch(() => {}); g.hud.prompt('One more spoon!', 'Only one flick. It counts three.', true); await g.wait(0.85);
    last = true; { const t = g.now + 0.55, a = r.range(0.7, 0.95), b0 = twins && r.chance(0.5) ? 1 : 0, no = put('feint', t, a, 0, b0), t2 = no.end + r.range(0.35, 1), yes = put('aah', t2, r.range(0.85, 1.35), g.tough(2.1, 1.55, 1.3), twins ? 1 - b0 : 0); evs = [no, yes]; for (const c of cs) { c.ready = g.now; c.dish = 'peas'; c.spent = false; } g.ups({ hold: null, ready: Math.round(g.ms) }); live = true; g.later(0.45, () => g.hud.prompt(null)); g.play('roll', { vol: 0.7 });
      await g.loop(() => g.now > yes.t); w.look({ fov: 34, ly: B.ly - 0.05 }, yes.open - yes.t); g.play('roll', { vol: 0.9 }); await g.loop(() => g.now > yes.shut + 0.1); await g.wait(0.36); live = false; await g.loop(() => !bites.length || g.now > yes.shut + 2.6); }

    // ---- gulp. Silence. One pea
    const score = (c: C) => c.pts * 1000 - Math.min(99, c.slaps) * 5 - (c.late ? clamp(c.late, 0, 4) : 4), best = [...real].sort((a, b) => score(b) - score(a))[0]!, star = best, F = face[star.x < 0 || !twins ? 0 : 1]!, fi = face.indexOf(F), tried = cs.some(c => c.flicked > 0);
    finale = true; w.own = null; for (const c of cs) { c.u.mood = 'idle'; c.big = false; } g.ups({ hold: 'Shhh...', note: 'Nobody move', ready: Math.round(g.ms + 9e6), big: false }); chew.fill(0); laugh.fill(0); evs = [];
    const mood = (fn: (q: Pose, t: number) => void) => { const t0 = g.now; hand = (q, i) => { if (i === fi) fn(q, g.now - t0); else { q.lookX = fi > i ? 1 : -1; q.lid = 0; q.up = 1; } }; };
    mood((q, t) => { q.puff = 1.6; q.tight = 1; q.lid = 0.3; q.yaw = Math.sin(t * 13) * 0.22; q.belly = 1; }); g.play('munch', { rate: 0.6 }); g.play('munch', { rate: 0.65, delay: 0.38 }); await g.wait(0.75);
    g.play('pop', { rate: 0.4, vol: 1 }); g.play('bubble', { rate: 0.6 }); pop(cry.gulp, F.g.position.x - (twins ? 4.6 : 6.6) * F.g.scale.x, F.g.position.y + (HY - 1) * F.g.scale.x, 2.6, 0.9); mood(q => { q.belly = 1.15; q.puff = 0.2; q.lid = 0.6; q.smile = 0.8; q.low = 0.3; q.lookY = -0.4; q.yaw = 0; }); g.sound.dip(0, 0.1);
    const pea = new THREE.Mesh(new THREE.SphereGeometry(0.4 * F.g.scale.x, 18, 14), new THREE.MeshStandardMaterial({ color: '#8ee03a', roughness: 0.35, emissive: '#5fae1a', emissiveIntensity: 0.35 })); pea.visible = false; w.set.add(pea);
    w.look({ x: F.g.position.x, y: F.g.position.y + (HY - 1) * F.g.scale.x, z: 15 * (0.4 + 0.6 * F.g.scale.x), lx: F.g.position.x, ly: F.g.position.y + (HY - 0.6) * F.g.scale.x, lz: 0, fov: 38 }, 0.9); await g.wait(0.75);
    // it has been waiting on the end of the nose for its moment
    mood((q, t) => { q.lookX = 0; q.lookY = -0.75; q.cross = clamp((t - 0.45) * 6); q.lid = 0; q.up = clamp(t * 4); q.mad = -0.3; q.yaw = 0; q.smile = 0.12; q.belly = 1.15; q.tight = 0.5; });
    g.play('tick'); pea.visible = true; await g.loop((_, t) => { F.nose(M); const k = clamp(t / 0.3); pea.position.set(M.x + Math.sin(t * 6) * 0.12, M.y + 0.75 * F.g.scale.x + (1 - k) * 5 + Math.abs(Math.sin(k * 9)) * (1 - k), M.z + 0.2); return t > 1.05; });
    g.play('slide', { rate: 1.6, vol: 0.5 }); mood((q, t) => { q.lookX = 0; q.lookY = -1; q.cross = 1; q.lid = 0; q.up = 0.8; q.yaw = 0; q.belly = 1.15; q.open = t < 0.42 ? 0.3 * clamp(t * 5) : 0; q.tight = 0.6; q.smile = 0.12; });
    await g.loop((_, t) => { F.nose(M); const k = clamp(t / 0.36), y0 = M.y + 0.75 * F.g.scale.x; F.mouth(V); pea.position.set(M.x + Math.sin(k * 3) * 0.5, lerp(y0, V.y + 0.35, k * k), M.z + 0.2 - k * 0.3); return k >= 1; }); pea.visible = false; g.play('ding', { rate: 1.3 }); await g.wait(0.75);

    // ---- it was one pea too many
    const wide = { ...B, fov: 39 }; mood((q, t) => { q.cross = 0; q.lid = 0; q.lookX = Math.sin(t * 30) * 0.15; q.lookY = 0; q.up = 1.4; q.mad = -0.8; q.puff = 0.5 + t * 1.6; q.tight = 1; q.belly = 1.2 + t * 0.7 + Math.sin(t * 25) * 0.08; q.bounce = Math.sin(t * 31) * 0.1 * t; q.pitch = t * 0.7; q.yaw = 0; q.l = [-4.6, 2.2, 0.5]; q.r = [4.6, 2.2, -0.5]; });
    w.look(wide, 0.7); g.play('growl', { rate: 0.5, vol: 1 }); g.play('roll', { vol: 1 }); g.play('bubble', { rate: 0.5, delay: 0.4 }); g.play('rattle', { delay: 0.5, vol: 0.6 }); g.fx(g.players, { m: 'Hold tight!', v: [60, 60, 60, 60, 90, 40, 120, 30, 160], ms: 1500 });
    for (const c of cs) { c.u.mood = 'brace'; c.u.turn = 0; } await g.loop((dt, t) => { room.tray.position.x = Math.sin(t * 44) * 0.06 * t; w.shake(dt * (0.7 + t)); for (const c of cs) if (r.chance(dt * 3)) c.vy = 1.5; return t > 1.4; }); room.tray.position.x = 0;
    g.sound.dip(0, 0.03); await g.wait(0.22);
    mood((q, t) => { q.open = 1.22; q.lid = 1; q.low = 0.5; q.mad = -0.5; q.up = 1.4; q.pitch = -0.6 + Math.sin(t * 40) * 0.12; q.yaw = Math.sin(t * 37) * 0.1; q.belly = Math.max(0, 1.6 - t); q.l = [-9.6, 4, 0]; q.r = [9.6, 4, 0]; });
    g.play('horn', { rate: 0.42, vol: 1 }); g.play('deflate', { rate: 0.45, vol: 1 }); g.play('growl', { rate: 0.42, vol: 1 }); g.play('wind', { vol: 1 }); g.play('crash', { delay: 0.35, vol: 0.6 }); w.shake(1); w.punch(2); F.mouth(M); pop(cry.burp, twins ? 0 : 0.2, HY + (twins ? 1.4 : 0.3), 4.8, 1.7); g.during((_, t) => { room.dim(1 - 0.75 * smooth(t / 0.25)); return t > 0.25; });
    const fly = r.shuffle(cs.filter(c => c !== star)); fly.forEach((c, i) => { const s = c.x === 0 ? (i % 2 ? 1 : -1) : Math.sign(c.x); c.to = { x: s * (CURTAIN - r.range(0.1, 2.1)), y: r.range(1.5, 10.5), z: -0.4 + r.range(0, 0.5), spin: s * -(6.283 * r.int(1, 2) + r.range(-0.4, 0.4)), T: r.range(0.5, 0.85), t0: g.now + 0.08 + Math.min(0.09, 1.1 / n) * i, up: r.range(1, 4) }; c.mess = Math.min(c.mess, 0.6); });
    g.later(1, () => g.ups(p => (p === star.p ? { hold: 'Still standing!', note: 'Everybody else is in the curtains' } : { hold: 'Tap to wriggle!', note: 'You are stuck in the curtains' })));
    if (!fly.some(c => folk.has(c.p) && c.slaps)) { const c = fly.find(q => folk.has(q.p)); if (c) g.later(0.4, () => g.moment(c.p, 0.4)); }
    const sx = Math.sign(star.x || 1); for (const u of room.judges) u.mood = 'flail';
    await g.loop((dt, t) => { star.u.mood = 'brace'; star.u.jolt(sx * dt * 7); star.u.vx = sx * 5; star.u.x = star.x; w.shake(dt * 1.5 * clamp(1.6 - t)); const m = M; for (let i = 0; i < 2; i++) w.bits.burst(i ? 'puff' : 'leaf', m.x, m.y, m.z + 0.4, i ? 2 : 1, { colours: i ? ['#b9e27a', '#dff2b0', '#8fc95a'] : ['#8ccf3f', '#ffffff'], dz: r.range(0.5, 1.3), dx: r.range(-1.2, 1.2), dy: r.range(-0.55, 0.05), speed: 13, spread: 0.4, up: 0.5, size: i ? 1.5 : 0.45, life: 0.9, drag: 0.6, gravity: 0 }); return t > 1.55; });

    // ---- and who is that, still on the tray?
    star.u.vx = 0; g.play('tock'); mood((q, t) => { q.lid = t < 0.5 ? 0 : 0.15; q.up = 1; q.smile = t < 0.5 ? -0.2 : 0.9; q.lookX = clamp(star.x / 8, -1, 1); q.lookY = -1; q.belly = 0.1; }); star.u.mood = 'freeze'; await g.wait(0.65);
    void g.say('baby.burp', { now: true }).catch(() => {}); g.during((_, t) => { room.dim(0.25 * (1 - smooth(t / 0.7))); return t > 0.7; });
    const X = star.x, Y = star.y, Z = star.z; w.look({ x: X * 0.9, y: Y + 1.4 + 1.9 * sc, z: Z + 2.8 + 5.4 * sc, lx: X * 0.9, ly: Y + 0.5 + 1.5 * sc, lz: 0, fov: 36 }, 0.9); for (const c of cs) if (c !== star) w.untag(c.u); w.tag(star.u, star.p.name, { c: star.p.c, size: 1.4 });
    // applause, and the empty bowl
    const z = F.g.scale.x, lx = (X - F.g.position.x) / z, bow = room.bowl, k = sc * clamp(star.u.w * 0.32, 0.34, 0.5), s = lx >= 0 ? 'r' : 'l'; bow.visible = true; bow.scale.setScalar(k * 1.02); const top = () => star.u.y + star.u.tall + 0.22 * sc;
    mood((q, t) => { q.smile = 1.5; q.low = 0.5; q.lid = 0; q.mad = -0.4; q.up = 0.8; q.lookX = clamp(lx / 7, -1, 1); q.lookY = -1; q.belly = 0; if (t < 1.05) q[s] = [clamp(lx, -9, 9), 7.4 - smooth(t / 0.8) * 1.2, 3.0]; else { const c = Math.abs(Math.sin(t * 12)); q.l = [-1.9 - c * 1.7, 6.2, -0.5]; q.r = [1.9 + c * 1.7, 6.2, 0.5]; q.pitch = 0.3 + c * 0.3; } });
    g.play('whistle', { rate: 0.7, vol: 0.4 }); await g.loop((_, t) => { const q = clamp(t / 0.95), h = q < 0.6 ? 6 - 1.5 * (q / 0.6) : lerp(4.5, 0, ((q - 0.6) / 0.4) ** 2); bow.position.set(star.u.x, top() + h * sc, Z + 0.02); bow.rotation.z = Math.sin(t * 7) * 0.12 * (1 - q); return q >= 1; });
    g.play('bell', { rate: 0.8 }); g.play('thud'); star.u.mood = 'cheer'; star.u.punch(-0.6); g.hit(star.u, 3, star.p.c); g.play('win'); g.play('cheer'); g.sound.dip(1, 0.3); w.bits.confetti(X, Y + 9, Z + 1, 13, 150); g.fx(star.p, { m: 'Clean plate!', sub: 'The baby gave you its bowl', s: 'win', v: [60, 40, 60, 40, 200], ms: 2400 });
    g.during(() => { bow.position.set(star.u.x, top() + Math.abs(Math.sin(g.now * 6.4)) * 0.2, Z + 0.02); bow.rotation.z = Math.sin(g.now * 6) * 0.1; });
    for (let i = 0; i < 4; i++) g.play('clap', { delay: 0.3 + i * 0.3, vol: 0.5 }); await g.wait(2.2);

    // ---- prizes
    const rows = g.rank(p => score(of(p)), cs.map(c => c.p), 0.01), first = rows.find(l => l.some(p => folk.has(p)))!, losers = real.filter(c => !first.includes(c.p) && !rows[0]!.includes(c.p)), sad = [...losers].sort((a, b) => b.slaps + b.sneezed * 0.4 - (a.slaps + a.sneezed * 0.4) || a.pts - b.pts)[0];
    const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'], num = (q: number) => NUM[q] ?? String(q), lunch = croc ? 'crocodile' : 'baby';
    const why = !sad ? '' : sad.slaps >= 5 ? r.pick([`Wore ${num(sad.slaps).toLowerCase()} portions. Fed the ${lunch} ${sad.ate || 'none'}.`, `${num(sad.slaps)} helpings, all of them on the outside`, `Covered ${num(sad.slaps).toLowerCase()} times. Still flicking.`]) : sad.sneezed >= 2 ? r.pick(['Believed every single yawn', 'Sneezed on twice. Said thank you.']) : sad.crime === 'thumb' ? 'Lost to a thumb' : sad.crime === 'no' && sad.slaps ? r.pick(['Did not take no for an answer', 'Was told no. Heard yes.']) : sad.crime === 'feint' ? 'Fell for the very last lie' : sad.slaps ? r.pick([`${num(sad.slaps)} ${sad.slaps === 1 ? 'portion' : 'portions'} went in. ${sad.slaps === 1 ? 'It' : 'They'} came out again.`, 'Is now mostly spinach']) : r.pick(['Guarded a full spoon with their life', 'Kept lunch warm for later']);
    const good = !tried || !star.pts ? 'Kept a perfectly clean bib' : star.slaps === 0 ? r.pick([`${num(star.pts)} spoonfuls and not a drop spilled`, `${num(star.pts)} spoonfuls. Bib still spotless.`]) : r.pick([`Got ${num(star.pts).toLowerCase()} spoonfuls past ${croc ? 'a lot of' : 'two'} teeth`, `${num(star.pts)} spoonfuls into the fussiest mouth alive`]);
    g.finish({ order: rows, best: good, worst: sad ? { p: sad.p, why } : undefined, marks: { of: new Map(cs.filter(c => c.pts).map(c => [c.p, c.pts])), say: q => plural(Math.round(q), 'spoonful') } });
  },
};
export default baby;
