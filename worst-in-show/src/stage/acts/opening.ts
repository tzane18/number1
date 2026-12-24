import * as THREE from 'three';
import type { Lines } from '../../content/lines';
import { clamp, lerp, smooth } from '../../shared/rng';
import type { Game } from '../game';
import { isHouse, type Player } from '../players';
import { h, pic } from '../ui/hud';
import { cutShape, disc, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { buildRide, middle, type Ride, type Rig, type Seat } from './_opening_rides';
import { BOARD_H, buildStreet } from './_opening_set';

export interface Venue { /** 0 village, 1 county, 2 city, 3 the world, 4 the moon */ i: number; name: string; from: string }
export const openingLines: Lines = {
  'op.0': [{ w: 'R', t: 'The hall has asked us not to touch anything.' }, { w: 'R', t: 'They mended the roof this morning. Such optimism.' }, { w: 'D', t: 'They let us have the good chairs, Reginald!' }],
  'op.1': [{ w: 'R', t: 'The county expects greatness. The county is new to this.' }, { w: 'D', t: 'I promised the farmer we would close the gate!' }, { w: 'R', t: 'Every cow within ten miles has a ticket.' }],
  'op.2': [{ w: 'R', t: 'The city has seen everything. Until this evening.' }, { w: 'D', t: 'They have a lift here! I went in it twice!' }],
  'op.3': [{ w: 'R', t: 'Every nation has sent its very best. And then there is us.' }, { w: 'D', t: 'I waved at the queen! It was a lamp!' }],
  'op.4': [{ w: 'R', t: 'One small step. One very large bill.' }, { w: 'D', t: 'Nobody can hear us scream, so that is nice!' }],
  'op.goose': [{ w: 'D', t: 'Who gave the goose the keys?' }, { w: 'R', t: 'The driver has never had a complaint. In writing.' }, { w: 'R', t: 'Full marks to the driver.' }, { w: 'D', t: 'Do not make eye contact with the driver!' }],
  'op.sign': [{ w: 'R', t: 'The sign has chosen {p}.' }, { w: 'R', t: 'We did ask for a permit, {p}.' }, { w: 'R', t: 'Officially open, thanks to {p}!' }, { w: 'R', t: '{p} has been formally announced.' }],
  'op.carpet': [{ w: 'R', t: 'We only hired it for a minute, {p}.' }, { w: 'R', t: 'The goose does not recognise the title.' }, { w: 'D', t: 'I loved that carpet!' }],
};

/** One contestant on their way to the heap. */
interface Rider { p: Player; u: Puppet; rig: Rig | null; seat: Seat | null; /** 0 on board, 1 in the air, 2 in the heap, 3 taking a bow */ st: number; wait: number; t: number; dur: number; arc: number; from: { x: number; y: number; z: number; spin: number }; to: { x: number; y: number; z: number; spin: number; row: number }; up: number; upV: number; next: number }

/** The start of a show: what happened last time, tonight's title, and everybody arriving at once in something that should not be on the road. `shows` is how many have been played before this one. */
export async function opening(g: Game, v: Venue, shows: number, champ: Player | undefined, recap: { p: Player; title: string; why: string }[]): Promise<void> {
  const w = g.world, all = [...g.all]; g.players = all; g.onInput = null; g.botPlay = null; let over = false;
  g.rest('The show is starting!', all);
  try {
    if (recap.length > 1) { g.sound.music(null, 0.3); g.sound.play('curtain'); } else g.sound.music('overture', 0.1);
    await g.hud.close(); w.strike(); g.hud.clear();
    if (recap.length > 1) { await previously(g, recap); g.sound.music('overture', 0.1); }
    g.hud.title(v.name, v.from, shows ? `Show number ${shows + 1} tonight` : 'Worst in Show presents'); g.sound.play('stamp'); const from = g.now;
    void g.talk.say(`venue.${v.i}`, { now: true }).catch(() => {});
    await g.wait(0.05); const stage = build(g, v, shows ? champ : undefined);
    g.during((dt, t) => { if (over) return true; stage.step(dt); return t > 40; });
    await g.wait(Math.max(0.2, 2 - (g.now - from)));
    await stage.play();
    await g.hud.close(); g.hud.untitle();
  } finally { over = true; g.onInput = null; }
}

/** Three cards in five seconds, like the start of a series that has been cancelled twice. */
async function previously(g: Game, recap: { p: Player; title: string; why: string }[]) {
  const u = (n: number) => g.hud.px(n), gap = 0.88, bar = (top: boolean) => h('div', { style: `position:absolute;left:0;right:0;${top ? 'top' : 'bottom'}:0;height:${u(96)};background:#0d0b12` });
  const cards = recap.slice(0, 3).map((q, i) => { const best = q.title.startsWith('Best'), c = best ? '#c98a10' : '#8a3fd1', at = 0.35 + i * gap; return h('div.card', { style: `--c:${best ? '#f5b52e' : c};position:relative;animation:slam .4s ${at}s var(--pop) backwards` }, h('div.pic', null, pic(q.p.look ?? q.p.d, 320)), h('b', null, q.p.name), h('span', null, q.why), h('div', { style: `position:absolute;top:${u(-34)};right:${u(-34)};padding:${u(4)} ${u(26)} ${u(10)};border:${u(9)} solid ${c};border-radius:${u(16)};color:${c};background:#fffaf0;font:800 ${u(58)}/1.1 Shantell,sans-serif;rotate:9deg;animation:slam .3s ${at + 0.4}s var(--pop) backwards` }, best ? 'BEST' : 'WORST')); });
  const wrap = h('div.board', { style: `z-index:40;background:radial-gradient(circle at 50% 45%, #45264f, #120b1c);gap:${u(54)}` }, bar(true), bar(false), h('h3.show', null, 'Previously, on Worst in Show'), h('div.recap', null, ...cards));
  g.hud.untitle(); g.hud.root.append(wrap);
  try {
    void g.talk.say('previously', { now: true }).catch(() => {}); g.play('sting');
    for (let i = 0; i < cards.length; i++) { g.play('drum', { delay: 0.35 + i * gap }); g.play('stamp', { delay: 0.77 + i * gap }); g.fx(recap[i]!.p, { v: [40, 30, 60] }); }
    await g.wait(0.4 + cards.length * gap + 0.6); g.play('cymbal', { vol: 0.6 }); await g.wait(0.2);
  } finally { wrap.remove(); }
}

function build(g: Game, v: Venue, champ: Player | undefined) {
  const w = g.world, r = g.rng, all = [...g.all], star = champ && all.includes(champ) && all.length > 2 ? champ : undefined;
  const cast = r.shuffle(all.filter(p => p !== star)), n = cast.length, street = buildStreet(g, v), moon = v.i === 4, busy = n > 12;
  const S = (n <= 3 ? 1.7 : n <= 5 ? 1.55 : n <= 8 ? 1.4 : n <= 12 ? 1.26 : n <= 20 ? 1.04 : 0.95), st = star ? 2.1 : 2.5;

  // ---------------------------------------------------------------- a heap with room for everybody's name
  const rows = n <= 4 ? 2 : n <= 20 ? 3 : 4, less = n > 16 && n <= 20 ? 2 : 1, base = Math.max(1, Math.ceil((n + (rows * (rows - 1) / 2) * less) / rows)), spots: Rider['to'][] = [], gapX = (n > 16 ? 1.62 : 1.72) * S, off = star ? -1.5 * S : 0;
  for (let j = 0; j < rows; j++) { const c = Math.min(j === rows - 1 ? 99 : base - j * less, n - spots.length); for (let k = 0; k < c; k++) { const spin = (k % 2 ? 1 : -1) * r.range(0.5, k % 3 === 2 ? 2.9 : 1.6); spots.push({ x: off + (k - (c - 1) / 2) * gapX + r.range(-0.12, 0.12) * S, y: j * 0.92 * S, z: 3.1 - j * 0.75, spin, row: j }); } }
  const top = spots.length ? Math.max(...spots.map(q => q.y)) + 1.55 * S : 3;
  // whoever has been on television least tonight meets the sign
  const people = cast.filter(p => !isHouse(p)), few = Math.min(...(people.length ? people : cast).map(p => p.spot)), victim = r.pick((people.length ? people : cast).filter(p => p.spot === few)); cast.splice(cast.indexOf(victim), 1); cast.push(victim);
  const last = spots.length - 1, mid = spots.reduce((b, q, k) => (q.row === spots[last]!.row && Math.abs(q.x - off) < Math.abs(spots[b]!.x - off) ? k : b), last); [spots[mid], spots[last]] = [spots[last]!, spots[mid]!];

  // ---------------------------------------------------------------- the vehicle
  const runs = n >= 14 ? 2 : n > 1 ? 1 : 0, wide = ((base * gapX) / 2 + 0.5 - off) / 0.86, bow = ((rows - 1) * 0.92 + 2.1) * S + 0.3, rough = Math.max(9, wide, ((bow + 2.5) / 1.44) * (16 / 9)), SR = moon ? S * 0.84 : S;
  const R: Ride = buildRide(g, v.i, n - runs, SR, rough, st), M = R.mishap, limo = v.i === 2;
  const half = Math.max(rough, limo ? 0 : R.L / 2 + 2.3 * S, moon ? R.tall * 0.98 : 0, v.i === 3 ? 10.5 : 0), near = limo || moon || v.i === 3 ? half : Math.max(7, R.L / 2 + 2.5 * S);
  const seats: { rig: Rig; seat: Seat }[] = r.shuffle([R.front, R.rear].filter((q): q is Rig => !!q).flatMap(rig => rig.seats.map(seat => ({ rig, seat }))));
  // the people hanging on outside are the funny ones, so those places go first, then the windows from the middle out
  seats.sort((a, b) => Number(!!b.seat.stand) - Number(!!a.seat.stand));
  const riders: Rider[] = cast.map((p, k) => { const s = k < runs ? undefined : seats[k - runs], u = g.puppet(p); u.scale = S; return { p, u, rig: s?.rig ?? null, seat: s?.seat ?? null, st: 0, wait: 0, t: 0, dur: 1, arc: 3, from: { x: 0, y: 0, z: 0, spin: 0 }, to: spots[k]!, up: 0, upV: 0, next: 0 }; });
  const name = (p: Player, size: number, secs = Infinity) => { const u = w.puppetOf(p); if (u) { w.untag(u); w.tag(u, p.name, { c: p.c, size, secs }); } };
  for (const q of riders) name(q.p, busy ? 0.72 : 0.95);

  // ---------------------------------------------------------------- the picture
  const T = Math.tan(Math.PI / 12) * (16 / 9), shot = (hf: number, x = 0) => { const D = hf / T, hh = (hf * 9) / 16; return { x, y: hh * 0.54 + 1.6, z: D + 0.6, lx: x, ly: hh * 0.55, lz: 0.6, fov: 30 }; };
  const hf = Math.min(half, rough), hh = (hf * 9) / 16, board = street.board, size = clamp(hf / 11, 0.76, 1.05), rest = Math.max(bow, hh * 1.44 - BOARD_H * size), seatX = star ? off + (base * gapX) / 2 + 1.3 * S : 0; street.reginald.place(-hf * 1.03, 0, -3.3); street.dot.place(hf * 1.03, 0, -3.3); board.scale.setScalar(size); w.film(board);
  let by = 26, bv = 0, sign = 0, hits = 0, t = -1e-6, live = false, cue = 0, gone = false, honk = 0, carpetX = 0, ride = 0, cs = 0; const cues = [...M.cues].sort((a, b) => a[0] - b[0]), twice = !star && r.chance(0.5);
  const goose = R.goose; goose.scale = S; goose.mood = 'brace';

  // the champion does not take the bus
  const gold = new THREE.Group(), rug = new THREE.Group(), len = half * 1.05 + 3, cu = star ? g.puppet(star) : null; let cy = 0, cv = 0;
  if (cu) {
    const cloth = slab(len, 0.05, 1.9, '#c8202f', { raw: true }); cloth.position.x = len / 2; const e1 = slab(len, 0.06, 0.14, GOLD, { raw: true }), e2 = e1.clone(); e1.position.set(len / 2, 0, 0.86); e2.position.set(len / 2, 0, -0.86); rug.add(cloth, e1, e2); rug.visible = false; w.add(rug, 0, 0.05, 4.5);
    gold.add(slab(2.4, 0.42, 1.5, GOLD, { raw: true })); gold.children[0]!.position.y = 0.42; const back = cutShape([-0.8, 0, 0.8, 0, 0.9, 1.8, 0.45, 1.6, 0, 2.2, -0.45, 1.6, -0.9, 1.8], 0.12, '#c8202f'), rim = cutShape([-0.95, 0, 0.95, 0, 1.08, 2.08, 0.5, 1.82, 0, 2.5, -0.5, 1.82, -1.08, 2.08], 0.1, GOLD); back.position.set(0, 0.8, -0.55); rim.position.set(0, 0.8, -0.7); gold.add(back, rim);
    for (const x of [-0.8, 0.8]) { const o = disc(0.36, 0.16, TINT.ink, 20), c = disc(0.2, 0.06, GOLD, 14); o.rotation.x = c.rotation.x = Math.PI / 2; o.position.set(x, 0.36, 0.86); c.position.set(x, 0.36, 0.92); gold.add(o, c); } gold.scale.setScalar(S); w.add(gold, half + 6, 0.08, 4.45); cu.scale = S * 1.12; cu.face = -1; cu.visible = false; w.film(gold, rug);
  }

  const land = (q: Rider) => { q.st = 2; q.u.punch(-0.3); q.u.mood = r.pick(['dizzy', 'flail', 'dizzy', 'sad'] as const); w.bits.burst('puff', q.u.x, q.to.y + 0.3, q.u.z + 0.3, busy ? 3 : 6, { colours: street.dust, speed: 3 }); g.play(r.chance(0.3) ? 'boing' : 'thud', { vol: busy ? 0.4 : 0.7, rate: r.range(0.8, 1.3), pan: q.u.x / 14 }); w.shake(busy ? 0.03 : 0.08); };
  const throwOut = () => {
    for (const q of riders) { q.st = 1; q.t = 0; q.wait = q.to.row * 0.2 + r.range(0, 0.22); q.dur = r.range(0.68, 0.95) * (moon ? 1.25 : 1); q.arc = r.range(1.6, 3.4) * (moon ? 1.5 : 1); }
    g.play('gasp'); g.fx(riders.map(q => q.p), { m: 'WHEE!', v: [70, 40, 110], ms: 800, s: 'hurt' }); for (const q of riders.slice(0, 6)) if (q.p.voice) { g.sound.noise(q.p.voice, { vol: 0.5 }); break; }
  };

  const step = (dt: number) => {
    if (live) t += dt; const u0 = t - M.dump;
    while (live && cue < cues.length && cues[cue]![0] <= t) cues[cue++]![1]();
    // ---- wheels
    if (!gone) {
      const x0 = middle(R); M.move(Math.max(0, t), R);
      if (M.leave !== 'stay' && u0 > 0.95) { const k = u0 - 0.95; if (M.leave === 'up') { R.front.y += k * k * 26; if (R.front.flame) R.front.flame.visible = true; } else { for (const q of [R.front, R.rear]) if (q) { q.x += k * k * 34; if (v.i === 3) q.y += k * k * 3; } if (R.front.flame) R.front.flame.visible = true; } if (k > 1.5) { gone = true; for (const q of R.rigs) q.o.visible = false; goose.visible = false; } }
      const vx = dt > 0 ? (middle(R) - x0) / dt : 0; ride += dt; if (ride > 0.13 && Math.abs(vx) > 2) { ride = 0; for (const q of R.rigs) q.hopV += r.range(0.8, 2.4); }
      for (const q of R.rigs) q.place(dt);
      if (Math.abs(vx) > 3 && t < M.dump && r.chance(dt * 9)) { const b = R.rear ?? R.front; w.bits.burst('puff', moon ? middle(R) - R.tall * 0.55 : b.x - (b.W * R.S) / 2, 0.5 + (v.i > 2 ? R.front.y : 0), 0.6, 2, { colours: street.dust, speed: 1.6, size: 0.42 }); }
      const pilot = R.twin?.o.visible && t > M.stop ? R.twin : R.front; if (goose.visible && pilot.cab && !(M.leave === 'stay' && u0 > 0.7)) { pilot.hold(goose, pilot.cab); goose.mood = t < M.stop ? 'brace' : 'idle'; }
      else if (goose.visible) { goose.scale = S; goose.spin = 0; goose.z = 1.4; goose.y = 0; goose.mood = 'run'; goose.vx = 7; goose.x += dt * 7; if (goose.x > half + 3) goose.visible = false; }
      const calm = t > M.stop + 0.3 && t < M.dump - 0.12;
      for (const q of riders) if (q.st === 0) {
        q.upV -= 34 * dt; q.up += q.upV * dt; if (q.up < 0) { q.up = 0; q.upV = 0; }
        if (q.rig && q.seat) { q.rig.hold(q.u, q.seat, q.up * (q.seat.stand ? 1 : 0.35)); q.u.vx = clamp(vx, -9, 9) * 0.3; q.u.mood = calm ? (M.id === 'collapse' ? 'cheer' : 'idle') : t > M.stop ? 'flail' : q.seat.mood; }
        else { const k = riders.indexOf(q), tail = R.rear ? R.rear.x - (R.rear.W * R.S) / 2 : moon ? middle(R) - (t < M.stop ? R.tall * 0.5 : R.front.W * R.S * 0.5) : R.front.x - 0.5 * R.front.W * R.S, want = Math.min(tail - (1.1 + k * 1.5) * S, -(0.4 + k * 1.7) * S), was = q.u.x; if (t <= 0) q.u.x = want; else q.u.x += clamp((want - q.u.x) * 6, -4, 15) * dt; const sp = dt > 0 ? (q.u.x - was) / dt : 0; q.u.y = q.up; q.u.z = 1.5 + k * 0.6; q.u.scale = S; q.u.vx = sp; q.u.mood = t <= 0 || Math.abs(sp) > 0.6 ? 'run' : 'idle'; if (t <= 0) q.u.vx = 9; }
        if (t >= M.dump) q.from = { x: q.u.x, y: q.u.y, z: q.u.z, spin: q.u.spin };
      }
    }
    // ---- people
    for (const q of riders) {
      const u = q.u, to = q.to;
      if (q.st === 1) {
        q.wait -= dt; u.mood = 'flail'; if (q.wait > 0) { u.x = q.from.x; if (q.rig && !gone && q.seat) { q.rig.hold(u, q.seat); q.from = { x: u.x, y: u.y, z: u.z, spin: u.spin }; } continue; }
        if (Math.abs(q.from.x) > half + 2) q.from.x = Math.sign(q.from.x) * (half + 2);
        q.t += dt / q.dur; const k = Math.min(1, q.t), low = -0.5 * S * Math.min(1, Math.abs(to.spin)); u.scale = lerp(u.scale, S, Math.min(1, dt * 8)); u.x = lerp(q.from.x, to.x, k); u.z = lerp(Math.max(q.from.z, 1), to.z, Math.min(1, k * 2)); u.y = lerp(q.from.y, to.y + low, k) + q.arc * 4 * k * (1 - k); u.vy = (0.5 - k) * 12; u.vx = 0; u.spin = q.from.spin + (to.spin - q.from.spin + Math.PI * 2 * (to.x > q.from.x ? -1 : 1)) * k; if (k >= 1) { u.spin = to.spin; u.scale = S; land(q); }
      } else if (q.st >= 2) {
        q.upV -= 30 * dt; q.up += q.upV * dt; if (q.up < 0) { q.up = 0; q.upV = 0; } const want = q.st === 3 ? 0 : to.spin; u.spin += (want - u.spin) * Math.min(1, dt * 11); u.vy = 0; u.vx = 0; u.y = to.y + q.up - 0.5 * S * Math.min(1, Math.abs(u.spin));
      }
    }
    // ---- the board with the name on it
    if (sign) { cs += dt; bv += ((rest - by) * (hits ? 95 : 0) - bv * (hits ? 6.5 : 0) - (hits ? 0 : 75)) * dt; if (sign === 2) bv = 0; by += bv * dt;
      if (!hits && by <= top - 0.25 * S) { hits = 1; by = top - 0.25 * S; bv = 13; const q = riders[riders.length - 1]!; bonk(q); } board.position.y = by; board.rotation.z = Math.sin(cs * 9) * 0.05 * Math.exp(-cs * 0.9) * (hits ? 1 : 0); }
    // ---- the champion
    if (cu && cu.visible) { cu.x = gold.position.x + carpetX; cu.y = 0.08 + 0.84 * S + cy; cu.z = 4.7; if (cv) { cv -= 38 * dt; cy += cv * dt; if (cy < -0.84 * S - 0.42 * S) { cy = -1.26 * S; } } }
  };
  const bonk = (q: Rider) => { q.u.punch(-0.6); q.u.mood = 'dizzy'; g.play('bang'); g.play('boing', { rate: 0.7, delay: 0.1 }); g.play('ooh', { delay: 0.15 }); w.shake(0.45); w.hitstop(0.08); w.bits.burst('star', q.u.x, top, q.u.z + 0.5, 18, { colours: ['#ffd34d', '#fff', q.p.c], speed: 8, up: 7 }); for (const z of riders) if (z !== q && z.st === 2) z.upV = r.range(2, 4.5); q.p.spot++; name(q.p, busy ? 1.1 : 1.3); g.fx(q.p, { m: 'BONK!', sub: 'That was the sign', v: [120, 40, 60], s: 'hurt', ms: 1400 }); };

  // everybody can lean on the horn: their own creature jumps, and so does the bus
  const press = (p: Player) => {
    const q = riders.find(z => z.p === p); if (q && (q.st === 0 || q.st >= 2) && q.up <= 0.02) { q.upV = q.st === 0 ? 8 : 6.5; q.u.punch(0.16); if (q.st === 0) for (const z of R.rigs) z.hopV = Math.min(5, z.hopV + 1.2); }
    if (cu && p === star && cu.visible) cu.punch(0.2);
    if (q && g.now > q.next && g.now > honk) { honk = g.now + (g.players.length > 12 ? 0.26 : 0.2); q.next = g.now + 0.7; if (!g.sound.noise(p.voice, { vol: 0.4 })) g.play('horn', { vol: 0.22, rate: 0.9 + ((p.slot * 7) % 9) * 0.1, pan: clamp(q.u.x / 12, -0.8, 0.8) }); w.bits.burst('note', q.u.x, q.u.y + q.u.tall, q.u.z + 0.4, 1, { colours: [p.c], speed: 1.5, up: 4, gravity: 1, size: 0.5, life: 0.9 }); }
  };

  w.look(shot(near, Math.min(0, -4)), 0); M.move(0, R); for (const q of R.rigs) q.place(0); w.look(shot(near, limo ? 0 : Math.min(0, middle(R) - S)), 0); step(0.001);

  const play = async () => {
    void g.hud.open().catch(() => {}); const said = g.talk.log[g.talk.log.length - 1]; if (said && g.talk.busy) g.hud.caption(said.who, said.text, 1.7);
    live = true; g.pads({ k: 'btn', mode: 'tap', label: 'HONK!', sub: 'You are on board. Hold on' }, all); g.onInput = (p, i) => { if ((i.n ?? 0) > 0 || i.v === 1) press(p); };
    const engine = ['rattle', 'growl', 'wind', 'wind', 'growl'][v.i] as 'rattle' | 'growl' | 'wind'; for (let k = 0; k < 4; k++) g.play(engine, { vol: 0.55, rate: 1 + k * 0.06, delay: k * 0.55 }); g.play('horn', { rate: [1.25, 0.8, 0.62, 0.5, 0.7][v.i], vol: 0.7, delay: 0.25 });
    // the camera runs alongside, then the driver finds the brakes
    let hush = false; await g.loop((_, k) => { const wait = t < M.stop + 0.05; if (wait) w.chase(shot(near, limo ? 0 : clamp((M.id === 'half' ? R.front.x - (R.rear!.W * SR) / 2 : middle(R)) - (runs ? S : 0), -60, 0)), 9); else w.chase(shot(half), 4); if (!hush && t > M.stop + 0.2) { hush = true; g.sound.dip(0.05, 0.12); } return t >= M.dump || k > 8; });
    g.sound.dip(1, 0.2); throwOut(); g.ups({ label: 'WIGGLE!', sub: 'You are somewhere in that heap' }, all); w.look(shot(hf), 1.1);
    const lines = r.chance(0.5); g.later(0.8, () => { if (lines) void g.say('op.goose').catch(() => {}); }); g.later(0.95, () => { if (M.leave !== 'stay') { g.play('horn', { rate: 1.3, vol: 0.6 }); g.play(engine, { vol: 0.7 }); } });
    await g.loop((_, k) => k > 3 || riders.every(q => q.st >= 2)); await g.wait(0.1);
    // ---- the sign, and the head it was made for
    /* the card with the code would cover the last letter */ g.hud.showJoin(false); g.play('whoosh', { rate: 0.7 }); by = top + 11; bv = -9; cs = 0; sign = 1;
    if (twice) { await g.loop((_, k) => k > 2 || by <= top + 0.55 * S || hits > 0); if (!hits) { sign = 2; g.play('creak'); await g.wait(0.55); sign = 1; } }
    await g.loop((_, k) => k > 2 || hits > 0); await g.wait(0.35); void g.say('op.sign', { p: victim, now: true }).catch(() => {}); g.play('laugh', { vol: 0.8 });
    if (cu && star) await parade(star, cu); else { await g.wait(1.45); void g.say('op.' + v.i, { queue: true }).catch(() => {}); await g.wait(0.8); }
    // ---- and a bow, because this is a show
    for (const q of riders) { q.st = 3; q.u.mood = 'cheer'; q.upV = r.range(4, 7); } street.reginald.mood = 'cheer'; street.dot.mood = 'cheer'; if (cu) { cu.mood = 'cheer'; cu.spin = 0; cv = 0; cy = -0.84 * S; } g.play('cheer'); w.bits.confetti(0, hh * 2, 3, half * 1.7, 90); g.ups({ label: 'TA DA!', sub: 'You have arrived' }, all);
    await g.wait(cu ? 0.8 : 1.1);
  };

  const parade = async (p: Player, u: Puppet) => {
    await g.wait(0.3); rug.visible = true; rug.scale.x = 0.01; const right = half + 2.5; gold.position.x = right + 2; carpetX = 0; u.visible = true; u.mood = 'cheer'; name(p, busy ? 1.1 : 1.25); p.spot++;
    g.play('slide'); g.play('chime', { delay: 0.3 }); void g.say('champion.back', { p, now: true }).catch(() => {}); w.look(shot(hf * 0.97), 0.8);
    const end = seatX - 2 * S; rug.position.x = right; goose.visible = true; gone = true; goose.scale = S; goose.spin = 0; goose.mood = 'run'; goose.face = 1; goose.place(-half - 2, 0, 4.6);
    await g.loop((dt, k) => { const a = smooth(clamp(k / 0.45)); rug.scale.x = Math.max(0.01, ((right - end) / len) * a); rug.position.x = right - (right - end) * a; const b = clamp((k - 0.2) / 1.15); gold.position.x = lerp(right + 2, seatX, 1 - (1 - b) ** 2.4); if (r.chance(dt * 14)) w.bits.burst('spark', gold.position.x, 2.4 * S, 5.6, 2, { colours: [GOLD, '#fff'], speed: 3, up: 3, life: 0.7 }); const c = clamp((k - 0.35) / 1), was = goose.x; goose.x = lerp(-half - 2, end - 0.95 * S, c); goose.vx = dt > 0 ? (goose.x - was) / dt : 0; return k > 1.3; });
    goose.mood = 'idle'; goose.vx = 0; u.punch(0.2); g.play('ding'); w.bits.burst('star', u.x, u.y + u.tall, 5.6, 14, { colours: [GOLD, '#fff'], speed: 6 }); await g.wait(0.45);
    // three seconds of glory
    goose.jolt(0.3); g.play('growl', { rate: 1.5, vol: 0.6 }); await g.wait(0.22); g.play('whoosh', { rate: 1.2 }); goose.face = -1; goose.mood = 'run'; u.mood = 'air'; const x0 = u.x, g0 = gold.position.x, r0 = rug.position.x, q0 = goose.x;
    await g.loop((_, k) => { const d = k * k * 95 + k * 6; gold.position.x = g0 - d; rug.position.x = r0 - d; goose.x = q0 - d; goose.vx = -14; carpetX = x0 - gold.position.x; gold.rotation.z = Math.min(0.3, k); return k > 0.5; });
    gold.visible = rug.visible = goose.visible = false; carpetX = x0 - gold.position.x; u.mood = 'flail'; g.fx(p, { m: 'Where did the carpet go?', v: [40, 200, 160], s: 'hurt', ms: 1500 }); cv = -0.01;
    await g.loop((dt, k) => { u.spin += dt * 7; return k > 1 || cy <= -1.25 * S; }); cv = 0; u.spin = 1.45; u.mood = 'dizzy'; u.punch(-0.5); g.play('crash', { vol: 0.7 }); g.play('laugh', { delay: 0.2 }); w.shake(0.4); w.bits.burst('puff', u.x, 0.3, 5.8, 14, { colours: street.dust, speed: 5 }); for (const q of riders) q.upV = r.range(2, 4); void g.say('op.carpet', { p, now: true }).catch(() => {});
    await g.wait(0.75);
  };
  return { step, play };
}
const GOLD = '#f5b52e';
