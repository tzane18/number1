import * as THREE from 'three';
import { clamp, damp, lerp, plural, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { h } from '../ui/hud';
import type { Puppet } from '../world/puppet';
import { CAT_ASLEEP, CAT_AWAKE, COCK, disguise, DOOR, duck, GX, REST, room, shoeLights, slipper, THROWN, TIN, TIN_Z, wool, type Gran, type Room } from './_grandma_set';

/**
 * Don't Wake Grandma. Hold to creep along the carpet, let go the moment her snoring stumbles.
 * Whoever is still walking when she looks gets a slipper. Everything that makes a noise wakes her sooner:
 * a rubber duck, the cat's tail, and the relatives who are already at the tin and throwing wool.
 * `x` is the honest distance walked. Where somebody stands on the carpet is worked out from it: the start is a
 * staggered block, so that thirty people can find themselves, and it melts away before the tin.
 */
interface Creeper {
  p: Player; u: Puppet; /** where they are drawn */ sx: number; off: number; row: number; glow: number; x: number; y: number; z: number; vx: number; vy: number; spinV: number;
  st: 'creep' | 'fly' | 'dazed' | 'home'; daze: number; ramp: number; hops: number;
  /** every press and release with the time the thumb really moved */ hist: { t: number; v: boolean }[];
  busted: boolean; hits: number; lost: number; closest: number; crime: string; home: number; walked: number;
  hat: THREE.Group; hatK: number; from: { x: number; y: number; z: number } | null; seat: { x: number; z: number }; shown: number;
}
interface Shoe { o: THREE.Group; m: Puppet; to: Creeper | 'bird' | null; t: number; T: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; live: number }
interface Ball { o: THREE.Group; by: Player; t: number; x: number; y: number; z: number; hit: boolean; vx: number; vy: number }
type Phase = 'sleep' | 'warn' | 'stare' | 'end';

const START = DOOR + 0.7, GOAL = TIN - 1.5, LONG = GOAL - START, G = 24;
const HATS = 5, EDGE = 12.4;
/** the whole room from the sofa, `half` units to each side, always with her chair on the right */
const sofa = (half: number) => { const d = half / 13.7, ly = 4.65 - (1 - d) * 1.2; return { x: EDGE - half, y: ly + 9.55 * d, z: 26.6 * d, lx: EDGE - half, ly, lz: 0, fov: 30.5 }; };
let gran: Gran, stage: Room, napping: THREE.Object3D, tom: Puppet, catX = 0, catZ = 0;

const grandma: Round = {
  id: 'grandma', name: 'Don\'t Wake Grandma', how: 'Hold to creep. Let go when she stirs.', mood: 'nerve', thumb: 'btn', min: 2, max: 40, secs: 60, music: 'sneaky', light: 'night',
  editions: [
    { id: 'disco', name: 'The Disco Slippers', note: 'Lights out. Your shoes glow when you move.' },
    { id: 'two', name: 'Two Grandmas', note: 'Two armchairs. Two sisters. They take turns.' },
    { id: 'coffee', name: 'Grandma Has Had Coffee', note: 'She wakes up twice as often.' },
  ],
  lines: {
    'grandma.title': [{ w: 'R', t: 'She has not missed since nineteen sixty two.' }, { w: 'D', t: 'She is so sweet when she is asleep.' }, { w: 'R', t: 'One tin. One Grandma. No survivors.' }, { w: 'D', t: 'Tiptoes, everybody. Quieter tiptoes.' }],
    'grandma.hit': [{ w: 'R', t: 'A slipper for {p}.' }, { w: 'R', t: 'Size seven. Delivered to {p}.' }, { w: 'R', t: '{p} moved.' }, { w: 'D', t: 'Right in the cardigan!' }, { w: 'R', t: 'Back to the door, {p}.' }],
    'grandma.many': [{ w: 'R', t: 'She has more slippers than feet.' }, { w: 'D', t: 'She did not even stand up!' }, { w: 'R', t: 'Magnificent. She throws in her sleep, you know.' }, { w: 'D', t: 'Somebody count her arms.' }],
    'grandma.clean': [{ w: 'R', t: 'Nothing here but lampshades.' }, { w: 'D', t: 'What a lovely set of lamps.' }, { w: 'R', t: 'She does not remember buying that bucket.' }, { w: 'D', t: 'Nobody is suspicious. Nobody at all.' }],
    'grandma.duck': [{ w: 'R', t: 'The duck has betrayed {p}.' }, { w: 'R', t: 'The duck was a double agent, {p}.' }, { w: 'D', t: 'Oh no. Not the duck.' }],
    'grandma.cat': [{ w: 'R', t: 'That was the cat, {p}.' }, { w: 'D', t: 'That is not a hat. That is Colin!' }, { w: 'R', t: 'The cat will be writing to {p}.' }],
    'grandma.sneeze': [{ w: 'R', t: 'Bless you, madam.' }, { w: 'D', t: 'Bless you! Is everybody alive?' }, { w: 'R', t: 'The curtains have moved to France.' }],
    'grandma.clock': [{ w: 'R', t: 'It has been twelve o clock since Tuesday.' }, { w: 'D', t: 'Who winds that thing?' }, { w: 'R', t: 'The cuckoo is also not a professional.' }],
    'grandma.first': [{ w: 'R', t: '{p} has reached the tin!' }, { w: 'R', t: 'A hand on the biscuits! It is {p}.' }, { w: 'D', t: 'They made it! Now be annoying!' }],
    'grandma.tin': [{ w: 'R', t: 'It is a sewing kit.' }, { w: 'D', t: 'Buttons. It is always buttons.' }, { w: 'R', t: 'There have never been any biscuits.' }],
  },

  set(g) {
    stage = room(g); gran = stage.grans[0]!; const w = g.world, n = g.players.length;
    const c = w.prop(CAT_ASLEEP, 1.45, 0, 0.05, 0, { still: true }); napping = c.mesh; w.every((_, t) => { napping.scale.y = 1 + Math.sin(t * 2) * 0.05; });
    tom = w.extra(CAT_AWAKE, '#ff8a1f'); tom.visible = false; tom.scale = 0.95; tom.place(0, 0, 0);
    // past the end of the wallpaper there is only more wallpaper
    if (g.edition === 'coffee') w.scene.background = new THREE.Color('#d99c48'); else if (g.edition === 'two') w.scene.background = new THREE.Color('#5a3557');
    // lights out: only the fire, the mirror ball and everybody's shoes
    if (g.edition === 'disco') { w.sun.intensity = 0.4; for (const l of w.scene.children) if (l instanceof THREE.HemisphereLight) l.intensity = 0.62; }
    // her own snoring, close up, is what the curtain opens on
    w.look({ x: GX - 6.5, y: 5.4, z: 12, lx: GX - 1, ly: 6.4, lz: 0, fov: 34 }, 0); w.spread(n > 12 ? 17 : 16);
  },

  async play(g) {
    const w = g.world, r = g.rng, n = g.players.length, sc = n > 22 ? 1.1 : n > 14 ? 1.2 : n > 7 ? 1.45 : n > 4 ? 1.6 : 1.8, folk = new Set(g.cast), two = stage.grans.length > 1, coffee = g.edition === 'coffee', brisk = (coffee ? 0.55 : 1) * g.span(0.85, 1, 1) * g.tough(1.2, 1, coffee ? 1.05 : 0.85);
    /** the carpet is always the same length, so a long night means shorter steps. `ramp` stretches whatever builds up */
    const PACE = g.span(2, 1, 0.6), ramp = g.span(0.5, 1, 1.7), said = new Set<string>();
    /** milliseconds between her eyes opening and the moment every thumb has to be off the glass */
    const grace = (c: Creeper) => g.tough(600, 350, 300) + g.kind(c.p, 0, 250);
    let phase: Phase = 'sleep', lookAt = 0, warnAt = 0, warnFor = 1, judged = false, seq = 0, tEnd = 1e9, poke: { why: 'duck' | 'cat' | 'wool' | 'clock'; c?: Creeper; p?: Player } | null = null, wake = 0, slept = 0, fake = false, looks = 0, started = false, half = false, quiet = false, closeUp = false, follow = false, swelling = false, saidAt = -9, birdAt = 0, birdHit = 0, birdV = { x: 0, y: 0 };
    const cs: Creeper[] = [], balls: Ball[] = [], queue: Creeper[] = [], toys: { o: THREE.Group; x: number; c: Creeper; gone: number; vx: number; vy: number }[] = [];
    const lanes = r.shuffle(g.players.map((_, i) => i)), z0 = two ? -2.3 : n > 7 ? -4.7 : -3.4, z1 = n > 7 ? 4.2 : 3.6;
    // they start in a block of rows, the back row first
    const cols = n > 22 ? 5 : n > 14 ? 4 : n > 7 ? 3 : n > 4 ? 2 : 1, rows = Math.ceil(n / cols), gap = n > 14 ? 1.2 : 1.4;
    const say = (key: string, p?: Player) => { if (g.now - saidAt < 4.5 || (p && !folk.has(p))) return; saidAt = g.now; void g.say('grandma.' + key, { p }).catch(() => {}); };
    // one of each, then as many copies as we like
    const cupboard = <T extends THREE.Object3D>(o: T) => { o.visible = false; w.set.add(o); return o; }, hats = Array.from({ length: Math.min(HATS, n) }, (_, i) => cupboard(disguise(i))), pairs = ['#e2447e', '#3f7fc4', '#8a3fd1', '#f28a2e'].map(c => cupboard(slipper(1, c))), yarn = new Map<Player, THREE.Group>();
    g.players.forEach((p, i) => {
      const u = w.puppet(p), q = lanes[i]!, rw = Math.floor(q / cols), here = Math.min(cols, n - rw * cols), z = lerp(z0, z1, n === 1 ? 0.5 : q / (n - 1)), row = lerp(z0, z1, rows === 1 ? 0.5 : rw / (rows - 1)), off = ((q % cols) - (here - 1) / 2) * gap + (cols > 1 ? (rw % 2 ? 0.24 : -0.24) * gap : 0) + (n > 14 ? 0.55 : 0), x = START; u.scale = sc; u.place(x + off, 0.06, row); u.face = 1;
      const hat = hats[i % HATS]!.clone(); hat.visible = false; w.set.add(hat);
      cs.push({ p, u, sx: x + off, off, row, glow: 0, x, y: 0, z, vx: 0, vy: 0, spinV: 0, st: 'creep', daze: 0, ramp: 0, hops: 0, hist: [], busted: false, hits: 0, lost: 0, closest: 0, crime: '', home: 0, walked: 0, hat, hatK: 0, from: null, seat: { x: 0, z: 0 }, shown: -1 });
    });
    const of = (p: Player) => cs.find(c => c.p === p)!;
    /** something she has not said tonight */
    const remark = (l: string[]) => { let i = l.indexOf(r.pick(l)); for (let k = 1; k < l.length && said.has(l[i]!); k++) i = (i + 1) % l.length; said.add(l[i]!); return l[i]!; };
    const prog = (c: Creeper) => clamp((c.x - START) / LONG), steps = (d: number) => Math.max(1, Math.round(d * 1.6));
    const drawX = (c: Creeper, x: number) => x + c.off * (1 - clamp((x - START) / LONG) ** 2), drawZ = (c: Creeper, x: number) => lerp(c.row, c.z, smooth(clamp(((x - START) / LONG) * 1.7)));
    const real = cs.filter(c => folk.has(c.p));
    // somebody always meets the cat, and it is never in the same place
    let catUp = 0, catBy: Creeper | null = null; { const c = r.pick(real), x = START + LONG * r.range(0.46, 0.7); catX = drawX(c, x) + 0.3; catZ = drawZ(c, x); napping.position.set(catX, 0.05, catZ - 0.02); }
    // rubber ducks, only ever a few, however many people there are
    for (const c of [...r.shuffle(real), ...r.shuffle(cs.filter(q => !folk.has(q.p)))].slice(0, clamp(Math.round(n / 3), 2, 6))) { const o = duck(), x = START + LONG * r.range(0.22, 0.88), X = drawX(c, x), Z = drawZ(c, x); if (Math.abs(X - catX) < 1.8 && Math.abs(Z - catZ) < 1.2) continue; o.scale.setScalar(1.1); w.add(o, X + 0.3, 0.05, Z + 0.12); w.film(o); toys.push({ o, x, c, gone: 0, vx: 0, vy: 0 }); }
    w.film(stage.lid);
    if (g.edition === 'disco') { shoeLights(w, cs.map(c => ({ c: c.p.c, at: o => { o.x = c.u.x; o.y = c.u.y; o.z = c.u.z; return c.glow; } }))); if (g.sound.hasMusic('dance')) g.sound.music('dance'); }
    const shoes: Shoe[] = Array.from({ length: 12 }, (_, i) => { const o = pairs[i % 4]!.clone(), m = w.extra(CAT_AWAKE, '#000', 64); m.visible = false; m.scale = 0; m.place(0, -20, 0); o.visible = false; w.set.add(o); return { o, m, to: null, t: 0, T: 1, x: 0, y: -20, z: 0, vx: 0, vy: 0, vz: 0, live: 0 }; });
    // slippers follow their markers, so they turn up in the replay as well
    w.every(() => { for (const s of shoes) { s.o.visible = s.m.scale > 0.01; if (s.o.visible) { s.o.position.set(s.m.x, s.m.y, s.m.z); s.o.rotation.z = s.m.spin; s.o.scale.setScalar(s.m.scale); } } if (w.replaying) { stage.medal.visible = false; for (const c of cs) c.hat.visible = false; } });

    // ---- what she is saying
    const bubble = h('div.card', { style: 'position:absolute;transform:translate(-100%,-50%);padding:calc(8*var(--u)) calc(34*var(--u)) calc(14*var(--u));font-size:calc(66*var(--u));font-weight:800;line-height:1.05;white-space:nowrap;opacity:0' }); g.hud.layer.append(bubble); const V = new THREE.Vector3(); let word = '', wordAt = 0, wide0 = 0;
    const speak = (t: string, hot = false) => { if (t === word) return; word = t; wordAt = g.now; bubble.textContent = t; wide0 = bubble.offsetWidth; bubble.style.opacity = t ? '1' : '0'; bubble.style.background = hot ? '#d8392f' : ''; bubble.style.color = hot ? '#fff' : ''; };

    // ---- phones
    const creepPad = (p: Player) => ({ k: 'btn' as const, mode: 'hold' as const, label: 'Hold!', sub: 'Let go if she stirs', tone: p.c, meter: 0, note: 'Get to the biscuit tin' });
    g.pads(creepPad);
    const places = () => { const s = [...cs].sort((a, b) => (a.home || 1e9) - (b.home || 1e9) || b.x - a.x); return new Map(s.map((c, i) => [c, i + 1])); };
    const tell = (label: string, sub: string, hot: boolean) => { const pl = places(); for (const c of cs) if (c.st !== 'home') g.up(c.p, { label, sub, tone: hot ? '#d8392f' : c.p.c, meter: prog(c), note: n > 1 ? `You are number ${pl.get(c)} of ${n}` : '' }); };

    // ---- the crime
    const heldAt = (c: Creeper, t: number) => { let v = false; for (const q of c.hist) if (q.t <= t) v = q.v; return v; };
    const budged = (c: Creeper) => heldAt(c, lookAt + grace(c)) || c.p.held;
    /** She looks for this long before she decides. If a thumb still seems to be down after that, the news that it is not may be on its way */
    const freeze = async (secs: number) => { const on = cs.filter(c => c.st === 'creep'), late = () => cs.some(c => c.st === 'creep' && c.p.on && !c.p.bot && c.p.held && g.now * 1000 < lookAt + grace(c) + 520); await g.wait(Math.max(secs, ...on.map(c => grace(c) / 1000 + 0.1))); if (late()) await g.loop(() => !late()); };
    const bust = (c: Creeper) => { if (c.busted || c.st !== 'creep') return; c.busted = true; queue.push(c); };
    g.onInput = (p, i) => {
      const c = of(p); if (!c || typeof i.v !== 'number' || c.st === 'home') return;
      c.hist.push({ t: i.t!, v: i.v === 1 }); if (c.hist.length > 12) c.hist.shift();
      if (phase === 'stare' && judged && !half && i.v === 1 && i.t! >= lookAt + grace(c)) bust(c);
    };
    /** how many metres a mishap costs: more, the closer they were. In a long night, where every metre takes longer, a little less */
    const cost = (c: Creeper, least: number, more: number) => (least + (c.x - START) * more) * g.span(1, 1, 0.75) * g.kind(c.p, 1, 0.67);
    const knock = (c: Creeper, back: number, how: number, up = 8.5) => {
      const d = Math.min(back / Math.sqrt(c.p.body.heft), c.x - START + 0.3), T = (2 * up) / G; c.st = 'fly'; c.busted = false; c.hops = 0; c.ramp = 0; c.vy = up; c.vx = -Math.max(1.2, d) / (T * 1.62); c.spinV = 9 + r.range(0, 4) + c.p.body.round * 3; c.u.mood = 'flail'; c.u.punch(-0.4); c.hatK = 0; if (phase === 'end') return; c.lost += Math.max(0, d);
      // it comes off in the air, like dignity
      g.moment(c.p, how + d);
    };
    const throwAt = (c: Creeper | 'bird') => {
      const s = shoes.filter(q => !q.to).sort((a, b) => b.live - a.live)[0]; if (!s) return; gran.hand(V, arm.get(gran)!); s.x = V.x; s.y = V.y; s.z = V.z; s.to = c; s.t = 0; s.live = 0; s.T = clamp(Math.hypot(V.x - (c === 'bird' ? tick.x : c.sx), V.y) / 34, 0.24, 0.42); s.m.place(s.x, s.y, s.z); s.vx = s.x; s.vy = s.y; s.vz = s.z; gran.a.spin = 1.7; swing = 1; g.play('whoosh', { pan: 0.5, vol: 0.8 });
    };
    const tick = stage.cuckoo;
    /** how the ladies' arms stood when this moment began */
    const arm = new Map(stage.grans.map(q => [q, q.a.spin]));
    let stunned = false, ticking = false, rang = false, nagged = false, swing = 0, headTo = 0, tiltTo = 0, madTo = 0, armTo = REST;

    // ---- everything that moves
    g.during(dt => {
      const now = g.now; let walking = 0; for (const q of stage.grans) arm.set(q, q.a.spin);
      for (const c of cs) {
        const u = c.u, on = c.p.on || !!c.p.bot;
        if (c.st === 'creep') {
          const go = started && phase !== 'end' && c.p.held && on && !c.busted; if (go) { walking++; c.ramp = Math.min(1, c.ramp + dt / 2.4); } else c.ramp = Math.max(0, c.ramp - dt * 5);
          const sp = go ? (0.58 + 0.82 * smooth(c.ramp)) * (n > 6 ? 1 : 0.88) * lerp(1, c.p.body.stride, 0.35) * PACE : 0; c.x += sp * dt; c.walked += sp * dt; c.closest = Math.max(c.closest, c.x);
          u.vx = sp * 2.7; u.vz = 0; u.vy = 0; u.face = 1; u.spin = damp(u.spin, 0, 12, dt); u.z = damp(u.z, drawZ(c, c.x), 8, dt); c.y = 0;
          const danger = phase === 'stare' || phase === 'warn'; u.mood = go ? 'run' : c.shown > now ? 'cheer' : danger ? (c.busted ? 'brace' : 'freeze') : 'idle';
          if (go && c.x >= GOAL) arrive(c);
        } else if (c.st === 'fly') {
          c.vy -= G * dt; c.y += c.vy * dt; c.x += c.vx * dt; u.spin += c.spinV * dt; u.vx = c.vx; u.vy = c.vy;
          if (c.x < START - 0.8) { c.x = START - 0.8; if (c.vx < -2) { g.play('thud', { vol: 0.6, pan: -0.8 }); w.shake(0.1); u.punch(-0.4); } c.vx = 0; }
          for (const o of cs) if (o !== c && o.st === 'creep' && c.y < 1.6 && Math.abs(o.sx - c.sx) < 0.5 && Math.abs(o.u.z - u.z) < 0.8 && now - o.daze > 0.6) { o.daze = now; o.u.jolt(-0.5); o.u.punch(-0.2); g.play('boing', { vol: 0.4 }); }
          if (c.y <= 0 && c.vy < 0) { c.y = 0; c.hops++; w.bits.burst('puff', c.sx, 0.3, u.z, 5, { speed: 2.4 }); u.punch(-0.45); g.play(c.hops === 1 ? 'thud' : 'land', { vol: 0.7 / c.hops, pan: c.x / 12 }); if (c.hops < 3) { c.vy = 6 / c.hops; c.vx *= 0.72; } else { c.st = 'dazed'; c.daze = 1; c.vx = 0; c.x = Math.max(START - 0.4, c.x); u.spin = Math.atan2(Math.sin(u.spin), Math.cos(u.spin)); w.bits.burst('star', c.sx, 2 * sc, u.z, 5, { speed: 2, up: 3 }); } }
        } else if (c.st === 'dazed') { c.daze -= dt; u.vx = u.vy = 0; u.mood = 'dizzy'; u.spin = damp(u.spin, 0, 7, dt); if (c.daze <= 0) { c.st = 'creep'; c.daze = 0; } }
        else if (c.st === 'home') {
          const t = now - c.home, a = clamp(t / 0.55), b = clamp((t - 1.5) / 0.6), f = c.from!;
          if (t < 1.5) { c.x = lerp(f.x, TIN, a); c.y = lerp(f.y, 2.15, a) + Math.sin(a * Math.PI) * 2.2; u.z = lerp(f.z, TIN_Z + 0.1, a); u.mood = a < 1 ? 'air' : 'cheer'; }
          else { c.x = lerp(TIN, c.seat.x, b); c.y = lerp(2.15, 0, b) + Math.sin(b * Math.PI) * 2.4; u.z = lerp(TIN_Z + 0.1, c.seat.z, b); u.mood = b < 1 ? 'air' : phase === 'end' ? (stunned ? 'freeze' : 'cheer') : c.shown > now ? 'cheer' : 'dance'; u.face = 1; }
          u.vx = u.vy = 0; if (c.p.taps > 0 && t > 2.1 && phase !== 'end') { c.p.taps = 0; u.punch(0.18); if (phase === 'sleep' && balls.filter(q => q.by === c.p).length < 2) { let y = yarn.get(c.p); if (!y) yarn.set(c.p, (y = cupboard(wool(c.p.c)))); const o = y.clone(); o.visible = true; w.set.add(o); balls.push({ o, by: c.p, t: 0, x: c.x, y: 1.6, z: u.z, hit: false, vx: 0, vy: 0 }); u.punch(0.25); c.shown = now + 0.4; g.play('pop', { vol: 0.35 }); } }
        }
        c.sx = c.st === 'home' ? c.x : drawX(c, c.x); u.x = c.sx; u.y = c.y + 0.06; c.glow = damp(c.glow, c.st === 'creep' ? (c.p.held && on && started && phase !== 'end' ? 1 : 0.2) : 0.75, 9, dt);
        // the disguise
        const hide = c.st === 'creep' && !c.busted && phase === 'stare' && !(c.p.held && on); if (hide && c.hatK === 0) g.play('pop', { vol: 0.25, pan: c.sx / 12 }); c.hatK = hide ? Math.min(1, c.hatK + dt * 7) : Math.max(0, c.hatK - dt * 6); c.hat.visible = c.hatK > 0.01; if (c.hat.visible) { const k = c.hatK, s = sc * clamp(u.w * 0.62, 0.62, 0.95) * Math.max(0.05, k + Math.sin(k * Math.PI) * 0.35); c.hat.position.set(c.sx, u.y + u.tall - 0.2 * sc + (1 - k) * 0.9, u.z + 0.05); c.hat.scale.setScalar(s); c.hat.rotation.z = Math.sin(now * 2 + c.z) * 0.03; }
        // things underfoot
        if (c.st === 'creep' && c.p.held) {
          for (const t of toys) if (!t.gone && t.c === c && c.x > t.x - 0.35) { t.gone = now; t.vx = r.range(-2, 3); t.vy = 8; c.crime ||= 'duck'; g.play('squeak', { rate: 0.8 }); g.play('squeak', { delay: 0.16, rate: 1.25 }); u.punch(0.4); w.bits.burst('note', c.sx, 1, u.z, 5, { speed: 2.5 }); g.fx(c.p, { m: 'SQUEAK!', sub: 'You trod on a duck', s: 'squeak', v: [40, 30, 90], ms: 1100 }); if (phase === 'sleep' && !poke) poke = { why: 'duck', c }; }
          if (!catUp && c.sx > catX - 0.95 && c.sx < catX + 0.6 && Math.abs(u.z - catZ) < 0.75) { catUp = now; catBy = c; c.crime ||= 'cat'; napping.visible = false; tom.visible = true; tom.place(catX, 0.3, catZ); tom.mood = 'flail'; g.play('squeak', { rate: 0.55 }); g.play('gasp', { delay: 0.1 }); u.punch(0.5); w.bits.burst('feather', catX, 1, catZ, 8, { colours: ['#ff8a1f', '#ffffff'], speed: 4 }); g.fx(c.p, { m: 'MEOW!', sub: 'That was a tail', s: 'squeak', v: [90, 40, 90], ms: 1200 }); g.spot(c.p, c.p.name, 1.8); say('cat', c.p); if (phase === 'sleep') poke = { why: 'cat', c }; }
        }
      }
      // the camera leans in as the pack moves up, and gives way when somebody is sent back to the door
      if (follow) { let need = 12.4; for (const c of cs) if (c.st !== 'home') need = Math.max(need, (EDGE - c.sx + 0.9 * sc) / (2 - 0.033 * c.u.z)); w.chase(sofa(Math.min(14.2, need)), 1.3); }
      // the lodger in the clock
      if (birdAt && !birdHit) { const t = now - birdAt, k = smooth(clamp(t / 0.16)); tick.x = lerp(-8.4, -6.9, k); tick.z = lerp(-6.2, -5.1, k); tick.y = 6.2 + Math.sin(t * 24) * 0.28 * Math.max(0, 1 - t * 0.6); tick.spin = Math.sin(t * 24) * 0.14 * Math.max(0, 1 - t * 0.6); }
      else if (birdHit === 1) { birdV.y -= G * dt; tick.x += birdV.x * dt; tick.y += birdV.y * dt; tick.spin += dt * 11; if (tick.y < 0.1) { tick.y = 0.1; birdHit = 2; tick.spin = 0; tick.punch(-0.6); tick.mood = 'dizzy'; g.play('thud'); w.bits.burst('feather', tick.x, 0.5, tick.z, 10, { colours: ['#1fa7c9', '#ffffff'], speed: 4 }); } }
      if (walking && nagged) { nagged = false; g.hud.prompt(null); }
      if (started && !ticking && phase !== 'end' && tEnd - now < g.span(6, 10, 10)) { ticking = true; g.hud.timer(tEnd); }
      if (ticking && !rang && now > tEnd) { rang = true; g.hud.timer(null); }
      if (walking && r.chance(dt * Math.min(5, 1 + walking * 0.4))) g.play(r.chance(0.22) ? 'creak' : 'step', { vol: 0.16, rate: r.range(0.8, 1.3), pan: r.range(-0.6, 0.4) });
      // the cat goes where cats go: the highest warm place in the room
      if (catUp) { const t = clamp((now - catUp) / 1.05); stage.grans[0]!.top(V); V.x -= 1.5; V.y -= 0.95; tom.x = lerp(catX, V.x, t); tom.z = lerp(catZ, V.z + 0.25, t); tom.y = lerp(0.3, V.y - 0.55, t) + Math.sin(t * Math.PI) * 4.4; tom.spin = t < 1 ? t * Math.PI * 4 : stage.grans[0]!.b.spin; tom.vx = t < 1 ? 4 : 0; tom.face = t < 1 ? 1 : -1; if (t >= 1 && tom.mood === 'flail') { tom.mood = 'sit'; tom.punch(-0.4); stage.grans[0]!.bonk(); g.play('land', { vol: 0.5 }); } }
      for (const t of toys) if (t.gone) { t.vy -= G * dt; t.o.position.x += t.vx * dt; t.o.position.y += t.vy * dt; t.o.position.z += dt * 3; t.o.rotation.z += 9 * dt; if (t.o.position.y < 0.05) { t.o.position.y = 0.05; t.vy *= -0.5; t.vx *= 0.6; if (now - t.gone > 1.6) t.o.visible = false; } }
      // slippers
      for (const s of shoes) {
        if (s.to) { s.t += dt; const k = clamp(s.t / s.T), c = s.to; if (c === 'bird') { s.x = lerp(s.vx, tick.x, k); s.y = lerp(s.vy, tick.y + 1.2, k); s.z = lerp(s.vz, tick.z + 0.3, k); s.m.spin += dt * 24; s.m.scale = 1.7; if (k >= 1) { s.to = null; s.live = 0.01; s.vx = 2; s.vy = 6; s.vz = 2; birdHit = 1; birdV = { x: 1.2, y: 6 }; tick.mood = 'flail'; w.untag(tick); g.hit({ x: tick.x, y: tick.y, z: tick.z, tall: 2 }, 2, '#1fa7c9'); g.play('splat', { rate: 0.8 }); g.play('squeak', { rate: 0.7 }); } } else { s.x = lerp(s.vx, c.sx + 0.3, k); s.y = lerp(s.vy, 1.25 * sc, k) + Math.sin(k * Math.PI) * 0.7; s.z = lerp(s.vz, c.u.z + 0.25, k); s.m.spin += dt * 24; s.m.scale = sc * 1.25;
          if (k >= 1) { s.to = null; s.live = 0.01; s.vx = r.range(1, 4); s.vy = r.range(6, 9); s.vz = r.range(1, 2.4); const at = { x: c.sx, y: 0.5, z: c.u.z, tall: 1.5 * sc }; g.hit(at, n > 12 ? 1 : 2, c.p.c); g.play('splat', { rate: 0.7, pan: c.x / 12 }); w.bits.burst('bang', c.sx + 0.2, 1.4 * sc, c.u.z + 0.5, 1, { colours: ['#ffffff'], speed: 0.1, up: 0, gravity: 0, life: 0.35, size: 1.7 * sc }); if (phase !== 'end') c.hits++; const back = cost(c, g.tough(1.2, 2.2, coffee ? 2.2 : 2.6), g.tough(0.25, 0.42, coffee ? 0.42 : 0.55)), b4 = c.x; knock(c, phase === 'end' ? 20 : back, phase === 'end' ? 0 : c.hits, phase === 'end' ? r.range(8, 13) : 8.5); if (phase !== 'end') g.fx(c.p, { m: 'SLIPPER!', sub: `Back ${plural(steps(Math.min(back, Math.max(0.6, b4 - START))), 'step')}`, f: '#d8392f', s: 'hurt', v: [140, 40, 60], ms: 1300 }); } } }
        else if (s.live) { s.live += dt; s.vy -= G * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.m.spin += dt * (s.y > 0.45 ? 11 : 0); if (s.y < 0.38) { s.y = 0.38; s.vy = Math.abs(s.vy) > 3 ? -s.vy * 0.35 : 0; s.vx *= 0.5; s.vz *= 0.4; if (!s.vy) s.m.spin = damp(s.m.spin, Math.round(s.m.spin / (Math.PI * 2)) * Math.PI * 2, 14, dt); } if (s.live > 2.4) { s.m.scale = Math.max(0, s.m.scale - dt * 5); if (!s.m.scale) { s.live = 0; s.y = -20; } } }
        s.m.x = s.x; s.m.y = s.y; s.m.z = s.z;
      }
      // wool
      for (const b of [...balls]) { b.t += dt; if (!b.hit) { const k = clamp(b.t / 0.6); stage.grans[0]!.top(V); b.o.position.set(lerp(b.x, V.x + 1.1, k) + Math.sin(k * Math.PI) * 1.9, lerp(b.y, V.y - 0.9, k) + Math.sin(k * Math.PI) * 2.6, lerp(b.z, V.z - 0.5, k)); if (k >= 1) { b.hit = true; b.t = 0; b.o.position.z = V.z - 0.9; b.o.position.y = stage.grans[0]!.crown - 0.9; /* not where her hair is drawn: how long this one falls decides when the next one may fly */ b.vx = r.range(3, 7); b.vy = r.range(3, 6); stage.grans[0]!.bonk(); g.play('boing', { vol: 0.3, rate: 1.4, pan: 0.6 }); if (phase === 'sleep') { wake++; if (wake > 7 + homeN * 3 && now - slept > 1.3 && !poke) { poke = { why: 'wool', p: b.by }; wake = 0; } } } } else { b.vy -= G * dt; b.o.position.x += b.vx * dt; b.o.position.y += b.vy * dt; if (b.o.position.y < 0) { b.o.removeFromParent(); balls.splice(balls.indexOf(b), 1); } } b.o.rotation.z -= dt * 9; }
      // her
      swing = Math.max(0, swing - dt * 5); const a = gran.a, b = gran.b; a.spin = swing > 0 ? damp(a.spin, THROWN, 26, dt) : damp(a.spin, armTo, 11, dt); gran.holding = armTo === COCK && swing < 0.25; for (const q of stage.grans) if (q !== gran) { q.holding = false; q.a.spin = damp(q.a.spin, REST, 9, dt); q.a.z = damp(q.a.z, phase === 'end' && madTo > 0.9 ? 1 : 0, 9, dt); q.b.z = damp(q.b.z, 0, 9, dt); q.b.spin = damp(q.b.spin, 0.1, 9, dt); }
      a.z = damp(a.z, madTo, 12, dt); b.z = damp(b.z, headTo, 11, dt); b.spin = damp(b.spin, tiltTo, 9, dt);
      gran.mouth(V); const big = gran === stage.grans[0] ? 1 : 0.74, s = w.screen(V.x - (2.3 + (armTo === COCK ? 2.2 : 0)) * big, V.y + 1.1 * big, V.z), age = Math.min(1, (now - wordAt) * 7); /* the sister sits far to the left: her longer remarks must not leave the screen */ const edge = wide0 + innerWidth * 0.015, tight = s.x < edge; bubble.style.left = closeUp ? '50%' : Math.max(s.x, edge) + 'px'; bubble.style.top = closeUp ? '84%' : s.y - (tight ? innerHeight * 0.09 : 0) + 'px'; bubble.style.transform = closeUp ? 'translate(-50%,-50%)' : 'translate(-100%,-50%)'; bubble.style.fontSize = `calc(${closeUp ? 170 : 66}*var(--u))`; bubble.style.opacity = word && (!quiet || closeUp) ? '1' : '0'; bubble.style.scale = String(0.6 + age * 0.4 + Math.sin(age * Math.PI) * 0.2);
    });

    let homeN = 0;
    const arrive = (c: Creeper) => {
      c.st = 'home'; c.home = g.now; c.from = { x: c.x, y: c.y, z: c.u.z }; const i = homeN++; c.seat = { x: 5.95 + (i % 5) * 0.86, z: 3.6 + Math.floor(i / 5) * 0.75 + (i % 2) * 0.35 }; c.x = Math.min(c.x, GOAL);
      g.sound.ladder(i, 0.7); g.play('ding'); g.pad(c.p, { k: 'btn', mode: 'tap', label: 'Throw wool!', sub: 'Wake her up. Be mean.', tone: c.p.c, note: i ? `You came ${['', 'second', 'third'][i] ?? 'number ' + (i + 1)}` : 'First to the tin!' }); g.fx(c.p, { m: i ? 'Made it!' : 'FIRST!', sub: 'You touched the tin', s: 'win', v: [60, 40, 60, 40, 160], ms: 1500 }); if (i < 3 || n <= 12) g.spot(c.p, i ? c.p.name : `${c.p.name} is first!`, i ? 1.4 : 2.4);
      if (!i) { w.slow = 0.35; g.later(0.8, () => { w.slow = 1; }); g.play('cheer'); g.hit({ x: TIN, y: 1.6, z: TIN_Z, tall: 1 }, 2, c.p.c); if (folk.has(c.p)) { saidAt = g.now; void g.say('grandma.first', { p: c.p, now: true }).catch(() => {}); } if (n > 1) { tEnd = Math.min(tEnd, g.now + (n > 6 ? g.span(6, 12, 19) : g.span(7, 15, 23))); ticking = true; g.hud.timer(tEnd); g.hud.prompt('Last chance to reach the tin!', undefined, true); g.sound.hurry(1.15); g.later(3, () => { if (phase !== 'end') g.hud.prompt(null); }); } }
    };
    const over = () => g.now >= tEnd || cs.every(c => c.st === 'home' || (!c.p.bot && !c.p.on));

    // ---- robots with nerves
    const mind = new Map<Player, { seq: number; at: number; up: number; again: number }>();
    g.botPlay = (p, dt, send) => {
      const c = of(p), b = p.bot!; if (!c || p.pad?.k !== 'btn') return false;
      if (c.st === 'home') { b.t -= dt; if (b.t <= 0) { b.t = r.range(0.16, 0.4); send({ n: 1, t: g.now * 1000 }); } return true; }
      let m = mind.get(p); if (!m) mind.set(p, (m = { seq: -1, at: 0, up: 1e9, again: 1e9 }));
      if (m.seq !== seq) {
        m.seq = seq; m.at = 1e9; m.up = 1e9; m.again = 1e9;
        if (phase === 'sleep') m.at = g.now + r.range(0.08, 0.35) + (1 - b.speed) * r.next() * 0.9 + (folk.has(p) ? 0 : r.range(0.2, 0.7));
        else if (phase === 'warn') { m.up = g.now + 0.24 + r.next() * 0.3 + (1 - b.skill) * r.next() * 0.75; if (r.chance(b.nerve * 0.3)) m.up = g.now + warnFor + r.range(-0.2, 0.75); else if (r.chance((1 - b.skill) * 0.16)) m.up = 1e9; if (swelling) m.up = g.now + warnFor * r.range(0.3, 0.92) + (1 - b.skill) * r.next() * 0.8; if (half && r.chance((1 - b.skill) * 0.7)) m.again = g.now + r.range(0.1, 0.5); }
        else if (phase === 'stare' && r.chance((1 - b.skill) * 0.09)) m.again = g.now + r.range(0.6, 1.5);
      }
      if (phase === 'sleep' && !p.held && c.st === 'creep' && g.now > m.at) send({ v: 1, t: g.now * 1000 });
      if (p.held && g.now > m.up) { m.up = 1e9; send({ v: 0, t: g.now * 1000 }); }
      if (!p.held && g.now > m.again) { m.again = 1e9; send({ v: 1, t: g.now * 1000 }); }
      if (phase === 'stare' && c.st !== 'creep' && p.held) send({ v: 0, t: g.now * 1000 });
      return true;
    };

    // ---- what she does all night
    const eyes = (l: number, rr: number, secs: number) => { const a = gran.a, l0 = a.x, r0 = a.y; g.during((_, t) => { const k = secs ? clamp(t / secs) : 1; a.x = lerp(l0, l, k); a.y = lerp(r0, rr, k); return k >= 1; }); };
    const calm = () => { queue.length = 0; for (const c of cs) c.busted = false; phase = 'sleep'; seq++; slept = g.now; half = false; judged = false; gran.a.scale = 1; eyes(0, 0, 0.16); madTo = 0; headTo = 0; tiltTo = 0.1; armTo = REST; g.sound.dip(1, 0.4); speak('Zzz'); if (!started) return; tell('Hold!', 'Let go if she stirs', false);
      // few people: names stay. Many: a third of them at a time, so that everybody turns up again
      roll++; const l = cs.filter(c => c.st !== 'home').sort((p, q) => p.sx - q.sx); if (n <= 6) for (const c of l) w.tag(c.u, c.p.name, { c: c.p.c }); else if (looks) l.forEach((c, i) => { if (n <= 12 ? i % 2 === roll % 2 : i % 3 === roll % 3) w.tag(c.u, c.p.name, { c: c.p.c, secs: 2.3, size: 0.9 }); }); };
    let roll = 0, last = 0;
    /** two sisters: which of them wakes up now */
    const turn = () => { if (!two) return; if (!r.chance(0.18)) last = 1 - last; gran = stage.grans[last]!; gran.b.x = 4.8; };
    const sleep = async (secs: number) => { let breath = -1; await g.loop(() => { const t = g.now - slept, b = Math.floor(t / 1.6); if (b !== breath) { breath = b; g.play('snore', { pan: 0.5, vol: 0.8, rate: coffee ? 1.25 : 1 }); for (const q of stage.grans) { q.top(V); w.bits.burst('zed', V.x - 2, V.y - 0.6, V.z + 0.3, 2, { colours: ['#ffffff', '#cfd8ff'], speed: 0.9, up: 2.2, gravity: -0.4, drag: 0.6, life: 1.6, size: 0.55 }); } } return !!poke || t > secs || over(); }); };
    const stir = async (secs: number, pretend: boolean) => {
      turn(); phase = 'warn'; seq++; warnAt = g.now; warnFor = secs; judged = false; g.sound.dip(0.06, 0.08); gran.a.scale = 2; gran.pop(); headTo = 0.3; tiltTo = -0.12; armTo = REST - 0.5; gran.bonk(); g.play('pop', { rate: 0.7 }); g.play('snore', { rate: 1.9, pan: 0.5 });
      const why = poke; poke = null; speak(why?.why === 'duck' ? 'A duck?' : why?.why === 'cat' ? 'Colin?' : why?.why === 'wool' ? 'Ow!' : why?.why === 'clock' ? r.pick(['Derek! The clock!', 'Not that bird.']) : r.pick(['Hm?', 'Wha?', 'Hrmf?', 'Eh?'])); eyes(0.14, 0, 0.3);
      if (why?.why === 'duck') { g.spot(why.c!.p, why.c!.p.name, 1.5); say('duck', why.c!.p); } else if (why?.why === 'clock') say('clock'); else if (why?.why === 'wool') g.bonus(why.p!, 20, 'You woke her up');
      if (pretend) { await g.wait(secs * r.range(0.65, 0.95)); speak(remark(['Mm. Trifle.', 'Not now, Derek.', 'More gravy.', 'Bingo.', 'Is it Tuesday?', 'Two sugars.', 'Mind the vicar.'])); gran.a.scale = 5; eyes(0, 0, 0.1); await g.wait(0.45); calm(); return; }
      await g.wait(secs);
    };
    const stare = async (sweep: number) => {
      phase = 'stare'; half = false; seq++; looks++; lookAt = g.now * 1000; judged = false; queue.length = 0; for (const c of cs) c.busted = false;
      const a = gran.a, b = gran.b; eyes(1, looks === 1 && !two ? 0.12 : 1, 0.07); a.scale = 2; madTo = 0.55; headTo = 1; tiltTo = 0; armTo = COCK; b.x = 4.8; speak(''); g.play('sting'); w.punch(0.8); w.shake(0.12);
      if (birdAt && !birdHit) g.later(0.95, () => { if (phase === 'stare' && !birdHit) throwAt('bird'); });
      const lit = g.now; g.during(() => { b.y = Math.min(1, (g.now - lit) * 6); return phase !== 'stare' || b.y >= 1; });
      if (started) tell('Freeze!', 'She is looking', true);
      await freeze(0.72);
      // the verdict: only the moment the thumb left the glass counts, not when we heard about it
      for (const c of cs) if (c.st === 'creep' && (c.p.on || c.p.bot) && budged(c)) bust(c);
      judged = true; const guilty = queue.length; let caught = 0; const seen: Creeper[] = [];
      if (guilty) { madTo = 1; a.scale = 4; speak(guilty > 3 ? remark(['ALL OF YOU!', 'EVERYBODY OUT!', 'I CAN COUNT!', 'SHOES OFF!', 'IN MY DAY!']) : remark(['OI!', 'I SAW THAT!', 'HANDS OFF!', 'BED! NOW!', 'GOTCHA!']), true); g.play('gasp'); }
      // somebody innocent gets a very long look
      const clean = real.filter(c => c.st === 'creep' && !c.busted), sus = clean.length && !guilty && looks > 1 ? of(g.leastSeen(clean.map(c => c.p))) : null; let held = 0, next = 0; const x0 = 4.8, x1 = Math.max(START - 2.4, Math.min(TIN - 4, ...cs.filter(c => c.st !== 'home').map(c => c.sx - 0.9))), speed = (x0 - x1) / sweep;
      await g.loop((dt, t) => {
        if (sus && b.x <= sus.sx && held < 0.85) { if (!held) { g.spot(sus.p, sus.p.name + '?', 1.1); speak(remark(['Hmmm.', 'Is that a lamp?', 'I know those shoes.', 'Did I buy that?', 'That was not there.', 'Needs watering.'])); tiltTo = 0.22; headTo = 1.4; } held += dt; b.x = damp(b.x, sus.sx, 9, dt); }
        else { if (held >= 0.85 && tiltTo) { tiltTo = 0; headTo = 1; speak(''); } b.x = Math.max(x1, b.x - speed * dt); }
        // she gets them as the light passes, and anybody who twitches behind it as well
        queue.sort((p, q) => q.sx - p.sx); const c = queue.find(q => b.x <= q.sx + 0.3);
        if (c && g.now > next) { queue.splice(queue.indexOf(c), 1); if (Math.abs(b.x - c.sx) > 2) b.x = c.sx; next = g.now + (n > 12 ? 0.1 : 0.17); throwAt(c); seen.push(c); if (++caught <= 4) g.spot(c.p, c.p.name, 1.6); if (caught > guilty) { madTo = 1; a.scale = 4; speak('AND YOU!', true); } }
        return (b.x <= x1 && !queue.length && !shoes.some(s => s.to) && t > sweep) || t > sweep + 3;
      });
      if (caught >= 3) say('many'); else if (caught) say('hit', (seen.find(c => folk.has(c.p)) ?? seen[0]!).p); else if (looks > 1) say('clean');
      if (caught) await g.wait(0.35);
      b.y = 0;
    };
    const sneeze = async () => {
      gran = stage.grans[0]!; follow = false; phase = 'warn'; seq++; warnFor = 1.9; warnAt = g.now; judged = false; poke = null; g.sound.dip(0.06, 0.1); gran.a.scale = 3; gran.pop(); eyes(0.3, 0.3, 0.2); tiltTo = -0.3; headTo = -0.7; speak('Ah...'); g.play('gasp'); w.look({ fov: 27 }, 1.7);
      // in goes the air, and everybody on the carpet with it
      g.during((dt, t) => { for (const c of cs) if (c.st === 'creep') { c.x = Math.max(c.x, Math.min(GOAL - 0.4, c.x + dt * 0.55)); c.u.jolt(dt * 1.2); } if (r.chance(dt * 24)) w.bits.burst('paper', r.range(-9, 2), r.range(0.3, 4), r.range(-2, 5), 1, { colours: ['#ffffff', '#cfd8ff', '#f3a5b5'], dx: 1, speed: 6, up: 0.4, gravity: 0, life: 0.9, size: 0.16 }); return t > 1.75; });
      g.later(0.65, () => { speak('Aah...'); g.play('stretch', { rate: 0.8 }); tiltTo = -0.42; }); g.later(1.3, () => { speak('AAAH...', true); g.play('stretch', { rate: 1.3 }); headTo = -1.1; });
      await g.wait(1.95);
      phase = 'stare'; seq++; lookAt = g.now * 1000; judged = false; speak('CHOOOO!', true); gran.a.scale = 3; eyes(0, 0, 0.03); headTo = 1.9; tiltTo = 0.25; g.play('bang'); g.play('wind', { vol: 1 }); g.play('crash', { delay: 0.1, vol: 0.5 }); w.shake(0.6); gran.mouth(V);
      const mx = V.x, my = V.y, mz = V.z; g.during((_, t) => { w.bits.burst('puff', mx - 1, my, mz + 0.6, 2, { dx: -1.7, dy: -0.5, dz: 0.15, speed: 13, spread: 0.3, up: 1.2, size: 0.85, life: 0.8, drag: 0.9 }); w.bits.burst('drop', mx - 1, my, mz + 0.6, 2, { dx: -1.4, dy: -0.35, speed: 12, spread: 0.4, up: 2, size: 0.3, life: 1.2, colours: ['#c9f0ff', '#e6fbff'], gravity: 7 }); return t > 0.7; });
      await freeze(0.7); judged = true; let blown = 0;
      for (const c of cs) if (c.st === 'creep') { if ((c.p.on || c.p.bot) && budged(c)) { blown++; const back = cost(c, g.tough(1.8, 3, 3.4), g.tough(0.3, 0.5, 0.62)); c.crime = 'sneeze'; knock(c, back, 2, r.range(9, 12)); c.u.y = 0.1; g.fx(c.p, { m: 'ACHOO!', sub: 'You are over there now', f: '#c9f0ff', s: 'hurt', v: [200], ms: 1300 }); if (blown <= 4) g.spot(c.p, c.p.name, 1.6); } else { const to = Math.max(START, c.x - 0.7), f = c.x; c.u.jolt(-0.6); g.during((_, t) => { if (c.st !== 'creep') return true; c.x = lerp(f, to, smooth(t / 0.4)); return t > 0.4; }); } }
      await g.wait(0.5); say('sneeze'); follow = true; w.chase({ fov: 30.5 }, 1.3); headTo = 0; await g.wait(0.7); speak('Pardon me.'); gran.a.scale = 5; await g.wait(0.7);
    };

    /** The bubble on her nose grows and grows. When it bursts, she is awake. Everybody can see it coming and nobody knows when. */
    const bubbly = async () => {
      turn(); const T = r.range(1.9, 3.1); swelling = true; phase = 'warn'; seq++; warnFor = T; judged = false; poke = null; g.sound.dip(0.15, 0.3); speak(''); tell('Hold!', 'Let go before it pops', false); let puff = -1;
      await g.loop((_, t) => { gran.bub = 0.5 + 2.1 * Math.pow(clamp(t / 3.1), 0.8) + Math.sin(t * 5) * 0.08; const i = Math.floor(t / 0.42); if (i !== puff) { puff = i; g.play('inflate', { rate: 0.75 + t * 0.22, vol: 0.6, pan: 0.5 }); if (i > 2) g.play('squeak', { rate: 0.6 + t * 0.2, vol: 0.25 }); } return t >= T; });
      const S = gran.bub; gran.bub = 0; gran.pop(); swelling = false; gran.mouth(V); g.play('bang', { rate: 1.5 }); g.play('splash', { vol: 0.6 }); w.shake(0.35); w.bits.burst('drop', V.x - S * 0.7, V.y + 1.4, V.z + 2, 34, { colours: ['#c9f0ff', '#e6fbff', '#ffffff'], speed: 9, up: 5, size: 0.42 }); for (const c of cs) if (c.st === 'creep') c.u.jolt(-0.35);
      await stare(1.1 * brisk);
    };
    /** The clock begins to shake, a cuckoo comes out, and it is not popular. */
    const strike = () => { stage.rattle(1.2); g.play('rattle', { pan: -0.6 }); for (const k of [0.3, 0.6, 0.9]) g.play('tock', { delay: k, pan: -0.6 }); g.later(1.2, () => { if (phase === 'end') return; birdAt = g.now; tick.visible = true; tick.mood = 'flail'; tick.face = 1; w.tag(tick, 'CUCKOO!', { c: '#e5342b', secs: 2.6, size: 1.5 }); g.play('bell', { pan: -0.6 }); g.play('whistle', { pan: -0.6, rate: 0.8, vol: 0.5 }); g.play('bell', { pan: -0.6, delay: 0.5, rate: 0.84 }); if (phase === 'sleep' && !poke) poke = { why: 'clock' }; }); };

    // ---- lights down
    calm(); gran.a.x = gran.a.y = 0; let need0 = 12; for (const c of cs) need0 = Math.max(need0, (EDGE - c.sx + 0.9 * sc) / (2 - 0.033 * c.row)); const wide = sofa(Math.min(14.2, need0));
    g.play('snore', { vol: 1, pan: 0.4 }); await g.wait(1.1); g.play('bell'); w.look(wide, 1.4); await g.wait(0.75); quiet = true; g.hud.prompt('Creep to the biscuit tin!', 'Hold to creep. Let go when she stirs.'); await g.wait(0.45); if (n <= 12) w.tagAll(g.players, 6); else { // too many names for one look: every other one, then the rest
      const wave = (k: number, secs: number) => { cs.forEach((c, i) => { const q = lanes[i]!; if (((q % cols) + Math.floor(q / cols)) % 2 === k) w.tag(c.u, c.p.name, { c: c.p.c, secs, size: 0.9 }); }); }; wave(0, 2.5); g.later(2.4, () => wave(1, 2.7)); }
    await g.wait(0.4); started = true; const t0 = g.now; tEnd = t0 + (n > 14 || n <= 6 ? g.span(18, 38, 67) : g.span(19, 41, 72)); g.play('go', { vol: 0.4 }); calm(); follow = true; g.later(2.6, () => { quiet = false; g.hud.prompt(null); });
    g.later(g.span(5, 9, 9), () => { if (cs.every(c => c.walked < 0.2)) nagged = true; if (nagged) g.hud.prompt('Keep your thumb on the button!', undefined, true); });

    let k = 0, wasFake = false; const gags = r.shuffle(['sneeze', 'bubble', 'clock'] as const), due = [r.range(9, 12), r.range(20, 24), 34].map(t => t * ramp); let gag = 0;
    while (!over()) {
      const late = clamp((g.now - t0) / (40 * ramp)), len = k === 0 ? (coffee ? 2.4 : 3.4) * g.span(0.85, 1, 1) : brisk * r.range(lerp(2.8, 1.6, late), lerp(4.4, 2.9, late));
      await sleep(wasFake ? len * 0.6 : len); if (over()) break;
      if (gag < g.span(2, 3, 3) && !poke && g.now - t0 > due[gag]! && tEnd - g.now > g.span(4.6, 7, 7)) { const what = gags[gag++]!; if (what === 'clock') { strike(); await sleep(g.now - slept + 2.6); if (over()) break; } else { await (what === 'sneeze' ? sneeze() : bubbly()); calm(); k++; wasFake = false; continue; } }
      fake = !poke && k > 0 && !wasFake && r.chance(g.tough(0.2, 0.32, 0.42)); wasFake = fake;
      await stir(k === 0 ? g.tough(1.7, 1.1, 0.85) : lerp(g.tough(1.55, 1, 0.72), coffee ? g.tough(1.05, 0.66, 0.52) : g.tough(1.15, 0.72, 0.46), late), fake); if (fake) continue;
      await stare(lerp(1.35, 0.9, late) * (coffee ? 0.7 : 1));
      // the eyes close. Nearly.
      if (k > g.span(0, 1, 1) && !over() && r.chance(g.tough(0.12, 0.42, 0.65))) { half = true; phase = 'warn'; seq++; warnFor = 0.95; gran.a.scale = 2; madTo = 0.2; headTo = 0.25; armTo = REST; eyes(0.2, 0.26, 0.2); speak('...'); await g.wait(0.95); await stare(0.85); }
      calm(); k++;
    }

    // ---- the end of the night
    gran.b.y = 0; eyes(0, 0, 0.2); gran = stage.grans[0]!; follow = quiet = false; phase = 'end'; seq++; g.hud.timer(null); g.hud.prompt(null); g.sound.hurry(1); speak(''); for (const c of cs) c.busted = false;
    const zero = Math.min(...cs.filter(c => c.home).map(c => c.home)), order = g.rank(p => { const c = of(p); return c.home ? 1e6 - (c.home - zero) * 1000 : Math.max(c.x, START) * 1000; }, g.players, 50), champ = of(order[0]![0]!), won = homeN > 0, star = of(order.flat().find(p => folk.has(p))!), moved = cs.some(c => c.walked > 0.3);
    g.pads({ k: 'wait', msg: won ? 'Open the tin!' : 'Nobody move!', sub: 'Look at the TV', up: true }); gran.a.scale = 1; eyes(0, 0, 0.2); headTo = 0; madTo = 0; armTo = REST; gran.b.y = 0;
    await g.loop((_, t) => t > (won && g.now - champ.home < 2.2 ? 1.6 : 0.3));
    if (champ.st === 'home') { champ.seat = { x: TIN - 2.2, z: TIN_Z + 2 }; champ.home = g.now - 1.5;
      // whoever froze right there makes room, so that the winner can be seen
      for (const c of cs) if (c.st === 'creep' && Math.abs(c.sx - champ.seat.x) < 2.4) { const f = c.x, to = Math.min(f, champ.seat.x - 2.7 + (c.sx - champ.seat.x) * 0.4); g.during((_, t) => { if (c.st !== 'creep') return true; c.x = lerp(f, to, smooth(clamp(t / 0.6))); return t > 0.6; }); } }
    // close on the tin and on whoever earned it. She is only a pair of knees and a snore
    const { tin, lid, medal } = stage; w.look({ x: TIN - 2, y: 5.6, z: 18.2, lx: TIN - 1.3, ly: 2.6, lz: 0, fov: 28 }, 1.2);
    if (won) w.tag(champ.u, champ.p.name, { c: champ.p.c, size: 1.2 });
    g.during((_, t) => { tin.rotation.z = Math.sin(t * 38) * 0.03 * clamp(t / 1.4); lid.position.y = 1.05 + Math.abs(Math.sin(t * 19)) * 0.09 * clamp(t / 1.4); return t > 1.6; });
    await g.hush(1.65); tin.rotation.z = 0;
    g.play('pop'); g.play('cymbal', { vol: 0.7 }); g.play('coin'); g.hit({ x: TIN, y: 1.8, z: TIN_Z, tall: 0.6 }, 2, '#ffc61a'); g.during((dt, t) => { lid.position.y = 1.05 + 13 * t - 11 * t * t; lid.position.x = 2.2 * t; lid.position.z = 1.6 * t; lid.rotation.z -= dt * 9; return lid.position.y < -0.9; });
    g.during((_, t) => { w.bits.burst(r.chance(0.5) ? 'coin' : 'dot', TIN, 2.1, TIN_Z, 5, { speed: 3.4, up: 10, spread: 1, size: 0.44, life: 2.6, floor: 0.1 }); return t > 0.9; });
    champ.u.punch(0.5); await g.wait(0.6); w.tag(champ.u, r.pick(['Buttons?!', 'Buttons?', 'But... buttons?']), { c: champ.p.c, size: 1.7 }); await g.wait(0.2); void g.say('grandma.tin', { now: true }).catch(() => {});
    stunned = true; g.sound.dip(0.04, 0.3); await g.wait(1.35);
    // a beat of silence, and the owner of the buttons
    w.look({ x: GX - 2.4, y: 6.9, z: 13, lx: GX - 0.4, ly: 6.75, lz: 0, fov: 32 }, 0); closeUp = true; gran.a.scale = 2; gran.pop(); headTo = 0.3; await g.wait(0.35); eyes(1, 0, 0.05); g.play('pop', { rate: 0.6 }); await g.wait(0.5); eyes(1, 1, 0.05); g.play('pop', { rate: 0.8 }); w.look({ fov: 27 }, 0.6); await g.wait(0.6);
    stunned = false; madTo = 1; gran.a.scale = 4; headTo = 0.9; armTo = COCK; for (const q of stage.grans) if (q !== gran) { q.a.x = q.a.y = 1; q.a.scale = 4; } speak('MY BUTTONS!', true); w.shake(0.6); g.play('horn', { rate: 0.6 }); g.play('sting'); await g.wait(0.95);
    closeUp = false; speak(''); w.look(sofa(12.8), 0.3); await g.wait(0.22);
    const run = cs.filter(c => c.st !== 'home' && c !== champ && c !== star).sort((a, b) => b.x - a.x); for (const c of run) { if (c.st !== 'creep') { c.st = 'creep'; c.y = 0; c.u.spin = 0; } c.busted = true; }
    let i = 0, due2 = 0; await g.loop((_, t) => { while (i < run.length && t >= due2) { if (!shoes.some(s => !s.to)) break; if (two) gran = stage.grans[i % 2]!; throwAt(run[i++]!); due2 += Math.min(0.14, 1.1 / run.length); } return t > 3 || (i >= run.length && !shoes.some(s => s.to)); });
    gran = stage.grans[0]!; await g.wait(0.35); gran.a.scale = 5; madTo = 0; armTo = REST; headTo = 0;
    if (star.st !== 'home') { star.busted = false; star.hatK = 0; }
    if (moved) {
      // the finest button in the tin goes to whoever got there first, but never to the staff: it is for somebody in this room
      // from here on there is only one name in the picture
      for (const c of cs) if (c !== star) w.untag(c.u);
      // step forward, away from the heap
      if (star.st !== 'home') { const x0 = star.x, x1 = Math.max(x0, START + 4.6); star.st = 'creep'; star.y = 0; star.u.spin = 0; star.row = star.z = 4.4; star.shown = g.now + 9; g.during((_, t) => { star.x = lerp(x0, x1, smooth(t / 0.45)); return t > 0.45; }); }
      const X = star.st === 'home' ? star.u.x : drawX(star, Math.max(star.x, START + 4.6)), Z = star.st === 'home' ? star.u.z : 4.4, k = sc * 0.92; w.tag(star.u, star.home ? star.p.name : `${star.p.name} got closest`, { c: star.p.c, size: 1.5 }); w.look({ x: X + 0.4 * sc, y: 3.2 * sc, z: Z + 9.6 * sc, lx: X + 0.25 * sc, ly: 1.95 * sc, lz: Z, fov: 32 }, 0.5); await g.wait(0.3);
      medal.visible = true; medal.scale.setScalar(k); g.play('whoosh'); await g.loop((_, t) => { const q = clamp(t / 0.34); medal.position.set(X, lerp(12, 2 * k, q * q), Z - 0.75 * sc); medal.rotation.z = (1 - q) * 5; return q >= 1; });
      g.during((_, t) => { medal.position.y = 2 * k + Math.abs(Math.sin(t * 9)) * 0.5 * Math.max(0, 1 - t * 2.2); medal.rotation.z = Math.sin(t * 9) * 0.12 * Math.max(0, 1 - t); return t > 1.2; });
      star.shown = g.now + 9; g.play('bell'); g.play('thud'); g.play('win'); g.play('cheer'); g.hit(star.u, 3, star.p.c); star.u.punch(-0.5); w.bits.confetti(X, 7 * sc, Z + 1, 12, 150); g.sound.dip(1, 0.4); await g.wait(1.75);
    } else { g.play('aww'); w.tag(star.u, 'Good night!', { c: star.p.c, size: 1.4 }); g.sound.dip(1, 0.4); await g.wait(1.2); }

    // ---- prizes
    const lead = new Set(order[0]!), first = order.find(q => q.some(p => folk.has(p)))!, top = of(first.find(p => folk.has(p))!), losers = real.filter(c => !lead.has(c.p) && !first.includes(c.p));
    const sad = losers.filter(c => c.hits || c.lost > 0.5).sort((a, b) => b.lost + b.hits * 0.8 - (a.lost + a.hits * 0.8))[0] ?? [...losers].sort((a, b) => a.walked - b.walked)[0];
    const near = (c: Creeper) => steps(Math.max(0, GOAL - c.closest)), NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty'], num = (q: number) => NUM[q] ?? String(q), time = (c: Creeper) => c.home - t0;
    // the most particular thing we know about them, said one of several ways
    const why = !sad ? '' : sad === catBy ? r.pick(['Stood on the cat, who has kept notes', 'Mistook the cat for carpet', 'Trod on Colin. Colin remembers.']) : sad.hits >= 3 ? r.pick([`${num(sad.hits)} slippers. Learned nothing.`, `Collected ${num(sad.hits).toLowerCase()} slippers. None of them match.`, `${num(sad.hits)} slippers. Grandma knows the name now.`]) : sad.hits && near(sad) <= 4 && !sad.home ? r.pick([`Got the slipper ${plural(near(sad), 'step')} from the tin`, `${plural(near(sad), 'step')} from glory. Then footwear.`]) : sad.crime === 'sneeze' ? r.pick(['Sneezed across an entire carpet', 'Moved house by sneeze']) : sad.crime === 'duck' && sad.hits ? r.pick(['Betrayed by a rubber duck, then slippered', 'Lost a battle of wits with a duck']) : sad.lost > 1 ? r.pick([`Walked ${num(steps(sad.lost)).toLowerCase()} steps. Backwards. Through the air.`, `Flew ${num(steps(sad.lost)).toLowerCase()} steps the wrong way`]) : r.pick(['Is still admiring the doormat', 'Very quiet. Also very far away.']);
    const secs = Math.round(time(top)), best = !moved ? 'Let Grandma have a lovely sleep' : top.home ? (top.hits ? r.pick([`At the tin in ${secs} seconds, despite ${plural(top.hits, 'slipper')}`, `First to the buttons, after ${plural(top.hits, 'slipper')}`]) : r.pick([`${secs} seconds to the tin, never once slippered`, `Silent for ${secs} seconds. Rich in buttons.`])) : `Got within ${plural(near(top), 'step')} of the tin`;
    // the record: seconds from the door to the tin
    const quick = new Map(cs.filter(c => c.home).map(c => [c.p, time(c)] as const));
    g.finish({ order, best, worst: sad ? { p: sad.p, why } : undefined, marks: quick.size ? { of: quick, less: true, say: q => `${q.toFixed(1)} seconds to the tin` } : undefined });
  },
};
export default grandma;
