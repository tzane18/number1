import { ALONE, NEAR } from '../../shared/near';
import { dice } from '../../shared/steady';
import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../../shared/rng';
import type { Doodle } from '../../shared/doodle';
import { inkOn } from '../../shared/proto';
import type { Player } from '../players';
import { Crew, Puppet } from './puppet';
import { Bits } from './bits';
import { Prop } from './kit';

export type Mix = 'day' | 'theatre' | 'dusk' | 'night' | 'space';
const LIGHT: Record<Mix, { sky: string; hemi: [string, string, number]; sun: [string, number, [number, number, number]] }> = {
  day: { sky: '#bfe8f2', hemi: ['#fff8e6', '#d8b27c', 1.75], sun: ['#fff4dc', 2.5, [7, 15, 12]] },
  theatre: { sky: '#6d1f2c', hemi: ['#ffe9d0', '#7c3a3a', 1.25], sun: ['#fff0d0', 2.9, [3, 15, 14]] },
  dusk: { sky: '#ffb787', hemi: ['#ffe2c2', '#a06a7c', 1.5], sun: ['#ffd9a0', 2.4, [-12, 9, 10]] },
  night: { sky: '#232a52', hemi: ['#aab6ff', '#3a3560', 1.15], sun: ['#cfd8ff', 1.9, [-6, 15, 10]] },
  space: { sky: '#171433', hemi: ['#b9b3ff', '#4a2f6e', 1.25], sun: ['#ffffff', 2.2, [6, 12, 12]] },
};

/** Where the camera is and what it looks at. */
export interface Shot { x: number; y: number; z: number; lx: number; ly: number; lz: number; fov: number }
const HOME: Shot = { x: 0, y: 7, z: 24, lx: 0, ly: 2.4, lz: 0, fov: 30 };

/**
 * The toy theatre. One renderer, one crew of puppets, one bag of confetti, and a `set` group
 * that each round fills with its own cardboard and that is thrown away afterwards.
 */
export class World {
  readonly scene = new THREE.Scene();
  readonly cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 400);
  readonly renderer: THREE.WebGLRenderer;
  readonly crew = new Crew(72);
  readonly bits: Bits;
  /** put this round's scenery in here */
  set = new THREE.Group();
  readonly sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private props: Prop[] = [];
  private tags = new Map<Puppet, Tag>(); /** names that stay, so that a passing remark can give way to them again */ private names = new Map<Puppet, { text: string; c?: string; size?: number }>();
  private byPlayer = new Map<Player, Puppet>();
  private ticks: ((dt: number, t: number) => void)[] = [];
  private t = 0;
  // camera rig
  shot: Shot = { ...HOME };
  private goal: Shot = { ...this.shot };
  private from: Shot | null = null; private moveT = 0; private moveFor = 0; private follow = 5;
  private trauma = 0; private kick = 0;
  /**
   * Where there is no television, every phone may stay with its own contestant. A round sets this: it gets that contestant and the shot everybody shares,
   * and answers with what to see instead, or null for the shared one. On a television nothing happens. Only this one lens moves, nobody else hears of it,
   * and nothing in a show may ever ask where it is.
   */
  own: ((u: Puppet, shot: Readonly<Shot>) => Partial<Shot> | null) | null = null;
  /** whose phone this is, and nobody on a television */ owner: Player | null = null;
  private lean = 0; private mine: Shot = { ...HOME };
  /** seconds of frozen puppets left, for impacts */
  private stop = 0;
  slow = 1;
  quality = 1;
  private odd = false;
  /** skip the drawing itself, for fast automated games */
  blind = false;
  // replay tape: the last few seconds of everybody
  private tape: { t: number; s: Snap[]; o: PropSnap[] }[] = []; private films: THREE.Object3D[] = []; private tapeAt = 0; private wanted: { p: Player; u: Puppet; at: number; how: number }[] = [];
  readonly moments = new Map<Player, Moment>();
  replaying = false;

  /** `draft` leaves out shadows and smoothing, for test pictures on machines without a graphics card */
  constructor(readonly canvas: HTMLCanvasElement, draft = false) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !draft, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = !draft;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.hemi = new THREE.HemisphereLight();
    this.sun = new THREE.DirectionalLight('#fff', 2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(draft ? 1024 : 2048);
    this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.035; this.sun.shadow.radius = 3;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.set, this.crew.group);
    this.bits = new Bits(this.scene);
    this.light('day');
    this.size();
    addEventListener('resize', () => this.size());
  }

  size() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio((NEAR ? Math.min(devicePixelRatio || 1, 3, 1400 / w) : Math.min(devicePixelRatio || 1, 2, 2560 / w)) * this.quality);
    this.renderer.setSize(w, h, false);
    this.cam.aspect = w / h;
  }
  /** Turn detail down when the laptop is struggling. */
  /** 0 looks after itself, 1 always sharp, 2 always fast */ pinned = 0;
  pin(how: number) { if (how === this.pinned) return; this.pinned = how; this.setQuality(how === 2 ? 0.6 : 1); }
  setQuality(q: number) { if (q === this.quality) return; this.quality = q; this.sun.shadow.mapSize.setScalar(q < 0.75 ? 1024 : 2048); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.size(); }

  light(m: Mix, o: { sky?: string; spread?: number } = {}) {
    const L = LIGHT[m];
    this.scene.background = new THREE.Color(o.sky ?? L.sky);
    this.hemi.color.set(L.hemi[0]); this.hemi.groundColor.set(L.hemi[1]); this.hemi.intensity = L.hemi[2];
    this.sun.color.set(L.sun[0]); this.sun.intensity = L.sun[1];
    this.sunDir.set(...L.sun[2]).normalize();
    this.spread(o.spread ?? 16);
  }
  private sunDir = new THREE.Vector3(1, 2, 2);
  /** half width of the area that receives crisp shadows, centred on where the camera looks */
  spread(r: number) { const c = this.sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 110; c.updateProjectionMatrix(); }

  // ------------------------------------------------------------ camera
  /** Glide to a shot over `secs`. 0 cuts. */
  look(s: Partial<Shot>, secs = 1.2) {
    this.goal = { ...this.goal, ...s };
    if (secs <= 0) { this.shot = { ...this.goal }; this.from = null; } else { this.from = { ...this.shot }; this.moveT = 0; this.moveFor = secs; }
  }
  /** Keep chasing a moving target. Call every frame. `k` is how tightly. */
  chase(s: Partial<Shot>, k = 4) { this.goal = { ...this.goal, ...s }; this.from = null; this.follow = k; }
  /** 0..1. Tiny for a bump, 0.6 for the winner. */
  shake(v: number) { if (!this.calm) this.trauma = Math.min(1, this.trauma + v); }
  /** the host has asked for a picture that keeps still */ calm = false;
  /** A quick lens punch in. */
  punch(v = 1) { if (!this.calm) this.kick += v * 2.4; }
  /** Freeze the actors for a few hundredths of a second so a hit lands. */
  hitstop(s = 0.06) { this.stop = Math.max(this.stop, Math.min(0.2, s)); }

  // ------------------------------------------------------------ actors
  /** This player's puppet for this round. Give a drawing to use instead of their usual contestant. */
  puppet(p: Player, d?: Doodle | null): Puppet {
    const old = this.byPlayer.get(p);
    if (old && !d) return old;
    if (old) this.removePuppet(old);
    const u = this.crew.add(d ?? p.look ?? p.d ?? BLANK, p.c);
    this.byPlayer.set(p, u);
    return u;
  }
  puppetOf(p: Player): Puppet | undefined { return this.byPlayer.get(p); }
  /** A puppet that belongs to nobody. */
  extra(d: Doodle, colour = '#1d1a26', res = 256): Puppet { return this.crew.add(d, colour, res); }
  removePuppet(u: Puppet) { this.untag(u); for (const [p, q] of this.byPlayer) if (q === u) this.byPlayer.delete(p); this.crew.remove(u); }
  /** Float a name over a puppet. `secs` makes it temporary, and afterwards the lasting one comes back by itself. */
  tag(u: Puppet, text: string, o: { c?: string; secs?: number; size?: number } = {}) {
    const old = this.tags.get(u), lasting = this.names.get(u); if (o.secs === undefined) this.names.set(u, { text, c: o.c, size: o.size });
    if (old && old.text === text) { old.left = lasting?.text === text ? Infinity : o.secs ?? Infinity; return; }
    if (old) old.dispose();
    let small = ''; for (const [p, q] of this.byPlayer) if (q === u && p.extra && text === p.name) small = p.extra === 'walk' ? 'asleep' : 'house';
    this.tags.set(u, new Tag(this.scene, text, o.c ?? '#1d1a26', o.secs ?? Infinity, (o.size ?? 1) * (small ? 0.78 : 1), small));
  }
  untag(u: Puppet) { this.names.delete(u); const t = this.tags.get(u); if (t) { t.dispose(); this.tags.delete(u); } }
  /** Name everybody for as long as there is room. In a big crowd names show for a few seconds, long enough to find yourself. */
  tagAll(ps: Player[], limit = 12) { for (const p of ps) { const u = this.byPlayer.get(p); if (u) this.tag(u, p.name, ps.length <= limit ? { c: p.c } : { c: p.c, secs: 4.5, size: 0.8 }); } }

  // ------------------------------------------------------------ instant replay
  /** Something glorious is happening to this player right now. */
  moment(p: Player, how = 1) { const u = this.byPlayer.get(p); if (!u || this.replaying) return; const old = this.moments.get(p); if (old && old.how > how) return; this.wanted = this.wanted.filter(w => w.p !== p); this.wanted.push({ p, u, at: this.t, how }); }
  /** Let replays show these things too, wherever they were at the time: the knife, the parcel, the wave. At most 24, and give the outer object only. */
  film(...o: THREE.Object3D[]) { for (const x of o) if (!this.films.includes(x)) this.films.push(x); if (this.films.length > 24) this.films.splice(0, this.films.length - 24); }
  private record() {
    if (this.replaying || this.t - this.tapeAt < 1 / 32) return; this.tapeAt = this.t;
    this.tape.push({ t: this.t, s: this.crew.puppets.map(u => ({ u, x: u.x, y: u.y, z: u.z, vx: u.vx, vy: u.vy, vz: u.vz, spin: u.spin, turn: u.turn, scale: u.scale, face: u.face, mood: u.mood, visible: u.visible })), o: this.films.map(o => ({ o, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), v: o.visible && !!o.parent })) });
    while (this.tape.length && this.tape[0]!.t < this.t - 3.2) this.tape.shift();
    for (const w of [...this.wanted]) if (this.t > w.at + 0.95) this.keepMoment(w);
  }
  private keepMoment(w: { p: Player; u: Puppet; at: number; how: number }) { this.wanted.splice(this.wanted.indexOf(w), 1); const f = this.tape.filter(q => q.t > w.at - 0.85 && q.t < w.at + 0.95); if (f.length > 12) this.moments.set(w.p, { p: w.p, u: w.u, how: w.how, at: w.at, frames: f }); }
  /** Call when an event ends, so a disaster in the very last second still counts. */
  flushMoments() { for (const w of [...this.wanted]) this.keepMoment(w); }
  /** Where to stand for a replay so that no scenery is in the way. Small things that still block the view are taken off. */
  private vantage(m: Moment, back: number): { x: number; y: number; z: number } {
    const f = m.frames, big = Math.max(0.8, m.u.scale), spots = [0.05, 0.3, 0.5, 0.7, 0.95].map(k => f[Math.round(k * (f.length - 1))]!.s.find(z => z.u === m.u)).filter((z): z is Snap => !!z), sg = (spots[0]?.x ?? 0) > 0 ? -1 : 1;
    const views = [{ x: sg * 3.2, y: 2.6, z: 8.6 }, { x: -sg * 3.2, y: 2.6, z: 8.6 }, { x: sg * 1.4, y: 5.2, z: 7.6 }, { x: 0, y: 6.8, z: 6.2 }].map(v => ({ x: v.x * back, y: v.y * back, z: v.z * back })), ray = new THREE.Raycaster(), at = new THREE.Vector3(), to = new THREE.Vector3(); ray.camera = this.cam;
    const shown = (o: THREE.Object3D | null): boolean => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    this.set.updateMatrixWorld(true);
    // the largest thing it belongs to that is still small: a cow is taken off whole, and not only her body
    const box = new THREE.Box3(), size = new THREE.Vector3(), whole = new Map<THREE.Object3D, THREE.Object3D | null>(), long = (o: THREE.Object3D) => box.setFromObject(o).getSize(size).length();
    const small = (o: THREE.Object3D): THREE.Object3D | null => { let r = whole.get(o); if (r !== undefined) return r; r = null; for (let q: THREE.Object3D | null = o; q && q !== this.set && long(q) < 9 * big; q = q.parent) r = q; whole.set(o, r); return r; };
    let best = views[0]!, least = Infinity, block = new Set<THREE.Object3D>();
    for (const v of views) {
      let n = 0; const hit = new Set<THREE.Object3D>();
      for (const s of spots) for (const up of [0.5, 1.6]) { at.set(s.x + v.x * big, s.y + v.y * big, s.z + v.z * big); to.set(s.x, s.y + up * big, s.z).sub(at); ray.far = to.length() - big * 0.9; ray.set(at, to.normalize()); const h = ray.intersectObjects(this.set.children, true).filter(q => shown(q.object)); if (h.length) { n += h.some(q => !small(q.object)) ? 1 : 0.2; for (const q of h) hit.add(q.object); } }
      if (n < least) { least = n; best = v; block = hit; } if (!n) break;
    }
    for (const o of block) { const q = small(o); if (q) q.visible = false; }
    return best;
  }
  /** How far back the camera has to stand to get in what the star holds up: 1 for nothing at all, 1.45 for a parcel twice as tall as they are. */
  private room(m: Moment): number {
    const big = Math.max(0.8, m.u.scale), box = new THREE.Box3(); let top = 0;
    for (const at of [m.at - 0.15, m.at]) {
      const f = m.frames.reduce((a, b) => Math.abs(b.t - at) < Math.abs(a.t - at) ? b : a), s = f.s.find(z => z.u === m.u); if (!s) continue;
      for (const z of f.o) if (z.v && Math.abs(z.p.x - s.x) < 1.6 * big && Math.abs(z.p.z - s.z) < 1.6 * big && z.p.y > s.y + 0.8 * big && z.p.y < s.y + 5 * big) { z.o.position.copy(z.p); z.o.quaternion.copy(z.q); z.o.scale.copy(z.s); z.o.updateMatrixWorld(true); if (!box.setFromObject(z.o).isEmpty()) top = Math.max(top, (box.max.y - s.y) / big); }
    }
    return 1 + clamp((Math.min(top, 6) - 3.4) / 3.4, 0, 0.45);
  }
  /** Show a moment again, close and slow. `step` is called with 0..1 and returns nothing. Drive it from the show clock. */
  startReplay(m: Moment): (k: number) => void {
    this.replaying = true; const f = m.frames, b = f[f.length - 1]!.t, on = f.findIndex(q => q.s.some(z => z.u === m.u && z.visible)); let i = 0;
    // nobody wants to watch an empty stage: begin when the star comes on
    const a = on > 0 && f[on]!.t < m.at - 0.3 ? f[on]!.t : f[0]!.t;
    // the confetti and the names belong to the end of the event, not to this moment. Only the star keeps a name
    this.bits.clear(); for (const u of [...this.tags.keys()]) this.untag(u); this.tag(m.u, m.p.name, { c: m.p.c });
    // whatever came flying at the star stays in the picture, even in front of them
    const near = new Set<Puppet>(), then = f.reduce((q, z) => (Math.abs(z.t - m.at + 0.3) < Math.abs(q.t - m.at + 0.3) ? z : q)), hit = f.reduce((q, z) => (Math.abs(z.t - m.at) < Math.abs(q.t - m.at) ? z : q));
    { const s0 = then.s.find(z => z.u === m.u), s1 = hit.s.find(z => z.u === m.u); if (s0 && s1) for (const z of hit.s) { const y = then.s.find(q => q.u === z.u); if (!y || z.u === m.u) continue; const d1 = Math.hypot(z.x - s1.x, z.y - s1.y, z.z - s1.z), d0 = Math.hypot(y.x - s0.x, y.y - s0.y, y.z - s0.z); if (d1 < 2.6 * Math.max(0.8, m.u.scale) && d0 - d1 > 0.6) near.add(z.u); } }
    const seen = new Set(f.flatMap(q => q.s.map(z => z.u)));
    for (const u of this.crew.puppets) if (!seen.has(u)) u.visible = false;
    const filmed = new Set(f.flatMap(q => q.o.map(z => z.o))); for (const o of filmed) { if (!o.parent) this.set.add(o); o.visible = false; } // out of the way while we look for a place to stand
    const back = this.room(m), from = this.vantage(m, back), eye = 1.15 + (back - 1) * 1.5;
    // the camera follows a smoothed copy of the path, so it glides without ever falling behind, whatever the frame rate
    const path = f.map(q => q.s.find(z => z.u === m.u)).map((z, i, l) => z ?? l.find(y => y) ?? { x: 0, y: 0, z: 0 });
    const glide = f.map((q, i) => { let x = 0, y = 0, z = 0, w = 0; const put = (j: number) => { const p = path[j], c = p ? 0.2 - Math.abs(f[j]!.t - q.t) : 0; if (!p || c <= 0) return false; x += p.x * c; y += p.y * c; z += p.z * c; w += c; return true; }; for (let j = i; put(j); j--); for (let j = i + 1; put(j); j++); return { x: x / w, y: y / w, z: z / w }; });
    return k => {
      const t = a + (b - a) * clamp(k); while (i < f.length - 2 && f[i + 1]!.t < t) i++;
      const p = f[i]!, q = f[i + 1]!, h = clamp((t - p.t) / Math.max(1e-3, q.t - p.t));
      for (const z of p.s) { const n = q.s.find(y => y.u === z.u) ?? z, u = z.u; u.x = lerp(z.x, n.x, h); u.y = lerp(z.y, n.y, h); u.z = lerp(z.z, n.z, h); u.vx = z.vx * 0.45; u.vy = z.vy * 0.45; u.vz = z.vz * 0.45; u.spin = lerp(z.spin, n.spin, h); u.turn = z.turn; u.scale = z.scale; u.face = z.face; u.mood = z.mood; u.visible = z.visible && (u === m.u || near.has(u) || !(u.z > m.u.z + 0.9 && Math.abs(u.x - m.u.x) < 5)); }
      for (const z of p.o) { const n = q.o.find(y => y.o === z.o) ?? z; z.o.position.lerpVectors(z.p, n.p, h); z.o.quaternion.slerpQuaternions(z.q, n.q, h); z.o.scale.lerpVectors(z.s, n.s, h); z.o.visible = z.v; }
      const big = Math.max(0.8, m.u.scale), c = glide[i]!, d = glide[i + 1] ?? c, x = lerp(c.x, d.x, h), y = lerp(c.y, d.y, h), z = lerp(c.z, d.z, h);
      this.chase({ x: x + from.x * big, y: y + from.y * big, z: z + from.z * big, lx: x, ly: y + eye * big, lz: z, fov: 30 }, 1000);
    };
  }

  // ------------------------------------------------------------ set building
  add<T extends THREE.Object3D>(o: T, x = 0, y = 0, z = 0): T { o.position.set(x, y, z); this.set.add(o); return o; }
  /** A hand drawn paper prop that shimmers like the contestants do. */
  prop(d: Doodle, height: number, x = 0, y = 0, z = 0, o: { still?: boolean; res?: number } = {}): Prop { const p = new Prop(d, height, o.res ?? 256, o.still); p.mesh.position.set(x, y, z); this.set.add(p.mesh); this.props.push(p); return p; }
  /** Run a function every frame until the set is struck. */
  every(fn: (dt: number, t: number) => void) { this.ticks.push(fn); }
  /**
   * Paint something that takes long, such as a big canvas, once for every picture that is really shown, with the time since the last one.
   * Where several phones run a show in step a slow phone does several steps between two pictures. So this is for the eyes only: nothing in the show may depend on it.
   */
  paint(fn: (dt: number) => void) { this.paints.push(fn); }
  private paints: ((dt: number) => void)[] = []; private dry = 0;
  /** Clear the stage completely. */
  strike() {
    this.own = null; this.lean = 0;
    for (const t of this.tags.values()) t.dispose();
    this.tags.clear(); this.names.clear(); this.byPlayer.clear(); this.crew.clear(); this.bits.clear();
    for (const p of this.props) p.dispose();
    this.props = []; this.ticks = []; this.paints = []; this.dry = 0;
    this.set.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && !(m.geometry.userData.keep)) m.geometry.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; for (const k of Array.isArray(mat) ? mat : mat ? [mat] : []) if (!k.userData.keep) { (k as THREE.MeshStandardMaterial).map?.dispose?.(); k.dispose(); } });
    // pictures of things that were thrown away in the middle of an event. Anything that is still wanted is simply sent again
    for (const t of uploaded) if (!t.userData.keep) { uploaded.delete(t); t.dispose(); }
    this.set.removeFromParent();
    this.set = new THREE.Group(); this.scene.add(this.set);
    this.slow = 1; this.trauma = 0; this.stop = 0; this.tape = []; this.films = []; this.wanted = []; this.moments.clear(); this.replaying = false;
  }

  /** Screen position in pixels of a point in the world, for DOM overlays. */
  screen(x: number, y: number, z: number): { x: number; y: number; on: boolean } { const v = V.set(x, y, z).project(this.cam); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, on: v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 }; }

  /** seconds that have passed in here */ get time() { return this.t; }
  /** In a show on several phones every scene begins from the same picture, whoever has or has not seen the one before. */
  still(t = this.t) { this.own = null; this.lean = 0; this.t = this.tapeAt = t; this.shot = { ...HOME }; this.goal = { ...HOME }; this.from = null; this.moveT = this.moveFor = this.kick = 0; this.follow = 5; this.light('day'); }

  frame(dt: number) { this.step(dt); this.draw(); }
  /** Everybody and everything moves on by this much. */
  step(dt: number) {
    const act = dt * this.slow;
    this.t += act; this.dry += act;
    this.stop -= dt;
    this.crew.update(this.stop > 0 ? 0.0001 : act); this.record();
    for (const p of this.props) p.update(act);
    this.bits.update(act, this.cam);
    // camera
    const s = this.shot, g = this.goal, keys = ['x', 'y', 'z', 'lx', 'ly', 'lz', 'fov'] as const;
    if (this.from) { this.moveT += dt; const k = smooth(this.moveT / this.moveFor); for (const q of keys) s[q] = lerp(this.from[q], g[q], k); if (this.moveT >= this.moveFor) this.from = null; }
    else for (const q of keys) s[q] = damp(s[q], g[q], this.follow, dt);
    const v = this.owned(s, dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.35); this.kick = damp(this.kick, 0, 7, dt);
    const sh = this.trauma * this.trauma, n = (k: number) => Math.sin(this.t * 43 * k + k * 9) * Math.cos(this.t * 29 * k + k);
    // narrow windows (tablets) pull back so nothing important falls off the sides
    const wide = clamp((16 / 9) / this.cam.aspect, 1, 1.6), px = v.lx + (v.x - v.lx) * wide, py = v.ly + (v.y - v.ly) * wide, pz = v.lz + (v.z - v.lz) * wide;
    this.cam.position.set(px + n(1) * sh * 0.5, py + n(1.3) * sh * 0.45, pz);
    this.cam.lookAt(v.lx + n(0.8) * sh * 0.3, v.ly + n(1.1) * sh * 0.3, v.lz);
    this.cam.rotateZ(n(0.7) * sh * 0.02);
    const fov = v.fov - this.kick; if (Math.abs(fov - this.cam.fov) > 0.001 || this.asp !== this.cam.aspect) { this.cam.fov = fov; this.asp = this.cam.aspect; this.cam.updateProjectionMatrix(); }
    // after the camera, so that scenery which travels with the view is never a frame behind
    for (const f of this.ticks) f(act, this.t);
    this.sun.target.position.set(v.lx, v.ly * 0.4, v.lz); this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 50);
    for (const [u, t] of [...this.tags]) if (!t.update(dt, u, this.cam)) { t.dispose(); this.tags.delete(u); const n = this.names.get(u); if (n) { this.tag(u, n.text, n); this.tags.get(u)?.update(0, u, this.cam); } }
  }
  /** The shared shot, or the way from it to the owner of this phone and back. */
  private owned(s: Shot, dt: number): Shot {
    const u = this.own && this.owner && !this.replaying ? this.byPlayer.get(this.owner) : undefined, want = u ? this.own!(u, s) : null, keys = ['x', 'y', 'z', 'lx', 'ly', 'lz', 'fov'] as const;
    if (want) { if (this.lean < 0.001) this.mine = { ...s }; const g = { ...s, ...want }; for (const q of keys) this.mine[q] = damp(this.mine[q], g[q], 5, dt); }
    this.lean = want ? Math.min(1, this.lean + dt * 1.6) : Math.max(0, this.lean - dt * 1.6); if (this.lean <= 0) return s;
    const k = smooth(this.lean), out = { ...s }; for (const q of keys) out[q] = lerp(s[q], this.mine[q], k); return out;
  }
  /** And this is what it looks like. */
  draw() {
    if (this.blind) return; if (this.paints.length) { const d = Math.min(this.dry, 0.25); dice.aside(() => { for (const f of this.paints) f(d); }); } this.dry = 0;
    // a tired laptop draws the shadows only for every second picture, which is hard to see and saves a lot
    const map = this.renderer.shadowMap; map.autoUpdate = this.quality > 0.65; if (!map.autoUpdate && (this.odd = !this.odd)) map.needsUpdate = true;
    dice.aside(() => this.renderer.render(this.scene, this.cam));
  }
  private asp = 0;
}
/** Every picture that is on the graphics card right now: the renderer starts to listen for its end the moment it is sent there. */
const uploaded = new Set<THREE.Texture>();
{ const T = THREE.Texture.prototype as unknown as { addEventListener(type: string, fn: unknown): void }, listen = T.addEventListener; T.addEventListener = function (this: THREE.Texture, type, fn) { if (type === 'dispose') uploaded.add(this); listen.call(this, type, fn); }; }
interface Snap { u: Puppet; x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number; turn: number; scale: number; face: Puppet['face']; mood: Puppet['mood']; visible: boolean }
interface PropSnap { o: THREE.Object3D; p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3; v: boolean }
export interface Moment { p: Player; u: Puppet; how: number; at: number; frames: { t: number; s: Snap[]; o: PropSnap[] }[] }
const V = new THREE.Vector3();
const BLANK: Doodle = { s: [{ c: 0, w: 26, p: [340, 260, 660, 260, 700, 740, 300, 740, 340, 260] }, { c: 0, w: 30, p: [440, 420, 500, 360, 560, 420, 500, 500, 500, 560] }, { c: 0, w: 34, p: [500, 640, 502, 642] }], e: [[400, 330, 1], [600, 330, 1]] };

/** A name on a paper label, always the same size on screen. */
class Tag {
  private s: THREE.Sprite; private life = 0;
  /** `small` is a second word in grey, for contestants who are not really here */
  constructor(scene: THREE.Scene, readonly text: string, colour: string, public left: number, private size: number, small = '') {
    // where one person plays alone, everybody else is from the house anyway
    const plain = !!small; if (NEAR) { this.size *= small ? 1.6 : 1.5; if (ALONE && small === 'house') small = ''; }
    const c = document.createElement('canvas'), g = c.getContext('2d')!, F = '800 54px Shantell, sans-serif', S = '700 38px Shantell, sans-serif';
    g.font = S; const extra = small ? Math.ceil(g.measureText(small).width) + 18 : 0; g.font = F; const tw = Math.ceil(g.measureText(text).width), w = tw + 56 + extra, h = 84; c.width = w; c.height = h;
    g.font = F; g.fillStyle = plain ? '#fffdf6' : colour; g.strokeStyle = plain ? colour : '#fffdf6'; g.lineWidth = 7; g.beginPath(); g.roundRect(5, 5, w - 10, h - 10, 26); g.fill(); g.stroke();
    g.fillStyle = plain ? '#1d1a26' : inkOn(colour); g.textBaseline = 'middle'; g.fillText(text, 28, h / 2 + 3); if (small) { g.font = S; g.fillStyle = '#8b8494'; g.fillText(small, 28 + tw + 16, h / 2 + 6); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    this.s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false }));
    this.s.renderOrder = plain ? 49 : 50; /* a real person is never behind one of ours */ this.s.userData.a = w / h; this.s.visible = false; /* until it has its size and place */ scene.add(this.s);
  }
  update(dt: number, u: Puppet, cam: THREE.PerspectiveCamera): boolean {
    this.life += dt; this.left -= dt;
    const out = clamp(this.left * 5), k = Math.min(1, this.life * 6), pop = k < 1 ? 1 + Math.sin(k * Math.PI) * 0.25 : 1;
    // 40 px high at 1080p whatever the lens is doing
    const h = 0.041 * 2 * Math.tan((cam.fov * Math.PI) / 360) * this.size * pop * out;
    this.s.scale.set(h * (this.s.userData.a as number), h, 1);
    this.s.position.set(u.x, u.y + u.tall + 0.28 * u.scale, u.z);
    this.s.visible = u.visible && u.ghost < 0.9;
    return this.left > 0;
  }
  dispose() { this.s.removeFromParent(); this.s.material.map?.dispose(); this.s.material.dispose(); }
}
