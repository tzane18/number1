import * as THREE from 'three';
import { clamp, damp, lerp, plural, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { h } from '../ui/hud';
import type { Puppet } from '../world/puppet';
import { CAT_ASLEEP, CAT_AWAKE, COCK, disguise, DOOR, duck, GX, REST, room, slipper, THROWN, TIN, TIN_Z, wool, type Gran } from './_grandma_set';

/**
 * Don't Wake Grandma. Hold to creep along the carpet, let go the moment her snoring stumbles.
 * Whoever is still walking when she looks gets a slipper. Everything that makes a noise wakes her sooner:
 * a rubber duck, the cat's tail, and the relatives who are already at the tin and throwing wool.
 */
interface Creeper {
  p: Player; u: Puppet; x: number; y: number; z: number; vx: number; vy: number; spinV: number;
  st: 'creep' | 'fly' | 'dazed' | 'home'; daze: number; ramp: number; hops: number;
  /** every press and release with the time the thumb really moved */ hist: { t: number; v: boolean }[];
  busted: boolean; hits: number; lost: number; closest: number; crime: string; home: number; walked: number;
  hat: THREE.Group; hatK: number; from: { x: number; y: number; z: number } | null; seat: { x: number; z: number }; shown: number;
}
interface Shoe { o: THREE.Group; m: Puppet; to: Creeper | null; t: number; T: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; live: number }
interface Ball { o: THREE.Group; by: Player; t: number; x: number; y: number; z: number; hit: boolean; vx: number; vy: number }
type Phase = 'sleep' | 'warn' | 'stare' | 'end';

const START = DOOR + 0.7, GOAL = TIN - 1.5, LONG = GOAL - START, G = 24;
const HATS = 5;
let gran: Gran, napping: THREE.Object3D, tom: Puppet, catX = 0, catZ = 0;

const grandma: Round = {
  id: 'grandma', name: 'Don\'t Wake Grandma', how: 'Hold to creep. Let go when she stirs.', mood: 'nerve', thumb: 'btn', min: 2, max: 40, secs: 62, music: 'nerve', light: 'night',
  lines: {
    'grandma.title': [{ w: 'R', t: 'She has not missed since nineteen sixty two.' }, { w: 'D', t: 'She is so sweet when she is asleep.' }, { w: 'R', t: 'One tin. One Grandma. No survivors.' }, { w: 'D', t: 'Nobody breathe. I mean it.' }],
    'grandma.hit': [{ w: 'R', t: 'A slipper for {p}.' }, { w: 'R', t: 'That is footwear for {p}.' }, { w: 'R', t: '{p} moved.' }, { w: 'D', t: 'Right in the cardigan!' }, { w: 'R', t: 'Back to the door, {p}.' }],
    'grandma.many': [{ w: 'R', t: 'She has more slippers than feet.' }, { w: 'D', t: 'She did not even stand up!' }, { w: 'R', t: 'Magnificent. She throws in her sleep, you know.' }, { w: 'D', t: 'It is raining slippers!' }],
    'grandma.clean': [{ w: 'R', t: 'Nothing here but lampshades.' }, { w: 'D', t: 'What a lovely set of lamps.' }, { w: 'R', t: 'She does not remember buying that bucket.' }, { w: 'D', t: 'Nobody is suspicious. Nobody at all.' }],
    'grandma.duck': [{ w: 'R', t: 'Who leaves a duck there? Watch out, {p}.' }, { w: 'R', t: 'The duck has betrayed {p}.' }, { w: 'D', t: 'Oh no. Not the duck.' }],
    'grandma.cat': [{ w: 'R', t: 'That was the cat, {p}.' }, { w: 'D', t: 'That is not a hat. That is Colin!' }, { w: 'R', t: 'The cat will be writing to {p}.' }],
    'grandma.sneeze': [{ w: 'R', t: 'Bless you, madam.' }, { w: 'D', t: 'Bless you! Is everybody alive?' }, { w: 'R', t: 'The curtains have moved to France.' }],
    'grandma.first': [{ w: 'R', t: '{p} has reached the tin!' }, { w: 'R', t: 'A hand on the biscuits! It is {p}.' }, { w: 'D', t: 'They made it! Now they are throwing wool!' }],
    'grandma.tin': [{ w: 'R', t: 'It is a sewing kit.' }, { w: 'D', t: 'Buttons. It is always buttons.' }, { w: 'R', t: 'There have never been any biscuits.' }],
  },

  set(g) {
    gran = room(g); const w = g.world, n = g.players.length;
    catX = START + LONG * 0.47; catZ = 0;
    const c = w.prop(CAT_ASLEEP, 1.25, catX, 0.05, catZ, { still: true }); napping = c.mesh; w.every((_, t) => { napping.scale.y = 1 + Math.sin(t * 2) * 0.05; });
    tom = w.extra(CAT_AWAKE, '#ff8a1f'); tom.visible = false; tom.scale = 0.95; tom.place(catX, 0, catZ);
    // her own snoring, close up, is what the curtain opens on
    w.look({ x: GX - 6.5, y: 5.4, z: 12, lx: GX - 1, ly: 6.4, lz: 0, fov: 34 }, 0); w.spread(n > 12 ? 17 : 16);
  },

  async play(g) {
    const w = g.world, r = g.rng, n = g.players.length, sc = n > 22 ? 0.95 : n > 14 ? 1.05 : n > 7 ? 1.24 : n > 4 ? 1.4 : 1.6;
    let phase: Phase = 'sleep', lookAt = 0, warnAt = 0, warnFor = 1, judged = false, seq = 0, tEnd = 1e9, poke: { why: 'duck' | 'cat' | 'wool'; c?: Creeper; p?: Player } | null = null, wake = 0, slept = 0, fake = false, looks = 0, started = false, half = false;
    const cs: Creeper[] = [], balls: Ball[] = [], queue: Creeper[] = [], toys: { o: THREE.Group; x: number; c: Creeper; gone: number; vx: number; vy: number }[] = [];
    const lanes = r.shuffle(g.players.map((_, i) => i)), z0 = n > 14 ? -4.9 : n > 5 ? -4.2 : -3, z1 = n > 14 ? 4.7 : n > 5 ? 3.9 : 3;
    // one of each, then as many copies as we like
    const cupboard = <T extends THREE.Object3D>(o: T) => { o.visible = false; w.set.add(o); return o; }, hats = Array.from({ length: Math.min(HATS, n) }, (_, i) => cupboard(disguise(i))), pairs = ['#e2447e', '#3f7fc4', '#8a3fd1', '#f28a2e'].map(c => cupboard(slipper(1, c))), yarn = new Map<Player, THREE.Group>();
    g.players.forEach((p, i) => {
      const u = w.puppet(p), k = n === 1 ? 0.5 : lanes[i]! / (n - 1), z = lerp(z0, z1, k), x = START - (n > 14 ? (lanes[i]! % 3) * 0.3 : 0); u.scale = sc; u.place(x, 0.06, z); u.face = 1;
      const hat = hats[i % HATS]!.clone(); hat.visible = false; w.set.add(hat);
      cs.push({ p, u, x, y: 0, z, vx: 0, vy: 0, spinV: 0, st: 'creep', daze: 0, ramp: 0, hops: 0, hist: [], busted: false, hits: 0, lost: 0, closest: 0, crime: '', home: 0, walked: 0, hat, hatK: 0, from: null, seat: { x: 0, z: 0 }, shown: -1 });
    });
    const of = (p: Player) => cs.find(c => c.p === p)!;
    const prog = (c: Creeper) => clamp((c.x - START) / LONG), steps = (d: number) => Math.max(1, Math.round(d * 1.6));
    // somebody always meets the cat
    catZ = r.pick(cs).z; napping.position.z = catZ - 0.02; let catUp = 0, catBy: Creeper | null = null;
    // rubber ducks, only ever a few, however many people there are
    for (const c of r.shuffle(cs).slice(0, clamp(Math.round(n / 3), 2, 6))) { const o = duck(), x = START + LONG * r.range(0.24, 0.86); if (Math.abs(x - catX) < 1.4 && Math.abs(c.z - catZ) < 1) continue; o.scale.setScalar(0.95); w.add(o, x, 0.05, c.z + 0.12); toys.push({ o, x, c, gone: 0, vx: 0, vy: 0 }); }
    const shoes: Shoe[] = Array.from({ length: 12 }, (_, i) => { const o = pairs[i % 4]!.clone(), m = w.extra(CAT_AWAKE, '#000', 64); m.visible = false; m.scale = 0; m.place(0, -20, 0); o.visible = false; w.set.add(o); return { o, m, to: null, t: 0, T: 1, x: 0, y: -20, z: 0, vx: 0, vy: 0, vz: 0, live: 0 }; });
    // slippers follow their markers, so they turn up in the replay as well
    w.every(() => { for (const s of shoes) { s.o.visible = s.m.scale > 0.01; if (s.o.visible) { s.o.position.set(s.m.x, s.m.y, s.m.z); s.o.rotation.z = s.m.spin; s.o.scale.setScalar(s.m.scale); } } if (w.replaying) for (const c of cs) c.hat.visible = false; });

    // ---- what she is saying
    const bubble = h('div.card', { style: 'position:absolute;transform:translate(-100%,-50%);padding:calc(8*var(--u)) calc(34*var(--u)) calc(14*var(--u));font-size:calc(66*var(--u));font-weight:800;line-height:1.05;white-space:nowrap;opacity:0' }); g.hud.layer.append(bubble); const V = new THREE.Vector3(); let word = '', wordAt = 0;
    const speak = (t: string, hot = false) => { if (t === word) return; word = t; wordAt = g.now; bubble.textContent = t; bubble.style.opacity = t ? '1' : '0'; bubble.style.background = hot ? '#d8392f' : ''; bubble.style.color = hot ? '#fff' : ''; };

    // ---- phones
    const creepPad = (p: Player) => ({ k: 'btn' as const, mode: 'hold' as const, label: 'Hold!', sub: 'Let go if she stirs', tone: p.c, meter: 0, note: 'Get to the biscuit tin' });
    g.pads(creepPad);
    const places = () => { const s = [...cs].sort((a, b) => (a.home || 1e9) - (b.home || 1e9) || b.x - a.x); return new Map(s.map((c, i) => [c, i + 1])); };
    const tell = (label: string, sub: string, hot: boolean) => { const pl = places(); for (const c of cs) if (c.st !== 'home') g.up(c.p, { label, sub, tone: hot ? '#d8392f' : c.p.c, meter: prog(c), note: n > 1 ? `You are number ${pl.get(c)} of ${n}` : '' }); };

    // ---- the crime
    const heldAt = (c: Creeper, t: number) => { let v = false; for (const q of c.hist) if (q.t <= t) v = q.v; return v; };
    const bust = (c: Creeper) => { if (c.busted || c.st !== 'creep') return; c.busted = true; queue.push(c); };
    g.onInput = (p, i) => {
      const c = of(p); if (!c || typeof i.v !== 'number' || c.st === 'home') return;
      c.hist.push({ t: i.t!, v: i.v === 1 }); if (c.hist.length > 12) c.hist.shift();
      if (phase === 'stare' && judged && !half && i.v === 1 && i.t! >= lookAt + 350) bust(c);
    };
    const knock = (c: Creeper, back: number, how: number, up = 8.5) => {
      const d = Math.min(back / Math.sqrt(c.p.body.heft), c.x - START + 0.35), T = (2 * up) / G; c.st = 'fly'; c.busted = false; c.hops = 0; c.ramp = 0; c.vy = up; c.vx = -Math.max(1.2, d) / (T * 1.62); c.spinV = 9 + r.range(0, 4) + c.p.body.round * 3; c.u.mood = 'flail'; c.u.punch(-0.4); c.hatK = 0; if (phase === 'end') return; c.lost += Math.max(0, d);
      // it comes off in the air, like dignity
      g.moment(c.p, how + d);
    };
    const throwAt = (c: Creeper) => {
      const s = shoes.filter(q => !q.to).sort((a, b) => b.live - a.live)[0]; if (!s) return; gran.hand(V); s.x = V.x; s.y = V.y; s.z = V.z; s.to = c; s.t = 0; s.live = 0; s.T = clamp(Math.hypot(V.x - c.x, V.y) / 34, 0.24, 0.42); s.m.place(s.x, s.y, s.z); s.vx = s.x; s.vy = s.y; s.vz = s.z; gran.a.spin = 1.7; swing = 1; g.play('whoosh', { pan: 0.5, vol: 0.8 });
    };
    let stunned = false, ticking = false, rang = false, nagged = false, swing = 0, headTo = 0, tiltTo = 0, madTo = 0, armTo = REST;

    // ---- everything that moves
    g.during(dt => {
      const now = g.now; let walking = 0;
      for (const c of cs) {
        const u = c.u, on = c.p.on || !!c.p.bot;
        if (c.st === 'creep') {
          const go = started && phase !== 'end' && c.p.held && on && !c.busted; if (go) { walking++; c.ramp = Math.min(1, c.ramp + dt / 2.4); } else c.ramp = Math.max(0, c.ramp - dt * 5);
          const sp = go ? (0.58 + 0.82 * smooth(c.ramp)) * lerp(1, c.p.body.stride, 0.35) : 0; c.x += sp * dt; c.walked += sp * dt; c.closest = Math.max(c.closest, c.x);
          u.vx = sp * 2.7; u.vz = 0; u.vy = 0; u.face = 1; u.spin = damp(u.spin, 0, 12, dt); u.z = damp(u.z, c.z, 8, dt); c.y = 0;
          const danger = phase === 'stare' || phase === 'warn'; u.mood = go ? 'run' : danger ? (c.busted ? 'brace' : 'freeze') : 'idle';
          if (go && c.x >= GOAL) arrive(c);
        } else if (c.st === 'fly') {
          c.vy -= G * dt; c.y += c.vy * dt; c.x += c.vx * dt; u.spin += c.spinV * dt; u.vx = c.vx; u.vy = c.vy;
          if (c.x < START - 1.5) { c.x = START - 1.5; if (c.vx < -2) { g.play('thud', { vol: 0.6, pan: -0.8 }); w.shake(0.1); u.punch(-0.4); } c.vx = 0; }
          for (const o of cs) if (o !== c && o.st === 'creep' && c.y < 1.6 && Math.abs(o.x - c.x) < 0.5 && Math.abs(o.z - c.z) < 0.8 && now - o.daze > 0.6) { o.daze = now; o.u.jolt(-0.5); o.u.punch(-0.2); g.play('boing', { vol: 0.4 }); }
          if (c.y <= 0 && c.vy < 0) { c.y = 0; c.hops++; w.bits.burst('puff', c.x, 0.3, c.z, 5, { speed: 2.4 }); u.punch(-0.45); g.play(c.hops === 1 ? 'thud' : 'land', { vol: 0.7 / c.hops, pan: c.x / 12 }); if (c.hops < 3) { c.vy = 6 / c.hops; c.vx *= 0.72; } else { c.st = 'dazed'; c.daze = 1; c.vx = 0; c.x = Math.max(START - 0.4, c.x); u.spin = Math.atan2(Math.sin(u.spin), Math.cos(u.spin)); w.bits.burst('star', c.x, 2 * sc, c.z, 5, { speed: 2, up: 3 }); } }
        } else if (c.st === 'dazed') { c.daze -= dt; u.vx = u.vy = 0; u.mood = 'dizzy'; u.spin = damp(u.spin, 0, 7, dt); if (c.daze <= 0) { c.st = 'creep'; c.daze = 0; } }
        else if (c.st === 'home') {
          const t = now - c.home, a = clamp(t / 0.55), b = clamp((t - 1.5) / 0.6), f = c.from!;
          if (t < 1.5) { c.x = lerp(f.x, TIN, a); c.y = lerp(f.y, 2.15, a) + Math.sin(a * Math.PI) * 2.2; u.z = lerp(f.z, TIN_Z + 0.1, a); u.mood = a < 1 ? 'air' : 'cheer'; }
          else { c.x = lerp(TIN, c.seat.x, b); c.y = lerp(2.15, 0, b) + Math.sin(b * Math.PI) * 2.4; u.z = lerp(TIN_Z + 0.1, c.seat.z, b); u.mood = b < 1 ? 'air' : phase === 'end' ? (stunned ? 'freeze' : 'cheer') : c.shown > now ? 'cheer' : 'dance'; u.face = 1; }
          u.vx = u.vy = 0; if (c.p.taps > 0 && t > 2.1 && phase !== 'end') { c.p.taps = 0; if (balls.filter(q => q.by === c.p).length < 2) { let y = yarn.get(c.p); if (!y) yarn.set(c.p, (y = cupboard(wool(c.p.c)))); const o = y.clone(); o.visible = true; w.set.add(o); balls.push({ o, by: c.p, t: 0, x: c.x, y: 1.6, z: u.z, hit: false, vx: 0, vy: 0 }); u.punch(0.25); c.shown = now + 0.4; g.play('pop', { vol: 0.35 }); } }
        }
        u.x = c.x; u.y = c.y + 0.06;
        // the disguise
        const hide = c.st === 'creep' && !c.busted && phase === 'stare' && !(c.p.held && on); if (hide && c.hatK === 0) g.play('pop', { vol: 0.25, pan: c.x / 12 }); c.hatK = hide ? Math.min(1, c.hatK + dt * 7) : Math.max(0, c.hatK - dt * 6); c.hat.visible = c.hatK > 0.01; if (c.hat.visible) { const k = c.hatK, s = sc * clamp(u.w * 0.62, 0.62, 0.95) * Math.max(0.05, k + Math.sin(k * Math.PI) * 0.35); c.hat.position.set(c.x, u.y + u.tall - 0.2 * sc + (1 - k) * 0.9, u.z + 0.05); c.hat.scale.setScalar(s); c.hat.rotation.z = Math.sin(now * 2 + c.z) * 0.03; }
        // things underfoot
        if (c.st === 'creep' && c.p.held) {
          for (const t of toys) if (!t.gone && t.c === c && c.x > t.x - 0.35) { t.gone = now; t.vx = r.range(-2, 3); t.vy = 8; c.crime ||= 'duck'; g.play('squeak', { rate: 0.8 }); g.play('squeak', { delay: 0.16, rate: 1.25 }); u.punch(0.4); w.bits.burst('note', c.x, 1, c.z, 5, { speed: 2.5 }); g.fx(c.p, { m: 'SQUEAK!', sub: 'You trod on a duck', s: 'squeak', v: [40, 30, 90], ms: 1100 }); if (phase === 'sleep' && !poke) poke = { why: 'duck', c }; }
          if (!catUp && c.x > catX - 0.75 && c.x < catX + 0.6 && Math.abs(c.z - catZ) < 0.75) { catUp = now; catBy = c; c.crime ||= 'cat'; napping.visible = false; tom.visible = true; tom.place(catX, 0.3, catZ); tom.mood = 'flail'; g.play('squeak', { rate: 0.55 }); g.play('gasp', { delay: 0.1 }); u.punch(0.5); w.bits.burst('feather', catX, 1, catZ, 8, { colours: ['#ff8a1f', '#ffffff'], speed: 4 }); g.fx(c.p, { m: 'MEOW!', sub: 'That was a tail', s: 'squeak', v: [90, 40, 90], ms: 1200 }); g.spot(c.p, c.p.name, 1.8); void g.say('grandma.cat', { p: c.p }).catch(() => {}); if (phase === 'sleep') poke = { why: 'cat', c }; }
        }
      }
      if (walking && nagged) { nagged = false; g.hud.prompt(null); }
      if (started && !ticking && phase !== 'end' && tEnd - now < 10) { ticking = true; g.hud.timer(tEnd); }
      if (ticking && !rang && now > tEnd) { rang = true; g.hud.timer(null); }
      if (walking && r.chance(dt * Math.min(5, 1 + walking * 0.4))) g.play(r.chance(0.22) ? 'creak' : 'step', { vol: 0.16, rate: r.range(0.8, 1.3), pan: r.range(-0.6, 0.4) });
      // the cat goes where cats go: the highest warm place in the room
      if (catUp) { const t = clamp((now - catUp) / 1.05); gran.top(V); V.x -= 1.25; V.y -= 0.4; tom.x = lerp(catX, V.x, t); tom.z = lerp(catZ, V.z + 0.25, t); tom.y = lerp(0.3, V.y - 0.55, t) + Math.sin(t * Math.PI) * 4.4; tom.spin = t < 1 ? t * Math.PI * 4 : gran.b.spin; tom.vx = t < 1 ? 4 : 0; tom.face = t < 1 ? 1 : -1; if (t >= 1 && tom.mood === 'flail') { tom.mood = 'sit'; tom.punch(-0.4); gran.bonk(); g.play('land', { vol: 0.5 }); } }
      for (const t of toys) if (t.gone) { t.vy -= G * dt; t.o.position.x += t.vx * dt; t.o.position.y += t.vy * dt; t.o.position.z += dt * 3; t.o.rotation.z += 9 * dt; if (t.o.position.y < 0.05) { t.o.position.y = 0.05; t.vy *= -0.5; t.vx *= 0.6; if (now - t.gone > 1.6) t.o.visible = false; } }
      // slippers
      for (const s of shoes) {
        if (s.to) { s.t += dt; const k = clamp(s.t / s.T), c = s.to; s.x = lerp(s.vx, c.x + 0.3, k); s.y = lerp(s.vy, 1.25 * sc, k) + Math.sin(k * Math.PI) * 0.7; s.z = lerp(s.vz, c.u.z + 0.25, k); s.m.spin += dt * 24; s.m.scale = sc * 1.25;
          if (k >= 1) { s.to = null; s.live = 0.01; s.vx = r.range(1, 4); s.vy = r.range(6, 9); s.vz = r.range(1, 2.4); const at = { x: c.x, y: 0.5, z: c.u.z, tall: 1.5 * sc }; g.hit(at, n > 12 ? 1 : 2, c.p.c); g.play('splat', { rate: 0.7, pan: c.x / 12 }); w.bits.burst('bang', c.x + 0.2, 1.4 * sc, c.u.z + 0.5, 1, { colours: ['#ffffff'], speed: 0.1, up: 0, gravity: 0, life: 0.35, size: 1.7 * sc }); if (phase !== 'end') c.hits++; const back = 2.2 + (c.x - START) * 0.42; const b4 = c.x; knock(c, phase === 'end' ? 20 : back, phase === 'end' ? 0 : c.hits, phase === 'end' ? r.range(8, 13) : 8.5); if (phase !== 'end') g.fx(c.p, { m: 'SLIPPER!', sub: `Back ${plural(steps(Math.min(back, Math.max(0.6, b4 - START))), 'step')}`, f: '#d8392f', s: 'hurt', v: [140, 40, 60], ms: 1300 }); } }
        else if (s.live) { s.live += dt; s.vy -= G * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.m.spin += dt * (s.y > 0.45 ? 11 : 0); if (s.y < 0.38) { s.y = 0.38; s.vy = Math.abs(s.vy) > 3 ? -s.vy * 0.35 : 0; s.vx *= 0.5; s.vz *= 0.4; if (!s.vy) s.m.spin = damp(s.m.spin, Math.round(s.m.spin / (Math.PI * 2)) * Math.PI * 2, 14, dt); } if (s.live > 2.4) { s.m.scale = Math.max(0, s.m.scale - dt * 5); if (!s.m.scale) { s.live = 0; s.y = -20; } } }
        s.m.x = s.x; s.m.y = s.y; s.m.z = s.z;
      }
      // wool
      for (const b of [...balls]) { b.t += dt; if (!b.hit) { const k = clamp(b.t / 0.6); gran.mouth(V); b.o.position.set(lerp(b.x, V.x - 0.4, k), lerp(b.y, V.y + 0.9, k) + Math.sin(k * Math.PI) * 2, lerp(b.z, V.z + 0.6, k)); if (k >= 1) { b.hit = true; b.t = 0; b.vx = r.range(-5, 1); b.vy = r.range(2, 6); gran.bonk(); g.play('boing', { vol: 0.3, rate: 1.4, pan: 0.6 }); if (phase === 'sleep') { wake++; if (wake > 7 + homeN * 3 && now - slept > 1.3 && !poke) { poke = { why: 'wool', p: b.by }; wake = 0; } } } } else { b.vy -= G * dt; b.o.position.x += b.vx * dt; b.o.position.y += b.vy * dt; b.o.position.z += 2.5 * dt; if (b.o.position.y < 0) { b.o.removeFromParent(); balls.splice(balls.indexOf(b), 1); } } b.o.rotation.z -= dt * 9; }
      // her
      swing = Math.max(0, swing - dt * 5); const a = gran.a, b = gran.b; a.spin = swing > 0 ? damp(a.spin, THROWN, 26, dt) : damp(a.spin, armTo, 11, dt); gran.holding = armTo === COCK && swing < 0.25; a.z = damp(a.z, madTo, 12, dt); b.z = damp(b.z, headTo, 11, dt); b.spin = damp(b.spin, tiltTo, 9, dt);
      gran.mouth(V); const s = w.screen(V.x - 2.3 - (armTo === COCK ? 2.2 : 0), V.y + 1.1, V.z), age = Math.min(1, (now - wordAt) * 7); bubble.style.left = s.x + 'px'; bubble.style.top = s.y + 'px'; bubble.style.scale = String(0.6 + age * 0.4 + Math.sin(age * Math.PI) * 0.2);
    });

    let homeN = 0;
    const arrive = (c: Creeper) => {
      c.st = 'home'; c.home = g.now; c.from = { x: c.x, y: c.y, z: c.u.z }; const i = homeN++; c.seat = { x: 5.5 + (i % 5) * 1.17, z: 3.6 + Math.floor(i / 5) * 0.75 + (i % 2) * 0.35 }; c.x = Math.min(c.x, GOAL);
      g.sound.ladder(i, 0.7); g.play('ding'); g.pad(c.p, { k: 'btn', mode: 'tap', label: 'Throw wool!', sub: 'Wake her up. Be mean.', tone: c.p.c, note: i ? `You came ${['', 'second', 'third'][i] ?? 'number ' + (i + 1)}` : 'First to the tin!' }); g.fx(c.p, { m: i ? 'Made it!' : 'FIRST!', sub: 'You touched the tin', s: 'win', v: [60, 40, 60, 40, 160], ms: 1500 }); if (i < 3 || n <= 12) g.spot(c.p, i ? c.p.name : `${c.p.name} is first!`, i ? 1.4 : 2.4);
      if (!i) { w.slow = 0.35; g.later(0.8, () => { w.slow = 1; }); g.play('cheer'); g.hit({ x: TIN, y: 1.6, z: TIN_Z, tall: 1 }, 2, c.p.c); void g.say('grandma.first', { p: c.p, now: true }).catch(() => {}); if (n > 1) { tEnd = Math.min(tEnd, g.now + 13); ticking = true; g.hud.timer(tEnd); g.hud.prompt('Last chance to reach the tin!', undefined, true); g.sound.hurry(1.15); g.later(3, () => { if (phase !== 'end') g.hud.prompt(null); }); } }
    };
    const over = () => g.now >= tEnd || cs.every(c => c.st === 'home' || (!c.p.bot && !c.p.on));

    // ---- robots with nerves
    const mind = new Map<Player, { seq: number; at: number; up: number; again: number }>();
    g.botPlay = (p, dt, send) => {
      const c = of(p), b = p.bot!; if (!c || p.pad?.k !== 'btn') return false;
      if (c.st === 'home') { b.t -= dt; if (b.t <= 0) { b.t = r.range(0.16, 0.4); send({ n: 1, t: g.ms }); } return true; }
      let m = mind.get(p); if (!m) mind.set(p, (m = { seq: -1, at: 0, up: 1e9, again: 1e9 }));
      if (m.seq !== seq) {
        m.seq = seq; m.at = 1e9; m.up = 1e9; m.again = 1e9;
        if (phase === 'sleep') m.at = g.now + r.range(0.08, 0.35) + (1 - b.speed) * r.next() * 0.9;
        else if (phase === 'warn') { m.up = g.now + 0.24 + r.next() * 0.3 + (1 - b.skill) * r.next() * 0.75; if (r.chance(b.nerve * 0.3)) m.up = g.now + warnFor + r.range(-0.2, 0.75); else if (r.chance((1 - b.skill) * 0.16)) m.up = 1e9; if (half && r.chance((1 - b.skill) * 0.7)) m.again = g.now + r.range(0.1, 0.5); }
        else if (phase === 'stare' && r.chance((1 - b.skill) * 0.09)) m.again = g.now + r.range(0.6, 1.5);
      }
      if (phase === 'sleep' && !p.held && c.st === 'creep' && g.now > m.at) send({ v: 1, t: g.ms });
      if (p.held && g.now > m.up) { m.up = 1e9; send({ v: 0, t: g.ms }); }
      if (!p.held && g.now > m.again) { m.again = 1e9; send({ v: 1, t: g.ms }); }
      if (phase === 'stare' && c.st !== 'creep' && p.held) send({ v: 0, t: g.ms });
      return true;
    };

    // ---- what she does all night
    const eyes = (l: number, rr: number, secs: number) => { const a = gran.a, l0 = a.x, r0 = a.y; g.during((_, t) => { const k = secs ? clamp(t / secs) : 1; a.x = lerp(l0, l, k); a.y = lerp(r0, rr, k); return k >= 1; }); };
    const calm = () => { queue.length = 0; for (const c of cs) c.busted = false; phase = 'sleep'; seq++; slept = g.now; half = false; judged = false; gran.a.scale = 1; eyes(0, 0, 0.16); madTo = 0; headTo = 0; tiltTo = 0.1; armTo = REST; g.sound.dip(1, 0.4); speak('Zzz'); if (started) tell('Hold!', 'Let go if she stirs', false); };
    const sleep = async (secs: number) => { let breath = -1; await g.loop(() => { const t = g.now - slept, b = Math.floor(t / 1.6); if (b !== breath) { breath = b; g.play('snore', { pan: 0.5, vol: 0.8 }); gran.mouth(V); w.bits.burst('zed', V.x - 0.4, V.y + 1.6, V.z + 0.5, 2, { colours: ['#ffffff', '#cfd8ff'], speed: 0.9, up: 2.2, gravity: -0.4, drag: 0.6, life: 1.6, size: 0.55 }); } return !!poke || t > secs || over(); }); };
    const stir = async (secs: number, pretend: boolean) => {
      phase = 'warn'; seq++; warnAt = g.now; warnFor = secs; judged = false; g.sound.dip(0.06, 0.08); gran.a.scale = 2; gran.pop(); headTo = 0.3; tiltTo = -0.12; armTo = REST - 0.5; gran.bonk(); g.play('pop', { rate: 0.7 }); g.play('snore', { rate: 1.9, pan: 0.5 });
      const why = poke; poke = null; speak(why?.why === 'duck' ? 'A duck?' : why?.why === 'cat' ? 'Colin?' : why?.why === 'wool' ? 'Ow!' : r.pick(['Hm?', 'Wha?', 'Hrmf?', 'Eh?'])); eyes(0.14, 0, 0.3);
      if (why?.why === 'duck') { g.spot(why.c!.p, why.c!.p.name, 1.5); void g.say('grandma.duck', { p: why.c!.p }).catch(() => {}); } else if (why?.why === 'wool') g.bonus(why.p!, 20, 'You woke her up');
      if (pretend) { await g.wait(secs * r.range(0.65, 0.95)); speak(r.pick(['Mm. Trifle.', 'Not now, Derek.', 'More gravy.', 'Bingo.'])); gran.a.scale = 5; eyes(0, 0, 0.1); await g.wait(0.45); calm(); return; }
      await g.wait(secs);
    };
    const stare = async (sweep: number) => {
      phase = 'stare'; half = false; seq++; looks++; lookAt = g.ms; judged = false; queue.length = 0; for (const c of cs) c.busted = false;
      const J = lookAt + 350, a = gran.a, b = gran.b; eyes(1, looks === 1 ? 0.12 : 1, 0.07); a.scale = 2; madTo = 0.55; headTo = 1; tiltTo = 0; armTo = COCK; b.x = 4.8; speak(''); g.play('sting'); w.punch(0.8); w.shake(0.12);
      const lit = g.now; g.during(() => { b.y = Math.min(1, (g.now - lit) * 6); return phase !== 'stare' || b.y >= 1; });
      if (started) tell('Freeze!', 'She is looking', true);
      await g.wait(0.72);
      // the verdict: only the moment the thumb left the glass counts, not when we heard about it
      for (const c of cs) if (c.st === 'creep' && (c.p.on || c.p.bot) && (heldAt(c, J) || c.p.held)) bust(c);
      judged = true; const guilty = queue.length; let caught = 0; const seen: Creeper[] = [];
      if (guilty) { madTo = 1; a.scale = 4; speak(guilty > 3 ? r.pick(['ALL OF YOU!', 'EVERYBODY OUT!', 'I CAN COUNT!', 'SHOES OFF!']) : r.pick(['OI!', 'I SAW THAT!', 'HANDS OFF!', 'BED! NOW!']), true); g.play('gasp'); }
      // somebody innocent gets a very long look
      const clean = cs.filter(c => c.st === 'creep' && !c.busted), sus = clean.length && !guilty && looks > 1 ? of(g.leastSeen(clean.map(c => c.p))) : null; let held = 0, next = 0; const x0 = 4.8, x1 = START - 0.8, speed = (x0 - x1) / sweep;
      await g.loop((dt, t) => {
        if (sus && b.x <= sus.x && held < 0.85) { if (!held) { g.spot(sus.p, sus.p.name + '?', 1.1); speak(r.pick(['Hmmm.', 'Is that a lamp?', 'I know those shoes.'])); tiltTo = 0.22; headTo = 1.4; } held += dt; b.x = damp(b.x, sus.x, 9, dt); }
        else { if (held >= 0.85 && tiltTo) { tiltTo = 0; headTo = 1; speak(''); } b.x = Math.max(x1, b.x - speed * dt); }
        // she gets them as the light passes, and anybody who twitches behind it as well
        queue.sort((p, q) => q.x - p.x); const c = queue.find(q => b.x <= q.x + 0.3);
        if (c && g.now > next) { queue.splice(queue.indexOf(c), 1); if (Math.abs(b.x - c.x) > 2) b.x = c.x; next = g.now + (n > 12 ? 0.1 : 0.17); throwAt(c); seen.push(c); if (++caught <= 4) g.spot(c.p, c.p.name, 1.6); if (caught > guilty) { madTo = 1; a.scale = 4; speak('AND YOU!', true); } }
        return (b.x <= x1 && !queue.length && !shoes.some(s => s.to) && t > sweep) || t > sweep + 3;
      });
      if (caught >= 3) void g.say('grandma.many').catch(() => {}); else if (caught) void g.say('grandma.hit', { p: seen[0]!.p }).catch(() => {}); else if (looks > 1) void g.say('grandma.clean').catch(() => {});
      if (caught) await g.wait(0.35);
      b.y = 0;
    };
    const sneeze = async () => {
      phase = 'warn'; seq++; warnFor = 1.9; warnAt = g.now; judged = false; poke = null; g.sound.dip(0.06, 0.1); gran.a.scale = 3; gran.pop(); eyes(0.3, 0.3, 0.2); tiltTo = -0.3; headTo = -0.7; speak('Ah...'); g.play('gasp'); w.look({ fov: 27 }, 1.7);
      // in goes the air, and everybody on the carpet with it
      g.during((dt, t) => { for (const c of cs) if (c.st === 'creep') { c.x = Math.max(c.x, Math.min(GOAL - 0.4, c.x + dt * 0.55)); c.u.jolt(dt * 1.2); } if (r.chance(dt * 24)) w.bits.burst('paper', r.range(-9, 2), r.range(0.3, 4), r.range(-2, 5), 1, { colours: ['#ffffff', '#cfd8ff', '#f3a5b5'], dx: 1, speed: 6, up: 0.4, gravity: 0, life: 0.9, size: 0.16 }); return t > 1.75; });
      g.later(0.65, () => { speak('Aah...'); g.play('stretch', { rate: 0.8 }); tiltTo = -0.42; }); g.later(1.3, () => { speak('AAAH...', true); g.play('stretch', { rate: 1.3 }); headTo = -1.1; });
      await g.wait(1.95);
      phase = 'stare'; seq++; lookAt = g.ms; judged = false; const J = lookAt + 350; speak('CHOOOO!', true); gran.a.scale = 3; eyes(0, 0, 0.03); headTo = 1.9; tiltTo = 0.25; g.play('bang'); g.play('wind', { vol: 1 }); g.play('crash', { delay: 0.1, vol: 0.5 }); w.shake(0.6); gran.mouth(V);
      const mx = V.x, my = V.y, mz = V.z; g.during((_, t) => { w.bits.burst('puff', mx - 1, my, mz + 0.6, 2, { dx: -1.7, dy: -0.5, dz: 0.15, speed: 13, spread: 0.3, up: 1.2, size: 0.85, life: 0.8, drag: 0.9 }); w.bits.burst('drop', mx - 1, my, mz + 0.6, 2, { dx: -1.4, dy: -0.35, speed: 12, spread: 0.4, up: 2, size: 0.3, life: 1.2, colours: ['#c9f0ff', '#e6fbff'], gravity: 7 }); return t > 0.7; });
      await g.wait(0.7); judged = true; let blown = 0;
      for (const c of cs) if (c.st === 'creep') { if ((c.p.on || c.p.bot) && (heldAt(c, J) || c.p.held)) { blown++; const back = 3 + (c.x - START) * 0.5; c.crime = 'sneeze'; knock(c, back, 2, r.range(9, 12)); c.u.y = 0.1; g.fx(c.p, { m: 'ACHOO!', sub: 'You are over there now', f: '#c9f0ff', s: 'hurt', v: [200], ms: 1300 }); if (blown <= 4) g.spot(c.p, c.p.name, 1.6); } else { const to = Math.max(START, c.x - 0.7), f = c.x; c.u.jolt(-0.6); g.during((_, t) => { if (c.st !== 'creep') return true; c.x = lerp(f, to, smooth(t / 0.4)); return t > 0.4; }); } }
      await g.wait(0.5); void g.say('grandma.sneeze').catch(() => {}); w.look(wide, 1); headTo = 0; await g.wait(0.7); speak('Pardon me.'); gran.a.scale = 5; await g.wait(0.7);
    };

    // ---- lights down
    calm(); gran.a.x = gran.a.y = 0; const wide = { x: -0.7, y: 14.2, z: 26.6, lx: -0.7, ly: 4.65, lz: 0, fov: 30.5 };
    g.play('snore', { vol: 1, pan: 0.4 }); await g.wait(1.1); g.play('bell'); w.look(wide, 1.5); await g.wait(0.95); speak(''); g.hud.prompt('Creep to the biscuit tin!', 'Hold to creep. Let go when she stirs.'); await g.wait(0.45); w.tagAll(g.players, 6); if (n > 12) g.later(4.4, () => { for (const c of [...cs].sort((a, b) => b.x - a.x).slice(0, 4)) g.spot(c.p, c.p.name, 1.4); });
    await g.wait(0.4); started = true; const t0 = g.now; tEnd = t0 + 47; g.play('go', { vol: 0.4 }); calm(); g.later(3, () => g.hud.prompt(null));
    g.later(9, () => { if (cs.every(c => c.walked < 0.2)) nagged = true; if (nagged) g.hud.prompt('Hold your phone to creep!', undefined, true); });

    let k = 0, sneezed = false, wasFake = false;
    while (!over()) {
      const late = clamp((g.now - t0) / 40), len = k === 0 ? 3.6 : r.range(lerp(2.8, 1.6, late), lerp(4.4, 2.9, late));
      await sleep(wasFake ? len * 0.6 : len); if (over()) break;
      if (!sneezed && !poke && g.now - t0 > 13 && tEnd - g.now > 7) { sneezed = true; await sneeze(); calm(); k++; continue; }
      fake = !poke && k > 0 && !wasFake && r.chance(0.32); wasFake = fake;
      await stir(k === 0 ? 1.1 : lerp(1, 0.72, late), fake); if (fake) continue;
      await stare(lerp(1.35, 0.9, late));
      // the eyes close. Nearly.
      if (k > 1 && !over() && r.chance(0.42)) { half = true; phase = 'warn'; seq++; warnFor = 0.95; gran.a.scale = 2; madTo = 0.2; headTo = 0.25; armTo = REST; eyes(0.2, 0.26, 0.2); speak('...'); await g.wait(0.95); await stare(0.85); }
      calm(); k++;
    }

    // ---- the end of the night
    phase = 'end'; seq++; g.hud.timer(null); g.hud.prompt(null); g.sound.hurry(1); speak(''); for (const c of cs) c.busted = false;
    const zero = Math.min(...cs.filter(c => c.home).map(c => c.home)), order = g.rank(p => { const c = of(p); return c.home ? 1e6 - (c.home - zero) * 1000 : Math.max(c.x, START) * 1000; }, g.players, 50), champ = of(order[0]![0]!), won = homeN > 0, moved = cs.some(c => c.walked > 0.3);
    g.pads({ k: 'wait', msg: won ? 'Open the tin!' : 'Nobody move!', sub: 'Look at the TV', up: true }); gran.a.scale = 1; eyes(0, 0, 0.2); headTo = 0; madTo = 0; armTo = REST; gran.b.y = 0;
    await g.loop((_, t) => t > (won && g.now - champ.home < 2.2 ? 1.6 : 0.3));
    if (champ.st === 'home') { champ.seat = { x: TIN - 1.75, z: TIN_Z + 0.9 }; champ.home = g.now - 1.5; }
    w.look({ x: TIN - 0.4, y: 9.6, z: 21, lx: TIN + 0.9, ly: 4.7, lz: 0, fov: 30 }, 1.2);
    if (won) w.tag(champ.u, champ.p.name, { c: champ.p.c, size: 1.2 });
    g.during((_, t) => { gran.tin.rotation.z = Math.sin(t * 38) * 0.025 * clamp(t / 1.4); gran.lid.position.y = 1.05 + Math.abs(Math.sin(t * 19)) * 0.06 * clamp(t / 1.4); return t > 1.6; });
    await g.hush(1.65); gran.tin.rotation.z = 0;
    g.play('pop'); g.play('win'); g.hit({ x: TIN, y: 1.8, z: TIN_Z, tall: 0.6 }, 2, '#ffc61a'); g.during((dt, t) => { const l = gran.lid; l.position.y = 1.05 + 13 * t - 11 * t * t; l.position.x = -2.2 * t; l.position.z = 1.6 * t; l.rotation.z += dt * 9; return l.position.y < -0.9; });
    g.during((_, t) => { w.bits.burst(r.chance(0.5) ? 'coin' : 'dot', TIN, 2.1, TIN_Z, 5, { speed: 3.4, up: 12, spread: 1, size: 0.44, life: 2.6, floor: 0.1 }); return t > 0.9; });
    champ.u.punch(0.5); await g.wait(0.55); w.tag(champ.u, 'Buttons?!', { c: champ.p.c, size: 1.5 }); await g.wait(0.25); void g.say('grandma.tin', { now: true }).catch(() => {});
    stunned = true; await g.wait(1.25);
    // a beat of silence. Then the owner of the buttons
    g.sound.dip(0.04, 0.1); eyes(1, 1, 0.05); gran.pop(); gran.a.scale = 2; madTo = 0.5; headTo = 0.9; g.play('sting', { rate: 0.8 }); await g.wait(0.85);
    stunned = false; madTo = 1; gran.a.scale = 4; headTo = 1.5; armTo = COCK; speak('MY BUTTONS!', true); w.look(wide, 0.45); w.shake(0.45); g.play('horn', { rate: 0.6 }); await g.wait(0.4);
    const run = cs.filter(c => c.st !== 'home' && c !== champ).sort((a, b) => b.x - a.x); for (const c of run) { if (c.st !== 'creep') { c.st = 'creep'; c.y = 0; c.u.spin = 0; } c.busted = true; }
    let i = 0, due = 0; await g.loop((_, t) => { while (i < run.length && t >= due) { if (!shoes.some(s => !s.to)) break; throwAt(run[i++]!); due += Math.min(0.14, 1.1 / run.length); } return t > 3 || (i >= run.length && !shoes.some(s => s.to)); });
    g.hit(champ.u, 3, champ.p.c); g.play('cheer'); w.bits.confetti(TIN - 2, 9, 3, 14, 140); g.sound.dip(1, 0.4); speak(''); w.tag(champ.u, won ? champ.p.name : moved ? `${champ.p.name} got closest` : 'Good night!', { c: champ.p.c, size: 1.4 });
    if (champ.st !== 'home') { champ.busted = false; champ.u.mood = 'cheer'; } await g.wait(1.5);

    // ---- prizes
    const lead = new Set(order[0]!), sad = cs.filter(c => !lead.has(c.p) && (c.hits || c.lost > 0.5)).sort((a, b) => b.lost + b.hits * 0.8 - (a.lost + a.hits * 0.8))[0] ?? cs.filter(c => !lead.has(c.p)).sort((a, b) => a.walked - b.walked)[0];
    const near = (c: Creeper) => steps(Math.max(0, GOAL - c.closest)), NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'], num = (q: number) => NUM[q] ?? String(q);
    const why = !sad ? '' : sad === catBy ? 'Stood on the cat, who has kept notes' : sad.hits >= 3 ? `${num(sad.hits)} slippers. Learned nothing.` : sad.hits && near(sad) <= 4 && !sad.home ? `Got the slipper ${plural(near(sad), 'step')} from the tin` : sad.crime === 'sneeze' ? 'Sneezed across an entire carpet' : sad.crime === 'duck' && sad.hits ? 'Betrayed by a rubber duck, then slippered' : sad.lost > 1 ? `Walked ${num(steps(sad.lost)).toLowerCase()} steps. Backwards. Through the air.` : 'Is still admiring the doormat';
    g.finish({ order, best: !moved ? 'Let Grandma have a lovely sleep' : won ? (champ.hits ? `First to the buttons, after ${plural(champ.hits, 'slipper')}` : 'First to the buttons, never once slippered') : `Got within ${plural(near(champ), 'step')} of the tin`, worst: sad ? { p: sad.p, why } : undefined });
  },
};
export default grandma;
