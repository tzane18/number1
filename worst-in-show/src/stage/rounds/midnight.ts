import * as THREE from 'three';
import { CLOUD, DOT, REGINALD } from '../../content/cast';
import { clamp, damp, lerp, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import type { Prop } from '../world/kit';
import { cutShape, paint } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { blame, GOOSE, leaders, nasties, PIANO, rider, rivals, trapJelly, type Nasty } from './_final';
import { Balconies, bigHand, crown as makeCrown, CUCKOO, Dust, glove as makeGlove, NIGHT, Plate, slapHand, tower, Z, type Tower } from './_midnight_set';

/**
 * The Midnight Crown, a grand final. A clock face as tall as the screen, a balcony for everybody around the rim, and one golden hand that carries
 * whoever has the crown. One tap leaps for it. The wearer has the same button, and there it turns the hand round.
 * At the tenth stroke of midnight the crown rides alone and makes one last lap. Everybody has one leap, and the smallest error wins.
 *
 * Whether a leap was right is decided by the stamp of the phone and by where the hand really was on the screen at that moment (`past`), never by when the
 * message arrived. A leap takes 0.45 seconds and the crown changes heads after half a second, so there is time for every press that is still on its way.
 */
type St = 'seat' | 'fly' | 'hop' | 'hang' | 'slide' | 'gone' | 'pop' | 'hand' | 'toss' | 'wait' | 'ball' | 'heap' | 'out' | 'champ';
interface Dude {
  p: Player; u: Puppet; st: St; t: number; x: number; y: number; vx: number; vy: number; spin: number; vs: number; seat: number;
  /** seconds with the crown */ secs: number; /** when they leapt, in show milliseconds */ at: number; /** how far off, in seconds. Below nought is too early */ err: number; hit: boolean;
  from: [number, number]; to: [number, number]; back: number; misses: number; steals: number; turns: number[]; said: string; why: string; how: number; slot: number; plan: number; planned: boolean; tag: number; got: number; aim: number; staff: boolean;
}
interface Stop { kind: 'jelly' | 'piano'; a: number; o: THREE.Object3D | null; u: Puppet | null; r: Puppet | null; t: number; st: 'fall' | 'lie' | 'off'; n: Nasty; left: number; used: number; x: number; y: number; vx: number; vy: number; rope: THREE.Mesh | null }

const TAU = Math.PI * 2, CX = 60, wrap = (a: number) => a - TAU * Math.round(a / TAU);
const words = (n: number) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n);
/** the whole dial, or a part of it: a picture `h` units high around x, y */
const shot = (x: number, y: number, h: number) => ({ x, y, z: CX, lx: x, ly: y, lz: 0, fov: (Math.atan(h / 2 / CX) * 360) / Math.PI });

/** sizes, worked out behind the curtain: number of balconies, half the gap at the twelve, angle from one to the next, radius of the balconies, scale of a contestant, radius of the dial, of the seat on the hand and of the numbers */
let N = 8, GAP = 0.4, SP = 0.7, RB = 10.4, SC = 1.5, RD = 8.4, RT = 7.2, RN = 6.6;
let bal: Balconies, tow: Tower, plate: Plate, dust: Dust, hand: THREE.Group, crown: THREE.Group, glove: THREE.Group, slap: THREE.Group | null = null, fog: Prop[] = [], cuckoo: Puppet, judges: Puppet[] = [], angle: number[] = [], out: number[] = [], line: THREE.Mesh, hemi: THREE.HemisphereLight;

const midnight: Round = {
  id: 'midnight', final: true, name: 'The Midnight Crown', how: 'Leap for the crown. Wear it at midnight.', mood: 'nerve', thumb: 'btn', min: 2, max: 40, secs: 75, music: 'waltz', light: 'night',
  editions: [
    { id: 'slap', name: 'The Two Handed Midnight', note: 'A second hand slaps everybody who is in the air' },
    { id: 'back', name: 'The Backwards Midnight', note: 'The hand turns round by itself, again and again' },
    { id: 'fog', name: 'The Foggy Midnight', note: 'A cloud hides one third of the clock' },
  ],
  lines: {
    'midnight.title': [{ w: 'R', t: 'One crown. One clock. No sensible adults.' }, { w: 'R', t: 'The grand final. Kindly do not wind the clock.' }, { w: 'D', t: 'It is so high up, Reginald! Who approved this?' }, { w: 'R', t: 'The crown is real. The safety net is not.' }],
    'midnight.start': [{ w: 'R', t: 'It is almost midnight. Leap well.' }, { w: 'D', t: 'Here comes the crown! Wait for it! Wait for it!' }, { w: 'R', t: 'The crown is free. For the moment.' }],
    'midnight.steal': [{ w: 'R', t: 'The crown goes to {p}!' }, { w: 'R', t: '{p} has it!' }, { w: 'R', t: 'Stolen, quite beautifully, by {p}.' }, { w: 'D', t: 'New head! Same crown!' }, { w: 'R', t: 'Long live {p}. Briefly.' }],
    'midnight.miss': [{ w: 'R', t: 'A magnificent leap. Towards nothing.' }, { w: 'D', t: 'They looked right at me while they fell!' }, { w: 'R', t: 'Down the clock goes {p}.' }, { w: 'D', t: 'Every number on the way down! Hello, six!' }, { w: 'R', t: 'The clock was punctual. Not so {p}.' }],
    'midnight.turn': [{ w: 'D', t: 'They turned it round! Oh, that is wicked!' }, { w: 'R', t: 'Anticlockwise. In my day that was illegal.' }, { w: 'R', t: 'Time itself has been turned back by {p}.' }],
    'midnight.stroke': [{ w: 'R', t: 'The bell! It is striking twelve!' }, { w: 'D', t: 'It is striking! Hold on to your hat!' }, { w: 'R', t: 'Midnight. And nobody is in bed.' }],
    'midnight.last': [{ w: 'R', t: 'One last lap. One leap each. Breathe.' }, { w: 'D', t: 'Everybody gets one leap! Even you, sweetheart!' }, { w: 'R', t: 'The closest leap takes the crown.' }],
    'midnight.win': [{ w: 'R', t: 'The crown of midnight belongs to {p}!' }, { w: 'R', t: 'Ruler of all the clocks: {p}!' }, { w: 'R', t: 'Kindly kneel. It is {p}!' }],
    'midnight.extra': [{ w: 'R', t: 'Thirteen. We shall have that looked at.' }, { w: 'D', t: 'That was thirteen! It just loves the job!' }, { w: 'R', t: 'It has never done thirteen before.' }],
  },

  set(g) {
    const w = g.world, n = g.players.length, r = g.rng;
    N = Math.max(8, n); GAP = N > 16 ? 0.29 : 0.5; SP = (TAU - 2 * GAP) / (N - 1); const two = N > 22; RB = two ? 9.2 : 10.4; SC = two ? clamp((SP * 2 * RB) / 2.6, 0.9, 1.1) : clamp((SP * RB) / 2.42, 0.82, 1.8); RD = RB - 1.34 * SC; RT = RB - 2.12 * SC; RN = Math.min(6.7, RD - 1.6);
    angle = Array.from({ length: N }, (_, i) => GAP + SP * i); /* a real crowd lives on two floors, turn and turn about, so that everybody stays big enough */ out = angle.map((_, i) => (two && i % 2 ? RB + 2.18 * SC : RB)); fog = []; judges = []; slap = null;
    tow = tower(w, RD, RN); bal = new Balconies(w, angle.map((a, i) => ({ x: Math.sin(a) * out[i]!, y: Math.cos(a) * out[i]! })), SC); plate = new Plate(w, 8.8, 3.1);
    hand = bigHand(RT, SC * 1.05); w.add(hand, 0, 0, Z.hand); crown = makeCrown(); w.set.add(crown); glove = makeGlove(); glove.visible = false; glove.scale.setScalar(1.5); w.set.add(glove); w.film(hand, crown); dust = new Dust(w, r);
    line = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), paint('#fff3c4')); line.visible = false; w.set.add(line);
    cuckoo = w.extra(CUCKOO, '#ff7f1f'); cuckoo.scale = 1.5; cuckoo.visible = false;
    for (const [d, c, x] of [[REGINALD, '#24305e', 16.2], [DOT, '#f56fae', 19.7]] as const) { const u = w.extra(d, c); u.scale = 1.7; u.mood = 'idle'; u.face = -1; u.place(x, -9.4, 0.9); judges.push(u); }
    if (g.edition === 'slap') { slap = slapHand(RT - 0.4); w.add(slap, 0, 0, Z.slap); w.film(slap); }
    if (g.edition === 'fog') for (const [k, h] of [[-0.56, 4.9], [0, 5.7], [0.56, 5.1]] as const) { const c = w.prop(CLOUD, h, 0, 0, 5 + k * 0.2, { still: true }); c.mesh.userData.k = k; c.mesh.userData.h = h; c.mesh.castShadow = false; (c.mesh.material as THREE.MeshStandardMaterial).emissive = new THREE.Color('#5a5f9a'); fog.push(c); }
    w.light('night', { sky: NIGHT.sky, spread: 15 }); w.sun.intensity = 2.3; w.sun.color.set('#ffe9cc'); w.cam.far = 260; hemi = w.scene.children.find(o => (o as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight; hemi.intensity = 2.1; hemi.color.set('#f3ecff');
    w.look({ x: 0, y: -60, z: 34, lx: 0, ly: -55, lz: 0, fov: 42 }, 0);
  },

  async play(g) {
    const w = g.world, r = g.rng, n = g.players.length, back = g.edition === 'back', TALL = n > 22 ? 27.4 : 25.4, WHOLE = shot(0, 0, TALL);
    /** the whole evening on one page: how long the crown goes round, and how long its last lap takes */
    const MAIN = g.span(18, 37, 72), LAP = g.span(8, 9.5, 12), WIN = g.tough(0.2, 0.15, 0.11), AWAY = g.tough(2.5, 3, 3.6), SAFE = n > 16 ? 1.9 : 1.5;
    const ds: Dude[] = [], of = new Map<Player, Dude>(), owner: (Dude | null)[] = Array.from({ length: N }, () => null), doors = Array.from({ length: N }, () => 1), lit = Array.from({ length: N }, () => 0), bump = Array.from({ length: N }, () => 0);
    /** the hand: where it is, where it wants to go, how fast it turns, and the way it came */
    let th = 0, dir = 1, om = 0, past: { t: number; a: number; om: number; dir: number; jam: boolean }[] = [];
    let phase: 'open' | 'laps' | 'change' | 'last' | 'end' = 'open', clock = 0, head: Dude | null = null, fresh = 0, contest = 0, slow = 0, jam = 0, lastSay = -9, strokes = 0, loose = false, turnAt = 9, sa = Math.PI, lapAt = 0, endAt = 0, ballR = 0, pose = { x: 0, y: 0, s: 1, on: false }, nameAt = 0, dark = 0, skid = 0, champ: Dude | null = null, goldKey = '', stopped = false;
    let gold: Dude[] = []; const stops: Stop[] = [], geese: { u: Puppet; r: Puppet | null; t: number; x: number; y: number; side: number; st: 'in' | 'sit' | 'off' }[] = [], wob = tow.nums.map(() => 0);
    /** the words of the commentators stand in front of the balconies around the six, so nobody opens their mouth while the crown is on its way there */
    const sixFree = () => { const eta = ((((Math.PI - th) * dir) % TAU) + TAU) % TAU / cruise(); return phase !== 'laps' || (eta > 2.1 && eta < lapSecs() - 0.35); };
    const talk = (key: string, p?: Player, gap = 5) => { if (g.now - lastSay < gap || (gap > 0 && !sixFree())) return; lastSay = g.now; void g.say(key, p ? { p } : {}).catch(() => {}); };
    const sx = (i: number) => Math.sin(angle[i]!) * out[i]!, sy = (i: number) => Math.cos(angle[i]!) * out[i]! - 1.2 * SC, tipX = (a = th, q = RT) => Math.sin(a) * q, tipY = (a = th, q = RT) => Math.cos(a) * q, pan = (x: number) => clamp(x / 13, -1, 1);
    const lapSecs = () => lerp(7.2, 4.7, clamp(clock / (MAIN + 9))) * g.tough(1.2, 1, 0.86) * (n <= 4 ? 0.85 : 1), cruise = () => TAU / lapSecs();
    /** the last lap: where the crown is so many seconds after it set off, and when it passes a balcony */
    const RUN = 1.2, W2 = TAU / (LAP - RUN / 2), lapA = (t: number) => (t < 0 ? 0 : t < RUN ? (W2 * t * t) / (2 * RUN) : Math.min(TAU, W2 * (t - RUN / 2))), passAt = (i: number) => { const a = angle[i]!, ramp = (W2 * RUN) / 2; return a < ramp ? Math.sqrt((2 * RUN * a) / W2) : a / W2 + RUN / 2; };

    // ---------------------------------------------------------------- everybody finds a home
    const first = leaders(g), step = N / n, off = r.int(0, N - 1), order = r.shuffle(g.players);
    order.forEach((p, i) => {
      const seat = (Math.floor(i * step) + off) % N, u = w.puppet(p); u.scale = SC; u.place(sx(seat), sy(seat), 1.5); u.face = sx(seat) > 0 ? -1 : 1; const k = first.indexOf(p);
      const d: Dude = { p, u, st: 'seat', t: 0, x: u.x, y: u.y, vx: 0, vy: 0, spin: 0, vs: 0, seat, secs: k < 0 ? 0 : [3, 2, 1][k]!, at: 0, err: 0, hit: false, from: [0, 0], to: [0, 0], back: 0, misses: 0, steals: 0, turns: [], said: '', why: '', how: 0, slot: r.next(), plan: 0, planned: false, tag: 0, got: -9, aim: 0, staff: g.extra(p) };
      owner[seat] = d; ds.push(d); of.set(p, d);
    });
    g.pads(p => ({ k: 'btn', mode: 'tap', label: 'LEAP!', sub: 'Tap to find yourself', tone: p.c, note: 'Look at the clock' }));
    const LOOKS: Record<string, (d: Dude) => Record<string, unknown>> = {
      idle: d => ({ label: 'LEAP!', sub: 'Wait for the crown', tone: NIGHT.navy, lock: false, note: note(d) }), near: () => ({ label: 'LEAP!', sub: 'Here it comes!', tone: '#ffc61a' }), stuck: () => ({ label: 'LEAP!', sub: 'It is stuck! Now!', tone: '#ffc61a' }),
      ride: d => ({ label: 'TURN ROUND', sub: 'Run away from the leapers', tone: '#d8392f', lock: false, note: note(d) }), off: () => ({ label: 'WHOOPS', sub: 'You are coming back up', tone: '#6d6a88', lock: true }),
      done: () => ({ label: 'WELL LEAPT', sub: 'Now look up!', tone: '#6d6a88', lock: true }), cheer: () => ({ label: 'HOORAY!', sub: 'Tap to jump for joy', tone: '#23994a', lock: false }),
    };
    /** change the button only when there is something new to say */
    const tell = (d: Dude, key: string) => { if (d.said === key) return; const was = d.said; d.said = key; const u = LOOKS[key]!(d); if (u.lock === false && was !== 'off' && was !== 'done') delete u.lock; g.up(d.p, u); };
    const note = (d: Dude) => { const k = gold.indexOf(d), s = Math.floor(d.secs); return s < 1 ? 'Everybody gets one last leap at midnight' : `${s} second${s === 1 ? '' : 's'} with the crown${k === 0 ? '. The longest of all!' : k > 0 ? `. ${['', 'Second', 'Third'][k]} longest` : ''}`; };
    const shame = (d: Dude, how: number, why: string) => { if (how < d.how) return; d.how = how; d.why = why; g.moment(d.p, how); };
    const name = (d: Dude, secs = 1.8, text = d.p.name, size = 1) => { if (n <= 12 && text === d.p.name) return; w.tag(d.u, text, { c: d.p.c, secs, size }); };
    const own = () => { w.own = (u, s) => { const k = u === head?.u ? 0.62 : n > 22 ? 0.86 : 0.6, a = tipX(th, 1.7), b = tipY(th, 1.7); return phase === 'end' ? null : { ...shot(u.x * k + a, u.y * k + b, s.fov > 30 ? 25 : phase === 'last' ? 20 : n > 22 ? 14.5 : 17.5) }; }; };

    // in a crowd nobody wears a name all the time, so a phone that shows the show itself has an arrow over its own contestant. Only for the eyes: nothing reads it
    if (n > 12) {
      const arrow = new THREE.Group(), a = cutShape([-0.5, 0.75, 0, 0, 0.5, 0.75], 0.08, '#ffffff'), b = cutShape([-0.74, 0.89, 0, -0.22, 0.74, 0.89], 0.04, NIGHT.navy); b.position.z = -0.06; arrow.add(b, a); arrow.visible = false; a.castShadow = b.castShadow = false; w.set.add(arrow);
      w.paint(() => { const me = w.own && w.owner ? of.get(w.owner)?.u : undefined; arrow.visible = !!me?.visible; if (me) arrow.position.set(me.x, me.y + me.tall + (me === head?.u ? 1.6 : 0.35) * SC + Math.sin(g.now * 6) * 0.12, Z.ball + 1); });
    }

    // ---------------------------------------------------------------- leaping
    /** where the hand was at that moment, as far as anybody could see */
    const then = (t: number) => { let i = past.length - 1; while (i > 0 && past[i]!.t > t) i--; const a = past[i], b = past[i + 1]; if (!a) return { t, a: th, om, dir, jam: jam > 0 }; const k = b ? clamp((t - a.t) / Math.max(1, b.t - a.t)) : 0; return { t, a: b ? lerp(a.a, b.a, k) : a.a, om: a.om, dir: a.dir, jam: a.jam }; };
    const go = (d: Dude, t: number) => { d.at = t; d.t = clamp((g.ms - t) / 1000, 0, 0.3); d.from = [d.x, d.y]; d.planned = false; doors[d.seat] = 1; d.u.punch(0.4); g.play('jump', { vol: n > 12 ? 0.3 : 0.55, pan: pan(d.x), rate: 1.2 - (d.p.body.heft - 1) }); w.bits.burst('puff', d.x, d.y, 2, 3, { speed: 1.6 }); };
    const leap = (d: Dude, t: number) => {
      const h = then(t), a = angle[d.seat]!, gapA = wrap(a - h.a) * h.dir, sp = Math.max(Math.abs(h.om), cruise() * 0.7), win = g.kind(d.p, WIN, WIN * 1.5) * (clock < 9 ? 1.5 : 1) * (0.9 + 0.1 * d.p.body.grip);
      d.err = h.jam ? 0.001 * Math.max(0, 2 - jam) : -gapA / sp; d.hit = h.jam ? Math.abs(gapA) < SP * 1.6 : Math.abs(gapA) < win * sp; go(d, t);
      const sparkle = !!head && t < fresh * 1000 - 40;
      if (d.hit && !sparkle) { d.st = 'fly'; d.aim = 0; if (!contest) contest = Math.max(t + 500, g.ms + 70); return; }
      if (d.hit) { d.st = 'fly'; d.aim = 1; return; }
      // the proud leap into nothing: out to where the crown is not, one beat looking at the audience, and then down
      d.st = 'hop'; const q = RT * r.range(0.94, 1.02); d.to = [tipX(a, q), tipY(a, q) - 1.1 * SC]; d.misses++; d.back = AWAY * (0.9 + 0.1 * d.p.body.drag) * g.kind(d.p, 1, 0.75);
      const secs = Math.abs(d.err), far = Math.abs(gapA) > 1.6; g.fx(d.p, { m: far ? 'TOO EARLY!' : d.err < 0 ? 'TOO EARLY!' : 'TOO LATE!', sub: far ? 'The crown is over there' : `By ${Math.max(1, Math.round(secs * 100))} hundredths`, v: [30, 60, 120], s: 'no', ms: 1300 }); tell(d, 'off');
    };
    g.onInput = (p, i) => {
      const d = of.get(p); if (!d || !i.n) return; const t = i.t ?? g.ms;
      if (phase === 'open' || phase === 'end') { d.u.punch(0.45); if (d.st === 'seat') bump[d.seat] = 1; if (phase === 'open' && n > 12) w.tag(d.u, p.name, { c: p.c, secs: 1.1 }); return; }
      if (phase === 'laps') {
        if (d.st === 'seat') leap(d, t);
        else if (d === head && g.now - d.got > 0.6 && t > d.got * 1000 + 400) turn(d);
        return;
      }
      if (phase === 'last' && d.st === 'seat' && d.at === 0 && !d.staff) {
        const e = (t - lapAt) / 1000 - passAt(d.seat);
        // nobody wastes the only leap on a nervous thumb
        if (e < -1.1) { d.u.punch(-0.35); g.fx(p, { m: 'NOT YET!', sub: 'Wait until the crown is here', v: [40], ms: 700 }); return; }
        if (e > 1.3) return;
        d.err = e * g.kind(p, 1, 0.65); go(d, t); d.st = 'wait'; const a = angle[d.seat]!; d.to = [tipX(a, RT), tipY(a, RT) - 1.1 * SC]; tell(d, 'done'); g.fx(p, { v: [40, 30, 90], s: 'whoosh', m: 'WHEEE!', ms: 700 });
      }
    };
    const turn = (d: Dude) => {
      if (jam > 0) { g.fx(d.p, { m: 'STUCK!', v: [40, 40, 40], ms: 600 }); return; }
      d.turns = d.turns.filter(t => g.now - t < 6); if (d.turns.length && g.now - d.turns[d.turns.length - 1]! < 0.6) return;
      if (d.turns.length >= 3) { g.play('squeak', { rate: 0.8 }); g.play('creak', { vol: 0.5 }); hand.userData.jig = 0.4; g.fx(d.p, { m: 'CREAK!', sub: 'The hand needs a moment', v: [40, 40, 40], ms: 800 }); return; }
      d.turns.push(g.now); dir = -dir; skid = 0.35; g.play('squeak', { rate: 0.6, vol: 0.9, pan: pan(d.x) }); g.play('whoosh', { rate: 0.8, vol: 0.6 }); w.shake(0.12); d.u.punch(-0.4); d.u.jolt(-0.3 * dir); g.fx(d.p, { v: [30, 20, 70], ms: 300 }); if (ds.some(q => q.st === 'hop' || q.st === 'hang')) { g.play('laugh', { vol: 0.45, delay: 0.2 }); talk('midnight.turn', d.p, 6); }
    };
    const seat = (d: Dude, i: number) => { d.seat = i; owner[i] = d; };
    /** off the hand and through the air into somebody's balcony */
    const toss = (d: Dude, i: number, secs = 0.85) => { seat(d, i); d.st = 'toss'; d.t = 0; d.back = secs; d.from = [d.x, d.y]; w.tag(d.u, d.p.name, { c: d.p.c, secs: n > 12 ? 1.6 : undefined }); d.vs = (sx(i) > d.x ? -1 : 1) * TAU * (secs > 1 ? 2 : 1); doors[i] = 1; tell(d, 'off'); };
    const bounce = (d: Dude, m: string, sub: string) => { d.st = 'slide'; d.t = 0; d.vx = (d.x > 0 ? -1 : 1) * r.range(2, 6); d.vy = r.range(4, 8); d.vs = r.range(6, 11) * (r.chance(0.5) ? 1 : -1); d.misses++; d.back = AWAY; g.play('boing', { pan: pan(d.x), rate: 1.1 }); w.bits.burst('star', d.x, d.y + 1, Z.ball, 6, { speed: 5 }); d.u.punch(-0.5); g.fx(d.p, { m, sub, v: [80, 40, 60], s: 'hurt', ms: 1100 }); tell(d, 'off'); shame(d, 1.5, 'Bounced clean off the crown'); };
    const settle = () => {
      contest = 0; const l = ds.filter(d => d.st === 'fly' && d.aim === 0).sort((a, b) => Math.abs(a.err) - Math.abs(b.err) || a.at - b.at), d = l.shift(); if (!d) return;
      const old = head, home = d.seat; head = d; owner[home] = null; d.st = 'hand'; d.steals++; d.got = g.now; d.turns = []; fresh = g.now + SAFE * (0.85 + 0.15 * d.p.body.grip); d.spin = 0; loose = false;
      if (old) { if (g.now - old.got < 2.6) shame(old, 2.2, `Wore the crown for ${words(Math.max(1, Math.round(g.now - old.got)))} seconds, and then did not`); toss(old, home); g.fx(old.p, { m: 'ROBBED!', sub: `By ${d.p.name}`, v: [120, 50, 60], s: 'hurt', ms: 1400 }); }
      for (const q of l) bounce(q, 'ELBOWED!', `${d.p.name} was closer`);
      g.hit({ x: d.x, y: d.y, z: Z.leap, tall: 2 }, 2, d.p.c); g.play('chime', { rate: 1.2 }); g.play('ding', { delay: 0.08 }); g.play(old ? 'gasp' : 'cheer', { vol: 0.5 }); d.u.punch(0.6); d.p.spot++; w.untag(d.u); tell(d, 'ride'); g.fx(d.p, { m: 'YOU HAVE IT!', sub: 'Tap to turn the hand round', f: '#ffc61a', v: [60, 40, 120], s: 'win', ms: 1500 }); nameAt = 0; bump[home] = 1; talk('midnight.steal', d.p, 5.5);
    };

    // ---------------------------------------------------------------- traps: all three attack the hand
    const list = nasties(g, 6, MAIN - 3, g.span(4.5, 6, 6));
    const spring = (t: Nasty) => {
      if (t.what === 'goose') { const u = w.extra(GOOSE, '#ff7f1f'), side = tipX() > 0 ? 1 : -1; u.scale = SC * 1.15; u.mood = 'flail'; u.face = -side; u.place(side * 24, 6, Z.ball); const q = { u, r: t.by ? rider(g, t.by, SC * 0.6) : null, t: 0, x: u.x, y: u.y, side, st: 'in' as const }; geese.push(q); blame(g, t, u, 1.25); g.hud.toast(t.label, t.by?.c ?? '#24305e', 2.6); for (const k of [0, 0.45]) g.play('horn', { rate: 1.5 + k, vol: 0.7, delay: k, pan: side * 0.8 }); return; }
      // somewhere the hand will come past in a good second and a half
      const ahead = th + dir * Math.max(1.5, cruise() * (t.what === 'piano' ? 2.9 : 2.3)), i = angle.reduce((b, a, k) => (Math.abs(wrap(a - ahead)) < Math.abs(wrap(angle[b]! - ahead)) ? k : b), 0), wide = (2.0 * SC) / RT, a = t.what === 'piano' ? angle[i]! + dir * wide : ahead;
      const s: Stop = { kind: t.what, a, o: null, u: null, r: t.by ? rider(g, t.by, SC * 0.62) : null, t: 0, st: 'fall', n: t, left: t.what === 'jelly' ? 9 : 7, used: 0, x: tipX(a, RT), y: 15, vx: 0, vy: 0, rope: null };
      if (t.what === 'jelly') { s.o = trapJelly(t.by?.name ?? 'mistake'); s.o.scale.setScalar(SC * 0.92); w.set.add(s.o); w.film(s.o); s.y = tipY(a) + 13; blame(g, t); g.play('whistle', { rate: 0.8, vol: 0.5 }); }
      else { s.u = w.extra(PIANO, '#c0392b'); s.u.scale = SC * 1.35; s.u.mood = 'float'; s.u.place(s.x, 14, Z.leap); s.rope = line; line.visible = true; blame(g, t, s.r ?? s.u, 1.45); g.hud.toast(t.label, t.by?.c ?? '#24305e', 2.6); g.play('creak'); g.play('creak', { delay: 0.6 }); g.play('creak', { delay: 1.1, rate: 1.2 }); }
      stops.push(s);
    };
    const near = (i: number) => Math.abs(wrap(angle[i]! - th)) < SP * 1.6;
    const traps = (dt: number) => {
      /* somebody may say whose idea it was, so this too waits until the six is free, but not for long */ while (list.length && clock > list[0]!.at && phase === 'laps' && (sixFree() || clock > list[0]!.at + 1.8)) spring(list.shift()!);
      for (const q of [...geese]) {
        q.t += dt; const u = q.u, k = clamp(q.t / 1.35), tx = tipX(th, RT * 0.56), ty = tipY(th, RT * 0.56) - 0.6 * SC;
        if (q.st === 'in') { q.x = lerp(q.side * 23, tx, smooth(k)); q.y = lerp(7, ty, k) + Math.sin(k * Math.PI) * 2.5; u.vx = -q.side * 8; if (k >= 1) { q.st = 'sit'; q.t = 0; u.mood = 'sit'; u.punch(-0.6); hand.userData.jig = 0.4; slow = g.now + 3; g.play('horn', { rate: 1.3 }); g.play('thud'); g.play('laugh', { delay: 0.3, vol: 0.5 }); w.bits.burst('feather', q.x, q.y + 1, Z.ball, 12, { colours: ['#ffffff', '#f4f0e6'], speed: 4 }); w.shake(0.2); } }
        else if (q.st === 'sit') { q.x = tx; q.y = ty; u.vx = 0; if (r.chance(dt * 1.5)) { u.punch(0.35); g.play('horn', { rate: r.range(1.3, 1.8), vol: 0.35, pan: pan(q.x) }); } if (q.t > 3 || phase !== 'laps') { q.st = 'off'; q.t = 0; u.mood = 'flail'; g.play('horn', { rate: 1.8 }); } }
        else { q.x += -q.side * 13 * dt; q.y += 6 * dt; u.vx = -q.side * 10; if (q.t > 2.4) { w.removePuppet(u); if (q.r) w.removePuppet(q.r); geese.splice(geese.indexOf(q), 1); continue; } }
        u.x = q.x; u.y = q.y; u.z = Z.ball + 0.4; if (q.r) { q.r.x = q.x; q.r.y = q.y + 1.5 * SC; q.r.z = Z.ball + 0.7; }
      }
      for (const s of [...stops]) {
        s.t += dt; const tx = tipX(s.a), ty = tipY(s.a) - (s.kind === 'piano' ? 1.1 : 0.9) * SC;
        if (s.st === 'fall') {
          if (s.kind === 'piano') { if (s.t < 1.5) { s.y = Math.max(ty + 4.5, 10.2 - SC) - smooth(clamp(s.t * 2)) * 0.6 + (1 - smooth(clamp(s.t * 3))) * 5; s.u!.spin = Math.sin(s.t * 8) * 0.12; line.position.set(s.x, s.y + 11 + 2.5 * SC, Z.leap - 0.1); line.scale.y = 22; } else { if (line.visible) { line.visible = false; g.play('crack'); g.play('whistle', { rate: 0.9 }); } s.vy -= 70 * dt; s.y += s.vy * dt; s.u!.mood = 'flail'; } }
          else { s.vy = -clamp(s.t * 26, 6, 26); s.y += s.vy * dt; }
          s.x = tx; if (s.y <= ty) { s.y = ty; s.vy = 0; s.st = 'lie'; s.t = 0; w.shake(s.kind === 'piano' ? 0.5 : 0.2); if (s.kind === 'piano') { g.play('crash'); for (let i = 0; i < 4; i++) g.sound.ladder(r.int(0, 12), 0.5); w.bits.burst('note', s.x, s.y + 1, Z.ball, 10, { up: 6 }); s.u!.punch(-0.7); s.u!.spin = 0.12 * dir; s.u!.mood = 'dizzy'; } else { g.play('splat', { vol: 0.7 }); g.play('boing', { rate: 0.7 }); } }
        } else if (s.st === 'lie') {
          s.left -= dt; const gapA = wrap(s.a - th) * dir, wide = (1.95 * SC) / RT, was = wrap(s.a - (th - om * dt)) * dir;
          if (phase === 'laps' && s.used <= 0 && jam <= 0 && skid <= 0 && gapA < wide && gapA > -0.12 && was > gapA) {
            if (s.kind === 'jelly') { dir = -dir; om = -om * 1.15; s.used = 0.9; s.left -= 3; s.o!.userData.wob = 1; g.play('boing', { rate: 0.75 }); g.play('boing', { rate: 1.1, delay: 0.12 }); w.shake(0.3); head?.u.punch(-0.6); head?.u.jolt(0.4 * dir); w.bits.burst('drop', s.x, s.y + 1, Z.ball, 14, { colours: ['#d31b8f', '#ff7ac8'], speed: 6 }); g.play('laugh', { vol: 0.4, delay: 0.25 }); }
            else { jam = 2; om = 0; s.used = 99; g.play('crash', { rate: 1.2 }); g.play('gasp', { delay: 0.15 }); w.shake(0.55); w.bits.burst('bang', (s.x + tipX()) / 2, s.y + 1.4, Z.ball, 6, { speed: 5 }); hand.userData.jig = 0.5; head?.u.punch(-0.6); g.play('rattle', { vol: 0.5, delay: 0.4 }); }
          }
          if (s.used > 0 && s.kind === 'jelly') s.used -= dt;
          if (s.kind === 'piano' && s.used && jam <= 0) s.left = 0; if (s.left <= 0 || phase !== 'laps') { s.st = 'off'; s.t = 0; s.vy = 7; s.vx = s.x > 0 ? -3 : 3; g.play(s.kind === 'piano' ? 'creak' : 'squeak'); }
        } else { s.vy -= 26 * dt; s.x += s.vx * dt; s.y += s.vy * dt; if (s.u) s.u.spin += dt * 5; if (s.y < -20) { if (s.u) w.removePuppet(s.u); if (s.r) w.removePuppet(s.r); if (s.o) s.o.visible = false; if (s.kind === 'piano') { g.play('crash', { vol: 0.35, rate: 0.7 }); for (const k of [0, 3, 6]) g.sound.ladder(k, 0.2); } stops.splice(stops.indexOf(s), 1); continue; } }
        if (s.u) { s.u.x = s.x; s.u.y = s.y; s.u.z = Z.leap + 0.2; } if (s.o) { s.o.position.set(s.x, s.y + 0.8 * SC, Z.leap); const b = s.o.getObjectByName('wob') ?? s.o.children[0]!; const v = s.o.userData as { wob?: number }; v.wob = Math.max(0, (v.wob ?? 0) - dt); b.rotation.z = Math.sin(s.t * 13) * (0.05 + v.wob * 0.3); s.o.rotation.z = s.st === 'off' ? s.t * 4 : 0; } if (s.r) { s.r.x = s.x; s.r.y = s.y + (s.kind === 'piano' ? 2.6 : 2.4) * SC; s.r.z = Z.leap + 0.6; }
      }
    };

    // ---------------------------------------------------------------- one step of everybody and everything
    const slide = (d: Dude, dt: number, stay = false) => {
      d.vy -= lerp(5, 27, clamp(d.t / 0.7)) * dt; d.vx *= 1 - 0.35 * dt; d.x += d.vx * dt; d.y += d.vy * dt; const cy = d.y + 1.05 * SC, q = 0.75 * SC;
      for (const [i, m] of tow.numAt.entries()) { const dx = d.x - m.x, dy = cy - m.y, l = Math.hypot(dx, dy), R = m.r * 0.72 + q * 0.62; if (l < R && l > 0.01 && d.vy < 2) { const nx = dx / l, ny = dy / l, v = d.vx * nx + d.vy * ny; if (v < -1) { d.vx -= 1.55 * v * nx; d.vy -= 1.55 * v * ny; if (Math.abs(nx) < 0.25) d.vx += (d.x > m.x ? 1 : -1) * 2.5; d.vs = -d.vx * 1.8; d.u.punch(-0.35); wob[i] = 1; g.sound.ladder(12 - i, 0.35); g.play('thud', { vol: 0.35, pan: pan(d.x) }); w.bits.burst('star', d.x, cy, Z.leap, 2, { speed: 3 }); } } }
      const l = Math.hypot(d.x, cy), R = RD - q; if (l > R) { const nx = d.x / l, ny = cy / l, v = d.vx * nx + d.vy * ny; d.x = nx * R; d.y = ny * R - 1.05 * SC; if (v > 0) { d.vx -= 1.25 * v * nx; d.vy -= 1.25 * v * ny; } d.vs = damp(d.vs, -d.vx * 1.3, 5, dt); }
      d.spin += d.vs * dt; return !stay && d.y + 1.05 * SC < -(RD - 1.9 * SC) && Math.abs(d.x) < 1.6 * SC;
    };
    const move = (d: Dude, dt: number) => {
      d.t += dt; const u = d.u; let z = 1.5, mood: Puppet['mood'] = 'idle';
      if (d.st === 'seat') { d.x = sx(d.seat); d.y = sy(d.seat); d.vx = d.vy = d.spin = 0; mood = lit[d.seat]! > 0.4 ? 'brace' : phase === 'end' ? 'cheer' : 'idle'; u.face = tipX() > d.x ? 1 : -1; }
      else if (d.st === 'fly') { const k = clamp(d.t / 0.45), e = smooth(k), y = tipY() - 1.1 * SC; d.vx = (tipX() - d.x) * 4; d.vy = 4 * (1 - k); d.x = lerp(d.from[0], tipX(), e); d.y = lerp(d.from[1], y, e) + Math.sin(k * Math.PI) * 1.3; z = Z.leap; mood = 'air'; u.face = d.vx > 0 ? 1 : -1; if (d.aim === 1 && k >= 1) bounce(d, 'TOO SPARKLY!', 'A new crown cannot be stolen yet'); }
      else if (d.st === 'hop') { const k = clamp(d.t / 0.36), e = 1 - (1 - k) ** 2; d.x = lerp(d.from[0], d.to[0], e); d.y = lerp(d.from[1], d.to[1], e) + Math.sin(k * Math.PI * 0.8) * 0.9; d.vx = (d.to[0] - d.from[0]) * 2 * (1 - k); d.vy = 5 * (1 - k); z = Z.leap; mood = 'air'; if (k >= 1) { d.st = 'hang'; d.t = 0; u.turn = 0; } }
      else if (d.st === 'hang') { // one beat, looking at the audience
        d.vx = d.vy = 0; z = Z.leap; mood = d.t < 0.42 ? 'freeze' : 'flail'; d.y += Math.sin(d.t * 30) * 0.004; if (d.t - dt < 0.02) { g.play('squeak', { rate: 1.6, vol: 0.4, pan: pan(d.x) }); w.tag(u, r.pick(d.err < 0 ? ['Too early!', 'Oh.', 'Ah.', 'Hmm.', 'Too early!'] : ['Too late!', 'Oh.', 'Wait!', 'Too late!']), { c: d.p.c, secs: 1, size: 1.1 }); const far = Math.min(3, Math.abs(d.err)); shame(d, 1 + far * 0.4 + d.misses * 0.3, d.misses > 2 ? `Leapt at the crown ${words(d.misses)} times. Caught the floor` : far > 1 ? `Leapt ${far.toFixed(1)} seconds before the crown got there` : `Missed the crown by ${Math.max(1, Math.round(far * 100))} hundredths of a second`); }
        if (d.t > 0.62) { d.st = 'slide'; d.t = 0; d.vx = r.range(-1.6, 1.6) - Math.sign(d.x) * 0.6; d.vy = 0; d.vs = r.range(-2, 2); g.play('slide', { vol: 0.55, pan: pan(d.x), rate: r.range(0.85, 1.15) }); if (n > 12) name(d, 1.6); talk('midnight.miss', d.p, 7); }
      }
      else if (d.st === 'slide') { mood = 'flail'; z = d.t < 0.2 ? Z.leap : Z.body; if (slide(d, dt) || d.t > 2.6) { d.st = 'gone'; w.bits.burst('puff', d.x, d.y + 0.5, Z.leap, 5); g.play('pop', { rate: 0.7, vol: 0.5 }); wob[5] = 1; } }
      else if (d.st === 'gone') { u.visible = false; if (d.staff && phase !== 'laps') d.st = 'out'; else if ((phase !== 'laps' || g.ms - d.at > d.back * 1000) && d.t > 0.15) { d.st = 'pop'; d.t = 0; doors[d.seat] = 1; d.from = [sx(d.seat), sy(d.seat)]; d.x = d.from[0]; d.y = d.from[1]; d.spin = 0; u.place(d.x, d.y, 1.4); g.play('whistle', { rate: 1.5, vol: 0.3 }); g.play('ding', { rate: 1.5, vol: 0.5, pan: pan(d.x) }); if (n <= 12) w.tag(u, d.p.name, { c: d.p.c }); g.fx(d.p, { m: 'CUCKOO!', sub: 'Back on your balcony', s: 'pop', v: [40, 30, 40], ms: 800 }); tell(d, 'idle'); bump[d.seat] = 1; } }
      else if (d.st === 'pop') { u.visible = true; const k = clamp(d.t / 0.5); d.x = sx(d.seat); d.y = sy(d.seat) + Math.sin(k * Math.PI) * 0.8; z = 1.5 + Math.sin(k * Math.PI) * 3; mood = 'cheer'; if (k >= 1) d.st = 'seat'; }
      else if (d.st === 'toss') { const k = clamp(d.t / d.back), e = smooth(k); d.x = lerp(d.from[0], sx(d.seat), e); d.y = lerp(d.from[1], sy(d.seat), e) + Math.sin(k * Math.PI) * 2.2; d.spin = d.vs * e; d.vx = (sx(d.seat) - d.from[0]); d.vy = 3; z = Z.leap + 0.3; mood = 'flail'; if (k >= 1) { d.st = 'seat'; d.spin = 0; u.punch(-0.5); g.play('thud', { vol: 0.5, pan: pan(d.x) }); bump[d.seat] = 1; if (phase !== 'last' && phase !== 'end') tell(d, 'idle'); } }
      else if (d.st === 'hand') { const x = tipX(); d.vx = (x - d.x) / Math.max(dt, 1e-3); d.x = x; d.y = tipY() - 1.15 * SC; d.vy = 0; d.spin = clamp(-d.vx * 0.012, -0.22, 0.22) + (skid > 0 ? Math.sin(g.now * 50) * 0.1 : 0); z = Z.rider; mood = g.now - d.got < 1.3 ? 'cheer' : skid > 0 || jam > 0 ? 'flail' : 'dance'; u.face = d.vx > 0 ? 1 : -1; if (phase === 'laps') d.secs += dt; }
      else if (d.st === 'wait') { // out there in slow motion, until the ball comes past
        const k = clamp(d.t / 0.5), e = 1 - (1 - k) ** 2, a = angle[d.seat]!, here = lapA((g.ms - lapAt) / 1000) >= a - 0.02; z = Z.leap; mood = k < 1 ? 'air' : 'freeze';
        const tx = here ? tipX() : d.to[0], ty = here ? tipY() - 1.1 * SC : d.to[1]; if (here) { d.x = damp(d.x, tx, 9, dt); d.y = damp(d.y, ty, 9, dt); d.spin += dt * 9; if (Math.hypot(d.x - tx, d.y - ty) < 1.2) { d.st = 'ball'; d.t = 0; d.slot = ds.filter(q => q.st === 'ball').length - 1; g.play('thud', { vol: 0.5, pan: pan(d.x) }); g.play(r.pick(['squeak', 'boing', 'pop'] as const), { vol: 0.4 }); w.bits.burst('puff', d.x, d.y + 1, Z.ball + 1, 6, { speed: 4 }); w.bits.burst('star', d.x, d.y + 1, Z.ball + 1, 4, { speed: 6 }); w.untag(u); } }
        else { d.x = lerp(d.from[0], d.to[0], e); d.y = lerp(d.from[1], d.to[1], e) + Math.sin(k * Math.PI * 0.8) * 0.9; }
      }
      else if (d.st === 'ball') { const q = d.slot * 2.4 + g.now * (stopped ? 0 : 1.7), R = Math.max(0.3, ballR - SC * (d.slot % 3 === 0 ? 1.15 : 0.8)); d.x = damp(d.x, pose.x + Math.cos(q) * R, 14, dt); d.y = damp(d.y, pose.y + Math.sin(q) * R - 0.9 * SC, 14, dt); /* head first: only the shoes stick out, so nobody knows who is still in there */ d.spin = stopped ? d.spin : q + Math.PI / 2; z = Z.ball - 0.4 - (d.slot % 7) * 0.02; mood = 'flail'; }
      else if (d.st === 'heap') { mood = d.t > 1.6 ? 'dizzy' : 'flail'; z = Z.body + 1.6 + d.slot * 0.03; if (d.t < 4) { slide(d, dt, true); for (const q of ds) if (q !== d && q.st === 'heap') { const dx = d.x - q.x, dy = d.y - q.y, l = Math.hypot(dx, dy), m = 1.15 * SC; if (l < m && l > 0.01) { d.x += (dx / l) * (m - l) * 0.3; d.y += (dy / l) * (m - l) * 0.3; } } if (d.t > 1.6) { d.vs *= 0.9; d.vx *= 0.96; } } }
      else if (d.st === 'out') { u.visible = false; return; }
      else if (d.st === 'champ') { z = Z.ball + 1.4; mood = 'cheer'; }
      u.x = d.x; u.y = d.y; u.z = z; u.vx = clamp(d.vx, -14, 14); u.vy = clamp(d.vy, -14, 14); u.spin = d.spin; u.mood = mood;
      if (d.st === 'hand') u.scale = damp(u.scale, SC * 1.08, 8, dt); else if (d.st !== 'champ') u.scale = d.st === 'hop' || d.st === 'hang' ? damp(u.scale, SC * (n > 12 ? 1.5 : 1.25), 9, dt) : damp(u.scale, SC, 9, dt);
    };
    g.during(dt => {
      const now = g.now; if (phase === 'laps') clock += dt;
      // ---- the hand
      jam -= dt; skid -= dt;
      if (phase === 'laps') {
        if (back && clock > turnAt) { turnAt += 7; if (jam <= 0) { dir = -dir; skid = 0.35; g.play('squeak', { rate: 0.55 }); g.play('ding', { rate: 0.8 }); w.shake(0.2); } } else if (back && clock > turnAt - 1.2 && clock - dt <= turnAt - 1.2) { hand.userData.jig = 1.2; g.play('rattle', { vol: 0.8 }); }
        const want = jam > 0 ? 0 : dir * cruise() * (now < slow ? 0.4 : 1), rate = (2 * cruise()) / 0.35; om += clamp(want - om, -rate * dt, rate * dt); if (jam > 0) om = 0; th += om * dt;
      } else if (phase === 'last') th = lapA((g.ms - lapAt) / 1000);
      past.push({ t: g.ms, a: th, om, dir, jam: jam > 0 }); if (past.length > 80) past.shift();
      if (contest && (g.ms >= contest)) settle();
      traps(dt);
      // ---- the second hand of a return visit, and the fog
      if (slap) { if (phase === 'laps') { sa -= dt * cruise() * 0.8; for (const d of ds) if ((d.st === 'hop' || d.st === 'hang' || (d.st === 'fly' && d.t > 0.12)) && Math.abs(wrap(Math.atan2(d.x, d.y + 1.1 * SC) - sa)) < 0.17) { const f = d.st === 'fly'; if (!f) { d.st = 'slide'; d.t = 0.3; d.vx = -Math.cos(sa) * 15; d.vy = Math.sin(sa) * 15; d.vs = 14; } else { bounce(d, 'SLAPPED!', 'By the other hand'); d.vx = -Math.cos(sa) * 14; d.vy = Math.sin(sa) * 14; } g.play('stamp', { rate: 1.3 }); g.play('clap', { rate: 0.8 }); w.bits.burst('bang', d.x, d.y + 1, Z.ball, 4, { speed: 4 }); shame(d, 2.6, 'Slapped across the face by a clock'); } } else sa = damp(sa, Math.PI, 2, dt); slap.rotation.z = -sa; }
      if (fog.length) { const fa = clock * 0.34 + 0.6, out = phase === 'laps' && clock < MAIN + 6 ? clamp(clock - 3) : 0; fog.forEach(c => { const a = fa + (c.mesh.userData.k as number); /* over the balconies and never over the name in the middle */ const q = RT + 2.1 * SC; c.mesh.position.x = tipX(a, q) + (1 - smooth(out)) * 40; c.mesh.position.y = tipY(a, q) - (c.mesh.userData.h as number) * 0.5; c.mesh.visible = out > 0; }); }
      // ---- people
      if (phase === 'last') { const k = ds.filter(d => d.st === 'ball').length; ballR = damp(ballR, k ? Math.min(4.2, 1.35 * SC + 0.42 * Math.sqrt(k)) : 0, 5, dt); }
      pose.x = tipX(); pose.y = tipY();
      for (const d of ds) move(d, dt);
      // ---- lights: half a second before the crown can be had
      const sp = Math.max(Math.abs(om), 0.01), soon = N > 16 ? 0.5 : 0.6; for (let i = 0; i < N; i++) {
        const d = owner[i]; let on = false; if (phase === 'laps' && d?.st === 'seat') { const eta = (wrap(angle[i]! - th) * dir) / sp; on = jam > 0 ? near(i) : eta < soon && eta > -WIN && (!head || now + eta > fresh - 0.05) && Math.abs(skid) < 9; if (skid > 0) on = false; tell(d, on ? (jam > 0 ? 'stuck' : 'near') : 'idle'); }
        else if (phase === 'last' && d?.st === 'seat' && !d.at) { const e = (g.ms - lapAt) / 1000 - passAt(i); on = e > -0.6 && e < 0.3; tell(d, on ? 'near' : e > 1.3 ? 'done' : 'idle'); }
        lit[i] = on ? Math.min(1, lit[i]! + dt * 12) : Math.max(0, lit[i]! - dt * 5); bump[i] = Math.max(0, bump[i]! - dt * 3); const home = !!d && (d.st === 'seat' || d.st === 'pop' || d.st === 'toss' || d.st === 'champ'); doors[i] = damp(doors[i]!, home ? 1 : 0, home ? 16 : 5, dt);
        bal.put(i, d ? d.p.c : '#6f63ad', doors[i]!, lit[i]!, !!d && gold.includes(d), bump[i]! + lit[i]! * 0.5);
      }
      bal.commit();
      // ---- the three who wore it longest live behind gold
      if (phase === 'open' || phase === 'laps') { gold = ds.filter(d => d.secs > 0 && !d.staff).sort((a, b) => b.secs - a.secs || a.seat - b.seat).slice(0, 3); const key = gold.map(d => d.p.slot).join(); if (key !== goldKey) { for (const d of gold) if (!goldKey.split(',').includes(String(d.p.slot)) && phase === 'laps') { if (d.st !== 'seat') g.later(0.1, () => { if (d.st === 'hand') g.up(d.p, { note: note(d) }); }); } goldKey = key; } }
      if (phase === 'laps' && now > nameAt) { nameAt = now + 1; if (head) { const s = Math.floor(head.secs); plate.say(head.p.name, s < 2 ? 'has the crown!' : `${s} seconds`, head.p.c); } }
      // ---- scenery that follows the game
      const jig = Math.max(0, ((hand.userData.jig as number) ?? 0) - dt); hand.userData.jig = jig; hand.rotation.z = -th + (jig > 0 ? Math.sin(now * 60) * 0.025 : 0);
      const left = phase === 'open' ? 1 : phase === 'laps' ? clamp(1 - clock / (MAIN + 9)) : 0, ma = -left * 1.9; tow.minute.rotation.z = -ma; tow.wedge.geometry.setDrawRange(0, Math.floor((left * 1.9 * 120) / TAU) * 6); tow.wedge.visible = left > 0;
      tow.nums.forEach((o, i) => { wob[i] = Math.max(0, wob[i]! - dt * 1.6); o.rotation.z = Math.sin(now * 24) * wob[i]! * 0.35; o.scale.setScalar(1 + wob[i]! * 0.18 + (i < strokes ? 0.08 : 0)); });
      tow.dial.emissiveIntensity = damp(tow.dial.emissiveIntensity, dark ? 0.1 : 0.42, 3, dt); w.sun.intensity = damp(w.sun.intensity, dark ? 1.5 : 2.3, 3, dt); hemi.intensity = damp(hemi.intensity, dark ? 1.15 : 2.1, 3, dt); dust.put(pose.x, pose.y, ballR, stopped ? 0 : dt);
      if (head && now < fresh && r.chance(dt * 26)) w.bits.burst('spark', head.x + r.range(-1, 1) * SC, head.y + r.range(0, 2.6) * SC, Z.ball, 1, { colours: ['#ffffff', '#fff3a0', '#ffc61a'], speed: 1.5, up: 1, size: 0.42, gravity: 0, life: 0.7 });
      // ---- the crown
      if (!champ) { const s = SC * 0.72; if (head && !loose) { crown.position.set(head.u.x - Math.sin(head.spin) * 2 * SC, head.u.y + head.u.tall * 0.95, Z.rider + 0.1); crown.rotation.z = head.spin + Math.sin(now * 7) * 0.06; crown.scale.setScalar(damp(crown.scale.x, s, 10, dt)); } else if (phase !== 'change' && phase !== 'end') { crown.position.set(tipX(), tipY() - 0.55 * SC + Math.sin(now * 3) * 0.08, ballR > 0.3 ? Z.ball - 0.6 : Z.rider); crown.rotation.z = Math.sin(now * 2.4) * 0.1; crown.scale.setScalar(damp(crown.scale.x, SC * 0.95, 10, dt)); if (r.chance(dt * 9)) w.bits.burst('spark', crown.position.x + r.range(-1, 1), crown.position.y + r.range(0, 1.4), Z.ball, 1, { colours: ['#fff3a0', '#ffffff'], speed: 1, up: 0.6, size: 0.36, gravity: 0, life: 0.6 }); } }
    });

    // ---------------------------------------------------------------- robots: some wait for it, some jump at everything
    const slip = (d: Dude) => { const b = d.p.bot!; if (b.npc) { const e = r.bell() * (1.1 - b.skill) * 0.5; return e + Math.sign(e) * g.tough(0.11, 0.045, 0.02); } return r.bell() * (1.15 - b.skill) * 0.36; };
    g.botPlay = (p, dt, send) => {
      const d = of.get(p), b = p.bot!; if (!d || p.pad?.k !== 'btn') return false; const tap = () => send({ n: 1, t: g.ms });
      if (phase === 'open') { if (r.chance(dt * 0.3)) tap(); return true; }
      if (phase === 'laps') {
        if (d === head) { if (g.now - d.got > 1 && jam <= 0) { const threat = ds.some(q => { const eta = (wrap(angle[q.seat]! - th) * dir) / Math.max(0.3, Math.abs(om)); return q.st === 'seat' && eta > 0.1 && eta < 0.5; }); if ((threat && r.chance(dt * (0.25 + b.nerve * 1.1))) || (ds.some(q => q.st === 'hop') && r.chance(dt * 2 * b.skill))) tap(); } return true; }
        if (d.st !== 'seat') { d.planned = false; return true; }
        if (jam > 0 && near(d.seat)) { if (r.chance(dt * (0.6 + b.speed * 2))) tap(); return true; }
        const eta = (wrap(angle[d.seat]! - th) * dir) / Math.max(0.3, Math.abs(om));
        if (!d.planned && eta > 0 && eta < 0.75) { d.planned = true; d.plan = head && g.now + eta < fresh ? Infinity : r.chance(0.3 + b.nerve * 0.45) ? g.now + eta + slip(d) : Infinity; }
        if (d.planned && g.now >= d.plan) { if (skid > 0 && r.chance(b.skill * 0.75)) d.plan = Infinity; else tap(); d.planned = false; }
        else if (d.planned && (eta < -0.6 || eta > 0.9) && d.plan === Infinity) d.planned = false;
        if (r.chance(dt * 0.012 * (1.2 - b.skill))) tap(); return true;
      }
      if (phase === 'last' && d.st === 'seat' && !d.at) { if (!d.planned) { d.planned = true; d.plan = lapAt / 1000 + passAt(d.seat) + slip(d); } if (g.now >= d.plan) tap(); }
      return true;
    };

    // ---------------------------------------------------------------- the running order. First from the street all the way up
    crown.scale.setScalar(SC); plate.say('Midnight', 'one crown, one clock'); g.play('ooh', { delay: 0.5 }); g.play('wind', { vol: 0.5 }); await g.wait(g.span(0.5, 0.9, 1.1));
    g.play('whoosh', { rate: 0.5 }); w.look(WHOLE, g.span(2.4, 3.2, 3.6)); g.later(1.2, () => g.play('tock', { rate: 0.6 })); g.later(1.9, () => g.play('tick', { rate: 0.6 })); await g.wait(g.span(2.2, 2.9, 3.3));
    if (n <= 12) w.tagAll(g.players); else ds.forEach((d, i) => g.later((i % 3) * 0.95, () => w.tag(d.u, d.p.name, { c: d.p.c, secs: 1.5, size: 0.85 }))); own();
    plate.say('Leap for it!', 'as it passes you'); g.play('chime'); await g.wait(n > 12 ? g.span(1.9, 2.6, 2.6) : g.span(1, 1.6, 1.6)); await g.countdown('LEAP!');
    phase = 'laps'; dir = 1; th = 0; om = 0; g.ups(p => { const d = of.get(p)!; d.said = 'idle'; return LOOKS.idle!(d); }); g.later(0.2, () => talk('midnight.start'));
    w.chase(WHOLE, 4);

    await g.loop(() => { g.sound.hurry(1 + clamp(clock / MAIN) * 0.14); w.chase(shot(tipX() * 0.035, tipY() * 0.02, TALL), 3); return clock >= MAIN; });
    // ---- the bell. Nine strokes while the crown is still going round, faster and faster
    const stroke = (k: number) => { strokes = k; const f = tow.lamps[k - 1]!.material as THREE.MeshStandardMaterial; f.color.set('#ffb52e'); f.emissive.set('#ffb02e'); f.emissiveIntensity = 0.75; wob[k - 1] = 1; g.play('bell', { rate: 0.55, vol: 1, vary: 0 }); w.shake(0.14); w.bits.burst('star', tow.numAt[k - 1]!.x, tow.numAt[k - 1]!.y, Z.leap, 5, { speed: 4, colours: [NIGHT.gold, '#ffffff'] }); g.fx(g.players, { v: [50] }); };
    lastSay = -9; for (let k = 1; k <= 9; k++) { stroke(k); if (k === 1) { talk('midnight.stroke', undefined, 0); g.sound.dip(0.5, 0.3); } if (k === 6) g.sound.dip(0.25, 0.8); await g.wait(1); }

    // ---- the tenth. The band is gone, and the crown has had enough of heads
    phase = 'change'; stroke(10); g.sound.music(null, 0.15); dark = 1; w.slow = 1; w.untag(cuckoo); g.play('crash', { rate: 1.3, vol: 0.5 }); g.play('gasp'); w.shake(0.4); if (contest) settle(); jam = skid = 0; plate.say('Last leap!', 'one tap, closest wins', '#d8392f'); w.look(WHOLE, 0.6);
    for (const d of ds) tell(d, 'off');
    const c0 = { x: crown.position.x, y: crown.position.y }, a0 = wrap(th), wore = head as Dude | null; loose = true; head = null; om = 0;
    // the staff can wait no longer. They leap at it all together, much too early, and that is the end of the staff
    ds.filter(d => d.staff).forEach((d, i) => { if (d === wore) { d.st = 'slide'; d.t = 0; d.vx = r.range(-3, 3); d.vy = 7; d.vs = 9; return; } if (d.st !== 'seat' && d.st !== 'pop') { if (d.st === 'gone') d.st = 'out'; return; } d.at = 0; d.err = -1; go(d, g.ms); d.t = -i * 0.04; const a = angle[d.seat]!; d.to = [tipX(a, RT), tipY(a, RT) - 1.1 * SC]; d.st = 'hop'; }); if (ds.some(d => d.staff)) g.play('laugh', { delay: 0.9, vol: 0.6 });
    // everybody else goes home, and the golden ones where the crown comes last: they can watch all the others first
    const live = rivals(g).map(p => of.get(p)!), plan: (Dude | null)[] = owner.map(d => (d && live.includes(d) ? d : null)); for (const d of live) if (!plan.includes(d)) plan[plan.indexOf(null)] = d;
    gold.forEach((d, j) => { const to = N - 1 - j, at = plan.indexOf(d); if (at >= 0) { plan[at] = plan[to]!; plan[to] = d; } });
    owner.fill(null); plan.forEach((d, i) => { if (!d) return; const stay = d.seat === i && (d.st === 'seat' || d.st === 'pop'); if (d.st === 'gone' || !d.u.visible) { seat(d, i); d.st = 'gone'; d.t = 0.2; return; } if (stay) seat(d, i); else { toss(d, i, 1.1); d.u.visible = true; } }); for (const d of ds) d.at = d.staff ? d.at : 0;
    g.later(0.9, () => { for (const d of live) if (!d.u.visible) d.st = 'gone'; });
    let landed = false; await g.loop((_, t) => { const k = clamp(t / 1.5), e = smooth(k); th = lerp(a0, 0, e); crown.position.set(lerp(c0.x, tipX(), e), lerp(c0.y, tipY() - 0.55 * SC, e) + Math.sin(k * Math.PI) * 3, Z.ball + 1); crown.rotation.z = k * TAU * 2; crown.scale.setScalar(SC * lerp(0.72, 0.95, k)); if (k >= 1 && !landed) { landed = true; g.play('ding'); hand.userData.jig = 0.25; } return t > 1.6; });
    // ---- a breath, and then one last lap, all alone
    g.pads(p => { const d = of.get(p)!, k = gold.indexOf(d); d.said = 'idle'; d.planned = false; return { k: 'btn', mode: 'tap', label: d.staff ? 'CHEER!' : 'LEAP!', sub: d.staff ? 'The staff are out' : 'One leap. Wait for the crown', tone: NIGHT.navy, note: k >= 0 ? 'Golden balcony: the crown comes to you last' : 'The closest leap wins everything' }; });
    phase = 'last'; lapAt = g.ms + 1500; w.slow = 0.4; if (n <= 12) for (const d of live) w.tag(d.u, d.p.name, { c: d.p.c }); else live.forEach((d, i) => g.later((i % 2) * 0.8, () => w.tag(d.u, d.p.name, { c: d.p.c, secs: 1.2, size: 0.85 }))); lastSay = -9; talk('midnight.last', undefined, 0);
    let tock = 0; await g.loop(() => { const t = (g.ms - lapAt) / 1000; if (g.now > tock) { tock = g.now + 0.5; g.play(Math.round(g.now * 2) % 2 ? 'tick' : 'tock', { vol: 0.9, rate: 0.8 }); } if (strokes < 11 && t > LAP / 2) stroke(11); w.chase(shot(tipX() * 0.08, tipY() * 0.05, TALL - 0.4), 3); return t >= LAP; });

    // ---- twelve. Nothing moves
    phase = 'end'; endAt = g.ms; th = 0; stroke(12); stopped = true; w.own = null; w.slow = 0.04; w.shake(0.7); g.play('crash', { rate: 0.6, vol: 0.7 }); plate.say('?', '', NIGHT.navy); w.look(shot(0, RT + 2.3, 14), 1.5);
    // taps that are still on their way count. After that the list is closed
    phase = 'last'; await g.loop(() => { th = TAU; return g.ms - endAt > 520; }); phase = 'end'; th = 0;
    for (const d of ds) if (d.st === 'wait') { d.st = 'ball'; d.slot = ds.filter(q => q.st === 'ball').length - 1; w.untag(d.u); }
    const leapt = live.filter(d => d.at > 0).sort((a, b) => Math.abs(a.err) - Math.abs(b.err) || b.secs - a.secs); const hush = 1.35; await g.wait(hush);
    const c = leapt[0] ?? [...live].sort((a, b) => b.secs - a.secs || b.steals - a.steals || a.slot - b.slot)[0] ?? ds[0]!, hundredths = Math.max(1, Math.round(Math.abs(c.err) * 100));
    if (leapt.length) {
      // one white glove, and what it is holding
      const y0 = pose.y; glove.visible = true; g.play('stretch', { rate: 0.8 }); champ = c;
      await g.loop((_, t) => { const k = smooth(t / 1.15), y = lerp(y0 - 1.5, y0 + ballR * 0.78, k); glove.position.set(pose.x + 0.1, y, Z.ball - 0.35); glove.rotation.z = Math.sin(t * 2.6) * 0.09; crown.position.set(pose.x + 0.1, y + 2.35, Z.ball - 0.1); crown.rotation.z = Math.sin(t * 2.6) * 0.12; crown.scale.setScalar(SC * 0.95); return t > 1.75; });
      // the ball bursts, and everybody but one goes down the clock
      w.slow = 1; stopped = false; ballR = 0; glove.visible = false; dark = 0; for (const d of ds) if (d.st === 'ball' && d !== c) { d.st = 'heap'; d.t = 0.4; d.vx = r.range(-9, 9); d.vy = r.range(1, 10); d.vs = r.range(-12, 12); d.spin = r.range(-2, 2); }
      for (const q of [-1, 1]) w.bits.burst('puff', q * 2.6, y0 - 1.4, Z.ball - 0.6, 18, { speed: 11, size: 0.9 }); w.bits.burst('star', 0, y0, Z.ball + 1.2, 30, { speed: 12, up: 9, size: 0.5 }); g.play('bang', { vol: 0.8 });
    } else { // nobody leapt at all, so the crown makes up its own mind
      champ = c; dark = 0; w.slow = 1; plate.say('Nobody?', 'then the crown decides'); g.play('aww'); stopped = false; await g.wait(0.9);
      // round it goes once more, like the wheel at a fair, and it stops at whoever wore the crown longest
      const a1 = angle[c.seat]!, all = TAU + a1, dur = 2.1 + a1 * 0.12; let was = 0; await g.loop((_, t) => {
        const k = clamp(t / dur); th = all * (1 - (1 - k) ** 2.4); pose.x = tipX(); pose.y = tipY(); crown.position.set(tipX(), tipY() - 0.55 * SC, Z.rider); crown.rotation.z = Math.sin(t * 9) * 0.12 * (1 - k); w.chase(shot(tipX() * 0.1, tipY() * 0.08, TALL - 1), 4);
        for (let i = 0; i < N; i++) for (const q of [angle[i]!, angle[i]! + TAU]) if (q > was && q <= th) { lit[i] = 1; owner[i]?.u.punch(-0.4); if (N < 17 || i % 3 === 0) g.play('tick', { vol: 0.9, rate: 1.1, pan: pan(sx(i)) }); } was = th; return k >= 1;
      });
      g.play('boing'); const x0 = tipX(), y0 = tipY() - 0.55 * SC, x1 = c.u.x, y1 = c.u.y + c.u.tall * 0.95; await g.loop((_, t) => { const k = clamp(t / 0.75); crown.position.set(lerp(x0, x1, smooth(k)), lerp(y0, y1, smooth(k)) + Math.sin(k * Math.PI) * 2.2, Z.ball + 1); crown.rotation.z = k * TAU; w.chase(shot(lerp(0, x1, k), lerp(0, y1 - 1, k), 15), 5); return k >= 1; });
    }
    // ---- one name
    c.st = 'champ'; c.spin = 0; c.vx = c.vy = 0; c.t = 0; const cx = leapt.length ? 0 : c.u.x, cy = leapt.length ? RT - 1.3 * SC : c.u.y; c.x = cx; c.y = cy; c.u.visible = true; c.u.place(cx, cy, Z.ball + 1.4); c.u.punch(0.8); w.untag(c.u);
    plate.say(c.p.name, leapt.length ? (hundredths < 100 ? `off by ${hundredths} hundredth${hundredths === 1 ? '' : 's'}` : `off by ${Math.abs(c.err).toFixed(1)} seconds`) : 'chosen by the crown', c.p.c);
    // the winner stands on their own name, and the name is in front of everybody who comes tumbling past
    const py = leapt.length ? cy - 2.35 : 0, big = Math.min(Math.max(2.2, SC * 1.25), 5.6 / (c.u.tall / c.u.scale)); g.during(dt => { const o = plate.o; o.position.y = damp(o.position.y, py, 11, dt); o.position.z = damp(o.position.z, Z.ball + 2.6, 14, dt); o.scale.setScalar(damp(o.scale.x, 1.18, 9, dt)); c.u.scale = damp(c.u.scale, big, 7, dt); crown.position.set(c.u.x, c.u.y + c.u.tall * 0.95 + Math.abs(Math.sin(g.now * 6.4)) * 0.3, Z.ball + 1.5); crown.rotation.z = Math.sin(g.now * 5) * 0.08; crown.scale.setScalar(damp(crown.scale.x, SC * 0.85, 6, dt)); });
    g.hit(c.u, 3, c.p.c); w.punch(1.2); g.play('win'); g.play('cheer'); g.play('fanfare', { delay: 0.3 }); g.fx(c.p, { m: 'MIDNIGHT IS YOURS!', sub: leapt.length ? `Off by ${hundredths} hundredths` : 'The crown likes you', f: '#ffc61a', v: [80, 40, 80, 40, 240], s: 'win', ms: 3200 });
    for (const d of live) if (d !== c) { const e = Math.round(Math.abs(d.err) * 100), by = Math.max(1, e - hundredths); g.fx(d.p, d.at ? { m: `${e} HUNDREDTHS`, sub: `${by} more than ${c.p.name}`, v: [60], ms: 2600 } : { m: 'NO LEAP?', sub: 'The crown went past you', v: [60], ms: 2200 }); }
    for (const d of ds) { d.said = 'x'; tell(d, d.staff ? 'done' : 'cheer'); }
    const boom = (x: number, y: number) => { const cols = [r.pick(['#ffc61a', '#ff6b5e', '#6fdcae']), r.pick(['#58b9f0', '#f56fae', '#ffffff'])]; w.bits.burst('star', x, y, -5, 22, { colours: cols, speed: 10, up: 5, size: 0.7, gravity: 6, drag: 1.2, life: 1.8 }); w.bits.burst('spark', x, y, -5, 14, { colours: ['#ffffff', cols[0]!], speed: 13, up: 6, size: 0.6, gravity: 5, life: 1.4 }); g.play('bang', { vol: 0.35, rate: 1.4, pan: pan(x) }); };
    for (let i = 0; i < 7; i++) g.later(0.35 + i * 0.5, () => boom((i % 2 ? 1 : -1) * r.range(15, 19), r.range(5, 12))); for (let i = 0; i < 2; i++) g.later(0.2 + i * 1.1, () => w.bits.confetti(cx, cy + 9, 5, 16, 120));
    const top = Math.max(cy + c.u.tall * (big / c.u.scale) + 2.4 * SC, 9), low = leapt.length ? py - 3.3 : Math.min(-2.2, cy - 1.5); w.look(shot(cx * 0.5, (top + low) / 2, top - low), 0.5); await g.wait(1.7); w.look(shot(0, 0.6, 29), 0.9); /* the words come when the picture is wide, or they would stand in front of the name */ g.later(0.45, () => { lastSay = -9; talk('midnight.win', c.p, 0); }); await g.wait(1.9);
    // ---- the clock is so pleased that it does one more
    g.play('bell', { rate: 0.5 }); w.shake(0.25); { const lo = leapt.length ? -4.9 : Math.min(-4.9, cy - 2.4); w.look(shot(0, (20.6 + lo) / 2, 20.6 - lo), 0.35); } cuckoo.visible = true; cuckoo.mood = 'flail'; cuckoo.face = 1; w.tag(cuckoo, 'CUCKOO!', { c: '#c94a4a', size: 1.5 }); g.play('horn', { rate: 1.9 }); g.play('horn', { rate: 1.45, delay: 0.3 }); g.play('laugh', { delay: 0.5 }); for (const d of ds) if (d.st === 'heap') d.u.punch(0.4); lastSay = -9; talk('midnight.extra', undefined, 0);
    await g.loop((dt, t) => { const k = Math.min(1, t * 5), s = k < 1 ? k * 1.2 : 1; cuckoo.x = 0; cuckoo.y = 13.6; cuckoo.z = 0.8 + s * 4.4; cuckoo.scale = 2.3 * s; tow.doors.forEach((o, i) => { o.rotation.y = damp(o.rotation.y, (i ? 1 : -1) * 2.2, 14, dt); }); if (Math.floor(t * 2) !== Math.floor((t - dt) * 2)) cuckoo.punch(0.5); return t > 2; });

    // ---------------------------------------------------------------- decide: the winner, then whoever had the crown longest
    const real = g.cast.map(p => of.get(p)!), rest = real.filter(d => d !== c), sad = [...rest].filter(d => d.how > 0).sort((a, b) => b.how - a.how || a.secs - b.secs)[0] ?? rest[rest.length - 1] ?? ds.find(d => d !== c);
    const second = leapt[1], best = !leapt.length ? 'Nobody leapt, so the crown chose them' : hundredths <= 40 ? `Missed midnight by only ${hundredths} hundredth${hundredths === 1 ? '' : 's'} of a second` : second ? 'Least wrong at the stroke of twelve' : 'The only one who leapt at midnight';
    g.finish({ order: g.rank(p => { const d = of.get(p)!; return d === c ? 1e9 : (d.staff ? -1e6 : 0) + Math.round(d.secs * 10) + (d.at ? clamp(1 - Math.abs(d.err), 0, 1) * 0.5 : 0); }), best, worst: sad ? { p: sad.p, why: sad.why || 'Watched the crown go past, very politely' } : undefined, marks: leapt.length ? { of: new Map(real.filter(d => d.at > 0).map(d => [d.p, Math.max(1, Math.round(Math.abs(d.err) * 100))])), less: true, say: k => `${k} hundredth${k === 1 ? '' : 's'}` } : undefined });
  },
};
export default midnight;
