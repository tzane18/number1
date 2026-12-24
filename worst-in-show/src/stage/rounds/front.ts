import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import { isHouse, type Player } from '../players';
import { h } from '../ui/hud';
import type { Puppet } from '../world/puppet';
import { blame, GOOSE, leaders, nasties, PIANO, rider, rivals, trapJelly, type Nasty } from './_final';
import { rideAt, shutAt, type Ride } from './_front_path';
import { bloom, develop, expose, front as build, oldPhoto, place, sheet, Shoes, shutter, SPARROW, tone, type Front, type Hole, type Place, type Style } from './_front_set';
import { Flags, Iris } from './_front_film';

/**
 * Mind the Window, a grand final. A silent film set in brown and cream. A whole house front falls on the entire family, again and again, and whoever
 * stands where an open window lands is not even touched. Everybody else is a pair of shoes. The last house has one round window, the size of one person.
 *
 * All the positions along the pavement are sums of the seed and the thumbs. Where the windows are at which moment stands in _front_path, which the phones use too.
 */
interface Man {
  p: Player; u: Puppet; i: number; x: number; /** where the thumb wants to be */ tx: number; row: number; z: number; vx: number; /** a shove that is still going on */ imp: number;
  st: 'walk' | 'roof' | 'flat' | 'safe' | 'off'; bricks: number; flats: number; /** in the right window, and then not any more */ left: number; bonks: number; worn: number; hits: number; safes: number;
  stun: number; hop: number; y: number; hist: [number, number][]; /** where a late message says they were after all */ fix: number | null; wasIn: number; papers: THREE.Mesh[]; paperT: number; paperX: number; mo: { how: number; x: number; z: number };
  /** has this thumb ever moved? */ awake: boolean; think: number; aimAt: number; err: number; pick: number; hat: Puppet | null;
}
interface House { f: Front; ride: Ride; style: Style; z: number; secs: number; card: string; sub: string; no: number }

const LOOK: Record<Style, { name: string; sub: string; high: number; share: number; wins: number }> = {
  cottage: { name: 'The Cottage', sub: 'Easy. It stands still.', high: 0.41, share: 0.5, wins: 4 },
  hotel: { name: 'The Grand Hotel', sub: 'It slides. Where will it stop?', high: 0.49, share: 0.38, wins: 3 },
  shop: { name: 'Hats and Ham', sub: 'It slides. Faster.', high: 0.52, share: 0.34, wins: 3 },
  opera: { name: 'The Opera House', sub: 'It swings. And it shuts.', high: 0.55, share: 0.46, wins: 5 },
  bank: { name: 'The Bank', sub: 'It swings. It is closing.', high: 0.57, share: 0.44, wins: 5 },
  town: { name: 'The Town Hall', sub: 'One round window. One winner.', high: 0.84, share: 0, wins: 1 },
};
const CM = 60, BRICK = 5, DUSTY = ['#d9c39a', '#efe0bd', '#c7ad80'];
const words = (n: number) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'][n] ?? String(n);

let W = 22, SC = 1.25, ROWS = 1, VW = 28, VH = 16, DIST = 29, houses: House[] = [], set: Place, shoes: Shoes, men: Man[] = [], sparrow: Puppet, theta = 0, cur: House | null = null, swayT = 0, bloomR = -9, dimTo = 0, belt = 0, sounds = 1, starred: Man | null = null;
let film: HTMLElement, dust: HTMLElement, plate: HTMLElement, scratch: HTMLElement[] = [], paperT = 0, flags: Flags, iris: Iris;

/** A cloud of dust, painted once. */
function dustCloud(): HTMLElement {
  const c = document.createElement('canvas'); c.width = 480; c.height = 270; const g = c.getContext('2d')!; g.fillStyle = '#dcc9a2'; g.fillRect(0, 0, 480, 270);
  for (let i = 0; i < 150; i++) { const x = ((i * 0.6180339) % 1) * 520 - 20, y = ((i * 0.7548776) % 1) * 310 - 20, r = 26 + ((i * 0.5698402) % 1) * 46, q = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r); q.addColorStop(0, ['#f3e6c6', '#ead8b0', '#f7edd4'][i % 3]!); q.addColorStop(0.75, ['#e2cfa6', '#d8c295', '#e6d5af'][i % 3]!); q.addColorStop(1, 'rgba(214,190,146,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  c.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%'; return h('div', { style: 'position:absolute;inset:0;opacity:0' }, c);
}
/** 0 clear, 1 nothing to be seen. `r` closes the hole from the edges: how far the dust reaches from x, y, in percent of the picture */
function fog(k: number, r = 999, x = 50, y = 60) { dust.style.opacity = String(clamp(k)); const m = r > 200 ? 'none' : `radial-gradient(circle at ${x.toFixed(1)}% ${y.toFixed(1)}%, #000 ${Math.max(0, r * 0.62).toFixed(1)}vmax, transparent ${Math.max(0.1, r).toFixed(1)}vmax)`; dust.style.maskImage = m; dust.style.setProperty('-webkit-mask-image', m); }

const front: Round = {
  id: 'front', final: true, name: 'Mind the Window', how: 'Stand where the open window will land.', mood: 'nerve', thumb: 'custom', min: 2, max: 40, secs: 78, music: 'sneaky', light: 'day',
  editions: [{ id: 'belt', name: 'The Moving Street', note: 'The pavement moves. And it changes its mind.' }, { id: 'night', name: 'The Night Shoot', note: 'Only one lamp shows where the windows are.' }],
  lines: {
    'front.title': [{ w: 'R', t: 'We only have four houses. Nobody move.' }, { w: 'R', t: 'One take. I have already paid the carpenter.' }, { w: 'D', t: 'I turn the handle, and you try not to be flat!' }, { w: 'R', t: 'I do all my own shouting.' }],
    'front.look': [{ w: 'D', t: 'See the light on the ground? Stand in it, sweethearts!' }, { w: 'R', t: 'Find a window. Then find some courage.' }, { w: 'D', t: 'It is only a house! A very heavy one!' }],
    'front.nail': [{ w: 'R', t: 'Nail down their shoes, please.' }, { w: 'R', t: 'Too late to change your mind now.' }, { w: 'D', t: 'Nobody move! Well. Nobody can.' }, { w: 'R', t: 'Chins up. Hold still. Think of the picture.' }],
    'front.bang': [{ w: 'R', t: 'That went rather well.' }, { w: 'D', t: 'Oh, look at all the lovely shoes!' }, { w: 'R', t: 'Somebody fetch a spatula.' }, { w: 'D', t: 'They are fine! They are just thinner now!' }],
    'front.in': [{ w: 'R', t: 'Not a scratch on {p}.' }, { w: 'R', t: '{p} did not even blink.' }, { w: 'R', t: 'A brick, with compliments, for {p}.' }],
    'front.left': [{ w: 'R', t: 'The right window, and then the wrong one: {p}.' }, { w: 'R', t: 'One step too clever, {p}.' }, { w: 'R', t: '{p} was in it. Was.' }],
    'front.none': [{ w: 'R', t: 'All of them? We shall need more family.' }, { w: 'D', t: 'Nobody! Not one! That is actually very hard to do!' }],
    'front.roof': [{ w: 'D', t: 'The flat ones have flowerpots now. Look up!' }, { w: 'R', t: 'Revenge comes with geraniums.' }],
    'front.town': [{ w: 'R', t: 'The last house. We did not measure it.' }, { w: 'D', t: 'One window! For one of you! Oh, I cannot look!' }, { w: 'R', t: 'Every brick counts. I counted them myself.' }],
    'front.hush': [{ w: 'R', t: 'Nobody breathe on it.' }, { w: 'D', t: 'It is staying up. It is staying up!' }],
    'front.win': [{ w: 'R', t: 'Still standing, against all advice: {p}!' }, { w: 'R', t: 'Ladies and gentlemen, the star of the picture: {p}!' }, { w: 'R', t: 'The one, the only, the upright {p}!' }],
    'front.thin': [{ w: 'R', t: 'Flat, folded and victorious: {p}!' }, { w: 'R', t: 'Nobody was in it. Nearest, and thinnest: {p}!' }],
  },

  set(g) {
    const w = g.world, r = g.rng, n = g.players.length, dark = g.edition === 'night', moving = g.edition === 'belt';
    W = n <= 5 ? 15 : n <= 8 ? 18 : n <= 12 ? 22 : n <= 20 ? 24.5 : 27; SC = n <= 5 ? 1.5 : n <= 8 ? 1.4 : n <= 12 ? 1.25 : n <= 20 ? 1.18 : 1.08; ROWS = n > 12 ? 2 : 1; VW = W + (n > 12 ? 4.5 : 6); DIST = VW / 0.9526; VH = (VW * 9) / 16;
    houses = []; men = []; theta = 0; cur = null; swayT = 0; bloomR = -9; dimTo = dark ? 1 : 0; belt = 0; sounds = 1; starred = null; scratch = []; paperT = 0; bloom.set(0, 0, 0);
    set = place(w, W, SC, n, r, dark, moving);
    const list: Style[] = g.span<Style[]>(['cottage', 'opera', 'town'], ['cottage', 'hotel', 'opera', 'town'], ['cottage', 'hotel', 'shop', 'opera', 'bank', 'town']), hh = ROWS > 1 ? 2.05 : 1.45 * SC;
    list.forEach((style, i) => {
      const L = LOOK[style], town = style === 'town', y = L.high * VH + 0.2, R = 1.28 * SC, many = town ? 1 : style === 'cottage' && n < 7 ? 3 : L.wins === 5 && n < 7 ? 4 : L.wins, w0 = town ? R : Math.max(0.86 * SC, (L.share * (ROWS > 1 ? 0.74 : 1) * W * g.tough(1.15, 1, 0.85)) / (2 * many));
      // the windows, spread over the front, but never twice in the same way
      const room = W / 2 - w0 - 0.2, xs: number[] = town ? [0] : Array.from({ length: many }, (_, k) => (many === 1 ? 0 : (k / (many - 1)) * 2 - 1) * (room - 0.9)); const slack = many > 1 ? Math.max(0, (2 * (room - 0.9)) / (many - 1) - 2 * w0 - 0.9) : 0;
      if (!town) for (let k = 0; k < many; k++) xs[k]! += (r.next() - 0.5) * slack * 0.8;
      const secs = { cottage: 4.4, hotel: 5.2, shop: 5.2, opera: 6, bank: 6, town: 7.4 }[style] * g.tough(1.2, 1, 0.88) * g.span(0.7, 1, 1.05), side = r.chance(0.5) ? 1 : -1, slides = style === 'hotel' || style === 'shop', swings = style === 'opera' || style === 'bank';
      const shut = xs.map(() => 0); if (swings) { const order = r.shuffle(xs.map((_, k) => k)); order.slice(0, many - 2).forEach((k, j) => { shut[k] = secs * (0.34 + 0.2 * j); }); }
      const ride: Ride = { t0: 0, T: secs, rest: secs + (town ? 1.6 : slides ? 1.25 : 1.35), c: town ? r.range(-0.3, 0.3) * W : r.range(-0.7, 0.7), a: slides ? side * W * 0.46 : town ? side * W * 0.42 : 0, b: swings ? W * 0.2 : town ? W * 0.17 : 0, o: swings ? r.range(1.7, 2) : r.range(1.9, 2.3), ph: r.pick([0, Math.PI]), xs, w: w0, shut, round: town || undefined };
      const holes: Hole[] = xs.map(x => ({ x, w: w0, h: town ? R * 2 : hh * 2, round: town })), f = build(style, W * (slides ? 2.1 : town ? 2.05 : 1.65), y, holes, r); f.o.visible = false; w.add(f.o, 0, 0, -y);
      houses.push({ f, ride, style, z: -y, secs, card: L.name, sub: L.sub, no: i + 1 });
    });
    develop(w.set);
    for (const q of houses) w.film(q.f.o);
    shoes = new Shoes(w, g.players, SC); sparrow = oldPhoto(w.extra(SPARROW, '#a9743f')); sparrow.scale = SC * 0.62; sparrow.visible = false;
    // ---- the film itself: soft corners, a scratch or two, title cards and dust
    film = h('div', { style: 'position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%, transparent 58%, rgba(44,24,8,.62) 100%)' }); for (let i = 0; i < 3; i++) { const s = h('div', { style: 'position:absolute;top:0;bottom:0;width:calc(3*var(--u));background:rgba(255,248,225,.28)' }); scratch.push(s); film.append(s); }
    dust = dustCloud(); plate = h('div', { style: 'position:absolute;inset:0;display:none;background:#1c130c;color:#f6e7c4;align-items:center;justify-content:center;text-align:center;flex-direction:column;font-family:Abril,Georgia,serif' }); iris = new Iris(); flags = new Flags(w); g.hud.layer.append(film, flags.el, dust, iris.el, plate);

    w.light(dark ? 'dusk' : 'day', { spread: W * 0.75 }); const bg = w.scene.background as THREE.Color; bg.copy(set.sky[0]); w.cam.far = 260;
    const day = w.sun.intensity, dir = new THREE.Vector3(); void dir; void day;
    w.every((dt, t) => {
      expose(w); const col = w.replaying ? -9 : bloomR; tone.uR.value = col; tone.uDim.value = damp(tone.uDim.value, w.replaying ? 0 : dimTo, 6, dt); bg.lerpColors(set.sky[0], set.sky[1], clamp((col - 6) / 30)); set.sun.rotation.z += dt * 0.05;
      set.crank.rotation.z -= dt * 7 * sounds; set.dot.jolt(Math.sin(t * 7) * 0.012 * sounds); set.band.jolt(Math.sin(t * 12) * 0.02 * sounds);
      if (w.replaying) { set.chair.visible = set.bricks.visible = false; }
      if (w.replaying && starred) { const m = starred; if (m.u.visible) shoes.hide(m.i); else shoes.put(m.i, m.mo.x, m.mo.z); }
      flags.tick(dt); iris.tick(dt, w.replaying); shoes.draw(t); if (set.belt) (set.belt.userData.map as THREE.Texture).offset.x -= (belt * dt) / (W + 3) / 1;
      if (!w.calm && bloomR < 0) scratch.forEach((s, i) => { const k = Math.floor(t * 5 + i * 0.4), q = Math.abs(Math.sin(k * 12.9898 + i * 78.233) * 43758.5453) % 1; s.style.left = `${(q * 100).toFixed(1)}%`; s.style.opacity = q > 0.55 ? '1' : '0'; });
    });
    w.look({ x: 0, y: 1, z: 12, lx: 0, ly: 0.8, lz: 0, fov: 30 }, 0);
  },

  async play(g) {
    const w = g.world, r = g.rng, n = g.players.length, dark = g.edition === 'night', half = W / 2, RUN = (6.4 + W * 0.09) * g.tough(1.1, 1, 0.95), real = new Set(rivals(g));
    let locked = true, nailMs = 0, choosing = false, clock = 0, zoom: 'crowd' | 'fall' | null = null, lastSay = -9, jelly: { o: THREE.Group; wob: THREE.Object3D | null; x: number; hold: Puppet | null; t: number } | null = null;
    /** everything between two houses is shorter on a quick evening */ const Q = g.span(0.68, 1, 1);
    const talk = (key: string, p?: Player, gap = 3) => { if (g.now - lastSay < gap) return; lastSay = g.now; void g.say(key, p ? { p } : {}).catch(() => {}); };
    const bw = (m: Man) => 0.56 * SC * (1 + 0.12 * m.bricks) * (0.7 + 0.3 * m.p.body.round), mass = (m: Man) => m.p.body.heft * (1 + 0.4 * m.bricks), of = new Map<Player, Man>();
    /** the creatures of the house aim worse. Five of them against one person would otherwise nearly always have somebody in the middle */
    const solo = g.people.length < 2, loose = (p: Player) => (isHouse(p) ? (solo ? g.tough(5, 3.8, 2.8) : 1.3) : 1);
    const pace = (m: Man) => RUN * (0.55 + 0.45 * m.p.body.stride);

    // ---- everybody in a row, the leaders of the evening already with a brick to hug
    const first = leaders(g); set.reg.mood = 'sit'; const line = r.shuffle(g.players);
    g.players.forEach((p, i) => {
      const u = oldPhoto(w.puppet(p)), k = line.indexOf(p), row = ROWS > 1 ? k % 2 : 0, x = n === 1 ? 0 : (-0.5 + (k + 0.5) / n) * (W - 1), b = first[0] === p && n > 4 ? 2 : first.includes(p) ? 1 : 0;
      const m: Man = { p, u, i, x, tx: x, row, z: ROWS > 1 ? (row ? 0.95 : -0.95) : ((k % 3) - 1) * 0.22, vx: 0, imp: 0, st: 'walk', bricks: b, flats: 0, left: 0, bonks: 0, worn: 0, hits: 0, safes: 0, stun: 0, hop: 0, y: 0, hist: [], fix: null, wasIn: -1, papers: [], paperT: -1, paperX: 0, mo: { how: 0, x: 0, z: 0 }, awake: false, think: r.range(0.2, 1), aimAt: x, err: r.bell(), pick: -1, hat: null };
      for (const l of [false, true]) { const s = sheet(u, p.c, l, SC); m.papers.push(s); w.set.add(s); } develop(m.papers[0]!); develop(m.papers[1]!);
      u.scale = SC * (1 + 0.05 * b); u.place(x + (x < 0 ? -1 : 1) * W * 0.5, 0, m.z); men.push(m); of.set(p, m);
    });
    const moment = (m: Man, how: number, x: number, z: number) => { if (how < m.mo.how) return; m.mo = { how, x, z }; g.moment(m.p, how); };
    g.pads(p => ({ k: 'custom', kind: 'front', label: 'Mind the Window', sub: 'Look at the big house!', half, x: of.get(p)!.x, ride: null, lock: false, bricks: of.get(p)!.bricks, dark }));

    /** the middle of the front that is standing there, and the middle of one of its windows */
    const mid = () => (cur ? rideAt(cur.ride, (g.ms - cur.ride.t0) / 1000) : 0);
    /** in which open window is this, after everything has come to rest? -1 for none */
    const inside = (q: House, x: number, m: Man) => q.ride.xs.findIndex((d, i) => !q.ride.shut[i] && Math.abs(x - (q.ride.c + d)) <= q.ride.w - bw(m) * 0.26 + g.kind(m.p, 0, 0.35));

    g.onInput = (p, i) => {
      const m = of.get(p); if (!m || typeof i.x !== 'number' || !Number.isFinite(i.x)) return; const x = clamp(i.x, -half, half), t = i.t ?? g.ms; m.awake = true;
      if (!locked) { m.tx = x; return; } if (t >= nailMs || g.ms > nailMs + 480 || nailMs === 0) return;
      // this thumb moved before the nails went in, and its message is only just here: take the way it would have run
      const was = m.hist.reduce((a, b) => (Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a), m.hist[0] ?? [t, m.x]), far = (pace(m) * (nailMs - t)) / 1000; m.tx = x; m.fix = was[1] + clamp(x - was[1], -far, far);
    };
    g.botPlay = (p, dt, send) => {
      const m = of.get(p), b = p.bot; if (!m || !b) return true; if (!choosing || !cur) return true; m.think -= dt; if (m.think > 0) return true; m.think = 0.35 + (1 - b.speed) * 0.7 + r.next() * 0.4;
      const q = cur.ride, s = Math.max(0, (g.ms - q.t0) / 1000), k = clamp(b.skill * 0.55 + (s / q.T) * 0.6), at = lerp(rideAt(q, s), q.c, k); let x: number;
      if (m.st === 'roof') { const l = men.filter(o => o.st === 'walk'); x = l.length ? r.pick(l).x : 0; }
      else if (q.round) x = at + (m.err * (3.3 - b.skill * 3) + r.bell() * 0.3) * loose(p);
      else {
        const open = q.xs.map((_, i) => i).filter(i => !q.shut[i] || s < q.shut[i]! - 0.2), load = (i: number) => men.filter(o => o !== m && o.st === 'walk' && Math.abs(o.x - (at + q.xs[i]!)) < q.w).length, cap = Math.max(1, Math.floor((q.w * 2.2) / (2 * bw(m)))) * ROWS;
        if (m.pick < 0 || !open.includes(m.pick) || (load(m.pick) >= cap + (b.nerve > 0.5 ? 1 : 0) && r.chance(0.3))) m.pick = open.map(i => ({ i, v: Math.abs(at + q.xs[i]! - m.x) + Math.max(0, load(i) - cap + 1) * 4 + r.next() * 3 * (1.2 - b.skill) })).reduce((a, c) => (c.v < a.v ? c : a)).i;
        x = at + q.xs[m.pick]! + m.err * (1.5 - b.skill) * q.w * 0.75 + r.bell() * 0.3;
      }
      send({ x: Math.round(clamp(x, -half, half) * 100) / 100, t: g.ms }); return true;
    };

    // ---------------------------------------------------------------- everything that moves by itself
    const O3 = new THREE.Object3D();
    g.during((dt, _t) => {
      if (w.replaying) return; swayT += dt;
      const f = cur?.f, X = mid();
      if (cur && f) {
        f.o.position.x = X; f.o.rotation.x = theta; const s = (g.ms - cur.ride.t0) / 1000;
        cur.ride.xs.forEach((_, i) => { const k = shutAt(cur!.ride, i, s); shutter(f, i, k); if (cur!.ride.shut[i] && s >= cur!.ride.shut[i]! && s - dt < cur!.ride.shut[i]!) { g.play('bang', { vol: 0.6, pan: (X + cur!.ride.xs[i]!) / half * 0.7 }); g.play('boo', { vol: 0.25 }); w.shake(0.14); w.bits.burst('puff', X + cur!.ride.xs[i]!, f.y, cur!.z + 0.8, 8, { colours: DUSTY, size: 0.5 }); } });
        // where the windows will land: a patch of light on the stones
        const lamp = Math.sin(s * 1.5) * half * 0.9; if (dark && choosing) tone.uLamp.value.set(lamp, 0, 4.4, 900);
        set.patches.forEach((o, i) => { const on = choosing && i < cur!.ride.xs.length && !cur!.ride.round && shutAt(cur!.ride, i, s) < 1; o.visible = on; if (!on) return; const px = X + cur!.ride.xs[i]!; o.position.set(px, 0.09, 0); o.scale.set(cur!.ride.w * 2, f.holes[i]!.h, 1); (o.material as THREE.MeshBasicMaterial).opacity = dark ? clamp(1 - Math.abs(px - lamp) / 5) * 0.9 : 0.82 + Math.sin(swayT * 5) * 0.1; });
        if (cur.ride.round) { const fade = choosing ? clamp((cur.ride.T * 0.72 - s) * 1.5) * (dark ? clamp(1.2 - Math.abs(X - lamp) / 5) : 1) : 0; if (choosing) { set.ring.visible = fade > 0.02; set.ring.position.set(X, 0.1, 0); set.ring.scale.setScalar(cur.ride.w); (set.ring.material as THREE.MeshBasicMaterial).opacity = 0.72 * fade; } }
        set.rope.visible = f.o.visible; set.rope.position.set(X, theta > 0.3 ? 60 : f.top * Math.cos(theta) + 30, cur.z + f.top * Math.sin(theta));
      } else set.rope.visible = false;
      // the pavement has a mind of its own tonight
      if (g.edition === 'belt') { const want = choosing ? (Math.sin(clock * 0.95 + (cur?.no ?? 0) * 2) > 0 ? 1 : -1) * g.tough(2, 2.9, 3.6) : 0; if (Math.sign(want) !== Math.sign(belt) || (!want && belt)) { if (want) g.play('creak', { vol: 0.4, rate: 1.4 }); g.ups({ belt: want }); } belt = want; }
      // ---- legs and elbows
      const walkers = men.filter(m => m.st === 'walk'), shove = choosing && !cur?.ride.round;
      for (const m of walkers) {
        const x0 = m.x; m.stun = Math.max(0, m.stun - dt); let v = locked || m.stun > 0 ? 0 : clamp((m.tx - m.x) * 7, -pace(m), pace(m)); if (shove && v) for (const o of walkers) if (o !== m && o.row === m.row && (o.x - m.x) * v > 0 && Math.abs(o.x - m.x) < (bw(m) + bw(o)) * 0.97) { v *= clamp((0.42 * mass(m)) / mass(o), 0.2, 0.85); break; } // nobody runs through anybody, but the heavy ones lean harder
        if (m.fix !== null) { m.x += clamp(m.fix - m.x, -dt * 26, dt * 26); if (Math.abs(m.fix - m.x) < 0.02) m.fix = null; }
        m.x += (v + (locked ? 0 : belt) + m.imp) * dt; m.imp *= Math.exp(-6 * dt); m.vx = damp(m.vx, dt > 0 ? (m.x - x0) / dt - (locked ? 0 : belt) : 0, 16, dt);
      }
      if (shove) for (let a = 0; a < walkers.length; a++) for (let b = a + 1; b < walkers.length; b++) { const p = walkers[a]!, q = walkers[b]!; if (p.row !== q.row) continue; const d = q.x - p.x, over = bw(p) + bw(q) - Math.abs(d); if (over <= 0) continue; const s = d === 0 ? 1 : Math.sign(d), k = Math.min(over, 0.7) * 17 * dt, mp = mass(p), mq = mass(q); p.x -= (s * k * mq) / (mp + mq); q.x += (s * k * mp) / (mp + mq); if (over > 0.55 && Math.abs(p.vx - q.vx) > 4 && r.chance(dt * 3)) { p.u.jolt(-s * 0.12); q.u.jolt(s * 0.12); if (n < 13) g.play('squeak', { vol: 0.2, rate: r.range(0.8, 1.3), pan: p.x / half * 0.6 }); } }
      for (const m of men) {
        const u = m.u; if (m.st === 'off') continue; if (m.st === 'walk' || m.st === 'roof') m.x = clamp(m.x, -half, half); m.hist.push([g.ms, m.x]); if (m.hist.length > 40) m.hist.shift(); m.hop = Math.max(0, m.hop - dt * 2.2);
        if (m.st === 'roof' && f) {
          if (!locked) { const v = clamp((m.tx - m.x) * 7, -pace(m), pace(m)); m.x = clamp(m.x + v * dt, -half, half); m.vx = v; } else m.vx = 0; const R = lerp(f.top, f.top - 0.95, clamp(theta / 1.5));
          u.x = m.x; u.y = R * Math.cos(theta) + 0.3 * Math.sin(theta) + m.hop; u.z = cur!.z + R * Math.sin(theta); u.vx = m.vx; u.vy = 0; u.vz = 0; u.mood = theta > 0.05 && theta < 1.5 ? 'flail' : theta >= 1.5 ? 'cheer' : Math.abs(m.vx) > 0.6 ? 'run' : 'sit'; if (Math.abs(m.vx) > 0.4) u.face = Math.sign(m.vx); continue;
        }
        if (m.st === 'walk' || m.st === 'safe') {
          let y = Math.sin(m.hop * Math.PI) * 1.1 * SC, x = m.x; if (jelly && Math.abs(m.x - jelly.x) < 1.4 * SC && jelly.t > 0 && m.st === 'walk') { y += 1.25 * SC * (theta > 0.2 ? 0 : 1) + Math.abs(Math.sin(swayT * 7 + m.i)) * 0.25; if (!locked) m.x += Math.cos(swayT * 5.2 + m.i * 0.4) * 5.2 * dt; }
          m.y = damp(m.y, y, 22, dt); u.x = x; u.y = m.y; u.z = m.z; u.vx = m.vx; u.vy = 0; u.vz = 0; if (Math.abs(m.vx) > 0.5) u.face = Math.sign(m.vx);
          if (m.st === 'walk') u.mood = m.stun > 0 ? 'dizzy' : m.hop > 0.1 ? 'flail' : locked && cur && choosing === false && theta > 0.02 ? 'brace' : Math.abs(m.vx) > 0.7 ? 'run' : 'idle';
        }
        if (m.hat) { m.hat.x = u.x; m.hat.y = u.y + u.tall * 0.62; m.hat.z = u.z + 0.12; m.hat.visible = u.visible; }
        // on paper
        if (m.paperT >= 0) { const o = m.papers[Math.min(1, Math.max(0, m.flats - 1))]!; m.paperT += dt; const t = m.paperT; o.visible = true; const up = Math.max(0, t - 0.75); o.position.set(m.paperX + Math.sin(t * 5 + m.i) * 0.5 * up, 0.05 + up * up * 26, 1.2 + (m.i % 3) * 0.35); o.scale.set(1, clamp(t * 5) * (1 + Math.sin(t * 16) * 0.12 * Math.max(0, 1 - t)), 1); o.rotation.set(-0.08, Math.sin(t * 6 + m.i) * 0.5 + up * 7, Math.sin(t * 9 + m.i * 2) * 0.16); if (t > 2.2) { o.visible = false; m.paperT = -1; } }
      }
      // ---- bricks under both arms: whoever has many is wide
      let c = 0; for (const m of men) if (m.u.visible && m.st !== 'off' && m.u.scale > 0.1 && bloomR < 0) for (let j = 0; j < Math.min(6, m.bricks); j++) { const s = j % 2 ? 1 : -1, z = m.u.scale / (1 + 0.05 * m.bricks), k = z * 0.92; O3.position.set(m.u.x + s * (0.36 + m.u.w * 0.3) * z, m.u.y + (0.58 + Math.floor(j / 2) * 0.27) * z + Math.sin(swayT * 9 + m.i) * 0.03, m.u.z + 0.16); O3.rotation.set(0, 0, s * 0.08); O3.scale.setScalar(k * 0.72); O3.updateMatrix(); set.bricks.setMatrixAt(c++, O3.matrix); }
      set.bricks.count = c; set.bricks.instanceMatrix.needsUpdate = true;
      if (jelly) { jelly.t += dt; const s = 1 + Math.sin(swayT * 9) * 0.07; if (jelly.wob) jelly.wob.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); if (jelly.hold) jelly.hold.place(jelly.x + 1.5 * SC, jelly.o.position.y + 0.1, 1.4); }
    });
    // every phone stays with its own contestant
    w.own = u => zoom === 'crowd' && cur?.style === 'town' ? (choosing ? { x: u.x * 0.6, y: VH * 0.72, z: DIST * 0.6, lx: u.x * 0.6, ly: VH * 0.27, lz: -1, fov: 40 } : null) : zoom === 'crowd' && u.y > 4 * SC ? { x: u.x * 0.6, y: u.y * 0.6 + 2, z: u.y * 1.75 + 6, lx: u.x * 0.6, ly: u.y * 0.53, lz: 0, fov: 36 } : zoom === 'crowd' ? { x: u.x * 0.86, y: 4 * SC, z: 13.5 * SC + 2, lx: u.x * 0.86, ly: 2.9 * SC, lz: 0, fov: 34 } : zoom === 'fall' ? { x: u.x * 0.9 + 5.5 * SC, y: 8.6 * SC, z: 11 * SC, lx: u.x * 0.94, ly: 0.7, lz: 0.6, fov: 34 } : null;

    // ---------------------------------------------------------------- things that go wrong on purpose
    const honk = (t: Nasty) => {
      const dir = r.chance(0.5) ? 1 : -1, u = w.extra(GOOSE, '#ff7f1f'), sp = Math.max(6, W / 3.4), hit = new Set<Man>(), who = t.by ? rider(g, t.by, 0.55 * SC) : null; u.scale = 1.15 * SC; u.face = dir; u.mood = 'run'; let x = -dir * (half + 5), honked = 0; u.place(x, 0, 1.9); blame(g, t, u, 4); g.play('horn', { rate: 1.5, pan: -dir * 0.8 });
      g.during(dt => {
        x += dir * sp * dt; u.x = x; u.y = Math.abs(Math.sin(x * 1.6)) * 0.35; u.z = 1.9; u.vx = dir * sp; if (who) { who.x = x - dir * 0.2; who.y = u.y + u.tall * 0.72; who.z = 1.8; who.face = dir; who.vx = 0; } if (Math.abs(x - honked) > 4.5) { honked = x; g.play('horn', { rate: 1.45 + r.next() * 0.3, vol: 0.6, pan: (x / half) * 0.7 }); }
        for (const m of men) if (m.st === 'walk' && !hit.has(m) && !locked && Math.abs(m.x - (x + dir * 0.8)) < 0.9) { hit.add(m); m.imp += dir * 1.75 * 6; m.hop = 1; m.stun = 0.35; m.u.punch(0.3); g.play('boing', { vol: 0.35, rate: r.range(0.9, 1.3), pan: (x / half) * 0.7 }); w.bits.burst('feather', m.x, 1.6, 1, 5, { colours: ['#ffffff', '#f4f0e6'] }); g.fx(m.p, { m: 'HONK!', v: [50, 30, 50], ms: 700 }); if (r.chance(0.5)) m.bonks++; }
        if (Math.abs(x) > half + 7 && Math.sign(x) === dir) { w.removePuppet(u); if (who) w.removePuppet(who); return true; } return false;
      });
    };
    const wobble = (t: Nasty, q: House) => {
      const ok = q.ride.xs.map((_, i) => i).filter(i => !q.ride.shut[i]), x = q.ride.c + q.ride.xs[r.pick(ok)]!, o = trapJelly(t.by ? t.by.name : 'mistake'); o.scale.setScalar(SC * 1.1); w.add(o, x, 16, 0); if (jelly) { w.set.remove(jelly.o); if (jelly.hold) w.removePuppet(jelly.hold); } const mine = { o: o as THREE.Group, wob: o.getObjectByName('wob') ?? null, x, hold: t.by ? rider(g, t.by, 0.55 * SC) : null, t: -1.15 }; jelly = mine; blame(g, t); g.play('whistle', { rate: 0.8 });
      set.shade.visible = true; let down = false;
      g.during(() => { if (jelly !== mine) return true; const k = clamp((mine.t + 1.15) / 1.15); o.position.y = 16 * (1 - k * k); if (!down) { set.shade.position.x = x; set.shade.scale.setScalar(0.4 + k * 1.5 * SC); } if (k >= 1 && !down) { down = true; set.shade.visible = false; g.play('splat'); g.play('boing', { rate: 0.6 }); w.shake(0.2); for (const m of men) if (m.st === 'walk' && Math.abs(m.x - x) < 1.4 * SC) { m.hop = 1; m.u.punch(-0.4); g.fx(m.p, { m: 'WOBBLE!', sub: 'You are on a jelly', v: [40, 40, 40, 40, 40], ms: 1100 }); } } return false; });
    };
    const plonk = (t: Nasty) => {
      const l = men.filter(m => m.st === 'walk'); if (!l.length) return; const m0 = l.reduce((a, b) => { const c = (z: Man) => l.filter(o => Math.abs(o.x - z.x) < 1.6).length; return c(b) > c(a) ? b : a; }), x = clamp(m0.x, -half + 1, half - 1), top = VH * 0.62; set.crate.visible = set.shade.visible = true; set.crate.position.set(x, top, 1); set.shade.position.x = x; set.shade.position.z = 0.4;
      const who = t.by ? rider(g, t.by, 0.6 * SC) : null; blame(g, t, who ?? undefined); g.play('creak'); let at = 0, done = false;
      g.during(dt => {
        at += dt; const k = clamp(at / 1.6), d = clamp((at - 1.6) / 0.32); set.shade.scale.setScalar((0.35 + k * 1.35) * SC); set.crate.rotation.z = Math.sin(at * 6) * 0.07 * (1 - d); set.crate.position.y = top * (1 - d * d); if (who) { who.place(x, set.crate.position.y + 2.1 * SC, 1.1); }
        if (d >= 1 && !done) {
          done = true; set.crate.visible = set.shade.visible = false; g.play('crash'); g.play('chime', { rate: 0.4 }); g.play('chime', { rate: 0.53, delay: 0.05 }); w.shake(0.4); w.bits.burst('paper', x, 1.4, 1.2, 26, { colours: ['#c99b62', '#a9743f', '#f3e6c8'], speed: 7, size: 0.5 }); w.bits.burst('note', x, 2.4, 1.4, 8, { colours: ['#1d1a26'], speed: 4 });
          const near = men.filter(m => m.st === 'walk' && Math.abs(m.x - x) < 1.55 * SC).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x) || a.i - b.i), m = locked ? undefined : near[0];
          if (m && !m.hat) { const u = w.extra(PIANO, '#6a3f24'); u.scale = 0.95 * SC; u.mood = 'sit'; m.hat = u; m.stun = 2; m.worn++; m.u.punch(-0.6); u.place(m.x, 1.4 * SC, m.z + 0.1); g.spot(m.p); moment(m, 2, m.x, 1.5); g.fx(m.p, { m: 'PLONK!', sub: 'You are wearing a piano', v: [120], s: 'thud', ms: 1500 }); }
          else if (!m) { const u = w.extra(PIANO, '#6a3f24'); u.scale = 0.95 * SC; u.mood = 'dizzy'; u.place(x, 0, 1.6); g.later(1.6, () => w.removePuppet(u)); }
          if (!locked) for (const o of near.slice(1)) { o.imp += Math.sign(o.x - x || 1) * 9; o.hop = 0.8; }
        }
        if (at > 2.6 && who) { w.removePuppet(who); return true; } return at > 2.6;
      });
    };
    const spring = (t: Nasty, q: House) => { if (t.what === 'goose') honk(t); else if (t.what === 'jelly') wobble(t, q); else plonk(t); };

    // ---- all tonight's traps, spread over the choosing in every house but the last
    const early = houses.filter(q => q.style !== 'town'), total = early.reduce((s, q) => s + q.secs, 0), plan = new Map<House, { t: Nasty; at: number }[]>(early.map(q => [q, []]));
    for (const t of nasties(g, 3.2, total - 3, 4)) { let at = t.at, q = early[0]!; for (const e of early) { q = e; if (at <= e.secs) break; if (e !== early[early.length - 1]) at -= e.secs; } plan.get(q)!.push({ t, at: clamp(at, 0.8, q.secs - 3.3) }); }

    /** a small family keeps its names all the time, in a crowd they would hide the faces */
    const names = (l = men, how: 'over' | 'sides' = 'over') => { const here = l.filter(m => m.st !== 'off'); if (n <= 6 && how === 'over') { for (const m of here) w.tag(m.u, m.p.name, { c: m.p.c, size: 0.95 }); return; } const mine = here.find(m => m.p === w.owner); if (mine) w.tag(mine.u, mine.p.name, { c: mine.p.c, size: 0.95 }); else if (!w.owner) for (const m of here) w.untag(m.u); if (!w.owner) flags.show(here.map(m => ({ u: m.u, text: m.p.name, c: m.p.c })), how, n > 12 ? 34 : 40, how === 'over' ? 3.4 : 99); };
    /** nobody's shoes lie on top of anybody else's: a little further apart, in the same order. `gap` keeps a place in the middle free */
    const apart = (l: Man[], step: number, keep?: number, gap = 0) => { const o = [...l].sort((a, b) => a.x - b.x || a.i - b.i), x = o.map(m => m.x); for (let k = 0; k < 40; k++) { for (let i = 1; i < x.length; i++) { const d = step - (x[i]! - x[i - 1]!); if (d > 0) { x[i - 1]! -= d / 2; x[i]! += d / 2; } } if (keep !== undefined) for (let i = 0; i < x.length; i++) { const d = x[i]! - keep; if (Math.abs(d) < gap) x[i] = keep + (o[i]!.x < keep || (o[i]!.x === keep && i % 2) ? -gap : gap); } } return new Map(o.map((m, i) => [m, clamp(x[i]!, -half - 2.5, half + 2.5)])); };

    // ---------------------------------------------------------------- pictures
    const wide = (q: House, secs: number) => { zoom = 'crowd'; if (q.style === 'town') w.look({ x: 0, y: VH * 0.84, z: DIST * 0.8, lx: 0, ly: VH * 0.33, lz: -1, fov: 38 }, secs); else w.look({ x: 0, y: VH * 0.38, z: DIST, lx: 0, ly: VH * 0.27, lz: 0, fov: 30 }, secs); };
    const above = (q: House, side: number, secs: number) => { zoom = 'fall'; void q; w.look({ x: side * W * 0.4, y: W * 0.56 + 3, z: W * 0.68 + 6, lx: 0, ly: 0.4, lz: 0.2, fov: 32 }, secs); };
    const title = async (q: House) => { plate.replaceChildren(h('div', { style: 'position:absolute;inset:calc(46*var(--u));border:calc(5*var(--u)) double #f6e7c4;border-radius:calc(18*var(--u))' }), h('div', { style: 'font-size:calc(52*var(--u));opacity:.8' }, q.style === 'town' ? 'The last house' : `House ${words(q.no)}`), h('div', { style: 'font-size:calc(150*var(--u));line-height:1.15' }, q.card), h('div', { style: 'font-size:calc(62*var(--u))' }, q.sub)); plate.style.display = 'flex'; };

    /** Puts a front up, says where everybody is, and lets the camera run up to the roof and down again. */
    const raise = async (q: House, plateFor: number) => {
      for (const o of houses) if (o !== q && o.f.o.scale.x > 0.99) o.f.o.visible = false; if (jelly) { w.set.remove(jelly.o); if (jelly.hold) w.removePuppet(jelly.hold); jelly = null; }
      theta = 0; cur = q; q.ride.t0 = g.ms + 60000; q.f.o.visible = true; q.f.o.position.set(0, 0, q.z); fog(0);
      for (const m of men) { shoes.hide(m.i); if (m.hat) { w.removePuppet(m.hat); m.hat = null; } m.paperT = -1; for (const s of m.papers) s.visible = false; if (m.st === 'off') continue; m.u.visible = true; m.u.scale = SC * (1 + 0.05 * m.bricks); m.wasIn = -1; m.pick = -1; m.err = r.bell(); m.stun = m.imp = 0; m.fix = null; m.tx = m.x; m.u.turn = 0; m.u.spin = 0; }
      if (plateFor) await g.wait(plateFor); plate.style.display = 'none';
    };
    const tour = async (q: House, secs: number) => {
      const y = q.f.y, x = rideAt(q.ride, 0) * 0.5; zoom = 'crowd'; w.look({ x: x * 0.5 + 2, y: 1.6, z: 9, lx: x * 0.5, ly: 2.2, lz: q.z, fov: 40 }, 0); w.look({ x: x + 1, y: y * 0.75, z: q.z + 12 + W * 0.24, lx: x, ly: y + 0.8, lz: q.z, fov: 42 }, secs * 0.5); g.play('whoosh', { rate: 0.7 }); await g.wait(secs * 0.56); wide(q, secs * 0.44); await g.wait(secs * 0.44);
    };
    const live = (q: House, secs: number) => {
      q.ride.t0 = g.ms + secs * 1000; locked = false; nailMs = 0; g.ups(p => { const m = of.get(p)!, up = m.st === 'roof'; return { ride: q.ride, x: m.x, lock: false, roof: up, bricks: m.bricks, label: m.st === 'off' ? 'Stage crew' : up ? 'Drop your flowerpot!' : q.ride.round ? 'Under the round window!' : 'Get under a window!', sub: m.st === 'off' ? 'You hold the rope' : up ? 'Slide over somebody' : q.ride.round && m.bricks ? `${m.bricks === 1 ? 'Your brick' : `Your ${words(m.bricks)} bricks`}: ${m.bricks * BRICK} cm closer` : 'Slide your shoes' }; });
    };
    const nail = () => {
      locked = true; choosing = false; nailMs = g.ms; flags.hide(); g.hud.timer(null); g.ups(p => ({ lock: true, label: 'Nailed down!', sub: of.get(p)!.st === 'roof' ? 'There goes your pot' : 'Hold still. Hold your breath' })); for (let i = 0; i < 3; i++) g.play('stamp', { delay: i * 0.09, vol: 0.8 }); g.fx(g.players, { v: [40, 60, 40] }); for (const m of men) if (m.st === 'walk') { m.u.punch(-0.35); w.bits.burst('puff', m.x, 0.15, m.z + 0.3, 2, { colours: DUSTY, size: 0.3, speed: 2 }); }
    };

    /** One house, from the first step to the shoes. */
    const act = async (q: House) => {
      const f = q.f, side = r.chance(0.5) ? 1 : -1, no = q.no - 1; g.sound.hurry(1 + no * g.span(0.16, 0.12, 0.08)); sounds = 1; g.sound.dip(1, 0.2); dimTo = dark ? 1 : 0;
      live(q, 1.05 * Q); const roofs = men.filter(m => m.st === 'roof'); if (roofs.length) g.later(1.4, () => talk('front.roof')); else if (no === 0) g.later(1.2, () => talk('front.look'));
      await tour(q, 1.45 * Q); choosing = true; if (no === 0) g.hud.prompt('Stand where the window will land!', undefined, true); names(); g.hud.timer(g.now + q.secs);
      const todo = [...(plan.get(q) ?? [])]; let beep = 3;
      await g.loop(dt => {
        clock += dt; const s = (g.ms - q.ride.t0) / 1000; while (todo.length && s >= todo[0]!.at) spring(todo.shift()!.t, q); if (no === 0 && s > 3.4) g.hud.prompt(null);
        for (const m of men) if (m.st === 'walk' && s > q.secs - 1.6 && s < q.secs - 0.5 && inside(q, m.x, m) >= 0) m.wasIn = 1; if (q.secs - s < beep && beep > 0) { g.play('tick', { rate: 1.3 - beep * 0.1 }); beep--; } return s >= q.secs;
      });
      nail(); talk('front.nail', undefined, 5); if (w.owner) names(men.filter(m => m.p === w.owner));
      // ---- flowerpots
      await g.wait(0.42); const drops = roofs.map(m => ({ m, x: m.x, z: 0 })); drops.forEach(d => { const o = set.pots[d.m.i]!; o.visible = true; d.m.u.punch(0.3); d.m.hop = 0; }); if (drops.length) g.play('whistle', { vol: 0.5, rate: 1.2 });
      if (drops.length) { await g.loop((_, t) => { const k = clamp(t / 0.5); for (const d of drops) { const o = set.pots[d.m.i]!; o.position.set(d.x, f.top * (1 - k * k) + 1.8 * SC * k * k, lerp(q.z, d.z + 0.3, k)); o.rotation.z = t * 5; } return k >= 1; });
        let told = 0; for (const d of drops) { set.pots[d.m.i]!.visible = false; w.bits.burst('paper', d.x, 1.6 * SC, 0.8, 7, { colours: ['#c4693f', '#7b4b2d', '#f56fae', '#4d7a3a'], speed: 4, size: 0.3 }); const v = men.filter(m => m.st === 'walk' && Math.abs(m.x - d.x) < 0.85 * SC).sort((a, b) => Math.abs(a.x - d.x) - Math.abs(b.x - d.x) || a.i - b.i)[0]; g.play(v ? 'thud' : 'crack', { pan: d.x / half * 0.7, vol: 0.7 }); if (v) { v.imp += (v.x >= d.x ? 1 : -1) * 1.15 * SC * 6; v.hop = 0.5; v.stun = 1; v.bonks++; d.m.hits++; v.u.punch(-0.5); if (told++ < 4) w.tag(d.m.u, `Bonk! ${v.p.name}`, { c: d.m.p.c, secs: 1.6 }); g.fx(v.p, { m: 'BONK!', sub: `A flowerpot from ${d.m.p.name}`, v: [90], s: 'thud', ms: 1300 }); if (d.m.hits < 3) g.bonus(d.m.p, 50, `You hit ${v.p.name}`); d.m.bricks++; g.up(d.m.p, { label: `You got ${v.p.name}!`, sub: 'And a brick for you', bricks: d.m.bricks }); } } }
      // ---- it comes to rest, and then the rope
      g.sound.dip(0.15, 0.3); await g.loop(() => (g.ms - q.ride.t0) / 1000 >= q.ride.rest); if (q.ride.a || q.ride.b) { g.play('thud', { vol: 0.5, rate: 0.7 }); w.shake(0.12); } g.play('creak'); above(q, side, 0.7); await g.wait(0.5); g.play('crack'); g.sound.dip(0, 0.1); sounds = 0; g.play('gasp', { vol: 0.7 }); set.reg.mood = 'cheer';
      await tip(q, 1.12 + no * 0.09); land(q);
    };
    /** down it comes */
    const tip = (q: House, secs: number) => { g.play('wind', { vol: 0.5 }); void q; return g.loop((_, t) => { const k = clamp(t / secs); theta = (Math.PI / 2) * (0.1 * k + 0.9 * k ** 3.1); return k >= 1; }); };
    const edge = (q: House) => q.f.top - q.f.y;
    const flatten = (l: Man[], q: House, how: (m: Man) => number) => { const at = apart(l, 1.55 * SC); for (const m of l) { m.st = 'flat'; m.flats++; m.u.visible = false; if (m.hat) m.hat.visible = false; const x = at.get(m)!; shoes.put(m.i, x, edge(q) - 0.1); moment(m, how(m), x, edge(q) - 0.1); m.paperX = x; } };
    const land = (q: House) => {
      theta = Math.PI / 2; g.play('crash'); g.play('bang'); g.play('thud', { rate: 0.5 }); w.shake(0.75); w.hitstop(0.08); fog(1); if (jelly) jelly.o.scale.y *= 0.2; for (let i = 0; i < 9; i++) w.bits.burst('puff', (i / 8 - 0.5) * (W + 6), 0.4, edge(q) + 0.8, 7, { colours: DUSTY, speed: 6, size: 1.1, life: 1.3 });
      const under: Man[] = []; for (const m of men) if (m.st === 'walk') { const i = inside(q, m.x, m); if (i >= 0) { m.st = 'safe'; m.safes++; const c = q.ride.c + q.ride.xs[i]!, k = Math.max(0, q.ride.w - 0.62 * SC); m.x = clamp(m.x, c - k, c + k); m.vx = 0; m.u.mood = 'freeze'; } else { if (m.wasIn > 0) m.left++; under.push(m); } } flatten(under, q, m => (m.wasIn > 0 ? 3 : 1));
    };
    /** the dust goes, and people see who is left */
    const aftermath = async (q: House, last: boolean) => {
      const safe = men.filter(m => m.st === 'safe'), gone = men.filter(m => m.st === 'flat'), oops = gone.filter(m => m.wasIn > 0 && !m.p.extra); dimTo = 0;
      await g.loop((_, t) => { fog(1 - smooth((t - 0.3) / 0.75)); return t > 0.85; }); fog(0);
      for (const m of gone) { g.up(m.p, { label: 'Flat!', sub: 'You are very thin now' }); g.fx(m.p, { m: 'FLAT!', sub: m.wasIn > 0 ? 'You were in it!' : undefined, v: [180], s: 'thud', ms: 1300 }); }
      // one by one, those who are still standing open their eyes. They get a real brick to hug
      if (safe.length) g.play('ooh', { vol: 0.6 }); else { g.play('aww'); talk('front.none', undefined, 0); }
      safe.sort((a, b) => a.x - b.x).forEach((m, i) => g.later(0.12 + Math.min(0.09, 0.7 / safe.length) * i, () => { m.u.mood = 'cheer'; m.bricks++; m.u.punch(0.3); m.u.scale = SC * (1 + 0.05 * m.bricks); g.sound.ladder(i, 0.45); w.bits.burst('spark', m.x, 2.4 * SC, 0.6, 6, { colours: ['#fff6c8'] }); if (safe.length <= 10) w.tag(m.u, m.p.name, { c: m.p.c, secs: 2 }); g.up(m.p, { label: 'Untouched!', sub: 'Here is a brick to hug', bricks: m.bricks }); g.fx(m.p, { m: 'BRICK!', sub: 'Nobody pushes you now', v: [30, 30, 30], s: 'coin', ms: 1300 }); }));
      const who = oops.length ? r.pick(oops) : null, star = safe.filter(m => !m.p.extra); if (who && r.chance(0.55)) { g.later(0.5, () => { w.shake(0.05); talk('front.left', who.p, 0); }); } else if (star.length && r.chance(0.6)) { const m = star.reduce((a, b) => (b.p.spot < a.p.spot ? b : a)); m.p.spot++; g.later(0.4, () => talk('front.in', m.p, 0)); } else if (safe.length) g.later(0.4, () => talk('front.bang', undefined, 0));
      await g.wait(1.15 * Q);
      // ---- the wall goes up again, and there they are: on paper
      const y0 = q.f.o.position.y; g.play('stretch', { vol: 0.5 }); for (const m of men) { if (m.st === 'flat') { shoes.hide(m.i); m.paperT = 0; } if (m.st === 'roof') { m.st = 'walk'; m.hop = 1; m.y = 1; } } if (gone.length) { g.play('paper'); g.play('paper', { delay: 0.15 }); g.play('laugh', { vol: 0.6, delay: 0.3 }); }
      await g.loop((_, t) => { q.f.o.position.y = y0 + t * t * 46; return t > (last ? 0.9 : 1.05); }); q.f.o.visible = false; q.f.o.position.y = 0; cur = null; theta = 0; for (const m of safe) m.st = 'walk';
      return gone;
    };
    /** who goes up to the roof with a flowerpot. Never more than half of everybody, or nobody would be left to drop them on */
    const seats = (gone: Man[], q: House, next: House) => {
      const room = next.style === 'town' ? 0 : Math.floor(n * 0.5), far = (m: Man) => Math.min(...q.ride.xs.map((d, i) => (q.ride.shut[i] ? 99 : Math.abs(m.x - q.ride.c - d)))), up = new Set([...gone].sort((a, b) => far(b) - far(a) || a.i - b.i).slice(0, room)); for (const m of gone) { m.st = up.has(m) ? 'roof' : 'walk'; m.y = 0; }
    };

    // ================================================================ the show
    const town = houses[houses.length - 1]!, one = houses[0]!;
    // coloured shoes in a brown world, marching in. Then up, up, up the biggest house there is, and down again
    cur = town; town.ride.t0 = g.ms + 60000; town.f.o.visible = true; locked = false; for (const m of men) { const x = m.x; m.x = clamp(x + (x < 0 ? -1 : 1) * W * 0.42, -half, half); m.tx = x; } g.play('go', { vol: 0.5 });
    const back = town.ride; town.ride = { ...back, a: 0, b: 0, c: 0 }; w.look({ x: -1.5, y: 0.75 * SC, z: 8.5, lx: 0, ly: 0.75 * SC, lz: 0, fov: 34 }, 0); await g.wait(0.9);
    g.play('whoosh', { rate: 0.6 }); g.play('ooh', { delay: 0.5 }); w.look({ x: 3, y: town.f.y * 0.9, z: town.z + 17, lx: 0, ly: town.f.y + 2.2, lz: town.z, fov: 46 }, 1.45); await g.wait(1.6); wide(town, 0.8); await g.wait(0.65 * Q); town.ride = back; town.f.o.visible = false; cur = null;
    await title(one); g.play('paper'); await raise(one, 1.05 * Q); g.play('thud'); await act(one);
    for (let i = 1; i < houses.length; i++) {
      const q = houses[i]!, was = houses[i - 1]!, gone = await aftermath(was, q.style === 'town'); seats(gone, was, q);
      if (q.style === 'town') { // the house creatures have been asked to help with the rope
        const crew = men.filter(m => !real.has(m.p)); if (crew.length && real.size > 1) { for (const m of crew) { m.st = 'off'; m.u.mood = 'run'; const d = m.x < 0 ? -1 : 1; m.u.face = d; m.u.visible = true; w.tag(m.u, 'Stage crew', { c: '#5a3a22', secs: 1.4, size: 0.9 }); } g.play('whistle'); await g.loop((dt, t) => { for (const m of crew) { const d = m.x < 0 ? -1 : 1; m.u.x += d * dt * (W * 0.85); m.u.y = 0; m.u.z = m.z; m.u.vx = d * 9; } return t > 0.95; }); for (const m of crew) m.u.visible = false; }
        // the round window lands where nobody is standing yet, and least of all where somebody has been standing all evening without lifting a thumb
        { const far = (c: number) => Math.min(9, ...men.filter(m => m.st !== 'off').map(m => Math.abs(m.x - c) * (m.awake ? 2 : 1))); town.ride.c = Array.from({ length: 6 }, () => r.range(-0.3, 0.3) * W).reduce((a, b) => (far(b) > far(a) ? b : a)); }
        // the houses that have fallen are put up again as a street, far behind
        houses.slice(-4, -1).forEach((o, k, l) => { o.f.o.scale.setScalar(0.62); o.f.o.rotation.set(0, 0, 0); { const d = k % 2 ? 1 : -1; o.f.o.position.set(town.ride.c + d * (W * (o.f.wide / W) * 0.31 + 5) + (k === 2 ? d * W * 1.1 : 0), 0, town.z - 6 - k * 1.5); } void l; o.f.o.visible = true; o.ride.shut.forEach((_, j) => shutter(o.f, j, 0)); });
      }
      await title(q); g.play('paper'); await raise(q, (q.style === 'town' ? 1.35 : 1) * Q); g.play('thud', { rate: 0.7 }); w.shake(0.3); if (q.style !== 'town') await act(q);
    }
    await finale();

    /** The Town Hall. One round window. */
    async function finale() {
      const q = town, f = q.f, on = men.filter(m => m.st === 'walk'); g.sound.hurry(g.span(1.35, 1.42, 1.5)); sounds = 1; g.sound.dip(1, 0.2); dimTo = dark ? 1 : 0; talk('front.town', undefined, 0); 
      // everybody wants the same spot. So they stand one behind the other, a queue that reaches back to the front door, and from a little higher up every face can be seen
      const L = on.length, thin = L <= 12 ? 1 : L <= 20 ? 0.92 : 0.86, deep = Math.min(8.6, (L - 1) * 1.05); r.shuffle(on).forEach((m, i) => { m.z = L < 2 ? 0 : 1.9 - Math.max(0, 1.4 - deep * 0.5) - (deep * i) / (L - 1); m.u.scale *= thin; });
      live(q, 1.6 * Q); if (on.some(m => m.bricks)) g.hud.prompt('Closest to the middle wins', `Every brick brings you ${BRICK} cm closer`, true); await tour(q, 2.1 * Q); choosing = true; names(on, n > 12 ? 'sides' : 'over'); g.hud.timer(g.now + q.secs); let beep = 5, side0 = n <= 4 || n > 12;
      await g.loop(dt => { clock += dt; const s = (g.ms - q.ride.t0) / 1000; if (s > 1.1) g.hud.prompt(null); { const X = mid(), k = smooth((s - 0.8) / 2.6); if (s > 0.8) w.chase({ x: X * 0.62 * k, y: VH * 0.84, z: DIST * 0.8, lx: X * 0.62 * k, ly: VH * lerp(0.33, 0.37, k), lz: -1, fov: lerp(38, n > 12 ? 32 : 33.5, k) }, 5); } if (s > 1.7 && !side0) { side0 = true; if (!w.owner) { for (const m of on) w.untag(m.u); names(on, 'sides'); } } if (q.secs - s < beep && beep > 0) { g.play('tick', { rate: 1.4 - beep * 0.08 }); beep--; } return s >= q.secs; });
      nail(); set.ring.visible = false; g.sound.dip(0, 0.15); sounds = 0; for (const m of men) if (m.p !== w.owner) w.untag(m.u); flags.hide(); const mine = on.find(m => m.p === w.owner), me = () => { if (mine) w.tag(mine.u, mine.p.name, { c: mine.p.c, size: 0.95 }); };
      // the pianist has seen enough
      const b = set.band; b.face = -1; b.mood = 'run'; g.during(dt => { b.x -= dt * 1.9; b.vx = -2; b.y = Math.abs(Math.sin(b.x * 3)) * 0.12; return b.x < -W; });
      g.play('creak', { rate: 0.8 }); await g.loop(() => (g.ms - q.ride.t0) / 1000 >= q.ride.rest); g.play('thud', { vol: 0.6, rate: 0.6 }); w.shake(0.15); await g.wait(0.25);
      const wx = q.ride.c;
      // ---- who is it? Decided before it lands: whoever is closest to the middle, to the centimetre
      const race = on.filter(m => real.has(m.p)).map(m => { const raw = Math.abs(m.x - wx) * CM; return { m, raw, v: raw - m.bricks * BRICK - g.kind(m.p, 0, 12), cm: 0 }; }).map(e => ({ ...e, cm: Math.max(0, Math.round(e.v)) })).sort((a, b) => a.v - b.v || b.m.bricks - a.m.bricks || a.m.p.score - b.m.p.score || a.m.i - b.m.i), top = race[0]!, champ = top.m, stands = top.raw / CM < q.ride.w - 0.12 * SC;
      // it leans. It stops. It leans back, and three names hang in the air: it is one of these
      const last = race.slice(0, Math.min(3, race.length)); for (const e of race) g.up(e.m.p, last.includes(e) && race.length > 3 ? { label: 'In the last three!', sub: 'Do not even blink' } : { label: 'Look up!', sub: 'Here it comes' });
      if (race.length > 1) g.later(0.75, () => { if (mine && last.some(e => e.m === mine)) w.untag(mine.u); flags.show(last.map(e => ({ u: e.m.u, text: e.m.p.name, c: e.m.p.c })), 'over', 60, 99); for (const e of last) { e.m.u.punch(0.25); e.m.hop = 0.55; } g.play('drum', { vol: 0.5 }); });
      zoom = 'crowd'; { const d = wx > 0 ? -1 : 1; w.look({ x: wx + d * W * 0.45, y: 1.3 * SC, z: W * 0.29 + 2, lx: wx - d * W * 0.02, ly: VH * 0.3, lz: -f.y * 0.3, fov: 46 }, 0.8); }; g.play('creak', { rate: 0.55 }); g.play('gasp', { delay: 0.35 }); await g.loop((_, t) => { theta = 0.24 * smooth(t / 1); return t > 1.2; });
      g.play('creak', { rate: 0.75 }); await g.loop((_, t) => { theta = lerp(0.24, 0.015, smooth(t / 0.75)); return t > 0.8; }); g.play('thud', { vol: 0.3, rate: 0.6 }); g.play('aww', { vol: 0.35, delay: 0.1 }); talk('front.hush', undefined, 0); await g.wait(1.15 * Q);
      // the last straw
      flags.hide(); me(); zoom = null; const cx = wx + f.perch[0], cy = f.perch[1], cz = q.z + 0.75; w.look({ x: cx + 2.5, y: cy + 0.8, z: q.z + 11, lx: cx, ly: cy + 0.4, lz: q.z, fov: 32 }, 0); sparrow.visible = true; sparrow.mood = 'float'; sparrow.face = -1; sparrow.place(cx + 7, cy + 4, cz + 2); g.play('squeak', { rate: 1.9, vol: 0.4 });
      await g.loop((_, t) => { const k = smooth(t / 1.05); sparrow.x = lerp(cx + 7, cx, k); sparrow.y = lerp(cy + 4, cy, k) + Math.sin(t * 22) * 0.12 * (1 - k); sparrow.z = lerp(cz + 2, cz, k); sparrow.vx = -5 * (1 - k); return k >= 1; }); sparrow.mood = 'idle'; sparrow.vx = 0; sparrow.punch(-0.3); g.play('step', { vol: 0.8 }); await g.wait(0.6); g.play('tock'); await g.loop((_, t) => { theta = 0.015 + 0.05 * smooth(t / 0.4); sparrow.y = cy * Math.cos(theta) + 0.1; sparrow.z = cz + cy * Math.sin(theta); return t > 0.45; }); g.play('crack');

      // ---- down, slowly, with a circle of light that slides over everybody
      const side = wx > 0 ? -1 : 1; w.look({ x: wx + side * W * 0.3, y: W * 0.26 + 2.5, z: W * 0.38 + 4, lx: wx * 0.85, ly: 1.8, lz: -1.5, fov: 34 }, 0); w.look({ x: wx + side * W * 0.21, y: W * 0.21 + 2.5, z: W * 0.25 + 4, lx: wx, ly: 1.2, lz: -0.6, fov: 33 }, 2.8); g.play('wind', { vol: 0.7, rate: 0.6 }); g.play('roll', { vol: 0.35 }); tone.uDim.value = dimTo = 1; const from = theta, fall = 2.8; set.beam.visible = set.ring.visible = true;
      await g.loop((_, t) => {
        const k = clamp(t / fall); theta = from + (Math.PI / 2 - from) * (0.22 * k + 0.78 * k ** 2.6); const z = q.z + f.y * Math.sin(theta), y = f.y * Math.cos(theta), R = q.ride.w; tone.uLamp.value.set(wx, z, R * 1.25, R * 1.25); set.ring.position.set(wx, 0.1, z); set.ring.scale.set(R * 1.05, R * 1.05, 1); (set.ring.material as THREE.MeshBasicMaterial).opacity = 0.75; set.beam.position.set(wx, y / 2, z); set.beam.scale.set(R, Math.max(0.1, y), R * Math.max(0.12, Math.sin(theta)));
        sparrow.y = cy * Math.cos(theta) + 0.6 + k * 3; sparrow.z = cz + cy * Math.sin(theta); sparrow.mood = 'float'; for (const m of on) { m.u.mood = k > 0.75 ? 'brace' : 'freeze'; if (Math.abs(m.x - wx) < R + 1) m.u.turn = 0; } return k >= 1;
      });
      // ---- BANG. And then two seconds of nothing at all
      theta = Math.PI / 2; set.beam.visible = set.ring.visible = sparrow.visible = false; g.play('crash'); g.play('bang', { rate: 0.8 }); g.play('thud', { rate: 0.4 }); w.shake(1); w.hitstop(0.1); g.fx(g.players, { v: [300], ms: 300 }); fog(1); g.sound.dip(0, 0.01); const z1 = edge(q) - 0.1;
      if (stands) { champ.st = 'safe'; champ.u.visible = true; champ.u.mood = 'freeze'; champ.z = 0.1; champ.vx = 0; const free = Math.max(0, q.ride.w - 0.85 * SC); champ.x = clamp(champ.x, wx - free, wx + free); } flatten(on.filter(m => m !== champ || !stands), q, m => (m.left ? 2 : 1)); dimTo = 0; tone.uDim.value = 0; champ.u.face = 1; set.sun.position.set(wx, 15, -48); for (const o of houses) if (o !== q) o.f.o.visible = true;
      const rank = new Map(race.map((e, i) => [e.m, i])); g.ups(p => ({ label: 'BANG!', sub: 'Who is still standing?', x: of.get(p)!.x })); zoom = null; w.look({ x: wx + side * 5.2 * SC, y: 7.6 * SC, z: 11.5 * SC + 2, lx: wx, ly: 1.3 * SC, lz: 0.7, fov: 33 }, 0); await g.wait(2.05);
      // it clears from the edges: shoes, shoes, shoes
      let steps = 0; await g.loop((_, t) => { const s = w.screen(wx, 1.3 * SC, 0.2), k = clamp(t / 2.1), r0 = lerp(78, stands ? 9 : 7, smooth(k)); fog(1, r0, clamp(s.x / innerWidth, 0, 1) * 100, clamp(s.y / innerHeight, 0, 1) * 100); if (t > 0.4 + steps * 0.36 && steps < 4) { g.play('squeak', { vol: 0.35, rate: 0.8 + steps * 0.1 }); steps++; } return k >= 1; }); await g.wait(0.35);
      g.play('ding'); await g.loop((_, t) => { const s = w.screen(wx, 1.3 * SC, 0.2); fog(1 - smooth(t / 0.45), 9 - t * 6, clamp(s.x / innerWidth, 0, 1) * 100, clamp(s.y / innerHeight, 0, 1) * 100); return t > 0.5; }); fog(0);
      let paper: THREE.Mesh | null = null;
      if (stands) { champ.u.mood = 'idle'; g.play('pop', { rate: 0.7 }); await g.wait(0.45); champ.u.punch(0.12); await g.wait(0.25); }
      else { // nobody stood in it, so the nearest one squeezes up through it, as thin as a page
        g.play('aww'); await g.wait(0.7); shoes.hide(champ.i); paper = champ.papers[0]!; const o = paper; o.visible = true; g.play('stretch'); await g.loop((_, t) => { const k = clamp(t / 0.85); o.position.set(wx + Math.sin(t * 9) * 0.12, -2.7 * SC * (1 - smooth(k)), 0.2); o.rotation.set(-0.06, Math.sin(t * 7) * 0.3, Math.sin(t * 13) * 0.09 * (1 - k * 0.6)); o.scale.set(1, 1, 1); return k >= 1; }); g.play('pop'); champ.x = wx; champ.u.x = wx; champ.u.y = 0.4; champ.u.z = 0.2; await g.wait(0.3);
      }
      // ---- one name, and the whole picture turns to colour
      const u = champ.u; void g.say(stands ? 'front.win' : 'front.thin', { p: champ.p }).catch(() => {}); champ.p.spot++; if (mine) w.untag(mine.u); iris.close(champ.p.name); w.look({ x: wx + side * 3.4 * SC, y: 4.6 * SC, z: 8.6 * SC + 2, lx: wx, ly: 1.2 * SC, lz: 0.2, fov: 30 }, 0.9); if (paper) { u.visible = true; u.scale = 0.001; u.y = 2.4 * SC; } g.fx(champ.p, { m: 'YOU!', sub: 'Still standing', v: [60, 40, 60, 40, 200], s: 'win', ms: 2600 });
      const short = (e: { v: number }) => Math.max(1, Math.round(e.v - top.v)); for (const e of race) if (e.m !== champ) { const c = short(e); g.up(e.m.p, { label: `${c} cm too far`, sub: rank.get(e.m) === 1 ? 'So close!' : `The window took ${champ.p.name}` }); } g.up(champ.p, { label: 'Not a scratch!', sub: 'You are the star of the picture' });
      await g.wait(1.75); iris.open(); bloom.set(wx, 0.6, 0.2); g.play('win'); g.play('cheer'); g.play('fanfare', { delay: 0.1, vol: 0.7 }); u.mood = 'cheer'; w.punch(0.8); const rise = (k: number) => { set.chair.visible = k > 0; set.chair.position.set(wx, -2.4 * SC + 2.4 * SC * k, -0.55 * SC); }; if (paper) { g.play('boing'); }
      w.look({ x: wx, y: 3 * SC, z: W * 0.52 + 7 + z1, lx: wx, ly: 3.2 * SC, lz: 0, fov: 34 }, 2.4); let pops = 0; const others = on.filter(m => m !== champ), T = g.span(2.9, 3.7, 4.4), out = apart(others, (n > 12 ? 0.85 : 1.45) * SC, wx, 2.3 * SC);
      await g.loop((dt, t) => {
        bloomR = lerp(0, 75, clamp(t / 2.4) ** 1.7); film.style.opacity = String(1 - clamp(t / 1.6)); if (paper) { const k = clamp(t / 0.3); u.scale = Math.max(0.001, k * SC * (1 + 0.05 * champ.bricks)); paper.scale.x = 1 - k; if (k >= 1) paper.visible = false; champ.st = 'safe'; champ.z = 0.2; }
        // the seat of honour comes up through the window, whether they want to sit down or not
        const c = clamp((t - 1.35) / 0.28); if (c > 0 && set.chair.visible === false) { g.play('boing', { rate: 0.8 }); u.punch(0.4); } rise(c); if (c > 0) { champ.hop = 0; u.mood = c >= 1 ? 'sit' : 'flail'; champ.y = 1.22 * SC * c + 0.2; u.y = champ.y; }
        // everybody else comes out from under the wall, and is thick again
        while (pops < others.length && t > 0.9 + (pops * 1.1) / Math.max(1, others.length)) { const m = others[pops++]!; shoes.hide(m.i); m.st = 'off'; m.u.visible = true; m.u.place(out.get(m)!, 0, z1 + 0.6 + (m.i % 2) * 0.5); m.u.mood = 'cheer'; m.u.punch(0.5); m.u.scale = SC * 0.94; if (pops % 3 === 1 || n < 12) g.play('pop', { vol: 0.35, rate: 0.9 + pops * 0.03 }); }
        if (t > 1.5 && t - dt <= 1.5) flags.show(race.slice(1, n > 12 ? 4 : 3).map(e => ({ u: e.m.u, text: `${e.m.p.name}: ${short(e)} cm too far`, c: e.m.p.c })), 'over', 40, 99); if (t > 0.4 && t - dt <= 0.4) w.bits.confetti(wx, VH * 0.75, 2, W, 150); if (t > 1.7 && t - dt <= 1.7) { w.bits.confetti(0, VH * 0.75, 2, W + 4, 150); g.play('clap'); set.dot.mood = set.reg.mood = 'cheer'; } return t > T;
      });

      // ================================================================ the prizes
      const place2 = new Map(race.map(e => [e.m.p, 1e6 - (e.m === champ ? -1000 : Math.round(e.v))])), order = g.rank(p => place2.get(p) ?? of.get(p)!.bricks), cast = g.cast.map(p => of.get(p)!), sad = cast.filter(m => m !== champ).sort((a, b) => b.mo.how - a.mo.how || b.flats + b.bonks * 0.6 - a.flats - a.bonks * 0.6 || a.i - b.i)[0];
      const raw = Math.round(top.raw), best = !stands ? r.pick(['Squeezed through the window as thin as paper', 'Nearest of all, and thinnest']) : champ.flats === 0 ? r.pick([`${words(houses.length)[0]!.toUpperCase()}${words(houses.length).slice(1)} houses fell. Not one touched them`, 'Never flat, not even for a second']) : champ.bricks > 2 ? `Hugged ${words(champ.bricks)} bricks, and they paid off` : raw < 6 ? `Stood ${raw < 1 ? 'exactly in the middle' : `${raw} centimetres from the middle`}` : r.pick(['One Town Hall, one window, one pair of nerves', 'Did not move. Did not even look up']);
      const why = !sad ? '' : sad.worn ? 'Wore a piano, then a house' : sad.mo.how === 3 ? r.pick(['Stood in the right window. Then left it', 'Was in it. Did not trust it', 'Safe with one second to go. Then an idea', 'Had the best spot on the street. Moved', 'Right place, one step ago']) : sad.flats > 2 ? 'Folded, ironed, and folded again' : sad.bonks > 1 ? 'Hit by nearly everything on this street' : sad.flats > 1 ? `Under ${words(sad.flats)} houses in one evening` : r.pick(['Met the Town Hall face first', 'Now available as a poster']);
      starred = sad ?? null; g.finish({ order, best, worst: sad ? { p: sad.p, why } : undefined, marks: { of: new Map(race.map(e => [e.m.p, Math.round(e.raw)])), less: true, say: k => (k ? `${k} cm from the middle` : 'Exactly in the middle') } });
    }
  },
};
export default front;
