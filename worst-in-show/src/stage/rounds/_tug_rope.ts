import * as THREE from 'three';
import { clamp, lerp } from '../../shared/rng';
import type { World } from '../world/world';
import { cutShape, disc, letter, paint, poster } from '../world/kit';

/** Whatever the two teams are pulling on. `g` follows the middle of the pull. */
export interface Line {
  g: THREE.Group;
  /** how far above the hands the top of it is, for anything that wants to sit down */
  perch: number;
  /** a new one for every pull */
  fresh(n: number): void;
  /** 0 to 1: how close it is to giving up */
  taut(k: number): void;
  /** it is over. `dir` is where the winners are, `floor` where the losers land */
  snap(dir: 1 | -1, floor: number): void;
  update(dt: number, v: number, t: number): void;
}

/** A proper rope with a red handkerchief in the middle. */
export function hemp(w: World, len: number, hand: number): Line {
  const g = new THREE.Group(), cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, len, 10), new THREE.MeshStandardMaterial({ map: ropeTex(len), roughness: 1 }));
  cyl.rotation.z = Math.PI / 2; cyl.castShadow = true; g.add(cyl);
  const hanky = cutShape([-0.4, 0.14, 0.4, 0.14, 0.33, -0.6, 0.02, -1.15, -0.3, -0.65], 0.05, '#e5342b'); hanky.position.z = 0.1; g.add(hanky);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), paint('#e5342b')); knot.castShadow = true; g.add(knot);
  g.position.set(0, hand, 0); w.set.add(g); let k = 0;
  return { g, perch: 0.08, fresh() { k = 0; }, taut(q) { k = q; }, snap() { k = 0; }, update(_, v, t) { hanky.rotation.z = clamp(-v * 0.16, -0.9, 0.9) + Math.sin(t * 3) * 0.06 + Math.sin(t * 47) * 0.12 * k; cyl.scale.x = cyl.scale.z = 1 - k * 0.35; } };
}
function ropeTex(len: number) { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d')!; g.fillStyle = '#e7c993'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#8f6233'; g.lineWidth = 9; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(0, i * 32); g.lineTo(64, i * 32 + 32); g.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, len * 1.5); t.colorSpace = THREE.SRGBColorSpace; return t; }

/** Sir Reginald's trousers, doing the splits. A fresh pair for every pull, because of what happens to them. He has packed `pairs`. */
export function trousers(w: World, len: number, hand: number, pairs = 3): Line {
  const g = new THREE.Group(), L = len / 2, S = hand / 1.1, maps = Array.from({ length: pairs }, (_, i) => cloth(i));
  // the seam in the middle is a zigzag, so that when they rip they look ripped
  const seam = [0, 1.3, 0.16, 0.95, -0.14, 0.6, 0.15, 0.25, -0.13, -0.1, 0.12, -0.45, 0, -0.8];
  const half = (d: 1 | -1) => {
    const h = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ map: maps[0]!, roughness: 1 }), pts = [...seam, d * 1.0, -0.46, d * L, -0.36, d * L, 0.36, d * 1.45, 0.5, d * 1.2, 1.3];
    const m = cutShape(pts, 0.14, '#ffffff'); m.material = [mat, paint('#f3e2c2')]; h.add(m);
    const belt = cutShape([d * 0.02, 1.28, d * 1.24, 1.28, d * 1.2, 1.62, d * 0.02, 1.62], 0.2, '#5a3620'); belt.position.z = -0.02; h.add(belt);
    const b = disc(0.13, 0.08, '#ffd34d', 18); b.rotation.x = Math.PI / 2; b.position.set(d * 0.62, 1.45, 0.24); h.add(b);
    return { h, mat };
  };
  const two = [half(-1), half(1)], tag = poster(1.5, 0.42, (c, a, b) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, a, b); letter(c, 'SIR REGINALD', a / 2, b * 0.55, a * 0.9, b * 0.66); }, { depth: 0.04, px: 160 });
  tag.position.set(0, 0.86, 0.17); tag.rotation.z = -0.05; g.add(two[0]!.h, two[1]!.h, tag); g.scale.setScalar(S); g.position.set(0, hand, 0); w.set.add(g);
  let k = 0, off = -1, gone = 0, t0 = { x: 0, y: 0 }, floor = 0;
  return {
    g, perch: 1.6 * S,
    fresh(n) { k = 0; off = -1; gone = 0; for (const q of two) { if (q.h.parent !== g) g.add(q.h); q.h.position.set(0, 0, 0); q.h.rotation.set(0, 0, 0); q.h.scale.setScalar(1); q.mat.map = maps[n % pairs]!; q.mat.needsUpdate = true; } if (tag.parent !== g) g.add(tag); tag.position.set(0, 0.86, 0.17); tag.rotation.z = -0.05; },
    taut(q) { k = q; },
    snap(dir, fl) { off = dir > 0 ? 0 : 1; gone = 0; floor = fl; const h = two[off]!.h; t0 = { x: g.position.x, y: g.position.y }; w.set.add(h); h.scale.setScalar(S); h.position.set(t0.x, t0.y, 0.4); h.add(tag); tag.position.x = off ? 0.6 : -0.6; tag.rotation.z = 0.5; },
    update(dt, v, t) {
      if (off < 0) { const d = k * 0.1 + Math.sin(t * 41) * 0.03 * k; two[0]!.h.position.x = -d; two[1]!.h.position.x = d; two[0]!.h.rotation.z = clamp(-v * 0.004, -0.02, 0.02); return; }
      // elastic: the losing leg shoots back over their heads and comes down as a hat
      gone += dt; const q = clamp(gone / 1.5), h = two[off]!.h, s = off ? 1 : -1; h.scale.x = S * lerp(1, 0.17, clamp(gone / 0.3));
      h.position.set(lerp(t0.x, -s * 0.9, q), lerp(t0.y, floor + 2.5, q * q) + Math.sin(q * Math.PI) * 4.2, lerp(0.4, 1.3, q)); h.rotation.z = s * (q * Math.PI * 2 + q * 0.25);
      const o = two[1 - off]!.h; o.scale.x = lerp(1, 0.6, clamp(gone / 0.4));
    },
  };
}
function cloth(kind: number) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, [a, b, d] = [['#d8392f', '#7d1f1a', '#ffd34d'], ['#2f7fd1', '#ffffff', '#ffffff'], ['#8a3fd1', '#ffc61a', '#ffc61a'], ['#23994a', '#ffe58a', '#ffe58a'], ['#f0508e', '#fff0d0', '#1d1a26']][kind]!;
  g.fillStyle = a!; g.fillRect(0, 0, 128, 128);
  if (kind === 0) { g.globalAlpha = 0.6; g.fillStyle = b!; g.fillRect(0, 34, 128, 30); g.fillRect(34, 0, 30, 128); g.globalAlpha = 1; g.fillStyle = d!; g.fillRect(0, 96, 128, 7); g.fillRect(96, 0, 7, 128); }
  else if (kind === 1) { g.fillStyle = b!; for (const [x, y] of [[32, 32], [96, 96]] as const) { g.beginPath(); g.arc(x, y, 21, 0, 7); g.fill(); } }
  else if (kind === 2) { g.fillStyle = b!; g.fillRect(0, 0, 26, 128); g.fillRect(64, 0, 26, 128); }
  else if (kind === 3) { g.strokeStyle = b!; g.lineWidth = 15; for (const y of [-32, 32, 96, 160]) { g.beginPath(); for (let x = -32; x <= 160; x += 32) g.lineTo(x, y + ((x / 32) % 2 ? 20 : -20)); g.stroke(); } }
  else for (const [x, y] of [[32, 32], [96, 96]] as const) { g.fillStyle = b!; g.beginPath(); g.moveTo(x, y - 30); g.lineTo(x + 24, y); g.lineTo(x, y + 30); g.lineTo(x - 24, y); g.fill(); g.fillStyle = d!; g.fillRect(x - 5, y - 5, 10, 10); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.85, 0.85); t.colorSpace = THREE.SRGBColorSpace; return t;
}
