import * as THREE from 'three';
import { BUSH, CLOUD, DOT, REGINALD } from '../../content/cast';
import { clamp, damp, lerp, Rng, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import { isHouse, type Player } from '../players';
import { h } from '../ui/hud';
import { bunting, disc, ground, hill, paint, sign, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { Balloon, Bang, CHURCH, COTTAGE, COW, DUCK, GOLDTREE, GOOSE, MOON, pants, Perch, tomato } from './_pin_kit';

/**
 * Hang On! Hold to hang from a balloon that earns more the higher it goes. One named relative has a pin.
 *
 * Fairness: a press of the pin bursts the balloon FUSE ms after the thumb came down, and every release is judged by
 * its own timestamp against that instant. News of a release may arrive late, so everybody hangs in the air
 * for a moment, looking at the camera, before they fall. That pause is both the joke and the grace period.
 */
type State = 'deck' | 'hang' | 'pants' | 'coyote' | 'fall' | 'swim' | 'perch' | 'flat';
interface Rider {
  p: Player; u: Puppet; st: State; since: number; x: number; y: number; z: number; vx: number; vy: number;
  rig: Rig; slot: number; tier: number; sw: number; swv: number; from: [number, number, number];
  /** height relative to the camera while falling, and where that should end up */ off: number; want: number; tx: number; tz: number;
  score: number; pins: number; rode: number; falls: number; cows: number; saves: number; best: number; hits: number; got: number; secret: boolean; pants: THREE.Group; mood: Puppet['mood'];
}
interface Rig {
  i: number; b: Balloon; perch: Perch; bang: Bang; cow: Puppet; cowVy: number; cowAt: number; cowOn: boolean;
  x: number; px: number; state: 'wait' | 'fly' | 'pop' | 'gone' | 'empty'; pin: Rider; bangAt: number; settled: boolean; endAt: number; up: number; lunge: boolean; k: number; pot: number; shown: number;
}
interface Veg { o: THREE.Mesh; t: number; dur: number; x0: number; y0: number; to: Rider; by: Rider }

const DECK = 0.9, WATER = 0.36, H = 46, FUSE = 400, GRACE = 0.42, REGRAB = 1.2;
const HUES: [string, string][] = [['#e5342b', '#fff0d0'], ['#2f6fd8', '#ffd34d'], ['#23994a', '#ffd9e4']];
const SKY = { day: ['#ffe0b8', '#8fd0ee', '#5f9fe0'], dusk: ['#ffc08a', '#f08fa0', '#6a4c9c'], night: ['#3b3f78', '#2a2c5c', '#171433'], gold: ['#ffd98a', '#ffb0a0', '#7fa8f0'] } as const;
type Hour = keyof typeof SKY;

const count = (n: number) => (n <= 7 ? 1 : n <= 14 ? 2 : 3);
const height = (u: number) => H * (0.45 * u + 0.55 * u * u);
/** metres, for prize cards */
const metres = (alt: number) => Math.max(3, Math.round(alt * 2));

let rigs: Rig[] = [], NB = 1, SC = 1, RB = 2.5, F = 11, LOOK = 5, BARS: number[] = [], CENTRE = 6, PER = 6, GAP = 1.4, BOAT = -7;

const pin: Round = {
  id: 'pin', name: 'Hang On!', how: 'Hold on for points. Somebody has a pin.', mood: 'nerve', thumb: 'btn', min: 3, max: 40, secs: 72, music: 'tension', light: 'day',
  lines: {
    'pin.title': [{ w: 'R', t: 'Ballooning. The sport of kings, and of falling.' }, { w: 'D', t: 'I packed spare pants for everybody!' }, { w: 'R', t: 'One pin. No referee. God help us all.' }, { w: 'D', t: 'Trust nobody. Especially family.' }],
    'pin.who': [{ w: 'R', t: '{p} has the pin.' }, { w: 'R', t: 'The pin goes to {p}.' }, { w: 'R', t: 'Be very nice to {p}.' }, { w: 'R', t: 'Heaven help us. The pin is with {p}.' }, { w: 'R', t: '{p} is armed.' }],
    'pin.more': [{ w: 'R', t: '{p} has a pin. So does {q}.' }, { w: 'R', t: 'Watch {p}. And watch {q}.' }, { w: 'D', t: 'Look who has the pins! Oh, this is bad.' }, { w: 'R', t: '{p} is armed. So is {q}.' }],
    'pin.secret': [{ w: 'D', t: 'Somebody has the pin. I promised not to tell.' }, { w: 'R', t: 'The pin is hidden. Trust no one.' }, { w: 'D', t: 'One of you has it. Act natural!' }],
    'pin.reveal': [{ w: 'R', t: 'It was {p}!' }, { w: 'R', t: 'The traitor is {p}.' }, { w: 'R', t: '{p}! In front of the ducks!' }],
    'pin.high': [{ w: 'D', t: 'I can see my house from here!' }, { w: 'R', t: 'This is how legends are made. And puddles.' }, { w: 'D', t: 'Somebody let go! Anybody!' }, { w: 'R', t: 'Observe the thumb. The thumb never lies.' }, { w: 'D', t: 'My palms are sweating and I do not have palms!' }],
    'pin.bang': [{ w: 'R', t: '{p} did that. On purpose.' }, { w: 'D', t: 'Right in the duck pond!' }, { w: 'R', t: 'Remember this day. Remember {p}.' }, { w: 'D', t: 'That was family! You did that to family!' }, { w: 'R', t: 'The ducks have filed a complaint.' }],
    'pin.cow': [{ w: 'R', t: 'The cow has ruled against {p}.' }, { w: 'D', t: 'Waited too long. Got the cow.' }, { w: 'R', t: 'Greed, meet cow.' }, { w: 'D', t: 'She only wanted a sit down!' }, { w: 'R', t: 'A cow is resting on {p}.' }],
    'pin.last': [{ w: 'R', t: 'The final balloon. Double points.' }, { w: 'D', t: 'Last one! Double points! Hold my hand!' }, { w: 'R', t: 'Double points. Families have ended over less.' }],
  },

  set(g) {
    const w = g.world, n = g.players.length, r = new Rng(21);
    NB = count(n); const cap = Math.ceil(n / NB), tiers = NB === 3 ? 2 : 1; PER = Math.ceil(cap / tiers);
    SC = NB === 1 ? (n <= 4 ? 1.42 : n <= 5 ? 1.32 : 1.2) : NB === 2 ? (cap <= 5 ? 1 : cap === 6 ? 0.92 : 0.84) : PER <= 3 ? 0.82 : PER === 4 ? 0.76 : 0.7;
    RB = NB === 1 ? 2.5 : NB === 2 ? 2.1 : 1.72; GAP = (NB === 1 ? 1.42 : 1.2) * SC;
    BARS = Array.from({ length: tiers }, (_, i) => DECK + 0.35 + 1.95 * SC + i * 2.2 * SC); CENTRE = BARS[tiers - 1]! + 0.55 + RB * 1.15;
    const barW = PER * GAP + 0.2, px = Math.max(RB + 1.6 * SC, barW / 2 + 1.15 * SC), left = Math.max(RB, barW / 2), top = CENTRE + RB * 1.12;
    F = Math.max(10, top + (NB === 1 ? 0.5 : 1), (NB * (left + px + 1.8 * SC)) / 1.7); LOOK = F / 2 - (NB === 1 ? 0.1 : 0.35);
    const cell = (F * 1.74) / NB, shift = (left - (px + 1.8 * SC)) / 2;

    BOAT = -(F * 0.88 * (NB === 1 ? 0.92 : 1)) * 0.8 + 1.9;

    // ---- a village that has given up on being taken seriously: rust, mustard, mauve and one very smug pond
    const f = ground(120, 60, '#d9a441'); f.position.z = 6; w.set.add(f);
    w.add(hill(110, 13, '#b79ac4', 3, 3), 0, -1, -34); w.add(hill(90, 8.5, '#c98a8a', 8, 4), 9, -1, -26); w.add(hill(80, 5.4, '#d9823b', 5, 5), -6, -1, -17);
    for (const [x, d, q, z] of [[-13.5, COTTAGE, 4.6, -9], [-8.6, COTTAGE, 3.9, -11], [-3.4, CHURCH, 7, -12.5], [4.8, COTTAGE, 4.2, -10.5], [10.4, COTTAGE, 5, -9], [15.5, COTTAGE, 4, -11]] as const) w.prop(d, q, x, -0.1, z, { res: 200 });
    for (let i = 0; i < 9; i++) { const t = w.prop(GOLDTREE, r.range(3.4, 5.6), -21 + i * 5.2 + r.range(-1, 1), -0.1, -13.5 - r.range(0, 2), { res: 160 }); t.sway = 0.025; }
    for (const x of [-14.5, -12.6, 13, 14.8]) w.prop(BUSH, r.range(1, 1.7), x, 0, r.range(-3, 2), { res: 128 });
    const rim = disc(1, 0.4, '#b98d57', 60); rim.scale.set(12.6, 1, 5.6); w.add(rim, 0, 0.3, 3.4);
    const pond = disc(1, 0.2, '#3fa9b8', 60); pond.scale.set(12.1, 1, 5.15); w.add(pond, 0, WATER, 3.4);
    const shine = new THREE.Group(); w.set.add(shine); for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.58, 28), paint('#a8e4e6')); m.rotation.x = -Math.PI / 2; m.scale.set(1.7, 0.7, 1); m.position.set(r.range(-9.5, 9.5), WATER + 0.02, r.range(1.8, 6.6)); shine.add(m); }
    w.every((_, t) => { shine.children.forEach((m, i) => { const k = 0.7 + ((t * 0.35 + i * 0.37) % 1) * 0.9; m.scale.set(1.7 * k, 0.7 * k, 1); }); });
    for (let i = 0; i < 15; i++) { const p = slab(1.62, 0.18, 3, i % 2 ? '#c6935c' : '#b9824c', { raw: true }); w.add(p, (i - 7) * 1.66, DECK - 0.18, -0.7); }
    for (let i = 0; i < 8; i++) w.add(slab(0.26, 1, 0.26, '#8a5c34', { raw: true }), (i - 3.5) * 3.3, -0.1, 0.62);

    // ---- the sky, storey by storey
    for (let i = 0; i < 24; i++) { const near = i % 6 === 5, y = 11 + i * 2.6, s = i % 2 ? 1 : -1, x = near ? s * r.range(10, 13) : s * r.range(1, 15), c = w.prop(CLOUD, near ? 2.6 : r.range(2.6, 5), x, y, near ? 3 : -8 - r.range(0, 10), { still: true, res: 128 }); c.mesh.castShadow = false; const v = r.range(-0.4, 0.4); w.every(dt => { c.mesh.position.x += v * dt; }); }
    for (let i = 0; i < 5; i++) { const b = w.prop(GOOSE, 1.25, -9 + i * 1.5, 20 + Math.abs(i - 2) * 0.8, -5, { res: 128 }); w.every(dt => { b.mesh.position.x -= dt * 1.3; if (b.mesh.position.x < -20) b.mesh.position.x = 20; }); }
    const cowUp = w.prop(COW, 2.6, 8.4, 33, -6, { res: 200 }); cowUp.sway = 0.12; w.prop(CLOUD, 2.2, 8.4, 31.6, -5.8, { res: 128, still: true });
    w.prop(MOON, 5.2, -9.4, H + 4, -13);
    for (let i = 0; i < 40; i++) { const s = new THREE.Mesh(new THREE.CircleGeometry(r.range(0.05, 0.14), 5), new THREE.MeshBasicMaterial({ color: '#fff6cf' })); w.add(s, r.range(-22, 22), r.range(H - 6, H + 32), -16); }
    // the finishing line in the sky: past here the balloon keeps everything
    const ly = H + 2.6, end = sign('POINTS END HERE', 7, 1.15, { bg: '#d8392f', colour: '#fffaf0' }); w.add(end, 0, ly, -2.6);
    w.add(bunting([-17, ly + 1.5, -2.6], [-3.4, ly + 0.6, -2.6], 14)); w.add(bunting([3.4, ly + 0.6, -2.6], [17, ly + 1.5, -2.6], 14));

    // ---- the judges, in a rowing boat, too close
    const boat = new THREE.Group(); const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.25, 0.8, 28, 1, true), new THREE.MeshStandardMaterial({ color: '#8d1f3c', side: THREE.DoubleSide, roughness: 0.9 })); hull.scale.z = 0.5; hull.position.y = 0.3; hull.castShadow = true; boat.add(hull); const lip = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.08, 8, 36), paint(TINT.gold)); lip.rotation.x = Math.PI / 2; lip.scale.y = 0.5; lip.position.y = 0.7; boat.add(lip); w.add(boat, BOAT, WATER, 4.3);

    rigs = Array.from({ length: NB }, (_, i): Rig => {
      const x = (i - (NB - 1) / 2) * cell + shift, b = new Balloon(RB, HUES[i]!, BARS.map(y => ({ y: y - CENTRE, w: barW }))); b.pot.set('0', '#fffaf0', 'in the pot'); const perch = new Perch(SC), bang = new Bang(RB * 0.92), cow = w.extra(COW, '#8b5a34'); cow.visible = false; cow.scale = 1.45 * Math.max(0.8, SC);
      w.add(b.o, x, CENTRE, 0); w.set.add(perch.o, bang.o);
      return { i, b, perch, bang, cow, cowVy: 0, cowAt: 0, cowOn: false, x, px: x + px, state: 'wait', pin: null as unknown as Rider, bangAt: 0, settled: false, endAt: 0, up: 0, lunge: false, k: 0, pot: 0, shown: 0 };
    });
    w.look({ x: 0, y: LOOK + 1.4, z: F * 1.866, lx: 0, ly: LOOK, lz: 0, fov: 30 }, 0); w.spread(15);
  },

  async play(g) {
    const w = g.world, n = g.players.length, rides = n <= 3 ? 6 : 5, secret = Math.floor(rides / 2), T = rides === 6 ? [8, 7.5, 7.5, 7, 6.6, 6.6] : NB === 1 ? [10, 9.5, 9, 8.5, 8] : [7.5, 7.2, 7, 6.6, 6.3];
    let phase: 'gather' | 'fly' | 'dive' | 'after' | 'end' = 'gather', cy = 0, alt = 0, t0 = 0, span = 10, worthTop = 100, hour: Hour = 'day', skyK = 1, diveFrom = 0, diveT = 0, ride = 0, close = 0, hidden = false;
    const veg: Veg[] = [], sky = new THREE.Color(), cA = new THREE.Color(), cB = new THREE.Color(), skyNow: Record<number, THREE.Color> = { 0: new THREE.Color(SKY.day[0]), 1: new THREE.Color(SKY.day[1]), 2: new THREE.Color(SKY.day[2]) };
    const disasters: { r: Rider; weight: number; why: string }[] = [];
    let feat: { r: Rider; got: number; victims: number } | null = null;
    const camBase = { x: 0, z: F * 1.866, lx: 0, lz: 0, fov: 30 };

    const all: Rider[] = g.players.map((p, i) => {
      const u = w.puppet(p); u.scale = SC; const o = pants(p.c, SC * 0.92); w.set.add(o);
      const x = (i - (n - 1) / 2) * Math.min(1.7, 19 / n); u.place(x, DECK, i % 2 ? -1.3 : -0.2);
      return { p, u, st: 'deck', since: 0, x, y: DECK, z: i % 2 ? -1.3 : -0.2, vx: 0, vy: 0, rig: rigs[0]!, slot: 0, tier: 0, sw: 0, swv: 0, from: [0, 0, 0], off: 0, want: 3, tx: 0, tz: 4, score: 0, pins: 0, rode: 0, falls: 0, cows: 0, saves: 0, best: 0, hits: 0, got: 0, secret: false, pants: o, mood: 'idle' };
    });
    const by = new Map(all.map(r => [r.p, r]));
    const reg = w.extra(REGINALD, '#24305e'), dot = w.extra(DOT, '#e5342b'), ducks = [0, 1, 2].map(() => w.extra(DUCK, '#ff8a1f', 160)); let hat: Rider | null = null;
    reg.scale = 0.98; dot.scale = 0.92; ducks.forEach(d => { d.scale = 0.5; });
    const wet = (r: { x: number; z: number }, big: number) => { w.bits.burst('drop', r.x, WATER + 0.2, r.z, Math.round(16 * big), { colours: ['#3fa9b8', '#a8e4e6', '#ffffff'], speed: 3.4 * big, up: 9 * big, size: 0.34, floor: -1 }); };

    // ------------------------------------------------------------ what everything is worth
    const worth = (t: number) => Math.round((worthTop * height(clamp(t / span))) / H);
    const mine = (r: Rider, t: number) => Math.max(1, Math.round(worth(t) * (1 + (r.p.body.drag - 1) * 0.4)));
    const hanging = (k: Rig) => all.filter(r => r.rig === k && !r.secret && r.st === 'hang');
    const set = (r: Rider, s: State) => { r.st = s; r.since = g.now; };
    const name = (r: Rider, text: string, secs: number, size = 1) => w.tag(r.u, text, { c: r.p.c, secs, size });

    // ------------------------------------------------------------ thumbs
    const grab = (r: Rider) => { if (r.st !== 'deck' && r.st !== 'swim') return; r.from = [r.x, r.y, r.z]; set(r, 'hang'); r.swv = g.rng.range(-1.6, 1.6); r.u.punch(0.3); g.play('squeak', { vol: 0.35, pan: r.x / 12 }); g.up(r.p, { label: 'HANG ON!', sub: 'Let go to bank it', tone: '#23994a' }); };
    const letGo = (r: Rider, ms: number) => {
      const k = r.rig, late = r.st === 'coyote' || (r.st === 'hang' && k.state === 'gone');
      if (r.st !== 'hang' && !late) return;
      if (phase === 'gather') { set(r, 'deck'); r.vy = 0; g.up(r.p, { label: 'GRAB ON!', sub: 'Press and hold', tone: '#2563d9' }); return; }
      const t = (ms - t0) / 1000; if (t < REGRAB && k.state === 'fly') { set(r, 'deck'); r.vy = 0; return; }
      if (k.state !== 'fly' && (k.settled || ms >= k.bangAt)) return;
      const v = mine(r, t), close = late || (k.state === 'fly' && k.bangAt > 0); r.score += v; r.got = v; r.best = Math.max(r.best, v); if (close) r.saves++;
      set(r, 'pants'); r.vy = 1.5; r.vx = g.rng.range(-0.8, 0.8); r.u.punch(0.4); g.play('pop', { vol: 0.5, pan: r.x / 12 }); g.play('whistle', { vol: 0.25, rate: 0.8, pan: r.x / 12 });
      w.bits.burst('coin', r.x, r.y + 2 * SC, 0.6, clamp(Math.round(v / 14), 2, 8), { colours: ['#ffc61a', '#ffe58a'], speed: 2.5, up: 4, size: 0.3, life: 0.9 });
      name(r, close ? `${r.p.name} +${v}, phew!` : `${r.p.name} +${v}`, NB === 3 ? 1.5 : 2.2, NB === 3 ? 0.9 : 1.05); throwPad(r); g.fx(r.p, { m: '+' + v, sub: close ? 'Just in time!' : 'Safe in your pants', s: 'win', v: [30], ms: 1100 });
    };
    const throwPad = (r: Rider) => g.pad(r.p, { k: 'btn', mode: 'tap', label: 'SPLAT!', sub: 'Tap to throw tomatoes', tone: '#e23a28', note: `Your points: ${r.score}` });
    const stab = (r: Rider, ms: number) => {
      const k = r.rig; if (k.pin !== r || phase !== 'fly' || k.lunge) return;
      if (k.state === 'gone' && !k.settled && ms < k.bangAt) { k.state = 'fly'; k.up = 0; } else if (k.state !== 'fly') return;
      k.lunge = true; k.bangAt = Math.max(ms + FUSE, g.ms); g.fx(r.p, { m: 'STAB!', v: [30, 20, 160], s: 'thud', ms: 900 });
    };
    g.onInput = (p, i) => {
      const r = by.get(p); if (!r || !p.pad) return; const pad = p.pad;
      if (pad.k !== 'btn') return;
      if (pad.mode === 'hold') { if (i.v === 1) { if (phase === 'gather' || (phase === 'fly' && r.rig.state === 'fly' && g.ms - t0 < REGRAB * 1000 + 300)) grab(r); } else if (i.v === 0 || i.v === 2) letGo(r, i.t ?? g.ms); }
      else if (pad.mode === 'once') { if (i.v === 1) stab(r, i.t ?? g.ms); }
      else if (i.n) { const c = p.taps; p.taps = 0; if (c > 0) fidget(r); }
    };
    let lastVeg = 0;
    /** what a tap does when you are not on the balloon */
    const fidget = (r: Rider) => {
      const soft = 0.5;
      if (r.st === 'fall' || r.st === 'coyote') { r.u.jolt(g.rng.range(-0.4, 0.4)); if (r.off > -3) w.bits.burst('bang', r.x, r.y + 2 * SC, 0.5, 1, { colours: ['#fff'], speed: 1, size: 0.3, life: 0.5 }); g.play('squeak', { vol: 0.3, rate: 1.5 }); }
      else if (r.st === 'swim') { wet(r, 0.45); r.u.punch(0.2); g.play('splash', { vol: 0.25, pan: r.x / 12 }); }
      else if (r.st === 'flat') { r.rig.cow.punch(0.28); g.play('squeak', { vol: soft, rate: 0.7 }); }
      else if (r === r.rig.pin) { r.u.punch(0.22); w.bits.burst('coin', r.x, r.y + 2.2 * SC, 0.5, 2, { colours: ['#ffc61a'], speed: 2, up: 5, size: 0.3, life: 0.8 }); }
      else if ((r.st === 'deck' || r.st === 'pants') && veg.length < 16 && g.now - lastVeg > 0.03) {
        const up = phase === 'fly', pool = up ? all.filter(q => q.st === 'hang') : all.filter(q => q.st === 'swim'); if (up && !hidden) for (const k of rigs) if (k.state === 'fly') pool.push(k.pin); if (!pool.length) return;
        lastVeg = g.now; const o = tomato(), to = g.rng.pick(pool), seen = r.y > cy - 1; w.set.add(o); veg.push({ o, t: 0, dur: up ? 0.62 : 0.5, x0: seen ? r.x : clamp(r.x, -8, 8), y0: seen ? r.y + SC : cy - 2, to, by: r }); r.u.punch(0.18); g.play('whoosh', { vol: 0.2, rate: 1.4 });
      }
    };

    // ------------------------------------------------------------ the balloon stops being a balloon
    const settle = (k: Rig) => {
      k.settled = true; const lost = all.filter(r => r.rig === k && !r.secret && (r.st === 'coyote' || r.st === 'hang')), t = ((k.bangAt || g.ms) - t0) / 1000, m = metres(height(clamp(t / span))); let pot = 0;
      for (const r of lost) {
        const v = mine(r, t); pot += v; r.falls++; r.got = 0; if (k.state === 'gone') { r.off = F * 0.9; r.want = g.rng.range(3, 6); } else r.off = r.y - cy; set(r, 'fall'); r.vy = 0;
        g.pad(r.p, { k: 'btn', mode: 'tap', label: 'SCREAM!', sub: 'You are falling', tone: '#8a3fd1', note: `Your points: ${r.score}` });
        g.fx(r.p, { m: k.state === 'pop' ? 'POPPED!' : 'TOO HIGH!', sub: k.state === 'pop' ? `${k.pin.p.name} took your ${v}` : 'The balloon kept your points', f: '#8a3fd1', v: [140, 50, 80], s: 'hurt', ms: 1700 });
        disasters.push({ r, weight: v + m * 0.5 + r.falls * 25, why: r.falls >= 3 ? `Fell in the duck pond ${['', '', '', 'three', 'four', 'five', 'six'][r.falls]} times` : k.state === 'pop' ? `Fell ${m} metres into a duck pond` : 'Went to space. Came back without points' });
      }
      const q = k.pin; q.got = 0;
      if (k.state === 'pop') {
        k.pot = pot; q.got = pot; q.score += pot; if (lost.length && !isHouse(q.p) && (!feat || pot > feat.got)) feat = { r: q, got: pot, victims: lost.length };
        if (q.secret) { set(q, 'pants'); q.vy = 1.5; unmask(k); g.spot(q.p, `It was ${q.p.name}! +${pot}`, 3); void g.say('pin.reveal', { p: q.p, now: true }).catch(() => {}); g.play('sting'); } else { name(q, pot ? `${q.p.name} +${pot}` : `${q.p.name} +0`, 3.4, NB === 3 ? 0.95 : 1.15); if (lost.length) void g.say('pin.bang', { p: q.p }).catch(() => {}); }
        g.pad(q.p, { k: 'btn', mode: 'tap', label: 'GLOAT!', sub: pot ? `You took ${pot} points` : 'They all let go in time', tone: '#f5b52e', note: `Your points: ${q.score}` }); g.fx(q.p, { m: '+' + pot, sub: 'No regrets', s: 'win', v: [60, 40, 60], ms: 1400 });
        if (pot) g.play('coin'); if (pot && !q.secret) q.u.mood = 'cheer';
      } else {
        q.cows++; k.cowOn = true; if (q.secret) { set(q, 'pants'); q.vy = 1.5; unmask(k); }
        disasters.push({ r: q, weight: 70 + q.cows * 60 + (k.state === 'gone' ? pot * 0.3 : 0), why: q.cows > 1 ? 'Sat on by a cow. Twice' : k.state === 'gone' ? 'Waited too long and got the cow' : 'Had a pin. Popped nobody. Got a cow' });
        g.pad(q.p, { k: 'btn', mode: 'tap', label: 'OH NO.', sub: 'What is that shadow?', tone: '#6a3b73', note: 'You waited too long' }); g.fx(q.p, { m: 'TOO LATE!', sub: 'Nothing for you', v: [200], s: 'no', ms: 1500 });
        name(q, `${q.p.name} got nothing`, 2.6);
      }
    };
    const unmask = (k: Rig) => { k.perch.box.visible = false; k.perch.plate.set(k.pin.p.name, k.pin.p.c); k.perch.colour(k.pin.p.c); w.bits.burst('paper', k.px, cy + CENTRE, 0.6, 16, { colours: ['#6a3b73', '#ffd34d'], speed: 5, up: 5, size: 0.4 }); };
    const pop = (k: Rig) => {
      k.state = 'pop'; k.endAt = g.now; const y = CENTRE + cy, [a, b] = k.b.cols; k.b.o.visible = false; k.bang.go(k.x, y, 0.8);
      for (let i = 0; i < 5; i++) w.bits.burst('paper', k.x + g.rng.range(-1, 1) * RB * 0.6, y + g.rng.range(-1, 1) * RB * 0.6, 0.4, 9, { colours: [a, b], speed: 9, up: 6, size: 0.55, life: 1.5 });
      const crowd = hanging(k).length; g.hit({ x: k.x, y: y - 0.5, z: 0.4, tall: 1 }, 2, a); w.punch(1.3); w.shake(NB === 1 ? 0.4 : 0.22); g.play('bang'); if (crowd) g.play('gasp', { delay: 0.12, vol: 0.8 });
      for (const r of all) if (r.rig === k && r.st === 'hang') { if (r.secret) continue; set(r, 'coyote'); r.off = r.y - cy; r.u.punch(0.35); }
    };

    // ------------------------------------------------------------ everything that moves
    g.during((dt, _t) => {
      const now = g.now, t = phase === 'fly' ? (g.ms - t0) / 1000 : 0, u = clamp(t / span);
      if (phase === 'fly') { alt = height(u) * smooth(Math.min(1, t / 0.9)); cy = alt; }
      else if (phase === 'dive') { diveT += dt; const k = clamp(diveT / 1.15); cy = diveFrom * (1 - k * k * (1.6 - 0.6 * k)); if (k >= 1) { cy = 0; phase = 'after'; w.shake(0.12); } }
      const floor = cy - 0.9;

      // the sky changes with the height and the hour
      skyK = Math.min(1, skyK + dt * 0.8); for (const i of [0, 1, 2]) skyNow[i]!.lerp(cA.set(SKY[hour][i]!), Math.min(1, dt * 2.5));
      const a = clamp(cy / H) * 2; sky.copy(skyNow[a < 1 ? 0 : 1]!).lerp(skyNow[a < 1 ? 1 : 2]!, a % 1 || (a >= 2 ? 1 : 0)); (w.scene.background as THREE.Color).copy(cB.copy(sky));

      for (const k of rigs) {
        // when does it end?
        if (phase === 'fly') {
          if (k.state === 'fly') {
            if (k.bangAt && g.ms >= k.bangAt) pop(k);
            else if (t >= span && !k.bangAt) { k.state = 'gone'; k.bangAt = t0 + span * 1000; k.endAt = now; g.play('whoosh', { rate: 0.7 }); g.play('deflate'); }
            else if (t > REGRAB + 0.4 && !hanging(k).length && !k.bangAt) { k.state = 'empty'; k.endAt = now; k.settled = true; settle(k); g.play('aww', { vol: 0.6 }); }
          } else if (!k.settled && now > k.endAt + GRACE) settle(k);
        }
        if (k.state === 'gone' || k.state === 'empty') k.up += (now - k.endAt) * (k.state === 'gone' ? 60 : 14) * dt;
        k.perch.lunge = k.lunge ? Math.min(1, k.perch.lunge + (g.ms > k.bangAt - 170 ? dt * 9 : dt * 0.4)) : damp(k.perch.lunge, 0, 6, dt);
        if (k.state === 'pop' && now > k.endAt + 0.7) k.lunge = false;
        const live = k.state === 'wait' || k.state === 'fly', near = clamp((u - 0.55) * 2);
        k.b.o.position.set(k.x, CENTRE + cy + k.up + (live ? Math.sin(now * 1.7 + k.i) * 0.09 * k.k : 0), 0);
        if (k.b.o.visible) k.b.update(dt, k.lunge ? 1 : phase === 'fly' ? near * 0.8 : 0, k.px - k.x - 1, -0.3);
        if (phase === 'gather' && k.k < 1 && k.b.o.visible) { k.k = Math.min(1, k.k + dt * 2.2); const s = k.k, e = s < 1 ? 1 + Math.sin(s * Math.PI) * 0.18 : 1; k.b.o.scale.setScalar(Math.max(0.02, s * e)); }
        if (phase === 'fly' && k.state === 'fly') { const v = hanging(k).reduce((z, r) => z + mine(r, t), 0); k.pot = v; if (now - k.shown > 0.15) { k.shown = now; k.b.pot.set(String(v), v >= worthTop * 1.5 ? '#ffd34d' : '#fffaf0', 'in the pot'); } }
        k.bang.update(dt);
      }
      // platforms: up with the balloon, down for the reckoning
      const up = phase === 'fly' ? 1 : phase === 'gather' ? clamp((now - close) * 1.7) : phase === 'dive' ? 1 - clamp(diveT * 1.3) : 0;
      const e = up >= 1 ? 1 : up <= 0 ? 0 : 1 - Math.pow(1 - up, 3) * Math.cos(up * 9), py = DECK + 0.26 + (CENTRE - 0.98 * SC - 0.45 - DECK) * e + cy;
      for (const k of rigs) k.perch.update(k.px, py, DECK, now + k.i);

      for (const r of all) {
        const v = r.u, k = r.rig, age = now - r.since; let spin = 0, mood: Puppet['mood'] = r.mood; v.vx = v.vy = v.vz = 0; r.pants.visible = false;
        if (r.st === 'deck') {
          const dx = r.tx - r.x, dz = r.tz - r.z, d = Math.hypot(dx, dz), go = Math.min(d, dt * 13);
          if (r.y > DECK || r.vy > 0) { r.vy -= 30 * dt; r.y = Math.max(DECK, r.y + r.vy * dt); if (r.y === DECK) r.vy = 0; }
          if (d > 0.03) { r.x += (dx / d) * go; r.z += (dz / d) * go; v.vx = (dx / d) * 6; v.face = dx > 0 ? 1 : -1; mood = d > 0.3 ? 'run' : r.mood; if (Math.abs(dx) < 0.4) v.face = 1; }
          if (r.y > DECK + 0.05) mood = 'air';
          if (phase === 'fly' && r.y < floor - 3) mood = 'idle';
        } else if (r.st === 'hang') {
          const bar = BARS[r.tier]! + cy + k.up, bx = k.x + r.slot, hand = (0.533 + 0.46 * v.h + 0.54) * SC, piv = (0.533 + 0.42 * v.h) * SC, d = hand - piv, wind = phase === 'fly' ? 0.5 + u * 1.6 : 0.35;
          r.swv += (-r.sw * 13 - r.swv * 1.1 + Math.sin(now * (1.6 + (r.p.slot % 5) * 0.23) + r.p.slot) * wind * 2) * dt; r.sw = clamp(r.sw + r.swv * dt, -0.8, 0.8); spin = r.sw;
          let X = bx + d * Math.sin(spin), Y = bar - d * Math.cos(spin) - piv, Z = r.tier ? -0.15 : 0.22; const q = clamp(age / 0.2); if (q < 1) { X = lerp(r.from[0], X, q); Y = lerp(r.from[1], Y, q) + Math.sin(q * Math.PI) * 0.3; Z = lerp(r.from[2], Z, q); }
          v.vx = r.swv * 2; r.x = X; r.y = Y; r.z = Z; mood = 'float'; v.face = k.px > r.x ? 1 : -1;
          // a phone that has vanished lets go politely
          if (phase === 'fly' && !r.p.bot && !r.p.on && k.state === 'fly') { r.p.held = false; letGo(r, g.ms); }
        } else if (r.st === 'coyote') { r.y = cy + r.off + Math.sin(age * 60) * 0.02; spin = r.sw * Math.max(0, 1 - age * 8); mood = age > 0.16 ? 'run' : 'freeze'; v.vx = age > 0.16 ? 9 : 0; }
        else if (r.st === 'pants') {
          const wide = r.p.body.drag; r.vy = damp(r.vy, -2.7 / wide, 2.4, dt); let vy = r.vy; if (r.y < floor - 4) vy = -(r.y - DECK) * 1.2 - 2; if (phase !== 'fly') vy = Math.min(vy, -(r.y - DECK) / 0.55);
          r.y += vy * dt; r.x = phase === 'fly' ? clamp(r.x + (r.vx + Math.sin(now * 1.8 + r.p.slot) * 0.7) * dt, -10, 10) : damp(r.x, r.tx, 5, dt); r.z = damp(r.z, r.tz, 1, dt); spin = Math.sin(now * 2.1 + r.p.slot) * 0.16; mood = 'float'; v.vx = 0;
          r.pants.visible = true; const open = clamp(age * 4), hand = (0.533 + 0.46 * v.h + 0.54) * SC; r.pants.position.set(r.x - Math.sin(spin) * 1.2 * SC, r.y + hand + 0.62 * SC, r.z + 0.05); r.pants.rotation.z = spin; const s = SC * 0.92; r.pants.scale.set(s * open * (1 + Math.sin(now * 9) * 0.03), s * (0.4 + open * 0.6), s);
          if (r.y <= DECK) { r.y = DECK; r.vy = 0; set(r, 'deck'); if (phase === 'fly') r.tx = r.x; r.u.punch(-0.3); r.mood = 'cheer'; }
        } else if (r.st === 'fall') {
          mood = 'flail'; r.vy -= 22 * dt; spin = v.spin + (r.p.slot % 2 ? 1 : -1) * (4.2 / r.p.body.heft) * dt; v.vy = -12;
          if (phase === 'fly') { r.off = Math.max(-F * 0.75, r.off + r.vy * dt); if (r.off < -4 && k.state !== 'gone') r.x = damp(r.x, r.tx, 1, dt); }
          else { r.x = damp(r.x, r.tx, 3.4, dt); r.z = damp(r.z, r.tz, 3, dt); if (phase === 'dive') r.off = damp(r.off, r.want, 5, dt); else r.off -= 17 * r.p.body.heft * dt; }
          r.y = cy + r.off;
          if (phase !== 'fly' && phase !== 'dive' && r.y <= WATER) {
            r.y = WATER - 0.8 * SC; set(r, 'swim'); wet(r, NB === 1 ? 1.5 : NB === 2 ? 1.1 : 0.8); g.play('splash', { pan: r.x / 12, rate: 1.15 - r.p.body.heft * 0.15 }); w.shake(0.14); g.moment(r.p, 1 + r.falls); g.fx(r.p, { m: 'SPLOSH!', v: [90], s: 'thud', ms: 900 });
            g.up(r.p, { label: 'SPLASH!', sub: 'Soak somebody', tone: '#1f8fa3' }); if (NB < 3) name(r, r.p.name, 1.8); if (!hat && r.falls && phase === 'after') hat = r; spin = 0;
          }
        } else if (r.st === 'swim') { r.y = WATER - (0.95 + Math.sin(now * 2.2 + r.p.slot) * 0.07) * SC; mood = age < 0.5 ? 'flail' : 'dizzy'; spin = Math.sin(now * 1.6 + r.p.slot * 2) * 0.12; if (age < 0.4) r.y += Math.sin((age / 0.4) * Math.PI) * 0.7; v.face = r.x > 0 ? -1 : 1; }
        else if (r.st === 'perch') { r.x = k.px + 0.12 * SC; r.y = py; r.z = 0.12; v.face = -1; mood = k.lunge ? 'brace' : phase === 'fly' && k.state === 'fly' ? (u > 0.75 ? 'dizzy' : u > 0.35 ? 'brace' : 'idle') : r.mood; if (phase === 'after' && k.state === 'pop' && r.got) mood = 'cheer'; else if (k.cowOn) mood = 'sad'; spin = k.lunge ? 0.12 : 0; }
        else { r.x = k.px; r.y = DECK - 0.42 * v.h * SC + 0.02; r.z = 0.35; spin = Math.PI / 2; mood = 'flail'; v.face = 1; }
        v.x = r.x; v.y = r.y; v.z = r.z; v.spin = r.st === 'hang' || r.st === 'fall' || r.st === 'flat' ? spin : damp(v.spin % (Math.PI * 2), spin, 14, dt); v.mood = mood; v.visible = !(phase === 'fly' && r.y < cy - F * 0.6);
      }

      // the cow
      for (const k of rigs) {
        const c = k.cow; if (!k.cowOn || phase === 'fly' || phase === 'dive') continue; const q = k.pin;
        if (!c.visible) { if (now < k.cowAt) continue; c.visible = true; c.place(k.px, 13, 0.7); k.cowVy = -4; c.mood = 'flail'; g.play('horn', { rate: 0.6, vol: 0.7, pan: k.px / 12 }); }
        const rest = DECK + 0.42 * SC;
        if (c.y > rest) { k.cowVy -= 30 * dt; c.y = Math.max(rest, c.y + k.cowVy * dt); c.vy = k.cowVy; if (c.y === rest) { c.mood = 'sit'; c.punch(-0.55); c.vy = 0; set(q, 'flat'); g.moment(q.p, 3 + q.cows); g.hit({ x: k.px, y: DECK, z: 0.8, tall: 1 }, 2, '#ffffff'); g.play('thud'); g.play('splat', { vol: 0.6 }); w.shake(0.3); g.fx(q.p, { m: 'COW!', sub: 'You are being sat on', f: '#6a3b73', v: [250], s: 'thud', ms: 1500 }); g.up(q.p, { label: 'GET OFF!', sub: 'Tap to wriggle' }); } }
      }

      // vegetables with opinions
      for (const f of [...veg]) {
        f.t += dt; const q = clamp(f.t / f.dur), tx = f.to.x, ty = f.to.y + 1.3 * SC; f.o.position.set(lerp(f.x0, tx, q), lerp(f.y0, ty, q) + Math.sin(q * Math.PI) * 1.1, lerp(1.6, f.to.z + 0.4, q)); f.o.rotation.z += dt * 9;
        if (q < 1) continue; f.o.removeFromParent(); f.o.geometry.dispose(); veg.splice(veg.indexOf(f), 1); if (!f.to.u.visible) continue;
        w.bits.burst('splat', tx, ty, f.to.z + 0.5, 3, { colours: ['#e23a28', '#ff6a4d'], speed: 1.6, up: 1.6, size: 0.5, life: 0.7 }); f.to.swv += (tx > f.x0 ? 1 : -1) * 2.2; f.to.u.jolt((tx > f.x0 ? 1 : -1) * 0.3); g.play('splat', { vol: 0.35, pan: tx / 12 }); f.by.hits++;
      }

      // residents
      const bob = (x: number) => Math.sin(now * 1.5 + x) * 0.05; reg.x = BOAT - 0.72; dot.x = BOAT + 0.72; for (const q of [reg, dot]) { q.y = WATER - 0.12 + bob(1); q.z = 4.25; q.face = 1; q.mood = phase === 'after' ? 'cheer' : 'idle'; }
      ducks.forEach((d, i) => { if (i === 0 && hat && hat.st === 'swim') { d.x = hat.u.x; d.y = hat.u.y + hat.u.tall - 0.42 * SC; d.z = hat.u.z + 0.1; d.mood = 'sit'; } else { const s = now * (0.22 + i * 0.05) + i * 2.4; d.x = 2.5 + Math.sin(s) * 6.4; d.z = 5 + Math.cos(s * 1.3) * 1.5; d.y = WATER - 0.36 + bob(i); d.face = Math.cos(s) > 0 ? -1 : 1; d.mood = phase === 'after' ? 'flail' : 'idle'; } });

      if (phase !== 'end') {
        const c = clamp((close - now) * 3), who = rigs[0]!, low = phase === 'after' ? 1 : phase === 'dive' ? smooth(diveT) : 0;
        if (c > 0 && NB === 1) w.chase({ ...camBase, x: who.px - 2.9, y: 3.2, z: 9.4, lx: who.px - 2.3, ly: 2.2 }, 9);
        else w.chase({ ...camBase, z: camBase.z * (1 - low * (NB === 1 ? 0.08 : 0)), y: cy + LOOK + 1 + low * 1.4, ly: cy + LOOK - low * (LOOK - 3.1), lz: low * 1.2 }, phase === 'gather' ? 5 : phase === 'after' ? 6 : 40);
      }
    });

    // ------------------------------------------------------------ robots with nerves
    g.botPlay = (p, dt, send) => {
      const r = by.get(p), pad = p.pad, b = p.bot!; if (!r || !pad || pad.k !== 'btn') return false; const t = (g.ms - t0) / 1000, k = r.rig;
      if (b.plan !== p.padId) { b.plan = p.padId; b.t = g.rng.range(0.25, 1.3); b.mood = pad.mode === 'once' ? 0.4 + b.nerve * 0.42 + g.rng.bell() * 0.3 : 0.5 + b.nerve * 0.48 + g.rng.bell() * 0.4; }
      if (pad.mode === 'hold') {
        b.t -= dt; if (!p.held) { if (b.t <= 0 && r.st === 'deck') { b.t = 99; send({ v: 1, t: g.ms }); } return true; }
        // seeing others bail out is catching
        const gone = all.filter(q => q.rig === k && q.st === 'pants').length; if (phase === 'fly' && k.state === 'fly' && t / span > b.mood - gone * 0.02) send({ v: 0, t: g.ms }); return true;
      }
      if (pad.mode === 'once') { if (pad.lock || p.done || phase !== 'fly') return true; const left = hanging(k).length; if (left && t / span > b.mood - (left < 3 ? (3 - left) * 0.09 : 0)) send({ v: 1, t: g.ms }); return true; }
      return false;
    };

    // ------------------------------------------------------------ the height gauge, for people who like to know
    const fill = h('i', { style: 'position:absolute;left:0;right:0;bottom:0;height:0;background:#23994a' }), dotEl = h('b', { style: 'position:absolute;left:50%;width:calc(74*var(--u));height:calc(74*var(--u));margin:0 0 calc(-37*var(--u)) calc(-37*var(--u));border-radius:50%;background:#e5342b;border:calc(7*var(--u)) solid #1d1a26;bottom:0;box-sizing:border-box' });
    const gauge = h('div', { style: `position:absolute;left:calc(${NB === 1 ? 56 : 18}*var(--u));top:calc(210*var(--u));width:calc(46*var(--u));height:calc(560*var(--u));opacity:0;transition:opacity .25s` }, h('div', { style: 'position:absolute;inset:0;border-radius:calc(30*var(--u));overflow:hidden;background:#fffaf0;border:calc(7*var(--u)) solid #1d1a26;box-sizing:border-box' }, h('i', { style: 'position:absolute;left:0;right:0;top:0;height:14%;background:repeating-linear-gradient(45deg,#e5342b 0 8px,#fffaf0 8px 16px)' }), fill), dotEl); g.hud.layer.append(gauge);

    // ------------------------------------------------------------ rides
    const awake = (r: Rider) => r.p.bot || (r.p.on && !r.p.asleep);
    for (ride = 0; ride < rides; ride++) {
      const last = ride === rides - 1; hidden = ride === secret; span = T[ride]!; worthTop = last ? 200 : ride < 2 ? 100 : 150; hour = hidden ? 'night' : last ? 'gold' : ride === secret - 1 && ride > 0 ? 'dusk' : 'day';
      // ---- whoever is furthest behind gets the pin. It is called justice
      const pool = all.filter(awake), able = pool.length > NB ? pool : all, few = g.rng.shuffle(able).sort((a, b) => a.pins - b.pins || (ride ? a.score - b.score : a.p.spot - b.p.spot)), holders = few.slice(0, NB), rest = g.rng.shuffle(all.filter(r => !holders.includes(r)));
      const groups: Rider[][] = rigs.map(() => []); rest.forEach((r, i) => groups[i % NB]!.push(r)); if (hidden) holders.forEach((r, i) => groups[i]!.splice(g.rng.int(0, groups[i]!.length), 0, r));
      phase = 'gather'; cy = 0; hat = null; close = g.now + (NB === 1 && !hidden ? 1.05 : 0.1);
      rigs.forEach((k, i) => {
        const q = holders[i]!; k.pin = q; q.pins++; q.rig = k; k.state = 'wait'; k.bangAt = 0; k.settled = false; k.up = 0; k.lunge = false; k.cowOn = false; k.cow.visible = false; k.k = 0; k.pot = 0; k.b.o.visible = true; k.b.o.scale.setScalar(0.02); k.b.pot.set(last ? 'x2' : '0', last ? '#ffd34d' : '#fffaf0', last ? 'double points' : 'in the pot');
        k.perch.plate.set(hidden ? 'WHO?' : q.p.name, hidden ? '#6a3b73' : q.p.c); k.perch.colour(hidden ? '#6a3b73' : q.p.c); k.perch.box.visible = hidden;
        const per = Math.ceil(groups[i]!.length / BARS.length);
        groups[i]!.forEach((r, j) => { r.rig = k; r.tier = Math.floor(j / per); const row = Math.min(per, groups[i]!.length - r.tier * per); r.slot = ((j % per) - (row - 1) / 2) * GAP; r.tx = k.x + r.slot; r.tz = r.tier ? -1.3 : 0.1; });
      });
      w.light(hour === 'day' ? 'day' : hour === 'night' ? 'night' : 'dusk', { spread: 15 }); if (hour === 'night') w.sun.intensity = 2.7;
      for (const r of all) { r.secret = hidden && holders.includes(r); r.got = 0; r.mood = 'idle'; r.sw = 0; if (r.st === 'swim' || r.st === 'flat') { r.vy = 9 + SC; r.u.punch(0.3); if (r.st === 'swim') { if (n < 13 || r.p.slot % 3 === 0) wet(r, 0.45); r.y = Math.max(r.y, WATER); } else r.y = DECK; } if (!hidden && holders.includes(r)) { set(r, 'perch'); w.bits.burst('puff', r.rig.px, DECK + 1, 0.5, 5); } else set(r, 'deck'); }
      for (const r of all) w.untag(r.u); w.tagAll(g.players.filter(p => hidden || !holders.some(q => q.p === p)), 12);
      const pinPad = (r: Rider) => ({ k: 'btn' as const, mode: 'once' as const, label: r.secret ? 'POP IT!' : 'POP!', sub: r.secret ? 'Act natural' : 'You have the pin', tone: '#e5342b', lock: true, note: r.secret ? 'Shh! Only you know.' : 'Wait for a big pot. Not too long!' });
      g.pads(p => { const r = by.get(p)!; return holders.includes(r) ? pinPad(r) : { k: 'btn', mode: 'hold', label: 'GRAB ON!', sub: 'Press and hold', tone: '#2563d9', note: hidden ? 'Somebody has the pin' : `${r.rig.pin.p.name} has the pin!` }; });
      const names = holders.map(r => r.p.name).join(', ');
      if (hidden) { g.play('sting'); g.fx(holders.map(r => r.p), { m: 'YOU!', sub: 'You have the pin. Say nothing.', v: [30, 30, 30], ms: 1600 }); void g.say('pin.secret', { now: true }).catch(() => {}); await g.hud.big('WHO?', { sub: NB > 1 ? 'Somebody on each balloon has a pin' : 'One of you has the pin', secs: 1.7, c: '#ffd34d' }); }
      else {
        for (const r of holders) { r.p.spot++; g.fx(r.p, { m: 'THE PIN!', sub: 'You have it', f: '#e5342b', v: [80, 40, 80], s: 'chime', ms: 1300 }); }
        g.play('ding'); if (last) void g.say('pin.last', { now: true }).catch(() => {}); else if (NB === 1) void g.say('pin.who', { p: holders[0]!.p, now: true }).catch(() => {}); else void g.say('pin.more', { p: holders[0]!.p, q: holders[1]!.p, now: true }).catch(() => {});
        await g.hud.big(names, { sub: (NB > 1 ? 'have the pins' : 'has the pin') + (last ? '. Double points!' : ''), secs: 1.25, c: NB === 1 ? '#ffd34d' : '#ffd34d' });
      }
      g.hud.prompt('Hold to grab on!', undefined, true);
      await g.loop((_, t) => { const need = all.filter(r => awake(r) && (!holders.includes(r) || false)), ok = need.filter(r => r.st === 'hang').length; if (hidden) for (const r of holders) if (r.st === 'deck' && t > 0.2 + (r.p.slot % 4) * 0.12) grabQuiet(r); return (ok === need.length && t > 0.7) || t > (ride ? 2.4 : 4.5); });
      if (hidden) for (const r of holders) grabQuiet(r);

      // ---- up
      g.hud.prompt(null); g.play('inflate'); g.play('go', { vol: 0.5 }); t0 = g.ms; phase = 'fly'; for (const k of rigs) k.state = 'fly'; g.sound.hurry(1 + ride * 0.045);
      if (ride === 0) { g.hud.prompt(NB === 1 ? `Let go before ${holders[0]!.p.name} pops it!` : 'Let go before it pops!', undefined, true); g.later(3.2, () => { if (phase === 'fly') g.hud.prompt(null); }); }
      gauge.style.opacity = '1';
      let told = 0, creak = 0, quiet = false, missed = false, said = false, open = false;
      await g.loop((dt, t) => {
        const u = clamp(t / span); fill.style.height = u * 100 + '%'; fill.style.background = u > 0.8 ? '#e5342b' : u > 0.5 ? '#ff9a1f' : '#23994a'; dotEl.style.bottom = u * 94 + 3 + '%';
        if (!open && t > 1.1) { open = true; for (const r of holders) if (r.rig.state === 'fly') g.up(r.p, { lock: false }); }
        if (!missed && t > REGRAB + 0.3) { missed = true; for (const r of all) if (r.st === 'deck' && r !== r.rig.pin) { throwPad(r); g.fx(r.p, { m: 'Missed it!', sub: 'Throw things instead', ms: 1200 }); } }
        if (t - told > 0.34) {
          told = t; const tone = u > 0.8 ? '#e5342b' : u > 0.5 ? '#e87a12' : '#23994a';
          for (const r of all) { const k = r.rig; if (k.state !== 'fly') continue; if (r === k.pin) { if (t > 1.1 && !k.lunge) g.up(r.p, { sub: `${k.pot} points in the pot`, meter: u, note: u > 0.72 ? 'It is getting away!' : r.secret ? 'Shh! Only you know.' : 'Wait for a big pot. Not too long!' }); } else if (r.st === 'hang') g.up(r.p, { sub: `Let go for ${mine(r, t)}`, tone }); }
        }
        if ((creak += dt * (0.6 + u * u * 5)) > 1) { creak = 0; g.play(u > 0.7 ? 'stretch' : 'creak', { vol: 0.15 + u * 0.35, rate: 0.8 + u * 0.6 }); }
        if (!quiet && u > 0.7 && rigs.some(k => k.state === 'fly' && hanging(k).length)) { quiet = true; g.sound.dip(0.25, 0.8); }
        if (!said && u > 0.42 && ride % 2 === 0) { said = true; void g.say('pin.high').catch(() => {}); }
        return rigs.every(k => k.settled) && t > 1;
      });
      gauge.style.opacity = '0'; g.sound.dip(1, 0.5); g.hud.prompt(null);

      // ---- down. Everybody who fell has been falling all this time
      const fallers = all.filter(r => r.st === 'fall').sort((a, b) => a.x - b.x), m = fallers.length, wide = Math.min(NB === 1 ? 9.5 : 14, m * 1.8 * SC);
      fallers.forEach((r, i) => { r.tx = m === 1 ? 1.2 : (NB === 1 ? 2.2 : 1.6) + ((i + 0.5) / m - 0.5) * wide; r.tz = m > 8 ? 2.6 + (i % 3) * 1.5 : 3 + (i % 2) * 1.4; r.want = 2.2 + ((i * 5) % Math.max(1, m)) * (m > 8 ? 0.35 : 0.9); });
      for (const r of all) if (r.st === 'fall' && g.now - r.since > 1.4) g.up(r.p, { sub: 'Still falling' });
      const dry = all.filter(r => r.st === 'pants' || r.st === 'deck' || (r.st === 'hang' && !r.secret)).sort((a, b) => a.x - b.x), left = -Math.min(F * 0.8, 9.5), right = NB === 1 ? rigs[0]!.px - 1.9 * SC : -left, step = Math.min(1.9 * SC, (right - left) / Math.max(1, dry.length)), mid = NB === 1 ? Math.min(0, right - (step * dry.length) / 2) : 0;
      dry.forEach((r, i) => { r.tx = mid + (i - (dry.length - 1) / 2) * step; r.tz = dry.length > 9 ? (i % 2 ? -1.6 : -0.5) : -0.6; });
      for (const k of rigs) if (k.cowOn && k.pin.secret) { k.pin.tx = k.px; k.pin.tz = 0.2; }
      rigs.forEach((k, i) => { k.cowAt = g.now + 1.8 + i * 0.35; }); diveFrom = cy; diveT = 0; phase = 'dive'; if (m) { g.play('whistle', { rate: 0.5, vol: 0.6 }); } g.play('whoosh', { vol: 0.8 });
      const cows = rigs.filter(k => k.cowOn).length, busy = () => all.some(r => r.st === 'fall') || rigs.some(k => k.cowOn && k.pin.st !== 'flat');
      let laughed = false; await g.loop((_, t) => { if (!laughed && phase === 'after' && all.some(r => r.st === 'swim')) { laughed = true; g.play('laugh', { delay: 0.35, vol: 0.8 }); } return (t > 1.2 && !busy()) || t > 4; });
      if (cows) void g.say('pin.cow', { p: rigs.find(k => k.cowOn)!.pin.p }).catch(() => {});
      const lead = [...all].sort((a, b) => b.score - a.score)[0]!; if (lead.score > 0 && !last) g.hud.prompt(`${lead.p.name} leads with ${lead.score}`, undefined, true);
      await g.wait(cows ? 1.7 : m ? 1.35 : 1); if (!last) g.hud.prompt(null);
    }

    // ------------------------------------------------------------ the reckoning
    for (const r of all) r.score += Math.min(10, Math.floor(r.hits / 4));
    const order = g.rank(p => by.get(p)!.score), /* prizes go to people in the room, so a house robot in front is politely ignored */ first = order.map(o => o.filter(p => !isHouse(p))).find(o => o.length) ?? order[0]!, champ = by.get(first[0]!)!; g.rest('Look at the TV!'); g.sound.hurry(1);
    // the winner steps forward, wherever tonight has left them
    for (const q of all) { w.untag(q.u); if (q === champ) continue; q.mood = 'idle'; if (q.st === 'deck') q.tz = -1.5; }
    champ.tx = NB === 1 ? -0.6 : rigs[NB >> 1]!.x; champ.tz = 0.35; for (const q of all) if (q !== champ && q.st === 'deck' && Math.abs(q.tx - champ.tx) < 1.7 * SC) q.tx = champ.tx + (q.tx < champ.tx ? -1 : 1) * 1.9 * SC; if (champ.st !== 'deck') { if (champ.st === 'flat') champ.rig.cow.jolt(0.4); champ.y = Math.max(champ.y, DECK); champ.vy = 9; set(champ, 'deck'); }
    await g.hush(1.2); phase = 'end'; champ.mood = 'cheer';
    const cu = champ.u; w.look({ x: cu.x - 1, y: cu.y + 3.4, z: cu.z + 10.5, lx: cu.x, ly: cu.y + 1.5 * SC, lz: cu.z, fov: 30 }, 0.7); await g.wait(0.45);
    g.hit(cu, 3, champ.p.c); g.play('win'); g.play('cheer'); w.bits.confetti(cu.x, cu.y + 6, 2, 10, 120); w.tag(cu, `${champ.p.name} ${champ.score}`, { c: champ.p.c, size: 1.4 }); await g.wait(1.8);
    const bad = disasters.filter(d => !first.includes(d.r.p) && !isHouse(d.r.p)).sort((a, b) => b.weight - a.weight)[0], hero = feat as { r: Rider; got: number; victims: number } | null;
    const best = hero && hero.r === champ && hero.got > champ.score * 0.45 ? `Popped ${hero.victims === 1 ? 'one relative' : hero.victims + ' relatives'} for ${hero.got} points` : champ.falls === 0 && champ.score > 0 ? `${champ.score} points and never got wet` : champ.score > 0 ? `${champ.score} points, one thumb` : 'Nobody scored. Everybody is damp';
    g.finish({ order, best, worst: bad ? { p: bad.r.p, why: bad.why } : undefined });

    /** the traitor climbs on with everybody else, whatever their thumb is doing */
    function grabQuiet(r: Rider) { if (r.st !== 'deck') return; r.from = [r.x, r.y, r.z]; set(r, 'hang'); r.swv = g.rng.range(-1.6, 1.6); r.u.punch(0.3); }
  },
};
export default pin;
