import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { clamp, damp, lerp, plural } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { FONT, letter, poster, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { barrel, BULL, cake, China, hen, stock, street, thing, type Kind, type Thing } from './_bull-set';

/**
 * The Bull Run. Everybody runs, a tap jumps, a second tap in the air flutters. Clip something and you lose
 * ground; lose it all and the bull sends you over the horizon. You come back down on top of the bull,
 * where the same thumb throws chickens at your relatives. It all ends, naturally, in a china shop.
 *
 * Jumps are worked out from the time of the tap, not simulated, so a tap that arrives late can still be
 * honoured: if it would have cleared the thing you just hit, you never hit it.
 */
type State = 'run' | 'tumble' | 'fly' | 'away' | 'drop' | 'ride' | 'free' | 'script';
interface Runner {
  p: Player; u: Puppet; z: number; ox: number; /** metres in front of the horns */ gap: number; /** the same, as shown */ dis: number; st: State; t: number;
  /** take off and flutter, show time in ms */ j0: number; j1: number; used: boolean; next: number;
  clips: number; words: string[]; solo: number; safe: number; /** what a late tap can still undo */ undo: { at: number; ob: Ob; gap: number; j0: number; j1: number } | null;
  /** tosses left before they join the bull: small families bounce once */ lives: number; total: number;
  /** 0 while running, then the order they were caught in */ out: number; outAt: number; cleared: number; seat: number; hop: number; load: number; hits: number; paid: number; fx: number; fy: number; fz: number; spin: number; vx: number; vy: number; vz: number; shown: number; shownAt: number;
}
interface Ob extends Thing { x: number; id: number; by: Runner | null; seen: Set<Runner>; hits: number; smash: number; vy: number; crew: boolean }
interface Toss { o: THREE.Object3D; kind: Kind; by: Runner; x0: number; y0: number; x1: number; t: number; real: boolean }

let bull: Puppet, depth = 4, sc = 1.2, gate: THREE.Mesh, reg: Puppet, dot: Puppet;
const BIG = 4.8, ZB = () => -depth / 2 - 0.35;
/** jump: seconds in the air and height at size 1 */
const AIR = 0.8, PEAK = 2.35, MAXGAP = 5.2;

const bull_: Round = {
  id: 'bull', name: 'The Bull Run', how: 'Tap to jump. Something is chasing you.', mood: 'chaos', thumb: 'btn', min: 2, max: 40, secs: 65, music: 'chaos', light: 'day',
  lines: {
    'bull.title': [{ w: 'R', t: 'A gentle jog through the village. And a bull.' }, { w: 'R', t: 'The bull has trained for months. You have not.' }, { w: 'D', t: 'Who left that gate open? Was it me?' }, { w: 'R', t: 'The village has asked us not to do this.' }],
    'bull.go': [{ w: 'R', t: 'Run. Run like your lunch depends on it.' }, { w: 'D', t: 'Oh, he looks so cross! Run!' }, { w: 'R', t: 'The bull is loose. Tremendous.' }, { w: 'D', t: 'Go, go, go! Do not stop to pet him!' }],
    'bull.trip': [{ w: 'R', t: 'Beaten by an object that was standing still.' }, { w: 'R', t: 'Face first, {p}. Very traditional.' }, { w: 'D', t: 'Ooh! That one was not even moving!' }, { w: 'R', t: 'The knees come up, {p}. Up.' }, { w: 'D', t: 'They tripped! I felt that in my teeth!' }],
    'bull.toss': [{ w: 'R', t: 'We have lost {p}. Upwards.' }, { w: 'D', t: 'Oh my goodness! Right over the rooftops!' }, { w: 'R', t: '{p} has left the parish.' }, { w: 'D', t: 'Wave as you go by, honey!' }, { w: 'R', t: 'A beautiful arc from {p}.' }, { w: 'D', t: 'Look! A brand new star!' }, { w: 'R', t: 'Somebody telephone the next village about {p}.' }],
    'bull.back': [{ w: 'R', t: 'The sky has returned {p}.' }, { w: 'D', t: 'What goes up! Hello again, sweetheart!' }, { w: 'R', t: 'Back so soon, {p}?' }],
    'bull.throw': [{ w: 'D', t: 'Who is throwing chickens?' }, { w: 'R', t: 'Is that a wedding cake?' }, { w: 'D', t: 'They have joined the bull! They love the bull!' }, { w: 'R', t: 'I see the bull now has staff.' }],
    'bull.sofa': [{ w: 'R', t: 'That is my sofa. I am on that sofa.' }, { w: 'R', t: 'We are perfectly safe here, Dot.' }, { w: 'D', t: 'Reginald, why did we sit in the road?' }],
    'bull.shop': [{ w: 'R', t: 'Oh no. Not the china shop.' }, { w: 'R', t: 'Nobody breathe.' }, { w: 'D', t: 'Easy, big fella. Easy.' }],
    'bull.crash': [{ w: 'R', t: 'He was doing so well.' }, { w: 'D', t: 'I think he missed one!' }, { w: 'R', t: 'We shall be sending somebody the bill.' }],
  },

  set(g) {
    const n = g.players.length, w = g.world; depth = clamp(1.5 + n * 0.42, 3, 7.6); sc = n > 20 ? 1.08 : n > 12 ? 1.22 : n > 6 ? 1.38 : 1.5;
    street(w, depth); stock(g);
    bull = w.extra(BULL, '#e5342b', 512); bull.legLen = 0.4; bull.scale = BIG; bull.place(-BIG * bull.w * 0.5, 0, ZB()); bull.mood = 'brace';
    reg = w.extra(REGINALD, '#24305e'); dot = w.extra(DOT, '#f56fae'); for (const u of [reg, dot]) { u.visible = false; u.scale = sc * 1.05; }
    gate = poster(8.4, 8.2, (c, W, H) => { for (let i = 0; i < 7; i++) { c.fillStyle = i % 2 ? '#b5763f' : '#a5682f'; c.fillRect((i * W) / 7, 0, W / 7 + 1, H); c.fillStyle = 'rgba(40,20,10,.5)'; c.fillRect((i * W) / 7, 0, 5, H); } c.strokeStyle = '#6d4320'; c.lineWidth = 46; c.strokeRect(20, 20, W - 40, H - 40); c.fillStyle = TINT.paper; c.fillRect(W * 0.13, H * 0.2, W * 0.74, H * 0.42); c.strokeStyle = TINT.red; c.lineWidth = 14; c.strokeRect(W * 0.13, H * 0.2, W * 0.74, H * 0.42); letter(c, 'BULL', W / 2, H * 0.35, W * 0.62, H * 0.24, { font: FONT.show, colour: TINT.red, weight: 400 }); letter(c, 'please do not wake', W / 2, H * 0.53, W * 0.62, H * 0.075); }, { px: 60, depth: 0.3 });
    w.add(gate, -4.3, 0, depth / 2 + 0.9);
    w.look({ ...frame(-3), fov: 30 }, 0); w.spread(19);
  },

  async play(g) {
    const w = g.world, n = g.players.length, G = (8 * PEAK * sc) / AIR ** 2, V0 = (4 * PEAK * sc) / AIR;
    let sim = g.now * 1000, nose = 0, V = 0, phase: 'gate' | 'run' | 'shop' = 'gate', runT = 0, outs = 0, nextX = 0, made = 0, tossed = 0, sofaDone = false, lastSaid = 0, lastTrip = 0, lastToss = 0, tossAt = -9, front = 0, camX = 0, stompAt = 0, brake = 0, shop: China | null = null, shopX = 0, saidThrow = false, saidTwo = false, hurry = 1;
    const obs: Ob[] = [], tosses: Toss[] = [];

    /** where somebody runs: their place in the bunch counts for less and less as the horns come closer */
    const at = (r: Runner) => r.dis + r.ox * clamp(r.dis / 5);
    // ---- everybody gets a lane into the depth of the street; neighbours start staggered so nobody hides
    const lane = g.rng.shuffle(g.players.map((_, i) => i));
    const rs: Runner[] = g.players.map((p, i) => {
      const k = lane[i]!, u = w.puppet(p), z = n < 2 ? 0 : (k / (n - 1) - 0.5) * depth, rows = n > 8 ? 5 : 3;
      const r: Runner = { p, u, z, ox: n > 5 ? (((k * 2) % rows) / (rows - 1)) * (n > 8 ? 3.9 : 3) : ((k * 2) % 3) * 0.9, gap: 4.4, dis: 4.4, st: 'run', t: 0, j0: 0, j1: 0, used: false, next: 0, clips: 0, words: [], solo: 0, safe: 0, undo: null, lives: n <= 7 ? 2 : 1, total: 0, out: 0, outAt: 0, cleared: 0, seat: 0, hop: 0, load: 0, hits: 0, paid: 0, fx: 0, fy: 0, fz: 0, spin: 0, vx: 0, vy: 0, vz: 0, shown: -1, shownAt: 0 };
      u.scale = sc; u.place(at(r), 0, z); u.face = 1; return r;
    });
    const of = new Map(rs.map(r => [r.p, r])), alive = () => rs.filter(r => !r.out), riders = () => rs.filter(r => r.out);
    for (const r of rs) w.tag(r.u, r.p.name, n <= 6 ? { c: r.p.c } : { c: r.p.c, secs: 8, size: n > 14 ? 0.75 : 0.9 }); // names come back for good when few are left
    const say = (k: string, p?: Player, gapS = 4.5) => { if (g.now - lastSaid < gapS) return; lastSaid = g.now; void g.say(k, { p }).catch(() => {}); };

    // ---- jumping, as pure arithmetic
    const FLOAT = 0.6 * G;
    const height = (j0: number, j1: number, t: number, drag: number): number => {
      if (!j0 || t <= j0) return 0; const a = (t - j0) / 1000, y = (s: number) => V0 * s - (G / 2) * s * s;
      if (!j1 || t <= j1) return y(a); const b = (t - j1) / 1000; return y((j1 - j0) / 1000) + 5.4 * Math.sqrt(sc) * drag * b - (FLOAT / 2) * b * b;
    };
    const yOf = (r: Runner, t = sim) => height(r.j0, r.j1, t, r.p.body.drag);
    const leap = (r: Runner, t: number) => { r.j0 = t; r.j1 = 0; r.used = false; r.next = 0; r.cleared = 0; r.u.punch(0.4); g.play('jump', { vol: n > 12 ? 0.16 : 0.32, pan: r.u.x > camX ? 0.3 : -0.1, rate: 0.9 + (r.p.slot % 7) * 0.06 }); w.bits.burst('puff', r.u.x - 0.3, 0.15, r.z + 0.1, 2, { speed: 1.4, size: 0.3 }); };
    const tap = (r: Runner, t: number) => {
      // a late tap that would have cleared it did clear it
      const U = r.undo;
      if (r.st === 'tumble' && U && t < U.at && sim - U.at < 520) {
        const inAir = U.j0 && height(U.j0, U.j1, t, r.p.body.drag) > 0, a = inAir ? U.j0 : t, b = inAir ? U.j1 || t : 0, need = U.ob.h * sc * 0.72;
        if (height(a, b, U.at, r.p.body.drag) > need) { r.j0 = a; r.j1 = b; r.used = !!b; r.st = 'run'; r.gap = U.gap; r.clips--; r.words.pop(); U.ob.hits--; r.undo = null; r.safe = sim + 350; r.u.spin = 0; g.fx(r.p, { m: 'PHEW!', f: '#23994a', ms: 500 }); return; }
      }
      if (r.st !== 'run') { r.hop = 1; return; }
      const y = yOf(r, t); if (!r.j0 || y <= 0) { leap(r, t); return; }
      if (!r.j1) { r.j1 = Math.max(t, r.j0 + 60); r.u.punch(0.3); g.play('whoosh', { vol: n > 12 ? 0.08 : 0.2, rate: 1.6 }); w.bits.burst('feather', r.u.x, r.u.y + 1.2 * sc, r.z + 0.1, 4, { colours: ['#ffffff', r.p.c], speed: 2, size: 0.26 }); }
      else r.next = t;
    };
    g.onInput = (p, i) => {
      const r = of.get(p); if (!r || typeof i.n !== 'number') return; const k = Math.min(12, p.taps); p.taps = 0; const t = i.t ?? sim;
      if (r.out) { r.hop = 1; r.load = Math.min(1, r.load + k / (7 + riders().length * 0.8)); return; }
      if (k > 0) tap(r, t);
    };

    // ---- things in the way
    const addOb = (kind: Kind, x: number, by: Runner | null = null): Ob => {
      const t = thing(w, kind, depth, g.rng), o: Ob = { ...t, x, id: ++made, by, seen: new Set(), hits: 0, smash: -1, vy: 0, crew: false }; t.o.scale.set(sc, sc, 1); t.o.position.set(x, 0, 0); w.set.add(t.o); obs.push(o);
      if (by) { o.o.scale.set(sc * 0.2, sc * 0.2, 1); g.during((_, q) => { const k = clamp(q * 5), b = k * (1 + Math.sin(k * Math.PI) * 0.45); o.o.scale.set(sc * b, sc * b, 1); return k >= 1; }); }
      return o;
    };
    // during the replay everything stands where it stood
    w.every(() => { for (const o of obs) { if (w.replaying) { o.o.position.set(o.x, 0, 0); o.o.rotation.z = 0; o.o.visible = true; } else o.o.visible = Math.abs(o.x - w.shot.x) < 32 && o.smash < 1.3; } if (w.replaying) { gate.visible = false; if (shop) shop.g.visible = false; } });
    const every = () => (riders().length ? lerp(2.05, 1.6, clamp(runT / 42)) : lerp(2.0, 1.35, clamp(runT / 42)));
    const kinds: Kind[] = ['hedge', 'washing', 'stall', 'bath']; let ki = 0;
    const spawn = () => {
      while (nextX < nose + 28 && phase === 'run') {
        if (!sofaDone && runT > 22) { sofaDone = true; const o = addOb('sofa', nextX); o.crew = true; [reg, dot].forEach((u, i) => { u.visible = true; u.mood = 'sit'; u.face = -1; u.place(nextX + (i ? -0.6 : 0.2) * sc, (i ? 1.55 : 0.72) * sc, (i ? -0.2 : 0.28) * depth + 0.3); }); w.tag(reg, 'Sir Reginald', { secs: 3 }); w.tag(dot, 'Dot', { secs: 3 }); lastSaid = 0; say('bull.sofa'); nextX += Math.max(V, 7) * 2.3; continue; }
        addOb(kinds[ki % 4]!, nextX); ki += ki < 4 ? 1 : g.rng.int(1, 3); nextX += Math.max(V, 7) * every() * g.rng.range(0.94, 1.12);
      }
    };

    // ---- throwing things off the back of a bull
    const proto = (k: Kind) => (k === 'barrel' ? barrel() : k === 'cake' ? cake() : hen(w)); let tk = g.rng.int(0, 2), lastThrow = 0;
    const lob = (r: Runner) => {
      const kind = (['chicken', 'barrel', 'cake'] as const)[tk++ % 3]!; r.load = 0; lastThrow = g.now; r.hop = 2; bull.punch(0.12); w.tag(r.u, r.p.name, { c: r.p.c, secs: 1.1, size: 0.9 });
      const o = proto(kind); w.set.add(o); o.scale.setScalar(sc * 1.25); let x1 = nose + front + V * 1.95, ok = false;
      for (let q = 0; q < 14 && !ok; q++, x1 += V * 0.1) ok = x1 < nose + 21 + V * 0.9 && obs.every(b => b.smash >= 0 || Math.abs(b.x - x1) > V * 0.94) && tosses.every(b => !b.real || Math.abs(b.x1 - x1) > V * 0.94);
      if (ok && nextX - x1 < V * 0.94 && nextX > x1 - V * 0.94) nextX = x1 + V * 0.98;
      tosses.push({ o, kind, by: r, x0: r.u.x, y0: r.u.y + 1, x1: ok ? x1 : nose + front + V * 2.2, t: 0, real: ok });
      g.play(kind === 'chicken' ? 'squeak' : 'whoosh', { vol: 0.5, rate: kind === 'chicken' ? 0.7 : 1 }); if (!saidThrow) { saidThrow = true; say('bull.throw', undefined, 2.5); }
    };

    // ---- the bad things that happen to people
    const clip = (r: Runner, o: Ob, soft: number) => {
      r.undo = { at: sim, ob: o, gap: r.gap, j0: r.j0, j1: r.j1 }; r.st = 'tumble'; r.t = 0; r.fy = Math.max(0, yOf(r)); r.j0 = r.j1 = 0; r.next = 0; r.clips++; r.words.push(o.word); o.hits++;
      const loss = 2.1 * clamp(0.4 + soft * 0.6, 0.45, 1.5) * (2 - r.p.body.grip); r.gap = Math.max(soft < 0.8 ? Math.min(r.gap, 0.9) : -1, r.gap - loss);
      r.u.punch(-0.35); r.u.jolt(0.5); g.play(o.kind === 'chicken' ? 'squeak' : o.kind === 'cake' ? 'splat' : o.kind === 'bath' ? 'splash' : 'thud', { vol: n > 12 ? 0.35 : 0.65 }); w.bits.burst(o.bit, o.x, 1.1 * sc, r.z + 0.2, n > 14 ? 5 : 10, { colours: o.cols, speed: 4, floor: 0.05 }); w.shake(n > 12 ? 0.05 : 0.12);
      g.fx(r.p, { m: 'BONK!', sub: o.by ? `${o.by.p.name} threw ${o.word}` : `That was ${o.word}`, v: [70, 30, 50], s: 'hurt', ms: 800 });
      if (o.by) { o.by.hits++; if (o.hits === 1) { if (o.by.paid < 4) { o.by.paid++; g.bonus(o.by.p, 40, `You got ${r.p.name}!`); } else g.fx(o.by.p, { m: 'GOT ONE!', sub: r.p.name, ms: 800 }); } }
      if (o.kind === 'sofa') g.moment(r.p, 1); if (alive().length > 6) w.tag(r.u, r.p.name, { c: r.p.c, secs: 1.4, size: 0.9 });
      if (g.now - lastTrip > 7) { lastTrip = g.now; say('bull.trip', r.p); }
    };
    const toss = (r: Runner) => {
      const again = --r.lives > 0; if (!again) { r.out = ++outs; r.seat = outs - 1; } if (!r.outAt) r.outAt = runT;
      r.st = 'fly'; r.t = 0; r.fx = r.u.x - nose; r.fy = r.u.y; r.fz = r.u.z; r.spin = r.u.spin; r.u.mood = 'flail'; r.undo = null; r.j0 = r.j1 = 0; tossed++;
      bull.jolt(0.55); bull.punch(0.25); g.hit({ x: r.u.x, y: 1.5, z: r.u.z, tall: 2 }, 2, r.p.c); g.play('boing'); g.play('whoosh', { delay: 0.1 }); if (tossed < 4 || tossed % 4 === 0) g.play('gasp', { vol: 0.6 }); g.moment(r.p, tossed === 1 ? 3 : 2); w.punch(0.6);
      if (again) g.up(r.p, { note: 'You are flying. Get ready to land!', meter: 0 }); else g.pad(r.p, { k: 'btn', mode: 'tap', label: 'THROW!', sub: 'You ride the bull now. Tap fast!', tone: '#e5342b', meter: 0 });
      g.fx(r.p, { m: 'TOSSED!', sub: again ? 'One more chance!' : 'Over the rooftops', v: [140, 40, 70, 40, 40], s: 'hurt', ms: 1500 }); g.spot(r.p, r.p.name, 1.5);
      if (alive().length === 2 && !saidTwo) { saidTwo = true; say('bull.toss', r.p); g.hud.prompt('Final two!', undefined, true); g.later(2.5, () => g.hud.prompt(null)); } else if (tossed === 1) { lastSaid = 0; say('bull.toss', r.p); } else if (g.now - lastToss > 6) say('bull.toss', r.p); lastToss = g.now;
      if (alive().length <= 6) for (const q of alive()) if (q.st === 'run' || q.st === 'tumble') w.tag(q.u, q.p.name, { c: q.p.c });
    };

    // ---- the whole race, every step
    let cage = 0, shake = 0, off = -3;
    g.during(dt => {
      sim += dt * 1000; const live = alive(), span = nose - BIG * bull.w * 0.5 + 0.3;
      if (phase === 'gate') { shake = Math.max(0, shake - dt); gate.position.x = -4.3 + Math.sin(sim * 0.06) * shake * 0.35; gate.rotation.z = Math.sin(sim * 0.047) * shake * 0.05; }
      else if (gate.visible) { cage += dt; gate.position.x += 7 * dt; gate.position.y += (13 - 26 * cage) * dt; gate.position.z += 5 * dt; gate.rotation.z -= 5 * dt; gate.rotation.x += 3 * dt; if (cage > 1.4) gate.visible = false; }
      if (phase === 'run') {
        runT += dt; V = Math.min(lerp(7.2, 9.3, clamp(runT / 40)), V + 9 * dt); spawn();
        const want = [1, 1.06, 1.12, 1.18][Math.min(3, Math.floor(runT / 13))]!; if (want !== hurry) { hurry = want; g.sound.hurry(hurry); g.play('growl'); w.bits.burst('puff', nose - 0.5, 2.6, ZB() + 0.5, 16, { colours: ['#ffffff', '#ffd9c9'], speed: V, dx: 1.6, spread: 0.4, size: 0.7 }); bull.punch(0.3); w.shake(0.25); g.hud.toast('Faster!', '#d8392f', 1.4); }
      }
      if (phase === 'shop') V = brake ? Math.max(0, V - brake * dt) : V;
      nose += V * dt;
      // how hungry the bull is: he keeps to a timetable, and it is the same for everybody
      const all = n * (n <= 7 ? 2 : 1), plan = all - (all - 1) * clamp((runT - 7) / 36) ** 1.05, hungry = clamp(1 + ((live.reduce((s, r) => s + r.lives, 0) - plan) / Math.max(1.6, n * 0.14)) * 0.55, 0.25, 2.4) * (runT > 43 ? 1.7 : 1);
      // ---- the bull
      bull.x = span; bull.z = ZB(); bull.y = 0; bull.vx = V * 0.8; bull.mood = phase === 'gate' ? 'brace' : V > 0.3 ? 'run' : bull.mood === 'run' ? 'brace' : bull.mood; if (phase !== 'shop') bull.spin = V > 1 ? Math.sin(sim * 0.011) * 0.045 - 0.03 : 0;
      if (V > 2 && sim > stompAt) { stompAt = sim + 2400 / V; w.shake(0.07); w.bits.burst('puff', span + g.rng.range(-1.5, 1), 0.2, ZB() + 0.6, 3, { speed: 2.4, size: 0.55 }); g.play('stamp', { vol: 0.22, rate: 0.7 }); if (g.rng.chance(0.4)) { const q = bull.toWorld(bull.w * 0.33, 0.34 + bull.h * 0.26, 0, { x: 0, y: 0, z: 0 }); w.bits.burst('puff', q.x, q.y, ZB() + 0.4, 6, { colours: ['#ffffff'], speed: V, dx: 1.7, up: 1, spread: 0.2, size: 0.5, life: 0.9 }); } }
      front = Math.max(3, ...live.filter(r => r.st === 'run' || r.st === 'tumble').map(at));
      // ---- obstacles meet the bull
      for (const o of obs) {
        if (o.smash < 0 && nose > o.x - 0.6 && phase === 'run') { o.smash = 0; o.vy = g.rng.range(10, 14); g.play('crash', { vol: 0.42 }); w.shake(0.16); w.bits.burst(o.bit, o.x, 1.2, 0, 16, { colours: o.cols, speed: 8, up: 9, dx: 0.6, size: 0.36, floor: 0.05 }); w.bits.burst('paper', o.x, 1, 0, 8, { colours: ['#d9b27c', '#b98d57'], speed: 7, up: 8, dx: 0.7, floor: 0.05 }); if (o.crew) { for (const u of [reg, dot]) { u.mood = 'flail'; u.vy = u === reg ? 17 : 20; u.vx = V + 3; } g.play('ooh'); g.play('boing'); } }
        if (o.smash >= 0 && o.smash < 1.4) { o.smash += dt; o.vy -= 26 * dt; o.o.position.x += (V + 3) * dt; o.o.position.y += o.vy * dt; o.o.position.z -= 6 * dt; o.o.rotation.z -= 7 * dt; if (o.crew) for (const u of [reg, dot]) { u.x += u.vx * dt; u.y += u.vy * dt; u.vy -= 13 * dt; u.z -= 16 * dt; u.spin += (u === reg ? -7 : 8) * dt; if (o.smash > 1.3) u.visible = false; } }
      }
      // ---- runners
      for (const r of rs) {
        const u = r.u; r.t += dt; r.hop = damp(r.hop, 0, 7, dt);
        if (r.st === 'run' || r.st === 'tumble') {
          if (phase === 'run') r.gap = Math.min(MAXGAP, r.gap - (0.1 + 0.42 * clamp(runT / 45)) * hungry * dt);
          r.gap = Math.max(-0.6, r.gap); r.dis = damp(r.dis, r.gap, r.st === 'tumble' ? 3.4 : 2.6, dt); const X = nose + at(r);
          u.x = X; u.z = r.z; u.vx = V ? 2.5 + V * 0.45 : 0; let y = yOf(r);
          if (r.st === 'run') {
            if (r.j0 && sim > r.j0 && y <= 0) { r.j0 = r.j1 = 0; y = 0; u.punch(-0.22); if (!r.cleared && phase === 'run' && runT > 2) r.gap -= 0.4; w.bits.burst('puff', X, 0.12, r.z + 0.1, 2, { speed: 1.5, size: 0.28 }); if (r.next && sim - r.next < 190) leap(r, sim); r.next = 0; }
            u.y = Math.max(0, y); u.vy = y > 0 ? (r.j1 && sim > r.j1 ? 2 : V0 - (G * (sim - r.j0)) / 1000) : 0; u.mood = y > 0 ? (r.j1 && sim > r.j1 ? 'flail' : 'air') : V > 0.5 ? 'run' : 'idle'; u.spin = damp(u.spin, 0, 14, dt);
            for (const o of obs) if (o.smash < 0 && !o.seen.has(r)) {
              const d = X - o.x, half = o.w * sc * 0.85 + 0.1; if (d < -half) continue;
              if (d > half) { o.seen.add(r); r.cleared++; r.total++; r.gap = Math.min(MAXGAP, r.gap + 0.55); continue; }
              if (sim > r.safe && u.y < o.h * sc * 0.72) { o.seen.add(r); clip(r, o, hungry); break; }
            }
            if (r.dis < 1.9 && g.rng.chance(dt * 9)) w.bits.burst('drop', X, 2.1 * sc, r.z + 0.1, 1, { colours: ['#58b9f0'], speed: 2.5, up: 3, size: 0.2 });
          } else {
            const T = 0.78 / r.p.body.grip, k = clamp(r.t / T); u.mood = k < 0.85 ? 'flail' : 'dizzy'; u.spin = -Math.PI * 2 * (r.clips % 3 === 0 ? 2 : 1) * (1 - (1 - k) ** 1.7); u.y = lerp(r.fy, 0, clamp(k * 1.6)) + Math.abs(Math.sin(k * Math.PI * 2)) * 0.75 * (1 - k * 0.6) * sc;
            if (k >= 1) { r.st = 'run'; u.spin = 0; r.safe = sim + 320; r.t = 0; }
          }
        } else if (r.st === 'fly') {
          // up, over the rooftops and gone. Aim at a point high in the picture, however far away it is
          const T = 1.9, k = clamp(r.t / T), S = w.shot, seat = tossed + r.p.slot, top = Math.tan(-Math.atan2(S.y - S.ly, S.z) + 0.17 + (seat % 3) * 0.018), zz = lerp(r.fz, -66, k ** 3.2), yy = S.y + top * (S.z + 66), fx = r.fx + (6 + (seat % 5) * 2.4) * k * k * 2.2;
          u.x = nose + fx; u.z = zz; u.y = lerp(r.fy, yy, k ** 1.4) + Math.sin(Math.PI * k ** 0.62) * 5.5; u.spin = r.spin - r.t * 9; u.vx = 4; u.vy = 5; u.mood = 'flail';
          if (g.rng.chance(dt * 22)) w.bits.burst('puff', u.x, u.y + 1, u.z, 1, { speed: 0.5, size: 0.5 + k * 1.6 });
          if (k >= 1) { u.vx = 0; w.bits.burst('spark', u.x, u.y, -65, 1, { colours: ['#fff6c9'], speed: 0.01, up: 0, gravity: 0, size: 9, life: 0.9 }); w.bits.burst('star', u.x, u.y, -65, 5, { colours: ['#ffffff', r.p.c], speed: 7, up: 5, size: 2, life: 0.8 }); g.play('chime', { rate: 1.5 }); u.visible = false; w.untag(u); r.st = 'away'; r.t = 0; }
        } else if (r.st === 'away' && !r.out) {
          // small families bounce: back down in front of the bull for one more go
          if (r.t > 0.6) { const q = clamp((r.t - 0.6) / 0.55); if (!u.visible) { u.visible = true; u.place(nose + 4 + r.ox, 16, r.z); w.tag(u, r.p.name, { c: r.p.c }); g.play('slide', { vol: 0.4 }); u.mood = 'flail'; } r.gap = r.dis = 4.6; u.x = nose + at(r); u.z = r.z; u.y = 16 * (1 - q * q); u.vy = -9; u.spin = (1 - q) * 7;
            if (q >= 1) { r.st = 'run'; r.t = 0; u.spin = 0; u.y = 0; r.safe = sim + 1300; u.punch(-0.6); g.play('boing', { vol: 0.6 }); w.shake(0.2); w.bits.burst('puff', u.x, 0.3, r.z + 0.2, 10, { speed: 4 }); g.fx(r.p, { m: 'GO!', sub: 'Last chance', v: [60], ms: 700 }); if (phase === 'run') say('bull.back', r.p, 3); for (const o of obs) if (o.x < u.x) o.seen.add(r); } }
        } else if (r.st === 'away') { if (r.t > 0.7) { r.st = 'drop'; r.t = 0; u.visible = true; u.scale = sc * (n > 16 ? 0.62 : 0.74); u.place(span, 15, ZB()); u.spin = 0; u.mood = 'flail'; w.tag(u, r.p.name, { c: r.p.c, secs: 2.4, size: 0.9 }); g.play('slide', { vol: 0.4 }); } }
        else if (r.st === 'drop' || r.st === 'ride') {
          // the grandstand on the back of the bull: rows of six, five, six, five
          let row = 0, k = r.seat, per = 6; while (k >= per) { k -= per; row++; per = row % 2 ? 5 : 6; } const inRow = Math.min(per, outs - (r.seat - k)), P = bull.toWorld((-0.205 + ((k - (inRow - 1) / 2) / 6) * 0.56) * bull.w, 0.34 + bull.h * 0.7, 0, { x: 0, y: 0, z: 0 });
          const Y = P.y + row * 0.98 * sc * (n > 16 ? 0.72 : 0.86), Z = P.z + 0.28 - row * 0.2 + (k % 2) * 0.08; r.hop = Math.min(2, r.hop);
          if (r.st === 'drop') { const q = clamp(r.t / 0.5); u.x = P.x; u.z = Z; u.y = lerp(15, Y, q * q); u.vy = -9; if (q >= 1) { r.st = 'ride'; u.punch(-0.5); bull.punch(-0.16); g.play('boing', { vol: 0.5 }); w.bits.burst('star', u.x, Y + 0.6, Z + 0.3, 5, { speed: 4 }); } }
          else { u.x = damp(u.x, P.x, 26, dt) + V * dt * 0.9; u.x = P.x; u.y = Y + r.hop * 0.55; u.z = Z; u.vx = u.vy = 0; u.face = 1; u.spin = damp(u.spin, bull.spin, 8, dt); if (phase !== 'shop') u.mood = r.hop > 0.25 ? 'cheer' : 'sit'; if (phase === 'run' && r.load >= 1 && g.now - lastThrow > 0.42 && live.length > 1) lob(r); }
        } else if (r.st === 'free') {
          u.x += r.vx * dt; u.y += r.vy * dt; u.z += r.vz * dt; r.vy -= 24 * dt; if (u.y > 0.05) u.spin += r.spin * dt; else { u.y = 0; if (r.vy < -5) { u.punch(-0.4); w.bits.burst('puff', u.x, 0.2, u.z, 3); } r.vy = r.vy < -5 ? -r.vy * 0.3 : 0; r.vx *= 0.86; r.vz *= 0.86; u.spin = damp(u.spin, Math.round(u.spin / 6.283) * 6.283, 9, dt); u.mood = 'dizzy'; } u.vx = r.vx * 0.3;
        }
        // phones: how close is it, or how full is the chicken cannon
        if (sim - r.shownAt > 330) { const v = r.out ? Math.round(r.load * 12) / 12 : Math.round(clamp(r.gap / MAXGAP) * 12) / 12; if (v !== r.shown && phase === 'run') { r.shown = v; r.shownAt = sim; g.up(r.p, r.out ? { meter: v, label: v >= 1 ? 'LOADED!' : 'THROW!' } : { meter: v, note: r.gap < 1.8 ? 'IT IS RIGHT BEHIND YOU' : r.gap > 4.9 ? 'You are miles ahead' : 'Tap again in the air to flutter' }); } }
      }
      // ---- caught? the bull takes them one at a time and always leaves somebody
      if (phase === 'run' && live.length > 1 && runT - tossAt > clamp(15 / n, 0.3, 2)) { const r = live.filter(q => q.dis < 0.45 && (q.st === 'run' || q.st === 'tumble')).sort((a, b) => a.dis - b.dis)[0]; if (r) { tossAt = runT; toss(r); } }
      // ---- flying poultry
      for (const q of [...tosses]) {
        q.t += dt; const k = clamp(q.t / 0.9), x = lerp(q.x0, q.x1, k), top = 7.5; q.o.position.set(x, q.y0 * (1 - k) + Math.sin(k * Math.PI) * (top - q.y0 * 0.4), 0.6); q.o.rotation.z = -q.t * 9 * (1 - k * 0.2);
        if (k >= 1) { tosses.splice(tosses.indexOf(q), 1); q.o.removeFromParent(); w.bits.burst('puff', x, 0.4, 0.6, 6, { speed: 3 }); g.play(q.kind === 'chicken' ? 'squeak' : 'land', { vol: 0.5, rate: q.kind === 'chicken' ? 1.3 : 1 }); if (q.real && phase === 'run') { addOb(q.kind, q.x1, q.by); } else w.bits.burst(q.kind === 'chicken' ? 'feather' : q.kind === 'cake' ? 'splat' : 'paper', x, 0.6, 0.6, 14, { colours: q.kind === 'chicken' ? ['#ffffff'] : q.kind === 'cake' ? ['#f7a8c4', '#fff0f5'] : ['#a5682f', '#c58a4b'], speed: 5, floor: 0.05 }); }
      }
      shop?.step(dt);
      if (phase !== 'shop') { camX = nose; if (phase === 'run') off = damp(off, 0, 0.9, dt); w.chase(frame(nose + off, clamp((V - 7.2) / 2.1)), 40); }
    });

    // ---- robots pick a moment for every obstacle and mostly stick to it
    const plans = new Map<Player, { id: number; at: number; flap: number }>();
    g.botPlay = (p, dt, send) => {
      const r = of.get(p), b = p.bot!; if (!r || p.pad?.k !== 'btn') return false;
      if (r.out) { b.t -= dt; if (b.t <= 0) { b.t = 1 / (2.5 + b.speed * 4); send({ n: Math.max(1, Math.round(dt * 5)), t: g.ms }); } return true; }
      if (phase !== 'run' || r.st !== 'run') { if (phase === 'gate' && g.rng.chance(dt * 0.5)) send({ n: 1, t: g.ms }); return true; }
      let q = plans.get(p); const X = nose + at(r), o = obs.filter(k => k.smash < 0 && k.x > X + 0.3 && !k.seen.has(r)).sort((a, c) => a.x - c.x)[0]; if (o && q?.id !== o.id && (o.x - X) / V < 1.1) {
        const miss = g.rng.chance((1 - b.skill) * 0.24 + 0.03); q = { id: o.id, at: sim + ((o.x - X) / V - AIR * 0.5) * 1000 + g.rng.bell() * (1.15 - b.skill) * 330 + (miss ? 420 : 0), flap: 0 }; if (g.rng.chance(0.2 + b.skill * 0.5)) q.flap = q.at + g.rng.range(330, 560); plans.set(p, q);
      }
      if (q && q.at && sim >= q.at && (!r.j0 || yOf(r) <= 0)) { send({ n: 1, t: q.at }); q.at = 0; } else if (q && !q.at && q.flap && sim >= q.flap && r.j0) { if (o && o.id === q.id) send({ n: 1, t: q.flap }); q.flap = 0; }
      return true;
    };

    // ================================================================ curtain up
    g.pads(p => ({ k: 'btn', mode: 'tap', label: 'JUMP!', sub: 'Tap to jump', tone: p.c, note: 'Try it now!' }));
    g.hud.prompt('Tap to jump!', undefined, true); g.play('snore'); await g.wait(1.3);
    shake = 1; g.play('growl'); g.play('crash', { vol: 0.35 }); w.shake(0.25); for (const r of rs) { r.u.face = -1; r.u.punch(0.3); } await g.wait(0.75); shake = 1.2; g.play('growl', { rate: 0.8 }); g.play('gasp');
    await g.countdown('RUN!');
    phase = 'run'; for (const r of rs) r.u.face = 1; nextX = 7 + 7.2 * 2.6; g.play('crash'); g.play('gallop', { vol: 0.6 }); w.shake(0.5); w.bits.burst('paper', -2, 4, depth / 2 + 1, 40, { colours: ['#b5763f', '#a5682f', '#6d4320'], speed: 9, up: 8, dx: 0.6, floor: 0.05 }); say('bull.go'); g.later(5, () => g.hud.prompt(null));
    await g.loop(() => alive().length <= 1 || runT > 50);

    // ================================================================ the china shop
    const last = alive().sort((a, b) => b.gap - a.gap), champ = last[0]!;
    g.hud.prompt(null); phase = 'shop'; for (const o of obs) if (o.smash < 0 && o.x > nose + front + 1) { o.smash = 9; o.o.visible = false; } for (const q of tosses) q.x1 = q.x0;
    shop = new China(depth); shopX = nose + Math.max(27, front + 20) + shop.W / 2; w.add(shop.g, shopX, 0, 0); g.sound.hurry(1); g.play('gallop'); g.rest('Look at the TV!');
    // survivors run straight through and out of the far side
    const goal = (i: number) => shopX + shop!.W / 2 + 2.6 + i * 1.7;
    for (const r of last) { r.st = 'run'; r.gap = Math.max(r.gap, 4.5); r.safe = Infinity; }
    // whatever is still in the road gets flattened on the way
    g.during(() => { for (const o of obs) if (o.smash < 0 && nose > o.x - 0.6) { o.smash = 0; o.vy = 12; g.play('crash', { vol: 0.3 }); } if (V <= 0) return true; w.chase(frame(nose, 1), 40); return nose > shopX - 13; });
    await g.loop(() => nose > shopX - 13);
    const shot = { x: shopX + 1.6, y: 9, z: 34, lx: shopX + 1.6, ly: 5.4, lz: 0 }; w.look(shot, 0.9); say('bull.shop', undefined, 1);
    const runners = last.map((r, i) => ({ r, to: goal(i) })); for (const q of runners) q.r.st = 'script';
    g.during(dt => { for (const { r, to } of runners) { const u = r.u; if (u.x < to) { u.x = Math.min(to, u.x + 11 * dt); u.mood = 'run'; u.vx = 7; u.y = Math.max(0, u.y - 9 * dt); u.spin = 0; } else if (u.mood === 'run') { u.vx = 0; u.mood = 'brace'; u.face = -1; } } return phase !== 'shop'; });
    await g.loop(() => nose > shopX - 4.4);
    g.sound.dip(0.02, 0.1); g.play('squeak', { rate: 0.5 }); g.play('creak'); brake = 30; await g.loop(() => V <= 0.05); V = 0; brake = 0; bull.mood = 'brace'; for (const r of riders()) if (r.st === 'ride') r.u.mood = 'freeze'; w.bits.burst('puff', nose, 0.3, ZB() + 0.6, 12, { speed: 4 });
    shop.wobble = 0.5; g.fx(g.players, { m: 'Shhh!', ms: 1300 }); await g.wait(1.15);
    // tiptoe
    w.look({ ...shot, z: 30, ly: 4.8 }, 2.2);
    for (let i = 0; i < 3; i++) { g.play('creak', { vol: 0.35, rate: 1.2 + i * 0.12 }); const a = nose; bull.mood = 'run'; await g.loop((_, t) => { const k = clamp(t / 0.34); nose = a + 0.75 * k; bull.spin = Math.sin(k * Math.PI) * 0.06; return k >= 1; }); bull.mood = 'freeze'; shop.wobble = 0.8 - i * 0.2; await g.wait(0.3); }
    shop.wobble = 0; await g.wait(0.5);
    // one single cup
    const cup = shop.cup, cx = cup.position.x; g.play('squeak', { vol: 0.3 }); await g.loop((_, t) => { cup.rotation.z = Math.sin(t * 16) * 0.12 * t; return t > 0.75; });
    await g.loop((_, t) => { cup.position.set(cx + 0.9 * t, 2.75 + 1.5 * t - 11 * t * t, cup.position.z); cup.rotation.z = -t * 5; return cup.position.y < 0.2; });
    cup.visible = false; g.play('ding', { rate: 1.7, vol: 0.9 }); w.bits.burst('paper', shopX + cup.position.x, 0.3, cup.position.z, 7, { colours: ['#ff8fb4'], speed: 3, up: 4, floor: 0.12 }); await g.wait(0.95);
    // everything else
    shop.smash(g.rng, nose - shopX - 3); g.sound.dip(1, 0.1); g.play('crash'); g.play('bang'); g.play('crash', { delay: 0.18, rate: 1.3 }); g.play('crash', { delay: 0.42, rate: 0.8 }); g.play('cymbal', { delay: 0.6 }); bull.mood = 'flail'; g.hit({ x: nose - 3, y: 3, z: 0, tall: 2 }, 3); g.fx(g.players, { m: 'CRASH!', f: '#ffffff', v: [200, 60, 120], ms: 900 });
    for (let i = 0; i < 5; i++) w.bits.burst('paper', shopX - 7 + i * 3.4, 3 + (i % 3) * 2, 0, 16, { colours: ['#ffffff', '#2f56d8', '#ffe08a', '#e8f0ff'], speed: 8, up: 7, floor: 0.12 });
    for (const r of riders()) { r.u.visible = true; if (r.st !== 'ride') r.u.place(bull.x, 7, 0); r.st = 'free'; r.vx = g.rng.range(-6, 6); r.vy = g.rng.range(6, 13); r.vz = g.rng.range(1.5, 6); r.spin = g.rng.range(-9, 9); r.u.mood = 'flail'; }
    const L = shop.lamp, ly = L.position.y, lx = L.position.x; let lit = false; g.during((_, t) => { const hx = nose - shopX - 2.3, hy = BIG * bull.tall / BIG * 0.86, k = clamp((t - 0.5) / 0.4); L.position.set(lerp(lx, hx, k), lerp(ly, hy, k * k), lerp(0, ZB() + 0.2, k)); if (k >= 1 && !lit) { lit = true; g.play('bell'); bull.punch(-0.4); bull.mood = 'dizzy'; } return lit; });
    for (const { r } of runners) { r.u.mood = 'flail'; r.u.punch(0.4); }
    await g.wait(1.5); say('bull.crash', undefined, 0); await g.wait(0.9);

    // ================================================================ the winner
    const u = champ.u, side = Math.max(...runners.map(q => q.to)); [reg, dot].forEach((v, i) => { v.visible = true; v.spin = 0; v.face = -1; v.mood = 'dizzy'; v.place(side + 2 + i * 1.7, 0, -0.6); });
    for (const { r } of runners) r.u.mood = 'cheer'; w.look({ x: u.x + 0.9, y: 3, z: u.z + 9.6, lx: u.x + 0.5, ly: 1.5 * sc, lz: u.z }, 0.7); await g.wait(0.45);
    u.mood = 'cheer'; u.punch(0.4); w.tag(u, champ.p.name, { c: champ.p.c, size: 1.5 }); w.bits.confetti(u.x, 8, u.z + 1, 12); w.bits.burst('star', u.x, 2, u.z + 0.4, 14, { colours: [champ.p.c, '#ffffff', '#ffc61a'], speed: 7 }); g.play('win'); g.play('cheer'); await g.wait(2);

    // ---- the verdict
    const order = g.rank(p => { const r = of.get(p)!; return r.out ? r.out : 1000 + r.gap; });
    const lost = rs.filter(r => r !== champ), first = lost.find(r => r.out === 1) ?? lost[0]!;
    const early = rs.filter(r => r.outAt).sort((a, b) => a.outAt - b.outAt)[0]; // the first to leave the ground
    const disaster = (r: Runner) => r.clips * 1.1 + (r === early ? 3 : 0) + (r.words.includes('the judges') ? 2.2 : 0) + (most(r.words)[1] > 2 ? 1.5 : 0), w1 = lost.reduce((a, b) => (disaster(b) > disaster(a) ? b : a), first), [thingy, times] = most(w1.words);
    const secs = plural(Math.max(1, Math.round(w1.outAt)), 'second'), why = w1 === early ? g.rng.pick([`Airborne after ${secs}. Visible from space.`, `Lasted ${secs}. Then left the village.`, `First over the rooftops, after ${secs}`]) : times > 2 ? `Tripped over ${thingy}. ${times === 3 ? 'Three' : times === 4 ? 'Four' : 'Many'} times.` : w1.words.includes('the judges') ? 'Tripped over both judges on their own sofa' : w1.clips > 1 ? `Fell over ${w1.clips} things that were not moving` : 'Joined the bull and seemed quite pleased';
    g.finish({ order, best: champ.clips === 0 ? `Jumped ${plural(champ.total, 'thing')} and never touched one` : champ.clips > 4 ? `Fell over ${champ.clips} times and still outran a bull` : g.rng.chance(0.6) ? `Jumped ${plural(champ.total, 'thing')} and annoyed one bull` : 'Outran half a tonne of furious beef', worst: { p: w1.p, why } });
  },
};
function most(words: string[]): [string, number] { let b = '', m = 0; for (const x of words) { const c = words.filter(y => y === x).length; if (c > m) { m = c; b = x; } } return [b, m]; }
/** The travelling shot: the whole bull on the left, plenty of road on the right, and more of it the faster they go. */
function frame(nose: number, wide = 0) { const k = lerp(0.9, 1, wide), x = nose + 6.6 - (1 - k) * 13; return { x, y: (9.6 + depth * 0.3) * k, z: 28.4 * k, lx: x, ly: (4.7 - (depth - 3) * 0.24) * k, lz: 0 }; }
export default bull_;
