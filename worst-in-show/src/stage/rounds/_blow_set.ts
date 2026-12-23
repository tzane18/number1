import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { Pen } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';
import type { Game } from '../game';
import { bunting, cutShape, disc, FONT, letter, paint, poster, rope, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { crowd, judges } from '../world/sets';

/** A long circus tent: choir risers on the left, a sawdust runway with distances to the right. */
/** `u` is world units in a metre, `end` is where the runway stops. A crowd gets a shorter tent so that everybody stays big on the screen */
export const M = { u: 0.64, end: 58 };
export const ROOF = 9.2;
export const POLES = [11, 25.6, 40.2, 54.8];
export const JUDGES = 6.4, DRUM = 17.6;

const TUBIST: Doodle = new Pen(8, 61).scrub(6, 80, 330, 430, 640, 800, 6).oval(0, 22, 480, 620, 200, 230).line(3, 70, 640, 640, 800, 560, 800, 300).oval(3, 60, 800, 220, 120, 70).oval(0, 16, 800, 210, 160, 100).line(0, 26, 300, 420, 660, 400).line(1, 60, 380, 360, 570, 350).eyes([410, 540, 56], [540, 535, 50]).done();
const DRUMMER: Doodle = new Pen(9, 62).scrub(2, 90, 320, 380, 680, 760, 6).oval(0, 22, 500, 570, 230, 240).line(0, 26, 360, 320, 640, 315).line(7, 80, 410, 260, 590, 255).line(0, 24, 400, 690, 500, 730, 610, 680).eyes([420, 500, 66], [580, 505, 58]).done();

export interface Tent { reg: Puppet; dot: Puppet; band: Puppet[]; fans: Puppet[]; drum: THREE.Group; bulbs: THREE.Group[]; flag: { o: THREE.Group; cloth: THREE.Mesh } ; tiers: number }

export function tent(g: Game, stand: { x0: number; rows: number; deep: number; step: number }): Tent {
  const w = g.world, X0 = -34, X1 = 92, W = X1 - X0;
  // canvas wall: fat stripes with a painted shadow under the roof
  const wall = poster(W, 30, (c, a, b) => {
    const n = 42; for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? '#f6ead0' : '#2b8c87'; c.fillRect((i * a) / n, 0, a / n + 1, b); }
    const s = c.createLinearGradient(0, 0, 0, b); s.addColorStop(0, 'rgba(20,50,70,.85)'); s.addColorStop(0.5, 'rgba(20,50,70,.5)'); s.addColorStop(0.68, 'rgba(20,50,70,.12)'); s.addColorStop(0.84, 'rgba(20,50,70,0)'); s.addColorStop(1, 'rgba(20,50,70,.25)'); c.fillStyle = s; c.fillRect(0, 0, a, b);
  }, { px: 16, depth: 0.3 });
  wall.castShadow = false; w.add(wall, (X0 + X1) / 2, -0.3, -8.4);
  const saw = slab(W, 0.6, 34, '#e3a95f'); saw.castShadow = false; w.add(saw, (X0 + X1) / 2, -0.6, 6);
  // the runway, with a line across it every five metres
  const run = slab(M.end + 1, 0.05, 8.4, '#f6d594', { raw: true }); run.castShadow = false; w.add(run, M.end / 2 + 0.5, 0, 0.3);
  for (let m = 0; m * M.u <= M.end; m += 5) { const big = m % 10 === 0, l = slab(m ? (big ? 0.12 : 0.06) : 0.3, 0.02, 8.4, m ? '#c98a45' : TINT.red, { raw: true }); l.castShadow = false; w.add(l, m * M.u, 0.045, 0.3); }
  // numbers painted on the floor, stretched so that they look right from the sofa
  for (let m = 10; m * M.u <= M.end; m += 10) {
    const c = poster(2.6, 0.9, (q, a, b) => { q.fillStyle = '#f6d594'; q.fillRect(0, 0, a, b); letter(q, String(m), a / 2, b * 0.55, a * 0.9, b * 1.05, { colour: '#c0702c' }); }, { px: 90, depth: 0.02 });
    const f = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.7), (c.material as THREE.Material[])[4]!); c.geometry.dispose(); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; w.add(f, m * M.u + 1.45, 0.06, 3.1);
  }
  // choir risers
  const wide = -stand.x0 + 0.2, cols = ['#8d2f5c', '#a63a6b', '#c04c7e', '#d76791'];
  for (let r = 0; r < stand.rows; r++) { const h = 0.45 + r * stand.step, b = slab(wide, h, stand.deep, cols[r % cols.length]!); w.add(b, stand.x0 / 2 - 0.3, 0, 1.5 - r * stand.deep); const lip = slab(wide, 0.1, 0.1, TINT.gold, { raw: true }); w.add(lip, stand.x0 / 2 - 0.3, h - 0.05, 1.5 - r * stand.deep + stand.deep / 2); }
  // barber poles hold the roof up, and get in the way
  for (const x of [-15.5, ...POLES, 69]) {
    const t = document.createElement('canvas'); t.width = 64; t.height = 64; const c = t.getContext('2d')!; c.fillStyle = '#fff6e2'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#d8392f'; for (const o of [-64, 0, 64]) { c.beginPath(); c.moveTo(o, 64); c.lineTo(o + 32, 64); c.lineTo(o + 96, 0); c.lineTo(o + 64, 0); c.fill(); }
    const tex = new THREE.CanvasTexture(t); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 22); tex.colorSpace = THREE.SRGBColorSpace;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 30, 14), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })); p.castShadow = p.receiveShadow = true; w.add(p, x, 15, -4.2);
    const ft = disc(0.75, 0.3, TINT.gold, 24); w.add(ft, x, 0.3, -4.2);
  }
  // strings of flags and bulbs at roof height: this is what the flyers bounce off
  const bulbs: THREE.Group[] = [];
  const xs = [-15.5, -2.5, ...POLES, 69];
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i]!, b = xs[i + 1]!; w.add(bunting([a, ROOF + 2.4, -4.4], [b, ROOF + 2.4, -4.4], Math.round((b - a) * 1.05), ['#e5342b', '#ffc61a', '#fffaf0', '#f56fae']));
    const s = new THREE.Group(), n = Math.round((b - a) / 1.5); s.add(rope(Array.from({ length: 7 }, (_, k) => [a + ((b - a) * k) / 6, -Math.sin((k / 6) * Math.PI) * 0.9, 0] as [number, number, number]), 0.03));
    for (let k = 1; k < n; k++) { const m = new THREE.Mesh(BULB, GLOW); m.position.set(a + ((b - a) * k) / n, -Math.sin((k / n) * Math.PI) * 0.9 - 0.2, 0); s.add(m); }
    w.add(s, 0, ROOF + 0.9, 0.2); bulbs.push(s);
  }
  w.every((_, t) => { bulbs.forEach((s, i) => { s.position.z = 0.2 + Math.sin(t * 1.2 + i * 2) * 0.12; }); });
  // the people who have to sit through it
  const n = g.players.length, fans = [...crowd(w, n > 20 ? 5 : 7, { x0: 11.8, x1: 15.8, z: -5.4, rows: 1, scale: 0.85 }), ...crowd(w, n > 20 ? 5 : 8, { x0: 20.4, x1: 24.4, z: -5.4, rows: 1, scale: 0.85 }), ...crowd(w, n > 20 ? 6 : 9, { x0: 27.5, x1: 38, z: -5.4, rows: 1, scale: 0.85 }), ...crowd(w, n > 20 ? 3 : 7, { x0: 42, x1: 53, z: -5.4, rows: 1, scale: 0.85 })];
  judges(w, JUDGES, -3.7);
  const reg = w.extra(REGINALD, '#24305e'), dot = w.extra(DOT, '#ff7f1f'); reg.scale = 1.25; dot.scale = 1.12; reg.place(JUDGES - 1.05, 0.25, -4.7); dot.place(JUDGES + 1.05, 0.25, -4.7); dot.face = -1; reg.mood = dot.mood = 'idle';
  // the band
  const stage = slab(5, 0.5, 2.2, '#24305e'); w.add(stage, DRUM, 0, -5);
  const drum = new THREE.Group(); const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.8, 36), paint('#d8392f')); shell.rotation.x = Math.PI / 2; shell.castShadow = true; drum.add(shell);
  const skin = poster(2.3, 2.3, (c, a, b) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, a, b); letter(c, 'The', a / 2, b * 0.3, a * 0.4, b * 0.13, { font: FONT.show, weight: 400 }); letter(c, 'Puffins', a / 2, b * 0.52, a * 0.78, b * 0.27, { font: FONT.show, weight: 400, colour: '#d8392f' }); }), face = new THREE.Mesh(new THREE.CircleGeometry(1.08, 36), (skin.material as THREE.Material[])[4]!); skin.geometry.dispose(); face.position.z = 0.42; drum.add(face);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.13, 0.09, 8, 40), paint(TINT.gold)); hoop.position.z = 0.4; drum.add(hoop); w.add(drum, DRUM, 1.66, -4.4);
  const d = w.extra(DRUMMER, '#e5342b'), t = w.extra(TUBIST, '#23994a'); d.place(DRUM + 1.75, 0.5, -4.8); d.face = -1; t.place(DRUM - 1.9, 0.5, -4.8); d.scale = t.scale = 1; d.mood = t.mood = 'dance';
  // the record, wherever it is tonight
  const o = new THREE.Group(), pole = slab(0.11, 3.1, 0.11, TINT.paper, { raw: true }); o.add(pole); const cloth = cutShape([0, 0, 1.6, 0.42, 0, 0.84], 0.05, TINT.gold); cloth.position.set(0.05, 2.2, 0); o.add(cloth); const knob = new THREE.Mesh(BULB, paint(TINT.gold)); knob.position.y = 3.15; o.add(knob); o.visible = false; w.add(o, 0, 0, -3.1);
  w.every((_, q) => { cloth.rotation.y = Math.sin(q * 3) * 0.25; });
  return { reg, dot, band: [d, t], fans, drum, bulbs, flag: { o, cloth }, tiers: stand.rows };
}
const BULB = new THREE.SphereGeometry(0.17, 10, 8); BULB.userData.keep = true;
const GLOW = new THREE.MeshBasicMaterial({ color: '#ffe9a0' }); GLOW.userData.keep = true;
