import * as THREE from 'three';
import { clamp, damp } from '../../shared/rng';
import type { Game } from '../game';
import type { Player } from '../players';
import type { Puppet } from '../world/puppet';
import { Badge, laneY, laneZ, onto, span, type Green } from './_lobby_set';

/** how hard the green pulls */
export const G = 32;
const FLAPS = 4;
/** the best of the evening outlives a visit to the green */
const EVENING = { ball: 0, tower: 0, who: '' };

/** Somebody on the green. */
export interface Body {
  p: Player; u: Puppet;
  /** act: still arriving. floor, air, or standing on somebody's head */ st: 'act' | 'floor' | 'air' | 'head';
  /** the size they should be */ sc: number;
  /** the row of bales they are on, and the place that is theirs */ lane: number; hl: number; hx: number; hy: number; hz: number;
  /** who they stand on, and who stands on them */ on: Body | null; rider: Body | null;
  /** how far from the middle of the head below, and which way that is going */ off: number; offV: number;
  /** flaps left in this jump */ flaps: number; /** the head they are trying to reach */ aim: Body | null;
  /** seconds left of a jump that is going to land exactly at home */ lob: number;
  /** seconds of seeing stars */ stun: number; idle: number; sp: number; /** when they last jumped, and last hit the ball */ hopAt: number; batAt: number; seed: number;
  /** their entrance: returns true when physics may have them */ act: ((dt: number, t: number) => boolean) | null; at: number;
  /** has not touched the ground yet */ fresh: boolean;
  /** when to put the ordinary name back */ nameAt: number; faceAt: number; zed: number;
}

/**
 * One verb for idle thumbs. Tap: hop. Tap again in the air: flap, and drift towards the nearest head worth standing on.
 * Everything else follows: towers, somebody at the bottom who cannot keep still, and a paper ball that only stays up if people jump.
 */
export class Toy {
  readonly bodies: Body[] = [];
  best = EVENING;
  ball = { on: false, x: 0, y: 0, vx: 0, vy: 0, r: 1.3, /** seconds since the first touch, 0 when nobody has */ up: 0, down: 0, rest: 0, z: 4.7 };
  /** the tallest tower right now */ tower: { n: number; top: Body | null; for: number } = { n: 0, top: null, for: 0 };
  /** what the commentary box should hear about */ onBall: (secs: number, record: boolean) => void = () => {}; onTower: (n: number, record: boolean) => void = () => {}; onFall: (n: number, who: Player | null) => void = () => {};
  t = 0; private hops: number[] = []; private sph: THREE.Mesh; private num: Badge; private high: Badge; private said = 0;

  constructor(private g: Game, private set: Green) {
    const c = document.createElement('canvas'); c.width = 768; c.height = 384; const q = c.getContext('2d')!;
    ['#e8372c', '#fffaf0', '#2f56d8', '#fffaf0', '#ffc91f', '#fffaf0', '#37a93c', '#fffaf0'].forEach((h, i) => { q.fillStyle = h; q.fillRect(i * 96, 0, 97, 384); q.fillStyle = 'rgba(29,26,38,.75)'; q.fillRect(i * 96 - 2, 0, 5, 384); });
    q.fillStyle = '#fffaf0'; q.fillRect(0, 0, 768, 30); q.fillRect(0, 354, 768, 30); q.fillStyle = 'rgba(29,26,38,.75)'; q.fillRect(0, 28, 768, 5); q.fillRect(0, 351, 768, 5);
    for (let i = 0; i < 260; i++) { q.strokeStyle = i % 2 ? 'rgba(255,255,255,.25)' : 'rgba(90,60,30,.12)'; q.lineWidth = 1 + (i % 3); const x = Math.random() * 768, y = Math.random() * 384; q.beginPath(); q.moveTo(x, y); q.lineTo(x + (Math.random() - 0.5) * 80, y + (Math.random() - 0.5) * 80); q.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    this.sph = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, flatShading: true })); this.sph.castShadow = true; this.sph.visible = false; g.world.set.add(this.sph);
    const rim = new THREE.Mesh(new THREE.IcosahedronGeometry(1.045, 3), new THREE.MeshBasicMaterial({ color: '#1d1a26', side: THREE.BackSide })); this.sph.add(rim);
    this.num = new Badge(g, 128, 128, { bg: '#fffdf6', round: true }); this.high = new Badge(g, 360, 110);
  }

  // ---------------------------------------------------------------- who is here
  of(p: Player) { return this.bodies.find(b => b.p === p); }
  add(p: Player, u: Puppet): Body {
    const b: Body = { p, u, st: 'act', sc: 1, lane: 0, hl: 0, hx: 0, hy: 0, hz: 3, on: null, rider: null, off: 0, offV: 0, flaps: 0, aim: null, lob: 0, stun: 0, idle: 0, sp: 0, hopAt: -9, batAt: -9, seed: this.g.rng.next() * 9, act: null, at: 0, fresh: true, nameAt: Infinity, faceAt: 0, zed: this.g.rng.range(0, 2) };
    this.bodies.push(b); return b;
  }
  drop(b: Body) { this.free(b); if (b.rider) this.spill(b.rider, 0); for (const o of this.bodies) if (o.aim === b) o.aim = null; this.bodies.splice(this.bodies.indexOf(b), 1); }
  /** Everybody gets a place of their own, however many there are. */
  seats() {
    const n = this.bodies.length, [per, sc] = n <= 4 ? [4, 1.8] : n <= 6 ? [6, 1.45] : n <= 12 ? [6, 1.3] : n <= 18 ? [6, 1.12] : n <= 24 ? [8, 0.95] : [8, 0.88];
    this.bodies.forEach((b, i) => {
      const r = Math.floor(i / per), c = i % per, k = Math.min(per, n - r * per), z = laneZ(r), [l, e] = span(z), gap = Math.min((e - l - 1.7 * sc) / Math.max(1, per - (n > per ? 0.5 : 1)), 2.6 * sc);
      b.hl = r; b.hz = z; b.hy = laneY(r); b.hx = (l + e) / 2 - 0.1 + (c - (k - 1) / 2) * gap + (n > per ? (r % 2 ? 0.25 : -0.25) * gap : 0); b.sc = sc;
    });
    this.ball.r = n <= 4 ? 1.6 : n <= 12 ? 1.4 : 1.25; this.set.rows(Math.max(1, Math.ceil(n / per)));
  }

  // ---------------------------------------------------------------- jumping
  private wide = (b: Body) => b.u.w * b.u.scale;
  /** height of the top of the head, a little inside the paper so that shoes touch it */
  head = (b: Body) => (b.u.mood === 'brace' ? (b.u.legLen * 0.52 + b.u.h * 0.8) : b.u.legLen * 0.86 + b.u.h) * b.u.scale * 0.93;
  private power = (b: Body) => Math.sqrt(2 * G * 2.9 * b.sc) * (0.6 + 0.4 * b.p.body.stride);
  /** Fly so as to land at home in `T` seconds, the right way up after `turns`. */
  lob(b: Body, T: number, turns = 0) { const u = b.u; b.st = 'air'; b.lob = T; b.aim = null; b.flaps = 0; b.lane = b.hl; u.vx = (b.hx - u.x) / T; u.vz = (b.hz - u.z) / T; u.vy = (b.hy - u.y) / T + (G * T) / 2; b.sp = (Math.PI * 2 * turns - u.spin) / T; u.mood = Math.abs(turns) > 0.4 ? 'flail' : 'air'; }
  private free(b: Body) { if (b.on) { b.on.rider = null; b.on = null; } }
  /** This one and everybody above them come off. */
  private spill(b: Body, push: number) {
    this.free(b); const l: Body[] = []; for (let q: Body | null = b; q && !l.includes(q); q = q.rider) l.push(q);
    l.forEach((q, i) => { const d = Math.sign(q.off || this.g.rng.next() - 0.5); q.on = null; q.rider = null; q.st = 'air'; q.lob = 0; q.aim = null; q.flaps = 0; q.u.vx = q.off * 3 + q.offV + d * this.g.rng.range(0.6, 1.6 + i * 0.7); q.u.vy = push * (0.75 + i * 0.12) + this.g.rng.range(1, 3); q.u.vz = 0; if (l.length > 1 || push < 4) { q.sp = -d * this.g.rng.range(4, 9); q.stun = 0.9; q.u.mood = 'flail'; } });
  }
  private size(b: Body) { let q = b, n = 1; while (q.on) q = q.on; while (q.rider) { q = q.rider; n++; } return n; }
  /** how many people jumped in the last 0.8 seconds */ get busy() { return this.hops.length; }

  /** A thumb came down. */
  tap(p: Player) {
    const b = this.of(p); if (!b || b.st === 'act') return; const { g, t } = this, u = b.u, rng = g.rng;
    if (b.st === 'air') {
      if (b.flaps <= 0 || b.lob > 0.25 || b.stun > 0) { u.punch(0.08); return; }
      b.flaps--; b.lob = 0; u.vy = Math.max(u.vy * 0.4, this.power(b) * 0.7); u.mood = 'flail'; u.punch(0.16); b.aim = this.pick(b);
      if (!b.aim) this.steer(b); g.world.bits.burst('puff', u.x, u.y + 0.1, u.z, 2, { speed: 1, up: -1.5, size: 0.2, life: 0.5 }); this.noise('whoosh', 0.16, 1.7, u.x); return;
    }
    if (b.stun > 0) { b.stun -= 0.25; u.jolt(rng.range(-0.3, 0.3)); return; }
    const n = this.size(b), below = b.on, v = this.power(b);
    if (b.rider) { const n2 = n, r = b.rider; this.spill(r, v * 0.95); if (n2 >= 3) { this.onFall(n2, p); if (n2 >= (this.bodies.length > 6 ? 4 : 3) && t > this.blame) { this.blame = t + 3; this.shout(b, `It was ${p.name}!`); g.play(n2 >= 5 ? 'aww' : 'gasp', { vol: 0.35 }); } } }
    this.free(b); if (below) { below.u.punch(-0.2); b.aim = below; } else b.aim = null;
    b.st = 'air'; b.flaps = FLAPS; b.lob = 0; b.idle = 0; b.hopAt = t; b.sp = 0; u.vy = v; u.vx = below ? 0 : clamp((b.hx - u.x) * 0.8, -1.5, 1.5); u.vz = 0; u.mood = 'air'; u.punch(0.2); this.steer(b); this.hops.push(t);
    g.world.bits.burst('dot', u.x, u.y + 0.15, u.z + 0.2, 3, { colours: [p.c], speed: 2.4, up: 2, size: 0.2, life: 0.55 }); this.noise('boing', 0.3, 0.8 + (p.slot % 8) * 0.09, u.x);
  }
  private noise(n: 'boing' | 'whoosh' | 'land' | 'squeak', vol: number, rate: number, x: number) { this.g.play(n, { vol: vol / Math.sqrt(1 + this.hops.length * 0.35), rate, pan: clamp(x / 14, -0.7, 0.7) }); }
  /** When the ball can be reached, jump at the ball. */
  private steer(b: Body) { const s = this.ball; if (!s.on) return; const u = b.u, q = onto(u.x, u.y, u.z, s.z), dx = s.x + s.vx * 0.3 - q.x; if (Math.abs(dx) < 3.4 * Math.max(1, b.sc) && s.y - q.y < 7.5) { u.vx = clamp(dx / q.k / 0.36, -8, 8); b.aim = null; } }
  /** The best head to land on: near, and as high as possible. */
  private pick(b: Body): Body | null {
    let best: Body | null = null, m = 1e9; const u = b.u, reach = u.y + (b.flaps + 1) * 1.5 * b.sc + 0.8;
    for (const q of this.bodies) { if (q === b || q.rider || (q.st !== 'floor' && q.st !== 'head') || q.stun > 0) continue; const y = q.u.y + this.head(q), dx = Math.abs(q.u.x - u.x); if (dx > 5.2 * Math.max(0.8, b.sc) || y > reach) continue; const v = dx - (this.size(q) - 1) * 2.2 + Math.abs(q.u.z - u.z) * 0.25; if (v < m) { m = v; best = q; } }
    return best;
  }
  /** Say something over somebody's head for a moment. */
  shout(b: Body, text: string, secs = 1.7, size = 1.35) { this.g.world.untag(b.u); this.g.world.tag(b.u, text, { c: b.p.c, size, secs: 1e6 }); b.nameAt = this.t + secs; }
  name(b: Body) { const n = this.bodies.length; b.nameAt = Infinity; this.g.world.untag(b.u); this.g.world.tag(b.u, b.p.name, { c: b.p.c, size: n <= 12 ? 1 : n <= 18 ? 0.88 : 0.76 }); }

  // ---------------------------------------------------------------- the ball
  serve(x: number, y: number, vx: number, vy: number) { Object.assign(this.ball, { on: true, x, y, vx, vy, up: 0, down: 0, rest: 0 }); }
  private roll(h: number) {
    const s = this.ball; if (!s.on) return; const { g, t } = this, [l, r] = span(s.z), rng = g.rng;
    s.vy -= 8.5 * h; s.vx *= 1 - 0.35 * h; s.vy *= 1 - 0.3 * h; s.x += s.vx * h; s.y += s.vy * h;
    if (s.x < l + s.r) { s.x = l + s.r; s.vx = Math.abs(s.vx) * 0.8 + 0.6; } if (s.x > r - s.r) { s.x = r - s.r; s.vx = -Math.abs(s.vx) * 0.8 - 0.6; }
    if (s.y > 9.4) { s.y = 9.4; s.vy = -Math.abs(s.vy) * 0.3; }
    if (s.up > 0) s.up += h;
    if (s.y < s.r) {
      s.y = s.r; const hit = -s.vy; s.vy = hit > 1.2 ? hit * 0.55 : 0; s.vx *= 0.8; if (hit > 2) { g.play('thud', { vol: 0.25, rate: 1.5 }); g.world.bits.burst('puff', s.x, 0.2, s.z, 6); }
      if (s.up > 0) { const secs = s.up, rec = secs > this.best.ball + 0.5 && secs >= 4; if (rec) this.best.ball = secs; s.up = 0; s.down = 2.2; this.onBall(secs, rec); }
    }
    s.down = Math.max(0, s.down - h); s.rest = s.y < s.r + 0.05 ? s.rest + h : 0;
    for (const b of this.bodies) {
      if ((b.st !== 'air' && t - b.hopAt > 0.2) || b.st === 'act' || t - b.batAt < 0.3) continue;
      const q = onto(b.u.x, b.u.y + this.head(b) * 0.6, b.u.z, s.z), dx = s.x - q.x, dy = s.y - q.y, R = s.r + b.u.tall * q.k * 0.42;
      if (dx * dx + dy * dy > R * R) continue;
      b.batAt = t; const low = s.y < s.r + 1.2; s.vy = 6.6 + Math.max(0, b.u.vy) * 0.16 + (low ? 1.6 : 0); s.vx = clamp(s.vx * 0.3 + dx * 1.5 + b.u.vx * 0.12 + rng.range(-0.7, 0.7), -5, 5);
      if (!s.up) s.up = 0.01; s.down = 0; b.u.vy = Math.min(b.u.vy, 3); b.u.punch(-0.3); g.world.bits.burst('star', s.x - dx * 0.5, s.y - s.r * 0.8, s.z + 0.3, 4, { colours: [b.p.c, '#ffffff'], speed: 3.5, life: 0.6, size: 0.3 });
      this.squash = -0.3; g.play('pop', { vol: 0.45, rate: 0.62 + rng.range(0, 0.12), pan: clamp(s.x / 14, -0.7, 0.7) });
    }
  }
  private squash = 0; private blame = 0;

  // ---------------------------------------------------------------- time passes
  tick(dt: number) {
    const n = Math.min(40, Math.max(1, Math.ceil(dt * 75))), h = Math.min(dt, 0.6) / n; for (let i = 0; i < n; i++) this.step(h);
    const s = this.ball, m = this.sph; m.visible = s.on;
    if (s.on) { this.squash = damp(this.squash, 0, 7, dt); m.position.set(s.x, s.y + 0.05, s.z); m.rotation.z -= (s.vx / s.r) * dt; m.rotation.y += dt * 0.35; m.rotation.x = 0.35; const f = this.squash; m.scale.set(s.r * (1 - f * 0.4), s.r * (1 + f * 0.5), s.r);
      const show = s.up > 0 ? Math.floor(s.up) : s.down > 0 ? this.lastBall : -1; if (show >= 0) { this.lastBall = show; this.num.say(String(show)); this.num.at(s.x, s.y, s.z + s.r, s.r * (s.down > 0 ? 1.25 : 0.98)); } else this.num.s.visible = false; }
    // the tallest tower wears its height
    const T = this.tower, y = T.top ? T.top.u.y + T.top.u.tall : 0;
    if (T.top && T.n >= 3) { this.high.say(`${T.n} high!`); this.high.at(T.top.u.x, y + 0.95 * T.top.sc + 0.35, T.top.u.z + 0.3, 0.8); } else this.high.s.visible = false;
    for (const b of this.bodies) if (this.t > b.nameAt) this.name(b);
  }
  private lastBall = 0;

  private step(h: number) {
    const t = (this.t += h), { g } = this; while (this.hops.length && this.hops[0]! < t - 0.8) this.hops.shift();
    this.roll(h);
    for (const b of this.bodies) {
      const u = b.u; u.scale = damp(u.scale, b.sc, 6, h);
      if (b.st === 'act') { b.at += h; u.visible = b.at >= 0; if (b.at >= 0 && (!b.act || b.act(h, b.at))) { b.act = null; u.visible = true; if (b.st === 'act') { b.st = 'air'; b.lane = b.hl; } } continue; }
      if (b.st === 'head') continue;
      if (b.st === 'floor') this.stand(b, h); else this.fly(b, h);
    }
    // two in one place push each other along
    for (let i = 0; i < this.bodies.length; i++) for (let j = i + 1; j < this.bodies.length; j++) { const a = this.bodies[i]!, b = this.bodies[j]!; if (a.st !== 'floor' || b.st !== 'floor' || a.lane !== b.lane) continue; const d = b.u.x - a.u.x, o = 0.36 * (this.wide(a) + this.wide(b)) - Math.abs(d); if (o > 0) { const s = (d < 0 ? -1 : 1) * o * 3 * h; a.u.x -= s / a.p.body.heft; b.u.x += s / b.p.body.heft; } }
    // towers
    let tall = 0, top: Body | null = null;
    for (const b of this.bodies) if (b.st === 'floor' && b.rider) {
      let s = b, k = 1; const n = this.size(b);
      while (s.rider) {
        const r = s.rider, u = r.u, q = r.p.body; k++; r.st = 'head';
        r.offV += (r.off * ((k - 1) * 1.12 - 5.3 * (0.55 + 0.45 * q.grip)) - r.offV * 1.5 + Math.sin(t * (1.5 + r.seed * 0.12) + r.seed) * 0.42 * (k - 1)) * h; r.off += r.offV * h;
        u.x = s.u.x + r.off; u.y = damp(u.y, s.u.y + this.head(s), 26, h); u.z = damp(u.z, s.u.z + 0.05, 9, h); u.vx = u.vy = u.vz = 0; r.lane = s.lane;
        const spin = -(r.off * 0.35 + r.offV * 0.08); u.spin = damp(u.spin, spin, 10, h); u.mood = r.rider ? (n > 3 ? 'brace' : 'idle') : k > 3 ? 'float' : 'cheer'; if (!r.rider && k <= 3 && t - r.hopAt > 2.5) u.mood = 'idle';
        if (Math.abs(r.off) > 0.27 * (this.wide(r) + this.wide(s))) { this.spill(r, 0); if (n >= 3) { this.onFall(n, null); g.play('gasp', { vol: 0.35 }); } break; }
        s = r;
      }
      if (b.rider && k > tall) { tall = k; top = s; }
    }
    const T = this.tower; if (tall === T.n && tall > 1) T.for += h; else { T.n = tall; T.for = 0; } T.top = top;
    if (tall < 3) this.said = Math.min(this.said, tall); else if (tall > this.said && T.for > 0.6) { this.said = tall; const rec = tall > this.best.tower; if (rec) { this.best.tower = tall; this.best.who = `${top!.p.name} on top`; } this.onTower(tall, rec); }
  }
  private stand(b: Body, h: number) {
    const u = b.u, t = this.t; u.y = damp(u.y, laneY(b.lane), 30, h); u.vy = 0; u.vz = 0; u.spin = damp(u.spin, 0, 12, h); u.z = damp(u.z, laneZ(b.lane), 5, h);
    let vx = 0; const n = b.rider ? this.size(b) : 1;
    if (b.stun > 0) { b.stun -= h; u.mood = 'dizzy'; }
    else if (b.rider) { b.idle = 0; u.mood = n > 2 ? 'brace' : 'idle'; }
    else {
      b.idle += h; const dx = b.hx - u.x;
      if (b.idle > 1.3 && (b.lane !== b.hl || Math.abs(dx) > 5)) { this.lob(b, 0.75, 0); return; }
      if (b.idle > 1.1 && Math.abs(dx) > 0.12) { vx = clamp(dx * 3, -5, 5) * b.p.body.stride; u.x += vx * h; if (Math.abs(vx) > 1) u.face = vx > 0 ? 1 : -1; }
      u.mood = Math.abs(vx) > 0.7 ? 'run' : b.p.on || b.p.bot ? 'idle' : 'sit';
      if (u.mood === 'idle' && t > b.faceAt) { b.faceAt = t + 0.7 + (b.seed % 1); const s = this.ball, dx2 = s.x - u.x; if (s.up > 0 && Math.abs(dx2) > 1.5) u.face = dx2 > 0 ? 1 : -1; }
      if (u.mood === 'sit') { b.zed -= h; if (b.zed < 0) { b.zed = 3; this.g.world.bits.burst('zed', u.x + 0.4, u.y + u.tall, u.z + 0.2, 1, { colours: [b.p.c], speed: 0.3, up: 1, gravity: -0.2, drag: 0.4, life: 1.8, size: 0.4 }); } }
    }
    u.vx = vx;
  }
  private fly(b: Body, h: number) {
    const u = b.u, was = u.y, { g } = this; const top = u.vy < 0 && !b.lob ? 1 - 0.18 * (b.p.body.drag - 1) * 5 : 1;
    u.vy -= G * Math.max(0.6, top) * h;
    if (b.lob > 0) b.lob = Math.max(0.0001, b.lob - h); else { u.vz = 0; const a = b.aim; if (a && (a.rider || (a.st !== 'floor' && a.st !== 'head') || !this.bodies.includes(a))) b.aim = null; if (b.aim) { const k = b.aim.u; u.vx = damp(u.vx, clamp((k.x - u.x) * 5, -8, 8), 9, h); u.z = damp(u.z, k.z + 0.05, 5, h); } else u.z = damp(u.z, laneZ(b.lane), 4, h); }
    u.x += u.vx * h; u.y += u.vy * h; u.z += u.vz * h; u.spin += b.sp * h;
    if (!b.lob) { const [l, r] = span(u.z), m = this.wide(b) * 0.5; if (u.x < l + m && u.vx < 0) { u.x = Math.max(u.x, l + m - 0.3); u.vx = Math.abs(u.vx) * 0.6; } if (u.x > r - m && u.vx > 0) { u.x = Math.min(u.x, r - m + 0.3); u.vx = -Math.abs(u.vx) * 0.6; } }
    if (b.stun <= 0 && b.sp === 0) u.mood = u.vy > 0 && u.mood === 'flail' ? 'flail' : 'air';
    // somebody's head?
    if (u.vy < 0 && !b.lob && b.stun <= 0) for (const q of this.bodies) {
      if (q === b || q.on === b || q.st === 'act' || q.rider || Math.abs(q.u.z - u.z) > 0.95 || q.lob) continue; const y = q.u.y + this.head(q); if (was < y - 0.05 || u.y > y) continue; const d = u.x - q.u.x; if (Math.abs(d) > 0.25 * (this.wide(b) + this.wide(q))) continue;
      if (q.st === 'air') { u.vy = this.power(b) * 0.7; q.u.vy = Math.min(q.u.vy, 0) - 4; q.aim = null; u.punch(0.25); q.u.punch(-0.4); this.noise('squeak', 0.4, 1, u.x); return; }
      const hit = -u.vy; b.st = 'head'; b.on = q; q.rider = b; b.off = clamp(d, -0.5, 0.5); b.offV = clamp(u.vx * 0.12, -0.5, 0.5); b.aim = null; b.sp = 0; b.idle = 0; q.idle = 0; u.punch(-Math.min(0.3, hit * 0.02));
      let k = 1; for (let s: Body | null = q; s; s = s.on) { s.u.punch(-0.26 / k); k++; } this.g.sound.ladder(k + 1, 0.3); this.noise('boing', 0.3, 0.6 + k * 0.12, u.x); g.world.bits.burst('puff', u.x, y, u.z + 0.2, 4, { speed: 2, size: 0.2, life: 0.6 }); return;
    }
    if (!b.lob) { const l = clamp(Math.round((3.7 - u.z) / 1.9), 0, 3); if (l !== b.lane && u.y > laneY(l) - 0.05 && Math.abs(u.z - laneZ(l)) < 0.8) b.lane = l; }
    const y = b.lob ? b.hy : laneY(b.lane);
    if (u.y <= y && u.vy < 0 && (!b.lob || b.lob < 0.05)) {
      const hit = -u.vy; u.y = y; u.vy = 0; u.vz = 0; b.st = 'floor'; b.lob = 0; b.idle = 0; b.aim = null; b.sp = 0; u.spin = Math.atan2(Math.sin(u.spin), Math.cos(u.spin)); u.punch(-clamp(hit * 0.024, 0.05, 0.42)); u.mood = 'idle';
      if (hit > 9) { g.world.bits.burst('puff', u.x, y + 0.15, u.z + 0.3, b.fresh ? 9 : 4); this.noise('land', b.fresh ? 0.55 : 0.3, 1, u.x); }
      if (b.fresh) { b.fresh = false; g.world.bits.burst('star', u.x, y + 0.6, u.z + 0.3, 10, { colours: [b.p.c, '#ffffff'], speed: 5, life: 0.9, size: 0.3 }); g.sound.ladder(this.bodies.indexOf(b), 0.3); g.world.shake(0.1); for (const q of this.bodies) if (q !== b && q.st === 'floor' && Math.abs(q.u.x - u.x) < 3) q.u.punch(0.18); }
    }
  }
}
