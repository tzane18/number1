import * as THREE from 'three';
import type { Doodle } from '../../shared/doodle';
import { Bag, clamp, lerp, smooth } from '../../shared/rng';
import type { Game } from '../game';
import { FONT, letter, slab } from '../world/kit';
import { BALLOONS, CANNON, GOOSE, MOLE, SHEEP, STORK, TOILET } from './_lobby_art';
import { roofY, span, TENT, wire, type Cut, type Green } from './_lobby_set';
import { G, type Body, type Toy } from './_lobby_toy';

/** Little things that take a while: a stork flying off, a toilet going back to wherever it came from. */
export class Jobs {
  private l: { t: number; secs: number; fn: (k: number, t: number, dt: number) => void; end?: () => void }[] = [];
  /** `fn` hears how far along we are, 0 to 1, and the seconds */
  run(secs: number, fn: (k: number, t: number, dt: number) => void, end?: () => void) { this.l.push({ t: 0, secs, fn, end }); }
  later(secs: number, end: () => void) { this.run(secs, () => {}, end); }
  tick(dt: number) { for (const j of [...this.l]) { j.t += dt; j.fn(clamp(j.t / j.secs), j.t, dt); if (j.t >= j.secs) { this.l.splice(this.l.indexOf(j), 1); j.end?.(); } } }
}

type Act = (dt: number, t: number) => boolean;
const STRAW = ['#f7e09a', '#d9ae4d', '#fff0b8', '#c99a3c'], MUD = ['#8b5a34', '#a9744a', '#6d4427'], WATER = ['#8fd8ee', '#1fa7c9', '#ffffff'];

/** A drawer full of ways to arrive. Every one of them ends with a landing at home within two seconds. */
export function arrivals(g: Game, toy: Toy, set: Green, jobs: Jobs): { next(b: Body): void; costume(b: Body): void; names: string[]; only?: string } {
  const w = g.world, rng = g.rng, cuts = set.cuts, bits = w.bits;
  const play: Game['play'] = (n, o = {}) => g.play(n, { ...o, vol: (o.vol ?? 1) * 0.6 });
  /** whatever is left over shrinks away in a puff */
  const poof = (c: Cut, y = 0.5) => { bits.burst('puff', c.m.position.x, c.m.position.y + y, c.m.position.z + 0.2, 8); c.free(); };
  /** jump up out of something at home and come straight down again */
  const up = (b: Body, turns = 0, T = 0.62) => { b.u.scale = b.sc; toy.lob(b, T, turns); };

  // one parcel, printed once
  let box: THREE.MeshStandardMaterial | null = null; const crates: THREE.Mesh[] = [];
  const parcel = () => {
    const old = crates.pop(); if (old) { old.visible = true; return old; }
    if (!box) { const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d')!; q.fillStyle = '#cfa066'; q.fillRect(0, 0, 256, 256); q.fillStyle = '#e9d3a3'; q.fillRect(108, 0, 40, 256); q.translate(256, 256); q.rotate(Math.PI); letter(q, 'THIS WAY', 128, 118, 220, 50, { font: FONT.hand, colour: '#a02318' }); letter(q, 'UP', 128, 172, 200, 62, { colour: '#a02318' }); q.fillStyle = '#a02318'; for (const x of [70, 186]) { q.beginPath(); q.moveTo(x, 22); q.lineTo(x + 26, 56); q.lineTo(x + 10, 56); q.lineTo(x + 10, 88); q.lineTo(x - 10, 88); q.lineTo(x - 10, 56); q.lineTo(x - 26, 56); q.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; box = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }); }
    const geo = new THREE.BoxGeometry(1, 1, 0.8); geo.translate(0, 0.5, 0); const m = new THREE.Mesh(geo, box); m.castShadow = true; w.set.add(m); return m;
  };
  const bales: THREE.Mesh[] = [];
  const bale = () => { const old = bales.pop(); if (old) { old.visible = true; return old; } const m = slab(1, 0.72, 0.7, '#e2bd62', { raw: true }); w.set.add(m); return m; };

  const drawer: Record<string, (b: Body) => Act> = {
    /** falls out of the sky, bounces off the big tent */
    tent: b => { const u = b.u, x = TENT.x + rng.range(1, 4.4) * (b.hx < TENT.x - 1 ? -0.35 : 1), y = roofY(x); let v = -9; u.place(x, 14.5, TENT.z + 0.7); u.mood = 'flail'; play('whoosh', { vol: 0.5 }); return dt => { v -= 14 * dt; u.y += v * dt; u.vy = v; u.spin += dt * 4; if (u.y > y) return false; u.y = y; set.bump(-0.35); play('boing', { rate: 0.6 }); u.punch(-0.5); bits.burst('puff', x, y, TENT.z + 1, 8); toy.lob(b, 1, rng.chance(0.5) ? 1 : -1); return true; }; },
    /** shot out of the cannon behind the hill */
    cannon: b => { const u = b.u, x = 11.6, c = cuts.get(CANNON, 3.4); u.visible = false; let shot = false; jobs.run(1.5, k => c.at(x, -1.2 + Math.min(1, k * 5) * 2.1 - Math.max(0, k - 0.8) * 14, -9.2, k > 0.24 && k < 0.36 ? -0.15 : 0, k > 0.24 && k < 0.34 ? 1.15 : 1), () => c.free()); play('creak', { vol: 0.4 });
      return (_, t) => { if (t < 0.36) { u.visible = false; u.place(x - 1.2, -9, -9); return false; } if (!shot) { shot = true; u.visible = true; u.place(x - 1.1, 3.2, -8.9); play('bang', { vol: 0.7 }); w.shake(0.14); bits.burst('puff', x - 1.2, 3.4, -8.7, 16, { speed: 4, size: 0.5 }); bits.burst('star', x - 1.2, 3.4, -8.6, 6, { colours: ['#ff8a1f', '#ffc91f'] }); } toy.lob(b, 1.25, -2); return true; }; },
    /** dropped by a very tired stork */
    stork: b => { const u = b.u, c = cuts.get(STORK, 2.6, -1), y = b.hy + 4.4 + b.sc, x0 = span(b.hz)[1] + 2.5; let gone = false; const drop = 1; play('whoosh', { vol: 0.35 });
      jobs.run(2.3, (_, t) => { const x = x0 + ((b.hx - x0) * t) / drop, f = Math.sin(t * 13); c.at(x + 1.05 * 1, y + 0.2 + f * 0.22 - (gone ? 0 : 0.2 * t) + (gone ? (t - drop) * 3 : 0), b.hz + 0.1, f * 0.07 - (gone ? 0.25 : -0.08), 1, 1 + f * 0.09); if (Math.random() < 0.1) bits.burst('drop', x + 1.6, y + 1.8, b.hz + 0.2, 1, { colours: WATER, speed: 1.5, size: 0.2, life: 0.6 }); }, () => c.free());
      return (_, t) => { u.x = x0 + ((b.hx - x0) * Math.min(t, drop)) / drop; u.y = y - u.tall * 0.86 + 0.75; u.z = b.hz; u.vx = -7; u.mood = 'float'; u.spin = Math.sin(t * 9) * 0.25 - 0.2; if (t < drop) return false; gone = true; play('pop', { vol: 0.5 }); u.vx = 0; u.vy = 1; toy.lob(b, Math.sqrt((2 * Math.max(0.3, u.y - b.hy)) / G) + 0.12, 0); u.mood = 'flail'; return true; }; },
    /** was in the bale all along */
    bale: b => { const u = b.u, m = bale(), s = 2.3 * b.sc; m.scale.setScalar(s); m.position.set(b.hx, b.hy, b.hz); u.place(b.hx, b.hy, b.hz); let hush = 0; play('paper', { vol: 0.5 });
      return (dt, t) => { u.visible = false; const k = Math.min(1, t * 6); m.scale.setScalar(s * k); m.position.x = b.hx + Math.sin(t * 60) * 0.07 * t; m.rotation.z = Math.sin(t * 43) * 0.06 * t; hush -= dt; if (hush < 0) { hush = 0.16; bits.burst('leaf', b.hx, b.hy + s * 0.7, b.hz + 0.6, 2, { colours: STRAW, speed: 2, size: 0.25 }); } if (t < 0.75) return false; m.visible = false; m.rotation.z = 0; bales.push(m); u.visible = true; play('pop', { rate: 0.8 }); play('rattle', { vol: 0.35 }); bits.burst('leaf', b.hx, b.hy + 0.8, b.hz + 0.4, 26, { colours: STRAW, speed: 6, up: 7, size: 0.32 }); up(b, 0, 0.7); return true; }; },
    /** nobody asks */
    toilet: b => { const u = b.u, c = cuts.get(TOILET, 2.7 * b.sc), h = b.hy; let v = 0, y = h + 7, down = false; u.place(b.hx, h, b.hz);
      return (dt, t) => { u.visible = false; if (!down) { v -= 46 * dt; y += v * dt; if (y <= h) { y = h; down = true; play('land'); play('crack', { vol: 0.25 }); w.shake(0.08); bits.burst('puff', b.hx, h + 0.2, b.hz + 0.4, 8); jobs.later(0.12, () => play('bubble')); } c.at(b.hx, y, b.hz - 0.08); return false; }
        c.at(b.hx + Math.sin(t * 50) * 0.05, h, b.hz - 0.08, Math.sin(t * 41) * 0.05); if (Math.random() < 0.5) bits.burst('drop', b.hx, h + 1.5 * b.sc, b.hz + 0.2, 1, { colours: WATER, speed: 2, up: 4 }); if (t < 1.05) return false;
        u.visible = true; u.y = h + 0.9 * b.sc; u.spin = 0; play('splash', { vol: 0.8 }); bits.burst('drop', b.hx, h + 1.5 * b.sc, b.hz + 0.3, 24, { colours: WATER, speed: 4, up: 9, size: 0.3 }); up(b, 1, 0.78); jobs.later(0.45, () => poof(c, 1)); return true; }; },
    /** rides in on a sheep that has somewhere else to be */
    sheep: b => { const u = b.u, c = cuts.get(SHEEP, 1.9 * Math.max(0.9, b.sc), -1), x0 = span(b.hz)[1] + 2, T = 0.95, z = b.hz + 0.25; let off = false; play('gallop', { vol: 0.5 });
      jobs.run(2.4, (_, t) => { const x = t < T ? lerp(x0, b.hx + 0.6, t / T) : t < 1.35 ? b.hx + 0.6 : b.hx + 0.6 - (t - 1.35) * 13, stop = t >= T && t < 1.35, y = b.hy + (stop ? 0 : Math.abs(Math.sin(t * 15)) * 0.45); c.at(x, y, z, stop ? 0.22 : Math.sin(t * 15) * 0.12, stop ? 0.88 : 1); if (t > 1.35 && off) { off = false; play('gallop', { vol: 0.3 }); } }, () => c.free());
      return (_, t) => { const j = Math.abs(Math.sin(t * 15)) * 0.45; u.x = lerp(x0, b.hx + 0.6, Math.min(1, t / T)); u.y = b.hy + 0.95 * Math.max(0.9, b.sc) + j * 1.25; u.z = z - 0.15; u.vx = -8; u.mood = 'sit'; u.spin = Math.sin(t * 15) * 0.14; u.face = -1; if (t < T) return false; off = true; play('squeak', { vol: 0.5 }); toy.lob(b, 0.8, 1); return true; }; },
    /** down the bunting like a zip wire */
    zip: b => { const u = b.u, end = clamp((b.hx - TENT.x) / 11.6, 0.3, 0.62); play('slide', { vol: 0.5 }); let tick = 0; return (dt, t) => { const k = Math.min(1, t / 0.95), q = wire(smooth(k) * end); u.mood = 'float'; u.vx = 6; u.x = q.x; u.y = q.y - u.tall * 1.06; u.z = q.z + 0.15; u.spin = 0.3 * Math.sin(k * Math.PI) + Math.sin(t * 14) * 0.08; tick -= dt; if (tick < 0) { tick = 0.1; bits.burst('spark', q.x, q.y, q.z + 0.3, 1, { colours: ['#ffc91f'], speed: 2 }); } if (k < 1) return false; toy.lob(b, 0.85, -1); play('whoosh', { vol: 0.4 }); return true; }; },
    /** delivered upside down */
    parcel: b => { const u = b.u, m = parcel(), s = 2.1 * b.sc; let v = 0, y = b.hy + 8, land = 0; m.scale.setScalar(s); u.place(b.hx, b.hy, b.hz);
      return (dt, t) => { u.visible = false; if (!land) { v -= 40 * dt; y += v * dt; if (y <= b.hy) { y = b.hy; land = t; play('thud', { vol: 0.9 }); bits.burst('puff', b.hx, b.hy + 0.2, b.hz + 0.6, 10); } m.position.set(b.hx, y, b.hz); return false; }
        const a = t - land; m.position.set(b.hx + (a > 0.3 ? Math.sin(t * 55) * 0.06 : 0), b.hy, b.hz); m.scale.set(s * (1 + 0.15 * Math.max(0, 0.2 - a) * 5), s * (1 - 0.3 * Math.max(0, 0.2 - a) * 5), s); if (a < 0.7) return false;
        m.visible = false; crates.push(m); u.visible = true; u.y = b.hy + 0.5; u.spin = Math.PI; play('paper'); play('pop'); bits.burst('paper', b.hx, b.hy + 1, b.hz + 0.4, 16, { colours: ['#cfa066', '#e9d3a3', '#b98d57'], speed: 5, size: 0.4 }); up(b, 0, 0.8); return true; }; },
    /** tunnels in with a mole */
    mole: b => { const u = b.u, c = cuts.get(MOLE, 1.5 * b.sc), x0 = span(b.hz)[1] + 1; let d = 0; u.place(b.hx, b.hy, b.hz); play('rattle', { vol: 0.45, rate: 0.6 });
      return (dt, t) => { u.visible = false; const x = lerp(x0, b.hx, Math.min(1, t / 0.85)); d -= dt; if (d < 0) { d = 0.045; bits.burst('dot', x, b.hy + 0.1, b.hz + 0.6, 3, { colours: MUD, speed: 1.6, up: 4, size: 0.34, life: 0.8, floor: b.hy + 0.05 }); } if (t < 0.9) return false;
        u.visible = true; u.y = b.hy - 0.4; play('pop', { rate: 0.6 }); play('stamp', { vol: 0.5 }); bits.burst('dot', b.hx, b.hy + 0.4, b.hz + 0.4, 22, { colours: MUD, speed: 5, up: 8, size: 0.36, floor: b.hy + 0.05 }); up(b, -1, 0.85); const side = b.hx + 0.95 * b.sc; jobs.run(1.4, (k, s) => c.at(side, b.hy - (k > 0.75 ? (k - 0.75) * 5 : 0) - Math.max(0, 0.15 - s) * 5, b.hz + 0.5, Math.sin(s * 6) * 0.06), () => c.free()); return true; }; },
    /** floats down, until a goose has an opinion */
    balloon: b => { const u = b.u, c = cuts.get(BALLOONS, 2.9 * b.sc), top = b.hy + 7.5, low = b.hy + 2.6; let bang = false; play('inflate', { vol: 0.3 });
      return (_, t) => { const k = Math.min(1, t / 1.15); u.x = b.hx + Math.sin(t * 3) * 0.7 * (1 - k * 0.6); u.y = lerp(top, low, smooth(k)); u.z = b.hz; u.vx = Math.cos(t * 3) * 2; u.mood = 'float'; u.spin = Math.sin(t * 3) * 0.12; c.at(u.x, u.y + u.tall * 1.0, b.hz - 0.1, -Math.sin(t * 3) * 0.12); if (k < 1) return false; if (!bang) { bang = true; play('bang', { vol: 0.4, rate: 1.5 }); bits.burst('paper', u.x, u.y + u.tall + 1.8 * b.sc, b.hz + 0.2, 18, { colours: ['#e8372c', '#2f56d8', '#ffc91f'], speed: 5 }); c.free(); } u.vy = 0; toy.lob(b, 0.55, 0); u.mood = 'flail'; return true; }; },
    /** in a hurry, with a goose behind */
    goose: b => { const u = b.u, c = cuts.get(GOOSE, 1.9 * Math.max(0.9, b.sc), -1), x0 = span(b.hz)[1] + 1.5, T = 1; play('gallop', { vol: 0.35, rate: 1.3 }); let honk = 0;
      jobs.run(2.7, (_, t) => { const back = t > T + 0.35, x = t < T ? lerp(x0 + 2.6, b.hx + 1.9, t / T) : back ? b.hx + 1.9 + (t - T - 0.35) * 11 : b.hx + 1.9; c.dir = back ? 1 : -1; c.at(x, b.hy + Math.abs(Math.sin(t * 17)) * 0.25 * (t < T || back ? 1 : 0), b.hz + 0.2, t < T ? 0.16 + Math.sin(t * 17) * 0.1 : back ? -0.12 : 0.1); if (t > honk && honk < 2) { honk += 0.55; play('horn', { vol: 0.2, rate: 1.9 }); bits.burst('feather', x, b.hy + 1, b.hz + 0.3, 2, { colours: ['#ffffff', '#fffaf0'], speed: 2 }); } }, () => c.free());
      return (_, t) => { u.x = lerp(x0, b.hx, Math.min(1, t / T)); u.y = b.hy; u.z = b.hz; u.vx = -9; u.face = -1; u.mood = 'run'; u.spin = 0.1; if (t < T) return false; u.face = 1; up(b, 1, 0.8); return true; }; },
  };
  const names = Object.keys(drawer), bag = new Bag(names, rng);
  for (const d of [GOOSE, SHEEP, STORK, TOILET, CANNON, BALLOONS, MOLE] as Doodle[]) jobs.later(0.15 + rng.next() * 1.2, () => cuts.warm(d));
  const self = { names, only: undefined as string | undefined,
    next(b: Body) { let act: Act | null = null; b.act = (dt, t) => { if (!act) { act = drawer[self.only ?? bag.next()]!(b); toy.shout(b, b.p.name, 2.3, 1.75); } return act(dt, t); }; },
    /** somebody drew themselves again: a quick change behind a cloud */
    costume(b: Body) { const u = b.u; b.stun = 0; bits.burst('puff', u.x, u.y + 1, u.z + 0.4, 22, { speed: 4, size: 0.5 }); bits.burst('star', u.x, u.y + 1, u.z + 0.5, 10, { colours: [b.p.c, '#ffffff', '#ffc61a'] }); play('curtain', { vol: 0.5 }); play('ding', { delay: 0.2 }); toy.shout(b, b.p.name, 1.8, 1.5); u.punch(0.5); if (b.st === 'floor' && !b.rider) { b.st = 'air'; b.lob = 0; b.flaps = 0; u.vy = 9; u.vx = 0; b.sp = 0; } } };
  return self;
}
