import * as THREE from 'three';
import { FRAMES, makeCutout, type Cutout } from './cutout';
import type { Doodle } from '../../shared/doodle';

/**
 * A living doodle: a bendy paper cut-out with googly eyes whose pupils really roll,
 * noodle limbs, white gloves and coloured shoes (the shoes are the player's colour).
 *
 * Bodies are one mesh each. Every limb, glove, shoe and eye of every puppet is drawn by a handful
 * of instanced meshes owned by the Crew, so forty puppets cost about the same as four.
 */
export type Mood = 'idle' | 'run' | 'air' | 'flail' | 'cheer' | 'sad' | 'dizzy' | 'sit' | 'dance' | 'brace' | 'float' | 'freeze';

const LIMB_SEGS = 6;
const LIMBS = 4;
const MAX_EYES = 6;

interface P3 { x: number; y: number; z: number }
const p3 = (x = 0, y = 0, z = 0): P3 => ({ x, y, z });

export class Puppet {
  /** feet position in the world */
  x = 0; y = 0; z = 0;
  /** velocity, only used to animate: lean, stride, pupils */
  vx = 0; vy = 0; vz = 0;
  /** 1 faces right, -1 faces left */
  face = 1;
  scale = 1;
  /** extra rotation in the picture plane, radians, around the body centre */
  spin = 0;
  mood: Mood = 'idle';
  visible = true;
  /** 0..1 fades towards a flat colour, for hits and freezes */
  flash = 0;
  flashColour = new THREE.Color('#ffffff');
  /** ghostly transparency for knocked out players */
  ghost = 0;
  /** extra yaw so the crowd can turn towards something */
  turn = 0;
  shoe = new THREE.Color('#e8372c');
  /** a short squash (negative) or stretch (positive) impulse */
  private pop = 0; private popV = 0;
  private bend = 0; private bendV = 0;
  private stretch = 1;
  private yaw = 0;
  private stride = 0;
  private clock = Math.random() * 10;
  private seed = Math.random();
  private px = 0; private py = 0; private evx = 0; private evy = 0; private first = true;
  private pupils: { x: number; y: number; vx: number; vy: number }[] = [];
  private tips: P3[] = [p3(), p3(), p3(), p3()];
  private tipsReady = false;
  legLen = 0.62;
  w: number; h: number;
  readonly mesh: THREE.Mesh;
  private uni: { uSize: { value: THREE.Vector2 }; uBend: { value: number }; uStretch: { value: number }; uWave: { value: number }; uPhase: { value: number }; uFlash: { value: number }; uFlashC: { value: THREE.Color }; uGhost: { value: number } };
  private mat: THREE.MeshStandardMaterial;
  private depth: THREE.MeshDepthMaterial;

  constructor(public cut: Cutout, geo: THREE.BufferGeometry) {
    [this.w, this.h] = bodySize(cut.aspect, cut.grow);
    this.uni = {
      uSize: { value: new THREE.Vector2(this.w, this.h) }, uBend: { value: 0 }, uStretch: { value: 1 }, uWave: { value: 0 }, uPhase: { value: 0 },
      uFlash: { value: 0 }, uFlashC: { value: this.flashColour }, uGhost: { value: 0 },
    };
    this.mat = new THREE.MeshStandardMaterial({ map: cut.texture, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.92, metalness: 0 });
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: cut.texture, alphaTest: 0.42, side: THREE.DoubleSide });
    for (const m of [this.mat, this.depth]) {
      m.onBeforeCompile = sh => { Object.assign(sh.uniforms, this.uni); sh.vertexShader = bendVertex(sh.vertexShader); if (m === this.mat) sh.fragmentShader = flashFragment(sh.fragmentShader); };
      m.customProgramCacheKey = () => 'puppet-v1';
    }
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.depth;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    for (let i = 0; i < cut.eyes.length; i++) this.pupils.push({ x: 0, y: -0.3, vx: 0, vy: 0 });
  }

  /** Swap in a different drawing without losing the puppet's place in the world. */
  redraw(cut: Cutout) {
    this.cut = cut;
    [this.w, this.h] = bodySize(cut.aspect, cut.grow);
    this.uni.uSize.value.set(this.w, this.h);
    this.mat.map = this.depth.map = cut.texture;
    this.mat.needsUpdate = this.depth.needsUpdate = true;
    this.pupils = cut.eyes.map(() => ({ x: 0, y: -0.3, vx: 0, vy: 0 }));
  }

  /** Total standing height, for labels and cameras. */
  get tall() { return (this.h + this.legLen * 0.86) * this.scale; }

  /** Squash (negative) or stretch (positive). About -0.5 is a heavy landing. */
  punch(v: number) { this.popV += v * 14; }
  jolt(v: number) { this.bendV += v * 10; }

  place(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; this.first = true; this.tipsReady = false; }

  /** body space (0..1, y up from the bottom edge) to local units, matching the shader */
  private bodyPoint(nx: number, ny: number, out: P3): P3 {
    const x = nx - 0.5, t = ny, s = this.uni.uStretch.value;
    const wide = 1 / Math.sqrt(Math.max(0.2, s));
    const b = this.uni.uBend.value;
    out.x = this.w * x * (1 + (wide - 1) * (1 - 0.35 * t)) + this.h * b * t * t + this.h * this.uni.uWave.value * Math.sin(t * 4.2 + this.uni.uPhase.value) * t;
    out.y = this.h * t * s - this.h * Math.abs(b) * 0.25 * t * t;
    out.z = 0;
    return out;
  }

  /** local units (origin at the feet) to world */
  toWorld(lx: number, ly: number, lz: number, out: P3): P3 {
    const piv = this.legLen * 0.86 + this.h * 0.42;
    const cs = Math.cos(this.spin), sn = Math.sin(this.spin);
    const dy = ly - piv;
    const X = lx * cs - dy * sn, Y = lx * sn + dy * cs + piv;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    out.x = this.x + (X * c + lz * s) * this.scale;
    out.y = this.y + Y * this.scale;
    out.z = this.z + (-X * s + lz * c) * this.scale;
    return out;
  }

  update(dt: number, crew: Crew) {
    if (!this.visible) { this.mesh.visible = false; return; }
    this.mesh.visible = true;
    dt = Math.min(dt, 0.05);
    this.clock += dt;
    const t = this.clock, u = this.uni;
    const speed = Math.hypot(this.vx, this.vz);
    const mood = this.mood;
    const grounded = mood !== 'air' && mood !== 'flail' && mood !== 'float';
    const frozen = mood === 'freeze';

    // facing: spin on the spot like a paper card
    const wantYaw = (this.face < 0 ? Math.PI : 0) + this.turn;
    this.yaw += (wantYaw - this.yaw) * Math.min(1, dt * 14);

    // springs for squash and bend
    this.popV += (-this.pop * 260 - this.popV * 17) * dt; this.pop += this.popV * dt;
    this.pop = Math.max(-0.62, Math.min(0.8, this.pop));
    let wantBend = 0, wantStretch = 1, wave = 0;
    const lean = Math.max(-1, Math.min(1, (this.vx * Math.sign(Math.cos(this.yaw) || 1)) / 9));
    this.stride += speed * dt * (3.6 / Math.max(0.5, this.scale));
    const st = this.stride;
    let bob = 0;
    if (mood === 'idle') { wantStretch = 1 + Math.sin(t * 2.6 + this.seed * 6) * 0.022; wantBend = Math.sin(t * 1.3 + this.seed * 9) * 0.045; }
    else if (mood === 'run') { wantBend = lean * 0.2 + Math.sin(st * 2) * 0.03; bob = Math.abs(Math.sin(st)) * 0.13; wantStretch = 1 + Math.cos(st * 2) * 0.05; }
    else if (mood === 'air') { wantStretch = 1 + Math.max(-0.12, Math.min(0.24, this.vy * 0.018)); wantBend = lean * 0.16; }
    else if (mood === 'flail') { wave = 0.11; wantStretch = 1.1; }
    else if (mood === 'float') { wantBend = Math.sin(t * 1.7 + this.seed * 5) * 0.1; wantStretch = 1.03; }
    else if (mood === 'cheer') { const k = Math.abs(Math.sin(t * 6.4 + this.seed * 6)); bob = k * 0.34; wantStretch = 0.94 + k * 0.16; }
    else if (mood === 'sad') { wantBend = 0.26 + Math.sin(t * 1.4) * 0.02; wantStretch = 0.88; }
    else if (mood === 'dizzy') { wantBend = Math.sin(t * 4.2) * 0.2; wave = 0.035; }
    else if (mood === 'sit') { wantStretch = 0.96 + Math.sin(t * 2.2 + this.seed * 6) * 0.02; }
    else if (mood === 'dance') { const k = t * 7.4; wantBend = Math.sin(k * 0.5) * 0.24; bob = Math.abs(Math.sin(k * 0.5)) * 0.18; wantStretch = 1 + Math.sin(k) * 0.07; }
    else if (mood === 'brace') { wantStretch = 0.8 + Math.sin(t * 34) * 0.012; wantBend = -0.07; }
    this.bendV += ((wantBend - this.bend) * 190 - this.bendV * 15) * dt; this.bend += this.bendV * dt;
    this.bend = Math.max(-0.75, Math.min(0.75, this.bend));
    this.stretch += (wantStretch - this.stretch) * Math.min(1, dt * 16);
    u.uBend.value = frozen ? 0 : this.bend; u.uStretch.value = frozen ? 1 : Math.max(0.3, this.stretch + this.pop); u.uWave.value += (wave - u.uWave.value) * Math.min(1, dt * 12); u.uPhase.value = t * 21;
    u.uFlash.value = this.flash; u.uGhost.value = this.ghost;
    this.mat.opacity = 1 - this.ghost * 0.55; this.mat.transparent = this.ghost > 0.01;

    // body height above the ground
    const leg = this.legLen;
    let hip = leg * 0.86 + bob;
    if (mood === 'sit') hip = leg * 0.2;
    if (mood === 'sad') hip = leg * 0.7;
    if (mood === 'brace') hip = leg * 0.52;
    this.hip += (hip - this.hip) * Math.min(1, dt * 22);

    // body mesh transform
    const m = this.mesh;
    const piv = leg * 0.86 + this.h * 0.42;
    const cs = Math.cos(this.spin), sn = Math.sin(this.spin);
    const dy = this.hip - piv;
    const ox = -dy * sn, oy = dy * cs + piv;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    m.position.set(this.x + ox * c * this.scale, this.y + oy * this.scale, this.z - ox * s * this.scale);
    m.rotation.set(0, this.yaw, 0); m.rotateZ(this.spin);
    m.scale.setScalar(this.scale);
    const frame = frozen ? 0 : Math.floor(t * 7 + this.seed * 3) % FRAMES;
    this.cut.texture.offset.x = frame / FRAMES;

    // limbs: 0,1 legs, 2,3 arms
    const a = V.a, tip = V.b;
    const front = Math.cos(this.yaw) >= 0 ? 1 : -1;
    for (let i = 0; i < LIMBS; i++) {
      const isLeg = i < 2, side = i % 2 === 0 ? -1 : 1;
      const root = isLeg ? this.cut.legs[i]! : this.cut.arms[i - 2]!;
      this.bodyPoint(root.x, root.y, a);
      a.y += this.hip; a.z = (isLeg ? 0.02 : 0.05) * side;
      if (isLeg) {
        const sx = a.x;
        tip.x = sx * 1.04; tip.y = 0.06; tip.z = 0.1 * side;
        if (mood === 'run') { const p = st + (i === 0 ? 0 : Math.PI); const r = Math.min(0.42, 0.1 + speed * 0.05); tip.x = sx * 0.5 + Math.cos(p) * r; tip.y = 0.06 + Math.max(0, -Math.sin(p)) * 0.3; }
        else if (mood === 'cheer') { tip.y = 0.06 + bob * 0.7; }
        else if (mood === 'dance') { tip.x += Math.sin(t * 3.7 + i * Math.PI) * 0.12; tip.y = 0.06 + Math.max(0, Math.sin(t * 3.7 + i * Math.PI)) * 0.2; }
        else if (mood === 'sit') { tip.x = sx * 1.3 + 0.18 * side; tip.y = 0.1; tip.z = 0.34; }
        else if (mood === 'air') { tip.x = sx + (side < 0 ? -0.2 : 0.12); tip.y = a.y - leg * (side < 0 ? 0.62 : 0.86); }
        else if (mood === 'float') { tip.x = sx + Math.sin(t * 2.3 + i) * 0.07; tip.y = a.y - leg * 0.98; }
        else if (mood === 'flail') { const p = t * 17 + i * 2.1; tip.x = sx + Math.cos(p) * 0.34; tip.y = a.y - leg * 0.72 + Math.sin(p) * 0.26; }
        else if (mood === 'brace') { tip.x = sx * 1.5 + 0.1 * side; }
      } else {
        const reach = 0.6;
        const out = root.x < 0.5 ? -1 : 1;
        tip.x = a.x + out * 0.17; tip.y = a.y - reach * 0.82; tip.z = 0.12 * side;
        if (mood === 'run') { const p = st + (i === 2 ? Math.PI : 0); tip.x = a.x + Math.cos(p) * 0.34; tip.y = a.y - 0.34 + Math.max(0, Math.cos(p)) * 0.16; tip.z = 0.2 * side; }
        else if (mood === 'cheer') { tip.x = a.x + out * (0.2 + Math.sin(t * 13 + i) * 0.1); tip.y = a.y + reach * 0.92; }
        else if (mood === 'air') { tip.x = a.x + out * 0.42; tip.y = a.y + 0.24 - Math.max(-0.3, Math.min(0.3, this.vy * 0.04)); }
        else if (mood === 'float') { tip.x = a.x + out * 0.1; tip.y = a.y + reach * 0.9; }
        else if (mood === 'flail') { const p = t * 21 + i * 1.7; tip.x = a.x + out * 0.3 + Math.cos(p) * 0.26; tip.y = a.y + 0.14 + Math.sin(p) * 0.42; }
        else if (mood === 'dance') { tip.x = a.x + out * 0.34; tip.y = a.y + Math.sin(t * 7.4 + i * Math.PI) * 0.4; }
        else if (mood === 'dizzy') { tip.x = a.x + out * 0.4; tip.y = a.y + Math.sin(t * 4 + i) * 0.18; }
        else if (mood === 'brace') { tip.x = a.x - out * 0.02 + 0.16; tip.y = a.y - 0.1; tip.z = 0.24 * side; }
        else if (mood === 'sad') { tip.x = a.x + out * 0.03 + 0.1; tip.y = a.y - reach * 0.94; }
        else if (mood === 'idle') { tip.x += Math.sin(t * 1.9 + i * 2 + this.seed * 7) * 0.05; }
      }
      const held = this.tips[i]!;
      if (!this.tipsReady) { held.x = tip.x; held.y = tip.y; held.z = tip.z; }
      const f = Math.min(1, dt * (mood === 'run' || mood === 'flail' ? 34 : 17));
      if (!frozen) { held.x += (tip.x - held.x) * f; held.y += (tip.y - held.y) * f; held.z += (tip.z - held.z) * f; }
      const wA = this.toWorld(a.x, a.y, a.z, V.c), wB = this.toWorld(held.x, held.y, held.z, V.d);
      // slack in the limb becomes a bend
      const len = (isLeg ? leg : 0.62) * this.scale;
      const dist = Math.hypot(wB.x - wA.x, wB.y - wA.y, wB.z - wA.z);
      const slack = Math.sqrt(Math.max(0, len * len - dist * dist)) * 0.95;
      const kneeX = isLeg ? 1 : (root.x < 0.5 ? -1 : 1) * 0.9;
      const K = V.e;
      K.x = (wA.x + wB.x) / 2 + kneeX * slack * c * 0.8; K.y = (wA.y + wB.y) / 2 + (isLeg ? 0.1 : -0.35) * slack; K.z = (wA.z + wB.z) / 2 - kneeX * slack * s * 0.8;
      crew.limb(wA, K, wB, (isLeg ? 0.05 : 0.042) * this.scale, this.ghost);
      if (isLeg) crew.foot(wB, this.yaw, this.spin, this.scale, this.shoe, this.ghost, mood === 'run' ? Math.sin(st + (i === 0 ? 0 : Math.PI)) * -0.5 : mood === 'sit' ? 0.9 : 0);
      else crew.hand(wB, this.scale, this.ghost);
    }
    this.tipsReady = true;

    // googly eyes: each pupil is a marble in a dish, thrown about by the real motion of the face
    if (this.first) { this.px = this.x; this.py = this.y; this.first = false; this.evx = this.evy = 0; }
    const nvx = (this.x - this.px) / Math.max(dt, 1e-3), nvy = (this.y + this.hip + (u.uStretch.value - 1) - this.py) / Math.max(dt, 1e-3);
    const ax = Math.max(-90, Math.min(90, (nvx - this.evx) / Math.max(dt, 1e-3))) , ay = Math.max(-90, Math.min(90, (nvy - this.evy) / Math.max(dt, 1e-3)));
    this.evx += (nvx - this.evx) * 0.5; this.evy += (nvy - this.evy) * 0.5; this.px = this.x; this.py = this.y + this.hip + (u.uStretch.value - 1);
    for (let i = 0; i < this.pupils.length && i < MAX_EYES; i++) {
      const e = this.cut.eyes[i]!, q = this.pupils[i]!;
      if (mood === 'dizzy') { q.x = Math.cos(t * 9 + i * 2) * 0.8; q.y = Math.sin(t * 9 + i * 2) * 0.8; }
      else {
        q.vx += (-ax * 0.5 * c - Math.sin(this.spin) * 26 + this.vx * 0.5 * c - q.x * 3) * dt; q.vy += (-26 - ay * 0.5) * dt;
        q.vx *= 1 - 2.4 * dt; q.vy *= 1 - 2.4 * dt;
        q.x += q.vx * dt; q.y += q.vy * dt;
        const r = Math.hypot(q.x, q.y);
        if (r > 1) { const nx = q.x / r, ny = q.y / r; q.x = nx; q.y = ny; const vn = q.vx * nx + q.vy * ny; if (vn > 0) { q.vx -= 1.55 * vn * nx; q.vy -= 1.55 * vn * ny; } }
      }
      this.bodyPoint(e.x, e.y, a);
      const r = e.r * this.h;
      const wE = this.toWorld(a.x, a.y + this.hip, 0.035 * front, V.c);
      const wP = this.toWorld(a.x + q.x * r * 0.46, a.y + this.hip + q.y * r * 0.46, 0.06 * front, V.d);
      crew.eye(wE, wP, r * this.scale, this.yaw, this.ghost);
    }
  }
  private hip = 0.5;

  dispose() { this.mesh.removeFromParent(); this.mat.dispose(); this.depth.dispose(); }
}

const V = { a: p3(), b: p3(), c: p3(), d: p3(), e: p3() };

/** Every doodle gets about the same amount of card, so nobody wins by drawing tiny. */
export function bodySize(aspect: number, grow = 1): [number, number] {
  const area = 1.75 * grow;
  let h = Math.sqrt(area / aspect), w = h * aspect;
  const k = Math.min(1, 2.05 / w, 1.95 / h);
  h *= k; w *= k;
  return [w, h];
}

function bendVertex(src: string): string {
  return src
    .replace('#include <common>', `#include <common>\nuniform vec2 uSize; uniform float uBend, uStretch, uWave, uPhase;`)
    .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normalize(vec3(-position.x * 0.55, 0.0, 1.0));\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif`)
    .replace('#include <begin_vertex>', `
      float bt = position.y;
      float wideK = 1.0 / sqrt(max(0.2, uStretch));
      vec3 transformed = vec3(
        uSize.x * position.x * (1.0 + (wideK - 1.0) * (1.0 - 0.35 * bt)) + uSize.y * uBend * bt * bt + uSize.y * uWave * sin(bt * 4.2 + uPhase) * bt,
        uSize.y * bt * uStretch - uSize.y * abs(uBend) * 0.25 * bt * bt,
        position.x * position.x * -0.12);`);
}
function flashFragment(src: string): string {
  return src
    .replace('#include <common>', `#include <common>\nuniform float uFlash, uGhost; uniform vec3 uFlashC;`)
    .replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, uFlashC, uFlash);\n#include <opaque_fragment>`);
}

/** Owns every puppet and the instanced parts they share. */
export class Crew {
  readonly group = new THREE.Group();
  readonly puppets: Puppet[] = [];
  private geo: THREE.BufferGeometry;
  private limbs: Inst; private hands: Inst; private handRims: Inst; private shoes: Inst; private soles: Inst; private eyes: Inst; private eyeRims: Inst; private pupilsI: Inst; private glints: Inst;

  constructor(max = 48) {
    const g = new THREE.PlaneGeometry(1, 1, 8, 12);
    g.translate(0, 0.5, 0);
    this.geo = g;
    const inkM = new THREE.MeshStandardMaterial({ color: '#1d1a26', roughness: 0.6 });
    const rimM = new THREE.MeshBasicMaterial({ color: '#1d1a26', side: THREE.BackSide });
    const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55 });
    const seg = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true);
    const ball = new THREE.SphereGeometry(1, 14, 10);
    const top = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); top.scale(1.35, 0.95, 0.85); top.translate(0.28, 0, 0);
    const sole = new THREE.CylinderGeometry(1, 1, 0.34, 18); sole.scale(1.42, 1, 0.92); sole.translate(0.28, -0.12, 0);
    const dish = new THREE.CylinderGeometry(1, 1.05, 0.2, 22); dish.rotateX(Math.PI / 2);
    const disc = new THREE.CircleGeometry(1, 20);
    const n = max;
    this.limbs = new Inst(seg, inkM, n * LIMBS * LIMB_SEGS, true);
    this.hands = new Inst(ball, white, n * 2, true);
    this.handRims = new Inst(ball, rimM, n * 2, false);
    this.shoes = new Inst(top, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45 }), n * 2, true, true);
    this.soles = new Inst(sole, white, n * 2, true);
    this.eyeRims = new Inst(dish, new THREE.MeshStandardMaterial({ color: '#1d1a26', roughness: 0.5 }), n * MAX_EYES, false);
    this.eyes = new Inst(dish, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25, emissive: '#ffffff', emissiveIntensity: 0.16 }), n * MAX_EYES, false);
    this.pupilsI = new Inst(disc, new THREE.MeshBasicMaterial({ color: '#0d0b12', side: THREE.DoubleSide }), n * MAX_EYES, false);
    this.glints = new Inst(disc, new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), n * MAX_EYES, false);
    for (const i of this.parts()) this.group.add(i.mesh);
  }
  private parts() { return [this.limbs, this.hands, this.handRims, this.shoes, this.soles, this.eyes, this.eyeRims, this.pupilsI, this.glints]; }

  add(d: Doodle, colour: string, res = 256): Puppet { return this.addCut(makeCutout(d, res), colour); }
  addCut(cut: Cutout, colour: string): Puppet {
    const p = new Puppet(cut, this.geo);
    p.shoe.set(colour);
    this.puppets.push(p);
    this.group.add(p.mesh);
    return p;
  }
  remove(p: Puppet) { const i = this.puppets.indexOf(p); if (i >= 0) this.puppets.splice(i, 1); p.dispose(); }
  clear() { while (this.puppets.length) this.remove(this.puppets[0]!); }

  update(dt: number) {
    for (const i of this.parts()) i.n = 0;
    for (const p of this.puppets) p.update(dt, this);
    for (const i of this.parts()) i.commit();
  }

  /** noodle limb along a quadratic curve A, K, B */
  limb(A: P3, K: P3, B: P3, r: number, ghost: number) {
    if (ghost > 0.85) return;
    let x0 = A.x, y0 = A.y, z0 = A.z;
    for (let i = 1; i <= LIMB_SEGS; i++) {
      const t = i / LIMB_SEGS, u = 1 - t;
      const x = u * u * A.x + 2 * u * t * K.x + t * t * B.x, y = u * u * A.y + 2 * u * t * K.y + t * t * B.y, z = u * u * A.z + 2 * u * t * K.z + t * t * B.z;
      this.limbs.segment(x0, y0, z0, x, y, z, r);
      x0 = x; y0 = y; z0 = z;
    }
  }
  hand(p: P3, s: number, ghost: number) { if (ghost > 0.85) return; this.hands.ball(p, 0.115 * s); this.handRims.ball(p, 0.142 * s); }
  foot(p: P3, yaw: number, spin: number, s: number, col: THREE.Color, ghost: number, pitch: number) {
    if (ghost > 0.85) return;
    this.shoes.oriented(p.x, p.y, p.z, yaw, spin + pitch, 0.155 * s, 1); this.shoes.tint(col);
    this.soles.oriented(p.x, p.y, p.z, yaw, spin + pitch, 0.155 * s, 1);
  }
  eye(e: P3, q: P3, r: number, yaw: number, ghost: number) {
    if (ghost > 0.85) return;
    const f = Math.cos(yaw) >= 0 ? 0 : Math.PI;
    this.eyeRims.oriented(e.x, e.y, e.z - 0.012, f, 0, r * 1.13, 0.9);
    this.eyes.oriented(e.x, e.y, e.z, f, 0, r, 1);
    const pz = Math.max(q.z, e.z + r * 0.13);
    this.pupilsI.oriented(q.x, q.y, pz, 0, 0, r * 0.52, 1);
    this.glints.oriented(q.x - r * 0.17, q.y + r * 0.19, pz + 0.006, 0, 0, r * 0.14, 1);
  }
}

/** A growable-by-frame instanced mesh with direct matrix writes. */
class Inst {
  mesh: THREE.InstancedMesh; n = 0; private m: Float32Array; private max: number;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, max: number, shadow: boolean, tinted = false) {
    this.max = max;
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = shadow; this.mesh.receiveShadow = false; this.mesh.frustumCulled = false; this.mesh.count = 0;
    if (tinted) this.mesh.setColorAt(0, new THREE.Color('#fff'));
    this.m = this.mesh.instanceMatrix.array as Float32Array;
  }
  private slot(): number { if (this.n >= this.max) return (this.max - 1) * 16; return this.n++ * 16; }
  ball(p: P3, r: number) { const i = this.slot(), m = this.m; m[i] = r; m[i + 1] = 0; m[i + 2] = 0; m[i + 3] = 0; m[i + 4] = 0; m[i + 5] = r; m[i + 6] = 0; m[i + 7] = 0; m[i + 8] = 0; m[i + 9] = 0; m[i + 10] = r; m[i + 11] = 0; m[i + 12] = p.x; m[i + 13] = p.y; m[i + 14] = p.z; m[i + 15] = 1; }
  /** rotate by yaw around y then spin in the picture plane; uniform scale with a depth factor */
  oriented(x: number, y: number, z: number, yaw: number, spin: number, r: number, depth: number) {
    const i = this.slot(), m = this.m, c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(spin), b = Math.sin(spin);
    m[i] = c * a * r; m[i + 1] = b * r; m[i + 2] = -s * a * r; m[i + 3] = 0;
    m[i + 4] = -c * b * r; m[i + 5] = a * r; m[i + 6] = s * b * r; m[i + 7] = 0;
    m[i + 8] = s * r * depth; m[i + 9] = 0; m[i + 10] = c * r * depth; m[i + 11] = 0;
    m[i + 12] = x; m[i + 13] = y; m[i + 14] = z; m[i + 15] = 1;
  }
  segment(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number) {
    let dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz) || 1e-5;
    dx /= len; dy /= len; dz /= len;
    // u is perpendicular to the segment and close to the picture plane
    let ux = dy, uy = -dx, uz = 0; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul; if (ul < 1e-4) { ux = 1; uy = 0; }
    const wx = dy * uz - dz * uy, wy = dz * ux - dx * uz, wz = dx * uy - dy * ux;
    const i = this.slot(), m = this.m, L = len * 1.16;
    m[i] = ux * r; m[i + 1] = uy * r; m[i + 2] = uz * r; m[i + 3] = 0;
    m[i + 4] = dx * L; m[i + 5] = dy * L; m[i + 6] = dz * L; m[i + 7] = 0;
    m[i + 8] = wx * r; m[i + 9] = wy * r; m[i + 10] = wz * r; m[i + 11] = 0;
    m[i + 12] = (x0 + x1) / 2; m[i + 13] = (y0 + y1) / 2; m[i + 14] = (z0 + z1) / 2; m[i + 15] = 1;
  }
  tint(c: THREE.Color) { const a = this.mesh.instanceColor!.array as Float32Array, i = (this.n - 1) * 3; a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  commit() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
}
