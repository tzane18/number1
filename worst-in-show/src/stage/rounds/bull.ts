import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { clamp, damp, lerp, plural, Rng } from '../../shared/rng';
import type { Game, Round } from '../game';
import { isHouse, type Player } from '../players';
import { FONT, letter, poster, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { barrel, BULL, cake, CALF, China, hen, stock, street, thing, WARES, type Kind, type Thing } from './_bull-set';

/**
 * The Bull Run. Everybody runs, a tap jumps, a second tap in the air flutters. Clip something and you lose
 * ground; lose it all and the bull sends you over the horizon. You come back down on top of the bull,
 * where the same thumb throws chickens at your relatives. It all ends, naturally, in a china shop, where
 * for once nobody may touch anything, and somebody always does.
 *
 * Jumps are worked out from the time of the tap, not simulated, so a tap that arrives late can still be
 * honoured: if it would have cleared the thing you just hit, you never hit it.
 */
type State = 'run' | 'tumble' | 'fly' | 'away' | 'drop' | 'ride' | 'free' | 'script';
interface Runner {
  p: Player; u: Puppet; z: number; ox: number; /** metres in front of the horns */ gap: number; /** the same, as shown */ dis: number; st: State; t: number;
  /** take off and flutter, show time in ms */ j0: number; j1: number; next: number; /** the jump before: take off, whether it had its flutter, landing, and what landing for nothing cost */ last: { j0: number; used: boolean; at: number; fee: number };
  clips: number; words: string[]; solo: number; safe: number; /** what a late tap can still undo */ undo: { at: number; ob: Ob; gap: number; dis: number; lost: number; j0: number; j1: number; run: number; off: boolean } | null;
  /** tosses left before they join the bull: small families bounce once */ lives: number; total: number;
  /** 0 while running, then the order they were caught in */ out: number; outAt: number; cleared: number; seat: number; hop: number; load: number; hits: number; paid: number; fx: number; fy: number; fz: number; spin: number; vx: number; vy: number; vz: number; shown: number; shownAt: number;
  /** where they stood in the line up, clean jumps in a row now and at best, how low they passed over the last thing, when their name was last up */ wide: number; run: number; bestRun: number; low: number; named: number;
}
interface Ob extends Thing { x: number; id: number; by: Runner | null; seen: Set<Runner>; hits: number; smash: number; vy: number; crew: boolean; /** some things come to meet you */ v: number; /** where it will be when it matters */ ax: number }
interface Toss { o: THREE.Object3D; kind: Kind; by: Runner; x0: number; y0: number; x1: number; t: number; real: boolean }

let lane: number[] = [], bull: Puppet, depth = 4, sc = 1.2, gate: THREE.Mesh, reg: Puppet, dot: Puppet, calf: Puppet | null = null, pool: THREE.SpotLight | null = null, glow: THREE.PointLight | null = null;
/** something that has not been on tonight, so that the next visit is different */
function fresh<T>(g: Game, from: T[], used: string[], id: (t: T) => string): T { let l = from.filter(t => !used.includes(id(t))); if (!l.length) { used.length = 0; l = from; } const t = used.length ? g.rng.pick(l) : l[0]!; used.push(id(t)); return t; }
const BIG = 5, ZB = () => -depth / 2 - 0.35;
/** how high a jump goes at size 1, and how far ahead anybody can get */
const PEAK = 2.35, MAXGAP = 5.2;

const bull_: Round = {
  id: 'bull', name: 'The Bull Run', how: 'Tap to jump. Something is chasing you.', mood: 'chaos', thumb: 'btn', min: 2, max: 40, secs: 65, music: 'chaos2', light: 'day',
  editions: [
    { id: 'night', name: 'The Night Run', note: 'Lanterns only. The bull is two eyes.' },
    { id: 'calf', name: 'Two Bulls', note: 'There is a small one too. It is faster.' },
    { id: 'hill', name: 'The Downhill', note: 'Everything rolls. Everything.' },
  ],
  lines: {
    'bull.title': [{ w: 'R', t: 'A gentle jog through the village. And a bull.' }, { w: 'R', t: 'The bull has trained for months. You have not.' }, { w: 'D', t: 'Who left that gate open? Was it me?' }, { w: 'R', t: 'The village has asked us not to do this.' }],
    'bull.go': [{ w: 'R', t: 'Run. Run like your lunch depends on it.' }, { w: 'D', t: 'Oh, he looks so cross! Run!' }, { w: 'R', t: 'Remember your training. Oh. You have none.' }],
    'bull.trip': [{ w: 'R', t: 'Beaten by an object that was standing still.' }, { w: 'R', t: 'Face first, {p}. Very traditional.' }, { w: 'D', t: 'I felt that in my teeth!' }, { w: 'R', t: 'The knees come up, {p}. Up.' }, { w: 'D', t: 'Walk it off! No! Do not walk!' }],
    'bull.toss': [{ w: 'R', t: 'We have lost {p}. Upwards.' }, { w: 'R', t: '{p} has left the parish.' }, { w: 'D', t: 'Wave as you go by, honey!' }, { w: 'R', t: 'A beautiful arc from {p}.' }, { w: 'D', t: 'Make a wish, everybody!' }, { w: 'R', t: 'Somebody telephone the next village about {p}.' }],
    'bull.back': [{ w: 'R', t: 'The sky has returned {p}.' }, { w: 'D', t: 'What goes up! Hello again, sweetheart!' }],
    'bull.throw': [{ w: 'D', t: 'Who is throwing chickens?' }, { w: 'R', t: 'I see the bull now has staff.' }],
    'bull.sofa': [{ w: 'R', t: 'That is my sofa. I am on that sofa.' }, { w: 'R', t: 'We are perfectly safe here, Dot.' }, { w: 'D', t: 'Reginald, why did we sit in the road?' }],
    'bull.glass': [{ w: 'R', t: 'Careful, Dot. This window cost a fortune.' }, { w: 'D', t: 'Left a bit, Reginald! Your other left!' }],
    'bull.tub': [{ w: 'R', t: 'May a judge not bathe in peace?' }, { w: 'D', t: 'Pass the soap, Reginald. Slowly.' }],
    'bull.last': [{ w: 'R', t: 'And then there was {p}.' }, { w: 'D', t: 'One left! Everybody else is hat decoration!' }],
    'bull.shop': [{ w: 'R', t: 'Oh no. Not in there.' }, { w: 'R', t: 'Hush. He is reading the price tags.' }, { w: 'D', t: 'Easy, big fella. Easy.' }],
    'bull.sneeze': [{ w: 'R', t: 'Bless you, {p}.' }, { w: 'R', t: 'We had one rule, {p}.' }, { w: 'D', t: 'Somebody get that nose a tissue!' }],
    'bull.crash': [{ w: 'R', t: 'He was doing so well.' }, { w: 'D', t: 'I think he missed one!' }, { w: 'R', t: 'We shall be sending somebody the bill.' }],
  },

  set(g) {
    const n = g.players.length, w = g.world; depth = clamp(1.5 + n * 0.42, 3, 7.6); sc = n > 20 ? 1.2 : n > 12 ? 1.34 : n > 7 ? 1.5 : n > 4 ? 1.62 : 1.74; const night = g.edition === 'night'; calf = null; pool = glow = null;
    if (night) darken(w); street(w, depth, night, g.edition === 'hill' ? 3 : 0); stock(g);
    bull = w.extra(BULL, '#e5342b', 512); bull.legLen = 0.4; bull.scale = BIG; bull.place(-BIG * bull.w * 0.5, 0, ZB()); bull.mood = 'brace'; if (night) bull.flashColour.set('#04071a');
    reg = w.extra(REGINALD, '#24305e'); dot = w.extra(DOT, '#f56fae'); for (const u of [reg, dot]) { u.visible = false; u.scale = sc * 1.05; }
    if (g.edition === 'calf') { calf = w.extra(CALF, '#1fa7c9', 384); calf.legLen = 0.5; calf.scale = 2.3; calf.visible = false; calf.place(0, 0, -40); }
    // the village rolls down to the right, and so does everything in it
    if (g.edition === 'hill') w.every(() => w.cam.rotateZ(0.115));
    gate = poster(8.4, 8.2, (c, W, H) => { for (let i = 0; i < 7; i++) { c.fillStyle = i % 2 ? '#b5763f' : '#a5682f'; c.fillRect((i * W) / 7, 0, W / 7 + 1, H); c.fillStyle = 'rgba(40,20,10,.5)'; c.fillRect((i * W) / 7, 0, 5, H); } c.strokeStyle = '#6d4320'; c.lineWidth = 46; c.strokeRect(20, 20, W - 40, H - 40); c.fillStyle = TINT.paper; c.fillRect(W * 0.13, H * 0.2, W * 0.74, H * 0.42); c.strokeStyle = TINT.red; c.lineWidth = 14; c.strokeRect(W * 0.13, H * 0.2, W * 0.74, H * 0.42); letter(c, 'BULL', W / 2, H * 0.35, W * 0.62, H * 0.24, { font: FONT.show, colour: TINT.red, weight: 400 }); letter(c, 'please do not wake', W / 2, H * 0.53, W * 0.62, H * 0.075); }, { px: 60, depth: 0.3 });
    w.add(gate, -4.3, 0, depth / 2 + 0.9);
    // everybody is already in the street when the curtain opens
    lane = g.rng.shuffle(g.players.map((_, i) => i)); g.players.forEach((p, i) => { const u = w.puppet(p), q = lineUp(lane[i]!, n); u.scale = sc; u.place(3.4 + q.along, 0, q.z); u.face = 1; });
    w.look({ ...frame(-3), fov: 30 }, 0); w.spread(19);
  },

  async play(g) {
    const w = g.world, n = g.players.length, seen = g.memo('bull.seen', () => ({ crew: [] as string[], ware: [] as string[] }));
    // how hard it is: metres per second at the start and at the end, room between two things, seconds a jump lasts, how much of a thing is really in the way, what a stumble costs
    const [slow, fast] = g.tough<Pair>([6.4, 8.1], [7.2, 9.3], [7.8, 10.3]), space = g.tough(1.22, 1, 0.85), air = g.tough(0.92, 0.8, 0.74), [high, broad] = g.tough<Pair>([0.58, 0.68], [0.72, 0.85], [0.86, 0.96]), cost = g.tough(0.65, 1, 1.35);
    // how long it lasts: whatever grows during the run grows along `far`, which is always about 40 at the end
    const pace = g.span(n > 4 && n < 8 ? 0.56 : 0.5, 1, 1.8), far = () => runT / pace;
    const G = (8 * PEAK * sc) / air ** 2, V0 = (4 * PEAK * sc) / air;
    let sim = g.now * 1000, nose = 0, V = 0, phase: 'gate' | 'run' | 'shop' = 'gate', runT = 0, outs = 0, nextX = 0, made = 0, tossed = 0, sofaDone = false, lastSaid = 0, lastTrip = 0, lastToss = 0, tossAt = -9, front = 0, camX = 0, stompAt = 0, brake = 0, line = 1, grow = 1, close = 0, focus: Runner | null = null, clean = 0, glare = 0.92, beam = 7.4, beamTo = 7.4, lampOn = false, calfAt = g.span(6.5, 13, 16), calfGo = -1, calfOb: Ob | null = null, calfDue = false, shop: China | null = null, shopX = 0, saidThrow = false, saidTwo = false, hurry = 1;
    const obs: Ob[] = [], tosses: Toss[] = [], ed = g.edition, night = ed === 'night', roll = ed === 'hill' ? 1.6 : 0;

    /** where somebody runs: their place in the bunch counts for less and less as the horns come closer */
    const at = (r: Runner) => r.dis + r.ox * clamp(r.dis / 5) + r.wide * line;
    // ---- everybody gets a lane into the depth of the street; neighbours start staggered so nobody hides
    /** house contestants run too, but the bull finds them delicious: the last two ought to have somebody in the room */
    const guest = (p: Player) => g.extra(p);
    const rs: Runner[] = g.players.map((p, i) => {
      const k = lane[i]!, u = w.puppet(p), { z, along } = lineUp(k, n), rows = n > 20 ? 7 : n > 8 ? 5 : 3;
      const r: Runner = { p, u, z, ox: n > 5 ? (((k * 2) % rows) / (rows - 1)) * (n > 20 ? 4.9 : n > 8 ? 3.9 : 3) : ((k * 2) % 3) * 0.9, gap: 4.4, dis: 4.4, st: 'run', t: 0, j0: 0, j1: 0, next: 0, last: { j0: 0, used: true, at: 0, fee: 0 }, clips: 0, words: [], solo: 0, safe: 0, undo: null, lives: guest(p) ? 1 : 1 + +(n <= g.span(4, 7, 12)) + +(n <= g.span(0, 0, 4)), total: 0, out: 0, outAt: 0, cleared: 0, seat: 0, hop: 0, load: 0, hits: 0, paid: 0, fx: 0, fy: 0, fz: 0, spin: 0, vx: 0, vy: 0, vz: 0, shown: -1, shownAt: 0, wide: 0, run: 0, bestRun: 0, low: 9, named: 0 }; r.wide = -1 + along - r.ox * 0.88;
      u.scale = sc; u.place(at(r), 0, z); u.face = 1; return r;
    });
    const pack = rs.reduce((q, r) => q + r.lives, 0), of = new Map(rs.map(r => [r.p, r])), alive = () => rs.filter(r => !r.out), riders = () => rs.filter(r => r.out);
    for (const r of rs) w.tag(r.u, r.p.name, n <= 6 ? { c: r.p.c } : { c: r.p.c, secs: n > 14 ? 6.5 : 8, size: n > 20 ? 0.72 : n > 14 ? 0.8 : 0.9 }); // names come back for good when few are left
    const say = (k: string, p?: Player, gapS = 4.5) => { if (g.now - lastSaid < gapS) return; lastSaid = g.now; void g.say(k, { p }).catch(() => {}); };

    // ---- jumping, as pure arithmetic
    const FLOAT = 0.6 * G;
    const height = (j0: number, j1: number, t: number, drag: number): number => {
      if (!j0 || t <= j0) return 0; const a = (t - j0) / 1000, y = (s: number) => V0 * s - (G / 2) * s * s;
      if (!j1 || t <= j1) return y(a); const b = (t - j1) / 1000; return y((j1 - j0) / 1000) + 5.4 * Math.sqrt(sc) * drag * b - (FLOAT / 2) * b * b;
    };
    const yOf = (r: Runner, t = sim) => height(r.j0, r.j1, t, r.p.body.drag);
    const leap = (r: Runner, t: number) => {
      // in a crowd, your own thumb is what puts your name up
      if (n > 12 && !r.p.bot?.npc && g.now - r.named > 3.5 && rs.filter(q => g.now - q.named < 0.8).length < 7) { r.named = g.now; w.tag(r.u, r.p.name, { c: r.p.c, secs: 0.95, size: 0.85 }); }
      r.j0 = t; r.j1 = 0; r.next = 0; r.cleared = 0; r.u.punch(0.4); g.play('jump', { vol: n > 12 ? 0.16 : 0.32, pan: r.u.x > camX ? 0.3 : -0.1, rate: 0.9 + (r.p.slot % 7) * 0.06 }); w.bits.burst('puff', r.u.x - 0.3, 0.15, r.z + 0.1, 2, { speed: 1.4, size: 0.3 }); };
    /** how high somebody has to be over a thing, how wide it is for them, and what a mistake costs them */
    const need = (r: Runner, o: Ob) => o.h * sc * high * g.kind(r.p, 1, 0.75), reach = (r: Runner, o: Ob) => o.w * sc * broad * g.kind(r.p, 1, 0.75) + 0.1, price = (r: Runner) => cost * g.kind(r.p, 1, 0.66);
    /** over it. The better the jump, the more ground it wins */
    const over = (r: Runner, o: Ob) => {
      o.seen.add(r); r.cleared++; r.total++; r.run++; r.bestRun = Math.max(r.bestRun, r.run); const good = clamp((r.low / (PEAK * sc) - 0.36) / 0.4); r.low = 9; r.gap = Math.min(MAXGAP, r.gap + lerp(...REWARD, good));
      if (r.run % 8 === 0) { if (r.run > clean && alive().length < 13) { clean = r.run; w.tag(r.u, `${r.p.name}: ${r.run} in a row!`, { c: r.p.c, secs: 1.6, size: 1.1 }); g.later(1.7, () => { if (!r.out && alive().length <= 6) w.tag(r.u, r.p.name, { c: r.p.c }); }); g.play('chime', { vol: 0.5, rate: 1 + r.run * 0.02 }); } g.fx(r.p, { m: `${r.run} IN A ROW!`, f: '#23994a', v: [30, 30, 30], ms: 800 }); }
    };
    const tap = (r: Runner, t: number) => {
      // a late tap that would have cleared it did clear it, and is worth just as much. (Robots have no phone, so nothing of theirs is late: they only get their ground back)
      const U = r.undo;
      if (r.st === 'tumble' && U && t < U.at && sim - U.at < 520) {
        const inAir = U.j0 && height(U.j0, U.j1, t, r.p.body.drag) > 0, a = inAir ? U.j0 : t, b = inAir ? U.j1 || t : 0, out = U.at + (2000 * reach(r, U.ob)) / Math.max(2, V - U.ob.v), real = !r.p.bot, up = Math.min(height(a, b, U.at, r.p.body.drag), real ? height(a, b, out, r.p.body.drag) : 99);
        if (up > need(r, U.ob)) { r.j0 = a; r.j1 = b; r.st = 'run'; if (real) { r.gap += U.lost; r.dis = U.dis + r.gap - U.gap; } else r.gap = U.gap; U.off = true; r.clips--; r.words.pop(); r.run = U.run; U.ob.hits--; r.undo = null; r.safe = sim + 350; r.u.spin = 0; g.fx(r.p, { m: 'PHEW!', f: '#23994a', ms: 500 }); if (real) { r.low = up; over(r, U.ob); } return; }
      }
      if (r.st !== 'run') { r.hop = 1; return; }
      // a flutter that comes in after the landing still belongs to the jump before
      const L = r.last; if (!r.p.bot && !r.j0 && !L.used && t < L.at && t > L.j0) { r.j0 = L.j0; r.gap += L.fee; }
      const y = yOf(r, t); if (!r.j0 || y <= 0) { leap(r, t); return; }
      if (!r.j1) { r.j1 = Math.max(t, r.j0 + 60); r.u.punch(0.3); g.play('whoosh', { vol: n > 12 ? 0.08 : 0.2, rate: 1.6 }); w.bits.burst('feather', r.u.x, r.u.y + 1.2 * sc, r.z + 0.1, 4, { colours: ['#ffffff', r.p.c], speed: 2, size: 0.26 }); }
      else r.next = t;
    };
    g.onInput = (p, i) => {
      const r = of.get(p); if (!r || typeof i.n !== 'number') return; const k = Math.min(12, p.taps); p.taps = 0; const t = i.t ?? sim;
      if (quiet) { if (k > 0) touch(r); return; }
      if (r.st === 'free') { if (r.u.y <= 0.05) { r.vy = 7.5; r.vx = g.rng.range(-1.5, 1.5); r.u.punch(0.3); } return; }
      if (phase === 'shop') { if (r.u.y <= 0.05) r.u.punch(0.35); return; }
      if (r.out) { r.hop = 1; r.load = Math.min(1, r.load + k / (7 + riders().length * 0.8)); return; }
      if (k > 0) tap(r, t);
    };

    // ---- the one minute of the evening when nobody may touch their phone
    let quiet = false, open = false, quietAt = 0, squeaked = 0, culprit: Runner | null = null;
    const touch = (r: Runner) => {
      if (culprit || g.now - quietAt < 0.7) return; // thumbs that were still throwing chickens
      if (open && g.people.includes(r.p)) { culprit = r; return; }
      if (g.now - squeaked < 0.45) return; squeaked = g.now; shop!.wobble = Math.max(shop!.wobble, 0.9); r.u.punch(-0.25); w.tag(r.u, `Shhh, ${r.p.name}!`, { c: r.p.c, secs: 0.9, size: 1.1 }); g.play('squeak', { vol: 0.35, rate: 1.4 }); g.fx(r.p, { m: 'SHHH!', v: [30], ms: 500 });
    };

    // ---- things in the way
    const addOb = (kind: Kind, x: number, by: Runner | null = null): Ob => {
      const t = thing(w, kind, depth, g.rng), o: Ob = { ...t, x, id: ++made, by, seen: new Set(), hits: 0, smash: -1, vy: 0, crew: false, v: kind === 'cheese' || kind === 'roller' || kind === 'piano' ? roll : 0, ax: x };
      if (night) for (const z of [-0.62, 0.62]) { const l = new THREE.Mesh(LAMP, LIT); l.position.set(0, t.h + 0.32, z * depth + (z > 0 ? 0.5 : 0)); t.o.add(l); }
      t.o.scale.set(sc, sc, 1); t.o.position.set(x, 0, 0); w.set.add(t.o); obs.push(o);
      if (by) { o.o.scale.set(sc * 0.2, sc * 0.2, 1); g.during((_, q) => { const k = clamp(q * 5), b = k * (1 + Math.sin(k * Math.PI) * 0.45); o.o.scale.set(sc * b, sc * b, 1); return k >= 1; }); }
      return o;
    };
    // during the replay everything stands where it stood
    let blame = false, rewound = false;
    w.every(act => { for (const o of obs) { if (w.replaying) { o.o.position.set(o.x, 0, 0); o.o.rotation.z = 0; o.o.visible = true; } else o.o.visible = Math.abs(o.x - w.shot.x) < 32 && o.smash < 1.3; } if (w.replaying) { gate.visible = false; if (shop) { shop.g.visible = blame; if (blame) { if (!rewound) { rewound = true; shop.restore(); for (const h of shop.hat) h.visible = false; } if (!shop.broken && bull.mood === 'flail') shop.smash(new Rng(made), nose - shopX - 3); shop.step(act * 0.45); } } } });
    const every = () => space * (riders().length ? lerp(2.05, n < 8 ? 1.4 : 1.6, clamp(far() / (n < 8 ? 22 : 42))) : lerp(2.0, 1.35, clamp(far() / (n < 8 ? 18 : 42))));
    const crewKind = fresh(g, ['sofa', 'glass', 'tub'] as Kind[], seen.crew, k => k), crewT = g.rng.range(19, 25) * pace;
    // five of what the village owns (or all of it, when there is time), never in the same order. A hedge first, because everybody knows what to do about a hedge
    const kinds: Kind[] = ed === 'hill' ? g.rng.shuffle<Kind>(['cheese', 'roller', 'piano']) : ['hedge', ...g.rng.shuffle((['washing', 'stall', 'bath', 'cheese', 'piano', 'gnome'] as Kind[]).filter(k => crewKind !== 'tub' || k !== 'bath')).slice(0, g.span(4, 4, 6))]; let ki = 0;
    /** when to look at things that come to meet you, or roll away from you: in seconds, not metres */
    const till = (o: Ob, x: number) => (o.x - x) / Math.max(2, V - o.v);
    const spawn = () => {
      while (nextX < nose + 28 && phase === 'run') {
        if (!sofaDone && runT > crewT) {
          sofaDone = true; const o = addOb(crewKind, nextX); o.crew = true; const pane = crewKind === 'glass', D = depth / 2;
          [reg, dot].forEach((u, i) => { u.visible = true; u.face = -1; u.spin = 0; if (pane) { u.mood = 'brace'; u.place(nextX + 0.35, 0, i ? -D - 1 : D + 1); } else { u.mood = 'sit'; u.place(nextX + (i ? -0.6 : 0.2) * sc * (crewKind === 'tub' ? 0.5 : 1), (crewKind === 'tub' ? 0.7 : i ? 1.55 : 0.72) * sc, (i ? -0.2 : 0.28) * depth + 0.3); } });
          w.tag(reg, 'Sir Reginald', { secs: 3 }); w.tag(dot, 'Dot', { secs: 3 }); lastSaid = 0; say('bull.' + crewKind); nextX += Math.max(V, 7) * 2.3; continue;
        }
        if (calfDue && calfGo < 0) { // leave a space, and let the calf arrive in it from the wrong direction
          calfDue = false; const X = nextX + V * 0.15, v = -4.5, o = addOb('calf', X, null); o.ax = X; o.v = v; o.x = X - (v * (X - nose - 4.4)) / V; calfOb = o; nextX += Math.max(V, 7) * every() * 1.12; continue;
        }
        addOb(kinds[ki % kinds.length]!, nextX); ki += ki < kinds.length ? 1 : g.rng.int(1, 3); nextX += Math.max(V, 7) * every() * g.rng.range(0.94, 1.12) * (1 - roll / 8.4);
      }
    };

    // ---- throwing things off the back of a bull
    const proto = (k: Kind) => (k === 'barrel' ? barrel() : k === 'cake' ? cake() : hen(w)); let tk = g.rng.int(0, 2), lastThrow = 0;
    const lob = (r: Runner) => {
      const kind = (['chicken', 'barrel', 'cake'] as const)[tk++ % 3]!; r.load = 0; lastThrow = g.now; r.hop = 2; bull.punch(0.12); w.tag(r.u, r.p.name, { c: r.p.c, secs: 1.1, size: 0.9 });
      const o = proto(kind); w.set.add(o); o.scale.setScalar(sc * 1.25); let x1 = nose + front + V * 1.95, ok = false;
      for (let q = 0; q < 14 && !ok; q++, x1 += V * 0.1) ok = x1 < nose + 21 + V * 0.9 && obs.every(b => b.smash >= 0 || Math.abs((b.v ? b.ax : b.x) - x1) > V * space * (b.v ? 1.15 : 0.94)) && tosses.every(b => !b.real || Math.abs(b.x1 - x1) > V * space * 0.94);
      if (ok && nextX - x1 < V * space * 0.94 && nextX > x1 - V * space * 0.94) nextX = x1 + V * space * 0.98;
      tosses.push({ o, kind, by: r, x0: r.u.x, y0: r.u.y + 1, x1: ok ? x1 : nose + front + V * 2.2, t: 0, real: ok });
      g.play(kind === 'chicken' ? 'squeak' : 'whoosh', { vol: 0.5, rate: kind === 'chicken' ? 0.7 : 1 }); if (!saidThrow) { saidThrow = true; say('bull.throw', undefined, 2.5); }
    };

    // ---- the bad things that happen to people
    const clip = (r: Runner, o: Ob, soft: number) => {
      const U = r.undo = { at: sim, ob: o, gap: r.gap, dis: r.dis, lost: 0, j0: r.j0, j1: r.j1, run: r.run, off: false }; r.run = 0; r.st = 'tumble'; r.t = 0; r.fy = Math.max(0, yOf(r)); r.j0 = r.j1 = 0; r.next = 0; r.clips++; r.words.push(o.word); o.hits++;
      const loss = 1.5 * price(r) * clamp(0.4 + soft * 0.6, 0.45, 1.5) * (2 - r.p.body.grip); r.gap = Math.max(soft < 0.8 ? Math.min(r.gap, 0.9) : -1, r.gap - loss); U.lost = U.gap - r.gap;
      r.u.punch(-0.35); r.u.jolt(0.5); g.play(o.kind === 'chicken' ? 'squeak' : o.kind === 'cake' ? 'splat' : o.kind === 'bath' ? 'splash' : 'thud', { vol: n > 12 ? 0.35 : 0.65 }); w.bits.burst(o.bit, o.x, 1.1 * sc, r.z + 0.2, n > 14 ? 5 : 10, { colours: o.cols, speed: 4, floor: 0.05 }); w.shake(n > 12 ? 0.05 : 0.12);
      g.fx(r.p, { m: 'BONK!', sub: o.by ? `${o.by.p.name} threw ${o.word}` : `That was ${o.word}`, v: [70, 30, 50], s: 'hurt', ms: 800 });
      const by = o.by, pay = () => { if (!by || U.off) return; by.hits++; if (o.hits === 1) { if (by.paid < 4) { by.paid++; g.bonus(by.p, 40, `You got ${r.p.name}!`); } else g.fx(by.p, { m: 'GOT ONE!', sub: r.p.name, ms: 800 }); } };
      if (r.p.bot) pay(); else g.later(0.55, pay); // not before it is certain that they were hit
      if (o.crew) g.moment(r.p, 1); if (alive().length > 6) w.tag(r.u, r.p.name, { c: r.p.c, secs: 1.4, size: 0.9 });
      if (!o.v && g.now - lastTrip > 7) { /* the lines are about things that stand still */ lastTrip = g.now; say('bull.trip', r.p); }
    };
    const toss = (r: Runner) => {
      const again = --r.lives > 0; if (!again) { r.out = ++outs; r.seat = outs - 1; } if (!r.outAt) r.outAt = runT;
      r.st = 'fly'; r.t = 0; r.fx = r.u.x - nose; r.fy = r.u.y; r.fz = r.u.z; r.spin = r.u.spin; r.u.mood = 'flail'; r.undo = null; r.j0 = r.j1 = 0; tossed++;
      bull.jolt(0.55); bull.punch(0.25); g.hit({ x: r.u.x, y: 1.5, z: r.u.z, tall: 2 }, 2, r.p.c); g.play('boing'); g.play('whoosh', { delay: 0.1 }); if (tossed < 4 || tossed % 4 === 0) g.play('gasp', { vol: 0.6 }); g.moment(r.p, tossed === 1 ? 3 : 2); w.punch(0.6);
      if (again) g.up(r.p, { note: 'You are flying. Get ready to land!', meter: 0 }); else g.pad(r.p, { k: 'btn', mode: 'tap', label: 'THROW!', sub: 'You ride the bull now. Tap fast!', tone: '#e5342b', meter: 0 });
      g.fx(r.p, { m: 'TOSSED!', sub: again ? (r.lives > 1 ? 'Two more chances!' : 'One more chance!') : 'Over the rooftops', v: [140, 40, 70, 40, 40], s: 'hurt', ms: 1500 }); g.spot(r.p, r.p.name, 1.5);
      if (alive().length === 2 && !saidTwo) { saidTwo = true; say('bull.toss', r.p); g.hud.prompt('Final two!', undefined, true); g.later(2.5, () => g.hud.prompt(null)); } else if (tossed === 1) { lastSaid = 0; say('bull.toss', r.p); } else if (g.now - lastToss > 6) say('bull.toss', r.p); lastToss = g.now;
      if (alive().length === 1) { // the last one down: everything stops to watch
        focus = r; w.slow = 0.3; g.sound.dip(0.04, 0.1); g.play('gasp'); alive()[0]!.safe = Infinity; g.later(1.15, () => { w.slow = 1; g.sound.dip(1, 0.3); focus = null; });
      }
      if (alive().length <= 6) for (const q of alive()) if (q.st === 'run' || q.st === 'tumble') { w.untag(q.u); w.tag(q.u, q.p.name, { c: q.p.c }); }
    };

    // ---- the whole race, every step
    const eyes = night ? [0, 1].map(() => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color: '#ffd23a' })); w.set.add(m); return m; }) : [];
    let cage = 0, shake = 0, off = -3, cam = frame(-3); const fx = new THREE.Vector2();
    g.during(real => {
      const dt = real * w.slow; sim += dt * 1000; const live = alive(), span = nose - BIG * bull.w * 0.5 + 0.3;
      if (phase === 'gate') { shake = Math.max(0, shake - dt); gate.position.x = -4.3 + Math.sin(sim * 0.06) * shake * 0.35; gate.rotation.z = Math.sin(sim * 0.047) * shake * 0.05; }
      else if (gate.visible) { cage += dt; gate.position.x += 7 * dt; gate.position.y += (13 - 26 * cage) * dt; gate.position.z += 5 * dt; gate.rotation.z -= 5 * dt; gate.rotation.x += 3 * dt; if (cage > 1.4) gate.visible = false; }
      if (phase === 'run') {
        runT += dt; V = Math.min(lerp(slow, fast, clamp(far() / 40)), V + 9 * dt); spawn();
        const want = [1, 1.04, 1.08, 1.13][Math.min(3, Math.floor(far() / 13))]!; if (want !== hurry) { hurry = want; g.sound.hurry(hurry); g.play('growl'); w.bits.burst('puff', nose - 0.5, 2.6, ZB() + 0.5, 16, { colours: ['#ffffff', '#ffd9c9'], speed: V, dx: 1.6, spread: 0.4, size: 0.7 }); bull.punch(0.3); w.shake(0.25); g.hud.toast('Faster!', '#d8392f', 1.4); }
      }
      if (phase === 'shop') V = brake ? Math.max(0, V - brake * dt) : V;
      nose += V * dt; if (phase !== 'gate') line = Math.max(0, line - dt / 2.1);
      // the fewer there are, the bigger they get
      if (n > 7) grow = damp(grow, 1 + clamp((n * 0.55 - live.length) / (n * 0.55 - 4)) * (1.68 / sc - 1), 0.8, dt);
      // ---- the small one: past everybody on the pavement, round the block, and back the wrong way with the bunting on
      if (calf) {
        if (phase === 'run' && calfGo < 0 && !calfOb && !calfDue && runT > calfAt) { calfGo = 0; calf.visible = true; calf.face = 1; calf.spin = 0; g.play('gallop', { vol: 0.7, rate: 1.5 }); w.tag(calf, 'The small one', { c: '#1fa7c9', secs: 2.4 }); }
        if (calfGo >= 0) { calfGo += dt; const x = nose - 10 + calfGo * 15; calf.x = x; calf.z = -depth / 2 - 1.5; calf.y = 0.2 + Math.abs(Math.sin(calfGo * 11)) * 0.5; calf.mood = 'run'; calf.vx = 9; if (g.rng.chance(dt * 14)) w.bits.burst('puff', x - 1, 0.4, calf.z + 0.3, 2, { speed: 2, size: 0.5 }); if (calfGo > 2.3) { calfGo = -1; calf.visible = false; calfDue = true; } }
        const o = calfOb; if (o) {
          calf.visible = o.x < nose + 24; calf.face = -1; calf.mood = 'run'; calf.vx = -7; calf.x = o.x + 0.3; calf.z = 0.1; const over = o.smash < 0 && obs.find(q => q !== o && q.smash < 0 && Math.abs(q.x - o.x) < 2.6); calf.y = damp(calf.y, over ? 2.6 : Math.abs(Math.sin(sim * 0.013)) * 0.3, over ? 12 : 9, dt); if (over || o.x > nose + 1) o.o.position.y = calf.y;
          if (o.x < nose + 0.4) { calf.y = 0.6 + Math.sin(clamp((nose + 0.4 - o.x) / 9) * Math.PI) * 8.4; calf.spin = clamp((nose + 0.4 - o.x) / 9) * 6.283; calf.z = 0.8; if (o.smash < 0) { o.smash = 0; o.vy = 13; bull.punch(-0.2); g.play('boing', { vol: 0.7 }); w.bits.burst('petal', o.x, 1.4, 0, 14, { colours: o.cols, speed: 6 }); } }
          if (o.x < nose - 10) { calfOb = null; calf.visible = false; calf.spin = 0; calfAt = runT + g.rng.range(3, 5.5); }
        }
      }
      // how hungry the bull is: he keeps to a timetable, and it is the same for everybody
      const all = pack, plan = all - (all - 1) * clamp((far() - 7) / 33) ** 1.05, hungry = clamp(1 + ((live.reduce((s, r) => s + r.lives, 0) - plan) / Math.max(1.6, n * 0.14)) * 0.55, 0.25, 2.4) * (far() > 40 ? 1.7 + (far() - 40) * 0.35 : 1);
      // whoever trips the most is the one he can smell
      const mean = live.reduce((s, r) => s + r.clips, 0) / Math.max(1, live.length);
      // and with every real person he has caught, the house contestants smell better: somebody in the room should be in the final
      const here = live.filter(r => !guest(r.p)), darling = here.length === 1 && live.length > 1 && g.people.length < n ? here[0]! : null; // the last real person is only ever nearly caught until the house is out
      const lostReal = rs.filter(r => r.out && !guest(r.p)).length / Math.max(1, rs.filter(r => !guest(r.p)).length);
      // ---- the bull
      bull.x = span; if (night) { glare = damp(glare, (runT - tossAt < 0.5 && phase === 'run') || lampOn ? 0 : 0.92, 8, real); bull.flash = glare; eyes.forEach((m, i) => { const e = bull.cut.eyes[i]!, P = bull.toWorld((e.x - 0.5) * bull.w, e.y * bull.h + bull.legLen * 0.86, 0.02, { x: 0, y: 0, z: 0 }); m.position.set(P.x, P.y, P.z); m.scale.setScalar(e.r * bull.h * bull.scale * (1.5 + Math.sin(sim * 0.012) * 0.12) * clamp(glare)); m.visible = glare > 0.2 && !w.replaying; }); if (lampOn) glow!.intensity = damp(glow!.intensity, 2.6, 6, real); beam = damp(beam, beamTo, 4, real); pool!.position.set(nose + beam, 17, 6); pool!.target.position.set(nose + beam + 0.2, 0, 0); } bull.z = ZB(); bull.y = 0; bull.vx = V * 0.8; bull.mood = phase === 'gate' ? 'brace' : V > 0.3 ? 'run' : bull.mood === 'run' ? 'brace' : bull.mood; if (phase !== 'shop') bull.spin = V > 1 ? Math.sin(sim * 0.011) * 0.045 - 0.03 : 0;
      if (V > 2 && sim > stompAt) { stompAt = sim + 2400 / V; w.shake(0.07); w.bits.burst('puff', span + g.rng.range(-1.5, 1), 0.2, ZB() + 0.6, 3, { speed: 2.4, size: 0.55 }); g.play('stamp', { vol: 0.22, rate: 0.7 }); if (g.rng.chance(0.4)) { const q = bull.toWorld(bull.w * 0.33, 0.34 + bull.h * 0.26, 0, { x: 0, y: 0, z: 0 }); w.bits.burst('puff', q.x, q.y, ZB() + 0.4, 6, { colours: ['#ffffff'], speed: V, dx: 1.7, up: 1, spread: 0.2, size: 0.5, life: 0.9 }); } }
      front = Math.max(3, ...live.filter(r => r.st === 'run' || r.st === 'tumble').map(at));
      // ---- obstacles meet the bull
      for (const o of obs) {
        if (o.v) { o.x += o.v * dt; if (o.smash < 0) { o.o.position.x = o.x; if (o.v > 0) o.o.position.y = Math.abs(Math.sin(sim * 0.0052 + o.id)) * 0.16; } for (const q of o.roll) q.rotation.z -= (o.v / 0.62 + 3) * dt; }
        if (o.smash < 0 && nose > o.x - 0.6 && phase === 'run' && o.kind !== 'calf') { o.smash = 0; o.vy = g.rng.range(10, 14); g.play('crash', { vol: 0.42 }); w.shake(0.16); w.bits.burst(o.bit, o.x, 1.2, 0, 16, { colours: o.cols, speed: 8, up: 9, dx: 0.6, size: 0.36, floor: 0.05 }); w.bits.burst('paper', o.x, 1, 0, 8, { colours: ['#d9b27c', '#b98d57'], speed: 7, up: 8, dx: 0.7, floor: 0.05 }); if (o.crew) { for (const u of [reg, dot]) { u.mood = 'flail'; u.vy = u === reg ? 17 : 20; u.vx = V + 3; } g.play('ooh'); g.play('boing'); } }
        if (o.smash >= 0 && o.smash < 1.4) { o.smash += dt; o.vy -= 26 * dt; o.o.position.x += (V + 3) * dt; o.o.position.y += o.vy * dt; o.o.position.z -= 6 * dt; o.o.rotation.z -= 7 * dt; if (o.crew) for (const u of [reg, dot]) { u.x += u.vx * dt; u.y += u.vy * dt; u.vy -= 13 * dt; u.z -= 16 * dt; u.spin += (u === reg ? -7 : 8) * dt; if (o.smash > 1.3) u.visible = false; } }
      }
      // ---- runners
      for (const r of rs) {
        const u = r.u; r.t += dt; if (r.st === 'run' || r.st === 'tumble') u.scale = sc * grow; r.hop = damp(r.hop, 0, 7, dt);
        if (r.st === 'run' || r.st === 'tumble') {
          if (phase === 'run') r.gap = Math.min(MAXGAP, r.gap - ((0.1 + 0.42 * clamp(far() / 45)) / pace) * hungry * clamp(1 + 0.45 * (r.clips - mean), 0.35, 2.4) * (guest(r.p) ? 1.7 + 1.3 * lostReal : 1) * dt);
          r.gap = Math.max(r === darling ? 0.9 : -0.6, r.gap); r.dis = damp(r.dis, r.gap, r.st === 'tumble' ? 3.4 : 2.6, dt); const X = nose + at(r);
          u.x = X; u.z = r.z; u.vx = V ? 2.5 + V * 0.45 : 0; let y = yOf(r);
          if (r.st === 'run') {
            if (r.j0 && sim > r.j0 && y <= 0) { const fee = !r.cleared && phase === 'run' && runT > 2 ? 0.4 * price(r) : 0; r.last = { j0: r.j0, used: !!r.j1, at: sim, fee }; r.j0 = r.j1 = 0; y = 0; u.punch(-0.22); r.gap -= fee; w.bits.burst('puff', X, 0.12, r.z + 0.1, 2, { speed: 1.5, size: 0.28 }); if (r.next && sim - r.next < 190) leap(r, sim); r.next = 0; }
            u.y = Math.max(0, y); u.vy = y > 0 ? (r.j1 && sim > r.j1 ? 2 : V0 - (G * (sim - r.j0)) / 1000) : 0; u.mood = y > 0 ? (r.j1 && sim > r.j1 ? 'flail' : 'air') : V > 0.5 ? 'run' : 'idle'; u.spin = damp(u.spin, 0, 14, dt);
            for (const o of obs) if (o.smash < 0 && !o.seen.has(r)) {
              const d = X - o.x, half = reach(r, o); if (d < -half) continue;
              if (d > half) { over(r, o); continue; }
              r.low = Math.min(r.low, u.y);
              if (sim > r.safe && u.y < need(r, o)) { o.seen.add(r); r.low = 9; clip(r, o, hungry); break; }
            }
            if (r.dis < 1.9 && g.rng.chance(dt * 9)) w.bits.burst('drop', X, 2.1 * sc, r.z + 0.1, 1, { colours: ['#58b9f0'], speed: 2.5, up: 3, size: 0.2 });
          } else {
            const T = 0.78 / r.p.body.grip, k = clamp(r.t / T); u.mood = k < 0.85 ? 'flail' : 'dizzy'; u.spin = -Math.PI * 2 * (r.clips % 3 === 0 ? 2 : 1) * (1 - (1 - k) ** 1.7); u.y = lerp(r.fy, 0, clamp(k * 1.6)) + Math.abs(Math.sin(k * Math.PI * 2)) * 0.75 * (1 - k * 0.6) * sc;
            if (k >= 1) { r.st = 'run'; u.spin = 0; r.safe = sim + 320; r.t = 0; }
          }
        } else if (r.st === 'fly') {
          // up, over the rooftops and gone. Aim at a point high in the picture, however far away it is
          const T = 1.9, k = clamp(r.t / T), S = cam, seat = tossed + r.p.slot, top = Math.tan(-Math.atan2(S.y - S.ly, S.z) + 0.17 + (seat % 3) * 0.018), zz = lerp(r.fz, -66, k ** 3.2), yy = S.y + top * (S.z + 66), fx = r.fx + (6 + (seat % 5) * 2.4) * k * k * 2.2;
          u.x = nose + fx; u.z = zz; u.y = lerp(r.fy, yy, k ** 1.4) + Math.sin(Math.PI * k ** 0.62) * 5.5; u.spin = r.spin - r.t * 9; u.vx = 4; u.vy = 5; u.mood = 'flail';
          if (g.rng.chance(dt * 22)) w.bits.burst('puff', u.x, u.y + 1, u.z, 1, { speed: 0.5, size: 0.5 + k * 1.6 });
          if (k >= 1) { u.vx = 0; w.bits.burst('spark', u.x, u.y, -65, 1, { colours: ['#fff6c9'], speed: 0.01, up: 0, gravity: 0, size: 9, life: 0.9 }); w.bits.burst('star', u.x, u.y, -65, 5, { colours: ['#ffffff', r.p.c], speed: 7, up: 5, size: 2, life: 0.8 }); g.play('chime', { rate: 1.5 }); u.visible = false; w.untag(u); r.st = 'away'; r.t = 0; }
        } else if (r.st === 'away' && !r.out) {
          // small families bounce: back down in front of the bull for one more go
          if (r.t > 0.6) { const q = clamp((r.t - 0.6) / 0.55); if (!u.visible) { u.visible = true; u.place(nose + 4 + r.ox, 16, r.z); w.tag(u, r.p.name, { c: r.p.c }); g.play('slide', { vol: 0.4 }); u.mood = 'flail'; } r.gap = r.dis = 4.6; u.x = nose + at(r); u.z = r.z; u.y = 16 * (1 - q * q); u.vy = -9; u.spin = (1 - q) * 7;
            if (q >= 1) { r.st = 'run'; r.t = 0; u.spin = 0; u.y = 0; r.safe = sim + 1300; u.punch(-0.6); g.play('boing', { vol: 0.6 }); w.shake(0.2); w.bits.burst('puff', u.x, 0.3, r.z + 0.2, 10, { speed: 4 }); g.fx(r.p, { m: 'GO!', sub: r.lives > 1 ? 'Try that again' : 'Last chance', v: [60], ms: 700 }); if (phase === 'run') say('bull.back', r.p, 3); for (const o of obs) if (o.x < u.x) o.seen.add(r); } }
        } else if (r.st === 'away') { if (r.t > 0.7) { r.st = 'drop'; r.t = 0; u.visible = true; u.scale = sc * (n > 16 ? 0.62 : 0.74); u.place(span, 15, ZB()); u.spin = 0; u.mood = 'flail'; w.tag(u, r.p.name, { c: r.p.c, secs: 2.4, size: 0.9 }); g.play('slide', { vol: 0.4 }); } }
        else if (r.st === 'drop' || r.st === 'ride') {
          // the grandstand on the back of the bull: rows of six, five, six, five
          let row = 0, k = r.seat, per = 6; while (k >= per) { k -= per; row++; per = row % 2 ? 5 : 6; } const inRow = Math.min(per, outs - (r.seat - k)), P = bull.toWorld((-0.205 + ((k - (inRow - 1) / 2) / 6) * 0.56) * bull.w, 0.34 + bull.h * 0.7, 0, { x: 0, y: 0, z: 0 });
          const Y = P.y + row * 0.98 * sc * (n > 16 ? 0.72 : 0.86), Z = P.z + 0.28 - row * 0.2 + (k % 2) * 0.08; r.hop = Math.min(2, r.hop);
          if (r.st === 'drop') { const q = clamp(r.t / 0.5); u.x = P.x; u.z = Z; u.y = lerp(15, Y, q * q); u.vy = -9; if (q >= 1) { r.st = 'ride'; u.punch(-0.5); bull.punch(-0.16); g.play('boing', { vol: 0.5 }); w.bits.burst('star', u.x, Y + 0.6, Z + 0.3, 5, { speed: 4 }); } }
          else { u.x = damp(u.x, P.x, 26, dt) + V * dt * 0.9; u.x = P.x; u.y = Y + r.hop * 0.55; u.z = Z + (culprit === r ? 0.9 : 0); u.vx = u.vy = 0; u.face = 1; u.spin = damp(u.spin, bull.spin, 8, dt); if (phase !== 'shop') u.mood = r.hop > 0.25 ? 'cheer' : 'sit'; if (phase === 'run' && r.load >= 1 && g.now - lastThrow > 0.42 && live.length > 1) lob(r); }
        } else if (r.st === 'free') {
          u.x += r.vx * dt; u.y += r.vy * dt; u.z += r.vz * dt; r.vy -= 24 * dt; if (u.y > 0.05) u.spin += r.spin * dt; else { u.y = 0; if (r.vy < -5) { u.punch(-0.4); w.bits.burst('puff', u.x, 0.2, u.z, 3); } r.vy = r.vy < -5 ? -r.vy * 0.3 : 0; r.vx *= 0.86; r.vz *= 0.86; u.spin = damp(u.spin, Math.round(u.spin / 6.283) * 6.283, 9, dt); u.mood = 'dizzy'; } u.vx = r.vx * 0.3;
        }
        // phones: how close is it, or how full is the chicken cannon
        if (sim - r.shownAt > 330) { const v = r.out ? Math.round(r.load * 12) / 12 : Math.round(clamp(r.gap / MAXGAP) * 12) / 12; if (v !== r.shown && phase === 'run') { r.shown = v; r.shownAt = sim; g.up(r.p, r.out ? { meter: v, label: v >= 1 ? 'LOADED!' : 'THROW!' } : { meter: v, note: r.gap < 1.8 ? 'IT IS RIGHT BEHIND YOU' : r.gap > 4.9 ? 'You are miles ahead' : 'Tap again in the air to flutter' }); } }
      }
      // ---- caught? the bull takes them one at a time and always leaves somebody
      // (whoever has just tripped gets half a second: the jump that saves them may still be on its way from their phone)
      if (phase === 'run' && live.length > 1 && runT - tossAt > clamp(15 / n, 0.3, 2) * Math.min(1, pace)) { const r = live.filter(q => q.dis < 0.45 && (q.st === 'run' || q.st === 'tumble') && (q.p.bot || !q.undo || sim - q.undo.at > 500)).sort((a, b) => a.dis - b.dis)[0]; if (r) { tossAt = runT; toss(r); } }
      // ---- flying poultry
      for (const q of [...tosses]) {
        q.t += dt; const k = clamp(q.t / 0.9), x = lerp(q.x0, q.x1, k), top = 7.5; q.o.position.set(x, q.y0 * (1 - k) + Math.sin(k * Math.PI) * (top - q.y0 * 0.4), 0.6); q.o.rotation.z = -q.t * 9 * (1 - k * 0.2);
        if (k >= 1) { tosses.splice(tosses.indexOf(q), 1); q.o.removeFromParent(); w.bits.burst('puff', x, 0.4, 0.6, 6, { speed: 3 }); g.play(q.kind === 'chicken' ? 'squeak' : 'land', { vol: 0.5, rate: q.kind === 'chicken' ? 1.3 : 1 }); if (q.real && phase === 'run') { addOb(q.kind, q.x1, q.by); } else w.bits.burst(q.kind === 'chicken' ? 'feather' : q.kind === 'cake' ? 'splat' : 'paper', x, 0.6, 0.6, 14, { colours: q.kind === 'chicken' ? ['#ffffff'] : q.kind === 'cake' ? ['#f7a8c4', '#fff0f5'] : ['#a5682f', '#c58a4b'], speed: 5, floor: 0.05 }); }
      }
      shop?.step(dt);
      if (phase !== 'shop') { camX = nose; if (phase === 'run') off = damp(off, 0, 0.9, dt); const F = frame(nose + off, clamp((V - 7.2) / 2.1)); if (phase === 'run') close = damp(close, focus ? 1 : 0, focus ? 7 : 3, real); if (focus) fx.set(focus.u.x, focus.u.y); const k = close * 0.62; w.chase(cam = { x: lerp(F.x, fx.x, k), y: lerp(F.y, fx.y + 3, k), z: lerp(F.z, 12, k), lx: lerp(F.lx, fx.x, k), ly: lerp(F.ly, fx.y + 1.5, k), lz: 0 }, 40); }
    });

    // ---- robots pick a moment for every obstacle and mostly stick to it
    const plans = new Map<Player, { id: number; at: number; flap: number }>();
    g.botPlay = (p, dt, send) => {
      const r = of.get(p), b = p.bot!; if (!r || p.pad?.k !== 'btn') return false;
      if (quiet) { if (!isHouse(p) && g.rng.chance((dt * (open ? 1.3 : 0.12)) / n)) send({ n: 1, t: g.ms }); return true; }
      if (phase === 'shop') { if (g.rng.chance(dt * 1.5)) send({ n: 1, t: g.ms }); return true; }
      if (r.out) { b.t -= dt; if (b.t <= 0) { b.t = 1 / (2.5 + b.speed * 4); send({ n: Math.max(1, Math.round(dt * 5)), t: g.ms }); } return true; }
      if (phase !== 'run' || r.st !== 'run') { if (phase === 'gate' && g.rng.chance(dt * 0.5)) send({ n: 1, t: g.ms }); return true; }
      let q = plans.get(p); const X = nose + at(r), o = obs.filter(k => k.smash < 0 && k.x > X + 0.3 && !k.seen.has(r)).sort((a, c) => till(a, X) - till(c, X))[0]; if (o && q?.id !== o.id && till(o, X) < 1.1) {
        const miss = g.rng.chance((1 - b.skill) * 0.24 + 0.03); q = { id: o.id, at: sim + (till(o, X) - air * 0.5) * 1000 + g.rng.bell() * (1.15 - b.skill) * 330 + (miss ? 420 : 0), flap: 0 }; if (g.rng.chance(0.2 + b.skill * 0.5)) q.flap = q.at + g.rng.range(330, 560); plans.set(p, q);
      }
      if (q && q.at && sim >= q.at && (!r.j0 || yOf(r) <= 0)) { send({ n: 1, t: q.at }); q.at = 0; } else if (q && !q.at && q.flap && sim >= q.flap && r.j0) { if (o && o.id === q.id) send({ n: 1, t: q.flap }); q.flap = 0; }
      return true;
    };

    // ================================================================ curtain up
    g.pads(p => ({ k: 'btn', mode: 'tap', label: 'JUMP!', sub: 'Tap to jump', tone: p.c, note: 'Try it now!' }));
    g.hud.prompt('Tap to jump!', undefined, true); g.play('snore'); await g.wait(1.3);
    shake = 1; g.play('growl'); g.play('crash', { vol: 0.35 }); w.shake(0.25); for (const r of rs) { r.u.face = -1; r.u.punch(0.3); } await g.wait(0.75); shake = 1.2; g.play('growl', { rate: 0.8 }); g.play('gasp');
    await g.countdown('RUN!');
    phase = 'run'; for (const r of rs) r.u.face = 1; nextX = 7 + slow * 2.6; g.play('crash'); g.play('gallop', { vol: 0.6 }); w.shake(0.5); w.bits.burst('paper', -2, 4, depth / 2 + 1, 40, { colours: ['#b5763f', '#a5682f', '#6d4320'], speed: 9, up: 8, dx: 0.6, floor: 0.05 }); say('bull.go'); g.later(5, () => g.hud.prompt(null));
    await g.loop(() => alive().length <= 1 || far() > 50); const victor = alive().length === 1 ? alive()[0]! : null;
    if (victor) { await g.wait(1.35); w.untag(victor.u); g.spot(victor.p, `${victor.p.name}!`, 2.2); g.play('cheer', { vol: 0.7 }); w.bits.burst('star', victor.u.x, 3, victor.z + 0.3, 14, { colours: [victor.p.c, '#ffffff', '#ffc61a'], speed: 6 }); lastSaid = 0; say('bull.last', victor.p); await g.wait(0.9); }

    // ================================================================ the china shop
    const last = alive().sort((a, b) => b.gap - a.gap), champ = last[0]!;
    g.hud.prompt(null); phase = 'shop'; for (const o of obs) if (o.smash < 0 && o.x > nose + front + 1) { o.smash = 9; o.o.visible = false; } for (const q of tosses) q.x1 = q.x0;
    const ware = fresh(g, WARES, seen.ware, q => q.id); shop = new China(depth, ware); shopX = nose + Math.max(27, front + 20) + shop.W / 2; w.add(shop.g, shopX, 0, 0); if (glow) glow.position.set(shopX, 7.5, 3); g.sound.hurry(1); g.play('gallop'); g.rest('Oh no. Look at the TV!');
    // survivors run straight through and out of the far side
    const goal = (i: number) => shopX + shop!.W / 2 + 3.2 + i * 1.7;
    for (const r of last) { r.st = 'run'; r.gap = Math.max(r.gap, 4.5); r.safe = Infinity; }
    // whatever is still in the road gets flattened on the way
    g.during(() => { for (const o of obs) if (o.smash < 0 && nose > o.x - 0.6) { o.smash = 0; o.vy = 12; g.play('crash', { vol: 0.3 }); } if (V <= 0) return true; w.chase(cam = frame(nose, 1), 40); return nose > shopX - 13; });
    await g.loop(() => nose > shopX - 13);
    const shot = { x: shopX + 1.6, y: 9, z: 34, lx: shopX + 1.6, ly: 6.6, lz: 0 }; w.look(shot, 0.9); say('bull.shop', undefined, 1);
    const runners = last.map((r, i) => ({ r, to: goal(i) })); for (const q of runners) q.r.st = 'script';
    g.during(dt => { for (const { r, to } of runners) { const u = r.u; if (u.x < to) { u.x = Math.min(to, u.x + 11 * dt); u.mood = 'run'; u.vx = 7; u.y = Math.max(0, u.y - 9 * dt); u.spin = 0; } else if (u.mood === 'run') { u.vx = 0; u.mood = 'brace'; u.face = -1; } } return phase !== 'shop'; });
    await g.loop(() => nose > shopX - 4.4);
    g.sound.dip(0.02, 0.1); g.play('squeak', { rate: 0.5 }); g.play('creak'); brake = 30; await g.loop(() => V <= 0.05); V = 0; brake = 0; lampOn = true; beamTo = 3; bull.mood = 'brace'; for (const r of riders()) if (r.st === 'ride') r.u.mood = 'freeze'; w.bits.burst('puff', nose, 0.3, ZB() + 0.6, 12, { speed: 4 });
    // the same thumb as ever, and for once it must stay where it is
    quiet = true; quietAt = g.now; g.pads({ k: 'btn', mode: 'tap', label: 'DO NOT TAP', sub: 'Seriously. Nobody move.', tone: '#8b8494', note: 'Shhh!' }); g.hud.prompt('Nobody tap!', undefined, true);
    shop.wobble = 0.5; await g.wait(g.span(0.9, 1.3, 1.3));
    // tiptoe. Aim high, so that the card at the top hangs above the shop sign and not in front of it
    w.look({ ...shot, z: 31, ly: 7.3 }, 2.2); const tips = g.span(2, 3, 4);
    for (let i = 0; i < tips && !culprit; i++) { g.play('creak', { vol: 0.35, rate: 1.2 + i * 0.12 }); const a = nose; bull.mood = 'run'; await g.loop((_, t) => { const k = clamp(t / 0.34); nose = a + (2.25 / tips) * k; bull.spin = Math.sin(k * Math.PI) * 0.06; return k >= 1; }); bull.mood = 'freeze'; shop.wobble = Math.max(shop.wobble * 0.5, 0.8 - i * 0.2); if (i) open = true; await g.wait(0.32); }
    shop.wobble = 0; await g.loop((_, t) => !!culprit || t > g.span(0.9, 1.3, 1.8)); open = true; const sneezer = culprit as Runner | null; g.hud.prompt(null);
    const cup = shop.cup, cx = cup.position.x, cupShot = { x: shopX + cx - 1.6, y: 4.6, z: 19, lx: shopX + cx - 1.2, ly: 3, lz: 0 };
    if (sneezer) { // somebody has a tickle
      const v = sneezer.u, was = v.scale, name = sneezer.p.name; for (const h of shop.hat) h.visible = v.y < 5; w.untag(v); w.tag(v, `${name}...`, { c: sneezer.p.c, size: 1.5 }); const full = v.tall * 1.55, back = Math.max(13, (full + 1.8) / 0.536); /* room for them at their very biggest, name and all */ w.look({ x: v.x + 1.2, y: v.y + 3, z: v.z + back, lx: v.x + 0.9, ly: v.y + Math.max(1.2 * was, full + 1 - back * 0.268), lz: v.z }, 0.4); g.play('inflate', { vol: 0.8 }); g.fx(sneezer.p, { m: 'Aah...', sub: 'Oh no', v: [20, 60, 20, 60, 30], ms: 1100 }); v.mood = 'freeze';
      await g.loop((_, t) => { const k = clamp(t / 1.05); v.scale = was * (1 + 0.55 * k * k + Math.sin(t * 40) * 0.015 * k); return k >= 1; }); await g.wait(0.3);
      v.scale = was; v.punch(-0.6); v.jolt(0.6); w.untag(v); w.tag(v, 'ACHOO!', { c: sneezer.p.c, size: 1.8, secs: 1.6 }); g.play('bang', { vol: 0.6, rate: 1.7 }); g.play('whoosh'); w.shake(0.3); w.bits.burst('drop', v.x + 0.8, v.y + 1.2, v.z + 0.4, 18, { colours: ['#a9e2f2', '#ffffff'], speed: 9, dx: 1, up: 3 }); w.bits.burst('puff', v.x + 1, v.y + 1.2, v.z + 0.3, 8, { speed: 8, dx: 1.4 });
      for (const p of g.players) g.fx(p, p === sneezer.p ? { m: 'ACHOO!', sub: 'That was you', v: [160], ms: 1400 } : { m: `${name}!`, sub: 'sneezed', ms: 1100 }); await g.wait(0.8);
    }
    for (const h of shop.hat) h.visible = true;
    // one single cup
    w.look(cupShot, sneezer ? 0.35 : 0.7); g.play('squeak', { vol: 0.3 }); await g.loop((_, t) => { cup.rotation.z = Math.sin(t * 16) * 0.14 * t; return t > 0.85; });
    await g.loop((_, t) => { cup.position.set(cx + 0.9 * t, 2.75 + 1.5 * t - 11 * t * t, cup.position.z); cup.rotation.z = -t * 5; return cup.position.y < 0.2; });
    cup.visible = false; g.play(ware.id === 'jelly' ? 'splat' : ware.id === 'eggs' ? 'crack' : 'ding', { rate: 1.7, vol: 0.9 }); w.bits.burst(ware.id === 'china' ? 'paper' : 'splat', shopX + cup.position.x, 0.3, cup.position.z, 7, { colours: [ware.one === '#ffffff' ? '#f062a6' : ware.one], speed: 3, up: 4, floor: 0.12 }); await g.wait(0.35); w.look({ ...shot, z: 31, ly: 6.2 }, 0.5); await g.wait(0.7);
    // everything else
    shop.smash(g.rng, nose - shopX - 3); if (sneezer) g.moment(sneezer.p, 4); g.sound.dip(1, 0.1); const wet = ware.id !== 'china'; g.play('crash'); g.play('bang'); g.play(wet ? 'splat' : 'crash', { delay: 0.18, rate: 1.3 }); g.play(ware.id === 'jelly' ? 'boing' : 'crash', { delay: 0.42, rate: 0.8 }); if (wet) g.play('splat', { delay: 0.55, rate: 0.8 }); g.play('cymbal', { delay: 0.6 }); bull.mood = 'flail'; g.hit({ x: nose - 3, y: 3, z: 0, tall: 2 }, 3); g.fx(g.players, { m: 'CRASH!', f: '#ffffff', v: [200, 60, 120], ms: 900 });
    for (let i = 0; i < 5; i++) w.bits.burst(wet && i % 2 ? 'splat' : 'paper', shopX - 7 + i * 3.4, 3 + (i % 3) * 2, 0, 16, { colours: ware.cols, speed: 8, up: 7, floor: 0.12 });
    for (const r of riders()) { r.u.visible = true; if (r.st !== 'ride') r.u.place(bull.x, 7, 0); r.st = 'free'; r.vx = g.rng.range(-6, 6); r.vy = g.rng.range(6, 13); r.vz = g.rng.range(1.5, 6); r.spin = g.rng.range(-9, 9); r.u.mood = 'flail'; }
    const L = shop.lamp, ly = L.position.y, lx = L.position.x; let lit = false; g.during((_, t) => { const hx = nose - shopX - 2.3, hy = BIG * bull.tall / BIG * 0.86, k = clamp((t - 0.5) / 0.4); L.position.set(lerp(lx, hx, k), lerp(ly, hy, k * k), lerp(0, ZB() + 0.2, k)); if (k >= 1 && !lit) { lit = true; g.play('bell'); bull.punch(-0.4); bull.mood = 'dizzy'; } return lit; });
    for (const { r } of runners) { r.u.mood = 'flail'; r.u.punch(0.4); }
    await g.wait(1.5); quiet = false; g.pads(p => ({ k: 'btn', mode: 'tap', label: p === champ.p ? 'TAKE A BOW!' : 'HOP!', sub: p === champ.p ? 'You outran a bull' : 'You are fine. Mostly.', tone: p.c }));
    lastSaid = 0; if (sneezer) say('bull.sneeze', sneezer.p); else say('bull.crash'); await g.wait(1);

    // ================================================================ the winner
    const u = champ.u, side = Math.max(...runners.map(q => q.to)); [reg, dot].forEach((v, i) => { v.visible = true; v.spin = 0; v.face = -1; v.mood = 'dizzy'; v.place(side + 2 + i * 1.7, 0, u.z - 0.3); }); /* beside the winner, whichever lane that is */
    for (const { r } of runners) r.u.mood = 'cheer'; const room = Math.max(11, (u.tall + 1.9) / 0.536), mid = room * 0.268 - 0.5; /* some are drawn tall: the whole of them, with their name on top */ w.look({ x: u.x + 0.9, y: mid + 0.8, z: u.z + room, lx: u.x + 0.5, ly: mid, lz: u.z }, 0.7); beamTo = u.x - nose; await g.wait(0.45);
    u.mood = 'cheer'; u.punch(0.4); w.tag(u, champ.p.name, { c: champ.p.c, size: 1.5 }); w.bits.confetti(u.x, 8, u.z + 1, 12); w.bits.burst('star', u.x, 2, u.z + 0.4, 14, { colours: [champ.p.c, '#ffffff', '#ffc61a'], speed: 7 }); g.play('win'); g.play('cheer'); await g.wait(2);

    // ---- the verdict
    const order = g.rank(p => { const r = of.get(p)!; return r.out ? r.out : 1000 + (r === champ ? 10 : 0) + r.gap; });
    const lost = rs.filter(r => r !== champ), first = lost.find(r => r.out === 1) ?? lost[0]!;
    const early = rs.filter(r => r.outAt).sort((a, b) => a.outAt - b.outAt)[0]; // the first to leave the ground
    const bump = thing_(crewKind), disaster = (r: Runner) => r.clips * 1.1 + (r === early ? 3 : 0) + (r.words.includes(bump) ? 2.2 : 0) + (r === sneezer ? 6 : 0) + (most(r.words)[1] > 2 ? 1.5 : 0), w1 = lost.reduce((a, b) => (disaster(b) > disaster(a) ? b : a), first), [thingy, times] = most(w1.words);
    const secs = plural(Math.max(1, Math.round(w1.outAt)), 'second'), why = w1 === sneezer ? g.rng.pick([`Sneezed once. Broke ${ware.broke}.`, `One sneeze. Goodbye, ${ware.broke}.`]) : w1 === early ? g.rng.pick([`Airborne after ${secs}. Visible from space.`, `Lasted ${secs}. Then left the village.`, `First over the rooftops, after ${secs}`]) : times > 2 ? `Tripped over ${thingy}. ${times === 3 ? 'Three' : times === 4 ? 'Four' : 'Many'} times.` : w1.words.includes(bump) ? (crewKind === 'glass' ? 'Ran through a window two judges were holding' : crewKind === 'tub' ? 'Joined two judges in the bath, uninvited' : 'Tripped over both judges on their own sofa') : w1.clips > 1 ? `Fell over ${w1.clips} things that were ${roll ? 'only rolling past' : 'not moving'}` : 'Joined the bull and seemed quite pleased';
    blame = w1 === sneezer;
    g.finish({ order, marks: { of: new Map(rs.map(r => [r.p, r.bestRun])), say: m => `${plural(m, 'clean jump')} in a row` }, best: champ === sneezer ? 'Outran the bull, then sneezed on the evidence' : champ.clips === 0 ? `Jumped ${plural(champ.total, 'thing')} and never touched one` : champ.clips > 4 ? `Fell over ${champ.clips} times and still outran a bull` : g.rng.chance(0.6) ? `Jumped ${plural(champ.total, 'thing')} and annoyed one bull` : 'Outran half a tonne of furious beef', worst: { p: w1.p, why } });
  },
};
const thing_ = (k: Kind) => (k === 'glass' ? 'a window' : 'the judges');
function most(words: string[]): [string, number] { let b = '', m = 0; for (const x of words) { const c = words.filter(y => y === x).length; if (c > m) { m = c; b = x; } } return [b, m]; }
/** Midnight in the village: turn the sun down and hang one big lantern over the runners. */
function darken(w: Game['world']) {
  w.light('night', { sky: '#101638' }); for (const o of w.set.parent?.children ?? []) { if (o instanceof THREE.HemisphereLight) o.intensity = 0.62; if (o instanceof THREE.DirectionalLight) o.intensity = 0.42; }
  pool = new THREE.SpotLight('#ffd48a', 4.4, 0, 0.5, 0.45, 0); w.set.add(pool, pool.target); glow = new THREE.PointLight('#ffe7b0', 0, 0, 0); glow.position.set(0, 7, 3); w.set.add(glow);
}
const LAMP = new THREE.SphereGeometry(0.17, 12, 9), LIT = new THREE.MeshBasicMaterial({ color: '#ffb52e' }); LAMP.userData.keep = LIT.userData.keep = true;
type Pair = [number, number];
/** ground won by scraping over, and by sailing over */
const REWARD: Pair = [0.3, 0.8];
/** Where somebody stands before the start: how deep in the street, and how far along it. */
function lineUp(k: number, n: number) { return { z: n < 2 ? 0 : (k / (n - 1) - 0.5) * depth, along: ((k * 0.618034) % 1) * (n > 8 ? clamp(n * 0.62, 6, 10.4) : n * 0.9) }; }
/** The travelling shot: the whole bull on the left, plenty of road on the right, and more of it the faster they go. */
function frame(nose: number, wide = 0) { const k = lerp(0.9, 1, wide), x = nose + 6.6 - (1 - k) * 13 + (sc < 1.3 ? 0.8 : 0); return { x, y: (9.6 + depth * 0.3) * k, z: 28.4 * k, lx: x, ly: (4.7 - (depth - 3) * 0.24) * k, lz: 0 }; }
export default bull_;
