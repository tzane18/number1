import * as THREE from 'three';
import { CLOUD, DOT, REGINALD } from '../../content/cast';
import type { Doodle } from '../../shared/doodle';
import { Bag, clamp, lerp, smooth } from '../../shared/rng';
import type { Game } from '../game';
import { sign, slab } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { CAKE, DUCK, GOOSE, GRAN, HAND, LOUD, MOLE, MOON, PERI, PIGLOON, SCROLL, SHEEP, SNAIL, UFO, VICAR } from './_lobby_art';
import type { Jobs } from './_lobby_arrive';
import { roofY, span, TENT, type Cut, type Green } from './_lobby_set';
import type { Toy } from './_lobby_toy';

/** animal noises from the drawer the phones use, by number */
const CRY = { moo: 1, quack: 2, baa: 4, oink: 5, cluck: 7, honk: 12 };
/** how close to us people walk past: just in front of everybody, and low */
const NEAR = 5.7;

/** The village goes about its business. Every surprise is short, silent enough to talk over, and gone by itself. */
export function life(g: Game, toy: Toy, set: Green, jobs: Jobs, say: (key: string) => void): { tick(dt: number, t: number): void; names: string[]; /** for tests */ force?: string } {
  const w = g.world, rng = g.rng, cuts = set.cuts, bits = w.bits;
  const play: Game['play'] = (n, o = {}) => g.play(n, { ...o, vol: (o.vol ?? 1) * 0.42 });
  const cry = (n: keyof typeof CRY, vol = 0.3, rate = 1) => { void g.sound.load(`/audio/sfx/voice-${CRY[n]}.mp3`).then(b => { if (!g.sound.noise(b, { vol, rate }) && n === 'honk') g.play('horn', { vol: 0.12, rate: 1.9 }); }); };
  const [L, R] = span(NEAR), right = R + 2.6, left = L - 3.4;
  /** walks, rolls or flies across, from right to left or back */
  const cross = (d: Doodle, h: number, secs: number, o: { dir?: number; z?: number; y?: (x: number, t: number) => number; rot?: (t: number) => number; step?: (x: number, y: number, t: number, dt: number, c: Cut) => void; end?: () => void; res?: number } = {}) => {
    const dir = o.dir ?? -1, z = o.z ?? NEAR, [l, r] = span(z), a = dir < 0 ? r + h : l - h * 1.2, b = dir < 0 ? l - h * 1.2 : r + h, c = cuts.get(d, h, dir, o.res);
    jobs.run(secs, (k, t, dt) => { const x = lerp(a, b, k), y = o.y?.(x, t) ?? 0; c.at(x, y, z, o.rot?.(t) ?? 0); o.step?.(x, y, t, dt, c); }, () => { c.free(); o.end?.(); });
    return c;
  };
  /** a member of the cast steps on for a while */
  const cast = (d: Doodle, colour: string, sc: number) => { const u = w.extra(d, colour); u.scale = sc; return u; };
  const walk = (u: Puppet, from: number, to: number, k: number, secs: number, y: number, z: number) => { u.x = lerp(from, to, k); u.y = y; u.z = z; const v = (to - from) / secs; u.vx = k < 1 ? v : 0; u.mood = k < 1 ? 'run' : 'idle'; if (k < 1) u.face = v > 0 ? 1 : -1; };

  const calm: Record<string, () => void> = {
    /** always on the way to somewhere else */
    vicar: () => { let bell = 1; cross(VICAR, 3, 6.5, { y: (_, t) => Math.abs(Math.sin(t * 5)) * 0.1, rot: t => Math.sin(t * 2.3) * 0.07, step: (_x, _y, t) => { if (t > bell) { bell += 1.9; play('bell', { rate: 1.6, vol: 0.6 }); } } }); if (rng.chance(0.6)) say('lob.vicar'); },
    /** has something to say, and says it */
    sheep: () => {
      const c = cuts.get(LOUD, 2.1, rng.chance(0.5) ? 1 : -1), x = TENT.x + 2.7, y = roofY(x); let n = 0; const card = sign('BAA.', 2.5, 1.2); w.add(card, x + c.dir * 2.7, y + 1.5, TENT.z + 0.9); card.visible = false;
      jobs.run(5.6, (k, t) => { const up = smooth(clamp(t * 3)) - smooth(clamp((t - 5) * 2.2)), on = t > 1 && t < 4.8 && (t - 1) % 1.35 < 0.8; c.at(x, y - 0.35 - (1 - up) * 2.6, TENT.z - 0.05, on ? c.dir * 0.14 : 0, on ? 1.06 : 1, on ? 0.94 : 1); card.visible = on; card.rotation.z = Math.sin(t * 30) * 0.03; if (t > 1 + n * 1.35 && n < 3) { n++; cry('baa', 0.28, 0.8 + n * 0.08); set.bump(0.06); } }, () => { c.free(); card.removeFromParent(); card.geometry.dispose(); });
    },
    /** rehearses, bows, notices everybody */
    speech: () => {
      const u = cast(REGINALD, '#6a3b73', 1.25), p = cuts.get(SCROLL, 0.95), mid = rng.range(-1, 4); let bow = 0; u.place(right, 0, NEAR);
      jobs.run(10, (_, t, dt) => {
        if (t < 2.4) walk(u, right, mid, t / 2.4, 2.4, 0, NEAR); else if (t < 7) { u.vx = 0; u.mood = t > 6 ? 'brace' : Math.sin(t * 2.6) > 0.55 ? 'cheer' : 'idle'; u.face = t > 5.8 ? 1 : -1; bow -= dt; if (bow < 0) { bow = 0.42; u.punch(0.09); if (t < 5.6 && rng.chance(0.5)) play('growl', { vol: 0.22, rate: 1.5 }); } if (t > 5.5 && t < 5.5 + dt * 1.5) { u.punch(0.4); play('gasp', { vol: 0.3 }); } } else walk(u, mid, right, (t - 7) / 2.2, 1.3, 0, NEAR);
        p.at(u.x + u.face * 0.95, u.y + 0.75 + Math.sin(t * 4) * 0.04, NEAR + 0.15, u.face * -0.1);
      }, () => { p.free(); w.removePuppet(u); });
    },
    /** the bunting has never been straight */
    bunting: () => {
      const u = cast(DOT, '#d31b8f', 1), x = 7.9, z = -4.6, lad = new THREE.Group(), y0 = 5.7; for (const s of [-0.4, 0.4]) { const r = slab(0.13, 6.4, 0.13, '#b98d57', { raw: true }); r.position.x = s; lad.add(r); } for (let i = 1; i < 9; i++) { const r = slab(0.8, 0.1, 0.1, '#d9b27c', { raw: true }); r.position.y = i * 0.7; lad.add(r); } w.add(lad, x, 0, z);
      const flag = new THREE.Group(), cols = ['#e5342b', '#ffc61a', '#2563d9', '#fffaf0', '#23994a']; for (let i = 0; i < 5; i++) { const s = new THREE.Shape(); s.moveTo(-0.26, 0); s.lineTo(0.26, 0); s.lineTo(0, -0.6); const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshStandardMaterial({ color: cols[i]!, side: THREE.DoubleSide })); m.position.set(0.35 + i * 0.6, 0, 0); flag.add(m); } w.add(flag, x, 0, z + 0.4); let bang = false;
      jobs.run(9, (_, t) => {
        const up = smooth(clamp(t / 1.6)), fall = Math.max(0, t - 4.6); lad.position.y = -6.6 * (1 - smooth(clamp(t * 2))) - Math.max(0, t - 8) * 9; lad.rotation.z = t < 4.6 ? Math.sin(t * 5) * 0.03 : 0;
        u.x = x; u.z = z + 0.3; u.vx = 0;
        if (t < 4.6) { u.y = lerp(-3, y0, up); u.mood = t < 1.6 ? 'run' : 'cheer'; u.spin = Math.sin(t * 5) * 0.06; flag.position.set(x + 0.2, u.y + 2.2, z + 0.4); flag.rotation.z = -0.1 + Math.sin(t * 9) * 0.05; }
        else { if (!bang) { bang = true; play('stretch'); play('gasp', { vol: 0.4 }); } const a = Math.min(1, fall / 0.4); flag.rotation.z = -a * 1.45 + Math.sin(fall * 5) * 0.12; flag.position.y = y0 + 2.4; u.mood = 'flail'; const s = Math.sin(fall * 3.4) * 1.1 * Math.exp(-fall * 0.3); u.x = x + 0.5 + s; u.y = y0 + 2.4 - 3 - u.tall * 0.9 * a - Math.max(0, fall - 3) ** 2 * 14 + (1 - a) * 1.6; u.spin = s * 0.3; }
      }, () => { w.removePuppet(u); for (const o of [lad, flag]) { o.removeFromParent(); o.traverse(m => (m as THREE.Mesh).geometry?.dispose()); } });
    },
    /** steals the speech, and then regrets nothing */
    goose: () => {
      let honk = 0.6; const p = cuts.get(SCROLL, 1); let r: Puppet | null = null;
      cross(GOOSE, 2, 3.4, { dir: 1, y: (_, t) => Math.abs(Math.sin(t * 15)) * 0.28, rot: t => -0.1 + Math.sin(t * 15) * 0.09, step: (x, y, t) => { p.at(x + 1.1, y + 1.15, NEAR + 0.1, Math.sin(t * 15) * 0.3 - 0.4); if (t > honk) { honk += 0.9; cry('honk', 0.2, 1.1); bits.burst('feather', x - 0.4, y + 1.2, NEAR + 0.2, 2, { colours: ['#ffffff'], speed: 2 }); } }, end: () => p.free() });
      jobs.later(1, () => { r = cast(REGINALD, '#6a3b73', 1.25); r.place(left, 0, NEAR); say('lob.goose'); jobs.run(4, k => { walk(r!, left, right, k, 4, 0, NEAR - 0.1); r!.mood = 'run'; r!.spin = -0.12; }, () => { if (r) w.removePuppet(r); }); });
    },
    /** nobody is flying it */
    pig: () => { let oink = 1.5; cross(PIGLOON, 4.4, 15, { z: -5, dir: rng.chance(0.5) ? 1 : -1, y: (x, t) => 6.4 + Math.sin(t * 0.9) * 0.35 + x * 0.02, rot: t => Math.sin(t * 0.8) * 0.06, step: (_x, _y, t) => { if (t > oink) { oink += 5; cry('oink', 0.16); } } }); },
    ducks: () => { const n = rng.int(4, 6); for (let i = 0; i <= n; i++) jobs.later(i * 0.5 + (i === n ? 0.9 : 0), () => cross(DUCK, i ? 0.85 : 1.7, i === n ? 4.6 : 6.5, { y: (_, t) => Math.abs(Math.sin(t * (i ? 13 : 8) + i)) * (i ? 0.2 : 0.12), rot: t => Math.sin(t * (i ? 13 : 8)) * 0.1 })); cry('quack', 0.25); jobs.later(1.2, () => cry('quack', 0.12, 1.6)); jobs.later(3, () => cry('quack', 0.12, 1.8)); },
    /** in no danger of arriving */
    snail: () => { const s = sign(rng.pick(['URGENT', 'NO RUNNING', 'EXPRESS']), 1.9, 0.75, { bg: '#fffdf6', colour: '#d8392f' }); w.set.add(s); const [l, r] = span(NEAR); const c = cuts.get(SNAIL, 1.35, -1), a = r + 1, b = r - 5.5; jobs.run(17, (_, t) => { const x = t < 14 ? lerp(a, b, t / 14) - Math.sin(t * 2.2) * 0.12 : lerp(b, l - 3, ((t - 14) / 3) ** 2), fast = t > 14.6; c.at(x, 0, NEAR, fast ? 0.12 : 0, 1 + Math.sin(t * 4.4) * 0.05 + (fast ? 0.2 : 0)); s.position.set(x + 0.15, 1.2, NEAR + 0.05); s.rotation.z = fast ? 0.2 : Math.sin(t * 2.2) * 0.04; if (fast && Math.random() < 0.4) bits.burst('puff', x + 0.8, 0.2, NEAR, 1); }, () => { c.free(); s.removeFromParent(); s.geometry.dispose(); }); jobs.later(14.5, () => play('whoosh')); },
    /** the refreshments have left the tent */
    cake: () => { const u = cast(CAKE, '#f062a6', 0.95); play('munch', { vol: 0.4 }); jobs.run(6, (_, t) => { const stop = t > 2.4 && t < 3.6, q = t < 2.4 ? t / 5.6 : stop ? 2.4 / 5.6 : (t - 1.2) / 4.8; u.y = 0; u.z = NEAR; const ox = u.x; u.x = lerp(right, left, clamp(q)); u.vx = stop ? 0 : (u.x - ox) * 60 || -4; u.mood = stop ? 'dizzy' : 'run'; u.face = stop ? (Math.sin(t * 9) > 0 ? 1 : -1) : -1; }, () => w.removePuppet(u)); jobs.later(1.6, () => cross(SHEEP, 1.9, 4.2, { y: (_, t) => Math.abs(Math.sin(t * 13)) * 0.35, rot: t => Math.sin(t * 13) * 0.1 })); },
    /** one small cloud has it in for one person */
    cloud: () => { const l = toy.bodies.filter(b => b.st === 'floor'); if (!l.length) return; const b = rng.pick(l), c = cuts.get(CLOUD, 1.7); let x = right, drop = 0; play('wind', { vol: 0.4 }); jobs.run(9.5, (_, t, dt) => { x = t < 7.6 ? lerp(x, b.u.x, 1 - Math.exp(-3 * dt)) : x + dt * 7; const y = Math.max(b.hy + b.u.tall + 2, b.u.y + b.u.tall + 1) + 0.2 + Math.sin(t * 2) * 0.1; c.at(x, y, b.hz + 0.2); drop -= dt; if (t > 1.6 && t < 7.4 && drop < 0) { drop = 0.05; bits.burst('drop', x + rng.range(-0.8, 0.8), y + 0.2, b.hz + 0.25, 1, { colours: ['#1fa7c9', '#8fd8ee'], speed: 0.3, up: -5, size: 0.26, life: 0.6 }); } if (t > 7.4 && t < 7.4 + dt) { b.u.punch(0.4); play('squeak'); } }, () => c.free()); },
    /** a real shower, with a rainbow afterwards */
    shower: () => { const arcs: THREE.Mesh[] = []; play('wind', { vol: 0.5, rate: 0.8 }); let d = 0; jobs.run(19, (_, t, dt) => { set.gloom = smooth(clamp(t / 1.5)) * (1 - smooth(clamp((t - 7) / 2.5))); d -= dt; if (t < 8 && t > 0.8 && d < 0) { d = 0.03; const z = rng.range(-6, 5), [a, b] = span(z); bits.burst('drop', rng.range(a, b), 11, z, 2, { colours: ['#7fc4dc', '#bfe6f2'], speed: 0.4, up: -13, gravity: 10, size: 0.2, life: 1 }); }
      if (t > 8 && !arcs.length) { ['#e8372c', '#ff8a1f', '#ffc91f', '#37a93c', '#2f56d8', '#8a3fd1'].forEach((h, i) => { const m = new THREE.Mesh(new THREE.RingGeometry(13 - i * 0.62, 13.6 - i * 0.62, 60, 1, 0, Math.PI), new THREE.MeshBasicMaterial({ color: h, transparent: true, opacity: 0 })); w.add(m, 4, -2.6, -24 + i * 0.01); arcs.push(m); }); play('chime', { vol: 0.6 }); }
      for (const m of arcs) { (m.material as THREE.MeshBasicMaterial).opacity = 0.62 * smooth(clamp((t - 8) / 2)) * (1 - smooth(clamp((t - 16) / 3))); m.scale.y = 0.6 + 0.4 * smooth(clamp((t - 8) / 2)); } }, () => { set.gloom = 0; for (const m of arcs) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); },
    gran: () => { play('zap', { vol: 0.3 }); cross(GRAN, 2.1, 2.6, { dir: 1, y: (x, t) => Math.abs(Math.sin(t * 9)) * 0.12, rot: () => 0.13, step: (x, y) => { if (Math.random() < 0.7) bits.burst('puff', x - 1.2, y + 0.4, NEAR, 1, { colours: ['#ff8a1f', '#ffc91f', '#fff8ea'], speed: 1.5, size: 0.4 }); } }); jobs.later(3.6, () => { play('zap', { vol: 0.2 }); cross(GRAN, 1.5, 3, { dir: -1, z: -5.2, y: (_, t) => 9 - Math.abs(t - 1.5) * 1.6, rot: t => (t - 1.5) * 0.35, step: (x, y) => { if (Math.random() < 0.6) bits.burst('puff', x + 0.9, y + 0.4, -5.2, 1, { colours: ['#ff8a1f', '#fff8ea'], speed: 1, size: 0.4 }); } }); }); },
    /** checks the crowd, is not impressed */
    mole: () => { const [l, r] = span(NEAR), c = cuts.get(MOLE, 1.4); let x = 0, last = -1; jobs.run(6.6, (_, t) => { const i = Math.floor(t / 2.2), s = t - i * 2.2; if (i !== last) { last = i; x = rng.range(l + 1.5, r - 1.5); play('pop', { rate: 0.7 }); bits.burst('dot', x, 0.1, NEAR + 0.2, 10, { colours: ['#8b5a34', '#a9744a'], speed: 3, up: 5, size: 0.28, floor: 0.05 }); } c.at(x, -1.5 * (1 - smooth(clamp(s * 6)) + smooth(clamp((s - 1.7) * 5))), NEAR, Math.sin(s * 5) * 0.08); }, () => c.free()); },
  };

  const odd: Record<string, () => void> = {
    /** still on his way */
    flying: () => { let bell = 1; say('lob.odd'); cross(VICAR, 2.8, 8, { z: -4.5, y: (_, t) => 6.6 + Math.sin(t * 1.2) * 0.8, rot: t => Math.cos(t * 1.2) * 0.16, step: (_x, _y, t) => { if (t > bell) { bell += 1.7; play('bell', { rate: 1.6, vol: 0.5 }); } } }); jobs.later(2.2, () => cross(SHEEP, 1.7, 8, { z: -4.6, y: (_, t) => 7.4 + Math.sin(t * 1.2 + 1) * 0.7 })); },
    /** the goose from before, or its mother */
    giant: () => { const c = cuts.get(GOOSE, 17, -1, 512), x = 11.5, z = -13; play('stamp', { rate: 0.5 }); let honked = false; jobs.run(9, (_, t) => { const up = smooth(clamp(t / 2.2)) * (1 - smooth(clamp((t - 7) / 1.8))); c.dir = t > 3 && t < 4.6 ? 1 : -1; c.at(x + (c.dir > 0 ? -2 : 0), -17 + up * 8.6, z, Math.sin(t * 1.4) * 0.03); if (t > 5 && !honked) { honked = true; cry('honk', 0.5, 0.42); w.shake(0.22); for (const b of toy.bodies) if (b.st === 'floor') b.u.punch(0.35); say('lob.odd'); } }, () => c.free()); },
    /** borrows the cow */
    ufo: () => {
      if (set.cow.away) return; const c = cuts.get(UFO, 2.4), cow = set.cow.c, cx = TENT.x - 3.1, y0 = roofY(cx), beam = new THREE.Mesh(new THREE.ConeGeometry(1.5, 4, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#d9ffb0', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false })), [, r] = span(-5); let moo = false; w.add(beam, cx, 0, TENT.z + 0.9); beam.visible = false; play('zap', { rate: 0.5 }); say('lob.odd');
      jobs.run(13, (_, t) => { const hx = t < 2 ? lerp(r + 3, cx, smooth(t / 2)) : t < 5 ? cx : t < 6.4 ? lerp(cx, r + 4, ((t - 5) / 1.4) ** 2) : t < 8.6 ? r + 4 : t < 10 ? lerp(r + 4, cx, smooth((t - 8.6) / 1.4)) : t < 11.6 ? cx : lerp(cx, r + 4, ((t - 11.6) / 1.4) ** 2), y = 9.3 + Math.sin(t * 3) * 0.12, up = smooth(clamp((t - 2.4) / 2)); c.at(hx, y - 1, TENT.z + 0.9, Math.sin(t * 2.4) * 0.07); beam.visible = (t > 2.2 && t < 4.8) || (t > 10 && t < 11.4); beam.position.set(cx, y - 2.4, TENT.z + 0.8);
        if (t > 2.4 && t < 4.7) { set.cow.away = true; cow.at(cx, lerp(y0 - 0.3, y - 1.6, up), TENT.z + 0.7, up * 6, 1 - up * 0.7, 1 - up * 0.7); if (!moo) { moo = true; cry('moo', 0.3, 1.2); } } else if (t >= 4.7 && t < 10.3) cow.m.visible = false; else if (t >= 10.3 && t < 11.4) { cow.m.visible = true; const f = smooth((t - 10.3) / 1.1); cow.at(cx, lerp(y - 1.6, y0, f), TENT.z + 0.7, Math.PI * f + 0.5, 0.3 + f * 0.7, 0.3 + f * 0.7); } else if (t >= 11.4 && set.cow.away) { set.cow.away = false; set.bump(-0.3); cry('moo', 0.3); set.stir(); } }, () => { c.free(); beam.removeFromParent(); beam.geometry.dispose(); set.cow.away = false; cow.m.visible = true; });
    },
    /** comes up early to have a look */
    moon: () => { const c = cuts.get(MOON, 6.4, 1, 320); jobs.run(12, (_, t) => { const up = smooth(clamp(t / 2.5)) * (1 - smooth(clamp((t - 9.5) / 2.5))); c.at(-4.6, -1.6 + up * 6.8, -13.5, Math.sin(t * 0.9) * 0.12); }, () => c.free()); play('chime', { rate: 0.5, vol: 0.5 }); },
    /** somebody up there wants to know if it is real */
    hand: () => { const c = cuts.get(HAND, 7, 1, 384), x = TENT.x + 3.3, y = roofY(x); let n = 0; say('lob.odd'); jobs.run(6.4, (_, t) => { const down = smooth(clamp(t / 1.4)) * (1 - smooth(clamp((t - 5) / 1.2))), poke = t > 1.8 && t < 4.6 ? Math.max(0, Math.sin((t - 1.8) * 4.4)) : 0; c.at(x, y + 0.9 + (1 - down) * 9 - poke * 1.15, TENT.z + 1, 0.05); if (t > 1.8 + 0.36 + n * 1.43 && n < 2) { n++; set.bump(-0.4); g.play('squeak', { vol: 0.3, rate: 0.6 }); set.stir(); } }, () => c.free()); },
    /** the lawn is deeper than it looks */
    sub: () => { play('bubble'); cross(PERI, 1.9, 11, { dir: 1, y: (_, t) => -0.35 + Math.sin(t * 2) * 0.08, step: (x, _y, t, _dt, c) => { if (t > 4 && t < 6.5) c.dir = Math.floor(t * 1.6) % 2 ? 1 : -1; if (Math.random() < 0.3) bits.burst('dot', x + rng.range(-0.4, 0.4), 0.1, NEAR + 0.2, 1, { colours: ['#58a552', '#8b5a34'], speed: 1.5, up: 3, size: 0.24, floor: 0.05 }); } }); },
  };
  const a = new Bag(Object.keys(calm), rng), b = new Bag(Object.keys(odd), rng); let next = 9, n = 0;
  const art: Doodle[] = [VICAR, LOUD, SCROLL, PIGLOON, DUCK, SNAIL, GRAN]; art.forEach((d, i) => jobs.later(2 + i * 0.6, () => cuts.warm(d)));
  const self = { names: [...Object.keys(calm), ...Object.keys(odd)], force: undefined as string | undefined,
    tick(_dt: number, t: number) { if (t < next) return; next = t + rng.range(10, 14.5); n++; const strange = t > 240 && n % 2 === 0, k = self.force ?? (strange ? b.next() : a.next()); if (self.force === 'all') { next = t + 4.6; const q = self.names[n - 1]; (calm[q!] ?? odd[q!])?.(); return; } /* TEMP */ (calm[k] ?? odd[k])?.(); } };
  return self;
}
