import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { Pen } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';
import type { Game } from '../game';
import { bunting, cutShape, disc, FONT, letter, paint, poster, rope, sign, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { crowd, judges } from '../world/sets';

/** A long circus tent: choir risers on the left, a sawdust runway with distances to the right. */
/** `u` is world units in a metre, `end` is where the runway stops. A crowd gets a shorter tent so that everybody stays big on the screen */
export const M = { u: 0.64, end: 58 };
export const ROOF = 9.2;
export const POLES = [11, 25.6, 40.2, 54.8];
/** how far up the ceiling is on the evening when everybody walks on it */
export const CEIL = 8;
/** between the poles there is room for four attractions, and nobody knows which one stands where tonight */
const SLOTS = [6.4, 17.6, 33.2, 47.2];

/** something to crash into on the way: a place in the world, and what happens there */
export interface Target { id: string; x: number; y: number; z: number; r: number; hit(): void }

const TUBIST: Doodle = new Pen(8, 61).scrub(6, 80, 330, 430, 640, 800, 6).oval(0, 22, 480, 620, 200, 230).line(3, 70, 640, 640, 800, 560, 800, 300).oval(3, 60, 800, 220, 120, 70).oval(0, 16, 800, 210, 160, 100).line(0, 26, 300, 420, 660, 400).line(1, 60, 380, 360, 570, 350).eyes([410, 540, 56], [540, 535, 50]).done();
const DRUMMER: Doodle = new Pen(9, 62).scrub(2, 90, 320, 380, 680, 760, 6).oval(0, 22, 500, 570, 230, 240).line(0, 26, 360, 320, 640, 315).line(7, 80, 410, 260, 590, 255).line(0, 24, 400, 690, 500, 730, 610, 680).eyes([420, 500, 66], [580, 505, 58]).done();

const CAKE: Doodle = new Pen(7, 63).scrub(8, 90, 300, 640, 700, 800, 5).scrub(11, 80, 360, 450, 640, 600, 4).line(0, 22, 250, 620, 250, 840, 750, 840, 750, 620, 250, 620).line(0, 22, 340, 610, 340, 420, 660, 420, 660, 610).line(1, 34, 270, 660, 340, 710, 420, 660, 500, 715, 580, 660, 660, 710, 735, 660).line(3, 30, 440, 410, 440, 300).line(5, 30, 560, 410, 560, 290).dot(2, 50, 440, 270).dot(2, 50, 560, 260).done();
const BATH: Doodle = new Pen(7, 64).scrub(11, 90, 260, 560, 740, 740, 5).line(0, 24, 170, 520, 840, 520, 780, 760, 640, 800, 340, 800, 230, 750, 180, 530).line(0, 26, 320, 800, 290, 870).line(0, 26, 680, 800, 710, 870).line(5, 50, 240, 500, 340, 470, 430, 500, 530, 465, 640, 500, 760, 475).line(3, 60, 560, 430, 640, 400).dot(2, 36, 690, 410).line(0, 24, 800, 510, 830, 380, 760, 370).done();
/** the owner of this nose has a cold, and the tent is full of feathers */
const NOSE: Doodle = new Pen(9, 65).scrub(8, 130, 380, 250, 620, 560, 5).scrub(8, 120, 250, 560, 750, 720, 4).line(0, 26, 400, 80, 385, 330, 330, 500, 215, 580, 205, 720, 300, 790, 400, 740, 500, 800, 600, 740, 700, 790, 795, 720, 785, 580, 670, 500, 615, 330, 600, 80).oval(0, 60, 345, 690, 46, 34).oval(0, 60, 655, 690, 46, 34).line(9, 70, 480, 870, 330, 850, 170, 930).line(9, 70, 520, 870, 670, 850, 830, 930).done();

export interface Tent { reg: Puppet; dot: Puppet; band: Puppet[]; fans: Puppet[]; drum: THREE.Group; bulbs: THREE.Group[]; flag: { o: THREE.Group; cloth: THREE.Mesh }; targets: Target[]; judges: Target; lamp: THREE.SpotLight; beam: THREE.Mesh; fan: { o: THREE.Group; blades: THREE.Group } | null; nose: THREE.Mesh | null }

export function tent(g: Game, stand: { x0: number; rows: number; deep: number; step: number }, odd: string): Tent {
  const roof = odd === 'roof';
  const w = g.world, X0 = -34, X1 = 92, W = X1 - X0;
  // canvas wall: fat stripes with a painted shadow under the roof
  const wall = poster(W, 30, (c, a, b) => {
    const n = 42; for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? '#f6ead0' : '#2b8c87'; c.fillRect((i * a) / n, 0, a / n + 1, b); }
    const s = c.createLinearGradient(0, 0, 0, b); s.addColorStop(0, 'rgba(20,50,70,.85)'); s.addColorStop(0.5, 'rgba(20,50,70,.5)'); s.addColorStop(0.68, 'rgba(20,50,70,.12)'); s.addColorStop(0.84, 'rgba(20,50,70,0)'); s.addColorStop(1, 'rgba(20,50,70,.25)'); c.fillStyle = s; c.fillRect(0, 0, a, b);
  }, { px: 16, depth: 0.3 });
  wall.castShadow = false; w.add(wall, (X0 + X1) / 2, -0.3, -8.4);
  const saw = slab(W, 0.6, 34, '#e3a95f'); saw.castShadow = false; w.add(saw, (X0 + X1) / 2, -0.6, 6);
  // good advice, painted by somebody with experience
  const advice = g.rng.shuffle(['NO PINS', 'NO CACTI', 'MIND THE JUDGES', 'BREATHE IN', 'HOLD ON TO YOUR HAT', 'NO REFUNDS', 'NO HEDGEHOGS', 'LEAVE BY THE DOOR']);
  [-7.5, 4.6, 18.3, 33, 47.5].forEach((x, i) => { const b = i % 2 ? '#e5342b' : '#ffc61a', o = sign(advice[i]!, 5, 1.35, { bg: b, colour: i % 2 ? '#fffaf0' : '#1d1a26', font: FONT.show }); o.castShadow = false; o.rotation.z = i % 2 ? 0.03 : -0.035; w.add(o, x, roof ? 3.5 : 6.1, -7.9); });
  // everything people stand on hangs together, so that one evening it can hang from the ceiling
  const deck = new THREE.Group(), on = (o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); deck.add(o); }; w.set.add(deck);
  if (roof) { deck.scale.y = -1; deck.position.y = CEIL; const top = slab(W, 0.5, 13, '#e3a95f'); top.castShadow = false; on(top, (X0 + X1) / 2, -0.52, -2.2); }
  // the runway, with a line across it every five metres
  const run = slab(M.end + 1, 0.05, 8.4, '#f6d594', { raw: true }); run.castShadow = false; on(run, M.end / 2 + 0.5, 0, 0.3);
  for (let m = 0; m * M.u <= M.end; m += 5) { const big = m % 10 === 0, l = slab(m ? (big ? 0.12 : 0.06) : 0.3, 0.02, 8.4, m ? '#c98a45' : TINT.red, { raw: true }); l.castShadow = false; on(l, m * M.u, 0.045, 0.3); }
  // numbers painted on the floor, stretched so that they look right from the sofa
  for (let m = 10; m * M.u <= M.end; m += 10) {
    const c = poster(2.6, 0.9, (q, a, b) => { q.fillStyle = '#f6d594'; q.fillRect(0, 0, a, b); letter(q, String(m), a / 2, b * 0.55, a * 0.9, b * 1.05, { colour: '#c0702c' }); }, { px: 90, depth: 0.02 });
    const f = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.7), (c.material as THREE.Material[])[4]!); c.geometry.dispose(); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; if (roof) f.scale.y = -1; on(f, m * M.u + 1.45, 0.06, 3.1);
  }
  // choir risers
  const wide = -stand.x0 + 0.2, cols = ['#8d2f5c', '#a63a6b', '#c04c7e', '#d76791'];
  for (let r = 0; r < stand.rows; r++) { const h = 0.45 + r * stand.step, b = slab(wide, h, stand.deep, cols[r % cols.length]!); on(b, stand.x0 / 2 - 0.3, 0, 1.5 - r * stand.deep); const lip = slab(wide, 0.1, 0.1, TINT.gold, { raw: true }); on(lip, stand.x0 / 2 - 0.3, h - 0.05, 1.5 - r * stand.deep + stand.deep / 2); }
  // barber poles hold the roof up, and get in the way
  for (const x of [-15.5, ...POLES, 69]) {
    const t = document.createElement('canvas'); t.width = 64; t.height = 64; const c = t.getContext('2d')!; c.fillStyle = '#fff6e2'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#d8392f'; for (const o of [-64, 0, 64]) { c.beginPath(); c.moveTo(o, 64); c.lineTo(o + 32, 64); c.lineTo(o + 96, 0); c.lineTo(o + 64, 0); c.fill(); }
    const tex = new THREE.CanvasTexture(t); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 22); tex.colorSpace = THREE.SRGBColorSpace;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 30, 14), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })); p.castShadow = p.receiveShadow = true; if (roof) p.position.y = 0; w.add(p, x, 15, -4.2);
    const ft = disc(0.75, 0.3, TINT.gold, 24); w.add(ft, x, 0.3, -4.2);
  }
  // strings of flags and bulbs at roof height: this is what the flyers bounce off
  const bulbs: THREE.Group[] = [];
  const xs = [-15.5, -2.5, ...POLES, 69];
  if (!roof) for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i]!, b = xs[i + 1]!; w.add(bunting([a, ROOF + 2.4, -4.4], [b, ROOF + 2.4, -4.4], Math.round((b - a) * 1.05), ['#e5342b', '#ffc61a', '#fffaf0', '#f56fae']));
    const s = new THREE.Group(), n = Math.round((b - a) / 1.5); s.add(rope(Array.from({ length: 7 }, (_, k) => [a + ((b - a) * k) / 6, -Math.sin((k / 6) * Math.PI) * 0.9, 0] as [number, number, number]), 0.03));
    for (let k = 1; k < n; k++) { const m = new THREE.Mesh(BULB, GLOW); m.position.set(a + ((b - a) * k) / n, -Math.sin((k / n) * Math.PI) * 0.9 - 0.2, 0); s.add(m); }
    w.add(s, 0, ROOF + 0.9, 0.2); bulbs.push(s);
  }
  w.every((_, t) => { bulbs.forEach((s, i) => { s.position.z = 0.2 + Math.sin(t * 1.2 + i * 2) * 0.12; }); });
  // the people who have to sit through it
  const n = g.players.length, big = n > 20, fans = ([[11.8, 15.8, 7], [20.4, 24.4, 8], [27.4, 30.2, 5], [36.2, 39, 5], [42, 44.2, 4], [50.4, 53.2, 5]] as const).flatMap(([x0, x1, k]) => crowd(w, big ? Math.ceil(k * 0.6) : k, { x0, x1, z: -5.4, rows: 1, scale: 0.85 }));
  // the attractions. The judges are always near the start, because that is where the danger is
  const rng = g.rng, spare = ['cake', 'gong', 'bath'], old = g.memo('blow.lately', () => ({ l: [] as string[] })), fresh = rng.shuffle(spare.filter(q => !old.l.includes(q))), pick = [...fresh, ...rng.shuffle(spare.filter(q => old.l.includes(q)))].slice(0, 2); old.l = pick;
  const rest = rng.shuffle(['band', ...pick]), first = rng.int(0, 1), plan = [...rest]; plan.splice(first, 0, 'judges'); const at = (id: string) => SLOTS[plan.indexOf(id)]!, JUDGES = at('judges'), DRUM = at('band');
  const targets: Target[] = [], pan = () => 0;
  judges(w, JUDGES, -3.7);
  const reg = w.extra(REGINALD, '#24305e'), dot = w.extra(DOT, '#ff7f1f'); reg.scale = 1.25; dot.scale = 1.12; reg.place(JUDGES - 1.05, 0.25, -4.7); dot.place(JUDGES + 1.05, 0.25, -4.7); dot.face = -1; reg.mood = dot.mood = 'idle';
  const boss: Target = { id: 'judges', x: JUDGES - 0.6, y: 1.5, z: -3.6, r: 1.1, hit() {
    reg.punch(-0.5); reg.jolt(0.6); reg.mood = 'flail'; dot.mood = 'cheer'; g.later(1.5, () => { reg.mood = 'dizzy'; }); g.later(3.2, () => { reg.mood = dot.mood = 'idle'; });
    w.bits.burst('paper', JUDGES, 1.8, -3, 26, { colours: ['#fffaf0', '#f3e6cd'], speed: 5, floor: 0.05 }); w.bits.burst('drop', JUDGES - 0.8, 1.8, -3, 14, { colours: ['#9b5a2b'], speed: 4, up: 6 }); g.play('crash', { vol: 0.8 }); g.play('gasp'); w.shake(0.25);
  } };
  for (const id of pick) {
    const x = at(id); let wob = 0; const table = slab(3.4, 0.5, 1.6, id === 'bath' ? '#1fa7c9' : '#8a3fd1'); w.add(table, x, 0, -4.7);
    if (id === 'gong') {
      const o = new THREE.Group(); for (const q of [-1.35, 1.35]) { const p = slab(0.16, 3.2, 0.16, TINT.red, { raw: true }); p.position.x = q; o.add(p); } const bar = slab(3.1, 0.16, 0.16, TINT.red, { raw: true }); bar.position.y = 3.1; o.add(bar);
      const d = new THREE.Group(), plate = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.12, 36), paint('#f0b429', 0.45)), boss2 = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 10), paint('#ffd76a', 0.4)); plate.rotation.x = Math.PI / 2; plate.castShadow = true; boss2.scale.z = 0.4; boss2.position.z = 0.06; d.add(plate, boss2); d.position.y = 1.7; o.add(d); w.add(o, x, 0.5, -4.6);
      w.every((dt, t) => { wob = Math.max(0, wob - dt * 0.5); d.rotation.y = Math.sin(t * 17) * wob * 0.9; });
      targets.push({ id, x, y: 2, z: -3.6, r: 1.1, hit() { wob = 1; g.play('cymbal', { vol: 0.7, rate: 0.6, pan: pan() }); g.play('bell', { vol: 0.6, rate: 0.45 }); w.bits.burst('star', x, 2.4, -3.4, 12, { colours: ['#ffc61a', '#ffffff'], speed: 6 }); w.shake(0.2); for (const f of fans) f.jolt(0.3); } });
    } else {
      const p = w.prop(id === 'cake' ? CAKE : BATH, id === 'cake' ? 2.6 : 1.9, x, 0.45, -4.3); w.every((dt, t) => { wob = Math.max(0, wob - dt * 1.1); p.mesh.scale.set(1 + Math.sin(t * 26) * wob * 0.16, 1 - Math.sin(t * 26) * wob * 0.22, 1); });
      targets.push({ id, x, y: 1.5, z: -3.6, r: 1.1, hit() { wob = 1; if (id === 'cake') { w.bits.burst('splat', x, 2, -3.2, 14, { colours: ['#fffaf0', '#f062a6', '#ff8fc0'], speed: 6, up: 7, size: 0.5, floor: 0.06, life: 3 }); g.play('splat', { vol: 0.8 }); } else { w.bits.burst('drop', x, 1.8, -3.2, 26, { colours: ['#7fd4ec', '#c9f1fb', '#ffffff'], speed: 5, up: 9, size: 0.3 }); w.bits.burst('dot', x, 2, -3.2, 10, { colours: ['#ffffff', '#dff6fd'], speed: 2, up: 3, gravity: -1, life: 2.4, size: 0.3 }); g.play('splash', { vol: 0.8 }); } w.shake(0.15); } });
    }
  }
  // the band
  const stage = slab(5, 0.5, 2.2, '#24305e'); w.add(stage, DRUM, 0, -5);
  const drum = new THREE.Group(); const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.8, 36), paint('#d8392f')); shell.rotation.x = Math.PI / 2; shell.castShadow = true; drum.add(shell);
  const skin = poster(2.3, 2.3, (c, a, b) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, a, b); letter(c, 'The', a / 2, b * 0.3, a * 0.4, b * 0.13, { font: FONT.show, weight: 400 }); letter(c, 'Puffins', a / 2, b * 0.52, a * 0.78, b * 0.27, { font: FONT.show, weight: 400, colour: '#d8392f' }); }), face = new THREE.Mesh(new THREE.CircleGeometry(1.08, 36), (skin.material as THREE.Material[])[4]!); skin.geometry.dispose(); face.position.z = 0.42; drum.add(face);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.13, 0.09, 8, 40), paint(TINT.gold)); hoop.position.z = 0.4; drum.add(hoop); w.add(drum, DRUM, 1.66, -4.4);
  const d = w.extra(DRUMMER, '#e5342b'), t = w.extra(TUBIST, '#23994a'); d.place(DRUM + 1.75, 0.5, -4.8); d.face = -1; t.place(DRUM - 1.9, 0.5, -4.8); d.scale = t.scale = 1; d.mood = t.mood = 'dance';
  const band = [d, t];
  targets.push({ id: 'band', x: DRUM, y: 1.5, z: -3.3, r: 1, hit() { g.play('drum', { rate: 0.7 }); g.play('cymbal', { vol: 0.5 }); drum.userData.k = 1; w.bits.burst('star', DRUM, 2, -3, 10); for (const u of band) u.punch(0.4); } });
  // the record, wherever it is tonight
  const o = new THREE.Group(), pole = slab(0.11, 3.1, 0.11, TINT.paper, { raw: true }); o.add(pole); const cloth = cutShape([0, 0, 1.6, 0.42, 0, 0.84], 0.05, TINT.gold); cloth.position.set(0.05, 2.2, 0); o.add(cloth); const knob = new THREE.Mesh(BULB, paint(TINT.gold)); knob.position.y = 3.15; o.add(knob); o.visible = false; on(o, 0, 0, -3.1);
  w.every((_, q) => { cloth.rotation.y = Math.sin(q * 3) * 0.25; });
  // the lamp that finds the winner. It is here from the start, because switching on a new one makes a slow laptop stumble
  const lamp = new THREE.SpotLight('#fff3c4', 0, 0, 0.2, 0.5, 0); w.set.add(lamp, lamp.target);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 1.9, 1, 28, 1, true), new THREE.MeshBasicMaterial({ color: '#fff0b8', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); beam.visible = false; beam.frustumCulled = false; w.set.add(beam);
  let fan: Tent['fan'] = null, nose: THREE.Mesh | null = null;
  if (odd === 'wind') {
    const o = new THREE.Group(), blades = new THREE.Group(), hoop = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.16, 8, 40), paint('#2563d9')), back = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.05, 6, 30), paint('#2563d9'));
    for (let i = 0; i < 4; i++) { const b = slab(0.95, 1.95, 0.08, ['#ffc61a', '#e5342b'][i % 2]!); b.geometry.translate(0.18, 0.15, 0); b.rotation.z = (i * Math.PI) / 2; b.rotateY(0.45); blades.add(b); }
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), paint('#fffaf0')); blades.add(nut); back.position.z = 0.25; hoop.position.z = 0.2; const head = new THREE.Group(); head.add(blades, hoop, back); for (let i = 0; i < 6; i++) { const s = slab(0.05, 4.4, 0.05, '#2563d9', { raw: true }); s.geometry.translate(0, -2.2, 0); s.rotation.z = (i * Math.PI) / 6; s.position.z = 0.32; s.castShadow = false; head.add(s); } head.position.y = 3.3; o.add(head);
    const post = slab(0.34, 1.3, 0.34, TINT.ink, { raw: true }), foot = slab(1.9, 0.34, 1.5, '#e5342b'); foot.position.y = 0.3; o.add(post, foot); for (const x of [-0.7, 0.7]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.7, 18), paint(TINT.ink)); wh.rotation.x = Math.PI / 2; wh.position.set(x, 0.32, 0); o.add(wh); }
    w.add(o, 6, 0, -2.6); fan = { o, blades };
  }
  if (odd === 'sneeze') { const p = w.prop(NOSE, 7.4, 0, 1.5, -6.3, { res: 384 }); nose = p.mesh; }
  return { targets, judges: boss, lamp, beam, fan, nose, reg, dot, band, fans, drum, bulbs, flag: { o, cloth } };
}
const BULB = new THREE.SphereGeometry(0.17, 10, 8); BULB.userData.keep = true;
const GLOW = new THREE.MeshBasicMaterial({ color: '#ffe9a0' }); GLOW.userData.keep = true;
