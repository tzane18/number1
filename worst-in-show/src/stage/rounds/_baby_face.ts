import * as THREE from 'three';
import { clamp, damp } from '../../shared/rng';
import { corrugated, cutShape, letter, paint, poster, FONT, TINT } from '../world/kit';

/**
 * The face as big as a cathedral. Everything is flat card that slides over other card, like a jumping jack:
 * a head, a jaw that drops, eyes with lids from above and from below, two brows, a mouth and two hands.
 * `want` says how it should look, `update` gets it there. The mouth itself is never smoothed: what you see is what counts.
 */
export type Who = 'baby' | 'twin' | 'croc' | 'tired';
const INK = TINT.ink;
export interface Pose {
  /** 0 shut, 1 as wide as it goes */ open: number;
  /** -1 a pout, 1 a grin */ smile: number; /** 0..1 lips pressed together */ tight: number;
  /** 0..1 how far the upper lids are down, and the lower ones up */ lid: number; low: number;
  /** brows: up, and angry (positive) or worried (negative) */ up: number; mad: number;
  lookX: number; lookY: number; /** 0..1 cross eyed */ cross: number;
  /** the face turns, tips back and leans */ yaw: number; pitch: number; roll: number;
  /** cheeks and belly full of food */ puff: number; belly: number; bounce: number;
  /** left and right hand: x and y from the middle of the baby, and the angle */ l: [number, number, number]; r: [number, number, number];
}
const REST_L: [number, number, number] = [-9.6, 2.3, 0.25], REST_R: [number, number, number] = [9.6, 2.3, -0.25];
export const calm = (): Pose => ({ open: 0, smile: 0.35, tight: 0, lid: 0.2, low: 0, up: 0, mad: 0.12, lookX: 0, lookY: -0.5, cross: 0, yaw: 0, pitch: 0, roll: 0, puff: 0, belly: 0, bounce: 0, l: [...REST_L], r: [...REST_R] });

const flat = (m: THREE.Mesh, z: number) => { m.position.z = z; m.castShadow = false; return m; };
/** an oval of paper with its marker line round it */
const oval = (rx: number, ry: number, col: string, line = 0.16): THREE.Group => {
  const g = new THREE.Group(), geo = new THREE.CircleGeometry(1, 40), a = new THREE.Mesh(geo, paint(INK)), b = new THREE.Mesh(geo, paint(col)); a.scale.set(rx + line, ry + line, 1); b.scale.set(rx, ry, 1); b.position.z = 0.03; b.receiveShadow = true; g.add(a, b); return g;
};
/** thick card with a black edge. The line is a second, slightly larger piece behind it */
const card = (pts: number[], col: string, depth = 0.4, line = 0.2): THREE.Group => {
  const g = new THREE.Group(); let cx = 0, cy = 0; for (let i = 0; i < pts.length; i += 2) { cx += pts[i]! / (pts.length / 2); cy += pts[i + 1]! / (pts.length / 2); }
  const fat: number[] = []; for (let i = 0; i < pts.length; i += 2) { const dx = pts[i]! - cx, dy = pts[i + 1]! - cy, d = Math.hypot(dx, dy) || 1; fat.push(pts[i]! + (dx / d) * line, pts[i + 1]! + (dy / d) * line); }
  const back = cutShape(fat, depth * 0.6, INK); back.position.z = -0.03; g.add(back, cutShape(pts, depth, col)); return g;
};
const loop = (n: number, f: (a: number) => [number, number]): number[] => { const p: number[] = []; for (let i = 0; i < n; i++) p.push(...f((i / n) * Math.PI * 2)); return p; };

const LOOK = {
  baby: { skin: '#ffcfa3', dark: '#f2ab7c', cheek: '#ff9d94', suit: '#4f9fd6', suit2: '#ffffff', hand: '#ffcfa3', hair: '#b8622b' },
  twin: { skin: '#c98a5c', dark: '#a96c40', cheek: '#e5735f', suit: '#e5645a', suit2: '#ffe08a', hand: '#c98a5c', hair: '#2b2030' },
  croc: { skin: '#7cc05a', dark: '#4f9440', cheek: '#a4d67c', suit: '#e8f4f2', suit2: '#8ed0cf', hand: '#7cc05a', hair: '#4f9440' },
  tired: { skin: '#f7c6a2', dark: '#dc9a78', cheek: '#ee8f92', suit: '#7a68c8', suit2: '#ffe08a', hand: '#f7c6a2', hair: '#b8622b' },
};
/** where the middle of the head is */
export const HY = 10.4;
const LIP = HY - 1.55;

export class Face {
  readonly g = new THREE.Group(); want = calm(); now = calm();
  private head = new THREE.Group(); private face = new THREE.Group(); private jaw: THREE.Group; private body = new THREE.Group();
  private hole: THREE.Mesh; private rim: THREE.Mesh; private tongue: THREE.Mesh; private teeth = new THREE.Group(); private fangs: THREE.Mesh | null = null; private smile: THREE.Mesh; private snout: THREE.Group;
  private lids: THREE.Group[] = []; private lows: THREE.Group[] = []; private pupils: THREE.Group[] = []; private brows: THREE.Mesh[] = []; private cheeks: THREE.Mesh[] = []; private hands: THREE.Group[] = []; private arms: THREE.Mesh[] = []; private hair: THREE.Group;
  private wide: number;

  constructor(readonly who: Who, private size = 1, sign = 'CHAMPION') {
    const C = LOOK[who], croc = who === 'croc'; this.wide = croc ? 3.7 : 2.95; this.g.scale.setScalar(size);
    // the body, a romper with a very important bib
    const suit = card([-7.4, -3, -7.2, 1.5, -6, 4.4, -3.6, 5.8, 3.6, 5.8, 6, 4.4, 7.2, 1.5, 7.4, -3], C.suit, 0.5); this.body.add(suit);
    const spots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.34, 16), paint(C.suit2), 22), o = new THREE.Object3D(); let k = 0; for (let y = -2; y < 5 && k < 22; y += 1.5) for (let x = -6; x <= 6 && k < 22; x += 2) { const X = x + (Math.round(y) % 2 ? 1 : 0); if (Math.abs(X) > 6.4 - Math.max(0, y - 1) * 0.5) continue; o.position.set(X, y, 0.53); o.updateMatrix(); spots.setMatrixAt(k++, o.matrix); } spots.count = k; spots.frustumCulled = false; this.body.add(spots);
    const bibShape = loop(40, a => [Math.cos(a) * 4.7 * (1 + 0.05 * Math.sin(a * 10)), 2.2 + Math.sin(a) * 3.5 * (1 + 0.05 * Math.sin(a * 10))]), bib = card(bibShape, '#fffaf0', 0.2, 0.14); bib.position.z = 0.6; this.body.add(bib);
    const words = poster(7.6, 1.9, (q, W, H) => { q.fillStyle = '#fffaf0'; q.fillRect(0, 0, W, H); letter(q, sign, W / 2, H * 0.54, W * 0.96, H * 0.82, { font: FONT.show, weight: 400, colour: '#d8392f' }); }, { depth: 0.02, px: 90 }); words.position.set(0, 2.1, 0.86); words.castShadow = false; this.body.add(words);
    this.body.position.z = -1.6;
    // the head: a wide egg with cheeks
    const egg = loop(64, a => { const s = Math.sin(a), c = Math.cos(a); return [c * 6.5 * (1 + (s < 0.1 ? 0.12 * Math.sin(clamp((0.1 - s) / 1.1) * Math.PI) : 0)), HY + s * (s > 0 ? 5 : 5.2)]; });
    if (!croc) for (const s of [-1, 1]) { const ear = new THREE.Group(); ear.add(card(loop(28, a => [Math.cos(a) * 1.35, Math.sin(a) * 1.65]), C.skin, 0.3), flat(new THREE.Mesh(new THREE.CircleGeometry(0.72, 24), paint(C.dark)), 0.34)); ear.position.set(s * 6.9, HY - 0.3, -0.35); this.head.add(ear); }
    else for (const s of [-1, 1]) { const bump = card(loop(28, a => [Math.cos(a) * 2, Math.sin(a) * 2]), C.skin, 0.4); bump.position.set(s * 2.9, HY + 3.6, -0.2); this.head.add(bump); }
    this.head.add(card(egg, C.skin, 0.5, 0.22));
    // the jaw drops in front of it
    this.jaw = new THREE.Group(); const chin = loop(48, a => [Math.cos(a) * (croc ? 5.6 : 4.5), Math.sin(a) * 2.7]), chinLine = cutShape(chin, 0.1, INK); chinLine.position.set(0, -0.2, 0.5); chinLine.castShadow = false; const chinTop = cutShape(chin, 0.12, C.skin); chinTop.position.z = 0.52; chinTop.castShadow = false; this.jaw.add(chinLine, chinTop); this.head.add(this.jaw);
    // one hair. It took a year
    this.hair = new THREE.Group();
    if (croc) for (let i = -2; i <= 2; i++) { const s = card([-0.6, 0, 0, 1.2, 0.6, 0], C.hair, 0.2, 0.12); s.position.set(i * 1.1, -0.35 - Math.abs(i) * 0.2, 0); this.hair.add(s); }
    else { const pts = [[0, -0.6], [0.1, 0.7], [0.75, 1.65], [1.5, 1.35], [1.35, 0.7], [0.85, 0.95]].map(([x, y]) => new THREE.Vector3(x, y, 0)); for (const [r, c, z] of [[0.3, INK, -0.05], [0.18, C.hair, 0.12]] as const) { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, r, 7), paint(c)); m.position.z = z; m.castShadow = true; this.hair.add(m); } if (who === 'twin') this.hair.scale.x = -1; }
    this.hair.position.set(0, HY + 5, 0.1); this.head.add(this.hair);

    // ---- the features, which slide over the head when it turns
    const f = this.face; f.position.z = 0.7; this.head.add(f);
    const ex = croc ? 2.9 : 2.75, ey = croc ? HY + 3.5 : HY + 1.55, er = croc ? 1.25 : 1.45;
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.CircleGeometry(1.35, 28), paint(C.cheek)); c.position.set(s * 5, HY - 1.75, -0.02); c.receiveShadow = true; this.cheeks.push(c); if (!croc) f.add(c);
      const eye = oval(er, er * 1.08, '#ffffff', 0.17); eye.position.set(s * ex, ey, 0); f.add(eye);
      const pu = new THREE.Group(), big = new THREE.Mesh(new THREE.CircleGeometry(er * 0.56, 28), new THREE.MeshBasicMaterial({ color: '#17131f' })), shine = new THREE.Mesh(new THREE.CircleGeometry(er * 0.18, 16), new THREE.MeshBasicMaterial({ color: '#ffffff' })); if (croc) big.scale.x = 0.55; shine.position.set(-er * 0.2, er * 0.22, 0.02); pu.add(big, shine); pu.position.set(s * ex, ey, 0.08); f.add(pu); this.pupils.push(pu);
      // a lid is skin on skin, so only its edge shows
      const lid = (up: boolean) => { const g = new THREE.Group(), geo = new THREE.CircleGeometry(er * 1.17, 36), a = flat(new THREE.Mesh(geo, paint(INK)), 0), b = flat(new THREE.Mesh(geo, paint(C.skin)), 0.02); a.position.y = up ? -0.26 : 0.24; g.add(a, b); g.position.set(s * ex, ey, up ? 0.14 : 0.18); g.userData.y = ey; g.userData.x = s * ex; f.add(g); return g; };
      this.lids.push(lid(true)); this.lows.push(lid(false));
      const w = croc ? 1.5 : 1.25, brow = cutShape([-w, -0.2, -w * 0.5, 0.12, w * 0.5, 0.2, w, 0, w * 0.95, -0.34, 0, -0.26, -w * 0.95, -0.5], 0.08, croc ? C.dark : INK); brow.position.set(s * ex, ey + er + 0.75, 0.3); brow.userData = { x: s * ex, y: ey + er + 0.75, s }; brow.castShadow = false; if (s < 0) brow.scale.x = -1; this.brows.push(brow); f.add(brow);
    }
    this.snout = new THREE.Group();
    if (croc) { for (const s of [-1, 1]) { const n = flat(new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), paint(C.dark)), 0.06); n.scale.y = 0.7; n.position.set(s * 1.1, HY + 0.1, 0.06); this.snout.add(n); } }
    else { const n = oval(0.72, 0.52, C.dark, 0.1); n.position.set(0, HY - 0.35, 0.06); this.snout.add(n); }
    f.add(this.snout);
    // the mouth: a big dark red oval that can be read from the kitchen
    const O = new THREE.CircleGeometry(1, 48); this.rim = new THREE.Mesh(O, paint(INK)); this.hole = new THREE.Mesh(O, new THREE.MeshBasicMaterial({ color: '#8e0f22' })); this.tongue = new THREE.Mesh(O, paint('#ff7f8c')); this.rim.position.z = 0.1; this.hole.position.z = 0.13; this.tongue.position.z = 0.16; f.add(this.rim, this.hole, this.tongue);
    const tooth = (x: number, w: number, h: number) => { const t = cutShape([-w, 0, w, 0, w * 0.92, -h * 0.8, w * 0.5, -h, -w * 0.5, -h, -w * 0.92, -h * 0.8], 0.06, '#ffffff'), l = cutShape([-w - 0.08, 0, w + 0.08, 0, w + 0.05, -h * 0.85, w * 0.55, -h - 0.1, -w * 0.55, -h - 0.1, -w - 0.05, -h * 0.85], 0.02, INK); t.castShadow = l.castShadow = false; t.position.set(x, 0, 0.03); l.position.set(x, 0, 0); this.teeth.add(l, t); };
    if (croc) { for (let i = -2; i <= 2; i++) tooth(i * 1.05, 0.4, i % 2 ? 0.8 : 1.1); const z: number[] = [-2.6, -0.3]; for (let i = -5; i <= 5; i++) z.push(i * 0.5, i % 2 ? 0.75 : 0.05); z.push(2.6, -0.3); this.fangs = cutShape(z, 0.05, '#ffffff'); this.fangs.castShadow = false; this.fangs.position.z = 0.2; f.add(this.fangs); }
    else { tooth(-0.44, 0.4, 0.95); tooth(0.44, 0.4, 0.85); }
    this.teeth.position.set(0, LIP, 0.2); f.add(this.teeth);
    const S = croc ? 3.4 : 2.2, arc = new THREE.CatmullRomCurve3([[-S, 0.55], [-S * 0.72, 0], [-S * 0.35, -0.34], [0, -0.45], [S * 0.35, -0.34], [S * 0.72, 0], [S, 0.55]].map(([x, y]) => new THREE.Vector3(x, y, 0))); this.smile = new THREE.Mesh(new THREE.TubeGeometry(arc, 40, 0.17, 7), paint(INK)); this.smile.position.set(0, LIP - 0.45, 0.16); f.add(this.smile);
    // two hands in fists, with a thumb that has plans
    for (const s of [-1, 1]) {
      const h = new THREE.Group(); h.add(card(loop(60, a => { const q = Math.sin(a) < -0.1 ? 1 + 0.06 * Math.abs(Math.sin(a * 4)) : 1; return [Math.cos(a) * 1.8 * q, Math.sin(a) * 1.6 * q]; }), C.hand, 0.4, 0.18));
      const th = card(loop(28, a => [Math.cos(a) * 0.72, Math.sin(a) * 1.35]), C.hand, 0.2, 0.17); th.position.set(-s * 0.75, 1.75, 0.3); th.rotation.z = s * 0.15; h.add(th);
      const nail = flat(new THREE.Mesh(new THREE.CircleGeometry(0.4, 20), paint('#fff0e4')), 0.54); nail.position.set(-s * 0.75, 2.35, 0.54); h.add(nail);
      for (const x of [-0.75, 0, 0.75]) { const l = flat(new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.85), paint(INK)), 0.42); l.position.set(x, -0.95, 0.42); h.add(l); }
      this.hands.push(h); const arm = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.3), [corrugated(), corrugated(), paint(C.suit), paint(C.suit), paint(C.suit), paint(C.suit)]); arm.castShadow = true; this.arms.push(arm); this.g.add(arm, h);
    }
    this.g.add(this.body, this.head); this.set(0);
  }
  /** middle of the open mouth, in the world */
  mouth(out: { x: number; y: number; z: number }) { const n = this.now, s = this.size; out.x = this.g.position.x + (n.yaw * 1.6 - n.roll * 0.5) * s; out.y = this.g.position.y + (LIP - 0.5 - 1.6 * n.open + n.pitch * 0.9 + n.bounce) * s; out.z = this.g.position.z + 1.1 * s; return out; }
  /** the tip of the nose, for one pea */
  nose(out: { x: number; y: number; z: number }) { this.mouth(out); out.y = this.g.position.y + (HY - 0.1 + this.now.bounce) * this.size; out.z += 0.4; return out; }
  update(dt: number) {
    const n = this.now, w = this.want, k = 13; for (const q of ['smile', 'tight', 'lid', 'low', 'up', 'mad', 'lookX', 'lookY', 'cross', 'yaw', 'pitch', 'roll', 'puff', 'belly'] as const) n[q] = damp(n[q], w[q], q === 'yaw' ? 24 : q === 'puff' || q === 'belly' ? 8 : k, dt);
    n.open = w.open; n.bounce = w.bounce; for (const h of ['l', 'r'] as const) for (let i = 0; i < 3; i++) n[h][i] = damp(n[h][i]!, w[h][i]!, 15, dt);
    this.set(dt);
  }
  private set(_: number) {
    const n = this.now, o = clamp(n.open, 0, 1.25), ry = 2.3 * o, rx = (this.wide - 0.75) + 0.75 * Math.min(1, o) + n.puff * 0.1, wideTight = 1 - n.tight * 0.45;
    this.head.position.set(n.yaw * 0.5, n.bounce + n.pitch * 0.35, 0); this.head.rotation.z = n.roll; this.head.scale.set(1 + n.puff * 0.035, 1 + o * 0.015, 1);
    this.face.position.x = n.yaw * 1.15; this.face.position.y = n.pitch * 0.6;
    this.jaw.position.set(n.yaw * 0.8, HY - 3.05 - o * 1.55 + n.pitch * 0.2, 0); this.jaw.scale.x = 1 + n.puff * 0.1;
    const shut = o < 0.05; this.rim.visible = this.hole.visible = this.tongue.visible = this.teeth.visible = !shut; this.smile.visible = shut; if (this.fangs) this.fangs.visible = !shut;
    if (!shut) { const cy = LIP - ry; this.rim.scale.set(rx + 0.24, ry + 0.24, 1); this.rim.position.y = cy; this.hole.scale.set(rx, ry, 1); this.hole.position.y = cy; this.tongue.scale.set(rx * 0.6, ry * 0.4, 1); this.tongue.position.y = cy - ry * 0.52; const t = Math.min(1, o * 1.6); this.teeth.scale.set(1, t, 1); this.teeth.position.y = LIP + 0.03; if (this.fangs) { this.fangs.scale.set(rx / 3.7, t, 1); this.fangs.position.y = cy - ry * 0.86; } }
    else { this.smile.scale.set(wideTight, (n.smile < 0 ? Math.min(-0.12, n.smile) : Math.max(0.12, n.smile)) * (1 - n.tight * 0.8), 1); this.smile.position.x = n.tight * Math.sin(n.puff * 9) * 0.08; }
    this.pupils.forEach((p, i) => { const L = this.lids[i]!.userData as { x: number; y: number }, s = i ? 1 : -1; p.position.x = L.x + n.lookX * 0.62 - s * n.cross * 0.72; p.position.y = L.y + n.lookY * 0.62; });
    for (const l of this.lids) { l.visible = n.lid > 0.06; l.position.y = (l.userData.y as number) + (1 - n.lid) * 2.9; } for (const l of this.lows) { l.visible = n.low > 0.06; l.position.y = (l.userData.y as number) - (1 - n.low) * 2.9; }
    for (const b of this.brows) { const s = b.userData.s as number; b.position.y = (b.userData.y as number) + n.up * 0.7 - Math.abs(n.mad) * 0.15; b.rotation.z = s * n.mad * 0.7; }
    this.cheeks.forEach(c => c.scale.setScalar(1 + n.puff * 0.5)); this.hair.rotation.z = -n.yaw * 0.25 - n.roll - o * 0.12; this.hair.scale.y = 1 + n.pitch * 0.1 + o * 0.12;
    this.body.scale.set(1 + n.belly * 0.22, 1 + n.belly * 0.04, 1); this.body.position.y = n.bounce * 0.7;
    ([n.l, n.r] as const).forEach((q, i) => { const h = this.hands[i]!, a = this.arms[i]!, s = i ? 1 : -1, up = q[1] > 4.5, x0 = s * 6, y0 = 3.2 + n.bounce * 0.7; h.position.set(q[0], q[1] + n.bounce * 0.4, up ? 1.7 : 0.5); h.rotation.z = q[2]; const dx = h.position.x - x0, dy = h.position.y - y0; a.position.set(x0 + dx / 2, y0 + dy / 2, up ? 1.2 : -1.2); a.rotation.z = Math.atan2(dy, dx); a.scale.set(Math.max(0.5, Math.hypot(dx, dy)), 2.1, 1); });
  }
}
