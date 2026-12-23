import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { SAMPLES } from '../../content/sketch';
import type { Doodle } from '../../shared/doodle';
import { clamp, damp } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { makeCutout } from '../world/cutout';
import { cutShape, paint } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { H, Lens, THROUGH, W, type Gadget } from './_whose_lens';
import { away, BAG, Bag, BOX, gallery, PIC, Plate } from './_whose_set';

/**
 * Whose Bit Is This? Somebody's creature hangs in a gilded frame, seen from far too close through something
 * unhelpful. Everybody stands underneath with a paper bag on their head, because otherwise people peek.
 * Guess, and then throw custard at the picture so that nobody else can.
 */
interface Sitter { name: string; label: string; c: string; d: Doodle; p?: Player; judge?: 'R' | 'D' }
type State = 'stand' | 'fly' | 'glass' | 'wash';
interface Guest { p: Player; u: Puppet; bag: Bag; x: number; y: number; z: number; st: State; t: number; vy: number; vx: number; vz: number; spin: number; pts: number; right: number; asked: number; wrong: Sitter[]; blamed: Sitter[]; opts: Sitter[]; said: Sitter | null; at: number; cool: number; idle: number; threw: number; glassed: boolean }
interface Blob { o: THREE.Object3D; t: number; from: THREE.Vector3; to: THREE.Vector3; hit: () => void }

/** people nobody has ever met, for families too small to fill a line up */
const STRANGERS: [string, number][] = [['Lance the horse', 0], ['Gary the potato', 1], ['Brenda the cat', 3], ['Clive the fish', 4], ['Pam the house', 5], ['Beans the snake', 7]];
const PAPERS = ['#f3a5b5', '#9fd6e8', '#f7cf6b', '#a9dfc4', '#c9b6f2', '#ffb48a'];
const NUMBER = ['Nobody', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const count = (n: number) => NUMBER[n] ?? String(n);
const FULL = 100, LOW = 20, SECS = [7, 6.5, 6, 5.5, 5, 5];

let lens: Lens, plate: Plate, reg: Puppet, dot: Puppet, sorry: THREE.Object3D[] = [], waves: THREE.Object3D[] = [];

const whose: Round = {
  id: 'whose', name: 'Whose Bit Is This?', how: 'Guess whose creature this is.', mood: 'wits', thumb: 'pick', min: 3, max: 40, secs: 70, music: 'sneaky', light: 'theatre',
  lines: {
    'whose.title': [{ w: 'R', t: 'Art. Seen from slightly too close.' }, { w: 'D', t: 'I love a gallery. Nobody touch anything!' }, { w: 'R', t: 'Everybody has a bag on. For fairness.' }],
    'whose.look': [{ w: 'R', t: 'Note the brushwork. Note the sausages.' }, { w: 'D', t: 'Is that a knee? I hope that is a knee.' }, { w: 'R', t: 'A masterpiece. Or an elbow.' }, { w: 'D', t: 'I know that one! I am not allowed to say.' }, { w: 'R', t: 'I have seen this in a dream. A bad one.' }],
    'whose.known': [{ w: 'R', t: 'Unmistakable. It is {p}.' }, { w: 'R', t: '{p} is thrilled to be recognised.' }, { w: 'D', t: 'Look at that little face! So happy!' }, { w: 'R', t: 'One would know that anywhere. {p}.' }],
    'whose.all': [{ w: 'D', t: 'They all knew! That is love, that is.' }, { w: 'R', t: 'Every one of you. How very dull.' }, { w: 'R', t: 'Nobody was fooled, {p}.' }],
    'whose.some': [{ w: 'R', t: 'It was, of course, {p}.' }, { w: 'D', t: 'Some of you need to visit more often.' }, { w: 'R', t: 'Half of you have never looked at {p}.' }, { w: 'D', t: 'Mixed results. Mostly flying ones.' }],
    'whose.nobody': [{ w: 'R', t: 'Nobody recognised {p}.' }, { w: 'D', t: 'Oh no. Somebody fetch a towel.' }, { w: 'R', t: 'Not one of you. That was {p}.' }, { w: 'D', t: 'They live with you! They live with you!' }],
    'whose.judge': [{ w: 'R', t: 'I sat for that portrait. It hurt.' }, { w: 'R', t: 'I am your judge. Look at my face.' }, { w: 'D', t: 'It was one of us! I nearly burst!' }],
    'whose.custard': [{ w: 'R', t: 'Who threw that? I will find out.' }, { w: 'R', t: 'This was a clean moustache.' }, { w: 'D', t: 'Custard, Reginald. Just a little.' }],
    'whose.bags': [{ w: 'R', t: 'You may remove the bags.' }, { w: 'D', t: 'Bags off! Oh, there you all are.' }, { w: 'R', t: 'Bags off. I preferred them on.' }],
  },

  set(g) {
    const w = g.world; lens = new Lens(); gallery(g, lens); plate = new Plate(g);
    reg = w.extra(REGINALD, '#1d1a26'); dot = w.extra(DOT, '#e5342b');
    for (const [u, s] of [[reg, -1], [dot, 1]] as const) { u.scale = 1.42; u.face = -s; u.place(s * BOX.x, BOX.y + 0.35, BOX.z + 0.35); }
    sorry = [-1, 1].map(s => { const o = away(); o.visible = false; return w.add(o, s * BOX.x, BOX.y + 1.62, BOX.z + 0.9); });
    waves = [0, 1, 2].map(i => { const p: number[] = [-19, -4]; for (let k = 0; k <= 76; k++) p.push(-19 + k * 0.5, 0.9 + (k % 4 === 1 ? 0.55 : k % 4 === 2 ? 0.42 : 0)); p.push(19, -4); const o = cutShape(p, 0.12, ['#8fd6f0', '#5cb8e0', '#3f9fd0'][i]!); o.visible = false; return w.add(o, 0, -4, [3.9, 1.9, -0.6][i]!); });
    const sea = new THREE.Mesh(new THREE.BoxGeometry(38, 4, 5.6), paint('#5cb8e0')); sea.geometry.translate(0, -1.35, 0); sea.visible = false; waves.push(w.add(sea, 0, -6, 1.1));
    w.look({ x: 0, y: 5.2, z: 22, lx: 0, ly: 4.45, lz: 0, fov: 30.5 }, 0); w.spread(15);
    w.every(dt => lens.draw(dt));
    // the guests arrive in their bags behind the curtain
    const n = g.players.length, rows = n > 14 ? 2 : 1, per = Math.ceil(n / rows), sc = n <= 5 ? 1.42 : n <= 8 ? 1.24 : n <= 11 ? 1.1 : n <= 14 ? 0.96 : n <= 24 ? 0.86 : 0.78, gap = Math.min(3, (rows > 1 ? 19.6 : 18.4) / per);
    if (rows > 1) { const s = new THREE.Mesh(new THREE.BoxGeometry(21, 0.85, 1.5), paint('#a92333')); s.castShadow = s.receiveShadow = true; w.add(s, 0, 0.42, -1.55); const e = new THREE.Mesh(new THREE.BoxGeometry(21, 0.14, 0.1), paint('#f5b52e')); w.add(e, 0, 0.82, -0.78); }
    guests = g.players.map((p, i) => { const r = Math.floor(i / per), inRow = Math.min(per, n - r * per), k = i % per, u = w.puppet(p, BAG), bag = new Bag(p), x = (k - (inRow - 1) / 2) * gap + (rows > 1 ? (r ? 0.25 : -0.25) * gap : 0); u.redraw(bag.cut); u.scale = sc; const q: Guest = { p, u, bag, x, y: rows > 1 && r === 1 ? 0.85 : 0, z: rows > 1 ? (r ? -1.5 : 1.7) : (n <= 5 ? 2.4 : 1.6) + (i % 2) * 0.4, st: 'stand', t: 0, vy: 0, vx: 0, vz: 0, spin: 0, pts: 0, right: 0, asked: 0, wrong: [], blamed: [], opts: [], said: null, at: 0, cool: 0, idle: 0, threw: 0, glassed: false }; u.place(q.x, q.y, q.z); return q; });
  },

  async play(g) {
    const w = g.world, n = g.players.length, of = new Map(guests.map(q => [q.p, q])), blobs: Blob[] = [];
    let sitter: Sitter | null = null, t0 = 0, T = 8, open = false, giant: Puppet | null = null, late = false, judgeHit = 0, saidCustard = false, double = 1, wash = 0;
    const worth = (t: number) => (FULL - (FULL - LOW) * clamp((t - t0) / (T * 1000))) * double;

    // ================================================================ custard
    const lob = (from: THREE.Vector3, to: THREE.Vector3, hit: () => void) => { const o = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), paint('#ffd84f')); o.castShadow = true; w.set.add(o); blobs.push({ o, t: 0, from, to, hit }); g.play('whoosh', { vol: 0.25, rate: 1.4 }); };
    const dirty = (u: Puppet, secs = 0.7) => { u.flashColour.set('#ffd84f'); u.flash = 0.75; g.during((dt, t) => { u.flash = 0.75 * (1 - clamp(t / secs)); return t >= secs; }); };
    const fling = (q: Guest) => {
      if (!open || g.now < q.cool || q.st !== 'stand') return; q.cool = g.now + 0.55; q.threw++; q.vy = Math.max(q.vy, 3); q.u.punch(0.25);
      const from = new THREE.Vector3(q.u.x, q.u.y + q.u.tall * 0.9, q.u.z), up = lens.splats.length + blobs.length, r = g.rng.next();
      if (up < 5 && r < 0.86) { const x = g.rng.range(0.14, 0.86), y = g.rng.range(0.1, 0.7); lob(from, new THREE.Vector3((x - 0.5) * PIC.w, PIC.y + (0.5 - y) * PIC.h, PIC.z + 0.1), () => { lens.splat(x * W, y * H, g.rng.range(78, 108) * q.p.body.heft); g.play('splat', { vol: 0.5, pan: x - 0.5 }); w.bits.burst('drop', (x - 0.5) * PIC.w, PIC.y + (0.5 - y) * PIC.h, PIC.z + 0.4, 6, { colours: ['#ffd84f', '#f7c93e'], speed: 2.4, size: 0.2 }); }); return; }
      const j = [reg, dot].filter(u => u.visible);
      if (r > 0.9 && j.length && g.now > judgeHit + 2.5) { const u = g.rng.pick(j); judgeHit = g.now; lob(from, new THREE.Vector3(u.x, u.y + 2, u.z + 0.3), () => { g.play('splat'); g.play('gasp', { vol: 0.6 }); dirty(u, 1.4); u.mood = 'flail'; u.punch(-0.35); w.bits.burst('drop', u.x, u.y + 2, u.z + 0.5, 16, { colours: ['#ffd84f', '#fff2b0'], speed: 4, size: 0.28 }); g.later(1, () => { u.mood = 'idle'; }); if (!saidCustard) { saidCustard = true; void g.say('whose.custard').catch(() => {}); } }); return; }
      // butterfingers: it lands on a relative
      const near = guests.filter(o => o !== q && o.st === 'stand').sort((a, b) => Math.abs(a.x - q.x) + Math.abs(a.z - q.z) - Math.abs(b.x - q.x) - Math.abs(b.z - q.z)).slice(0, 4); if (!near.length) return; const v = g.rng.pick(near);
      lob(from, new THREE.Vector3(v.u.x, v.u.y + v.u.tall, v.u.z + 0.2), () => { if (v.st !== 'stand') return; g.play('splat', { vol: 0.4 }); dirty(v.u); v.u.punch(-0.35); v.u.jolt(q.x < v.x ? 0.3 : -0.3); w.bits.burst('drop', v.u.x, v.u.y + v.u.tall, v.u.z + 0.3, 8, { colours: ['#ffd84f', '#fff2b0'], speed: 3, size: 0.22 }); });
    };

    // ================================================================ bodies
    g.during(dt => {
      for (const q of guests) {
        const u = q.u; q.t += dt;
        if (q.st === 'stand') {
          if (u.y > q.y + 0.01 || q.vy > 0) { q.vy -= 26 * dt; u.y += q.vy * dt; if (u.y <= q.y) { if (q.vy < -7) { u.punch(-0.4); g.play('land', { vol: 0.35, pan: u.x / 12 }); w.bits.burst('puff', u.x, q.y + 0.1, u.z + 0.2, n > 14 ? 2 : 4); } u.y = q.y; q.vy = 0; } }
          const air = u.y > q.y + 0.6; u.vy = q.vy; u.vx = u.vz = 0; u.x = q.x; u.z = q.z; u.spin = damp(u.spin, 0, 12, dt);
          if (q.idle < g.now) u.mood = air ? (q.vy < -6 ? 'flail' : 'air') : open && late && !q.said && sitter?.p !== q.p ? 'brace' : 'idle';
        } else if (q.st === 'fly') { q.vy -= 15 * dt; u.x += q.vx * dt; u.y += q.vy * dt; u.z += q.vz * dt; u.spin += q.spin * dt; u.vx = q.vx; u.vy = q.vy; u.mood = 'flail'; if (u.y < 0 && q.vy < 0) { u.y = 0; if (q.vy < -5) { q.vy *= -0.45; q.vx *= 0.7; q.spin *= 0.6; u.punch(-0.4); w.bits.burst('puff', u.x, 0.2, u.z, 5); g.play('thud', { vol: 0.4, pan: u.x / 12 }); } else { q.vy = 0; q.vx = damp(q.vx, 0, 6, dt); q.vz = damp(q.vz, 0, 6, dt); q.spin = 0; u.mood = 'dizzy'; const lie = Math.round((u.spin - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2; u.spin = damp(u.spin, lie, 10, dt); } } if (Math.abs(u.x) > 15) u.visible = false; }
        else if (q.st === 'glass') {
          // straight into the television
          const T1 = 0.55; if (q.t < T1) { const k = q.t / T1; u.x = q.x + (q.vx - q.x) * k; u.y = q.y + (q.vy - q.y) * k + Math.sin(k * Math.PI) * 2.5; u.z = q.z + (q.vz - q.z) * k * k; u.spin += q.spin * dt; u.mood = 'flail'; }
          else if (q.t < 3) { if (u.z !== q.vz || u.mood === 'flail') { u.x = q.vx; u.y = q.vy; u.z = q.vz; u.spin = q.spin > 0 ? 0.22 : -0.22; u.punch(-0.55); u.mood = 'dizzy'; w.shake(0.35); g.play('splat'); g.play('thud', { rate: 0.7 }); g.play('squeak', { delay: 0.5, rate: 0.6, vol: 0.8 }); g.play('slide', { delay: 0.7, vol: 0.5 }); } if (q.t > T1 + 0.42) u.y -= (0.5 + (q.t - T1) * 1.5) * dt; } else u.visible = false;
        } else { u.mood = 'float'; u.x += q.vx * dt; q.vx *= 1 + 0.9 * dt; u.y = wash * 1.75 - 0.85 + Math.sin(g.now * 5 + q.x) * 0.16; u.spin = Math.sin(g.now * 3 + q.x) * 0.35; if (Math.abs(u.x) > 15) u.visible = false; }
      }
      for (const b of [...blobs]) { b.t += dt / 0.42; const k = Math.min(1, b.t); b.o.position.lerpVectors(b.from, b.to, k); b.o.position.y += Math.sin(k * Math.PI) * 1.5; b.o.scale.set(1, 1 + 0.3 * Math.sin(b.t * 20), 1); if (k >= 1) { blobs.splice(blobs.indexOf(b), 1); b.o.removeFromParent(); (b.o as THREE.Mesh).geometry.dispose(); b.hit(); } }
      waves.forEach((o, i) => { o.visible = wash > 0.01; o.position.y = -1.7 + wash * 2.3 + Math.sin(g.now * 4 + i * 2) * 0.14; o.position.x = ((g.now * (i % 2 ? -3.2 : 3.8)) % 2); });
    });
    const home = () => { guests.forEach((q, i) => { w.untag(q.u); if (q.st === 'stand' && q.u.visible) return; q.st = 'stand'; q.u.visible = true; q.u.scale = q.u.scale; q.u.place(q.x, 11 + (i % 7) * 0.8, q.z); q.vy = 0; q.u.spin = 0; q.idle = 0; q.u.mood = 'flail'; }); };
    const launch = (q: Guest) => { q.st = 'fly'; q.t = 0; const s = q.x < 0 ? -1 : 1, v = 1 / q.p.body.heft; q.vy = g.rng.range(9.5, 14) * v; q.vx = (s * g.rng.range(1.5, 5) + g.rng.range(-2.5, 2.5)) * v; q.vz = g.rng.range(0.4, 2.2); q.spin = g.rng.range(5, 11) * (g.rng.chance(0.5) ? 1 : -1); q.u.punch(0.4); g.moment(q.p, q.wrong.length); };

    // ================================================================ phones
    g.onInput = (p, i) => {
      const q = of.get(p); if (!q || !sitter || !open) return;
      if (p.pad?.k === 'pick' && !q.said && p.choice >= 0) {
        const t = i.t ?? g.ms; if (t > t0 + T * 1000 + 60) return;
        q.said = q.opts[p.choice] ?? null; q.at = t; if (!q.said) return; q.vy = 5.5; q.u.punch(0.3); g.play('pop', { vol: 0.6, rate: 0.9 + (p.slot % 7) * 0.05 }); const s = q.said, was = sitter;
        g.later(0.35, () => { if (open && sitter === was) g.pad(p, { k: 'btn', mode: 'tap', label: 'THROW CUSTARD!', sub: 'Hide it from the slow ones', note: `You said ${s.name}`, tone: '#ffc61a' }); });
      } else if (p.pad?.k === 'btn' && p.taps > 0) { p.taps = 0; fling(q); }
    };
    g.botPlay = (p, dt, send) => {
      const b = p.bot!, q = of.get(p); if (!q || !sitter || !p.pad) return true;
      if (b.plan !== p.padId) { b.plan = p.padId; b.t = p.pad.k === 'pick' ? (g.rng.chance(0.05) ? 99 : T * clamp(g.rng.range(0.18, 0.75) + (1 - b.speed) * 0.3 - b.nerve * 0.12, 0.12, 0.97)) : g.rng.range(0.5, 2.5); }
      b.t -= dt; if (b.t > 0 || !open) return true;
      if (p.pad.k === 'pick') { if (q.said) return true; const k = clamp((g.ms - t0) / (T * 1000)), sure = b.skill * 0.5 + k * 0.28, yes = q.opts.indexOf(sitter); send({ i: g.rng.chance(sure) ? yes : g.rng.int(0, q.opts.length - 1), t: g.ms }); b.t = 99; }
      else if (p.pad.k === 'btn') { send({ n: 1, t: g.ms }); b.t = g.rng.range(0.9, 3.2); }
      return true;
    };

    // ================================================================ tonight's exhibition
    const people: Sitter[] = [...g.players].filter(p => p.d).sort((a, b) => Number(b.on || !!b.bot) - Number(a.on || !!a.bot) || a.spot - b.spot || g.rng.next() - 0.5).map(p => ({ name: p.name, label: p.name, c: p.c, d: p.d!, p }));
    const all: Sitter[] = g.players.map(p => people.find(s => s.p === p) ?? { name: p.name, label: p.name, c: p.c, d: SAMPLES[2]!, p });
    const odd: Sitter[] = g.rng.shuffle(STRANGERS.filter(([s]) => !g.players.some(p => p.bot?.npc && s.startsWith(p.name.split(' ').pop()!)))).map(([s, i]) => ({ name: s, label: s, c: '#8b5a34', d: SAMPLES[i]! }));
    const R: Sitter = { name: 'Sir Reginald', label: 'Sir Reginald', c: '#f5b52e', d: REGINALD, judge: 'R' }, D: Sitter = { name: 'Dot', label: 'Dot', c: '#f3a5b5', d: DOT, judge: 'D' }, judge = g.rng.chance(0.5) ? R : D;
    const list: Sitter[] = people.slice(0, 5); if (list.length < 5) { list.splice(2, 0, odd[0]!); let i = 0; while (list.length < 5) list.push(people.length ? people[i++ % people.length]! : odd[1 + (i++ % 4)]!); }
    list.splice(n < 5 ? 4 : g.rng.int(2, 4), 0, judge);
    const mid = g.rng.shuffle<Gadget>(['sausages', 'cheese', 'tiles', 'custard', 'keyhole']).slice(0, 4), gadgets: Gadget[] = ['monocle', ...mid, 'blender'], papers = g.rng.shuffle(PAPERS);
    /** the same line up for everybody, minus yourself */
    const options = (s: Sitter, turn: number) => {
      const want = clamp(n + 1, 4, 6), extra: Sitter[] = [s.judge ? (s === R ? D : R) : turn % 2 ? R : D]; if (n < 6 && s !== odd[0]) extra.push(odd[turn % Math.min(3, odd.length)]!); else if (n < 6) extra.push(odd[1]!);
      const pool = g.rng.shuffle(all.filter(q => q.p !== s.p)), key = new Map<string, number>();
      for (const q of guests) { const l = [s, ...pool.filter(o => o.p !== q.p).slice(0, Math.max(0, want - 1 - (n < 6 ? extra.length : 1))), ...extra].slice(0, want); for (const o of l) if (!key.has(o.name)) key.set(o.name, g.rng.next()); q.opts = l.sort((a, b) => key.get(a.name)! - key.get(b.name)!); }
    };

    w.look({ y: 5.6, z: 20.5, ly: 5.2 }, 0); w.look({ x: 0, y: 5.2, z: 22, lx: 0, ly: 4.45, lz: 0 }, 1.4);
    for (let turn = 0; turn < list.length; turn++) {
      const s = list[turn]!, last = turn === list.length - 1, gad = gadgets[turn]!; T = SECS[turn]!; double = last ? 2 : 1;
      // ---------------------------------------------------------- hang it
      lens.shut = 1; lens.hang(s.d, gad, papers[turn]!, g.rng); options(s, turn); for (const q of guests) { q.said = null; }
      const seat = s.judge ? (s.judge === 'R' ? 0 : 1) : -1; sorry.forEach((o, i) => { const u = i ? dot : reg; if (i === seat) { if (u.visible) w.bits.burst('puff', u.x, u.y + 1.5, u.z + 0.5, 6); u.visible = false; o.visible = true; } else { u.visible = true; o.visible = false; } }); reg.mood = dot.mood = 'idle';
      home(); if (last) { g.sound.hurry(1.15); g.play('bell'); } else if (turn < 4) void g.say('whose.look').catch(() => {});
      g.hud.prompt(turn === 0 ? 'Whose creature is this?' : last ? 'Last one! Double points!' : THROUGH[gad], undefined, true); plate.set(`Worth ${FULL * double}`, last);
      g.play('curtain', { vol: 0.6 }); await g.loop((_, t) => { lens.shut = 1 - clamp(t / 0.55); return t >= 0.55; });

      // ---------------------------------------------------------- guess
      sitter = s; t0 = g.ms; open = true; late = false; const end = t0 + T * 1000, owner = s.p;
      g.pads(p => (p === owner ? { k: 'btn', mode: 'tap', label: 'THROW CUSTARD!', sub: 'It is YOU. Look innocent.', note: 'Every wrong guess pays you', tone: '#ffc61a' } : { k: 'pick', ask: 'Whose creature is this?', opts: of.get(p)!.opts.map(o => ({ t: o.label, c: o.c })), cols: of.get(p)!.opts.length > 5 ? 2 : 1, change: false, end }));
      g.fx(guests.filter(q => q.p !== owner).map(q => q.p), { v: [30] }); if (owner) g.fx(owner, { m: 'It is YOU!', sub: 'Look innocent.', v: [30, 60, 30, 60, 30], ms: 1200 }); g.hud.timer(g.now + T);
      let step = 0; const guessing = guests.filter(q => q.p !== owner);
      const quickest = 2.2; let allIn = 0;
      await g.loop((dt, t) => {
        lens.k = clamp(t / T) * 0.96; if (lens.step !== step) { step = lens.step; g.play(({ keyhole: 'creak', monocle: 'ding', sausages: 'slide', cheese: 'munch', tiles: 'paper', custard: 'bubble', blender: 'rattle' } as const)[gad], { vol: 0.5 }); if (gad === 'blender') w.shake(0.12); }
        plate.set(`Worth ${Math.round(worth(g.ms) / (5 * double)) * 5 * double}`, last); late = t > T - 2.2;
        const awake = guessing.filter(q => (q.p.bot || q.p.on) && !q.p.asleep); if (awake.length && awake.every(q => q.said) && t > quickest) allIn += dt; return t >= T || allIn > 0.7;
      });
      g.hud.timer(null);
      // slow connections get their say; nobody else notices, the drums are rolling
      const votes = () => { const m = new Map<Sitter, number>(); for (const q of guessing) if (q.said) m.set(q.said, (m.get(q.said) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
      if (allIn <= 0.7) { const till = g.now + 0.36; await g.loop(() => g.now >= till); } open = false;
      const [top] = votes(); g.hud.prompt(top ? (top[1] * 2 >= guessing.length && guessing.length > 2 ? `Most of you say ${top[0].name}` : top[1] > 1 ? `${count(top[1])} of you say ${top[0].name}` : 'Nobody can agree') : 'Nobody has a clue', undefined, true); g.rest('It is...', g.players);
      if (n <= 14) for (const q of guessing) if (q.said) w.tag(q.u, q.said.name, { c: q.said.c, secs: 1.75, size: 0.86 });
      w.look({ y: 5.6, z: 18.5, ly: 5.1 }, 1); await g.hush(last ? 1.3 : 0.9);

      // ---------------------------------------------------------- out it comes
      const right = guessing.filter(q => q.said === s).sort((a, b) => a.at - b.at), wrong = guessing.filter(q => q.said !== s), sad = !right.length, share = guessing.length ? wrong.length / guessing.length : 0;
      for (const q of guessing) { q.asked++; if (q.said === s) { q.right++; q.pts += worth(q.at); q.bag.star(); } else if (q.said) { q.wrong.push(s); q.blamed.push(q.said); } if (!q.said) { if (!q.p.bot && !q.p.touched) q.p.asleep = true; } }
      const mine = owner ? of.get(owner)! : null; if (mine) { mine.pts += FULL * 0.7 * share * double; owner!.spot++; w.bits.burst('puff', mine.u.x, mine.u.y + 1, mine.u.z + 0.2, 12); mine.u.visible = false; }
      lens.torn = true; lens.splats = []; g.play('crash'); g.play('paper'); w.shake(0.35); w.punch(1); w.look({ x: 0, y: 5.2, z: 22, ly: 4.45 }, 0.5);
      for (let i = 0; i < 5; i++) w.bits.burst('paper', (i - 2) * 1.4, PIC.y, PIC.z + 0.4, 12, { colours: [lens.back, '#fffaf0', lens.back], speed: 6, size: 0.42, dz: 0.7, life: 2.2, floor: 0.08 });
      const big = (giant = w.extra(s.d, s.c, 512)); big.scale = 0.8; big.place(0, PIC.y - 1.5, PIC.z + 0.2); big.mood = 'air'; const full = clamp(6.1 / (big.tall / big.scale), 1.8, 3.1), floor = n > 14 ? 0.9 : 0.3;
      await g.loop((_, t) => { const k = clamp(t / 0.5); big.scale = 0.8 + (full - 0.8) * k; big.y = (PIC.y - 1.5) * (1 - k) + floor * k + Math.sin(k * Math.PI) * 2; big.z = PIC.z + 0.2 + k * 1.75; big.vy = k < 0.5 ? 8 : -8; return k >= 1; });
      big.punch(-0.5); g.hit({ x: 0, y: floor, z: big.z, tall: 1 }, last ? 3 : 2, s.c); g.play('thud', { rate: 0.7 }); g.sound.dip(1, 0.3);
      const errs = new Map<Sitter, number>(); for (const q of wrong) if (q.said) errs.set(q.said, (errs.get(q.said) ?? 0) + 1);
      const silly = [...errs].sort((a, b) => b[1] - a[1] || Number(!b[0].p) - Number(!a[0].p))[0];
      const sub = sad ? 'Nobody knew.' : !wrong.length ? 'Everybody knew!' : silly ? (silly[1] > 1 ? `${count(silly[1])} of you said ${silly[0].name}` : `${wrong.find(q => q.said === silly[0])!.p.name} said ${silly[0].name}`) : undefined;
      g.hud.prompt(`It is ${s.name}!`.replace(/ /g, '\u00a0'), sub);
      if (owner) w.tag(big, owner.name, { c: owner.c, secs: 3, size: 1.3 });
      right.forEach((q, i) => { q.idle = g.now + 3; q.u.mood = 'cheer'; if (i < 3 || n <= 14) w.tag(q.u, `+${Math.round(worth(q.at))}`, { c: '#23994a', secs: 2, size: 0.9 }); g.sound.ladder(i, 0.35); });
      // ---- phones
      const place = (q: Guest) => 1 + guests.filter(o => o.pts > q.pts + 0.5).length;
      for (const q of guests) {
        const p = q.p, now = `You are number ${place(q)} of ${n}`;
        if (p === owner) { g.fx(p, { m: `+${Math.round(FULL * 0.7 * share * double)}`, sub: sad ? 'Fooled everybody' : wrong.length ? `Fooled ${count(wrong.length).toLowerCase()}` : 'Fooled nobody', f: '#ffc61a', v: [40, 30, 90], s: 'win', ms: 1600 }); g.pad(p, { k: 'wait', msg: 'That is you!', sub: now, up: true }); }
        else if (q.said === s) { g.fx(p, { m: `+${Math.round(worth(q.at))}`, sub: right[0] === q ? 'First to know!' : 'You knew!', f: '#23994a', v: [30, 30, 30], s: 'chime', ms: 1400 }); g.pad(p, { k: 'wait', msg: `Yes! ${s.name}!`, sub: now, up: true }); }
        else { g.fx(p, { m: q.said ? 'WRONG!' : 'TOO SLOW!', sub: `That was ${s.name}`, f: '#d8392f', v: [140], s: 'hurt', ms: 1400 }); g.pad(p, { k: 'wait', msg: `It was ${s.name}`, sub: now, up: true }); }
      }

      if (s.judge) void g.say('whose.judge').catch(() => {}); else if (owner) void g.say(sad ? 'whose.nobody' : !wrong.length ? 'whose.all' : right.length * 2 >= guessing.length ? 'whose.known' : 'whose.some', { p: owner }).catch(() => {});
      reg.mood = sad ? 'sad' : 'cheer'; dot.mood = sad ? 'sad' : 'dance';
      const flood = sad && !s.judge && wrong.length > 0;
      if (flood) {
        // heartbreak: a silence, a lip, and then the plumbing goes
        big.mood = 'sad'; g.play('aww'); await g.wait(0.75); g.play('gasp', { rate: 0.7 }); big.punch(-0.2); const eyes = big.cut.eyes.length ? big.cut.eyes : [{ x: 0.5, y: 0.7, r: 0.1 }]; let drip = 0; g.play('splash'); g.play('bubble', { delay: 0.4 });
        for (const q of guests) if (q.u.visible) g.later(0.45 + g.rng.range(0, 0.25), () => { if (q.st !== 'stand') return; q.st = 'wash'; q.vx = (q.x < 0 ? -1 : 1) * g.rng.range(1.6, 3.2); g.moment(q.p, q.wrong.length); });
        await g.loop((dt, t) => { wash = t < 1.7 ? damp(wash, 1, 3.4, dt) : damp(wash, 0, 4, dt); big.punch(Math.sin(t * 30) * 0.02); drip -= dt; if (drip < 0 && t < 1.7) { drip = 0.05; for (const e of eyes) { const x = big.x + (e.x - 0.5) * big.w * big.scale, y = big.y + (0.5 + e.y * big.h) * big.scale; w.bits.burst('drop', x, y, big.z + 0.3, 3, { colours: ['#8fd6f0', '#5cb8e0', '#ffffff'], speed: 4, up: 5, size: 0.34, dx: e.x < 0.5 ? -0.8 : 0.8 }); } } return t > 2.4; }); wash = 0;
      } else {
        big.mood = s.judge ? 'brace' : 'cheer'; g.play(right.length * 2 >= guessing.length ? 'cheer' : 'ooh', { vol: 0.8 });
        // the floor bounces: those who did not know leave by air, and one of them finds the television
        const star = g.rng.shuffle(wrong.filter(q => q.said)).sort((a, b) => Number(a.glassed) - Number(b.glassed) || b.wrong.length - a.wrong.length)[0];
        for (const q of wrong) if (q !== star) { q.st = 'stand'; launch(q); } if (wrong.length) { g.play('boing'); g.play('whoosh'); }
        if (star) { g.moment(star.p, star.wrong.length + 1); await g.wait(0.25); star.glassed = true; star.st = 'glass'; star.t = 0; star.spin = g.rng.chance(0.5) ? 13 : -13; star.vx = (star.x < 0 ? -1 : 1) * g.rng.range(1.7, 2.3); star.vy = 4.1; star.vz = 14.6; g.play('whoosh', { rate: 0.7 }); g.later(0.6, () => { w.tag(star.u, star.p.name, { c: star.p.c, secs: 1.2 }); star.p.spot++; }); }
        await g.loop((_, t) => { const hop = (t * 1.6) % 1; big.y = floor + (t < 1.9 ? Math.sin(hop * Math.PI) * 0.7 : 0); return t > (star ? 2.15 : 1.9); });
      }
      // ---------------------------------------------------------- and off again
      if (!last) { g.play('pop'); w.bits.burst('puff', big.x, big.y + 2, big.z + 0.4, 16, { speed: 5, size: 0.5 }); w.removePuppet(big); giant = null; sitter = null; }
      g.hud.prompt(null);
    }

    // ================================================================ bags off
    if (giant) { w.bits.burst('puff', 0, 2.5, -1.4, 16, { speed: 5, size: 0.5 }); w.removePuppet(giant); giant = null; }
    sitter = null; lens.shut = 1; lens.torn = false; plate.set('The best eye in the family', true); home(); g.rest('Bags off!', g.players); await g.wait(0.75); void g.say('whose.bags').catch(() => {});
    let next = 0; const line = [...guests].sort((a, b) => a.x - b.x); await g.loop((_, t) => { while (next < line.length && t > (next / line.length) * 0.9) { const q = line[next]!; q.u.redraw(makeCutout(q.p.look ?? q.p.d ?? SAMPLES[2]!, 256)); q.vy = 5; q.u.punch(0.35); w.bits.burst('paper', q.u.x, q.u.y + 1.6, q.u.z + 0.3, 5, { colours: ['#f3c79c', '#d9a873'], speed: 4 }); g.play('paper', { vol: 0.5, rate: 0.9 + next * 0.02 }); next++; } return next >= line.length && t > 1.1; });
    const order = g.rank(p => of.get(p)!.pts, g.players, 0.5), champ = of.get(order[0]![0]!)!; await g.hush(0.9);
    champ.idle = g.now + 9; champ.u.mood = 'cheer'; champ.z = 4; champ.x = clamp(champ.x, -6, 6); champ.vy = 9; champ.u.scale *= 1.45; w.look({ x: champ.x * 0.5, y: 4.4, z: 17, lx: champ.x * 0.7, ly: 3.1, lz: 0 }, 0.7); g.hit({ x: champ.x, y: 1, z: 4, tall: 2 }, 3, champ.p.c); g.play('win'); g.play('cheer'); w.bits.confetti(champ.x * 0.6, 9, 3); w.tag(champ.u, champ.p.name, { c: champ.p.c, size: 1.4 }); await g.wait(1.7);

    const losers = guests.filter(q => !order[0]!.includes(q.p)), bad = losers.filter(q => q.wrong.length).sort((a, b) => b.wrong.length - a.wrong.length || a.pts - b.pts)[0] ?? [...losers].sort((a, b) => a.pts - b.pts)[0];
    const low = (k: number) => count(k).toLowerCase();
    const why = (q: Guest) => {
      const m = q.wrong.length; if (!m && q.threw > 2) return `Threw ${low(q.threw)} custards at fine art`; if (!m) return 'Stood in a gallery with a bag on';
      const fix = q.blamed.map(b => ({ b, k: q.blamed.filter(o => o === b).length })).sort((a, b) => b.k - a.k)[0]!;
      if (fix.k > 1 && !q.wrong.includes(fix.b)) return `Blamed ${fix.b.name} ${fix.k === 2 ? 'twice' : low(fix.k) + ' times'}. It was never ${fix.b.name}`;
      if (m >= 4) return `Wrong about ${low(m)} faces out of ${low(q.asked)}`;
      const i = Math.max(0, q.blamed.findIndex(b => !b.p)); return `Looked at ${q.wrong[i]!.name}. Saw ${q.blamed[i]!.name}`;
    };
    g.finish({ order, best: champ.right ? `Recognised ${low(champ.right)} out of ${low(champ.asked)} creatures` : 'Too mysterious to be recognised', worst: bad ? { p: bad.p, why: why(bad) } : undefined });
  },
};
let guests: Guest[] = [];
export default whose;
