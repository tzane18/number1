import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { SAMPLES } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';
import { clamp, damp } from '../../shared/rng';
import type { Game, Round } from '../game';
import { isHouse, type Player } from '../players';
import { makeCutout } from '../world/cutout';
import { cutShape, paint, slab } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { H, Lens, THROUGH, W, type Gadget } from './_whose_lens';
import { away, BAG, Bag, BOX, gallery, PIC, Plate, stage } from './_whose_set';

/**
 * Whose Bit Is This? Somebody's creature hangs in a gilded frame, seen from far too close through something
 * unhelpful. Everybody stands underneath with a paper bag on their head, because otherwise people peek.
 * Guess, and then throw custard at the picture so that nobody else can.
 */
interface Sitter { name: string; label: string; c: string; d: Doodle; p?: Player; judge?: 'R' | 'D' }
type State = 'stand' | 'fly' | 'glass' | 'wash' | 'trap' | 'puff';
/** what happens to people who do not know their own family. A different one for every picture */
type Exit = 'bounce' | 'trap' | 'sneeze' | 'pop';
interface Guest { p: Player; u: Puppet; bag: Bag; x: number; y: number; z: number; st: State; t: number; vy: number; vx: number; vz: number; spin: number; pts: number; eye: number; sc: number; pop: number; right: number; asked: number; wrong: Sitter[]; blamed: Sitter[]; opts: Sitter[]; said: Sitter | null; at: number; cool: number; idle: number; threw: number; glassed: boolean }
interface Blob { o: THREE.Object3D; t: number; from: THREE.Vector3; to: THREE.Vector3; hit: () => void }

/** people nobody has ever met, for families too small to fill a line up */
const STRANGERS: [string, number][] = [['Lance the horse', 0], ['Gary the potato', 1], ['Brenda the cat', 3], ['Clive the fish', 4], ['Pam the house', 5], ['Beans the snake', 7]];
/** and their friends, for evenings that need more faces than usual */
const MORE: [string, number][] = [['Nigel the car', 9], ['Morag the scribble', 6], ['Kevin the stick', 2], ['Doris the triangle', 8]];
const PAPERS = ['#f3a5b5', '#9fd6e8', '#f7cf6b', '#a9dfc4', '#c9b6f2', '#ffb48a'];
const NUMBER = ['Nobody', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const count = (n: number) => NUMBER[n] ?? String(n);
const FULL = 100, LOW = 20, FOOL = 60;
/** who has hung on this wall tonight and what they looked like when they did, and everything else that should not come round too soon */
const tonight = (g: Game) => g.memo('whose.tonight', () => ({ shown: {} as Record<string, number>, used: [] as string[] }));
/** a whole drawing as one number: enough to notice that it has changed */
const print = (d: Doodle) => { const s = JSON.stringify(d); let k = 7; for (let i = 0; i < s.length; i++) k = (Math.imul(k, 31) + s.charCodeAt(i)) >>> 0; return k; };
/** the least used first, in a different order every time */
const fresh = <T extends string>(l: T[], g: Game, tag: string, n = l.length): T[] => { const m = tonight(g), left = l.filter(q => !m.used.includes(tag + q)); if (left.length < n) m.used = m.used.filter(k => !l.some(q => k === tag + q)); const out = [...g.rng.shuffle(left), ...g.rng.shuffle(l.filter(q => !left.includes(q)))].slice(0, n); for (const q of out) if (!m.used.includes(tag + q)) m.used.push(tag + q); return out; };

const HOME = { x: 0, y: 5.2, z: 24, lx: 0, ly: 3.6, lz: 0, fov: 30.5 };
let pic: THREE.Mesh, holes: THREE.InstancedMesh;
let lens: Lens, plate: Plate, reg: Puppet, dot: Puppet, sorry: THREE.Object3D[] = [], waves: THREE.Object3D[] = [];

const whose: Round = {
  id: 'whose', name: 'Whose Bit Is This?', how: 'Guess whose creature this is.', mood: 'wits', thumb: 'pick', min: 2, max: 40, secs: 66, music: 'sneaky', light: 'theatre',
  editions: [
    { id: 'pair', name: 'Two At Once', note: 'Two creatures, one frame. Name either one.' },
    { id: 'shadow', name: 'The Shadow Show', note: 'The lamp has broken. Shadows only.' },
    { id: 'upside', name: 'Hung By A Fool', note: 'Everything is on the wall upside down.' },
  ],
  lines: {
    'whose.title': [{ w: 'R', t: 'Portraits. Seen from slightly too close.' }, { w: 'R', t: 'Everybody has a bag on. For fairness.' }, { w: 'D', t: 'Guess who! And please, guess kindly.' }],
    'whose.look': [{ w: 'R', t: 'Note the brushwork. Then look away.' }, { w: 'D', t: 'Is that a knee? I hope that is a knee.' }, { w: 'R', t: 'A masterpiece. Or an elbow.' }, { w: 'D', t: 'I know that one! I am not allowed to say.' }, { w: 'R', t: 'I have seen this in a dream. A bad one.' }, { w: 'D', t: 'It moved! Paintings do not usually move.' }],
    'whose.last': [{ w: 'R', t: 'Our final piece. It is insured.' }, { w: 'D', t: 'Last one! I am holding my own hand.' }, { w: 'R', t: 'We have saved the worst until last.' }],
    'whose.known': [{ w: 'R', t: 'Unmistakable. It is {p}.' }, { w: 'R', t: '{p} is thrilled to be recognised.' }, { w: 'D', t: 'Look at that little face! So happy!' }, { w: 'R', t: 'One would know that anywhere. {p}.' }],
    'whose.all': [{ w: 'D', t: 'They all knew! That is love, that is.' }, { w: 'R', t: 'Every one of you. How very dull.' }, { w: 'R', t: 'Nobody was fooled, {p}.' }],
    'whose.some': [{ w: 'R', t: 'It was, of course, {p}.' }, { w: 'D', t: 'Some of you need to visit more often.' }, { w: 'R', t: 'Half of you have never looked at {p}.' }, { w: 'D', t: 'Mixed results. Mostly flying ones.' }],
    'whose.nobody': [{ w: 'R', t: 'Nobody recognised {p}.' }, { w: 'D', t: 'Oh no. Somebody fetch a towel.' }, { w: 'R', t: 'Not one of you. That was {p}.' }, { w: 'D', t: 'They live with you! They live with you!' }],
    'whose.judge': [{ w: 'R', t: 'I sat for that portrait. It hurt.' }, { w: 'R', t: 'I am your judge. Look at my face.' }],
    'whose.dot': [{ w: 'D', t: 'It was one of us! I nearly burst!' }],
    'whose.custard': [{ w: 'R', t: 'Who threw that? I will find out.' }, { w: 'R', t: 'This was a clean moustache.' }, { w: 'D', t: 'Custard, Reginald. Just a little.' }],
    'whose.bags': [{ w: 'R', t: 'You may remove the bags.' }, { w: 'D', t: 'Bags off! Oh, there you all are.' }, { w: 'R', t: 'Bags off. I preferred them on.' }],
  },

  set(g) {
    const w = g.world; lens = new Lens(); lens.shadow = g.edition === 'shadow'; pic = gallery(g, lens); if (g.edition === 'upside') pic.rotation.z = Math.PI; if (lens.shadow) w.light('night'); plate = new Plate(g);
    reg = w.extra(REGINALD, '#1d1a26'); dot = w.extra(DOT, '#e5342b');
    for (const [u, s] of [[reg, -1], [dot, 1]] as const) { u.scale = 1.42; u.face = -s; u.place(s * BOX.x, BOX.y + 0.35, BOX.z + 0.35); if (g.edition === 'upside') { u.spin = Math.PI; u.y += 1; } }
    sorry = [-1, 1].map(s => { const o = away(); o.visible = false; return w.add(o, s * BOX.x, BOX.y + 1.62, BOX.z + 0.9); });
    waves = [0, 1, 2].map(i => { const p: number[] = [-19, -4]; for (let k = 0; k <= 76; k++) p.push(-19 + k * 0.5, 0.9 + (k % 4 === 1 ? 0.55 : k % 4 === 2 ? 0.42 : 0)); p.push(19, -4); const o = cutShape(p, 0.12, ['#8fd6f0', '#5cb8e0', '#3f9fd0'][i]!); o.visible = false; return w.add(o, 0, -4, [9, 5.6, 0.4][i]!); });
    const sea = new THREE.Mesh(new THREE.BoxGeometry(38, 4, 9), paint('#5cb8e0')); sea.geometry.translate(0, -1.35, 0); sea.visible = false; waves.push(w.add(sea, 0, -6, 4.4));
    w.look(HOME, 0); w.spread(15);
    w.paint(dt => lens.draw(dt));
    // the guests arrive in their bags behind the curtain
    const n = g.players.length, rows = n > 20 ? 3 : n > 10 ? 2 : 1, per = Math.ceil(n / rows), gap = Math.min(2.7, 15.4 / per), sc = [1.5, 1.22, 1][rows - 1]! * Math.min(1, gap / [1.82, 1.4, 1.15][rows - 1]!), step = [0, 0.95, 0.66][rows - 1]!, front = [6.4, 6.6, 7.2][rows - 1]!;
    for (let r = 1; r < rows; r++) { const z = front - r * 2.1; w.add(slab(22, step * r, 2, '#a92333', { raw: true }), 0, 0, z); w.add(slab(22, 0.12, 0.12, '#f5b52e', { raw: true }), 0, step * r - 0.1, z + 1); }
    // the back row leaves a gap in the middle, so that nobody stands in front of the price
    guests = g.players.map((p, i) => { const r = Math.floor(i / per), inRow = Math.min(per, n - r * per), k = i % per, u = w.puppet(p, BAG), bag = new Bag(p), mid = k - (inRow - 1) / 2, x = rows > 1 && r === rows - 1 ? mid * gap * 0.94 + (mid < 0 ? -1 : 1) * 1.9 : mid * gap + (rows > 1 ? (r % 2 ? 0.25 : -0.25) * gap : 0); u.redraw(bag.cut); u.scale = sc; const q: Guest = { p, u, bag, x, y: r * step, z: front - r * 2.1 + (rows > 1 ? 0 : (i % 2) * 0.35), st: 'stand', t: 0, vy: 0, vx: 0, vz: 0, spin: 0, pts: 0, eye: 0, sc, pop: 0, right: 0, asked: 0, wrong: [], blamed: [], opts: [], said: null, at: 0, cool: 0, idle: 0, threw: 0, glassed: false }; u.place(q.x, q.y, q.z); return q; });
    const ring = new THREE.CircleGeometry(1, 26); ring.rotateX(-Math.PI / 2); holes = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ color: '#1a0c14' }), n); holes.frustumCulled = false; holes.visible = false; w.set.add(holes);
  },

  async play(g) {
    const w = g.world, n = g.players.length, up2 = g.edition === 'upside', STAGE = stage(n, up2), pair = g.edition === 'pair', of = new Map(guests.map(q => [q.p, q])), blobs: Blob[] = [];
    let sitter: Sitter[] | null = null, t0 = 0, T = 8, open = false, giants: Puppet[] = [], late = false, judgeHit = 0, saidCustard = false, double = 1, wash = 0;
    /** seconds for each picture */ const SECS = g.span([6, 5, 5.5], [6.5, 6, 5.5, 5, 5.5], [6.5, 6.5, 6, 6, 5.5, 5.5, 5, 5.5]).map(s => s * g.tough(1.45, 1, 0.78)), TURNS = SECS.length;
    /** how clear the picture is after this part of the time */ const clear = (x: number) => g.tough(0.22 + 0.74 * x ** 0.8, 0.96 * x, 0.96 * x ** 1.4);
    /** custard on the picture: how many at once, and how big */ const MOST = g.tough(3, 5, 7), DOLLOP = g.tough(0.8, 1, 1.25);
    const worth = (t: number) => (FULL - (FULL - LOW) * clamp((t - t0) / (T * 1000))) * double;
    /** what somebody gets for their answer. With a helping hand the clock has only gone two thirds of the way */ const due = (q: Guest) => worth(t0 + (q.at - t0) * g.kind(q.p, 1, 2 / 3));

    // ================================================================ custard
    const lob = (from: THREE.Vector3, to: THREE.Vector3, hit: () => void) => { const o = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), paint('#ffd84f')); o.castShadow = true; w.set.add(o); blobs.push({ o, t: 0, from, to, hit }); g.play('whoosh', { vol: 0.25, rate: 1.4 }); };
    const dirty = (u: Puppet, secs = 0.7) => { u.flashColour.set('#ffd84f'); u.flash = 0.75; g.during((dt, t) => { u.flash = 0.75 * (1 - clamp(t / secs)); return t >= secs; }); };
    /** when each dollop on the picture landed. The painter cleans up in his own time, so he is not asked */ const stuck: number[] = [];
    const fling = (q: Guest) => {
      if (!open || g.now < q.cool || q.st !== 'stand') return; q.cool = g.now + 0.55; q.threw++; q.vy = Math.max(q.vy, 3); q.u.punch(0.25);
      const from = new THREE.Vector3(q.u.x, q.u.y + q.u.tall * 0.9, q.u.z), up = stuck.filter(t => g.now - t < 2.6).length + blobs.length, r = g.rng.next();
      if (up < MOST && r < 0.86) { const x = g.rng.range(0.14, 0.86), y = g.rng.range(0.1, 0.7); lob(from, new THREE.Vector3((x - 0.5) * PIC.w, PIC.y + (0.5 - y) * PIC.h, PIC.z + 0.1), () => { stuck.push(g.now); lens.splat((up2 ? 1 - x : x) * W, (up2 ? 1 - y : y) * H, g.rng.range(78, 108) * q.p.body.heft * DOLLOP); g.play('splat', { vol: 0.5, pan: x - 0.5 }); w.bits.burst('drop', (x - 0.5) * PIC.w, PIC.y + (0.5 - y) * PIC.h, PIC.z + 0.4, 6, { colours: ['#ffd84f', '#f7c93e'], speed: 2.4, size: 0.2 }); }); return; }
      const j = [reg, dot].filter(u => u.visible);
      if (r > 0.9 && j.length && g.now > judgeHit + 2.5) { const u = g.rng.pick(j); judgeHit = g.now; lob(from, new THREE.Vector3(u.x, u.y + 2, u.z + 0.3), () => { g.play('splat'); g.play('gasp', { vol: 0.6 }); dirty(u, 1.4); u.mood = 'flail'; u.punch(-0.35); w.bits.burst('drop', u.x, u.y + 2, u.z + 0.5, 16, { colours: ['#ffd84f', '#fff2b0'], speed: 4, size: 0.28 }); g.later(1, () => { u.mood = 'idle'; }); if (!saidCustard) { saidCustard = true; void g.say('whose.custard').catch(() => {}); } }); return; }
      // butterfingers: it lands on a relative
      const near = guests.filter(o => o !== q && o.st === 'stand').sort((a, b) => Math.abs(a.x - q.x) + Math.abs(a.z - q.z) - Math.abs(b.x - q.x) - Math.abs(b.z - q.z)).slice(0, 4); if (!near.length) return; const v = g.rng.pick(near);
      lob(from, new THREE.Vector3(v.u.x, v.u.y + v.u.tall, v.u.z + 0.2), () => { if (v.st !== 'stand') return; g.play('splat', { vol: 0.4 }); dirty(v.u); v.u.punch(-0.35); v.u.jolt(q.x < v.x ? 0.3 : -0.3); w.bits.burst('drop', v.u.x, v.u.y + v.u.tall, v.u.z + 0.3, 8, { colours: ['#ffd84f', '#fff2b0'], speed: 3, size: 0.22 }); });
    };

    // ================================================================ bodies
    g.during(dt => {
      for (const q of guests) {
        const u = q.u; q.t += dt;
        if (q.st === 'stand') {
          if (u.y > q.y + 0.01 || q.vy > 0) { q.vy -= 26 * dt; u.y += q.vy * dt; if (u.y <= q.y) { if (q.vy < -7) { u.punch(-0.4); g.play('land', { vol: 0.35, pan: u.x / 12 }); w.bits.burst('puff', u.x, q.y + 0.1, u.z + 0.2, n > 14 ? 2 : 4); } u.y = q.y; q.vy = 0; } }
          const air = u.y > q.y + 0.6; u.vy = q.vy; u.vx = u.vz = 0; u.x = q.x; u.z = q.z; u.spin = damp(u.spin, 0, 12, dt);
          if (q.idle < g.now) u.mood = air ? (q.vy < -6 ? 'flail' : 'air') : open && late && !q.said && !sitter?.some(s => s.p === q.p) ? 'brace' : 'idle';
        } else if (q.st === 'fly') { q.vy -= 15 * dt; u.x += q.vx * dt; u.y += q.vy * dt; u.z += q.vz * dt; u.spin += q.spin * dt; u.vx = q.vx; u.vy = q.vy; u.mood = 'flail'; if (u.y < 0 && q.vy < 0) { u.y = 0; if (q.vy < -5) { q.vy *= -0.45; q.vx *= 0.7; q.spin *= 0.6; u.punch(-0.4); w.bits.burst('puff', u.x, 0.2, u.z, 5); g.play('thud', { vol: 0.4, pan: u.x / 12 }); } else { q.vy = 0; q.vx = damp(q.vx, 0, 6, dt); q.vz = damp(q.vz, 0, 6, dt); q.spin = 0; u.mood = 'dizzy'; const lie = Math.round((u.spin - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2; u.spin = damp(u.spin, lie, 10, dt); } } if (Math.abs(u.x) > 15) u.visible = false; }
        else if (q.st === 'trap') {
          // nobody falls until they have looked down
          if (q.t < 0.62) { u.mood = 'run'; u.vx = 9 * (q.x < 0 ? 1 : -1); u.y = q.y + Math.sin(q.t * 40) * 0.05; } else { q.vy -= 34 * dt; u.y += q.vy * dt; u.vx = 0; u.vy = q.vy; u.mood = 'air'; if (u.y < q.y - 5) u.visible = false; }
        } else if (q.st === 'puff') {
          const k = clamp(q.t / 0.7); u.scale = q.sc * (1 + 0.4 * k); u.spin = Math.sin(g.now * 46 + q.x) * 0.07 * k; u.vx = u.vy = u.vz = 0; u.y = q.y + k * 0.25; u.mood = 'float';
          if (q.t > q.pop) { u.scale = q.sc; g.play('bang', { vol: 0.55, rate: 1.1 + q.pop * 0.3, pan: u.x / 12 }); w.bits.burst('paper', u.x, u.y + u.tall * 0.6, u.z + 0.3, n > 14 ? 5 : 11, { colours: ['#d9a873', '#f3c79c', '#fffaf0'], speed: 6, size: 0.36 }); launch(q); q.vy *= 0.85; }
        }
        else if (q.st === 'glass') {
          // straight into the television
          const T1 = 0.55; if (q.t < T1) { const k = q.t / T1; u.x = q.x + (q.vx - q.x) * k; u.y = q.y + (q.vy - q.y) * k + Math.sin(k * Math.PI) * 2.5; u.z = q.z + (q.vz - q.z) * k * k; u.spin += q.spin * dt; u.mood = 'flail'; }
          else if (q.t < 3) { if (u.z !== q.vz || u.mood === 'flail') { u.x = q.vx; u.y = q.vy; u.z = q.vz; u.spin = q.spin > 0 ? 0.22 : -0.22; u.punch(-0.55); u.mood = 'dizzy'; w.shake(0.35); g.play('splat'); g.play('thud', { rate: 0.7 }); g.play('squeak', { delay: 0.5, rate: 0.6, vol: 0.8 }); g.play('slide', { delay: 0.7, vol: 0.5 }); } if (q.t > T1 + 0.42) u.y -= (0.5 + (q.t - T1) * 1.5) * dt; } else u.visible = false;
        } else { u.mood = 'float'; u.x += q.vx * dt; q.vx *= 1 + 0.9 * dt; u.y = wash * 1.75 - 0.85 + Math.sin(g.now * 5 + q.x) * 0.16; u.spin = Math.sin(g.now * 3 + q.x) * 0.35; if (Math.abs(u.x) > 15) u.visible = false; }
      }
      for (const b of [...blobs]) { b.t += dt / 0.42; const k = Math.min(1, b.t); b.o.position.lerpVectors(b.from, b.to, k); b.o.position.y += Math.sin(k * Math.PI) * 1.5; b.o.scale.set(1, 1 + 0.3 * Math.sin(b.t * 20), 1); if (k >= 1) { blobs.splice(blobs.indexOf(b), 1); b.o.removeFromParent(); (b.o as THREE.Mesh).geometry.dispose(); b.hit(); } }
      holes.visible = guests.some(q => q.st === 'trap'); if (holes.visible) { guests.forEach((q, i) => { const k = q.st === 'trap' ? clamp(q.t * 7) * (1 - clamp((q.t - 1.5) * 5)) * q.sc * 0.78 : 0; M.makeScale(Math.max(k, 1e-4), 1, Math.max(k * 0.8, 1e-4)); M.setPosition(q.x, q.y + 0.13, q.z + 0.1); holes.setMatrixAt(i, M); }); holes.instanceMatrix.needsUpdate = true; }
      waves.forEach((o, i) => { o.visible = wash > 0.01; o.position.y = -1.7 + wash * 2.3 + Math.sin(g.now * 4 + i * 2) * 0.14; o.position.x = ((g.now * (i % 2 ? -3.2 : 3.8)) % 2); });
    });
    const home = () => { guests.forEach((q, i) => { w.untag(q.u); if (q.st === 'stand' && q.u.visible) return; q.st = 'stand'; q.u.visible = true; q.u.scale = q.sc; q.u.place(q.x, 8.5 + (i % 7) * 0.6, q.z); q.vy = -13; q.u.spin = 0; q.idle = 0; q.u.mood = 'flail'; }); };
    const launch = (q: Guest) => { q.st = 'fly'; q.t = 0; const s = q.x < 0 ? -1 : 1, v = 1 / q.p.body.heft; q.vy = g.rng.range(9.5, 14) * v; q.vx = (s * g.rng.range(1.5, 5) + g.rng.range(-2.5, 2.5)) * v; q.vz = g.rng.range(0.4, 2.2); q.spin = g.rng.range(5, 11) * (g.rng.chance(0.5) ? 1 : -1); q.u.punch(0.4); g.moment(q.p, q.wrong.length); };

    // ================================================================ phones
    g.onInput = (p, i) => {
      const q = of.get(p); if (!q || !sitter || !open) return;
      if (p.pad?.k === 'pick' && !q.said && p.choice >= 0) {
        const t = i.t ?? g.ms; if (t > t0 + T * 1000 + 60) return;
        q.said = q.opts[p.choice] ?? null; q.at = t; if (!q.said) return; q.vy = 5.5; q.u.punch(0.3); g.play('pop', { vol: 0.6, rate: 0.9 + (p.slot % 7) * 0.05 }); const s = q.said, was = sitter;
        g.later(0.35, () => { if (open && sitter === was) g.pad(p, { k: 'btn', mode: 'tap', label: 'THROW CUSTARD!', sub: 'Hide it from the slow ones', note: `You said ${s.name}`, tone: '#ffc61a' }); });
      } else if (p.pad?.k === 'btn' && p.taps > 0) { p.taps = 0; fling(q); }
    };
    g.botPlay = (p, dt, send) => {
      const b = p.bot!, q = of.get(p); if (!q || !sitter || !p.pad) return true;
      if (b.plan !== p.padId) { b.plan = p.padId; b.t = p.pad.k === 'pick' ? (g.rng.chance(0.05) ? 99 : T * clamp(g.rng.range(0.18, 0.75) + (1 - b.speed) * 0.3 - b.nerve * 0.12, 0.12, 0.97)) : g.rng.range(0.5, 2.5); }
      b.t -= dt; if (b.t > 0 || !open) return true;
      if (p.pad.k === 'pick') { if (q.said) return true; const k = clamp((g.now * 1000 - t0) / (T * 1000)), sure = b.skill * 0.5 + k * 0.28, yes = q.opts.findIndex(o => sitter!.includes(o)); send({ i: g.rng.chance(sure) ? yes : g.rng.int(0, q.opts.length - 1), t: g.now * 1000 }); b.t = 99; }
      else if (p.pad.k === 'btn') { send({ n: 1, t: g.ms }); b.t = g.rng.range(0.9, 3.2); }
      return true;
    };

    // ================================================================ tonight's exhibition
    const face = (p: Player): Doodle => p.look ?? p.d ?? SAMPLES[2]!, all: Sitter[] = g.players.map(p => ({ name: p.name, label: p.name, c: p.c, d: face(p), p }));
    // people who have not hung here tonight come first, then people who have changed since
    const album = tonight(g).shown, news = new Map(g.players.map(p => { const was = album[p.pid + p.name]; return [p, was === undefined ? 0 : was !== print(face(p)) ? 1 : 2]; })), seen = (p: Player) => news.get(p)!;
    // a family of four would soon run out of faces, so there the creatures of the house sit for their portraits as well, after everybody who is real
    const real = new Set(g.cast), few = g.people.length < 5, /** on their own and short of time: then nobody wants to look at themselves */ bored = g.length < 0 && g.people.length === 1 ? g.people[0] : null, people = g.rng.shuffle(all.filter(s => s.p!.d && s.p !== bored && (few || g.people.includes(s.p!)))).sort((a, b) => Number(b.p!.on || !!b.p!.bot) - Number(a.p!.on || !!a.p!.bot) || Number(isHouse(a.p!)) - Number(isHouse(b.p!)) || seen(a.p!) - seen(b.p!) || a.p!.spot - b.p!.spot);
    const crowd = g.length > 0 || g.level > 0 ? [...STRANGERS, ...MORE] : STRANGERS, names = fresh(crowd.map(([s]) => s).filter(s => !g.players.some(p => p.bot?.npc && s.startsWith(p.name.split(' ').pop()!))), g, 'odd'), odd: Sitter[] = names.map(s => ({ name: s, label: s, c: '#8b5a34', d: SAMPLES[crowd.find(q => q[0] === s)![1]]! }));
    const R: Sitter = { name: 'Sir Reginald', label: 'Sir Reginald', c: '#f5b52e', d: REGINALD, judge: 'R' }, D: Sitter = { name: 'Dot', label: 'Dot', c: '#f3a5b5', d: DOT, judge: 'D' }, judge = fresh(['R', 'D'], g, 'judge', 1)[0] === 'R' ? R : D;
    const stars = people.slice(0, TURNS), guestsOfHonour = [...(stars.length < TURNS || (g.edition === '' && g.length >= 0) || g.rng.chance(0.55) ? [judge] : []), ...odd];
    if (!pair && stars.length === TURNS && guestsOfHonour[0] === judge) stars.pop();
    const list: Sitter[][] = stars.map(s => [s]); let fill = 0; while (list.length < TURNS) list.splice(Math.min(list.length, g.rng.int(1, Math.max(1, list.length - 1))), 0, [guestsOfHonour[fill++ % guestsOfHonour.length]!]);
    if (pair) { const rest = [...people.slice(TURNS), ...g.rng.shuffle([R, D]), ...odd].filter(s => !list.some(l => l[0] === s)).slice(0, TURNS), long = g.length > 0, mates = long ? g.rng.shuffle(rest) : rest; for (const [i, l] of (long ? list : g.rng.shuffle([...list])).entries()) l.push(mates[i % mates.length]!); } // a small family may run out of faces on a long evening: then a stranger comes back, as late as possible and next to somebody else
    for (const s of list.flat()) if (s.p) album[s.p.pid + s.p.name] = print(s.d);
    // the first one is easy to understand, the last one is worth waiting for, and nothing in between is where it was last time
    const first = fresh<Gadget>(['monocle', 'keyhole'], g, 'one', 1)[0]!, final = fresh<Gadget>(['blender', 'tiles', 'knit'], g, 'end', 1)[0]!, mid = fresh((['sausages', 'cheese', 'custard', 'keyhole', 'monocle', 'tiles', 'knit', 'blender'] as Gadget[]).filter(q => q !== first && q !== final), g, 'mid', TURNS - 2), gadgets: Gadget[] = [first, ...mid, final], papers = g.rng.shuffle(PAPERS), exits = fresh<Exit>(['trap', 'sneeze', 'pop', 'bounce'], g, 'exit'), chatty = g.rng.shuffle(SECS.slice(1).map((_, i) => i)).slice(0, (TURNS - 1) >> 1); let weepy = g.rng.chance(0.5) || up2;
    /** the same line up for everybody, minus yourself */
    const options = (who: Sitter[], turn: number) => {
      const want = g.tough(pair ? 5 : 4, pair ? 6 : clamp(n + 1, 4, 6), 8), others = n < 7 ? g.tough(n < 4 ? 2 : 1, 2, 3) : g.tough(1, 1, 2), from = turn % (g.length > 0 ? Math.max(3, odd.length - 2) : 3);
      const extra = [who.includes(R) ? D : who.includes(D) ? R : turn % 2 ? R : D, ...(n < 7 || g.level > 0 ? odd.filter(o => !who.includes(o)).slice(from, from + 2) : [])].slice(0, others);
      const pool = g.rng.shuffle(all.filter(q => !who.some(s => s.p && s.p === q.p))), key = new Map<string, number>();
      for (const q of guests) { const most = g.kind(q.p, want, Math.max(4, want - 1)), l = [...who, ...pool.filter(o => o.p !== q.p).slice(0, Math.max(0, most - who.length - extra.length)), ...extra].slice(0, most); for (const o of l) if (!key.has(o.name)) key.set(o.name, g.rng.next()); q.opts = l.sort((a, b) => key.get(a.name)! - key.get(b.name)!); }
    };
    const room = (dark: boolean) => { w.light(dark ? 'night' : 'theatre'); w.spread(15); };
    /** somebody bangs on the back of the picture */
    const knock = (k: number) => { lens.crack = k; lens.bulge = 1; g.play('thud', { rate: 0.6 + k * 0.08 }); g.play('crack', { vol: 0.5 }); w.shake(0.14 + k * 0.05); w.bits.burst('puff', 0, PIC.y, PIC.z + 0.4, 4 + k * 2, { speed: 3 }); for (const q of guests) if (q.st === 'stand' && q.u.y <= q.y) { q.vy = 2.2 + k * 0.6; q.u.y += 0.02; } g.fx(g.players, { v: [30 + k * 15] }); };

    w.look({ y: 5.6, z: 21.5, ly: 4.6 }, 0); w.look(HOME, 1.4);
    if (n > 10) for (const q of guests) w.tag(q.u, q.p.name, { c: q.p.c, secs: 2.6, size: 0.62 });
    for (let turn = 0; turn < list.length; turn++) {
      const who = list[turn]!, s = who[0]!, last = turn === list.length - 1, gad = gadgets[turn]!, name = who.map(q => (pair ? q.name.split(' the ')[0]! : q.name)).join(' and '), owners = who.flatMap(q => (q.p ? [q.p] : [])), judged = who.some(q => q.judge); T = SECS[turn]!; double = last ? 2 : 1;
      // ---------------------------------------------------------- hang it
      lens.shut = 1; lens.hang(s.d, gad, papers[turn % papers.length]!, g.rng, who[1]?.d); lens.k = clear(0); stuck.length = 0; options(who, turn); for (const q of guests) { q.said = null; }
      sorry.forEach((o, i) => { const u = i ? dot : reg, gone = who.includes(i ? D : R); if (gone && u.visible) w.bits.burst('puff', u.x, u.y + 1.5, u.z + 0.5, 6); u.visible = !gone; o.visible = gone; }); reg.mood = dot.mood = 'idle';
      home(); if (lens.shadow) room(true); if (last) { g.sound.hurry(1.15); g.play('bell'); void g.say('whose.last').catch(() => {}); } else if (chatty.includes(turn)) void g.say('whose.look').catch(() => {});
      g.hud.prompt(last ? 'Last one! Double points!' : turn === 0 ? (pair ? 'Two at once! Name either one.' : 'Whose creature is this?') : `Whose is this, ${THROUGH[gad]}?`, undefined, true); plate.set(`Worth ${FULL * double}`, last);
      g.play('curtain', { vol: 0.6 }); await g.loop((_, t) => { lens.shut = 1 - clamp(t / 0.55); return t >= 0.55; });

      // ---------------------------------------------------------- guess
      sitter = who; t0 = g.now * 1000; open = true; late = false; const end = t0 + T * 1000, mine = (p: Player) => owners.includes(p);
      g.pads(p => (mine(p) ? { k: 'btn', mode: 'tap', label: 'THROW CUSTARD!', sub: 'It is YOU. Look innocent.', note: 'Every wrong guess pays you', tone: '#ffc61a' } : { k: 'pick', ask: 'Whose creature is this?', opts: of.get(p)!.opts.map(o => ({ t: o.label, c: o.c, d: o.d })), pics: t0 + T * g.tough(100, 400, 750) * g.kind(p, 1, 0.7), cols: of.get(p)!.opts.length > 5 ? 2 : 1, change: false, end })); // the drawings come later, for everybody who cannot read: by then the quick ones have the points
      const guessing = guests.filter(q => !mine(q.p)); g.fx(guessing.map(q => q.p), { v: [30] }); for (const o of owners) g.fx(o, { m: 'It is YOU!', sub: 'Look innocent.', v: [30, 60, 30, 60, 30], ms: 1200 }); g.hud.timer(g.now + T);
      let step = 0; const quickest = 2.2; let allIn = 0;
      await g.loop((dt, t) => {
        lens.k = clear(clamp(t / T)); if (lens.step !== step) { step = lens.step; g.play(({ keyhole: 'creak', monocle: 'ding', sausages: 'slide', cheese: 'munch', tiles: 'paper', custard: 'bubble', blender: 'rattle', knit: 'tick', portrait: 'ding' } as const)[gad], { vol: 0.5 }); if (gad === 'blender') w.shake(0.12); }
        plate.set(`Worth ${Math.round(worth(g.ms) / (5 * double)) * 5 * double}`, last); late = t > T - 2.2;
        const awake = guessing.filter(q => (q.p.bot || q.p.on) && !q.p.asleep); if (awake.length && awake.every(q => q.said) && t > quickest) allIn += dt; return t >= T || allIn > 0.7;
      });
      g.hud.timer(null);
      // slow connections get their say; nobody else notices, the drums are rolling
      const votes = () => { const m = new Map<Sitter, number>(); for (const q of guessing) if (q.said) m.set(q.said, (m.get(q.said) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
      if (allIn <= 0.7) { const till = g.now + (guessing.some(q => !q.said && !q.p.bot && q.p.on && !q.p.asleep) ? 0.55 : 0.36); await g.loop(() => g.now >= till); } open = false;
      const [top] = votes(); g.hud.prompt((top ? (top[1] * 2 >= guessing.length && guessing.length > 2 ? `Most of you say ${top[0].name}` : top[1] > 1 ? `${count(top[1])} of you say ${top[0].name}` : 'Nobody can agree') : 'Nobody has a clue').replace(/ /g, '\u00a0'), undefined, true); g.rest('It is...', g.players);
      if (n <= 14) for (const q of guessing) if (q.said) w.tag(q.u, q.said.name, { c: q.said.c, secs: last ? 2.7 : 1.7, size: 0.86 });

      // ---------------------------------------------------------- it wants to come out
      lens.k = gad === 'tiles' ? 1 : Math.max(lens.k, 0.9); g.sound.dip(0.12, 0.2); g.play('roll', { vol: 0.9 }); w.look({ y: 5.4, z: last ? 18 : 21, ly: last ? 5 : 4.4 }, last ? 1.9 : 0.9); if (last) room(true);
      await g.wait(0.4); knock(1); if (last) { await g.wait(0.55); knock(2); await g.wait(0.42); knock(3); } await g.wait(0.3);
      // and then nothing at all
      g.sound.dip(0.02, 0.05); if (last) g.hud.prompt(null); await g.wait(last ? 0.75 : 0.25);

      // ---------------------------------------------------------- out it comes
      const right = guessing.filter(q => q.said && who.includes(q.said)).sort((a, b) => a.at - b.at), wrong = guessing.filter(q => !right.includes(q)), sad = !right.length, share = guessing.length ? wrong.length / guessing.length : 0;
      for (const q of guessing) { q.asked++; if (right.includes(q)) { q.right++; q.pts += due(q); q.eye += due(q) / double; q.bag.star(TURNS); } else if (q.said) { q.wrong.push(s); q.blamed.push(q.said); } if (!q.said) { if (!q.p.bot && !q.p.touched) q.p.asleep = true; } }
      for (const o of owners) { const q = of.get(o)!; q.pts += FOOL * share * double; o.spot++; w.bits.burst('puff', q.u.x, q.u.y + 1, q.u.z + 0.2, 12); q.u.visible = false; }
      room(false); lens.torn = true; lens.splats = []; g.play('crash'); g.play('paper'); if (last) g.play('cymbal'); w.shake(last ? 0.6 : 0.35); w.punch(last ? 2 : 1);
      for (let i = 0; i < 5; i++) w.bits.burst('paper', (i - 2) * 1.4, PIC.y, PIC.z + 0.4, 12, { colours: [lens.back, '#fffaf0', lens.back], speed: 6, size: 0.42, dz: 0.7, life: 2.2, floor: 0.08 });
      const bigs = who.map((q, i) => { const b = w.extra(q.d, q.c, 512); b.scale = 0.8; b.place(0, PIC.y - 1.5, PIC.z + 0.2); b.mood = 'air'; b.spin = up2 ? Math.PI : 0; return { b, s: q, x: who.length > 1 ? (i ? 2.75 : -2.75) : 0, full: clamp((n > 10 ? 4.9 : 5.4) / (b.tall / b.scale), 1.7, 2.9) * (who.length > 1 ? 0.8 : 1) }; }), big = bigs[0]!; giants = bigs.map(q => q.b);
      /** where the feet go so that the lowest part of a creature touches the stage, whichever way up it is */
      const sole = (q: { b: Puppet; full: number }) => { if (!up2) return STAGE; const leg = q.b.legLen * 0.86; return STAGE - q.full * (2 * (leg + q.b.h * 0.42) - q.b.h - leg); };
      // the last one says hello to the camera on its way down
      const air = last ? 1.15 : 0.5, near = last ? 7.6 : 0;
      await g.loop((_, t) => { const k = clamp(t / air), z = Math.sin(Math.min(1, k * (last ? 1.12 : 1)) * Math.PI) ** 0.7 * near; for (const q of bigs) { const grow = clamp(t / (last ? 0.4 : 0.5)); q.b.scale = 0.8 + (q.full - 0.8) * grow; q.b.x = q.x * grow; q.b.y = (PIC.y - 1.5) * (1 - k) + sole(q) * k + Math.sin(k * Math.PI) * (last ? 0.7 : 2); q.b.z = PIC.z + 0.2 + k * 1.75 + z; q.b.vy = k < 0.5 ? 8 : -8; } return k >= 1; });
      for (const q of bigs) q.b.punch(-0.5); g.hit({ x: big.x, y: STAGE, z: -1.6, tall: 1 }, last ? 3 : 2, s.c); g.play('thud', { rate: 0.7 }); g.sound.dip(1, 0.3); w.look({ ...HOME, z: last ? 19.5 : 21.5, ly: 4.3 }, 0.35);
      const errs = new Map<Sitter, number>(); for (const q of wrong) if (q.said) errs.set(q.said, (errs.get(q.said) ?? 0) + 1);
      const silly = [...errs].sort((a, b) => b[1] - a[1] || Number(!b[0].p) - Number(!a[0].p))[0];
      const sub = sad ? 'Nobody knew.' : !wrong.length ? 'Everybody knew!' : silly ? (silly[1] > 1 ? `${count(silly[1])} of you said ${silly[0].name}` : `${wrong.find(q => q.said === silly[0])!.p.name} said ${silly[0].name}`) : undefined;
      // first the name, then, when that has sunk in, who has embarrassed themselves
      const card = (t: string) => g.hud.prompt(t.replace(/ /g, '\u00a0'), undefined, true); card(`It is ${name}!`); if (sub) g.later(1.15, () => { if (sitter === who) card(sub); });
      for (const q of bigs) w.tag(q.b, q.s.name, { c: q.s.c, secs: 4, size: 1.25 });
      right.forEach((q, i) => { q.idle = g.now + 3; q.u.mood = 'cheer'; if (i < 3 || n <= 14) w.tag(q.u, n > 14 ? `${q.p.name} +${Math.round(due(q))}` : `+${Math.round(due(q))}`, { c: '#23994a', secs: 2, size: 0.9 }); g.sound.ladder(i, 0.35); });
      // ---- phones
      const place = (q: Guest) => 1 + guests.filter(o => o.pts > q.pts + 0.5).length;
      for (const q of guests) {
        const p = q.p, now = `You are number ${place(q)} of ${n}`;
        if (mine(p)) { g.fx(p, { m: `+${Math.round(FOOL * share * double)}`, sub: sad ? 'Fooled everybody' : wrong.length ? `Fooled ${count(wrong.length).toLowerCase()}` : 'Fooled nobody', f: '#ffc61a', v: [40, 30, 90], s: 'win', ms: 1600 }); g.pad(p, { k: 'wait', msg: 'That is you!', sub: now, up: true }); }
        else if (right.includes(q)) { g.fx(p, { m: `+${Math.round(due(q))}`, sub: right[0] === q ? 'First to know!' : 'You knew!', f: '#23994a', v: [30, 30, 30], s: 'chime', ms: 1400 }); g.pad(p, { k: 'wait', msg: `Yes! ${q.said!.name}!`, sub: now, up: true }); }
        else { g.fx(p, { m: q.said ? 'WRONG!' : 'TOO SLOW!', sub: `That was ${name}`, f: '#d8392f', v: [140], s: 'hurt', ms: 1400 }); g.pad(p, { k: 'wait', msg: `It was ${name}`, sub: now, up: true }); }
      }

      if (judged && !owners.length) void g.say(who.includes(R) ? 'whose.judge' : 'whose.dot').catch(() => {}); else if (owners[0]) void g.say(sad ? 'whose.nobody' : !wrong.length ? 'whose.all' : right.length * 2 >= guessing.length ? 'whose.known' : 'whose.some', { p: owners[0] }).catch(() => {});
      reg.mood = sad ? 'sad' : 'cheer'; dot.mood = sad ? 'sad' : 'dance';
      const hop = (t: number, high = 0.7) => { for (const [i, q] of bigs.entries()) q.b.y = sole(q) + (t < 1.9 ? Math.sin(((t * 1.6 + i * 0.5) % 1) * Math.PI) * high : 0); };
      if (sad && owners.length && wrong.length) {
        // heartbreak: a silence, a lip, and then either the plumbing goes or the legs do
        for (const q of bigs) q.b.mood = 'sad'; g.play('aww'); await g.wait(0.75); g.play('gasp', { rate: 0.7 }); for (const q of bigs) q.b.punch(-0.2); const wet = weepy; weepy = !weepy || up2;
        if (wet) {
          let drip = 0; g.play('splash'); g.play('bubble', { delay: 0.4 }); const at = { x: 0, y: 0, z: 0 };
          for (const q of guests) if (q.u.visible) g.later(0.45 + g.rng.range(0, 0.25), () => { if (q.st !== 'stand') return; q.st = 'wash'; q.vx = (q.x < 0 ? -1 : 1) * g.rng.range(1.6, 3.2); g.moment(q.p, q.wrong.length); });
          await g.loop((dt, t) => { wash = t < 1.7 ? damp(wash, 1, 3.4, dt) : damp(wash, 0, 4, dt); drip -= dt; for (const q of bigs) q.b.punch(Math.sin(t * 30) * 0.02); if (drip < 0 && t < 1.7) { drip = 0.05; for (const { b } of bigs) for (const e of b.cut.eyes.length ? b.cut.eyes : [{ x: 0.5, y: 0.7, r: 0.1 }]) { b.toWorld((e.x - 0.5) * b.w, b.legLen * 0.86 + e.y * b.h, 0.2, at); w.bits.burst('drop', at.x, at.y, at.z + 0.3, 3, { colours: ['#8fd6f0', '#5cb8e0', '#ffffff'], speed: 4, up: 5, size: 0.34, dx: e.x < 0.5 ? -0.8 : 0.8 }); } } return t > 2.4; }); wash = 0;
        } else {
          // it faints, all of it at once, and the floor does the rest
          let down = false; const lean = g.rng.chance(0.5) ? 1 : -1; g.play('creak', { rate: 0.6 }); g.play('slide', { rate: 0.6 });
          await g.loop((_, t) => { const k = clamp((t - 0.25) / 0.6) ** 3; for (const { b, full } of bigs) { b.mood = 'freeze'; b.spin = -lean * (Math.min(t, 0.25) * 0.25 + k * 1.5); b.y = STAGE + k * full * (b.w * 0.42 - b.legLen * 0.86 - b.h * 0.42); } if (k >= 1 && !down) { down = true; g.play('thud', { rate: 0.5 }); g.play('crash', { vol: 0.6 }); w.shake(0.6); w.bits.burst('puff', 0, STAGE + 0.3, 0, 22, { speed: 7, size: 0.5 }); for (const { b } of bigs) { b.punch(-0.4); b.mood = 'dizzy'; } for (const q of guests) if (q.u.visible) launch(q); g.play('boing'); } return t > 2.7; });
        }
      } else {
        for (const q of bigs) q.b.mood = q.s.judge ? 'brace' : 'cheer'; if (!sad) g.play(right.length * 2 >= guessing.length ? 'cheer' : 'ooh', { vol: 0.8 }); if (last) w.bits.confetti(0, 9, 3);
        const how: Exit = last ? 'bounce' : exits[turn % exits.length]!; w.look(HOME, 0.6);
        if (how === 'trap' && wrong.length) { g.play('creak'); g.play('gasp', { delay: 0.15 }); for (const q of wrong) { q.st = 'trap'; q.t = -g.rng.range(0, 0.18); q.vy = 0; } g.later(0.62, () => { g.play('slide', { rate: 0.8 }); g.play('whoosh', { rate: 0.7 }); g.play('crash', { vol: 0.4, delay: 0.75 }); for (const q of wrong) g.moment(q.p, q.wrong.length); }); }
        else if (how === 'pop' && wrong.length) { g.play('inflate'); g.play('stretch', { delay: 0.3 }); [...wrong].sort((a, b) => a.x - b.x).forEach((q, i, l) => { q.st = 'puff'; q.t = 0; q.pop = 0.72 + (i / l.length) * 0.7; }); }
        else if (how === 'sneeze' && wrong.length) {
          for (const q of bigs) q.b.punch(0.4); g.play('inflate', { rate: 0.8 }); g.play('gasp'); for (const q of guests) q.u.jolt(q.x < 0 ? 0.3 : -0.3); await g.loop((_, t) => { hop(0); for (const q of bigs) q.b.jolt(-0.02); return t > 0.6; });
          for (const q of bigs) { q.b.punch(-0.6); w.bits.burst('puff', q.b.x, STAGE + 3, 0.6, 22, { speed: 9, size: 0.55 }); } g.play('deflate', { rate: 1.6 }); g.play('wind', { vol: 0.8 }); g.play('splash', { vol: 0.4 }); w.shake(0.5);
          for (const q of wrong) { launch(q); const s = q.x < 0 ? -1 : 1; q.vx = (s * g.rng.range(8, 13)) / q.p.body.heft; q.vy *= 0.55; q.vz = g.rng.range(1, 5); q.spin = -s * g.rng.range(9, 15); } for (const q of right) q.u.jolt(q.x < 0 ? -0.4 : 0.4);
        } else {
          // the floor bounces: those who did not know leave by air, and one of them finds the television
          const star = g.rng.shuffle(wrong.filter(q => q.said)).sort((a, b) => Number(a.glassed) - Number(b.glassed) || Number(isHouse(a.p)) - Number(isHouse(b.p)) || b.wrong.length - a.wrong.length)[0];
          for (const q of wrong) if (q !== star) launch(q); if (wrong.length) { g.play('boing'); g.play('whoosh'); }
          if (star) { await g.wait(0.25); star.glassed = true; star.st = 'glass'; star.t = 0; star.spin = g.rng.chance(0.5) ? 13 : -13; star.vx = (star.x < 0 ? -1 : 1) * g.rng.range(1.7, 2.2); star.vz = 16.2 - (star.sc - 1) * 2.4; star.vy = 4.9 - star.u.tall * 0.5; g.play('whoosh', { rate: 0.7 }); g.moment(star.p, star.wrong.length + 1); g.later(0.6, () => { w.tag(star.u, star.p.name, { c: star.p.c, secs: 1.2 }); star.p.spot++; }); }
        }
        await g.loop((_, t) => { hop(t); return t > (how === 'pop' ? 2.3 : last ? 2.5 : how === 'sneeze' ? 1.5 : 1.95); });
      }
      // ---------------------------------------------------------- and off again: only out of sight, because a replay may want them back
      if (!last) { g.play('pop'); for (const b of giants) { w.bits.burst('puff', b.x, b.y + 2, b.z + 0.4, 16, { speed: 5, size: 0.5 }); w.untag(b); b.visible = false; } giants = []; sitter = null; w.look(HOME, 0.5); }
      g.hud.prompt(null);
    }

    // ================================================================ bags off
    for (const b of giants) { w.bits.burst('puff', b.x, 3, -1.4, 16, { speed: 5, size: 0.5 }); w.untag(b); b.visible = false; }
    sitter = null; lens.shut = 1; lens.torn = false; plate.set('The best eye', true); w.look(HOME, 0.6); home(); g.pads({ k: 'btn', mode: 'tap', label: 'JUMP!', sub: 'Bags off! Let us see you', tone: '#ffc61a' });
    // nothing left to guess, so the thumb gets the bow: everybody can hop until the prizes
    g.onInput = p => { const q = of.get(p); if (!q || p.pad?.k !== 'btn' || p.taps <= 0) return; p.taps = 0; if (q.st === 'stand' && q.u.y <= q.y + 0.01) { q.vy = 6; q.u.punch(0.3); g.play('pop', { vol: 0.3, rate: 0.9 + (p.slot % 7) * 0.05 }); } };
    await g.wait(0.7); void g.say('whose.bags').catch(() => {});
    let next = 0; const line = [...guests].sort((a, b) => a.x - b.x); await g.loop((_, t) => { while (next < line.length && t > (next / line.length) * 0.8) { const q = line[next]!; q.u.redraw(makeCutout(face(q.p), 256)); q.vy = 5; q.u.punch(0.35); w.bits.burst('paper', q.u.x, q.u.y + 1.6, q.u.z + 0.3, 5, { colours: ['#f3c79c', '#d9a873'], speed: 4 }); g.play('paper', { vol: 0.5, rate: 0.9 + next * 0.02 }); next++; } return next >= line.length && t > 1; });
    // the best eye gets the frame. House contestants never do
    const order = g.rank(p => of.get(p)!.pts, g.players, 0.5), best = order.map(l => l.filter(p => real.has(p))).find(l => l.length)!, champ = of.get(best[0]!)!;
    lens.shadow = false; lens.hang(face(champ.p), 'portrait', '#ffd34d', g.rng); lens.k = 1; room(true); w.look({ y: 5.3, z: 21, ly: 4.6 }, 1); await g.hush(0.9); g.sound.dip(0.02, 0.05); await g.wait(0.4); g.sound.dip(1, 0.3); room(false);
    const side = champ.x > 0 ? 1 : -1; champ.idle = g.now + 9; champ.u.mood = 'cheer'; champ.z = 8.6; champ.y = 0; champ.x = side * 3.3; champ.vy = 9; champ.u.scale = 1.85; w.look({ x: side * 0.8, y: 5, z: 21.5, lx: side * 0.5, ly: 4, lz: 0 }, 0.6); g.hit({ x: champ.x, y: 1, z: 8.6, tall: 2 }, 3, champ.p.c); g.play('win'); g.play('cheer'); w.bits.confetti(0, 9, 3); w.tag(champ.u, champ.p.name, { c: champ.p.c, size: 1.4 }); g.hud.prompt(`${champ.p.name} has the best eye!`, undefined, true);
    for (const q of guests) if (q !== champ) { q.idle = g.now + 9; q.u.mood = 'cheer'; } reg.mood = 'cheer'; dot.mood = 'dance'; await g.loop((_, t) => { lens.shut = 1 - clamp(t / 0.35); return t > g.span(1.7, 2.1, 2.1); }); w.untag(champ.u);

    const losers = guests.filter(q => real.has(q.p) && !best.includes(q.p)), bad = losers.filter(q => q.wrong.length).sort((a, b) => b.wrong.length - a.wrong.length || Number(b.glassed) - Number(a.glassed) || a.pts - b.pts)[0] ?? [...losers].sort((a, b) => a.pts - b.pts)[0];
    const low = (k: number) => count(k).toLowerCase();
    const why = (q: Guest) => {
      const m = q.wrong.length; if (!m && q.threw > 2) return `Threw ${low(q.threw)} custards at fine art`; if (!m) return 'Stood in a gallery with a bag on';
      const fix = q.blamed.map(b => ({ b, k: q.blamed.filter(o => o === b).length })).sort((a, b) => b.k - a.k)[0]!;
      if (fix.k > 1 && !q.wrong.includes(fix.b)) return `Blamed ${fix.b.name} ${fix.k === 2 ? 'twice' : low(fix.k) + ' times'}. It was never ${fix.b.name}`;
      if (m >= g.span(3, 4, 5)) return `Wrong about ${low(m)} faces out of ${low(q.asked)}`;
      const i = Math.max(0, q.blamed.findIndex(b => !b.p)); return `Looked at ${q.wrong[i]!.name}. Saw ${q.blamed[i]!.name}`;
    };
    g.finish({ order, best: champ.right ? `Recognised ${low(champ.right)} out of ${low(champ.asked)} creatures` : 'Too mysterious to be recognised', worst: bad ? { p: bad.p, why: why(bad) } : undefined, marks: { of: new Map(guests.filter(q => q.asked && q.right).map(q => [q.p, q.eye / q.asked])), say: k => `an eye worth ${Math.round(k)} out of 100` } });
  },
};
const M = new THREE.Matrix4();
let guests: Guest[] = [];
export default whose;
