import type * as THREE from 'three';
import type { Choice } from '../../shared/proto';
import { clamp, damp, lerp, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import { isHouse, type Player } from '../players';
import { rosette } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { BEAR, CAMP, HOUSE, picture, type Kind } from './_hide_places';
import { build, plan, RH, T, type Arm, type Set3, type Spot } from './_hide_set';

/**
 * Hide and Seek. A doll's house, cut open at the front, in a nursery at bedtime. One relative grows until they are as tall
 * as the roof, counts to five and cheats. The lights go out, eyes scurry about, the lights come on, and nobody is to be seen.
 * Nearly nobody: furniture bulges and giggles, and somewhere one shoe sticks out. Then the doors are opened.
 */
type State = /** standing in the flower bed */ 'bed' | /** on the way into the dark */ 'run' | /** in the dark, only eyes */ 'gone' | /** in the furniture */ 'in' | 'fly' | /** head first in the flowers */ 'stuck' | /** stayed hidden, and very smug about it */ 'show' | /** as big as the house */ 'boss' | /** did not choose */ 'lamp';
interface Guy {
  p: Player; u: Puppet; sc: number; hx: number; hz: number; st: State; t: number; spot: Spot | null; stars: number; hid: number; sought: number;
  x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; T: number; wait: number; turns: number; after: State; s0: number; vy: number; head: boolean; hop: number; hv: number;
  hides: number; stayed: number; found: number; crowd: number; crowdIn: string; lamps: number; bears: number; flops: number; catches: number; roof: boolean; /** every giggle in the dark is brave, and bravery settles a tie */ gig: number; /** has touched the phone at least once. Whoever has not is looked after by Dot, and earns nothing */ did: boolean; /** doors that Dot had to open */ missed: number;
  /** for robots */ bt: number; bgo: number;
}
interface Boss { q: Guy | null; p: Player | null; u: Puppet; name: string; side: number; x: number; y: number; z: number; sc: number; x0: number; y0: number; z0: number; s0: number; t: number; arm: Arm; scarf: THREE.Group; up: number; peek: number; bubble: Set3['count'][number]; went: number }
/** a pair of eyes in the dark. They belong to nobody in particular, on purpose: whoever is seeking sees them too */
interface Pair { x: number; y: number; x0: number; y0: number; x1: number; y1: number; t: number; T: number; rest: number; r: number; hop: number; hv: number; blink: number; cool: number; look: number }

const COUNTS = [['One', 'Two', 'Three', 'Four and a bit', 'FIVE!'], ['One', 'Two', 'Skip a few', 'Ninety nine', 'HUNDRED!'], ['One', 'One again', 'Is that a toe?', 'Four', 'FIVE!'], ['One', 'Two', 'Not looking', 'Looking a bit', 'FIVE!'], ['Five', 'Five', 'Still five', 'Five', 'COMING!'], ['One', 'Three', 'Seven', 'Potato', 'COMING!']];
const GIGGLES = ['Hee hee!', 'Tee hee!', 'Shhh!', 'Pffft!', 'Move over!', 'My foot!', 'Ha ha!', 'Not here!'];
const NUM = ['Nobody', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen', 'Twenty'];
const num = (n: number) => NUM[n] ?? String(n), low = (n: number) => num(n).toLowerCase(), starry = (n: number) => `${n} ${n === 1 ? 'star' : 'stars'}`;
const GRAV = 24;
let S: Set3, bear: Puppet, home: { x: number; z: number }[] = [], SC = 1, ROWS = 1;

const hide: Round = {
  id: 'hide', name: 'Hide and Seek', how: 'Pick a hiding place. Somebody is coming.', mood: 'wits', thumb: 'pick', min: 2, max: 40, secs: 70, music: 'sneaky', light: 'theatre',
  editions: [
    { id: 'rush', name: 'The Full House', note: 'Only four hiding places. All of them giggle.' },
    { id: 'swap', name: 'The Haunted House', note: 'The furniture has legs. It changes rooms.' },
    { id: 'camp', name: 'The Camping Trip', note: 'Tents. And a bear who seeks too.' },
  ],
  lines: {
    'hide.title': [{ w: 'R', t: 'The furniture is insured. The guests are not.' }, { w: 'D', t: 'I hid once. They found me in June.' }, { w: 'R', t: 'I shall be in the attic. That is not a hint.' }],
    'hide.seek': [{ w: 'R', t: 'Do hurry. Here comes {p}.' }, { w: 'R', t: '{p} has grown. Hide.' }, { w: 'R', t: '{p} is seeking. Look frightened.' }, { w: 'R', t: 'Nobody is safe from {p}.' }],
    'hide.cheat': [{ w: 'D', t: 'That is not counting! That is peeking!' }, { w: 'R', t: 'One. Two. Five. Mathematics is dead.' }, { w: 'D', t: 'I saw that eye! I saw it!' }],
    'hide.signs': [{ w: 'R', t: 'Furniture does not normally breathe.' }, { w: 'D', t: 'Whose shoe is that? Nobody say it!' }, { w: 'R', t: 'Something in this house has put on weight.' }, { w: 'D', t: 'Somebody in there is giggling!' }, { w: 'R', t: 'Chairs do not say ouch.' }],
    'hide.camp': [{ w: 'R', t: 'Tents do not normally giggle.' }, { w: 'D', t: 'That bush just sneezed!' }, { w: 'R', t: 'Nature is rarely this nervous.' }],
    'hide.many': [{ w: 'D', t: 'How did they all fit in there?' }, { w: 'R', t: 'That was not a hiding place. That was a bus.' }, { w: 'D', t: 'They just kept coming!' }, { w: 'R', t: 'An entire family. Tightly packed.' }, { w: 'D', t: 'The poor flowers!' }],
    'hide.one': [{ w: 'R', t: 'Hello, {p}. Goodbye, {p}.' }, { w: 'R', t: 'There you are, {p}.' }, { w: 'R', t: 'So close, {p}.' }],
    'hide.none': [{ w: 'R', t: 'Nobody at home. How embarrassing.' }, { w: 'D', t: 'Empty! I can hear them laughing!' }, { w: 'R', t: 'A daring raid on absolutely nothing.' }],
    'hide.lamp': [{ w: 'R', t: 'That is not a lamp. That is {p}.' }, { w: 'D', t: 'I thought that lamp had feet!' }],
    'hide.bear': [{ w: 'R', t: 'The bear booked first.' }, { w: 'D', t: 'Never climb in with a bear!' }, { w: 'D', t: 'Knock first! Always knock first!' }],
    'hide.last': [{ w: 'R', t: 'One door left. Nobody breathe.' }, { w: 'D', t: 'I cannot look. I am looking!' }, { w: 'R', t: 'The last door. It is always the last door.' }],
    'hide.win': [{ w: 'R', t: 'Take a bow, {p}.' }, { w: 'D', t: 'They looked so innocent!' }, { w: 'R', t: 'A masterclass in crouching.' }],
  },

  set(g) {
    const w = g.world, n = g.players.length, rush = g.edition === 'rush', camp = g.edition === 'camp', cols = g.players.filter(p => !isHouse(p)).length <= 4 || rush ? 2 : 3;
    // what stood in the house last time stays away as long as there is something else
    const m = g.memo('hide.used', () => ({ list: [] as string[] })), all = g.rng.shuffle(camp ? CAMP : HOUSE), fresh = [...all.filter(k => !m.list.includes(k)), ...all.filter(k => m.list.includes(k))].slice(0, cols * 2) as Kind[]; m.list = [...fresh]; const order = g.rng.shuffle(fresh);
    w.light('theatre', { spread: 19 }); S = build(w, cols, order, camp, n); S.level(1);
    SC = n <= 6 ? 1.35 : n <= 10 ? 1.16 : n <= 16 ? 1 : n <= 22 ? 0.9 : 0.82;
    const wide = (S.half + 0.9) * 2, per = Math.max(4, Math.floor(wide / (1.42 * SC))); ROWS = Math.ceil(n / per); const line = Math.ceil(n / ROWS), gap = Math.min(2.3 * SC, wide / line);
    home = g.players.map((_, i) => { const r = Math.floor(i / line), k = i % line, inRow = Math.min(line, n - r * line); return { x: (k - (inRow - 1) / 2 + (r % 2 ? 0.5 : 0)) * gap, z: 3.7 + r * 1.15 + (k % 2) * 0.3 }; });
    g.players.forEach((p, i) => { const u = w.puppet(p), h = home[i]!; u.scale = SC; u.face = h.x > 0 ? -1 : 1; u.place(h.x, 0.05, h.z); });
    bear = w.extra(BEAR, '#8b5a34'); bear.visible = false; bear.place(0, -20, 0);
    w.look({ x: 0, y: 7.5, z: 24, lx: 0, ly: 3.6, lz: 0, fov: 30 }, 0);
  },

  async play(g) {
    const w = g.world, n = g.players.length, { spots, half, top } = S, rush = g.edition === 'rush', swap = g.edition === 'swap', camp = g.edition === 'camp', P = plan(S.cols);
    const guys: Guy[] = g.players.map((p, i) => ({ p, u: w.puppet(p), sc: SC, hx: home[i]!.x, hz: home[i]!.z, st: 'bed', t: 9, spot: null, stars: 0, hid: 0, sought: 0, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, T: 1, wait: 0, turns: 0, after: 'bed', s0: 1, vy: 0, head: false, hop: 0, hv: 0, hides: 0, stayed: 0, found: 0, crowd: 0, crowdIn: '', lamps: 0, bears: 0, flops: 0, catches: 0, roof: false, gig: 0, did: false, missed: 0, bt: 0, bgo: -1 }));
    const of = new Map(guys.map(q => [q.p, q])), people = guys.filter(q => !isHouse(q.p)), alone = people.length < 2, two = n >= 13 && !alone;
    /** how often the family hides. With so few that everybody can seek, everybody does */ const r = people.length, HUNTS = g.span(r === 2 ? 2 : 3, 4, 5);
    /** Dot looks after everybody who has never touched a phone, and what Dot does earns no stars */ const awake = (q?: Guy | null) => !!q && (q.did || !!q.p.bot);
    /** what a hunt in hiding is worth. With only four places every second one is opened, so staying hidden there is worth twice as much */ const PAY = S.cols === 2 ? 2 : 1;
    /** seconds to choose a place */ const HIDE = g.tough(1.25, 1, 0.82), /** seconds to open a door before Dot does it */ PICK = 3;
    let phase: 'idle' | 'hide' | 'seek' | 'over' = 'idle', light = 1, want = 1, bosses: Boss[] = [], pairs: Pair[] = [], froze = -1, dark = false, signs: Spot[] = [], opened: Spot[] = [], booked: Spot | null = null, den: Spot | null = null, peep: { s: Spot; t: number } | null = null, shoeOn: Spot | null = null, aimed: Spot | null = null, chooser: Boss | null = null, ladder = 0, saidAt = -9, bearT = -1, last = false, laughAt = 0, word = 0, /** the last door is about to open, and nobody laughs now */ hushed = false, /** the winner comes out here, and the front row makes room */ stage: Spot | null = null;
    const speak = (k: string, o: { p?: Player } = {}, gap = 4) => { if (g.now - saidAt < gap) return; saidAt = g.now; void g.say(k, o).catch(() => {}); };
    const counts = g.rng.shuffle(COUNTS);

    // ================================================================ the camera
    const D = (S.cols === 2 ? 30.5 : 32.5) + (ROWS - 1) * 1.7, /** `low` is for landings: the flower bed comes up from behind the words at the bottom of the screen */ all = (side = 0, secs = 0.8, low = true) => w.look({ x: side * 1.7, y: 12.4, z: D, lx: side * 1.7, ly: 6.35 - (ROWS - 1) * 0.25 - (low ? 1.15 : 0), lz: 0, fov: 30 }, secs);
    const near = (s: Spot, secs = 0.4, k = 1) => w.look({ x: s.x * 0.8, y: s.y + 5.2, z: 21 * k, lx: s.x * 0.92, ly: s.y + 2.7, lz: 0, fov: 30 }, secs);
    const lean = () => (bosses.length === 1 ? bosses[0]!.side : 0);

    /** a phone that shows the show by itself flies along with its own contestant, and comes back when the next door is chosen */
    const follow = (u: Puppet) => { const q = guys.find(o => o.u === u); return q && phase === 'seek' && !chooser && !aimed && u.visible && (q.st === 'fly' || q.st === 'stuck' || q.st === 'show') ? { x: u.x * 0.85, y: u.y + 3.6, z: 22, lx: u.x * 0.95, ly: Math.max(2.4, u.y + 1.2), lz: 0, fov: 30 } : null; };

    // ================================================================ furniture
    const NOISE: Partial<Record<Kind, () => void>> = { piano: () => g.sound.ladder(g.rng.int(0, 9), 0.35), clock: () => g.play('tock', { vol: 0.7, rate: 1.3 }), pot: () => g.play('rattle', { vol: 0.45 }), bath: () => g.play('bubble', { vol: 0.6 }), wardrobe: () => g.play('creak', { vol: 0.4, rate: 1.4 }), bush: () => g.play('paper', { vol: 0.4 }) };
    const giggle = (s: Spot, how: number, words = true) => {
      if (hushed) return; s.wv += (s.wob >= 0 ? 1 : -1) * 15 * how; s.loud = Math.min(1, s.loud + 0.3 * how);
      if (g.now > laughAt) { laughAt = g.now + 0.16; const pan = s.x / 14, a = g.rng.range(1.5, 2); g.play('squeak', { vol: 0.32, rate: a, pan }); g.play('squeak', { vol: 0.28, rate: a * 1.12, pan, delay: 0.1 }); g.play('squeak', { vol: 0.24, rate: a * 0.95, pan, delay: 0.2 }); NOISE[s.kind]?.(); }
      if (words && g.now > s.next) { s.next = g.now + 1.5; /* never the same words twice in a row */ word = (word + g.rng.int(1, 3)) % GIGGLES.length; s.say.say(GIGGLES[word]!, 0.95); }
    };
    // ================================================================ people
    /** throw somebody from here to there */
    const send = (q: Guy, x: number, y: number, z: number, time: number, after: State, o: { from?: [number, number, number]; wait?: number; turns?: number; s0?: number } = {}) => {
      const u = q.u; q.st = 'fly'; q.t = 0; q.wait = o.wait ?? 0; [q.x0, q.y0, q.z0] = o.from ?? [u.x, u.y, u.z]; q.x1 = x; q.y1 = y; q.z1 = z; q.T = time; q.after = after; q.turns = o.turns ?? 0; q.s0 = o.s0 ?? u.scale; q.vy = (y - q.y0) / time + 0.5 * GRAV * time;
      if (q.wait > 0) u.visible = false; if (o.from) u.place(...o.from);
    };
    const land = (q: Guy) => {
      const u = q.u; q.st = q.after; q.t = 0; u.x = q.x1; u.y = q.y1; u.z = q.z1; u.vx = u.vy = u.vz = 0; u.scale = q.sc;
      if (q.st === 'stuck') { q.head = !!(Math.round(q.turns * 2) % 2); u.spin = q.head ? Math.PI : 0; u.punch(-0.5); g.play('thud', { vol: 0.5, pan: u.x / 14 }); g.play('squeak', { vol: 0.3, rate: 0.8, delay: 0.08 }); w.bits.burst('petal', u.x, 0.5, u.z + 0.4, n > 14 ? 5 : 9, { colours: ['#f0483c', '#ffd34d', '#ff8ec0', '#ffffff', '#a66bea'], speed: 5, size: 0.34 }); w.bits.burst('puff', u.x, 0.2, u.z + 0.3, 3, { colours: ['#7a4a2e', '#a06a45'] }); w.shake(0.07); }
      else { u.spin = 0; u.punch(-0.3); g.play('land', { vol: 0.3, pan: u.x / 14 }); if (q.st === 'show') { u.mood = 'dance'; } }
    };
    g.during((dt, _t) => {
      const now = g.now;
      // ---- lights
      light = damp(light, want, want > light ? 9 : 7, dt); S.level(light);
      // ---- furniture
      for (const s of spots) {
        s.ov += ((s.want - s.open) * 210 - s.ov * 15) * dt; s.open = clamp(s.open + s.ov * dt, 0, 1.25); s.made.open(s.open);
        s.wv += (-s.wob * 420 - s.wv * 6.5) * dt; s.wob = clamp(s.wob + s.wv * dt, -1.3, 1.3); s.loud = Math.max(0, s.loud - dt * 0.7); s.fat = damp(s.fat, s.swell, 5, dt); s.made.tick?.(now, Math.abs(s.wob));
        s.body.rotation.z = s.wob * 0.11; s.body.position.x = s.wob * 0.1; const puff = Math.sin(now * 7 + s.ph) * 0.045 * s.fat; s.body.scale.set(1 + s.fat * 0.24 + puff, 1 + s.fat * 0.07 - Math.abs(s.wob) * 0.05 - puff, 1 + s.fat * 0.12); s.o.position.set(s.x, s.y + Math.abs(s.wob) * 0.06, s.z);
        s.say.update(dt, s.x + (s.i % 2 ? 0.5 : -0.5), Math.min(s.y + s.made.h + 0.35, s.y + RH - 0.35), s.z + 3);
        if (s.gagT > 0) { s.gagT -= dt; const k = 1.5 - s.gagT; s.gag.mesh.visible = s.gagT > 0; const out = Math.min(1, k * 5); s.gag.mesh.scale.setScalar(out * (1 + Math.sin(Math.min(1, k * 2) * Math.PI) * 0.25)); s.gag.mesh.position.y = s.made.up ? s.made.my - 0.5 + Math.abs(Math.sin(k * 6)) * Math.max(0, 1 - k) * 1.2 : s.made.my - 0.7; s.gag.mesh.position.z = s.made.mz + 0.7; s.gag.mesh.rotation.z = Math.sin(k * 8) * 0.5 * Math.max(0, 1.3 - k); }
      }
      if (shoeOn) { const s = shoeOn, o = S.shoe; o.visible = s.open < 0.5; o.position.set(s.x + s.made.w / 2 + 0.12 + s.wob * 0.08, s.y + 0.16, s.z + 1.35); o.scale.setScalar(1.15); o.rotation.z = 0.1 + Math.max(0, Math.sin(now * 9)) * Math.max(0, Math.sin(now * 1.7)) * 0.4; } else S.shoe.visible = false;
      // ---- people
      for (const q of guys) {
        const u = q.u; q.t += dt;
        if (q.st === 'bed') { u.visible = true; q.hv -= 26 * dt; q.hop += q.hv * dt; if (q.hop < 0) { if (q.hv < -5) u.punch(-0.25); q.hop = 0; q.hv = 0; } { /* out of the way of a door that is about to open */ const o = stage ?? (chooser ? null : aimed), a = o && o.y < 4 ? q.hx - o.x : 9, x = Math.abs(a) < 2.7 ? o!.x + (a < 0 ? -1 : 1) * (2.6 + Math.abs(a) * 0.3) : q.hx; u.x = damp(u.x, x, 9, dt); } u.z = damp(u.z, q.hz, 9, dt); u.y = 0.05 + q.hop; u.spin = damp(u.spin, 0, 12, dt); u.scale = damp(u.scale, q.sc, 10, dt); u.vx = 0; u.mood = q.hop > 0.3 ? 'air' : phase === 'over' ? 'cheer' : 'idle'; }
        else if (q.st === 'run') { u.mood = 'run'; u.vx = 8 * u.face; u.x += u.vx * dt * 0.7; u.y = Math.max(q.y0, u.y - 9 * dt); if (light < 0.32) { u.visible = false; q.st = 'gone'; } }
        else if (q.st === 'fly') {
          const k = q.t - q.wait; if (k < 0) continue; const f = Math.min(1, k / q.T); if (!u.visible) { u.visible = true; u.place(q.x0, q.y0, q.z0); }
          u.x = lerp(q.x0, q.x1, f); u.z = lerp(q.z0, q.z1, Math.min(1, f * 1.5)); u.y = q.y0 + q.vy * k - 0.5 * GRAV * k * k; u.vx = (q.x1 - q.x0) / q.T; u.vy = q.vy - GRAV * k; u.spin = q.turns * Math.PI * 2 * f; u.scale = lerp(q.s0, q.sc, Math.min(1, k * 6)) * (1 + (q.T > 0.8 ? 0.4 : 0.05) * Math.sin(f * Math.PI)); u.mood = q.turns ? 'flail' : 'air'; if (f >= 1) land(q);
        } else if (q.st === 'stuck') { u.vx = 0; u.mood = q.head ? 'flail' : 'dizzy'; u.y = q.head ? -0.5 * q.sc : 0.05; u.spin = q.head ? Math.PI + Math.sin(now * 5 + q.hx) * 0.12 : Math.sin(now * 3 + q.hx) * 0.1; if (q.t > 2.1 && phase !== 'over') { g.play('pop', { vol: 0.3 }); u.spin -= q.head ? Math.PI * 2 : 0; q.st = 'bed'; q.t = 0; q.hv = 8; q.hop = 0.1; w.bits.burst('petal', u.x, 1.6, u.z + 0.3, 3, { speed: 3 }); } }
        else if (q.st === 'show') { q.hv -= 26 * dt; q.hop += q.hv * dt; if (q.hop < 0) { q.hop = 0; q.hv = 0; } u.y = q.y1 + q.hop; u.spin = damp(u.spin, 0, 12, dt); u.mood = q.hop > 0.3 ? 'cheer' : 'dance'; }
        else if (q.st === 'lamp') { u.mood = 'freeze'; u.visible = light > 0.3; }
        else if (q.st === 'in' || q.st === 'gone') u.visible = false;
      }
      // ---- lampshades
      { let i = 0; for (const q of guys) if (q.st === 'lamp' && i < S.shades.length) { const o = S.shades[i++]!; o.visible = q.u.visible; o.position.set(q.u.x, q.u.y + q.u.tall - 0.55 * q.sc, q.u.z + 0.12); o.scale.setScalar(q.sc * 1.05); } for (; i < S.shades.length; i++) S.shades[i]!.visible = false; }
      // ---- whoever is seeking
      for (const b of bosses) {
        b.t += dt; const u = b.u, k = clamp(b.t / 0.75), e = smooth(k), grow = k < 1 ? e + Math.sin(k * Math.PI * 3) * 0.09 * (1 - k) : 1; u.visible = true; u.x = lerp(b.x0, b.x, e); u.z = lerp(b.z0, b.z, e); u.y = lerp(b.y0, b.y, e) + Math.sin(k * Math.PI) * 2.2; u.scale = lerp(b.s0, b.sc, grow); u.spin = k < 1 ? -b.side * Math.sin(k * Math.PI) * 0.25 : damp(u.spin, Math.sin(now * 1.6) * 0.03, 5, dt); u.face = -b.side; u.vx = u.vy = 0;
        b.peek = Math.max(0, b.peek - dt); b.up = damp(b.up, b.scarf.visible ? (b.peek > 0 ? 1 : 0) : 0, 16, dt);
        const eyes = u.cut.eyes, ey = eyes.length ? eyes.reduce((a, c) => a + c.y, 0) / eyes.length : 0.6, by = u.y + (0.53 + u.h * ey) * u.scale; // for the eyes only
        b.scarf.position.set(u.x, by + b.up * 0.55 * u.scale * 0.5, u.z + 0.32); b.scarf.scale.set(u.w * u.scale * 1.04, u.scale * 1.25, u.scale); b.scarf.children[1]!.scale.x = 1 / (u.w * 1.04); b.scarf.rotation.z = b.up * 0.16;
        b.arm.update(dt, u.x - b.side * u.w * u.scale * 0.32, u.y + u.tall * 0.55, u.z + 0.35); b.bubble.update(dt, u.x - b.side * 2.0, Math.min(u.y + u.tall + 1.3, 13.2), u.z + 1);
      }
      if (aimed) { const s = S.spot, a = aimed; s.position.set(a.x * 0.5, a.y + 7, 26); s.target.position.set(a.x, a.y + 2.1, a.z + 0.6); s.intensity = damp(s.intensity, lerp(6, 1.6, light), 9, dt); } else S.spot.intensity = damp(S.spot.intensity, 0, 9, dt);
      // ---- a bear, now and then
      if (bearT >= 0 && den) { bearT += dt; bear.visible = bearT < 1.25; bear.scale = 1.7; bear.mood = 'flail'; bear.x = den.x; bear.y = den.y + (den.made.up ? den.made.h * 0.35 : 0.2) + Math.sin(clamp(bearT / 1.25) * Math.PI) * 1.1 - 0.4; bear.z = den.z + 0.6; if (bearT > 1.25) { bearT = -1; bear.visible = false; } }
      // ---- eyes in the dark
      const E = S.eyes; E.start();
      if (dark || light < 0.35) {
        const ice = now < froze;
        pairs.forEach((e, i) => {
          e.cool -= dt; if (!ice) { if (e.rest > 0) e.rest -= dt; else { e.t += dt; const f = Math.min(1, e.t / e.T); e.x = lerp(e.x0, e.x1, f); e.y = lerp(e.y0, e.y1, smooth(f)) + (Math.abs(e.y1 - e.y0) > 1 ? Math.sin(f * Math.PI) * 1.5 : Math.abs(Math.sin(e.t * 13)) * 0.28); if (f >= 1) { e.rest = g.rng.range(0.05, 0.5); wander(e); if (g.rng.chance(0.4)) g.play('step', { vol: 0.25, pan: e.x / 14, rate: g.rng.range(1, 1.6) }); } } }
          e.hv -= 30 * dt; e.hop = Math.max(0, e.hop + e.hv * dt); if (e.hop === 0) e.hv = 0; e.blink -= dt; if (e.blink < 0) e.blink = g.rng.range(0.8, 3.4);
          e.look = damp(e.look, ice ? -lean() : e.rest > 0 ? Math.sin(now * 5 + i) : Math.sign(e.x1 - e.x0), 14, dt);
          // two of them meet in the dark
          if (!ice && e.cool < 0) for (let j = i + 1; j < pairs.length; j++) { const o = pairs[j]!; if (o.cool < 0 && Math.abs(o.x - e.x) < 0.8 && Math.abs(o.y - e.y) < 0.7) { e.cool = o.cool = 1.2; for (const [a, d] of [[e, e.x < o.x ? -1 : 1], [o, e.x < o.x ? 1 : -1]] as const) { a.hv = 7; a.hop = 0.01; a.x0 = a.x; a.y0 = a.y - 0.01; a.x1 = clamp(a.x + d * 2.5, -half + 0.8, half - 0.8); a.t = 0; a.T = 0.3; a.rest = 0; } w.bits.burst('star', (e.x + o.x) / 2, e.y + 0.4, 2.2, 3, { speed: 3, size: 0.3 }); g.play('squeak', { vol: 0.4, rate: g.rng.range(1.1, 1.7), pan: e.x / 14 }); break; } }
          if (dark || light < 0.35) E.pair(e.x, e.y + e.hop, 2.1, e.r, ice ? 0.26 : e.blink < 0.1 ? 0.1 : 1, e.look, 0.1);
        });
        if (den) { const o = 0.25 + 0.55 * Math.max(0, Math.sin(now * 1.3)); E.pair(den.x, den.y + (den.made.up ? den.made.h + 0.15 : den.made.my + 0.7), den.z + 2.4, 0.52, o, Math.sin(now * 0.7), 0); }
      }
      // ---- one eye at the crack of a door
      if (peep) { peep.t += dt; const s = peep.s, k = clamp(peep.t * 6); if (s.open < 0.4) E.pair(s.x + s.made.ex, s.y + s.made.ey, s.z + s.made.ez + 0.35, 0.34 * k, peep.t % 0.9 < 0.1 ? 0.1 : 1, Math.sin(peep.t * 7), 0.1, 1.02); }
      E.end();
    });
    /** where a pair of eyes wants to go next: anywhere, and never where its owner has gone */
    const wander = (e: Pair) => { const q = P.room(g.rng.int(0, spots.length - 1)), same = g.rng.chance(0.5); e.x0 = e.x; e.y0 = e.y1; e.x1 = same ? clamp(e.x + g.rng.range(-6, 6), -half + 0.9, half - 0.9) : q.x + g.rng.range(-2.2, 2.2); e.y1 = same ? e.y0 : q.y + e.r * 1.6 + 0.55; e.t = 0; e.T = Math.max(0.2, Math.hypot(e.x1 - e.x0, e.y1 - e.y0) / g.rng.range(7, 11)); };

    // ================================================================ thumbs
    const job = (q: Guy) => (q.st === 'in' ? { label: 'Giggle!', sub: 'Risky. But it settles ties', tone: '#1d1a26' } : q.st === 'show' ? { label: 'Show off!', sub: 'They never found you', tone: '#2fa84f' } : { label: 'Wiggle!', sub: 'You are in the flowers', tone: q.p.c });
    const note = (q: Guy) => starry(q.stars);
    const toy = (l: Guy[]) => { if (l.length) g.pads(p => ({ k: 'btn', mode: 'tap', ...job(of.get(p)!), note: note(of.get(p)!), calm: true }), l.map(q => q.p)); };
    const retell = (q: Guy) => { if (q.p.pad?.k === 'btn') g.up(q.p, { ...job(q), note: note(q) }); };
    const tap = (q: Guy) => {
      const b = bosses.find(o => o.q === q);
      if (b) { if (phase === 'hide' && b.scarf.visible) { if (g.now < froze + 0.9) { q.u.punch(0.05); return; } b.peek = 0.5; froze = g.now + 0.5; q.u.punch(0.06); g.play('squeak', { vol: 0.3, rate: 0.6 }); } else q.u.punch(0.08); return; }
      if (q.st === 'in' && q.spot) { giggle(q.spot, 0.55); if (phase === 'seek') q.gig++; }
      else if (q.st === 'stuck') { q.u.jolt(q.u.spin > Math.PI ? 0.4 : -0.4); q.u.punch(0.2); w.bits.burst('petal', q.u.x, 0.8, q.u.z + 0.3, 2, { speed: 3 }); g.play('squeak', { vol: 0.16, rate: 1.5, pan: q.u.x / 14 }); }
      else if ((q.st === 'bed' || q.st === 'show') && q.hop < 0.05) { q.hv = 7; q.hop = 0.06; q.u.punch(0.25); g.play('jump', { vol: 0.14, pan: q.u.x / 14 }); }
    };
    g.onInput = (p, i) => {
      const q = of.get(p); if (!q) return; q.did = true;
      if (p.pad?.k === 'btn') { if (p.taps > 0) { p.taps = 0; tap(q); } return; }
      // somebody has chosen: a pair of eyes sets off, but it is not theirs
      if (phase === 'hide' && p.pad?.k === 'pick' && typeof i.i === 'number' && pairs.length && dark) { const e = pairs[(p.slot * 7 + i.i * 3) % pairs.length]!; e.hv = 8; e.hop = 0.02; e.rest = 0; g.play('jump', { vol: 0.2, rate: 1.5, pan: e.x / 14 }); }
    };
    g.botPlay = (p, dt, send) => {
      const q = of.get(p), b = p.bot; if (!q || !b || !p.pad) return true; q.bt -= dt;
      if (q.bgo !== p.padId) { q.bgo = p.padId; q.bt = p.pad.k === 'pick' ? (phase === 'hide' ? g.rng.range(0.7, 2.4) + (1 - b.speed) * 1.2 : g.rng.range(0.7, 1.4) + (1 - b.speed) * 1.1) : g.rng.range(0.4, 2.5); }
      if (q.bt > 0) return true;
      if (p.pad.k === 'btn') { send({ n: 1, t: g.ms }); q.bt = q.st === 'in' ? g.rng.range(0.7, 2.6) + (1 - b.nerve) * 2 : g.rng.range(0.3, 1.3); return true; }
      if (p.pad.k !== 'pick') return true; q.bt = 99;
      if (phase === 'hide') { let l = spots.filter(s => s !== den || b.skill < 0.35); if (!l.length) l = spots; send({ i: g.rng.pick(l).i, t: g.ms }); if (g.rng.chance(0.25)) q.bt = g.rng.range(0.5, 1.2); return true; }
      send({ i: guess(b.skill).i, t: g.ms }); return true;
    };
    /** which door a robot opens, and Dot when nobody else does */
    const guess = (skill: number): Spot => { const l = spots.filter(s => !opened.includes(s) && s !== booked), tell = l.filter(s => s.swell > 0 || s === shoeOn); if (tell.length && g.rng.chance(0.25 + skill * 0.6)) return g.rng.pick(tell); const loud = [...l].sort((a, b) => b.loud - a.loud || a.i - b.i); return g.rng.chance(0.4) ? loud[0]! : g.rng.pick(l); };

    // ================================================================ opening a door
    const names = (l: Guy[]) => { const f = l.slice(0, 4).map(q => q.p.name), more = l.length - f.length; return more > 0 ? `${f.join(', ')} and ${more} more` : f.length > 1 ? `${f.slice(0, -1).join(', ')} and ${f[f.length - 1]}` : f[0] ?? ''; };
    const burst = (l: Guy[], s: Spot, door: number, by: string) => {
      const m = l.length, order = g.rng.shuffle(l); order.forEach((q, i) => {
        const roof = m > 3 && i % 3 === 2, d = i * Math.min(0.1, 0.85 / m), time = roof ? g.rng.range(1.75, 2) : g.rng.range(1.0, 1.35); q.roof ||= roof; q.found++; q.hid += door; if (m > q.crowd) { q.crowd = m; q.crowdIn = s.inside; }
        send(q, q.hx, 0.05, q.hz, time, 'stuck', { from: [s.x + g.rng.range(-0.5, 0.5), s.y + s.made.my * (s.made.up ? 1 : 0.5), s.z + s.made.mz + 0.5], wait: d + 0.01, turns: (g.rng.chance(0.5) ? 1 : -1) * (g.rng.chance(0.6) ? 1.5 : 2) * (roof ? 1.34 : 1), s0: q.sc * 0.4 }); if (roof) q.turns = Math.sign(q.turns) * 2.5;
        g.later(d, () => { g.sound.ladder(ladder++, 0.4); g.play('whoosh', { vol: 0.3, rate: g.rng.range(0.9, 1.5), pan: s.x / 14 }); w.bits.burst('paper', q.x0, q.y0, q.z0 + 0.4, m > 8 ? 2 : 4, { colours: [q.p.c, '#ffffff'], speed: 6 }); }); g.later(d + 0.35, () => g.moment(q.p, 1 + m * 0.4));
        g.fx(q.p, { f: q.p.c, m: 'FOUND!', sub: by, v: [80, 40, 120], s: 'hurt', ms: 1300 }); retell(q);
        if (m <= 6 || i < 5) w.tag(q.u, q.p.name, { c: q.p.c, secs: 2.6, size: m > 6 ? 0.8 : 1 });
      });
    };
    const inside = (s: Spot) => guys.filter(q => q.st === 'in' && q.spot === s);
    const openUp = async (b: Boss, s: Spot, door: number, slow = false, quick = false) => {
      const l = inside(s), up = s.made.up; opened.push(s); chooser = null; aimed = s; b.arm.on = true; b.arm.tx = s.x + (up ? 0 : b.side * 0.9); b.arm.ty = s.y + s.made.my + (up ? 1.6 : 0.9); b.arm.tz = s.z + s.made.mz + 1.7;
      if (slow) { want = 0; hushed = true; for (const o of spots) o.say.hush(); g.sound.dip(0.01, 0.1); near(s, 0.8, 0.86); } else { g.sound.dip(0.04, 0.1); near(s, 0.38); }
      await g.wait(slow ? 0.6 : quick ? 0.2 : 0.3);
      for (let i = 0; i < (slow ? 3 : 2); i++) { g.play('thud', { vol: 0.7, rate: 1.5 }); s.wv += 7; await g.wait(slow ? 0.32 : 0.13); }
      /* the glove steps aside, or it would cover the eye */ if (!up) b.arm.tx = s.x + b.side * (s.made.ex * b.side > 0.4 ? 3.5 : 2.3); else b.arm.ty += 0.8; s.want = 0.13; g.play('creak', { vol: 0.9, rate: slow ? 0.7 : 1 }); if (l.length) peep = { s, t: 0 }; if (slow) g.play('snore', { vol: 0.12, rate: 1.4 }); await g.wait(slow ? 1.5 : quick ? 0.25 : 0.45); peep = null;
      // and now
      hushed = false; s.want = 1; s.ov = 16; s.swell = 0; s.say.hush(); if (shoeOn === s) shoeOn = null; g.sound.dip(1, 0.2); aimed = null; if (slow) want = 1; ladder = 0; b.arm.tx += b.side * 2.5; b.arm.ty += 1;
      if (l.length) {
        const m = l.length, hit = { x: s.x, y: s.y + s.made.my - 0.5, z: s.z + s.made.mz + 1, tall: 1 }; g.hit(hit, m > 5 && slow ? 3 : m > 2 ? 2 : 1); g.play(m > 2 ? 'bang' : 'crash', { vol: 0.7 }); g.play('boing', { vol: 0.6 }); g.play(m > 3 ? 'cheer' : 'laugh', { vol: 0.6, delay: 0.25 }); w.punch(0.8); w.shake(Math.min(0.5, 0.12 + m * 0.05));
        burst(l, s, door, b.q ? `${b.name} found you` : `Thank you, ${b.name}`); if (b.q) b.q.catches += m; b.went += m; b.u.mood = 'cheer'; b.u.punch(0.12);
        g.hud.prompt(m === 1 ? `${l[0]!.p.name}!` : `${num(m)} ${s.inside}!`, m === 1 ? s.inside[0]!.toUpperCase() + s.inside.slice(1) : names(l)); if (m === 1) speak('hide.one', { p: l[0]!.p }); else if (m > 2) speak('hide.many');
        await g.wait(m === 1 ? 0.22 : 0.08); all(lean(), 0.4); await g.wait(quick ? 0.7 : slow ? 1.5 : m > 5 ? 1.35 : 0.95);
      } else {
        s.gagT = 1.5; g.play('boing', { vol: 0.5, rate: 0.7 }); g.play('aww', { vol: 0.5, delay: 0.3 }); w.bits.burst('puff', s.x, s.y + s.made.my, s.z + 2, 6); b.u.mood = 'sad'; g.hud.prompt('Nobody!', s.inside[0]!.toUpperCase() + s.inside.slice(1)); speak('hide.none');
        await g.wait(0.4); for (const o of spots) if (inside(o).length) giggle(o, 0.7); all(lean(), 0.5); await g.wait(quick ? 0.5 : 0.65);
      }
      b.u.mood = 'idle';
    };
    const picks = (off: Spot[]): Choice[] => spots.map(s => ({ t: s.name, d: picture(s.kind), c: s.c, off: off.includes(s) }));
    const choose = async (b: Boss): Promise<Spot> => {
      const from = g.now, p = b.p, off = booked ? [...opened, booked] : opened; chooser = b; b.arm.on = true; let next = 0, tick = 0, i = 0; const l = g.rng.shuffle(spots.filter(s => !off.includes(s))), gone = p && !p.bot && !p.on, dotAt = p ? 0 : g.rng.range(1.3, 2.2), /* nobody waits twice for somebody who is not playing */ max = b.q && !awake(b.q) && b.q.missed ? 1.8 : PICK;
      if (p) { g.pad(p, { k: 'pick', ask: last && opened.length ? 'The last door!' : 'Open a door!', opts: picks(off), cols: 2, end: g.ms + max * 1000, calm: true }); g.fx(p, { v: [40, 30, 40], s: 'ding' }); g.hud.timer(from + max); }
      g.sound.dip(0.05, 0.3); let got: Spot | null = null;
      await g.loop((_, t) => {
        // the lantern wanders along the furniture, and it knows nothing
        if (t >= next) { next = t + 0.62; const s = l[i++ % l.length]!; aimed = s; b.arm.tx = s.x + b.side * 1.6; b.arm.ty = s.y + 3.4; b.arm.tz = s.z + 3.2; }
        if (t >= tick) { tick += 0.5; g.play(tick % 1 ? 'tock' : 'tick', { vol: 0.5 }); if (tick % 1.5 < 0.1) g.play('snore', { vol: 0.1, rate: 1.5 }); }
        if (!p) { if (t > dotAt) got = guess(0.3); } else if (p.choice >= 0 && t > /* the lantern has to find something first, however quick the thumb */ 0.8) { const s = spots[p.choice]; if (s && !off.includes(s)) got = s; }
        // three seconds, and a little more for a press that is still on its way
        if (!got && p && t > (gone ? 1 : max + 0.4)) { got = guess(0.5); if (b.q) b.q.missed++; g.play('horn', { vol: 0.4 }); S.dot.mood = 'cheer'; S.dot.punch(0.4); g.later(1.2, () => { S.dot.mood = 'idle'; }); }
        return !!got;
      });
      g.hud.timer(null); if (p) { g.play('ding', { vol: 0.6 }); g.pad(p, { k: 'btn', mode: 'tap', label: 'Knock!', sub: got!.name, tone: got!.c, note: b.q ? note(b.q) : undefined, calm: true }); }
      return got!;
    };

    // ================================================================ who seeks
    const boss = (q: Guy | null, side: number, i: number): Boss => {
      const u = q?.u ?? S.dot, crowded = two, sc = Math.min(8.9 / (u.h + 0.53), (crowded ? 4.9 : 6) / u.w), b: Boss = { q, p: q?.p ?? null, u, name: q?.p.name ?? 'Dot', side, x: side * (half + (crowded ? 2.35 : 3.1)), y: 0, z: 2.4, sc, x0: u.x, y0: u.y, z0: u.z, s0: u.scale, t: 0, arm: S.arms[i]!, scarf: S.scarves[i]!, up: 0, peek: 0, bubble: S.count[i]!, went: 0 };
      if (q) { q.st = 'boss'; q.sought++; g.spot(q.p); w.tag(u, q.p.name, { c: q.p.c, size: 1.35 }); } u.mood = 'idle'; b.arm.x = b.x; b.arm.y = 5; b.arm.z = 3; b.arm.on = false; return b;
    };
    /** back to an ordinary size, and into the flowers with the others */
    const release = (b: Boss) => { b.arm.on = false; b.arm.k = 0; b.arm.o.visible = false; b.scarf.visible = false; b.bubble.hush(); g.play('deflate', { vol: 0.5 }); if (b.q) { b.q.sc = SC; w.untag(b.u); if (n <= 12) w.tag(b.u, b.q.p.name, { c: b.q.p.c }); send(b.q, b.q.hx, 0.05, b.q.hz, 0.7, 'bed', { turns: b.side, s0: b.u.scale * 0.6 }); } else { b.u.scale = 0.96; b.u.spin = 0; b.u.face = -1; b.u.place(1.02, camp ? top + 0.45 : top + T + 0.15, camp ? -1 : 1.45); b.u.mood = 'idle'; } };
    const seekers = (h: number): (Guy | null)[] => {
      if (alone) return h % 2 ? [people[0] ?? guys[0]!] : [null];
      const here = people.filter(q => q.p.bot || (q.p.on && !q.p.asleep)), l = here.length > 1 ? here : people, out: Guy[] = [];
      for (let i = 0; i < (two ? 2 : 1); i++) {
        let c = l.filter(q => !out.includes(q)); const few = Math.min(...c.map(q => q.sought)); c = c.filter(q => q.sought === few);
        // whoever is behind has the last word, and gets the double stars
        if (h === HUNTS - 1 && h) { const m = Math.min(...c.map(q => q.stars * 100 + q.hid)); c = c.filter(q => q.stars * 100 + q.hid === m); } else if (l.length === 2 && h === HUNTS - 2) { /* of two people the leader goes first, so that whoever is behind has the last word */ const m = Math.max(...c.map(q => q.stars * 100 + q.hid)); c = c.filter(q => q.stars * 100 + q.hid === m); } else { const m = Math.min(...c.map(q => q.p.spot)); c = c.filter(q => q.p.spot === m); }
        out.push(g.rng.pick(c));
      }
      return out;
    };

    // ================================================================ one hunt
    const hunt = async (h: number) => {
      last = h === HUNTS - 1; const mult = last ? 2 : 1; for (const b of bosses) release(b); opened = []; booked = den = null; shoeOn = null; signs = []; S.shoe.visible = false;
      // ---- somebody grows
      const flip = h % 2 ? 1 : -1; bosses = seekers(h).map((q, i) => boss(q, two ? (i ? 1 : -1) : flip, i)); const who = bosses.map(b => b.name).join(' and '), hiders = guys.filter(q => !bosses.some(b => b.q === q)), real = bosses.filter(b => b.q);
      if (!camp && !rush && S.cols === 3 && HUNTS > 3 && h === 2) den = g.rng.pick(spots);
      g.play('inflate', { vol: 0.8 }); g.play('stretch', { vol: 0.5, delay: 0.2 }); g.hud.prompt(`${who} ${bosses.length > 1 ? 'are' : 'is'} seeking!`, last ? 'The last hunt. Double stars!' : den ? 'Something is snoring in there' : 'Pick a hiding place'); if (bosses[0]!.q) speak('hide.seek', { p: bosses[0]!.q.p }, 1); all(lean(), h ? 0.7 : 1.1); if (last) { g.sound.hurry(1.12); g.play('sting', { vol: 0.6 }); }
      const secs = ((h ? (last ? 4.6 : 4.4) : 6.4)) * HIDE, end = g.now + secs; phase = 'hide'; pairs = [];
      if (hiders.length) g.pads({ k: 'pick', ask: 'Where will you hide?', opts: picks([]), cols: 2, change: true, end: g.ms + secs * 1000, calm: true }, hiders.map(q => q.p));
      if (real.length) g.pads(p => ({ k: 'btn', mode: 'tap', label: 'Peek!', sub: 'They all freeze. Very rude', tone: '#dd3b30', note: note(of.get(p)!), calm: true }), real.map(b => b.p!)); g.hud.timer(end); g.fx(hiders.map(q => q.p), { v: [30] });
      for (const s of spots) { s.swell = 0; s.shut.visible = false; s.say.hush(); }
      await g.wait(h ? 0.85 : 1.9);
      // ---- lights out
      for (const b of bosses) { b.scarf.visible = true; b.u.mood = 'idle'; w.untag(b.u); } g.play('tock', { vol: 1, rate: 0.5 }); want = 0; for (const q of hiders) { q.st = 'run'; q.t = 0; q.y0 = q.u.y; q.hop = 0; q.u.face = g.rng.chance(0.5) ? 1 : -1; q.u.spin = 0; w.untag(q.u); }
      await g.wait(0.35); dark = true; for (const s of spots) s.want = 0; const er = clamp(0.36 - n * 0.004, 0.24, 0.36) * (S.cols === 2 ? 1.15 : 1);
      pairs = hiders.map(q => { const y = clamp(q.u.y + 1, 1.2, 9), e: Pair = { x: clamp(q.u.x, -half, half), y, x0: q.u.x, y0: y, x1: q.u.x, y1: y, t: 0, T: 1, rest: g.rng.range(0, 0.3), r: er * g.rng.range(0.85, 1.2), hop: 0, hv: 0, blink: g.rng.range(0, 3), cool: g.rng.range(0, 0.6), look: 0 }; wander(e); return e; }); for (const e of pairs) if (e.y1 < P.room(0).y + 0.6) e.y1 = P.room(0).y + e.r * 1.6 + 0.55;
      // ---- one, two, skip a few
      const words = counts[h % counts.length]!, gap = (end - g.now) / 5; let said = false;
      for (let i = 0; i < 5; i++) {
        const b = bosses[i % bosses.length]!; b.bubble.say(words[i]!, gap * 0.92, i === 4 ? '#ffd34d' : '#fffdf6'); g.play(i === 4 ? 'bell' : 'tock', { vol: 0.7, rate: 1 + i * 0.06 }); b.u.punch(0.05);
        if (i === 2 && bosses[0]!.u) { const c = bosses[0]!; c.peek = 0.7; froze = g.now + 0.55; g.play('squeak', { vol: 0.5, rate: 0.55 }); if (!said && h !== 0) { said = true; speak('hide.cheat', {}, 2.5); } }
        if (den && i % 2 === 0) { g.play('snore', { vol: 0.5, rate: 0.7, pan: den.x / 14 }); w.bits.burst('zed', den.x + 0.8, den.y + den.made.my + 1.4, 2.4, 3, { speed: 1.4, up: 2, gravity: -1, life: 1.4, size: 0.5, colours: ['#cfe0ff'] }); }
        await g.wait(gap);
      }
      // ---- the bell. A press that is still on its way counts
      g.hud.timer(null); g.play('bell'); for (const e of pairs) { wander(e); e.rest = 0; e.T *= 0.6; } await g.wait(0.4);
      for (const q of hiders) { q.hides++; q.spot = q.p.choice >= 0 ? spots[q.p.choice]! : null; }
      // whoever did not choose: a few of them stand about under a lampshade, the others stumble in somewhere
      const lost = hiders.filter(q => !q.spot), lamps = h === 1 || (h && lost.length * 2 <= hiders.length) ? lost.filter(q => q.p.on || q.p.bot).slice(0, Math.min(3, Math.floor(hiders.length / 2))) : [];
      for (const q of lost) if (!lamps.includes(q)) q.spot = g.rng.pick(spots.filter(s => s !== den));
      for (const q of hiders) { q.st = lamps.includes(q) ? 'lamp' : 'in'; q.t = 0; q.u.visible = false; if (q.spot) q.u.place(q.spot.x, q.spot.y + 0.1, q.spot.z); }
      lamps.forEach((q, i) => { q.lamps++; q.u.scale = q.sc; q.u.spin = 0; q.u.place((i - (lamps.length - 1) / 2) * 4.2 + 1.4, 0.05, 2.9); }); toy(hiders);
      // ---- what gives them away: one that bulges, and it is really full, and one shoe, and it is really theirs
      const size = (s: Spot) => hiders.filter(q => q.spot === s && q.st === 'in').length, room = spots.filter(s => s !== den), fair = hiders.length / room.length, full = room.filter(s => size(s) > fair), most = Math.max(...room.map(size)), fat = g.rng.pick(full.length ? full : room.filter(s => size(s) === most));
      signs = rush ? room : [fat, ...g.rng.shuffle(room.filter(s => s !== fat)).slice(0, g.tough(1, 2, 3))]; if (rush) for (const s of room) s.swell = size(s) ? 0.8 : 0.45; else fat.swell = g.tough(1.5, 1, 0.55);
      const sat = hiders.filter(q => q.st === 'in' && q.spot !== den); if (sat.length) { const q = g.rng.pick(sat); shoeOn = q.spot; S.shoeC.color.set(q.p.c); }
      pairs = []; dark = false; want = 1; phase = 'seek'; all(lean(), 0.7, false); for (const b of bosses) { b.scarf.visible = false; b.bubble.hush(); if (b.q) w.tag(b.u, b.name, { c: b.q.p.c, size: 1.35 }); b.u.mood = 'idle'; b.u.punch(0.1); b.arm.on = true; b.arm.tx = b.side * (half - 1); b.arm.ty = 6; b.arm.tz = 4; } g.play('ding', { vol: 0.8, rate: 0.7 }); g.sound.dip(0.05, 0.2);
      // furniture that giggles by itself, full or not, so that a giggle is a hint and no more
      let next = 0.5; const round = h; g.during((_, t) => { if (phase !== 'seek' || round !== h || h !== nowH) return true; if (t > next) { next = t + g.rng.range(0.45, 1.05); const l = signs.filter(s => !opened.includes(s)), s = g.rng.chance(0.75) && l.length ? g.rng.pick(l) : g.rng.pick(room); if (!opened.includes(s)) giggle(s, g.rng.range(0.5, 1), g.rng.chance(0.6)); } return false; });
      await g.wait(0.35);
      // ---- somebody was there first
      if (den) {
        booked = den; const l = inside(den); if (l.length) { g.play('growl', { vol: 1 }); den.want = 1; den.ov = 14; bearT = 0; ladder = 0; w.shake(0.35); g.hud.prompt('Occupied!', names(l)); burst(l, den, 0, 'It was occupied'); for (const q of l) { q.bears++; g.moment(q.p, 8); } speak('hide.bear', {}, 1); await g.wait(1.25); } else { giggle(den, 0.8, false); g.play('snore', { vol: 0.8, rate: 0.6 }); } den.shut.visible = true; den.want = 0; g.play('stamp', { vol: 0.6 });
      }
      if (lamps.length) { speak('hide.lamp', { p: lamps[0]!.p }, 1); g.hud.prompt(lamps.length > 1 ? 'Those are not lamps' : `${lamps[0]!.p.name} is not a lamp`, lamps.length > 1 ? names(lamps) : undefined); for (const q of lamps) { g.fx(q.p, { m: 'A LAMP?', sub: 'Next time, pick a place', f: '#ffd45e', s: 'no', ms: 1500 }); g.later(1.1, () => { q.found++; send(q, q.hx, 0.05, q.hz, 0.9, 'stuck', { turns: 1.5 }); g.play('boing', { vol: 0.5 }); g.moment(q.p, 3); retell(q); }); } await g.wait(1.0); }
      // ---- the furniture goes for a walk
      if (swap) { await g.wait(0.35); const to = g.rng.shuffle(room), src = to.map(s => ({ x: s.x, y: s.y })); /* a ring of rooms, in shuffled order: nobody stays where they were */ const goal = to.map((_, i) => src[(i + 1) % src.length]!); for (const s of to) s.legs.visible = true; g.play('gallop', { vol: 0.6 }); g.hud.prompt('It has legs!'); const hush0 = shoeOn; shoeOn = null; const time = g.tough(1.9, 1.5, 1.2); await g.loop((_, t) => { const k = smooth(clamp((t - 0.25) / (time - 0.4))), up = 0.95 * Math.min(1, t * 6, Math.max(0, (time - t) * 6)); to.forEach((s, i) => { const a = src[i]!, b = goal[i]!; s.x = lerp(a.x, b.x, k); s.y = lerp(a.y, b.y, k) + up + (Math.abs(a.y - b.y) > 1 ? Math.sin(k * Math.PI) * 1.2 : 0) + Math.abs(Math.sin(t * 14 + i)) * 0.22 * up; s.z = -1.2 + Math.sin(k * Math.PI) * (2.6 + i * 0.5); s.wob = Math.sin(t * 14 + i) * 0.5; s.legs.children.forEach((l, j) => { l.rotation.z = Math.sin(t * 22 + j * Math.PI + i) * 0.7; }); }); return t >= time; }); to.forEach((s, i) => { s.x = goal[i]!.x; s.y = goal[i]!.y; s.z = -1.2; s.legs.visible = false; s.wv = 8; for (const q of inside(s)) q.u.place(s.x, s.y + 0.1, s.z); }); g.play('thud'); w.shake(0.25); shoeOn = hush0; await g.wait(0.25); }
      if (h % 2 === 0 || last) speak(camp ? 'hide.camp' : 'hide.signs', {}, 2);
      g.hud.prompt(`Which one, ${bosses[0]!.name}?`, undefined, true); await g.wait(h ? 0.35 : 0.7);
      // ---- two doors
      for (let d = 0; d < 2; d++) {
        const b = bosses[two ? d : 0]!, slow = last && d === 1; if (d) { if (slow) { speak('hide.last', {}, 1.5); g.hud.prompt('One door left!', b.name, true); want = 0.22; } else g.hud.prompt(two ? `Your turn, ${b.name}!` : 'One more!', undefined, true); }
        await openUp(b, await choose(b), d + 1, slow);
        if (two) b.arm.on = false;
        if (camp && d === 0 && h % 2) { g.play('growl', { vol: 0.9 }); g.hud.prompt('The bear is looking too!', undefined, true); bear.visible = true; const big = two ? 1.4 : 3.4; bear.scale = big; bear.mood = 'idle'; /* beside the house, where nobody is standing, or on the roof when there is somebody on either side */ const arm = S.arms[1]!, bs = two ? 1 : -b.side, bx = two ? half * 0.8 : bs * (half + 2.7), by = two ? top + 0.45 : 0, bz = two ? -1 : 1.2, B: Boss = { q: null, p: null, u: bear, name: 'bear', side: bs, x: bx, y: by, z: bz, sc: big, x0: bx, y0: by - 8.5, z0: two ? -5.5 : bz, s0: big, t: 0, arm: two ? S.arms[0]! : arm, scarf: S.scarves[1]!, up: 0, peek: 0, bubble: S.count[1]!, went: 0 }; B.arm.x = B.x; B.arm.y = top; B.arm.z = 0; bosses.push(B); all(two ? 0 : bs * 0.6, 0.35, false); await g.wait(0.85); await openUp(B, guess(0.35), 1, false, true); B.arm.on = false; bosses.splice(bosses.indexOf(B), 1); B.arm.o.visible = false; if (two) bear.z = -5.5; g.during(dt => { bear.y -= 9 * dt; if (bear.y < by - 8.5) { bear.visible = false; return true; } return false; }); }
      }
      // ---- the others come out, unbearably pleased with themselves
      chooser = null; aimed = null; for (const b of bosses) b.arm.on = false; shoeOn = null; for (const s of spots) s.swell = 0; const found = hiders.filter(q => q.st !== 'in').length, safe = hiders.filter(q => q.st === 'in'), /* a star for every quarter of the family, and nearly a quarter is a quarter. Alone against the house it takes a third, or nobody would ever lose */ got = bosses.some(b => awake(b.q)) ? Math.floor((found / Math.max(1, hiders.length)) * (alone ? 3 : 4) + 0.25) * mult : 0, prize = mult * PAY, reward = (q: Guy) => { if (!awake(q)) return; q.stars += prize; q.hid += 4; q.stayed++; };
      if (last) { phase = 'over'; for (const b of bosses) if (b.q && awake(b.q)) b.q.stars += got; for (const q of safe) reward(q); if (!found) for (const b of bosses) if (b.q) b.q.flops++; return { found, of: hiders.length, got, safe }; }
      come(safe); for (const q of safe) { reward(q); retell(q); g.fx(q.p, { m: 'SAFE!', sub: awake(q) ? `Plus ${low(prize)} star${prize > 1 ? 's' : ''}` : 'Dot hid you. Pick next time', f: '#2fa84f', s: 'coin', v: [30, 30, 30], ms: 1300 }); }
      for (const b of bosses) if (b.q) { if (awake(b.q)) b.q.stars += got; if (!found) b.q.flops++; g.fx(b.q.p, { m: got ? '+' + starry(got) : 'OH DEAR', sub: `Found ${found} of ${hiders.length}`, f: got ? '#ffd34d' : undefined, s: got ? 'coin' : 'no', ms: 1500 }); b.u.mood = got > 1 ? 'cheer' : got ? 'dance' : 'sad'; }
      g.hud.prompt(`${who} found ${found} of ${hiders.length}`, bosses.some(b => b.q) ? (got ? `Worth ${starry(got)}` : 'No stars at all') : undefined); if (got) g.play('coin'); await g.wait(safe.length ? 1.15 : 0.8);
    };
    let nowH = 0;
    /** out of the furniture and onto the carpet */
    const come = (l: Guy[], wait = 0) => { for (const s of spots) { const m = l.filter(q => q.spot === s); if (!m.length) continue; s.want = 1; s.ov = 6; g.play('creak', { vol: 0.4, rate: 1.3, pan: s.x / 14 }); const row = Math.min(5, m.length), gap = Math.min(1.5 * SC, (S.rw - 1.2) / row); m.forEach((q, i) => { const k = i % row, r = Math.floor(i / row), inRow = Math.min(row, m.length - r * row); q.hop = q.hv = 0; send(q, s.x + (k - (inRow - 1) / 2) * gap + (r % 2) * gap * 0.4, P.room(s.y > 4 ? S.cols : 0).y + 0.04, s.z + 1.9 - r * 0.5, 0.42, 'show', { from: [s.x, s.y + 0.4, s.z + 0.6], wait: wait + 0.05 + i * 0.05, s0: q.sc * 0.5 }); if (i < 4) w.tag(q.u, q.p.name, { c: q.p.c, secs: 2.2, size: l.length > 10 ? 0.75 : 0.95 }); }); g.later(wait + 0.3, () => { w.bits.burst('star', s.x, s.y + 2.4, s.z + 2.4, 5, { colours: ['#ffd34d', '#fff6c9'], speed: 4, size: 0.4 }); g.sound.ladder(ladder++, 0.45); }); } };

    // ================================================================ the evening
    w.tagAll(g.players); w.own = u => ({ x: u.x * 0.8, y: 6, z: 21, lx: u.x * 0.9, ly: 2.2, lz: 2 }); g.later(2.4, () => { w.own = follow; });
    let end = { found: 0, of: 1, got: 0, safe: [] as Guy[] };
    for (let h = 0; h < HUNTS; h++) { nowH = h; const e = await hunt(h); if (e) end = e; }

    // ================================================================ and the best hidden of them all
    g.hud.timer(null); const score = (q: Guy) => q.stars * 1000 + q.hid + Math.min(q.gig, 90) * 0.01, order = g.rank(p => score(of.get(p)!), g.players, 0.005), cast = new Set(g.cast), best = order.map(l => l.filter(p => cast.has(p))).find(l => l.length)!, champ = of.get(best[0]!)!, was = bosses.some(b => b.q === champ), hidden = end.safe.includes(champ);
    g.rest('Look at the TV!'); w.own = null; const early = hidden ? end.safe.filter(q => q.spot !== champ.spot) : end.safe, mates = hidden ? end.safe.filter(q => q !== champ && q.spot === champ.spot) : []; come(early); await g.wait(early.length ? 0.9 : 0.4);
    // silence, and then something moves
    want = 0.12; g.sound.dip(0.01, 0.15); g.hud.prompt(null); aimed = hidden ? champ.spot : null; g.play('roll', { vol: 0.5 }); if (hidden) near(champ.spot!, 0.9, 0.8); else if (was) w.look({ x: champ.u.x * 0.7, y: 7.5, z: 27, lx: champ.u.x * 0.86, ly: 5, lz: 0, fov: 30 }, 0.9); else w.look({ x: champ.hx * 0.8, y: 5, z: 21, lx: champ.hx, ly: 2, lz: 3, fov: 28 }, 0.9);
    await g.wait(hidden ? 1.0 : 0.7); if (hidden) { champ.spot!.want = 0.16; g.play('creak', { vol: 1, rate: 0.6 }); peep = { s: champ.spot!, t: 0 }; await g.wait(0.85); peep = null; } else await g.wait(0.4);
    want = 1; aimed = null; g.sound.dip(1, 0.2); const u = champ.u; let ground = 0;
    if (hidden) { const s = stage = champ.spot!; s.want = 1; s.ov = 14; champ.sc = Math.max(1.6, SC * 1.35); ground = P.room(s.y > 4 ? S.cols : 0).y; send(champ, s.x, ground + 0.04, s.z + 2.6, 0.5, 'show', { from: [s.x, s.y + 0.4, s.z + 0.6], s0: SC * 0.6 }); if (mates.length) come(mates, 0.75); }
    else if (was) { u.mood = 'cheer'; u.punch(0.15); } else { champ.sc = Math.max(1.6, SC * 1.45); send(champ, champ.hx, 0.05, 6.2, 0.6, 'show', { turns: 1 }); }
    g.play('win'); g.play('cheer'); g.play('cymbal', { vol: 0.5 }); g.hit({ x: u.x, y: hidden ? ground + 1 : 1, z: u.z + 1, tall: 2 }, 3, champ.p.c); w.tag(u, champ.p.name, { c: champ.p.c, size: 1.4 }); for (const p of best) g.fx(p, { f: '#ffd34d', m: 'BEST HIDDEN!', sub: starry(champ.stars), s: 'win', v: [60, 40, 60, 40, 160] });
    g.hud.prompt(best.length > 1 ? `${best.map(p => p.name).slice(0, 3).join(' and ')} win!` : `${champ.p.name} wins!`, `${starry(champ.stars)} tonight`); w.bits.confetti(u.x * 0.8, hidden ? ground + 6 : 11, 3, 12); speak('hide.win', { p: champ.p }, 0);
    const ros = rosette('#dd3b30', '1', 0.5); w.set.add(ros); g.during(() => { ros.position.set(u.x + u.w * u.scale * 0.28, u.y + (0.53 + u.h * 0.3) * u.scale, u.z + 0.35); ros.scale.setScalar(Math.min(u.scale * 0.9, 2.3)); return false; });
    S.reg.mood = 'cheer'; S.dot.mood = 'dance'; for (const q of guys) if (q.st === 'stuck' && q !== champ) { q.st = 'bed'; q.t = 0; q.hv = 7; q.hop = 0.1; q.u.spin = 0; }
    if (hidden) { g.play('stretch', { vol: 0.6, rate: 0.7, delay: 0.5 }); w.bits.burst('zed', u.x + 0.8, ground + 3.4, 3, 4, { speed: 1.4, up: 2, gravity: -1, life: 1.6, size: 0.6, colours: ['#cfe0ff'] }); }
    await g.wait(1.2); all(was ? champ.u.x > 0 ? 1 : -1 : 0, 1.1); await g.wait(g.span(0.9, 1.1, 1.4));

    // ================================================================ prizes
    const rest = guys.filter(q => cast.has(q.p) && !best.includes(q.p)), size = (k: number) => low(k);
    const shame = (q: Guy): [number, string] => {
      const l: [number, string][] = [[1 + q.found, q.found ? `Found ${q.found === 1 ? 'once' : q.found === 2 ? 'twice' : size(q.found) + ' times'}. The flowers will never recover` : 'Hid so well that nobody noticed']];
      if (q.crowd > 2) l.push([3 + q.crowd, `Shared one hiding place with ${size(q.crowd - 1)} other${q.crowd > 2 ? 's' : ''}`]); if (q.roof && q.crowd > 3) l.push([4.5 + q.crowd, `Left ${q.crowdIn.replace('in ', '')} over the roof`]);
      if (q.bears) l.push([10, 'Climbed in with a bear. Climbed out faster']); if (q.lamps) l.push([6 + q.lamps * 2, 'Pretended to be a lamp. Nobody believed it']); if (q.flops) l.push([8, 'Opened two doors. Found absolutely nobody']); return l.sort((a, b) => b[0] - a[0])[0]!;
    };
    const sorry = rest.map(q => ({ q, s: shame(q) })).sort((a, b) => b.s[0] - a.s[0] || score(a.q) - score(b.q) || a.q.p.slot - b.q.p.slot)[0]; if (sorry) g.moment(sorry.q.p, 0.1);
    const why = !awake(champ) ? 'Sat perfectly still. For the whole event' : champ.stayed === champ.hides && champ.hides ? `Hid ${champ.hides === 1 ? 'once' : champ.hides === 2 ? 'twice' : size(champ.hides) + ' times'}. Never found` : champ.catches > champ.stayed * 2 && champ.catches > 1 ? `Knocked, and ${size(champ.catches)} came flying out` : `Stayed hidden ${champ.stayed === 1 ? 'once' : champ.stayed === 2 ? 'twice' : size(champ.stayed) + ' times'} out of ${size(champ.hides)}`;
    /* or it would hang about in the replay */ ros.visible = false; g.finish({ order, best: why, worst: sorry ? { p: sorry.q.p, why: sorry.s[1] } : undefined, marks: { of: new Map(guys.map(q => [q.p, q.stars])), say: k => starry(k) } });
  },
};
export default hide;
