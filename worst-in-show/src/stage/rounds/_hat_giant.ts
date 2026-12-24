import * as THREE from 'three';
import { Pen } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';
import { clamp, damp, lerp } from '../../shared/rng';
import type { Puppet } from '../world/puppet';
import type { World } from '../world/world';
import { corrugated, paint, TINT, type Prop } from '../world/kit';

/**
 * Sir Reginald, sixty metres tall. The body is one enormous doodle, and everything that has to move is a piece of its own:
 * eyes, eyebrows, moustache, monocle, buttons, two arms, two shoes and above all the hat, which is a real bowl.
 */

const flat = (d: Doodle, c: number, w: number, f: number, p: number[]) => { d.s.push({ c, w, p, f }); };
function bodyDoodle(): Doodle {
  const d: Doodle = { s: [], e: [] };
  // a pear in a tailcoat
  flat(d, 0, 13, 10, [500, 40, 330, 62, 205, 160, 160, 300, 130, 440, 62, 590, 52, 740, 130, 880, 300, 950, 500, 960, 700, 950, 870, 880, 948, 740, 938, 590, 870, 440, 840, 300, 795, 160, 670, 62]);
  // the tailcoat, left and right, and the waistcoat over what used to be a marrow
  flat(d, 0, 12, 31, [118, 500, 230, 545, 330, 610, 300, 760, 330, 940, 200, 910, 90, 820, 58, 700, 76, 580]);
  flat(d, 0, 12, 31, [882, 500, 770, 545, 670, 610, 700, 760, 670, 940, 800, 910, 910, 820, 942, 700, 924, 580]);
  flat(d, 0, 12, 24, [330, 605, 420, 640, 500, 700, 580, 640, 670, 605, 716, 760, 680, 940, 500, 956, 320, 940, 284, 760]);
  flat(d, 0, 10, 16, [400, 590, 500, 610, 600, 590, 570, 650, 500, 712, 430, 650]);
  const p = new Pen(5, 401);
  // the way a child colours in
  p.scrub(35, 16, 250, 110, 740, 250, 7).scrub(34, 14, 230, 400, 400, 470, 4).scrub(34, 14, 610, 400, 780, 470, 4);
  p.scrub(23, 18, 340, 740, 660, 900, 6).scrub(32, 14, 90, 640, 260, 860, 6).scrub(32, 14, 740, 640, 910, 860, 6);
  // rosy cheeks, three hairs, a bow tie
  p.dot(22, 105, 262, 400).dot(22, 105, 742, 400).line(0, 13, 480, 48, 468, 12).line(0, 13, 505, 45, 512, 6).line(0, 13, 530, 48, 552, 16);
  p.line(0, 10, 500, 716, 500, 940);
  d.s.push(...p.s);
  flat(d, 0, 11, 3, [500, 606, 410, 560, 392, 610, 412, 664]); flat(d, 0, 11, 3, [500, 606, 590, 560, 608, 610, 588, 664]); d.s.push({ c: 3, w: 50, p: [500, 608, 501, 609] });
  return d;
}
function moustacheDoodle(): Doodle {
  const d: Doodle = { s: [], e: [] }; // two tusks behind two waves of whisker
  flat(d, 0, 13, 16, [400, 520, 460, 520, 452, 700, 420, 740, 396, 690]); flat(d, 0, 13, 16, [540, 520, 600, 520, 604, 690, 580, 740, 548, 700]);
  flat(d, 0, 16, 16, [500, 400, 400, 370, 270, 420, 190, 520, 110, 520, 70, 450, 90, 390, 30, 420, 30, 540, 110, 620, 230, 630, 360, 580, 450, 560, 500, 500]);
  flat(d, 0, 16, 16, [500, 400, 600, 370, 730, 420, 810, 520, 890, 520, 930, 450, 910, 390, 970, 420, 970, 540, 890, 620, 770, 630, 640, 580, 550, 560, 500, 500]);
  const p = new Pen(5, 402); p.line(17, 14, 430, 440, 330, 460, 230, 550, 150, 570).line(17, 14, 440, 500, 340, 530, 260, 590).line(17, 14, 570, 440, 670, 460, 770, 550, 850, 570).line(17, 14, 560, 500, 660, 530, 740, 590); d.s.push(...p.s);
  return d;
}
export const COW = new Pen(8, 403).scrub(11, 110, 300, 430, 700, 640, 5).oval(0, 20, 480, 530, 270, 150).dot(0, 120, 380, 480).dot(0, 90, 560, 590).dot(0, 70, 620, 450).scrub(11, 60, 740, 330, 880, 440, 3).oval(0, 20, 800, 390, 115, 95).oval(8, 60, 840, 450, 60, 24).line(9, 34, 720, 310, 680, 230).line(9, 34, 860, 300, 900, 220).line(0, 18, 215, 480, 140, 560, 150, 680).eyes([775, 360, 42], [850, 355, 38]).done();
export const FEATHER = new Pen(5, 404).scrub(30, 60, 430, 200, 590, 640, 9).line(0, 14, 500, 960, 505, 160).line(0, 12, 500, 160, 390, 330, 400, 600, 495, 720).line(0, 12, 505, 160, 620, 320, 610, 600, 500, 720).line(0, 9, 500, 420, 420, 350).line(0, 9, 500, 520, 590, 440).line(0, 9, 500, 610, 425, 540).done();

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), S3 = new THREE.Vector3();
const mesh = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; };
const INK = () => paint(TINT.ink);

/** A sleeve from a shoulder to a glove. One draw call for the sleeve, whatever it does. */
class Arm {
  sleeve: THREE.InstancedMesh; glove = new THREE.Group(); private N = 26;
  constructor(root: THREE.Object3D, readonly fat: number, hex: string, cuff: string) {
    this.sleeve = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), paint(hex), this.N); this.sleeve.castShadow = true; this.sleeve.frustumCulled = false; root.add(this.sleeve, this.glove);
    const f = fat * 1.12, w = paint('#ffffff', 0.7), rim = new THREE.MeshBasicMaterial({ color: TINT.ink, side: THREE.BackSide });
    for (const [x, y, z, r] of [[0, 0, 0, 1], [-0.86, 0.5, 0.35, 0.42], [-0.35, 0.86, 0.4, 0.44], [0.3, 0.9, 0.4, 0.44], [0.9, 0.42, 0.35, 0.4]] as const) { const g = new THREE.SphereGeometry(r * f, 14, 10), a = mesh(g, w), b = new THREE.Mesh(g, rim); a.position.set(x * f, y * f, z * f); b.position.copy(a.position); b.scale.setScalar(1 + 0.09 / r); this.glove.add(a, b); }
    const c = mesh(new THREE.CylinderGeometry(f * 0.98, f * 0.98, f * 0.5, 18), paint(cuff)); c.position.y = -f * 0.92; this.glove.add(c);
  }
  set(a: THREE.Vector3, k: THREE.Vector3, b: THREE.Vector3) {
    for (let i = 0; i < this.N; i++) { const t = i / (this.N - 1) * 0.94, u = 1 - t; V.set(u * u * a.x + 2 * u * t * k.x + t * t * b.x, u * u * a.y + 2 * u * t * k.y + t * t * b.y, u * u * a.z + 2 * u * t * k.z + t * t * b.z); const r = this.fat * lerp(1.25, 0.92, t); this.sleeve.setMatrixAt(i, M.compose(V, Q.identity(), S3.set(r, r, r))); }
    this.sleeve.instanceMatrix.needsUpdate = true; this.glove.position.copy(b);
  }
}

/** The hat, brim at y = 0 and the closed end below, so standing like this it is a bowl. Radius of the opening is 1. */
function makeHat(): THREE.Group {
  const g = new THREE.Group(), out = paint('#2c2740', 0.8), deep = 1.3;
  g.add(mesh(new THREE.CylinderGeometry(1, 0.9, deep, 44, 1, true).translate(0, -deep / 2, 0), out));
  const lining = new THREE.MeshStandardMaterial({ color: '#b3203c', roughness: 0.9, side: THREE.BackSide }); g.add(mesh(new THREE.CylinderGeometry(0.97, 0.88, deep, 44, 1, true).translate(0, -deep / 2 + 0.01, 0), lining, false));
  const end = mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.05, 44).translate(0, -deep, 0), [corrugated(), paint('#8a1830'), out]); g.add(end);
  g.add(mesh(new THREE.CylinderGeometry(1.012, 0.985, 0.26, 44, 1, true).translate(0, -0.2, 0), paint('#f5b52e')));
  const pts = [[0.98, 0], [1.2, 0.02], [1.36, 0.09], [1.42, 0.17], [1.4, 0.2], [1.34, 0.13], [1.2, 0.065], [0.98, 0.05]].map(q => new THREE.Vector2(q[0]!, q[1]!)); const brim = mesh(new THREE.LatheGeometry([...pts].reverse(), 48), new THREE.MeshStandardMaterial({ color: '#3a3353', roughness: 0.85, side: THREE.DoubleSide })); g.add(brim);
  return g;
}
/** a seat for whoever is nearest to the middle: small, golden, slightly too grand */
export function goldenChair(): THREE.Group {
  const g = new THREE.Group(), gold = paint('#f5b52e', 0.5), red = paint('#c0263c'), box = (w: number, h: number, d: number, x: number, y: number, z: number, m = gold) => { const o = mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); };
  for (const x of [-0.45, 0.45]) for (const z of [-0.35, 0.35]) box(0.12, 0.62, 0.12, x, 0.31, z);
  box(1.1, 0.14, 0.9, 0, 0.66, 0); box(0.94, 0.12, 0.76, 0, 0.78, 0, red); box(1.1, 1.3, 0.12, 0, 1.4, -0.42); box(0.8, 0.95, 0.06, 0, 1.4, -0.34, red);
  for (const x of [-0.55, 0, 0.55]) { const b = mesh(new THREE.SphereGeometry(x ? 0.15 : 0.2, 12, 9), gold); b.position.set(x, 2.1 + (x ? 0 : 0.08), -0.42); g.add(b); }
  return g;
}

export interface Hold { x: number; y: number; z: number; r: number }
/** where his face and belly are, and how wide he is. The height is above the ground */
export const G = { x: 8.6, z: -3, top: 18.5, cy: 10.5, rx: 7.5, ry: 7.9, eyeY: 14.3, monX: 11, nose: 12.7, lip: 11.3, belly: 6.4 };

export class Giant {
  readonly root = new THREE.Group(); readonly hat = makeHat(); readonly body: Prop; readonly lip: Prop;
  private eyes: { g: THREE.Group; pupil: THREE.Group; lid: THREE.Mesh; r: number; px: number; py: number }[] = []; private brows: THREE.Mesh[] = []; private armL: Arm; private armR: Arm; private shoes: THREE.Group[] = []; private legs: THREE.InstancedMesh; readonly buttons: THREE.Mesh[] = []; private snout: THREE.Mesh; private mouth: THREE.Mesh; private monocle: THREE.Mesh;
  /** what he is up to */
  hold: Hold = { x: 2, y: 8.5, z: 2.5, r: 4.6 }; at: Hold = { x: 2, y: 8.5, z: 2.5, r: 4.6 }; tip = 0; tipTo = 0; jolt = 0; private joltV = 0; quick = 3;
  /** how far he has walked, and whether he is walking */ stride = 0; walking = 0; /** 0 to 1 */ puff = 0; belly = 0; private bellyV = 0; wig = 0; private wigV = 0; frown = 0; frownTo = 0; blink = 0; ooh = 0; size = 1; lean = 0; leanTo = 0;
  /** the hat is on his head: 0 in the hand, 1 on. `lift` is how far above his head he raises it */ worn = 0; lift = 0; tilt = 0; aside = 0;
  look = { x: -12, y: 8 }; hand2 = { x: 5.6, y: 4.4, z: 1.2 }; hand2At = { x: 5.6, y: 4.4, z: 1.2 }; private t = 0;
  constructor(w: World) {
    this.root.position.set(G.x, 0, G.z); w.set.add(this.root);
    this.body = w.prop(bodyDoodle(), 17.9, 0, 1.4, 0, { res: 1024 }); this.root.add(this.body.mesh);
    this.lip = w.prop(moustacheDoodle(), 5, 0, -2.6, 0, { res: 512 }); const lip = new THREE.Group(); lip.position.set(0, G.lip + 0.4, 0.55); lip.add(this.lip.mesh); this.root.add(lip); this.lipG = lip;
    const ink = INK(), white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.12 });
    for (const [x, r] of [[-2.35, 1.35], [G.monX - G.x, 1.72]] as const) {
      const g = new THREE.Group(); g.position.set(x, G.eyeY, 0.3); const rim = mesh(new THREE.CylinderGeometry(r * 1.1, r * 1.1, 0.16, 36).rotateX(Math.PI / 2), ink, false), ball = mesh(new THREE.CylinderGeometry(r, r, 0.2, 36).rotateX(Math.PI / 2), white, false), pupil = new THREE.Group(); pupil.add(mesh(new THREE.CircleGeometry(r * 0.46, 28), new THREE.MeshBasicMaterial({ color: '#0d0b12' }), false)); const gl = mesh(new THREE.CircleGeometry(r * 0.14, 14), new THREE.MeshBasicMaterial({ color: '#fff' }), false); gl.position.set(-r * 0.15, r * 0.17, 0.02); pupil.add(gl); pupil.position.z = 0.14;
      const lid = mesh(new THREE.CircleGeometry(r * 1.07, 36, 0, Math.PI), paint('#8b93a0'), false); lid.position.z = 0.2; g.add(rim, ball, pupil, lid); this.root.add(g); this.eyes.push({ g, pupil, lid, r, px: 0, py: 0 });
      const b = mesh(new THREE.CapsuleGeometry(0.3, r * 1.5, 4, 10).rotateZ(Math.PI / 2), paint('#4a4a57'), false); b.position.set(x, G.eyeY + r + 0.7, 0.5); this.root.add(b); this.brows.push(b);
    }
    // the monocle: a golden pond, with a cord
    this.monocle = mesh(new THREE.TorusGeometry(2.05, 0.2, 10, 44), paint('#f5b52e', 0.45)); this.monocle.position.set(G.monX - G.x, G.eyeY, 0.6); this.root.add(this.monocle);
    const glass = mesh(new THREE.CircleGeometry(2, 40), new THREE.MeshBasicMaterial({ color: '#d9f4ff', transparent: true, opacity: 0.2 }), false); glass.position.copy(this.monocle.position); this.root.add(glass);
    const cord = new THREE.CatmullRomCurve3([[4.3, 13.6, 0.6], [5.3, 11.4, 0.7], [5, 9, 0.8], [3.6, 7.4, 0.8]].map(q => new THREE.Vector3(...q as [number, number, number]))); this.root.add(mesh(new THREE.TubeGeometry(cord, 24, 0.07, 6), paint('#f5b52e', 0.5), false));
    this.snout = mesh(new THREE.SphereGeometry(0.95, 18, 12).scale(1.25, 0.8, 0.45), paint('#5b5566', 0.6)); this.snout.position.set(0, G.nose - 0.1, 0.5); this.root.add(this.snout);
    this.mouth = mesh(new THREE.SphereGeometry(1, 18, 12).scale(1, 1, 0.25), paint('#7a1f36')); this.mouth.position.set(0, G.lip - 1.6, 0.42); this.root.add(this.mouth);
    for (const y of [5.9, 4.3, 2.9]) { const b = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 20).rotateX(Math.PI / 2), paint('#f5b52e', 0.45)); b.position.set(0, y, 0.45); this.root.add(b); this.buttons.push(b); }
    this.armL = new Arm(this.root, 1.05, '#2b4a94', '#fbf1dd'); this.armR = new Arm(this.root, 1.05, '#2b4a94', '#fbf1dd');
    this.legs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), paint('#3b3448'), 16); this.legs.frustumCulled = false; this.legs.castShadow = true; this.root.add(this.legs);
    for (const s of [-1, 1]) { const g = new THREE.Group(), top = mesh(new THREE.SphereGeometry(1, 20, 12, 0, 7, 0, Math.PI / 2).scale(2.2, 1.6, 1.7), paint('#8a3f2b', 0.5)), sole = mesh(new THREE.CylinderGeometry(1, 1, 0.4, 28).scale(2.35, 1, 1.85), ink), spat = mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.9, 20), paint('#fbf1dd')); top.position.y = 0.4; sole.position.y = 0.2; spat.position.y = 1.7; g.add(top, sole, spat); g.position.set(s * 3, 0, 1.2); this.root.add(g); this.shoes.push(g); }
    w.set.add(this.hat); this.update(0.001);
  }
  readonly lipG: THREE.Group;
  /** what touches the ground in this moment: -1 left, 1 right, 0 nothing new */ private last = 0; onStep: ((side: number, x: number) => void) | null = null;
  /** world place of something on him, given as if he stood still at full size */
  place(x: number, y: number, z: number) { const c = Math.cos(this.root.rotation.z), s = Math.sin(this.root.rotation.z), k = this.root.scale.x, X = (x - G.x) * k, Y = y * k; return { x: this.root.position.x + X * c - Y * s, y: this.root.position.y + X * s + Y * c, z: this.root.position.z + (z - G.z) * k }; }
  wobble(v: number) { this.bellyV += v * 9; }
  twitch(v: number) { this.wigV += v * 9; }
  bump(v: number) { this.joltV += v * 14; }
  update(dt: number) {
    this.t += dt; const t = this.t, q = this.quick, a = this.at, h = this.hold;
    for (const k of ['x', 'y', 'z', 'r'] as const) a[k] = damp(a[k], h[k], q, dt); for (const k of ['x', 'y', 'z'] as const) this.hand2At[k] = damp(this.hand2At[k], this.hand2[k], 5, dt);
    this.tip = damp(this.tip, this.tipTo, 7, dt); this.frown = damp(this.frown, this.frownTo, 5, dt); this.lean = damp(this.lean, this.leanTo, 3, dt);
    // springs burst when a step is long, so a long step is cut up. Thirty people on one moustache must not tear it off either
    for (let n = Math.min(40, Math.max(1, Math.ceil(dt / 0.017 - 0.01))), i = 0, d = dt / n; i < n; i++) { this.joltV += (-this.jolt * 170 - this.joltV * 9) * d; this.jolt = clamp(this.jolt + this.joltV * d, -2.2, 2.2); this.bellyV += (-this.belly * 120 - this.bellyV * 5) * d; this.belly = clamp(this.belly + this.bellyV * d, -1.6, 1.6); this.wigV += (-this.wig * 90 - this.wigV * 5) * d; this.wig = clamp(this.wig + this.wigV * d, -1.5, 1.5); }
    this.stride += dt * this.walking * 4.2; const st = this.stride, bob = Math.abs(Math.sin(st)) * 0.7 * this.walking, breath = Math.sin(t * 1.5) * 0.006;
    const r = this.root; r.position.y = bob * 1; r.rotation.z = Math.sin(st) * 0.03 * this.walking + this.lean; r.scale.setScalar(this.size);
    const bw = 1 + this.belly * 0.12 + this.puff * 0.1 + breath, bh = 1 - this.belly * 0.05 + this.puff * 0.05 - breath; this.body.mesh.scale.set(bw, bh, 1);
    const up = (y: number) => 1.4 + (y - 1.4) * bh;
    this.lipG.position.y = up(G.lip + 0.4); this.lipG.rotation.z = this.wig * 0.4; this.lipG.scale.set(1 + this.puff * 0.1, 1 + Math.abs(this.wig) * 0.2 - this.ooh * 0.12, 1);
    this.mouth.scale.set(0.9 + this.ooh * 0.5, 0.05 + this.ooh * 1.2, 1); this.mouth.visible = this.ooh > 0.03; this.snout.position.y = up(G.nose - 0.1);
    if (this.blink > 0) this.blink -= dt; else if (Math.sin(t * 0.9) > 0.9995) this.blink = 0.16;
    for (const e of this.eyes) {
      const w = this.place(G.x + e.g.position.x, e.g.position.y, 0), dx = this.look.x - w.x, dy = this.look.y - w.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 5) * e.r * 0.5; e.px = damp(e.px, (dx / d) * k, 9, dt); e.py = damp(e.py, (dy / d) * k, 9, dt); e.pupil.position.set(e.px, e.py, 0.14); e.g.position.y = up(G.eyeY);
      const shut = clamp((this.blink > 0 ? 1 : 0) + this.squint); e.lid.scale.y = 1; e.lid.rotation.z = 0; e.lid.visible = shut > 0.02 || this.frown > 0.1; e.lid.position.y = e.r * lerp(0.62, -0.05, Math.max(shut, this.frown * 0.4)); if (shut > 0.6) { e.lid.scale.y = -1; e.lid.position.y = e.r * 0.9; e.lid.scale.y = 1; e.lid.position.y = 0; e.pupil.visible = false; } else e.pupil.visible = true;
    }
    this.brows.forEach((b, i) => { const s = i ? -1 : 1; b.rotation.z = -s * this.frown * 0.42 + s * 0.12; b.position.y = up(G.eyeY + (i ? 2.75 : 2.1)) - this.frown * 0.5 + this.raise * 0.7; });
    this.monocle.position.y = up(G.eyeY); this.buttons.forEach((b, i) => { if (!b.userData.loose) { b.position.y = up([5.9, 4.3, 2.9][i]!); b.position.z = 0.45 + this.belly * 0.2; } });
    // legs and shoes
    for (const i of [0, 1]) { const s = i ? 1 : -1, ph = st + (i ? Math.PI : 0), sh = this.shoes[i]!; sh.position.set(s * 3 + Math.cos(ph) * 1.7 * this.walking, Math.max(0, Math.sin(ph)) * 2.1 * this.walking, 1.2); sh.rotation.z = Math.max(0, Math.sin(ph)) * 0.2 * this.walking; for (let j = 0; j < 8; j++) { const k = j / 7, bend = Math.sin(k * Math.PI) * 0.5 * s; V.set(lerp(sh.position.x, s * 2.9, k) + bend, lerp(sh.position.y + 1.8, 3.6, k), lerp(1.1, 0.1, k)); this.legs.setMatrixAt(i * 8 + j, M.compose(V, Q.identity(), S3.set(0.85, 0.85, 0.85))); } }
    this.legs.instanceMatrix.needsUpdate = true;
    if (this.walking > 0.3) { const foot = Math.sin(st) > 0 ? 1 : -1; if (foot !== this.last) { this.last = foot; this.onStep?.(foot, G.x + foot * 3); } }
    // the hat: in the hand it is a bowl, on the head it is a hat again
    const H = this.hat, w = this.worn, bobH = Math.sin(t * 1.7) * 0.12 * (1 - w) + this.jolt * 0.6; const head = this.place(G.x, 16.9 + (bh - 1) * 14, G.z + 0.1);
    // on its way it goes round in a proud half circle over his head
    const k = w, over = Math.sin(k * Math.PI) * 7; H.position.set(lerp(a.x, head.x + this.aside * this.size, k), lerp(a.y + bobH + bob * 0.5, head.y + this.lift * this.size, k) + over, lerp(a.z, head.z, k)); H.rotation.set(0, 0, 0); H.rotation.z = -(this.tip + this.jolt * 0.15) * (1 - k) - k * Math.PI + this.tilt * k; H.scale.setScalar(lerp(a.r, 3.95 * this.size, k)); if (k > 0.5) H.scale.y *= 1 + 0.12 * k;
    const inv = 1 / this.size, S = G.x, hx = (H.position.x - r.position.x) * inv, hy = (H.position.y - r.position.y) * inv, hz = (H.position.z - r.position.z) * inv, rr = H.scale.x * inv;
    const carry = k < 0.02, end = carry ? A.set(hx + this.tip * rr * 0.9, hy - 1.3 * rr - 0.7, hz) : A.set(hx - rr * 1.25, hy + 0.2 * (1 - k), hz + 0.9); if (this.letGo > 0) end.lerp(B.set(-7.4, 4.6, 1.4), clamp(this.letGo)); void S;
    this.armL.set(C.set(-6.3, 9.2, carry && hy < 14 ? -0.9 : 0.2), carry && hy < 14 ? D.set(Math.min(-8.6, hx - rr * 1.3), Math.min(end.y, 8) + 0.5, -0.8) : D.set(lerp(-9, end.x, 0.35), Math.min(end.y, 8) - 2, Math.max(1.4, end.z * 0.7)), end);
    const h2 = this.hand2At, e2 = B.set(h2.x, h2.y, h2.z); this.armR.set(C.set(6, 9.4, 0.2), D.set(Math.max(e2.x, 6) + 3.4, (e2.y + 8) / 2 - 1, 1), e2);
  }
  squint = 0; raise = 0; letGo = 0;
  /** his eyes go where the news is */ watch(x: number, y: number) { this.look.x = x; this.look.y = y; }
  follow(u: Puppet) { this.look.x = u.x; this.look.y = u.y + 1; }
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3();
