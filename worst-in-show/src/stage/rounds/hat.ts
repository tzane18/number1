import * as THREE from 'three';
import type { SlingPad } from '../../shared/proto';
import { clamp, damp, lerp, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import { isHouse, type Player } from '../players';
import { cutShape, paint, slab, TINT } from '../world/kit';
import type { Prop } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { blame, GOOSE, leaders, nasties, PIANO, rider, rivals, slowed, trapJelly, type Nasty } from './_final';
import { FEATHER, G, Giant, goldenChair, type Hold } from './_hat_giant';
import { CHUNK, CHURCH, dots, drawDots, ladder, ribbons, SPOTS, STEP, steps, village, type Seat, type Village } from './_hat_set';

/**
 * Into the Hat, a grand final. Sir Reginald has eaten the prize marrow and is sixty metres tall, and nobody has told him.
 * Everybody stands on a fire ladder and flings themselves into his hat, all at the same time. Where somebody lands is worked out
 * first (`plan`), the same pull goes the same way for everybody wherever they stand, and the curve is drawn to it.
 * Every hit is a ribbon, and ribbons pull towards the middle in the last volley. Then he puts the hat on.
 */
interface P3 { x: number; y: number; z: number }
type Kind = 'in' | 'belly' | 'lip' | 'monocle' | 'over' | 'short' | 'flop';
interface Plan { kind: Kind; /** where it touches something */ x: number; y: number; /** how far from the middle of the hat, below zero is too short */ d: number; /** how much the curve bulges */ lift: number; low: boolean; spot: number; /** last volley: how far the ribbons bend the curve */ bend?: number }
interface Seg { s: number; go?: (k: number, dt: number) => void; in?: () => void; out?: () => void }
interface F {
  p: Player; u: Puppet; i: number; seat: Seat; st: 'ladder' | 'busy' | 'hat' | 'nose' | 'nest' | 'down' | 'gone'; act: Seg[]; k: number; begun: boolean;
  /** place in the hat, measured from its middle */ d: number; sitX: number; sitZ: number; ribs: number; gold: boolean; glow: number; aim: { a: number; p: number }; plan: Plan | null; from: P3; hint: string; how: number; why: string; /** last volley */ far: number; nosed: number; hits: number; coil: number; bot: number;
}
/** where every flight begins as far as the sums are concerned, so that no place on the ladder is better than another */
const O = { x: -14.6, y: 8.5 }, REACH = 36, FLY = 1.9;
const AIM = { x: -2.4, y: 14, z: 42.2, lx: -2.4, ly: 11, lz: 0, fov: 30 }, WIDE = { ...AIM, x: 0, lx: 0, z: 46.5 };
const veg = () => { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), paint('#6fae4b')); g.add(a); for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.53, 8, 6, 0, 2, 0.4, 1.4), paint(i % 2 ? '#8cc765' : '#5d9a3f')); l.rotation.set(i, i * 1.7, i * 0.6); g.add(l); } return g; };

let V: Village, R: Giant, seats: Seat[], springs: (i: number, k: number) => void, SC = 1.5, trail: THREE.InstancedMesh, ghost: THREE.InstancedMesh, chair: THREE.Group, flag: THREE.Group | null = null, feather: Prop, bg: { goose: Puppet[]; piano: Puppet[] };

const hat: Round = {
  id: 'hat', final: true, name: 'Into the Hat', how: 'Pull back, let go, land in his hat!', mood: 'wits', thumb: 'sling', min: 2, max: 40, secs: 72, music: 'march', light: 'dusk',
  editions: [
    { id: 'hiccup', name: 'Giant Hiccups', note: 'Hic! The hat jumps. Aim again!' },
    { id: 'clouds', name: 'Low Clouds', note: 'Fog! Only the flag looks out.' },
  ],
  lines: {
    'hat.normal': [{ w: 'R', t: 'I feel perfectly normal.' }, { w: 'R', t: 'Good evening. Why is everybody whispering?' }, { w: 'R', t: 'Somebody has shrunk the church.' }, { w: 'D', t: 'He ate the prize marrow. Nobody tell him!' }, { w: 'D', t: 'Sixty metres tall! Do not say a word.' }],
    'hat.fly': [{ w: 'R', t: 'A fly.' }, { w: 'R', t: 'Hm. Another fly.' }, { w: 'R', t: 'Was that a fly?' }, { w: 'R', t: 'So many flies. In this weather.' }, { w: 'R', t: 'Do shut a window, somebody.' }],
    'hat.shoes': [{ w: 'R', t: 'That fly was wearing shoes.' }, { w: 'R', t: 'That fly said a word.' }, { w: 'R', t: 'One of the flies waved at me.' }],
    'hat.nose': [{ w: 'R', t: 'My nose feels a little like {p}.' }, { w: 'D', t: 'That is not his nose. That is family!' }, { w: 'R', t: 'I appear to be blocked. By {p}.' }, { w: 'D', t: 'Do not sneeze. Whatever you do.' }],
    'hat.lady': [{ w: 'R', t: 'Good evening, madam. What a lovely bell.' }, { w: 'D', t: 'Reginald, that is the church!' }, { w: 'R', t: 'Is that lady wearing a clock?' }],
    'hat.sneeze': [{ w: 'D', t: 'Everybody back on the ladder! One more go!' }, { w: 'R', t: 'Bless me. One last volley, please.' }, { w: 'D', t: 'The hat is empty! Anybody can win this!' }],
    'hat.thing': [{ w: 'R', t: 'There is something in my hat.' }, { w: 'R', t: 'My hat is thinking.' }, { w: 'R', t: 'Hm. My hat has never coughed before.' }],
    'hat.win': [{ w: 'R', t: 'There is a champion on my head: {p}!' }, { w: 'R', t: 'Under my hat all along: {p}!' }, { w: 'R', t: 'Top of the show, and of me: {p}!' }],
    'hat.small': [{ w: 'R', t: 'Why is everybody so large?' }, { w: 'R', t: 'I feel perfectly normal.' }, { w: 'D', t: 'There he is! Pocket size!' }],
  },

  set(g) {
    const w = g.world, n = g.players.length; w.light('dusk', { sky: '#ffe9bd', spread: 26 });
    SC = n <= 6 ? 1.9 : n <= 10 ? 1.6 : n <= 18 ? 1.28 : 1.06; const rows = n <= 4 ? 1 : n <= 10 ? 2 : n <= 18 ? 3 : 4;
    V = village(w, 5 + g.venue, g.edition === 'clouds'); R = new Giant(w);
    ({ seats, springs } = ladder(w, g.players, SC, rows));
    trail = dots(w, 8 * 22, '#ffffff', 0.13); ghost = dots(w, 26, '#ffffff', 0.2); chair = goldenChair(); chair.visible = false; w.set.add(chair); w.film(R.root, R.hat);
    if (g.edition === 'clouds') { flag = new THREE.Group(); flag.add(slab(0.14, 6.4, 0.14, TINT.ink, { raw: true })); const f = cutShape([0, 0, 3, 0.9, 0, 1.8], 0.08, '#f5b52e'); f.position.set(0.05, 4.6, 0); flag.add(f); w.set.add(flag); } else flag = null;
    feather = w.prop(FEATHER, 2.4, 0, 60, 3); feather.mesh.castShadow = false;
    bg = { goose: [], piano: [] }; for (const t of ['goose', 'piano'] as const) for (let i = 0; i < 3; i++) { const u = w.extra(t === 'goose' ? GOOSE : PIANO, t === 'goose' ? '#ff7f1f' : '#24305e'); u.scale = t === 'goose' ? 1.7 : 2.1; u.visible = false; bg[t].push(u); }
    for (const [i, p] of g.players.entries()) { const u = w.puppet(p), s = seats[i]!; u.scale = SC; u.place(s.x, s.y, s.z); }
    // every shadow is a second drawing: buttons, chair legs and whatever stands far behind can do without
    w.set.updateMatrixWorld(true); const at = new THREE.Vector3(); w.set.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || !m.castShadow) return; m.geometry.computeBoundingSphere(); m.getWorldPosition(at); if (m.geometry.boundingSphere!.radius * m.matrixWorld.getMaxScaleOnAxis() < 1.1 || at.z < -4) m.castShadow = false; });
    w.look({ x: 11, y: 1.5, z: 17, lx: 10.4, ly: 3, lz: 0, fov: 36 }, 0);
  },

  async play(g) {
    const w = g.world, n = g.players.length, rng = g.rng, real = rivals(g), solo = g.people.length < 2, VOL = g.span(3, 4, 6), AIMS = g.span(4.2, 6, 6.6), pause = (secs: number) => g.wait(secs * g.span(0.6, 1, 1)), few = n <= 6;
    const fs: F[] = g.players.map((p, i) => ({ p, u: w.puppet(p), i, seat: seats[i]!, st: 'ladder', act: [], k: 0, begun: false, d: 0, sitX: 0, sitZ: 0, ribs: 0, gold: false, glow: 0, aim: { a: 0, p: 0 }, plan: null, from: seats[i]!, hint: '', how: 0, why: '', far: 99, nosed: 0, hits: 0, coil: 0, bot: 0 }));
    for (const p of leaders(g)) { const f = fs.find(q => q.p === p)!; f.ribs = 1; f.gold = true; }
    let target: Hold = { ...R.hold }, vol = 0, aiming = false, flies = 0, own: 'off' | 'aim' | 'fly' = 'off', closing = false, homing = false, crowdSay = -9;
    const NOSE = Math.max(2.3, SC * 1.25), noseAt = () => R.place(G.x, G.nose, G.z + 1.15), inHat = () => fs.filter(f => f.st === 'hat'), roomy = Math.max(1, Math.min(7, Math.round(n / 4)));
    const talk = (k: string, p?: Player, gap = 3.5) => { if (g.now - crowdSay < gap) return; crowdSay = g.now; void g.say(k, p ? { p } : {}).catch(() => {}); };
    const shame = (f: F, v: number, why: string) => { v += rng.range(0, 0.8); if (v > f.how) { f.how = v; f.why = why; } g.moment(f.p, v); };
    ribbons(w, () => fs.map(f => ({ u: f.u, n: f.ribs, gold: f.gold, glow: f.glow, c: f.p.c })), n * 5);

    // ---------------------------------------------------------------- the sums
    const inside = (x: number, y: number) => ((x - G.x) / G.rx) ** 2 + ((y - G.cy) / G.ry) ** 2 < 0.94;
    /** Everything about a flight, worked out before anybody leaves the ladder. */
    const plan = (f: F, h: Hold): Plan => {
      const { a, p } = f.aim, heft = 1 - (f.p.body.heft - 1) * 0.05, q = Math.max(0.5, p * REACH * heft), D = h.x - O.x, H = h.y - O.y, wide = h.r * 0.95, near = (x: number) => { let b = 0; SPOTS.forEach((s, i) => { if (Math.abs(s.x - x) < Math.abs(SPOTS[b]!.x - x)) b = i; }); return b; };
      const base = { lift: 16, low: false, spot: 0 }; if (p < 0.06) return { kind: 'flop', x: 0, y: 0, d: -60, ...base };
      const co = Math.cos(a); if (co < 0.06 || Math.sin(a) < -0.2) return { kind: 'short', x: SPOTS[0].x, y: SPOTS[0].y, d: -30, ...base, lift: co < 0.06 ? 46 : 6 };
      const ta = Math.tan(a), c2 = co * co, at = (x: number) => { const X = x - O.x; return O.y + X * ta - (X * X) / (2 * q * c2); }, root = (y: number) => { const s = ta * ta - (2 * (y - O.y)) / (q * c2); return s < 0 ? null : O.x + q * c2 * (ta + Math.sqrt(s)); }, bulge = (x: number) => clamp((x - O.x) ** 2 / (2 * q * c2), 5, 52);
      const X = root(h.y), top = O.y + (q * Math.sin(a) ** 2) / 2, d = X === null ? -(h.r + 1.5 + (h.y - top)) : X - h.x, help = g.tough(1.3, 0.6, 0) + g.kind(f.p, 0, 1.2);
      if (X !== null && Math.abs(d) <= wide + help) return { kind: 'in', x: h.x + clamp(d, -wide, wide), y: h.y, d: clamp(d, -wide, wide), lift: bulge(X), low: false, spot: 0 };
      // past the hat, or under it: is there some Sir Reginald in the way?
      let x = G.x - 0.5, y = at(x); if (X !== null && (d < 0 || X < x)) { x = X; y = h.y; }
      const low = X === null, spot = near(root(1) ?? -12), hit = (kind: Kind, x: number, y: number): Plan => ({ kind, x, y, d, lift: bulge(x), low, spot });
      if (y > G.top - 0.5 && d > 0) return hit('over', G.x + 6, 21);
      if (inside(x, y)) { const s = f.i % 2 ? 1 : -1; return y > 12.8 ? hit('monocle', G.monX + ((f.i * 7) % 5 - 2) * 0.3, G.eyeY + 1.1) : y > 9.9 ? hit('lip', G.x + s * 5.6, G.lip + 0.3) : hit('belly', clamp(x, G.x - 5, G.x + 5), clamp(y, 4, 8.6)); }
      if (d > 0) return hit('over', G.x + 6, 21);
      return { kind: 'short', x: SPOTS[spot]!.x, y: SPOTS[spot]!.y, d, lift: bulge(SPOTS[spot]!.x), low, spot };
    };
    /** the pull that lands in the middle at this angle */
    const perfect = (a: number, h: Hold) => { const D = h.x - O.x, H = h.y - O.y, c = Math.cos(a); return (D * D) / (2 * c * c * Math.max(0.5, D * Math.tan(a) - H)) / REACH; };

    // ---------------------------------------------------------------- everybody who is on the way somewhere
    /** thirty curves into one hat would be one lump: in the middle of the way they fan out, and come together again */
    const fan = (f: F, k: number) => { const s = Math.sin(k * Math.PI) * SC * (n > 18 ? 1.7 : n > 6 ? 1.15 : 0.8); return { x: (((f.i * 3) % 5) - 2) * 0.75 * s, y: (((f.i * 2) % 5) - 2) * 0.8 * s + ((f.i % 3) - 1) * 0.3 * s }; };
    const begin = (f: F, ...s: Seg[]) => { if (f.st === 'nose') f.u.scale = SC; f.act = s; f.k = 0; f.begun = false; f.st = 'busy'; };
    const move = (f: F, x: number, y: number, z: number, dt: number) => { const u = f.u, q = Math.max(dt, 1e-3); u.vx = clamp((x - u.x) / q, -30, 30); u.vy = clamp((y - u.y) / q, -30, 30); if (Math.abs(u.vx) > 1) u.face = u.vx > 0 ? 1 : -1; u.x = x; u.y = y; u.z = z; };
    const arc = (f: F, s: number, to: () => P3, lift: number, o: { turns?: number; mood?: Puppet['mood']; in?: () => void; out?: () => void; pull?: (k: number, q: P3) => void } = {}): Seg => { let from: P3 = { x: 0, y: 0, z: 0 }, spin = 0; return { s, in: () => { from = { x: f.u.x, y: f.u.y, z: f.u.z }; spin = f.u.spin; f.u.mood = o.mood ?? 'flail'; f.u.visible = true; o.in?.(); }, go: (k, dt) => { const e = to(), q = { x: lerp(from.x, e.x, k), y: lerp(from.y, e.y, k) + lift * k * (1 - k), z: lerp(from.z, e.z, smooth(k)) }; o.pull?.(k, q); move(f, q.x, q.y, q.z, dt); f.u.spin = spin * (1 - k) - (o.turns ?? 0) * Math.PI * 2 * k; }, out: () => { f.u.spin = 0; o.out?.(); } }; };
    const still = (s: number, o: Omit<Seg, 's'> = {}): Seg => ({ s, ...o });
    const spotAt = (i: number, f: F): P3 => ({ x: SPOTS[i]!.x + ((f.i * 5) % 7 - 3) * 0.32, y: SPOTS[i]!.y, z: SPOTS[i]!.z + (f.i % 3) * 0.3 });
    /** headfirst into the hay, a pond or somebody's bedroom */
    const crash = (f: F, i: number): Seg => still(0.9, { in: () => {
      const s = SPOTS[i]!, u = f.u; u.vx = u.vy = 0; u.mood = 'flail'; w.shake(0.12); u.punch(-0.5);
      if (s.what === 'pond') { g.play('splash', { pan: u.x / 20 }); w.bits.burst('drop', u.x, 0.4, u.z, 14, { colours: ['#8fd6ea', '#ffffff', '#4fb3d2'], speed: 5, up: 8, size: 0.4 }); u.spin = 0; u.y = -0.7 * SC; u.mood = 'float'; }
      else { u.spin = Math.PI; g.play(s.what === 'hay' ? 'land' : 'crash', { vol: 0.6, pan: u.x / 20 }); w.bits.burst(s.what === 'hay' ? 'leaf' : 'paper', u.x, u.y + 1, u.z, 14, { colours: s.what === 'hay' ? ['#f7dd85', '#e9bf4f'] : ['#e0672f', '#f7e3c3'], speed: 5, up: 6 }); }
    }, out: () => { f.st = 'down'; } });
    const plop = (f: F): Seg[] => [arc(f, 0.95, noseAt, 26, { turns: 1.5, in: () => { g.play('boing', { rate: 0.8 }); w.tag(f.u, f.p.name, { c: f.p.c, size: 1.2 }); }, out: () => {
      f.st = 'nose'; f.nosed++; f.u.scale = NOSE; f.u.spin = Math.PI; f.u.punch(-0.8); g.play('pop', { rate: 0.5, vol: 1 }); g.play('squeak', { delay: 0.1 }); g.play('laugh', { delay: 0.35 }); R.twitch(0.6); R.raise = 1; g.later(0.8, () => { R.raise = 0; }); w.shake(0.25); w.punch(0.6); w.bits.burst('star', f.u.x, f.u.y + 1, 0, 10, { speed: 6 });
      w.tag(f.u, `Nose, by ${f.p.name}`, { c: f.p.c, size: 1.05, secs: 3.6 }); g.fx(f.p, { m: 'PLOP!', sub: 'You are his new nose', v: [120, 40, 200], s: 'pop', ms: 1700 }); shame(f, 4.6, rng.pick(['Worked as a nose. Very convincing.', 'Became the nose of a giant', 'Applied for the hat, got the nose'])); talk('hat.nose', isHouse(f.p) ? fs.find(q => !isHouse(q.p) && q === f)?.p : f.p, 1);
    } })];
    const settle = (f: F, d: number) => { f.d = d; f.hits++; f.st = 'hat'; f.u.spin = 0; f.u.vx = f.u.vy = 0; f.u.mood = 'cheer'; f.u.punch(-0.6); f.sitX = d; f.sitZ = ((f.i * 3) % 5 - 2) * 0.32; };
    const landed = (f: F, d: number, how = 'IN THE HAT!') => { settle(f, d); f.ribs++; g.sound.ladder(inHat().length, 0.5); R.bump(0.07); w.bits.burst('star', f.u.x, f.u.y + 1.4 * SC, f.u.z + 1, 6, { colours: [f.p.c, '#ffffff', '#ffc61a'], speed: 4 }); g.fx(f.p, { m: how, sub: 'You win a ribbon', v: [40, 30, 90], s: 'coin', ms: 1500 }); };

    /** what happens to somebody from the bell until they lie still */
    const fate = (f: F, nose: boolean, last: boolean, caught?: { goose: Puppet; k: number; n: Nasty }, squashed?: { k: number; by: Player }, jelly = false, plonk = false): Seg[] => {
      const q = f.plan!, h = target, end = { x: q.x, y: q.y - (q.kind === 'in' ? SC : 0), z: q.kind === 'in' ? h.z : q.kind === 'short' ? 2 : -1.2 }, u = f.u, tail: Seg[] = nose ? plop(f) : [];
      const fall = (T = 0.8, lift = 12): Seg[] => { const i = f.i % 3; return nose ? [] : [arc(f, T, () => spotAt(i, f), lift, { turns: 1 }), crash(f, i)]; };
      if (q.kind === 'flop') { return [still(0.25 + (f.i % 5) * 0.09, { in: () => { u.mood = 'dizzy'; } }), arc(f, 0.8, () => ({ x: f.seat.x + 1.6, y: 0.2, z: 5 }), 9, { turns: 0.5, in: () => { g.play('slide', { vol: 0.4 }); shame(f, 2.4, 'Fell off the ladder without any help'); } }), still(0.7, { in: () => { u.spin = Math.PI / 2; g.play('thud', { vol: 0.5 }); u.punch(-0.7);}, out: () => { u.spin = 0; f.st = 'down'; } }), ...tail]; }
      const fly = (out: () => void, k1 = 1): Seg => { const c = arc(f, FLY, () => end, q.lift, { turns: q.kind === 'in' ? 1 : 1.5, in: () => { u.punch(0.7); f.coil = 1; }, pull: (k, e) => { const o = fan(f, k); e.x += o.x + (q.bend ?? 0) * (k < 0.55 ? k : 0.55 * (1 - smooth((k - 0.55) / 0.4))); e.y += o.y; } }); return { s: FLY * k1, in: c.in, go: (k, dt) => { c.go!(k * k1, dt); if (last) magnet(f, k); }, out: () => { u.spin = 0; f.glow = 0; out(); } }; };
      if (caught) return [fly(() => {
        g.play('horn', { rate: 1.5 }); g.play('gasp', { vol: 0.6 }); g.fx(f.p, { m: 'HONK!', sub: 'The goose has got you', v: [80, 40, 80], s: 'hurt', ms: 1700 }); g.spot(f.p); shame(f, 4.1, rng.pick(['Taken by a goose, delivered to a church', 'Went up a champion, came down an egg'])); w.bits.burst('feather', u.x, u.y + 1, u.z + 0.5, 12, { colours: ['#ffffff', '#f4f0e6'], speed: 4 });
      }, caught.k), (() => { let a: P3 = { x: 0, y: 0, z: 0 }; return { s: 1.5, in: () => { a = { x: u.x, y: u.y, z: u.z }; u.mood = 'float'; }, go: (k: number, dt: number) => { const s = smooth(k), x = lerp(a.x, -5.6, s), y = lerp(a.y, CHURCH - 0.4, s) + Math.sin(k * Math.PI) * 3, z = lerp(a.z, -6.6, s); move(f, x, y, z, dt); caught.goose.x = x + 0.5; caught.goose.y = y + u.tall * 0.9; caught.goose.z = z + 0.3; caught.goose.vx = -6; caught.goose.face = -1; }, out: () => { f.st = 'nest'; u.mood = 'sit'; u.vx = u.vy = 0; g.play('pop'); g.play('squeak'); } }; })()];
      if (squashed) return [fly(() => { g.play('splat'); g.hit(u, 1); w.bits.burst('leaf', u.x, u.y + 1, u.z + 0.4, 12, { colours: ['#6fae4b', '#c6e89a'], speed: 5 }); g.fx(f.p, { m: 'CABBAGE!', sub: `${squashed.by.name} did that`, v: [90, 40, 60], s: 'hurt', ms: 1700 }); shame(f, 3.5, `Shot down by a cabbage from ${squashed.by.name}`); }, squashed.k), ...(nose ? [] : fall(0.9, 4)), ...tail];
      if (q.kind === 'in' && plonk) return [fly(() => { g.play('ding', { rate: 0.6 }); g.play('drum', { rate: 0.7 }); g.play('boing'); u.punch(-0.7); g.fx(f.p, { m: 'PLONK!', sub: 'There was a piano there', v: [120, 40, 60], s: 'hurt', ms: 1700 }); shame(f, 3.9, rng.pick(['Landed on the one place with a piano', 'Played a piano with the whole body'])); }), ...fall(0.95, 26), ...tail];
      if (q.kind === 'in' && jelly) { const d2 = q.d * 1.55, out = Math.abs(d2) > h.r * 0.95; return [fly(() => { g.play('boing', { rate: 0.9 }); g.play('squeak', { vol: 0.5 }); u.punch(0.8); R.bump(0.1); }), arc(f, 0.85, () => ({ x: h.x + d2, y: h.y, z: h.z }), 21, { turns: 1, out: () => { if (!out) landed(f, d2); else { g.fx(f.p, { m: 'BOING!', sub: 'The jelly did not want you', v: [60, 40, 60], s: 'hurt', ms: 1600 }); shame(f, 3.7, 'Was in the hat, then met the jelly'); } } }), ...(out ? [...fall(0.8, 6), ...tail] : [])]; }
      if (q.kind === 'in') return [fly(() => { if (last) sunk(f); else landed(f, q.d); })];
      const words = () => { const m = Math.max(1, Math.round(Math.abs(q.d))); f.hint = q.low && q.kind !== 'short' ? 'Last time: too low. Aim higher!' : q.d === -30 ? 'Wrong way! Pull down and to the left' : q.d < 0 ? (q.low ? 'Too low! Aim higher and pull more' : `${m} metres short. Pull ${m > 9 ? 'much' : 'a bit'} more`) : `${m} metres too far. Pull a bit less`; };
      words(); const note = (m: string, s = '') => { g.fx(f.p, { m, sub: s || (q.d === -30 ? 'Wrong way! Pull to the left' : q.d < 0 ? (q.low ? 'Aim higher!' : 'Too short: pull more') : 'Too far: pull less'), v: [90, 40, 60], s: 'hurt', ms: 1900 }); };
      const buzz = () => { flies++; talk(flies < 4 ? 'hat.fly' : 'hat.shoes', undefined, 4.2); };
      if (q.kind === 'belly') { const luck = !last && vol === 0 && Math.abs(q.d) < h.r + g.tough(9, 6, 3); return [fly(() => { u.punch(-1); u.jolt(-0.4); R.wobble(0.9); g.play('boing', { rate: 0.55, vol: 1 }); g.play('thud', { vol: 0.5 }); buzz(); if (!luck) note('BOING!'); }), still(0.14), ...(luck ? [arc(f, 0.95, () => ({ x: h.x + clamp(q.d * 0.4, -h.r * 0.8, h.r * 0.8), y: h.y, z: h.z }), 20, { turns: -1, out: () => landed(f, clamp(q.d * 0.4, -h.r * 0.8, h.r * 0.8), 'BOUNCED IN!') })] : [...(nose ? [] : [arc(f, 1.15, () => spotAt(f.i % 2, f), 34, { turns: -2, in: () => { g.play('whoosh'); shame(f, 3.2, rng.pick(['Bounced off a belly, over a whole village', 'The belly laughed, and off they went'])); } }), crash(f, f.i % 2)]), ...tail])]; }
      if (q.kind === 'lip') { const s = q.x > G.x ? 1 : -1; return [fly(() => { g.play('stretch', { rate: 1.2 }); R.twitch(s * 0.8); buzz(); note('WHEEE!'); shame(f, 3.7, rng.pick(['Swung three times round a moustache', 'Took the moustache for a merry go round'])); }), { s: 1.05, go: (k, dt) => { const an = -s * k * k * Math.PI * 6 + (s > 0 ? Math.PI : 0), c = R.place(q.x, q.y, G.z + 1.8); move(f, c.x + Math.cos(an) * 1.7, c.y - 1 * SC + Math.sin(an) * 1.7, c.z, dt); u.spin = an * 1.0; u.mood = 'flail'; if (Math.floor(k * 9) !== Math.floor((k - dt) * 9)) R.twitch(s * 0.16); }, out: () => { u.spin = 0; g.play('whoosh', { rate: 1.3 }); R.twitch(-s * 0.8); } }, ...fall(1, 24), ...tail]; }
      if (q.kind === 'monocle') { let y0 = 0; return [fly(() => { g.play('splat', { rate: 1.2 }); w.shake(0.2); w.punch(0.4); buzz(); note('SQUEAK!'); shame(f, 4, rng.pick(['Slid down a monocle like a raindrop', 'Eye to eye with the judge, very flat'])); y0 = u.y; R.watch(u.x, u.y); }), { s: 1.75, in: () => { y0 = u.y; u.punch(-0.6); }, go: (k, dt) => { const c = k < 0.18 ? 0 : (k - 0.18) / 0.82, st = c + Math.sin(c * 25) * 0.012; move(f, u.x, lerp(y0, G.lip - 0.7, clamp(st)), -1.6, dt); u.vx = u.vy = 0; u.mood = 'freeze'; u.scale = SC * lerp(1.25, 1.1, k); R.watch(u.x, u.y + 1); if (Math.floor(c * 5) !== Math.floor((c - dt / 1.75) * 5)) g.play('squeak', { rate: 1.35 - c * 0.7, vol: 0.55 }); }, out: () => { u.scale = SC; g.play('pop'); } }, ...fall(0.8, 6), ...tail]; }
      if (q.kind === 'over') return [fly(() => { g.play('whoosh', { rate: 0.8 }); note('GOODBYE!'); shame(f, 3.8, rng.pick(['Flew over the giant and the whole county', 'Missed a man sixty metres tall'])); }), { ...arc(f, 1.2, () => ({ x: 24, y: 12, z: -40 }), 10, { turns: 3, out: () => { u.visible = false; g.play('bell', { vol: 0.8 }); w.bits.burst('spark', 24, 12, -39, 3, { colours: ['#ffffff'], size: 3, speed: 0.5, gravity: 0, life: 0.7 }); f.st = 'down'; } }) }, ...(nose ? [still(0.3), ...tail] : [])];
      // short: down into the village
      const i = q.spot; end.x = spotAt(i, f).x; end.y = SPOTS[i]!.y; return [fly(() => { note(SPOTS[i]!.what === 'pond' ? 'SPLASH!' : 'CRUNCH!'); shame(f, 3, SPOTS[i]!.what === 'pond' ? 'Aimed for a hat, found a duck pond' : SPOTS[i]!.what === 'hay' ? 'Aimed for a hat, found a haystack' : 'Came through the roof during supper'); }), crash(f, i), ...tail];
    };
    /** Ribbons pull. Everybody can see it: they glow, they tug, and the curve bends. */
    const magnet = (f: F, k: number) => { if (!f.ribs || !f.plan || f.plan.kind === 'flop') return; f.glow = k > 0.35 && k < 0.97 ? 1 : 0; if (k > 0.35 && Math.floor(g.now * 9 + f.i) % 5 === 0 && w.bits) w.bits.burst('spark', f.u.x, f.u.y + 1, f.u.z + 0.4, 1, { colours: ['#ffc61a', '#ffffff'], speed: 1.5, size: 0.4 }); };
    const sunk = (f: F) => { f.st = 'gone'; f.glow = 0; f.u.visible = false; g.play('thud', { vol: 0.45, rate: rng.range(0.7, 1) }); R.bump(0.06); w.bits.burst('star', f.u.x, R.at.y + 0.6, R.at.z + 1, 5, { colours: [f.p.c, '#ffffff'], speed: 4 }); g.fx(f.p, { m: 'IN THE HAT!', sub: 'How near to the middle?', v: [60, 30, 60], s: 'coin', ms: 1600 }); };

    /** nobody sits on anybody: whoever is in the hat moves up a little, in the order in which they landed */
    const spreadOut = (dt: number) => { const l = inHat(); for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) { const p = l[a]!, q = l[b]!, dx = q.sitX - p.sitX || (p.i < q.i ? 0.01 : -0.01), gap = Math.min(1.25 * SC, (target.r * 1.8) / l.length) - Math.abs(dx); if (gap > 0) { const m = Math.sign(dx) * gap * Math.min(0.5, dt * 9); p.sitX -= m; q.sitX += m; } } for (const f of l) f.sitX = clamp(f.sitX, -target.r * 0.92, target.r * 0.92); };
    // ---------------------------------------------------------------- one clock for everything that moves
    const things: ((dt: number) => boolean)[] = [];
    g.during(dt => {
      if (w.replaying) return true; const s = slowed(g, dt); R.update(s); spreadOut(s);
      for (let i = things.length - 1; i >= 0; i--) if (things[i]!(s)) things.splice(i, 1);
      for (const f of fs) {
        const u = f.u; if (f.st === 'gone') continue; let left = s;
        while (f.act.length && left >= 0) { const a = f.act[0]!; if (!f.begun) { f.begun = true; f.k = 0; a.in?.(); } const step = Math.min(left, Math.max(0, a.s - f.k)); f.k += step; left -= step; a.go?.(clamp(f.k / Math.max(0.001, a.s)), Math.max(step, 1e-3)); if (f.k >= a.s - 1e-6) { f.act.shift(); f.begun = false; a.out?.(); if ((f.st as string) !== 'busy' && !f.act.length) break; if (f.act.length) f.st = 'busy'; } else break; }
        if (f.act.length) continue;
        if (f.st === 'ladder') { const want = aiming && f.p.done && f.p.aim.p > 0.06 ? -0.16 * SC * (0.4 + f.p.aim.p) : 0; f.coil = damp(f.coil, want, 10, s); u.x = f.seat.x; u.z = f.seat.z; u.y = f.seat.y + Math.max(-0.4, f.coil); u.vx = u.vy = 0; u.spin = 0; u.face = 1; if (!closing) u.mood = aiming && f.p.done ? 'brace' : R.walking > 0.3 ? 'dizzy' : 'idle'; }
        else if (f.st === 'hat') { const h = R.at; u.x = h.x + f.sitX * 0.86 * (h.r / Math.max(1, target.r)); u.y = h.y - (h.y > 14 ? 0.3 : 0.72) * SC + R.jolt * 0.6 + Math.sin(R.hat.rotation.z) * f.sitX; u.z = h.z + f.sitZ; u.vx = u.vy = 0; u.spin = 0; if (u.mood !== 'cheer' && u.mood !== 'brace') u.mood = 'idle'; u.face = -1; }
        else if (f.st === 'nose') { const q = noseAt(); u.x = q.x + Math.sin(g.now * 3) * 0.12; u.y = q.y - u.tall * 0.3; u.z = q.z; u.spin = Math.PI + Math.sin(g.now * 2.2) * 0.12; u.mood = 'flail'; u.vx = u.vy = 0; }
        else if (f.st === 'nest') { u.x = -5.6 - (R.walking > 0.05 ? 0 : 0); u.mood = 'sit'; }
      }
      if (homing) for (const f of fs) if ((f.st === 'down' || f.st === 'nest') && !f.act.length) begin(f, still(0.1 + (f.i % 6) * 0.09), ...home(f));
      for (const f of fs) { if (f.st !== 'ladder') f.coil = damp(f.coil, f.st === 'busy' && f.coil > 0.05 ? 0.55 * SC : 0, 9, s); springs(f.i, f.coil); }
      return false;
    });
    let fogged = 1, fogTo = 1; w.every((dt, t) => { fogged = damp(fogged, fogTo, fogTo ? 2.6 : 3.4, dt); if (chair.visible && !closing) { chair.position.set(R.at.x, R.at.y - 1.1 + Math.sin(t * 2) * 0.1, R.at.z); } if (flag) { FOG.forEach(([dx, dy], i) => { const m = V.bank[i]!.mesh; m.visible = fogged < 0.97; m.position.set(R.at.x + dx + Math.sin(t * 0.7 + i) * 0.25 + Math.sign(dx || 1) * fogged * 30, R.at.y + dy + 1.1 + R.at.z * 0.1 + Math.sin(t * 0.9 + i * 2) * 0.12, R.at.z + R.at.r * 1.45 + 0.8 + i * 0.16); }); flag.visible = R.worn < 0.02; flag.position.set(R.at.x, R.at.y - 1, R.at.z); flag.rotation.z = Math.sin(t * 2.2) * 0.05; } });
    // a phone of one's own: while aiming you see yourself and the hat, in the air you see yourself
    w.own = (u, shot) => {
      if (own === 'off') return null; const h = target; if (own === 'fly') return { x: u.x + 1, y: u.y + 5, z: u.z + 27, lx: u.x + 1, ly: u.y + 1.2, lz: u.z, fov: 30 };
      const x0 = Math.min(u.x - 2.2 * SC, h.x - h.r - (u.x > h.x - h.r - 1 ? 7 : 0)), x1 = Math.max(u.x + 2 * SC, h.x + h.r * 1.4 + h.z * 0.45), y0 = Math.min(u.y - 1, h.y - h.r), y1 = Math.max(u.y + 3.2 * SC, h.y + 4), H = Math.min(25, Math.max((x1 - x0) * 0.585, y1 - y0 + 2)), cx = (x0 + x1) / 2, cy = Math.max((y0 + y1) / 2, H / 2 - 1.2); return { x: cx, y: cy + 3, z: H * 1.87 + shot.lz, lx: cx, ly: cy, lz: 0, fov: 30 };
    };
    R.onStep = (_, x) => { V.hop(0.35); g.play('thud', { rate: 0.5, vol: 0.9 }); w.shake(0.3); if (V.crunch(x)) { g.play('crack', { vol: 0.5, rate: 0.8 }); w.bits.burst('paper', x, 1, 1, 12, { colours: ['#e0672f', '#f7e3c3', '#d9532c'], speed: 6, up: 6 }); } w.bits.burst('puff', x, 0.4, 0.5, 8, { speed: 5, size: 0.7 }); };
    /** He walks on, the village goes by, and everybody who is lying about gets back on the ladder. */
    const stroll = async (secs: number) => {
      const from = V.scroll; V.cow.mood = 'run';
      homing = true;
      await g.loop((_, t) => { const k = clamp(t / secs); R.walking = Math.min(1, k * 6, (1 - k) * 5); V.scroll = from + CHUNK * smooth(k); V.cow.vx = 8 * Math.min(1, k * 5, (1 - k) * 5); return k >= 1; });
      R.walking = 0; V.cow.mood = 'idle'; V.cow.vx = 0;
    };
    const home = (f: F): Seg[] => [arc(f, 0.85, () => f.seat, 16, { turns: 1, in: () => { if (f.u.y > 15 || f.u.z < -20 || !f.u.visible) { f.u.place(f.seat.x + 1, 27, f.seat.z); } g.play('boing', { vol: 0.25, rate: 1.4 }); }, out: () => { f.st = 'ladder'; f.coil = -0.3 * SC; f.u.punch(-0.4); g.play('land', { vol: 0.2 }); } })];

    // ---------------------------------------------------------------- robots
    g.botPlay = (p, _dt, send) => {
      const f = fs.find(q => q.p === p), b = p.bot!; if (!f || p.pad?.k !== 'sling') return false; if (!f.bot || g.now < f.bot) return true; f.bot = 0;
      if (f.st === 'hat') { send({ a: rng.range(1.9, 3), p: rng.range(0.5, 1), t: g.ms }); return true; }
      const h = target, best = 0.6 + Math.atan2(h.y - O.y, h.x - O.x) * 0.5 + 0.22, a = clamp(best + rng.bell() * 0.14, 0.4, 1.35), sd = (0.07 + 0.27 * (1 - b.skill)) * g.tough(1.25, 1, 0.85) * (isHouse(p) ? 1.35 : 1), err = rng.bell() * sd; let q = perfect(a, h) * (1 + err);
      // the house never sits exactly in the middle when it counts
      if (isHouse(p) && vol === VOL - 1) { const least = g.tough(0.075, 0.055, 0.035) * rng.range(1, 1.3); if (Math.abs(err) < least) q = perfect(a, h) * (1 + (err < 0 ? -least : least)); }
      send({ a, p: clamp(q, 0.1, 1), t: g.ms }); return true;
    };
    const wake = (secs: number) => { for (const f of fs) f.bot = g.now + secs * rng.range(g.edition === 'hiccup' ? 0.6 : 0.2, 0.82); };

    // ---------------------------------------------------------------- the places where he holds the hat
    const j = () => rng.range(-0.8, 0.8), WAIST: Hold = { x: 1.9 + j() * 0.6, y: 8.5, z: 2.6, r: 4.7 }, FRONT: Hold = { x: 8.6 + j(), y: 6.7, z: 3.6, r: 4.2 }, HIGH: Hold = { x: 1.3 + j(), y: g.edition === 'clouds' ? 16.2 : 18, z: 1.5, r: 3.9 }, LOW: Hold = { x: 3.2 + j(), y: 5.2, z: 3.4, r: 3.9 }, SIDE: Hold = { x: 12.4 + j(), y: 12.4, z: 3.4, r: 4.1 }, LAST: Hold = { x: 4.8 + j(), y: 7.4, z: 9, r: 4.4 };
    const places: Hold[] = g.span([WAIST, FRONT, LAST], [WAIST, FRONT, HIGH, LAST], [WAIST, FRONT, HIGH, LOW, SIDE, LAST]); for (const h of places) h.r *= g.tough(1.12, 1, 0.86);
    const traps = nasties(g, 0, 1, 0.01), when = traps.map((_, i) => { const l = VOL > 3 ? Array.from({ length: VOL - 2 }, (_, k) => k + 1) : [1, 0]; return i < l.length * 2 ? l[i % l.length]! : i % (VOL - 1); });

    // ---------------------------------------------------------------- curtain up: a shoe, a waistcoat, an eye
    R.hold = { x: -3, y: 5, z: 2.6, r: WAIST.r }; R.at = { ...R.hold }; g.rest('Look up!'); for (const f of fs) if (f.ribs) g.later(4.6, () => g.fx(f.p, { m: 'GOLD RIBBON!', sub: 'You are leading. It pulls to the middle', s: 'chime', v: [40, 30, 40], ms: 2200 }));
    { const quick = g.span(0.72, 1, 1);
      w.look({ x: 11, y: 1.5, z: 17, lx: 10.4, ly: 3, lz: 0, fov: 36 }, 0);
      const from = V.scroll; R.look.x = 0; R.look.y = 2; g.play('wind', { vol: 0.4 });
      await g.loop((_, t) => { const k = clamp(t / (1.7 * quick)); R.walking = k < 0.9 ? 1 : (1 - k) * 10; V.scroll = from + CHUNK * smooth(k); return k >= 1; }); R.walking = 0;
      w.look({ x: G.x - 1, y: 13, z: 21, lx: G.x, ly: 13.4, lz: 0, fov: 34 }, 1.5 * quick); g.play('whoosh', { rate: 0.5 }); await g.wait(1.55 * quick); void g.say('hat.normal', { queue: true }).catch(() => {}); R.raise = 1; await g.wait(1.35 * quick); R.raise = 0; }
    fogTo = 0; w.look(AIM, 1.3); R.hold = { ...WAIST }; R.watch(O.x, O.y); await g.wait(0.9); w.tagAll(g.players);

    // ---------------------------------------------------------------- the volleys
    let scored = 0;
    const volley = async () => {
      const last = vol === VOL - 1; target = { ...places[vol]! };
      if (vol >= 2 && !scored && !last) target = { ...target, x: 3, y: 8, r: target.r * 1.15 }; // he kindly holds it lower
      R.quick = 3; R.hold = { ...target }; R.tipTo = 0; const h = target, mine = last ? [] : traps.filter((_, i) => when[i] === vol), gooseN = mine.filter(t => t.what === 'goose'), pianoN = mine.filter(t => t.what === 'piano'), jellyN = mine.filter(t => t.what === 'jelly');
      if (h.y > 15) { R.raise = 1; talk('hat.lady'); R.watch(-5.6, CHURCH); g.later(2.4, () => { R.raise = 0; }); }
      fogTo = 0; chair.visible = last; chair.scale.setScalar(1.25);
      // ---- what the people who were Worst in Show have thought of
      const line = 16.2 + rng.range(-0.6, 0.6), side = rng.chance(0.5) ? 1 : -1, extra: Puppet[] = [], objs: THREE.Object3D[] = [], sides = new Set<number>(); let over = false;
      gooseN.forEach((t, i) => { const u = bg.goose[i % 3]!, y = line - i * 2.1; u.visible = true; u.mood = 'flail'; u.place(26, y, 2.6); u.face = -1; g.later(0.3 + i * 0.7, () => { blame(g, t, u, 6); g.play('horn', { rate: 1.4, vol: 0.5 }); }); const r = t.by && rider(g, t.by, 0.9); if (r) extra.push(r); let s = 0; things.push(dt => { s += dt; if (aiming || !flying) { u.x = damp(u.x, 17.5 - i * 2, 3, dt); u.y = y + Math.sin(s * 5) * 0.35; u.vx = -3; } if (r) { r.x = u.x - 0.2; r.y = u.y + u.tall * 0.62; r.z = u.z - 0.1; } return over; }); });
      if (gooseN.length) drawDots(V.line, 0, 40, k => ({ x: lerp(-12, 17, k), y: line, z: 2.2 }), '#ff7f1f'); V.line.count = gooseN.length ? 40 : 0;
      pianoN.forEach((t, i) => { const u = bg.piano[i % 3]!, sd = i % 2 ? -side : side; sides.add(sd); const px = h.x + sd * h.r * 0.55, py = h.y + (h.y > 15 ? 4.4 : 7.5); u.visible = true; u.mood = 'float'; u.place(px, py + 14, h.z); g.later(0.2 + i * 0.8, () => { blame(g, t, u, 6); g.play('creak'); }); const r = t.by && rider(g, t.by, 0.9); if (r) extra.push(r); let s = 0, vy = 0, hit = false, y = py + 14; if (!i) V.crane.position.set(px, 60, h.z - 0.3); things.push(dt => { s += dt; if (!flying) { y = damp(y, py, 3, dt); u.x = px + Math.sin(s * 2) * 0.35; u.spin = Math.sin(s * 2) * 0.09; if (Math.floor(s / 1.6) !== Math.floor((s - dt) / 1.6)) g.play('creak', { vol: 0.35 }); } else if (!hit) { vy -= 60 * dt; y += vy * dt; if (y < h.y - 1.2) { y = h.y - 1.2; hit = true; g.play('crash'); g.play('drum', { rate: 0.6 }); g.play('cymbal', { vol: 0.5 }); R.bump(-0.35); w.shake(0.4); w.bits.burst('note', px, y + 2, h.z + 1, 16, { speed: 6, up: 8, size: 0.5 }); pour(sd); } } u.y = y; if (!i) V.crane.position.set(u.x, flying ? damp(V.crane.position.y, 40, 1.5, dt) : y + u.tall + 1.4, h.z - 0.3); if (r) { r.x = u.x; r.y = u.y + u.tall * 0.92; r.z = u.z - 0.1; } return over; }); });
      if (!pianoN.length) V.crane.position.y = 60;
      jellyN.forEach((t, i) => { const o = trapJelly(t.by?.name ?? 'mistake'); o.children[1]!.position.set(0, -1.05 - i * 0.82, 2.4); /* on the front of the hat, where nobody sits in front of it */ o.scale.setScalar(h.r * 0.52); objs.push(o); w.set.add(o); g.later(0.4 + i * 0.7, () => { blame(g, t); g.play('squeak', { rate: 0.7 }); }); const r = t.by && rider(g, t.by, 0.8); if (r) extra.push(r); let s = 0; things.push(dt => { s += dt; const q = 1 + Math.sin(s * 9) * 0.06; o.position.set(R.at.x + (i - (jellyN.length - 1) / 2) * 1.2, R.at.y - 0.34 * h.r + R.jolt, R.at.z + 0.2 - i * 0.4); o.scale.set(h.r * 0.52 / q, h.r * 0.52 * q, h.r * 0.5); if (r) { r.x = o.position.x + h.r * 0.5; r.y = o.position.y + h.r * 0.62; r.z = o.position.z - 0.5; } return over; }); });
      let flying = false;
      /** the piano hits the brim, and whoever sits on that side is poured out */
      const pour = (sd: number) => { R.tipTo = sd * 0.42; g.later(0.7, () => { R.tipTo = sd * 0.08; }); for (const f of inHat()) if (f.d * sd > 0) { g.fx(f.p, { m: 'POURED OUT!', sub: 'A piano sat down beside you', v: [150, 40, 60], s: 'hurt', ms: 1700 }); shame(f, 4.1, 'Poured out of a hat by a piano'); const i = f.i % 3; begin(f, arc(f, 1, () => spotAt(i, f), 14, { turns: sd * 1.5 }), crash(f, i)); } };
      if (vol) await g.wait(0.55);

      // ---- everybody aims, in secret
      const till = g.ms + AIMS * 1000; aiming = true; own = 'aim'; w.look(last ? { ...AIM, z: 44.5, y: 15.5 } : h.y > 15 ? { ...WIDE, y: 15.5, ly: 12.4, z: 49 } : h.x > 9.6 ? WIDE : AIM, 0.9); if (last && n > 6) w.tagAll(g.players); wake(AIMS);
      g.pads(p => { const f = fs.find(q => q.p === p)!, sit = f.st === 'hat', nose = f.st === 'nose', pad: SlingPad = { k: 'sling', veg: sit, end: till, label: last ? 'Last one! Pull back!' : sit ? 'Throw a cabbage!' : nose ? 'You are his nose!' : 'Pull back!', sub: sit ? 'You are in. Keep the others out!' : nose ? 'Aim his sneeze at the hat' : last && f.ribs ? `${f.ribs === 1 ? 'Your ribbon pulls' : f.ribs + ' ribbons pull'} you to the middle` : f.hint || (vol ? 'Land in the hat' : n > 12 ? `Look for the ${p.cn} shoes` : 'Let go. Everybody flies at the bell') }; return pad; });
      g.hud.prompt(last ? 'Last volley!' : vol ? (h.y > 15 ? 'Up high! Aim higher!' : 'Into the hat!') : 'Pull back and let go!', last ? 'Nearest to the golden chair wins' : vol ? undefined : 'Land in his hat', true); if (n > 6 && !last) g.later(3, () => { if (aiming) g.hud.prompt(null); });
      if (vol === 0 || g.level < 0) showArc(h); if (few || w.owner) for (const f of fs) if (f.plan && f.st === 'ladder') sketch(f);
      if (g.edition === 'hiccup') { g.later(AIMS * 0.32, () => { R.puff = 0.5; R.raise = 1; g.play('inflate', { rate: 1.3, vol: 0.6 }); g.fx(g.players, { m: 'HIC...', v: [20, 40, 20], ms: 700 }); }); g.later(AIMS * 0.46, () => { const to = h.x + (h.x > 6 ? -1 : 1) * rng.range(3, 4.4), dy = h.y > 15 ? -2 : rng.range(-1, 1.6); target.x = to; target.y = h.y + dy; R.quick = 13; R.hold = { ...target }; R.puff = 0; R.raise = 0; R.wobble(0.8); V.hop(1); w.shake(0.35); g.play('horn', { rate: 0.6 }); g.play('boing'); void g.hud.big('HIC!', { secs: 0.6, c: '#ffd34d' }).catch(() => {}); ghost.count = 0; if (vol === 0) showArc(target); }); }
      await g.gather({ secs: AIMS, done: p => g.now > (till / 1000) - AIMS * 0.35 && p.done && g.ms - (p.last?.t ?? 0) > (p.bot ? 0 : 900), last: false });
      await g.wait(0.4); const owing = () => g.ms < till + 700 && g.ms >= till && g.players.some(p => !p.bot && p.on && !p.last?.done); if (owing()) await g.loop(() => !owing());
      for (const f of fs) f.aim = { ...f.p.aim }; const throwers = inHat(), guns = new Map(throwers.map(f => [f, f.aim])); aiming = false; ghost.count = 0; trail.count = 0; g.hud.prompt(null);
      g.rest(last ? 'Up you go!' : 'Fly!'); own = 'fly';

      // ---- the bell, and where everybody is going to land
      homing = false; for (const f of fs) if (f.st === 'busy' || f.st === 'down') { f.act = []; f.begun = false; f.st = 'ladder'; f.u.visible = true; f.u.place(f.seat.x, f.seat.y, f.seat.z); } // nobody is ever left behind
      if (last) { g.sound.dip(0.25, 0.4); if (n > 12) g.later(0.7, () => { for (const f of fs) w.untag(f.u); }); /* thirty names in one hat are one heap of names */ } g.play('bell', { vol: 1 }); g.fx(g.players, { v: [90] }); flying = true;
      const up = fs.filter(f => f.st === 'ladder' || f.st === 'nose' || f.st === 'nest'); for (const f of up) { f.plan = plan(f, h); f.hint = ''; }
      if (last) for (const f of up) { const q = f.plan!, pull = 0.87 ** Math.min(5, f.ribs), raw = q.d; f.far = Math.abs(raw) * pull; if (q.kind !== 'flop' && q.kind !== 'in' && f.far <= h.r * 0.95) { f.plan = { ...q, kind: 'in', x: h.x + raw * pull, y: h.y, d: raw * pull }; } else if (q.kind === 'in') { q.d = raw * pull; q.x = h.x + q.d; } }
      if (last) for (const f of up) if (f.plan!.kind === 'in' && f.ribs) f.plan!.bend = clamp(f.plan!.d / 0.87 ** Math.min(5, f.ribs) - f.plan!.d, -4, 4) * 2.2;
      if (last && up.some(f => f.ribs)) { g.later(FLY * 0.9, () => g.play('zap', { vol: 0.4 })); }
      // geese first: whoever crosses the line where the goose is
      const caught = new Map<F, { goose: Puppet; k: number; n: Nasty }>(), shot = new Map<F, { k: number; by: Player }>();
      const posAt = (f: F, k: number) => { const q = f.plan!, o = fan(f, k); return { x: lerp(f.u.x, q.x, k) + o.x, y: lerp(f.u.y, q.y, k) + q.lift * k * (1 - k) + o.y, z: lerp(f.u.z, h.z, k) }; };
      gooseN.forEach((t, i) => { const y = line - i * 2.1, u = bg.goose[i % 3]!; let who: F | null = null, kk = 9; for (const f of rng.shuffle(up)) if (!caught.has(f) && f.plan!.kind !== 'flop') for (let k = 0.2; k < 0.9; k += 0.02) if (posAt(f, k).y + SC > y) { if (k < kk) { kk = k; who = f; } break; } const x0 = u.x, aimX = who ? posAt(who, kk).x : -30, T = who ? kk * FLY : 1.6; if (who) caught.set(who, { goose: u, k: kk, n: t }); let s = 0; things.push(dt => { s += dt; if (s < T) { u.x = lerp(x0, aimX + 0.4, s / T); u.y = y + Math.sin(s * 9) * 0.2; u.vx = -10; } else if (!who) { u.visible = false; return true; } else if (s > T + 1.7) { u.x += 9 * dt; u.y += 9 * dt; u.vx = 9; u.face = 1; if (s > T + 3.4) { u.visible = false; return true; } } return false; }); });
      // then the cabbages of those who sit in the hat already
      { const most = Math.max(1, Math.floor(up.length / 4)); for (const f of rng.shuffle(throwers)) { const a = guns.get(f)!; if (a.p < 0.06) continue; const x0 = f.u.x, y0 = f.u.y + 1.2 * SC; let who: F | null = null, near = 0.34; if (shot.size < most) for (const q of up) { if (caught.has(q) || shot.has(q) || q.plan!.kind === 'flop') continue; const e = posAt(q, 0.7), d = Math.abs(Math.atan2(Math.sin(Math.atan2(e.y - y0, e.x - x0) - a.a), Math.cos(Math.atan2(e.y - y0, e.x - x0) - a.a))); if (d < near) { near = d; who = q; } } const o = veg(); o.scale.setScalar(SC * 0.8); objs.push(o); w.set.add(o); if (who) shot.set(who, { k: 0.7, by: f.p }); const e = who ? posAt(who, 0.7) : { x: x0 + Math.cos(a.a) * 24 * a.p, y: y0 + Math.sin(a.a) * 20 * a.p - 4, z: 4 }, T = FLY * 0.36, D = FLY * 0.34; let s = 0; const z0 = f.u.z; f.u.punch(0.4); things.push(dt => { s += dt; const k = (s - D) / T; o.visible = k > 0 && (!who || k < 1); if (k > 0) { o.position.set(lerp(x0, e.x, k), lerp(y0, e.y + 1, k) + 6 * k * (1 - k) - (k > 1 ? (k - 1) ** 2 * 14 : 0), lerp(z0, e.z, Math.min(1, k)) + 0.4); o.rotation.z += dt * 12; } return k > 3; }); if (who) g.later(FLY * 0.72, () => g.fx(f.p, { m: 'GOT ONE!', sub: `Goodbye, ${who!.p.name}`, s: 'coin', v: [40], ms: 1300 })); } }
      // the finest miss gets a new job
      let nose: F | null = null; if (!last) { const wild = up.filter(f => !caught.has(f) && f.plan!.kind !== 'in' && f.plan!.kind !== 'flop' && !(vol === 0 && f.plan!.kind === 'belly')), rank = (f: F) => (isHouse(f.p) && !solo ? -50 : 0) - f.nosed * 12 + Math.min(20, Math.abs(f.plan!.d)) + (f.plan!.kind === 'over' ? 4 : 0) + f.i * 0.001; nose = wild.sort((a, b) => rank(b) - rank(a))[0] ?? null; }
      const old = fs.find(f => f.st === 'nose'); if (old) { R.wobble(0.5); R.ooh = 1; g.later(0.4, () => { R.ooh = 0; }); g.play('horn', { rate: 0.7, vol: 0.8 }); w.bits.burst('puff', old.u.x, old.u.y, 0, 12, { speed: 8 }); w.untag(old.u); if (n <= 12) w.tag(old.u, old.p.name, { c: old.p.c }); }
      for (const f of up) begin(f, still(0.02 * (f.i % 8)), ...fate(f, f === nose, last, caught.get(f), shot.get(f), jellyN.length > 0, pianoN.length > 0 && [...sides].some(s => f.plan!.d * s > h.r * 0.08)));
      fogTo = 1; g.play('boing', { vol: 0.9 }); g.play('whoosh', { delay: 0.05 }); for (const [k, r] of [[0.25, 1.3], [0.5, 1.1]] as const) g.later(k, () => g.play('whistle', { vol: 0.25, rate: r }));
      R.watch(h.x, h.y + 6);
      if (last) return;
      w.look({ x: 1.6, y: h.y > 15 ? 17 : 13.4, z: 40, lx: 2.2, ly: h.y > 15 ? 13.4 : 10.6, lz: 0, fov: 30 }, 1.6);
      { let settled = 0; await g.loop((dt, t) => { if (t > 1.2) R.watch(damp(R.look.x, (up.find(f => f.st === 'busy') ?? up[0])?.u.x ?? 0, 6, dt), damp(R.look.y, (up.find(f => f.st === 'busy') ?? up[0])?.u.y ?? 8, 6, dt)); settled = up.some(f => f.st === 'busy') ? 0 : settled + dt; return settled > 0.25 || t > FLY + 4.2; }); }
      own = 'aim'; over = true; for (const u of [...bg.goose, ...bg.piano]) { if (bg.piano.includes(u) && u.visible) { const q = u; let vy = 9; things.push(dt => { vy -= 40 * dt; q.y += vy * dt; q.x += 5 * dt; q.spin += dt * 4; if (q.y < -8) { q.visible = false; q.spin = 0; return true; } return false; }); } else if (u.visible && u.x > 14) u.visible = false; }
      for (const u of extra) w.removePuppet(u); for (const o of objs) o.removeFromParent(); V.line.count = 0; V.crane.position.y = 60; R.tipTo = 0;

      // ---- a ribbon for everybody in the hat, and only the best seats are kept
      const sits = inHat().sort((a, b) => Math.abs(a.d) - Math.abs(b.d)); scored += sits.length; for (const f of throwers) if (f.st === 'hat') { f.ribs++; g.fx(f.p, { m: 'ANOTHER RIBBON!', sub: 'Still in the hat', s: 'coin', v: [40], ms: 1300 }); }
      if (sits.length > roomy) { g.play('pop'); R.bump(0.2); sits.slice(roomy).forEach((f, q) => { const i = f.i % 3; g.fx(f.p, { m: 'FULL!', sub: 'Keep your ribbon, go again', v: [60], ms: 1500 }); begin(f, still(q * 0.05), arc(f, 0.8, () => spotAt(i, f), 20, { turns: 1, in: () => g.play('pop', { vol: 0.4, rate: rng.range(0.9, 1.4) }) }), crash(f, i)); }); await g.wait(0.75); }
      const keep = sits.slice(0, roomy).sort((a, b) => a.d - b.d); keep.forEach((f, i) => { f.sitX = keep.length > 1 ? (i / (keep.length - 1) - 0.5) * Math.min(target.r * 1.7, keep.length * 1.5 * SC) : 0; f.u.mood = 'idle'; if (n > 12) w.tag(f.u, f.p.name, { c: f.p.c, secs: 3, size: 0.9 }); });
    };
    /** a dotted line that says it all: from here, over there, into that */
    const showArc = (h: Hold) => { const a = 0.98, q = perfect(a, h) * REACH, c = Math.cos(a), D = h.x - O.x, lift = (D * D) / (2 * q * c * c), my = vol; let s = 0; things.push(dt => { s += dt; if (!aiming || my !== vol || target.x !== h.x) { return true; } drawDots(ghost, 0, 26, k => ({ x: lerp(O.x + 1, h.x, k), y: lerp(O.y + 1.5, h.y, k) + lift * k * (1 - k), z: 4 }), '#ffffff', 1); for (let i = 0; i < 26; i++) { const k = (i + 0.5) / 26, on = ((s * 0.8) % 1.25) - k, z = on > 0 && on < 0.2 ? 2 : 1; BIG.makeScale(z, z, z).setPosition(lerp(O.x + 1, h.x, k), lerp(O.y + 1.5, h.y, k) + lift * k * (1 - k), 4); ghost.setMatrixAt(i, BIG); } ghost.count = 26; return false; }); };
    /** the last flight of somebody, in the colour of their shoes: same again, only stronger */
    const sketch = (f: F) => { if (!few && w.owner !== f.p) return; if (w.owner && w.owner !== f.p) return; const q = f.plan!, i = trail.count; if (q.kind === 'flop' || i + 22 > 176) return; trail.count = i + 22; drawDots(trail, i, 22, k => ({ x: lerp(f.seat.x, q.x, k), y: lerp(f.seat.y + 1, q.y, k) + q.lift * k * (1 - k), z: lerp(f.seat.z, 1, k) }), f.p.c); };

    for (vol = 0; vol < VOL - 1; vol++) { await volley(); fogTo = vol < VOL - 2 ? 0 : 1; if (vol < VOL - 2) { target = { ...places[vol + 1]! }; R.quick = 2; R.hold = { ...places[vol + 1]! }; w.look({ ...WIDE, z: 50, y: 11, ly: 10.4 }, 0.9); await stroll(g.span(1.7, 2.1, 2.3)); } }

    // ---------------------------------------------------------------- a feather
    own = 'off'; g.rest('Shhh...', g.players, 'Do not breathe'); g.sound.dip(0.08, 0.5); g.hud.prompt(null); R.frownTo = 0; w.look({ x: G.x - 4, y: 14.5, z: 31, lx: G.x - 3.4, ly: 12, lz: 0, fov: 30 }, 2.4);
    homing = true;
    { const secs = g.span(2.2, 2.8, 3.4), e = noseAt(); g.play('wind', { vol: 0.3 }); await g.loop((_, t) => { const k = clamp(t / secs), s = 1 - (1 - k) ** 1.3; feather.mesh.position.set(lerp(-13, e.x, s) + Math.sin(t * 3.4) * 1.5 * (1 - k), lerp(24, e.y, s) + Math.cos(t * 6.8) * 0.4 * (1 - k), 2.6 - k * 1.9); feather.mesh.rotation.z = Math.sin(t * 3.4) * 0.8; R.watch(feather.mesh.position.x, feather.mesh.position.y + 1); if (k > 0.75) { R.raise = (k - 0.75) * 5; for (const f of fs) if (f.st !== 'nose') f.u.mood = 'freeze'; } return k >= 1; }); }
    R.squint = 0.55; for (const x of [0.45, 1]) { g.play('inflate', { rate: 0.8 + x * 0.4, vol: 0.8 }); R.puff = x; R.ooh = x * 0.6; R.leanTo = -0.05 * x; R.twitch(0.3); await pause(0.42); } await pause(0.35);
    // ACHOO
    { feather.mesh.position.y = 60; R.squint = 1; R.puff = 0; R.ooh = 1; R.leanTo = 0.09; R.wobble(1.4); R.twitch(1.2); R.bump(0.5); V.hop(1.5); g.play('bang', { vol: 0.8 }); g.play('horn', { rate: 0.5, vol: 1 }); g.play('whoosh', { rate: 0.6 }); w.shake(0.75); w.punch(1.4); const e = noseAt(); for (let i = 0; i < 3; i++) w.bits.burst('puff', e.x - 1, e.y - 1, 1.5, 14, { speed: 16, up: 5, size: 1.1, life: 1.2 }); void g.hud.big('ACHOO!', { secs: 0.9, c: '#ffffff' }).catch(() => {}); g.fx(g.players, { v: [250], m: 'ACHOO!', ms: 1000 });
      w.look(WIDE, 1.1);
      for (const f of fs) {
        // the house has no business in the last volley when real people play. It goes to see the world
        if (!real.includes(f.p)) { begin(f, still(rng.range(0, 0.25)), { ...arc(f, 2, () => ({ x: -34 + (f.i % 5) * 4, y: 20, z: 26 }), 20, { turns: 4, in: () => { g.play('whistle', { vol: 0.3 }); w.untag(f.u); w.tag(f.u, 'Bye!', { c: f.p.c, secs: 1.6 }); }, out: () => { f.u.visible = false; f.st = 'gone'; } }) }); continue; }
        if (f.st === 'hat' || f.st === 'nose') { const nose = f.st === 'nose'; if (nose) { shame(f, 4.9, rng.pick(['Sneezed over a village at great speed', 'A giant sneezed, and it was them'])); w.untag(f.u); if (n <= 12) w.tag(f.u, f.p.name, { c: f.p.c }); g.fx(f.p, { m: 'ACHOO!', sub: 'That was you', v: [300], s: 'pop', ms: 1700 }); } begin(f, arc(f, nose ? 1.7 : 1.3 + (f.i % 4) * 0.1, () => f.seat, nose ? 40 : 30, { turns: 3, pull: (k, q) => { q.z += (nose ? 60 : 26) * k * (1 - k); }, out: () => { f.st = 'ladder'; f.u.punch(-0.6); f.coil = -0.3 * SC; g.play('land', { vol: 0.4 }); } })); }
      } }
    await pause(0.5); R.squint = 0; R.ooh = 0; R.leanTo = 0; g.sound.dip(1, 0.8); await pause(0.45); talk('hat.sneeze', undefined, 0); await pause(0.75);

    // ---------------------------------------------------------------- the last volley, all of them in the air
    vol = VOL - 1; g.sound.hurry(1.12); await volley(); own = 'off';
    { const h = target; w.look({ x: h.x - 3.4, y: h.y + 12, z: h.z + 30, lx: h.x - 2.4, ly: h.y + 3.4, lz: h.z - 2, fov: 30 }, 3.6); await g.loop((dt, t) => { w.slow = damp(w.slow, t > 0.35 && t < 3.6 ? 0.4 : 1, 5, dt); return t > 4.3 || (t > 2 && fs.every(f => f.st !== 'busy')); }); w.slow = 1; }
    // everybody who missed has had their moment by now
    await g.loop((_, t) => t > 1.6 || fs.every(f => f.st !== 'busy'));
    const alive = fs.filter(f => real.includes(f.p)), order = [...alive].sort((a, b) => a.far - b.far || b.ribs - a.ribs || a.i - b.i), champ = order[0]!, inn = fs.filter(f => f.plan?.kind === 'in' && f.st === 'gone' && real.includes(f.p));
    g.sound.dip(0, 0.35); g.rest('Shhh...');
    if (!inn.includes(champ)) { // nobody hit it: his moustache takes pity on whoever was nearest
      if (champ.act.length) await g.loop((_, t) => !champ.act.length || t > 2.5); champ.u.visible = true; const u = champ.u; w.tag(u, champ.p.name, { c: champ.p.c, size: 1.2 }); R.frownTo = -0.4; w.look({ x: 2, y: 13, z: 40, lx: 3, ly: 9.6, lz: 0 }, 0.9); let there = false; g.play('boing');
      begin(champ, arc(champ, 0.9, () => R.place(G.x - 5.6, G.lip, G.z + 2), 22, { turns: 1, out: () => { R.twitch(1); g.play('stretch'); } }), { s: 0.9, go: (k, dt) => { const an = k * Math.PI * 4, c = R.place(G.x - 5.6, G.lip, G.z + 2); move(champ, c.x + Math.cos(an) * 1.8, c.y - 1 + Math.sin(an) * 1.8, c.z, dt); u.spin = an; }, out: () => { R.twitch(-0.8); u.spin = 0; } }, arc(champ, 0.8, () => ({ x: target.x, y: target.y, z: target.z }), 16, { turns: 1, out: () => { sunk(champ); there = true; } })); await g.loop((_, t) => there || t > 4); champ.st = 'gone'; u.visible = false; }
    champ.far = Math.min(champ.far, target.r); homing = true;

    // ---------------------------------------------------------------- he puts it on
    const u = champ.u; for (const f of fs) w.untag(f.u); chair.visible = false; closing = true; R.watch(target.x, target.y); await pause(0.45); R.watch(G.x, 26); w.look({ x: G.x - 0.5, y: 16.8, z: 33, lx: G.x, ly: 16, lz: 0, fov: 30 }, 1.5); g.play('whoosh', { rate: 0.7, vol: 0.5 });
    await g.loop((_, t) => { R.worn = smooth(t / 1.15); return t >= 1.15; }); R.worn = 1; R.letGo = 1; g.play('thud', { rate: 0.7 }); R.wobble(0.3); w.shake(0.2); R.watch(G.x, 8);
    // near silence. Then something bumps about in there, and it is the family: every tap is a kick against the hat from the inside, or a knock on his shoe
    await pause(1.0); const under = new Set(inn.map(f => f.p)); let kicks = 0, since = 0.2, knock = 0;
    g.pads(p => ({ k: 'btn', mode: 'tap', label: under.has(p) ? 'Wriggle!' : 'Knock!', sub: under.has(p) ? 'You are under his hat. In the middle?' : 'On his shoe. Politely' }));
    const kick = (hard: number) => { const s = kicks++ % 2 ? 1 : -1; since = 0; g.play('thud', { vol: 0.3 + hard * 0.1, rate: 0.6 + (kicks % 3) * 0.16 }); if (kicks % 3 === 2) g.play('squeak', { vol: 0.25, rate: 0.7 }); let q = 0; things.push(dt => { q += dt * 5; const b = Math.sin(Math.min(1, q) * Math.PI); R.tilt = b * 0.09 * s * (0.8 + hard); R.lift = b * (0.3 + hard * 0.6); return q >= 1; }); R.watch(G.x + s * 9, kicks > 1 ? 24 : 16); if (kicks === 2) R.raise = 0.8; g.fx(g.players, { v: [14] }); };
    { const T = g.span(1.7, 2.5, 2.8); await g.loop((dt, t) => { let a = 0, b = 0; for (const f of alive) { if (under.has(f.p)) a += f.p.taps; else b += f.p.taps; f.p.taps = 0; } since += dt; knock -= dt; if (b && knock <= 0) { knock = 0.4; g.play('thud', { vol: 0.2, rate: 1.7 }); R.wobble(0.06); } if (since > (a ? 0.36 : 0.62) && t < T - 0.25) kick(t / T); return t >= T; }); R.tilt = R.lift = 0; }
    g.rest('Shhh...', g.players, 'He is thinking');
    R.frownTo = 1; R.raise = 0; R.watch(G.x, 5); await pause(0.45); g.sound.dip(0, 0.1); crowdSay = -9; await g.say('hat.thing').catch(e => { if ((e as Error)?.name === 'Skip') throw e; }); await pause(0.35);

    // very, very slowly
    let bow = 0; const big = 2, headTop = () => R.place(G.x, 18.1, G.z - 0.1), seat = () => { const q = headTop(); chair.position.set(q.x, q.y, q.z); u.x = q.x; u.y = q.y + 0.78 * 1.25 - 0.1 + bow; u.z = q.z + 0.35; u.vx = u.vy = 0; u.spin = R.root.rotation.z; };
    chair.scale.setScalar(1.25); champ.st = 'gone'; u.scale = big; u.mood = 'sit'; u.face = 1; { const q = headTop(); u.place(q.x, q.y, q.z); } seat(); u.visible = true; chair.visible = true; let seated = true; things.push(() => { if (seated) seat(); return !seated; });
    R.letGo = 0; R.watch(G.x, 26); g.play('creak', { rate: 0.6, vol: 0.6 }); w.look({ x: G.x, y: 20.6, z: 14.5, lx: G.x, ly: 20.4, lz: 0, fov: 30 }, 4.2); const LIFT = g.span(2.7, 4.2, 4.6); let creaks = 0;
    await g.loop((_, t) => { const k = clamp(t / LIFT), up = k < 0.45 ? smooth(k / 0.45) * 1.9 : lerp(1.9, 6.6, smooth((k - 0.45) / 0.55) ** 1.4); R.lift = up; if (Math.floor(t / 0.8) > creaks) { creaks++; g.play('creak', { rate: 0.7 + creaks * 0.09, vol: 0.4 }); g.sound.ladder(creaks, 0.25); } return k >= 1; });
    await pause(0.35);
    // one name
    u.mood = 'cheer'; R.frownTo = -0.6; R.raise = 1; R.ooh = 0.5; w.look({ x: G.x, y: 21.6, z: 11.6, lx: G.x, ly: 21.5, lz: 0, fov: 30 }, 0.4); w.tag(u, champ.p.name, { c: champ.p.c, size: 2.2 }); g.hit(u, 3, champ.p.c); g.play('win'); g.play('cheer'); w.bits.confetti(G.x, 27, 0, 16, 150); g.fx(champ.p, { m: 'IT IS YOU!', sub: 'On top of the biggest judge in the world', f: '#ffc61a', s: 'win', v: [80, 40, 80, 40, 200], ms: 2600 }); crowdSay = -9; talk('hat.win', champ.p, 0); g.sound.dip(1, 0.4);
    let aside = 0; things.push(dt => { aside = damp(aside, -7.5, 4, dt); R.aside = aside; return R.size < 0.99; }); V.clear(); await pause(2.1);
    // every thumb has something to cheer with until the curtain
    { const hop = new Map(alive.map(f => [f, { y: 0, v: 0, at: 0 }])); let pops = 0; for (const f of alive) f.p.taps = 0;
      g.pads(p => (p === champ.p ? { k: 'btn', mode: 'tap', label: 'Take a bow!', sub: 'You are sitting on a judge' } : { k: 'btn', mode: 'tap', label: 'Cheer!', sub: `For ${champ.p.name}` }));
      things.push(dt => { pops -= dt; for (const f of alive) { const q = hop.get(f)!, k = f.p.taps; f.p.taps = 0; const free = f === champ || (f.st === 'gone' && f.u.visible && !f.act.length); if (!free) { q.y = q.v = 0; continue; } if (q.y <= 0) { q.y = 0; if (f !== champ) q.at = f.u.y - 0; if (k) { q.v = 7; f.u.punch(0.25); if (pops <= 0) { pops = 0.16; g.play('pop', { vol: 0.16, rate: 0.9 + (f.i % 7) * 0.1 }); w.bits.burst('star', f.u.x, f.u.y + f.u.tall, f.u.z + 0.3, 2, { colours: [f.p.c, '#ffc61a'], speed: 4 }); } } else if (q.v <= 0) { q.v = 0; continue; } } q.y = Math.max(0, q.y + q.v * dt); q.v -= 32 * dt; if (f === champ) bow = q.y; else f.u.y = q.at + q.y; } return false; }); }
    // and the others, one by one, out of the brim
    const rest = inn.filter(f => f !== champ), gap = Math.min(0.3, 2.1 / Math.max(1, rest.length));
    // seen from further away a big sign would sit on the face of the winner
    g.later(0.45, () => { w.untag(u); w.tag(u, champ.p.name, { c: champ.p.c, size: 1.2 }); });
    w.look({ x: G.x - 1, y: 18, z: 31.5, lx: G.x - 1, ly: 17.4, lz: 0 }, 1);
    rest.sort((a, b) => b.far - a.far).forEach((f, i) => g.later(i * gap, () => { const h = R.hat.position; f.u.place(h.x + rng.range(-2, 2), h.y - 0.6, h.z + 1.5); f.u.visible = true; g.play('pop', { rate: rng.range(0.9, 1.5), vol: 0.5 }); f.u.scale = SC; begin(f, arc(f, 0.75, () => ({ x: G.x - 5 + rng.range(-1, 1) * 0 + (f.i % 4), y: 7, z: 0.4 }), 3, { turns: 1.5, out: () => { R.wobble(0.35); g.play('boing', { vol: 0.35, rate: 0.8 }); f.u.punch(-0.7); } }), arc(f, 0.95, () => ({ x: G.x + (f.i % 2 ? 1 : -1) * (4.4 + (f.i % 5) * 1.5), y: 0, z: 2.5 + (f.i % 3) }), 16, { turns: 1, out: () => { f.st = 'gone'; f.u.mood = 'cheer'; g.play('land', { vol: 0.3 }); } })); }));
    await g.wait(rest.length * gap + (rest.length ? 0.9 : 0.4));

    // a button gives up, and with one long raspberry he is himself again
    { const b = R.buttons[0]!; b.userData.loose = true; g.play('stretch', { rate: 0.8 }); R.puff = 0.8; R.wobble(0.5); await pause(0.5); g.play('pop', { rate: 0.7, vol: 1 }); g.play('whistle', { vol: 0.4 }); let vy = 15; const vx = -4, vz = 13; things.push(dt => { vy -= 26 * dt; b.position.x += vx * dt; b.position.y += vy * dt; b.position.z += vz * dt; b.rotation.y += dt * 14; return b.position.y < -20; }); await pause(0.35);
      g.play('deflate', { rate: 0.5, vol: 1 }); g.play('laugh', { delay: 0.5 }); R.puff = 0; R.ooh = 1; homing = false; let c = 0;
      const crew = alive.length - 1, rows = crew > 16 ? 3 : crew > 7 ? 2 : 1, cols = Math.max(1, Math.ceil(crew / 2 / rows)), gapX = 1.42 * SC, inner = 3.1 + SC * 0.2, reach = inner + cols * gapX, tall = 9.6 + (rows - 1) * 0.6;
      const bench = steps(rows, inner - 0.2, cols * gapX + 0.6); bench.position.set(G.x, -4, 0); w.set.add(bench); things.push(dt => { bench.position.y = damp(bench.position.y, 0, 6, dt); return false; });
      for (const f of alive) if (f !== champ) { const i = c++, sd = i % 2 ? 1 : -1, k = Math.floor(i / 2), row = Math.floor(k / cols), to = { x: G.x + sd * (inner + (k % cols + 0.5 + (row % 2) * 0.12) * gapX), y: row * STEP.up, z: STEP.z - row * STEP.deep }; begin(f, still(0.5 + (i % 7) * 0.09), arc(f, 1.1, () => to, 26, { turns: 1, out: () => { f.st = 'gone'; f.u.vx = f.u.vy = 0; f.u.mood = 'cheer'; f.u.face = -sd; f.u.punch(-0.4); g.play('land', { vol: 0.2 }); if (n <= 12) w.tag(f.u, f.p.name, { c: f.p.c, size: 0.8 }); } })); }
      const far = Math.max((reach + 1) / 0.476 + STEP.z, (tall + 2.6) / 0.42); u.mood = 'flail';
      // the camera comes down together with him, step by step: a slow laptop would otherwise arrive after the curtain. His feet stay above the words at the bottom
      const down = (k: number) => w.look({ x: lerp(G.x - 1, G.x, k), y: lerp(18, 8.4, k), z: lerp(31.5, far, k), lx: lerp(G.x - 1, G.x, k), ly: lerp(17.4, far * 0.145, k) + Math.sin(k * Math.PI) * 2.6, lz: 0, fov: 30 }, 0);
      await g.loop((_, t) => { const k = clamp(t / 2); down(smooth(k)); R.size = lerp(1, 0.25, smooth(k)); R.leanTo = Math.sin(t * 15) * 0.16 * (1 - k); R.root.position.x = G.x + Math.sin(t * 9) * 1.1 * (1 - k) * Math.min(1, t * 3); R.wobble(rng.range(-0.1, 0.1)); if (Math.floor(t * 20) % 2 === 0) w.bits.burst('puff', R.root.position.x, 9 * R.size, -1, 1, { speed: 6, size: 0.6, dx: 1 }); return k >= 1; }); }
    R.leanTo = 0; R.ooh = 0; R.raise = 0.6; R.frownTo = 0; R.watch(G.x, 20); u.mood = 'cheer'; g.play('squeak', { rate: 1.3 }); u.punch(-0.4); w.bits.confetti(G.x, 10, 1, 12, 120); g.play('clap'); crowdSay = -9; talk('hat.small', undefined, 0); await pause(1.9); seated = false;

    // ---------------------------------------------------------------- decide
    const sad = g.cast.map(p => fs.find(f => f.p === p)!).filter(f => f !== champ).sort((a, b) => b.how - a.how)[0] ?? fs.find(f => f !== champ);
    const ranked = g.rank(p => { const f = fs.find(q => q.p === p)!; return f === champ ? 1e6 : (real.includes(p) ? 1000 : 0) - Math.min(90, f.far) + f.ribs * 1e-3; });
    const inch = champ.far < 0.12 ? 'Exactly in the middle of the hat' : `Only ${champ.far.toFixed(1)} metres from the middle`;
    g.finish({ order: ranked, best: inn.includes(champ) ? rng.pick([inch, inch, champ.ribs > 2 ? `${words(champ.ribs)} ribbons, one hat, one golden chair` : 'Found under a hat, on a golden chair']) : 'Tucked into the hat by a kind moustache', worst: sad ? { p: sad.p, why: sad.why || 'Politely let everybody else go first' } : undefined, /* a record only for those who hit the hat by themselves */ marks: inn.length ? { of: new Map(inn.map(f => [f.p, f.far])), less: true, say: k => `${k.toFixed(1)} metres from the middle` } : undefined });
  },
};
const FOG = [[-5.6, -8.6], [0.2, -9.4], [5.8, -8.7], [-4.2, -5], [4.4, -5.2], [0, -5.6]] as const, BIG = new THREE.Matrix4(), words = (k: number) => ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'][k] ?? String(k);
export default hat;
