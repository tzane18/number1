import * as THREE from 'three';
import { Pen } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';
import { inkOn } from '../../shared/proto';
import { clamp, damp, Rng } from '../../shared/rng';
import { corrugated, cutShape, FONT, letter, paint, rope, slab, TINT } from '../world/kit';

/** Everything Hang On! is made of: balloons with feelings, a giant spring, a giant pin, enormous pants and a cow. */

export const COW: Doodle = new Pen(8, 61)
  .scrub(11, 90, 270, 400, 740, 760, 6).scrub(0, 80, 300, 640, 420, 760, 3).scrub(0, 70, 640, 420, 740, 560, 3).oval(0, 22, 500, 580, 270, 220)
  .line(9, 40, 330, 370, 240, 260, 290, 210).line(9, 40, 670, 370, 760, 260, 710, 210)
  .line(0, 30, 260, 430, 150, 440, 180, 500, 262, 480).line(0, 30, 740, 430, 850, 440, 820, 500, 738, 480)
  .scrub(8, 70, 400, 640, 600, 720, 3).oval(0, 18, 500, 680, 140, 75).dot(0, 30, 455, 680).dot(0, 30, 545, 680)
  .eyes([420, 500, 58], [585, 500, 62]).done();
export const DUCK: Doodle = new Pen(8, 62)
  .scrub(3, 80, 330, 560, 740, 720, 4).oval(0, 20, 540, 640, 250, 130).scrub(3, 70, 280, 320, 440, 450, 3).oval(0, 20, 360, 390, 125, 115)
  .line(2, 50, 240, 400, 120, 420, 240, 440).line(0, 16, 520, 620, 640, 600, 690, 660, 580, 700)
  .eyes([350, 360, 44]).done();
export const COTTAGE: Doodle = new Pen(9, 63).scrub(11, 90, 300, 560, 700, 860, 5).scrub(1, 80, 270, 420, 740, 500, 3).line(0, 20, 290, 530, 290, 900, 710, 900, 710, 530).line(0, 20, 220, 540, 500, 270, 790, 540, 220, 540).line(9, 70, 500, 880, 500, 740).line(5, 46, 370, 640, 400, 640).line(5, 46, 610, 640, 640, 640).line(0, 40, 640, 340, 640, 250).done();
export const CHURCH: Doodle = new Pen(8, 64).scrub(10, 90, 330, 560, 480, 880, 5).scrub(10, 80, 520, 680, 820, 880, 3).line(0, 20, 300, 920, 300, 500, 400, 150, 500, 500, 500, 920).line(0, 20, 500, 640, 860, 640, 860, 920, 300, 920).line(0, 18, 400, 150, 400, 60).line(0, 18, 365, 95, 435, 95).oval(3, 26, 400, 560, 40, 40).line(5, 50, 620, 760, 620, 800).line(5, 50, 740, 760, 740, 800).done();
export const GOLDTREE: Doodle = new Pen(10, 65).scrub(9, 70, 455, 560, 545, 960, 6).scrub(2, 110, 260, 130, 740, 560, 7).oval(0, 20, 500, 340, 290, 250).line(0, 20, 440, 590, 445, 970).line(0, 20, 560, 585, 556, 965).done();
export const GOOSE: Doodle = new Pen(8, 66).scrub(11, 80, 330, 500, 660, 620, 4).oval(0, 20, 500, 560, 210, 100).line(0, 34, 310, 520, 200, 400, 120, 420).line(2, 34, 100, 425, 40, 440).line(0, 24, 470, 520, 560, 300, 640, 520).eyes([150, 395, 34]).done();
export const MOON: Doodle = new Pen(8, 67).scrub(3, 110, 330, 330, 670, 670, 5).oval(0, 20, 500, 500, 250, 250).line(1, 24, 410, 610, 500, 655, 590, 610).eyes([410, 460, 48], [590, 460, 48]).done();

// more things that drop out of the sky on people who wait too long
export const HIPPO: Doodle = new Pen(8, 71).scrub(8, 90, 270, 400, 740, 760, 6).scrub(7, 40, 330, 720, 680, 760, 2).oval(0, 22, 500, 570, 280, 230).oval(0, 20, 500, 690, 200, 110).dot(0, 40, 430, 640).dot(0, 40, 570, 640).line(11, 40, 420, 760, 420, 800).line(11, 40, 580, 760, 580, 800).oval(0, 18, 320, 340, 45, 45).oval(0, 18, 680, 340, 45, 45).eyes([420, 460, 56], [585, 455, 60]).done();
export const PIANO: Doodle = new Pen(7, 72).scrub(0, 90, 240, 330, 760, 820, 7).scrub(11, 60, 260, 600, 740, 640, 1).line(0, 18, 320, 580, 320, 660).line(0, 18, 400, 580, 400, 660).line(0, 18, 480, 580, 480, 660).line(0, 18, 560, 580, 560, 660).line(0, 18, 640, 580, 640, 660).line(13, 22, 220, 300, 780, 300, 780, 860, 220, 860, 220, 300).eyes([410, 440, 58], [590, 440, 62]).done();
export const TUB: Doodle = new Pen(8, 73).scrub(11, 90, 230, 500, 770, 740, 4).line(0, 22, 190, 460, 810, 460, 740, 780, 260, 780, 190, 460).scrub(5, 40, 260, 440, 740, 460, 1).oval(0, 14, 330, 390, 50, 50).oval(0, 14, 430, 360, 70, 70).oval(0, 14, 560, 390, 55, 55).line(13, 40, 700, 440, 700, 330, 640, 330).eyes([420, 590, 56], [580, 590, 60]).done();
/** what falls, and what the prize card calls it */
export const BEASTS: { d: Doodle; c: string; what: string }[] = [{ d: COW, c: '#8b5a34', what: 'a cow' }, { d: HIPPO, c: '#8a3fd1', what: 'a hippo' }, { d: PIANO, c: '#d49a2a', what: 'a piano' }, { d: TUB, c: '#2f6fd8', what: 'a full bathtub' }];
// things with no business being up there
export const WHALE: Doodle = new Pen(8, 74).scrub(6, 110, 250, 440, 680, 640, 4).scrub(11, 40, 300, 660, 600, 690, 1).oval(0, 20, 470, 550, 270, 160).line(0, 24, 720, 520, 860, 390, 880, 500, 960, 520, 740, 600).line(5, 22, 400, 380, 400, 280, 330, 220).line(5, 22, 400, 280, 470, 220).line(0, 18, 270, 600, 340, 630, 420, 610).eyes([340, 520, 40]).done();
export const SAUCER: Doodle = new Pen(8, 75).scrub(5, 70, 400, 300, 600, 420, 3).oval(0, 18, 500, 400, 140, 130).scrub(10, 70, 240, 480, 760, 560, 2).oval(0, 20, 500, 520, 330, 85).dot(3, 44, 300, 530).dot(1, 44, 430, 560).dot(3, 44, 570, 560).dot(1, 44, 700, 530).eyes([460, 390, 40], [545, 390, 40]).done();
export const WASHING: Doodle = new Pen(9, 76).line(0, 14, 60, 330, 500, 380, 940, 330).scrub(1, 60, 160, 390, 300, 520, 3).line(0, 16, 130, 360, 130, 560, 200, 560, 220, 480, 250, 560, 320, 560, 320, 370).scrub(3, 60, 430, 420, 560, 640, 4).line(0, 16, 400, 390, 400, 680, 590, 680, 590, 390).scrub(8, 60, 690, 400, 800, 480, 2).line(0, 16, 660, 370, 660, 600, 760, 600, 840, 660, 850, 580, 780, 510, 780, 370).done();
export const SOFA: Doodle = new Pen(8, 77).scrub(4, 90, 230, 400, 770, 690, 5).line(0, 22, 180, 720, 160, 480, 250, 460, 260, 340, 740, 340, 750, 460, 840, 480, 820, 720, 180, 720).line(9, 34, 240, 730, 240, 800).line(9, 34, 760, 730, 760, 800).line(11, 26, 150, 420, 40, 340, 60, 420, 30, 470, 160, 470).line(11, 26, 850, 420, 960, 340, 940, 420, 970, 470, 840, 470).eyes([430, 460, 44], [570, 460, 44]).done();

/** A card with words on it that can change while the event runs. */
export class Board {
  readonly mesh: THREE.Mesh; private c = document.createElement('canvas'); private t: THREE.CanvasTexture; private key = '';
  constructor(readonly w: number, readonly h: number, private px = 130) {
    this.c.width = Math.round(w * px); this.c.height = Math.round(h * px);
    this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4;
    const e = corrugated(), f = new THREE.MeshStandardMaterial({ map: this.t, roughness: 0.95 });
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), [e, e, e, e, f, paint(TINT.card)]); this.mesh.castShadow = true;
  }
  set(text: string, bg: string, sub = '') {
    const k = text + bg + sub; if (k === this.key) return; this.key = k;
    const g = this.c.getContext('2d')!, W = this.c.width, H = this.c.height, on = inkOn(bg);
    g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = on; g.lineWidth = H * 0.05; g.strokeRect(H * 0.07, H * 0.07, W - H * 0.14, H - H * 0.14);
    letter(g, text, W / 2, H * (sub ? 0.4 : 0.54), W * 0.86, H * (sub ? 0.6 : 0.68), { colour: on, font: FONT.hand });
    if (sub) letter(g, sub, W / 2, H * 0.78, W * 0.8, H * 0.26, { colour: on });
    this.t.needsUpdate = true;
  }
}

const stripes = (a: string, b: string) => {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d')!;
  for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * 32, 0, 33, 64); }
  g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, 0, 512, 22); g.fillStyle = 'rgba(60,20,30,.16)'; g.fillRect(0, 50, 512, 14);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};

/** A balloon with a face. It can see the pin. */
export class Balloon {
  readonly o = new THREE.Group(); private skin: THREE.Mesh; private pupils: THREE.Mesh[] = []; private brows: THREE.Mesh[] = []; private smile: THREE.Mesh; private gasp: THREE.Mesh;
  readonly pot: Board; private t = Math.random() * 9; private fear = 0; private lx = 0; private ly = 0; private body = new THREE.Group();
  /** 0 normal, 1 about to sneeze */ swell = 0; private kick = 0; private kickV = 0;
  constructor(readonly r: number, readonly cols: [string, string], bars: { y: number; w: number }[]) {
    this.o.add(this.body);
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), new THREE.MeshStandardMaterial({ map: stripes(cols[0], cols[1]), roughness: 0.42 })); s.scale.y = 1.1; s.rotation.y = 0.2; s.castShadow = true; this.skin = s; this.body.add(s);
    const knot = new THREE.Mesh(new THREE.ConeGeometry(r * 0.13, r * 0.2, 12), paint(cols[0])); knot.position.y = -r * 1.15; this.body.add(knot);
    for (const q of [-1, 1]) {
      const at = new THREE.Vector3(q * r * 0.34, r * 0.34, r * 0.9), e = new THREE.Group(); e.position.copy(at);
      const rim = new THREE.Mesh(new THREE.CircleGeometry(r * 0.27, 28), new THREE.MeshBasicMaterial({ color: '#1d1a26' })), white = new THREE.Mesh(new THREE.CircleGeometry(r * 0.24, 28), new THREE.MeshBasicMaterial({ color: '#ffffff' })), pu = new THREE.Mesh(new THREE.CircleGeometry(r * 0.12, 20), new THREE.MeshBasicMaterial({ color: '#0d0b12' }));
      white.position.z = 0.02; pu.position.z = 0.04; e.add(rim, white, pu); this.pupils.push(pu); this.body.add(e);
      const br = new THREE.Mesh(new THREE.BoxGeometry(r * 0.42, r * 0.09, 0.06), paint(TINT.ink)); br.position.set(q * r * 0.34, r * 0.72, r * 0.86); this.brows.push(br); this.body.add(br);
    }
    const arc = new THREE.Mesh(new THREE.TorusGeometry(r * 0.24, r * 0.045, 8, 20, Math.PI), paint(TINT.ink)); arc.rotation.z = Math.PI; arc.position.set(0, r * 0.06, r * 1.02); this.smile = arc; this.body.add(arc);
    const oh = new THREE.Mesh(new THREE.CircleGeometry(r * 0.15, 24), new THREE.MeshBasicMaterial({ color: '#4a0f1c' })); oh.scale.y = 1.25; oh.position.set(0, -r * 0.1, r * 1.03); this.gasp = oh; this.body.add(oh);
    this.pot = new Board(r * 1.5, r * 0.72); this.pot.mesh.position.set(0, -r * 0.66, r * 1.02); this.body.add(this.pot.mesh);
    for (const b of bars) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, b.w, 10), paint('#c98a4b')); pole.rotation.z = Math.PI / 2; pole.position.y = b.y; pole.castShadow = true; this.o.add(pole);
      for (const q of [-1, 1]) { const cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), paint(TINT.gold)); cap.position.set(q * b.w / 2, b.y, 0); this.o.add(cap, rope([[q * r * 0.3, -r * 1.1, 0], [q * b.w * 0.36, (b.y - r * 1.1) / 2 - 0.1, 0], [q * b.w * 0.47, b.y, 0]], 0.035, '#6b4a2b')); }
    }
  }
  /** `fear` 0 content, 1 has seen the pin coming. `px` and `py` are what it is looking at, relative to itself */
  update(dt: number, fear: number, px: number, py: number) {
    this.t += dt; this.fear = damp(this.fear, fear, 6, dt); this.kickV += (-this.kick * 190 - this.kickV * 9) * dt; this.kick = clamp(this.kick + this.kickV * dt, -0.3, 0.3); const f = Math.max(this.fear, this.swell), r = this.r, d = Math.hypot(px, py) || 1;
    this.lx = damp(this.lx, (px / d) * r * 0.11, 9, dt); this.ly = damp(this.ly, (py / d) * r * 0.1, 9, dt);
    for (const p of this.pupils) { p.position.x = this.lx + Math.sin(this.t * 50) * f * 0.015; p.position.y = this.ly; const s = 1 - f * 0.4; p.scale.set(s, s, 1); }
    this.brows[0]!.rotation.z = f * 0.5 + 0.1; this.brows[1]!.rotation.z = -f * 0.42 - 0.02; for (const b of this.brows) b.position.y = r * (0.7 + f * 0.13);
    this.smile.visible = f < 0.5; this.gasp.visible = !this.smile.visible;
    const q = 1 + Math.sin(this.t * 2.2) * 0.012, k = f * f * 0.02; const z = 1 + this.swell * 0.16; this.body.scale.set((q + Math.sin(this.t * 41) * k - this.kick) * z, (2 - q + Math.cos(this.t * 37) * k + this.kick) * z, 1); this.body.rotation.z = Math.sin(this.t * 1.3) * 0.035;
    void this.skin;
  }
  /** squash it, and let it wobble */
  jolt(v: number) { this.kickV += v * 12; }
}

/** The pin holder's perch: a jack in the box spring as tall as it needs to be. */
export class Perch {
  readonly o = new THREE.Group(); private coil: THREE.Mesh; readonly top = new THREE.Group(); readonly plate: Board; readonly pin = new THREE.Group(); private head: THREE.Mesh; readonly box: THREE.Group; lunge = 0; /** a rubber pin gives itself away */ bend = 0;
  /** `side` 1 stands to the right of the balloon, -1 to the left. `reach` is how far the pin has to go */
  constructor(private s: number, readonly side: 1 | -1 = 1, private reach = 1.5) {
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 26 * 12; i++) { const a = (i / 12) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 0.42 * s, (i / (26 * 12)) * 13, Math.sin(a) * 0.42 * s)); }
    this.coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 26 * 12, 0.075 * s, 6), new THREE.MeshStandardMaterial({ color: '#8f9bb0', roughness: 0.35, metalness: 0.25 })); this.coil.castShadow = true; this.o.add(this.coil, this.top);
    const pl = slab(2.1 * s, 0.22, 1.2, TINT.card); pl.position.y = -0.22; this.top.add(pl);
    this.plate = new Board(3.0 * s, 0.82 * Math.max(0.86, s)); this.plate.mesh.position.set(0, -0.36 - 0.41 * s, 0.72); this.top.add(this.plate.mesh);
    const steel = new THREE.Mesh(new THREE.CylinderGeometry(0.075 * s, 0.012, 2.3 * s, 10), new THREE.MeshStandardMaterial({ color: '#eef2f7', roughness: 0.18, metalness: 0.35 })); steel.rotation.z = -Math.PI / 2; steel.position.x = -1.15 * s; steel.castShadow = true;
    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.34 * s, 20, 14), new THREE.MeshStandardMaterial({ color: '#e5342b', roughness: 0.3 })); this.head.castShadow = true; this.pin.add(steel, this.head); this.pin.scale.x = side; this.top.add(this.pin);
    // for the ride where nobody knows
    this.box = new THREE.Group(); const b = slab(1.7 * s, 1.9 * s, 1, '#6a3b73'); const q = new Board(1.5 * s, 1.6 * s); q.set('?', '#ffd34d'); q.mesh.position.set(0, 0.95 * s, 0.56); this.box.add(b, q.mesh); this.box.visible = false; this.top.add(this.box);
  }
  colour(c: string) { (this.head.material as THREE.MeshStandardMaterial).color.set(c); }
  /** top of the platform above `floor`, both in world units */
  update(x: number, y: number, floor: number, t: number) {
    const w = Math.sin(t * 2.7) * 0.05; this.o.position.set(x, 0, 0); this.coil.position.y = floor; this.coil.scale.y = Math.max(0.02, (y - 0.3 - floor) / 13); this.top.position.set(0, y, 0); this.top.rotation.z = w * 0.5;
    this.pin.position.set((-0.75 * this.s - this.lunge * this.reach) * this.side, 0.98 * this.s, 0.42); this.pin.rotation.z = Math.sin(t * 3.3) * 0.05 * (1 - this.lunge) + this.bend;
    this.box.rotation.z = Math.sin(t * 5) * 0.05;
  }
}

/** Emergency underpants. Everybody packs a pair. */
export function pants(c: string, s: number): THREE.Group {
  const g = new THREE.Group(), q = new THREE.Shape(); q.moveTo(-1, 1.25); q.quadraticCurveTo(0, 1.5, 1, 1.25); q.bezierCurveTo(1.35, 0.9, 1.5, 0.4, 1.42, 0.02); q.quadraticCurveTo(1, 0.16, 0.62, -0.08); q.quadraticCurveTo(0.34, 0.5, 0, 0.5); q.quadraticCurveTo(-0.34, 0.5, -0.62, -0.08); q.quadraticCurveTo(-1, 0.16, -1.42, 0.02); q.bezierCurveTo(-1.5, 0.4, -1.35, 0.9, -1, 1.25);
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(q, { depth: 0.12, bevelEnabled: false, curveSegments: 10 }), [paint(c), paint(TINT.paper)]); m.castShadow = true; g.add(m);
  const band = cutShape([-1.02, 1.2, -0.5, 1.31, 0, 1.35, 0.5, 1.31, 1.02, 1.2, 1.05, 1.42, 0.5, 1.54, 0, 1.58, -0.5, 1.54, -1.05, 1.42], 0.17, TINT.paper); band.position.z = -0.02; g.add(band);
  const dots = [[-0.85, 0.85], [0, 0.95], [0.85, 0.85], [-1.02, 0.36], [1.02, 0.36], [-0.42, 0.62], [0.42, 0.62]].map(([x, y]) => { const d = new THREE.Shape(); d.absarc(x!, y!, 0.12, 0, Math.PI * 2, false); return d; });
  const dm = new THREE.Mesh(new THREE.ShapeGeometry(dots, 8), paint(TINT.paper)); dm.position.z = 0.135; g.add(dm);
  for (const k of [-1, 1]) g.add(rope([[k * 1.1, 0.1, 0.06], [k * 0.75, -0.35, 0.06], [k * 0.42, -0.7, 0.06]], 0.03, '#6b4a2b'));
  g.scale.setScalar(s); g.visible = false; return g;
}

/** BANG, in card. */
export class Bang {
  readonly o = new THREE.Group(); private t = 9; private s: number;
  constructor(r: number) {
    this.s = r; const star = (n: number, a: number, b: number) => { const p: number[] = []; for (let i = 0; i < n * 2; i++) { const q = (i / (n * 2)) * Math.PI * 2, k = i % 2 ? b : a * (0.9 + ((i * 7) % 5) * 0.05); p.push(Math.cos(q) * k, Math.sin(q) * k); } return p; };
    const a = cutShape(star(13, 1.5, 1), 0.08, '#e5342b'), b = cutShape(star(13, 1.25, 0.82), 0.08, '#ffd34d'); b.position.z = 0.1; this.o.add(a, b);
    const c = document.createElement('canvas'); c.width = 512; c.height = 200; const g = c.getContext('2d')!; g.lineJoin = 'round'; g.font = `800 170px ${FONT.hand}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = '#fff'; g.lineWidth = 26; g.strokeText('BANG!', 256, 108, 480); g.fillStyle = '#1d1a26'; g.fillText('BANG!', 256, 108, 480);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const w = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.74), new THREE.MeshBasicMaterial({ map: t, transparent: true })); w.position.z = 0.24; w.rotation.z = 0.08; this.o.add(w); this.o.visible = false;
  }
  go(x: number, y: number, z: number) { this.o.position.set(x, y, z); this.t = 0; this.o.visible = true; }
  update(dt: number) { if (this.t > 1) { this.o.visible = false; return; } this.t += dt; const t = this.t, k = t < 0.09 ? t / 0.09 : t > 0.46 ? 1 - clamp((t - 0.46) / 0.12) : 1; this.o.scale.setScalar(Math.max(0.01, this.s * k * (1.15 + Math.sin(t * 60) * 0.05 * Math.exp(-t * 6)))); this.o.rotation.z = Math.sin(t * 40) * 0.05 * Math.exp(-t * 5); if (t > 0.58) this.t = 9; }
}

export function tomato(): THREE.Mesh { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 2), paint('#e23a28', 0.4)); m.scale.y = 0.85; const l = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.06, 5), paint('#3f8f3a')); l.position.y = 0.19; m.add(l); return m; }

/** Lightning, in card. */
export function bolt(): THREE.Mesh { const m = cutShape([0.4, 6, 1.5, 6, 0.75, 3.6, 1.7, 3.6, -0.9, -1.4, 0.05, 2.4, -0.8, 2.4], 0.1, '#fff3a8'); m.material = new THREE.MeshBasicMaterial({ color: '#fff7c4' }); m.castShadow = false; m.visible = false; return m; }

/** Rain that travels with the view: one mesh, however hard it comes down. */
export class Rain {
  readonly o: THREE.LineSegments; private a: Float32Array; private r = new Rng(5);
  constructor(private n = 260) { const g = new THREE.BufferGeometry(); this.a = new Float32Array(n * 6); for (let i = 0; i < n; i++) this.drop(i, this.r.range(-1, 1)); g.setAttribute('position', new THREE.BufferAttribute(this.a, 3)); this.o = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#b9c8ff', transparent: true, opacity: 0.55 })); this.o.frustumCulled = false; }
  private drop(i: number, y: number) { const x = this.r.range(-1, 1) * 14, z = this.r.range(-3, 4), l = this.r.range(0.5, 1.1); this.a.set([x, y * 9, z, x + l * 0.22, y * 9 + l, z], i * 6); }
  update(dt: number, cy: number) { this.o.position.y = cy; const d = Math.min(dt, 0.05) * 26; for (let i = 0; i < this.n; i++) { const k = i * 6; this.a[k + 1]! -= d; this.a[k + 4]! -= d; this.a[k]! -= d * 0.22; this.a[k + 3]! -= d * 0.22; if (this.a[k + 4]! < -9) this.drop(i, 1); } this.o.geometry.attributes.position!.needsUpdate = true; }
}

/** Something soft to land on. Everything is a sausage. */
export function castle(): THREE.Group {
  const g = new THREE.Group(), cols = ['#f0508e', '#ffc61a'], sausage = (r: number, l: number, c: string) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 14), paint(c, 0.5)); m.castShadow = m.receiveShadow = true; return m; };
  for (let i = 0; i < 15; i++) { const m = sausage(0.82, 6.6, cols[i % 2]!); m.rotation.x = Math.PI / 2; m.scale.z = 0.62; m.position.set((i - 7) * 1.62, -0.1, 3.9); g.add(m); }
  for (const y of [0.1, 0.9]) { const m = sausage(0.46, 22, y > 0.5 ? '#38b6c9' : '#8a3fd1'); m.rotation.z = Math.PI / 2; m.position.set(0, y - 0.45, 8.1); g.add(m); }
  for (const x of [-12.7, 12.7]) for (const z of [0.6, 7.8]) { const m = sausage(0.85, 3.4, '#38b6c9'); m.position.set(x, 1.6, z); g.add(m); const c = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.9, 18), paint('#f0508e', 0.5)); c.position.set(x, 5.1, z); c.castShadow = true; g.add(c); }
  return g;
}

/** What the odd ones out hold on to, so that nobody's name covers their neighbour's. */
export function strap(): THREE.Group { const g = new THREE.Group(), l = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), paint('#6b4a2b')); l.position.y = 0.5; g.add(l); g.visible = false; return g; }
