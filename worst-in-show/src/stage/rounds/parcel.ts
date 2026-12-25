import * as THREE from 'three';
import { DOT, REGINALD, CLOUD } from '../../content/cast';
import { clamp, damp, lerp, plural } from '../../shared/rng';
import { Pen } from '../../content/sketch';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { FONT, hill, paint, poster, rope, slab, TINT } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { haul, type ParcelPad } from './_parcel';
import { GOLD, KRAFT, Name, planks, rays, RED, sock, Wrapped, type Label, type Look } from './_parcel_box';

/**
 * Pass the Parcel. An attic full of relatives, a postman with no conscience, and parcels that tick.
 * Holding one earns coins, faster and faster. When it blows, whoever has it goes through the roof.
 */
interface Guy {
  p: Player; u: Puppet; x: number; y: number; z: number; boxes: Box[];
  pocket: number; lost: number; worstLoss: number; booms: number; steals: number; gets: number;
  state: 'home' | 'dive' | 'flat' | 'back' | 'sky' | 'fall'; t: number; fx: number; fy: number; fz: number; tx: number; ty: number; tz: number; aim: Box | null;
  cool: number; hole: THREE.Group | null; soot: number; tag: Name; pad: string; padAt: number; to: Guy[]; toFor: number; sent: Set<number>; lastLoss: number; from: Guy | null;
  hop: number; sock: THREE.Mesh | null; sockFor: number; rays: THREE.Mesh | null; last: Box | null; bare: number; bt: number; bplan: number; bwant: number; /** seconds with nothing to press but a hop, and whether an offer is standing */ bored: number; had: boolean;
}
interface Box {
  id: number; o: THREE.Group; w: Wrapped; inside: Inside; layer: number; swerve: boolean; pitch: number; lieAt: number; lie: number; beats: number; skin: THREE.MeshStandardMaterial; label: Label; mult: number; size: number;
  state: 'fly' | 'hold' | 'doomed'; at: Guy | null; by: Guy | null; age: number; fuse: number; fib: number; since: number; graces: number;
  k: number; T: number; x0: number; y0: number; z0: number; dest: Guy; arc: number; spin: number; beat: number; kick: number; doom: number; /** whoever has it took it from somebody */ nicked: boolean; grabs: { g: Guy; t: number }[]; grabAt: number; shown: number;
}

/** What is in it when the ticking stops. Nearly always a bang. */
type Inside = 'bang' | 'socks' | 'bird' | 'doll';
/** Surprises and endings already used tonight, so that a second visit opens other drawers first. */
const used = (g: Game) => g.memo('parcel.used', () => ({ list: [] as string[] }));
const spent = (g: Game, what: string) => { const m = used(g); if (!m.list.includes(what)) m.list.push(what); };
const drawer = <T extends string>(g: Game, all: T[]): T[] => { const m = used(g); if (all.every(a => m.list.includes(a))) m.list = m.list.filter(a => !all.includes(a as T)); return g.rng.shuffle([...all]).sort((a, b) => Number(m.list.includes(a)) - Number(m.list.includes(b))); };

/** A pigeon who was asleep on the roof. It does not know what is going on either. */
const PIGEON = new Pen(7, 71).scrub(10, 80, 330, 480, 640, 680, 5).oval(0, 24, 490, 570, 210, 150).oval(10, 70, 690, 360, 60, 60).oval(0, 24, 690, 350, 115, 110).line(4, 40, 610, 470, 720, 470).line(2, 40, 800, 350, 890, 385, 800, 400).line(0, 22, 300, 540, 130, 470, 170, 560, 110, 610, 300, 640).line(0, 20, 400, 530, 500, 640, 600, 540).eyes([665, 325, 50], [740, 320, 44]).done();

const TILT = 0.44, SKY = '#9fdcf2', SOOT = '#241f2b';
/** wallpaper, stripe and pattern: every edition is somebody else's attic */
const WALL: Record<string, [string, string, string]> = { plain: ['#2f7f86', '#38909a', '#f2c879'], everybody: ['#a83f5b', '#b94c69', '#ffd9b8'], wrong: ['#3f74b5', '#4a83c6', '#fff6de'], singing: ['#4a3a7c', '#56458c', '#f5b52e'] };
/** low notes are blue and high notes are red, so that you can hear it with your eyes */
const NOTES = ['#4aa8ff', '#33c9a0', '#8edb4a', '#ffd23e', '#ff8a1f', '#ff3b30'];
/** seconds of silence before the last parcel */
const HUSH = 1.3;
let S = 1, H = 9, homes: { x: number; y: number; z: number }[] = [], roof: THREE.Group, roofY0 = 6, roofZ0 = -4, half = 8, top = 5, REG: Puppet, DOTTY: Puppet, BIRD: Puppet, SHADE: THREE.Mesh, shot = { x: 0, y: 4, z: 18, lx: 0, ly: 4, lz: 0, fov: 30 }, tagSize = 0.6, tagRoom = 3;
const roofAt = (z: number) => roofY0 + (z - roofZ0) * Math.tan(TILT);

/** Wrapping paper in a few patterns, painted on the front of the giant presents everybody stands on. */
function wrap(w: number, h: number, a: string, b: string, kind: number) {
  return poster(w, h, (g, W, H) => {
    g.fillStyle = a; g.fillRect(0, 0, W, H); g.fillStyle = b; const u = H / Math.max(1, Math.round(h / 0.55));
    if (kind === 0) for (let x = -H; x < W; x += u * 1.5) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.lineTo(x + H + u * 0.6, 0); g.lineTo(x + u * 0.6, H); g.fill(); }
    else if (kind === 1) for (let j = 0; j * u < H + u; j++) for (let x = (j % 2) * u * 0.6; x < W + u; x += u * 1.2) { g.beginPath(); g.arc(x, (j + 0.5) * u, u * 0.24, 0, 7); g.fill(); }
    else for (let j = 0; j * u < H + u; j++) for (let x = (j % 2) * u * 0.8; x < W + u; x += u * 1.6) { g.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? u * 0.14 : u * 0.34, t = (i / 10) * Math.PI * 2 - Math.PI / 2; g.lineTo(x + Math.cos(t) * q, (j + 0.5) * u + Math.sin(t) * q); } g.fill(); }
  }, { px: 60, depth: 0.1 });
}

const parcel: Round = {
  id: 'parcel', name: 'Pass the Parcel', how: 'Keep it for money. Pass it before it blows.', mood: 'chaos', thumb: 'pick', min: 2, max: 40, secs: 62, music: 'chaos', light: 'theatre',
  editions: [
    { id: 'everybody', name: 'Everybody Gets One', note: 'Throw yours away and another arrives' },
    { id: 'wrong', name: 'The Wrong Address', note: 'The parcels have wings. And opinions' },
    { id: 'singing', name: 'The Singing Parcel', note: 'High notes are bad. Sometimes it lies' },
  ],
  lines: {
    'parcel.title': [{ w: 'R', t: 'The label says fragile. So do the contestants.' }, { w: 'D', t: 'Ooh, presents! Why are they ticking?' }, { w: 'R', t: 'The insurance people have asked us not to.' }, { w: 'D', t: 'It is the thought that counts. And the fuse.' }],
    'parcel.bang': [{ w: 'R', t: '{p} has left through the roof.' }, { w: 'R', t: 'Signed for by {p}.' }, { w: 'R', t: 'No returns, {p}.' }, { w: 'D', t: 'I can see their shoes. Just their shoes.' }, { w: 'D', t: 'They will be back in a second. Ish.' }],
    'parcel.thanks': [{ w: 'R', t: '{p} is airborne. Kind regards, {q}.' }, { w: 'R', t: '{p} exploded. Do write and thank {q}.' }, { w: 'R', t: '{p} will remember this, {q}.' }],
    'parcel.greedy': [{ w: 'R', t: 'Greed is a terrible thing, {p}.' }, { w: 'D', t: 'They just would not let go!' }, { w: 'R', t: 'One more second, thought {p}.' }],
    'parcel.steal': [{ w: 'D', t: 'They stole a bomb. On purpose!' }, { w: 'R', t: 'In broad daylight, {p}.' }, { w: 'D', t: 'That is not sharing, sweetheart.' }],
    'parcel.socks': [{ w: 'R', t: 'Socks. The cruellest gift of all.' }, { w: 'D', t: 'All that panic, for knitwear!' }, { w: 'R', t: 'Wear them, {p}. We are all watching.' }, { w: 'D', t: 'Oh, those are really nice socks.' }],
    'parcel.doll': [{ w: 'D', t: 'There is another one inside!' }, { w: 'R', t: 'I do like a small surprise.' }, { w: 'R', t: 'Keep unwrapping, {p}.' }],
    'parcel.gold': [{ w: 'R', t: 'First class post. Shorter fuses.' }, { w: 'D', t: 'Ooh, the fancy ones are here!' }, { w: 'R', t: 'Somebody has spent money on these.' }],
    'parcel.last': [{ w: 'R', t: 'One left. I could not lift it.' }, { w: 'D', t: 'Reginald, what did you put in there?' }, { w: 'R', t: 'The last parcel. Please stand very close.' }, { w: 'R', t: 'This one arrived without a sender.' }],
    'parcel.after': [{ w: 'D', t: 'Well. That lets the light in.' }, { w: 'R', t: 'I shall need a new roof.' }, { w: 'D', t: 'Is everybody still here? Ish?' }, { w: 'R', t: 'Delivered.' }],
  },

  set(g) {
    const w = g.world, n = g.players.length, rows = n <= 4 ? 1 : n <= 14 ? 2 : n <= 24 ? 3 : 4, per = Math.ceil(n / rows), dx = n <= 4 ? 2.75 : n <= 14 ? 2.4 : 2; S = n <= 4 ? 1.5 : n <= 14 ? 1.3 : 1.16; const rd = 1.5, rh = rows === 2 ? 1.75 * S : 1.5 * S, y0 = 0.6;
    w.light('theatre', { sky: SKY, spread: 16 });
    homes = []; for (let i = 0; i < n; i++) { const r = Math.floor(i / per), c = i % per, m = Math.min(per, n - r * per); const x = (c - (m - 1) / 2) * dx + (rows > 1 && m === per ? (r % 2 ? 0.25 : -0.25) * dx : 0); homes.push({ x, y: y0 + r * rh, z: -r * rd }); }
    const wide = per * dx; half = wide / 2 + (rows > 2 ? 2 : 2.6); top = y0 + (rows - 1) * rh; roofZ0 = -(rows - 1) * rd - 1.6; roofY0 = top + 3.45 * S;
    H = Math.max((half * 2 + 0.6) * 9 / 16, roofY0 + 1.7); const d = H / (2 * Math.tan((15 * Math.PI) / 180)), cy = H * 0.5 - 0.42; shot = { x: 0, y: cy + 0.9, z: d, lx: 0, ly: cy, lz: 0, fov: 30 }; w.look(shot, 0); w.spread(Math.max(11, half + 3)); tagSize = H * 0.096; tagRoom = dx * (rows === 1 ? 1.1 : rows === 2 ? 1.18 : 1.02);
    const W = Math.max(half, H * 16 / 18) * 1.25 + 2;
    const [paper, stripe, motif] = WALL[g.edition] ?? WALL.plain!;
    // ---- outside, for later
    w.add(hill(W * 7, 7, '#93cf96', 3, 4), 0, -2, roofZ0 - 24); w.add(hill(W * 6, 5, '#7cc26a', 7, 5), 4, -2, roofZ0 - 17);
    for (let i = 0; i < 6; i++) { const c = w.prop(CLOUD, 3 + (i % 3), (i - 2.5) * W * 0.55, roofY0 + 1 + (i % 2) * 3, roofZ0 - 18 + i * 0.3, { still: true }); c.mesh.castShadow = false; }
    // ---- the room
    const floor: THREE.Mesh[] = [], fn = 26; for (let i = 0; i < fn; i++) { const p = slab((W * 2.4) / fn - 0.05, 0.4, 22, i % 3 === 0 ? '#9c6a45' : i % 3 === 1 ? '#8f5f3d' : '#a8744c', { raw: true }); p.position.set((i - (fn - 1) / 2) * ((W * 2.4) / fn), -0.4, 5); floor.push(p); } w.set.add(...planks(floor)); w.add(slab(W * 2.6, 0.1, 24, '#5a3a26', { raw: true }), 0, -0.55, 5);
    const wall = poster(W * 2.4, roofY0 + 0.6, (c, a, b) => {
      c.fillStyle = paper; c.fillRect(0, 0, a, b); const s = b / 7; for (let x = 0; x < a; x += s) { c.fillStyle = stripe; c.fillRect(x, 0, s * 0.5, b); c.fillStyle = motif; for (let y = s * 0.5; y < b; y += s) { c.beginPath(); c.ellipse(x + s * 0.75, y, s * 0.07, s * 0.15, 0, 0, 7); c.fill(); c.beginPath(); c.arc(x + s * 0.75, y - s * 0.2, s * 0.05, 0, 7); c.fill(); } }
    }, { px: 34, depth: 0.3 }); wall.castShadow = false; w.add(wall, 0, 0, roofZ0 - 0.2);
    // round attic window
    const pane = poster(2.3, 2.3, (c, a) => { c.fillStyle = '#f3e3bd'; c.fillRect(0, 0, a, a); c.fillStyle = '#bfeaf7'; c.fillRect(a * 0.1, a * 0.1, a * 0.8, a * 0.8); c.fillStyle = '#fff'; for (const [x, y, r] of [[0.3, 0.4, 0.1], [0.42, 0.36, 0.13], [0.55, 0.42, 0.1]] as const) { c.beginPath(); c.arc(a * x, a * y, a * r, 0, 7); c.fill(); } c.fillStyle = '#8fcf8a'; c.beginPath(); c.arc(a * 0.6, a * 1.05, a * 0.4, Math.PI, 0); c.fill(); c.fillStyle = '#f3e3bd'; c.fillRect(a * 0.46, 0, a * 0.08, a); c.fillRect(0, a * 0.46, a, a * 0.08); });
    for (const s of [-1, 1]) { const p = s < 0 ? pane : pane.clone(); w.add(p, s * (half * 0.8 + 0.4), Math.max(2.2, roofY0 - 3.2), roofZ0 + 0.05); }
    // giant presents to stand on
    const turn = g.rng.int(0, 3), all: [string, string, number][] = [['#f08a9b', '#fff0d0', 0], ['#5a4b9c', '#f5b52e', 2], ['#c8443f', '#ffd9b8', 0], ['#f2b13d', '#fff6de', 1]], papers = [...all.slice(turn), ...all.slice(0, turn)];
    for (let r = 0; r < rows; r++) {
      const [a, b, k] = papers[r % 4]!, h = y0 + r * rh, L = wide + 1 + (rows > 1 ? dx * 0.5 : 0), lid = slab(L, 0.16, rd + (r === rows - 1 ? 0.1 : 0), b); w.add(lid, 0, h - 0.16, -r * rd - 0.05);
      const f = wrap(L, h - 0.16, a, b, k); w.add(f, 0, 0, -r * rd + rd / 2 - 0.16);
      for (const s of [-1, 1]) { const e = slab(0.14, h - 0.16, rd, a, { raw: true }); w.add(e, s * (L / 2 - 0.07), 0, -r * rd - 0.05); }
    }
    // ---- the roof: a sloping plane of planks with rafters, hinged on the back wall
    roof = new THREE.Group(); roof.position.set(0, roofY0, roofZ0); roof.rotation.x = -TILT; w.set.add(roof);
    const L = (shot.z * 0.62 - roofZ0) / Math.cos(TILT), RW = W * 2.6, pn = Math.ceil(L / 0.8), tone = ['#c98f58', '#bd8450', '#d49b63'].map(c => glow(c, 0.32)), dark = glow('#8a5733', 0.22), wood: THREE.Mesh[] = [];
    for (let i = 0; i < pn; i++) { const p = slab(RW, 0.2, 0.77, TINT.card, { raw: true }); p.material = tone[i % 3]!; p.position.set(0, 0, i * 0.8); wood.push(p); }
    for (let i = -5; i <= 5; i++) { const b = slab(0.34, 0.36, L, '#8a5733', { raw: true }); b.material = dark; b.position.set(i * (half / 3.3), -0.36, L / 2); wood.push(b); } roof.add(...planks(wood));
    w.add(slab(RW, 0.4, 0.4, '#7a4b2b', { raw: true }), 0, roofY0 - 0.42, roofZ0 + 0.2).castShadow = false;
    // things people keep in attics
    const lampX = half * 0.66; for (const s of [-1, 1]) { const x = s * lampX, lz = 2.6, y = roofAt(lz) - 0.3, l = rope([[x, y, lz], [x, y - 0.5, lz]], 0.03); w.set.add(l); const sh = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.45, 20, 1, true), paint('#e5574b')); SHADE = sh; sh.position.set(x, y - 0.6, lz); (sh.material as THREE.Material).side = THREE.DoubleSide; roof.attach(l); w.set.add(sh); roof.attach(sh); const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), new THREE.MeshBasicMaterial({ color: '#fff3c0' })); bulb.position.set(x, y - 0.84, lz); w.set.add(bulb); roof.attach(bulb); }
    // ---- the post office
    REG = w.extra(REGINALD, '#1d1a26'); REG.scale = S * 1.12; REG.place(-half + 1, 0, 1.3); REG.face = 1;
    DOTTY = w.extra(DOT, '#e5342b'); DOTTY.scale = S * 1.05; DOTTY.place(half - 1, 0, 1.3); DOTTY.face = -1;
    for (const [i, x, y, s] of [[0, -half - 0.9, 0, 1.3], [1, -half - 0.6, 1.05, 0.95], [2, half + 0.7, 0, 1.2], [3, half + 1, 1, 0.9]] as const) { const b = slab(s * 1.2, s * 0.8, s, KRAFT, { raw: true }); b.rotation.y = 0.3 - i * 0.2; w.add(b, x, y, 0.3); const t = slab(s * 0.16, s * 0.82, s * 1.02, i % 2 ? '#2563d9' : '#e5342b', { raw: true }); t.rotation.y = b.rotation.y; w.add(t, x, y, 0.3); }
    BIRD = w.extra(PIGEON, '#ff8a1f'); BIRD.scale = 0.62 * S; BIRD.place(0, H * 2, 0);
    g.players.forEach((p, i) => { const h = homes[i]!, u = g.puppet(p); u.scale = S; u.face = h.x < 0 ? 1 : -1; u.place(h.x, h.y, h.z); });
  },

  async play(g) {
    const bird: { on: Guy | null; t: number } = { on: null, t: 0 };
    const w = g.world, n = g.players.length, crowd = n > 14, ALL = g.edition === 'everybody', WRONG = g.edition === 'wrong', SONG = g.edition === 'singing', look: Look = WRONG ? 'wings' : SONG ? 'mouth' : 'plain', hug = n > 6 || (ALL && n > 4); // with two rows a parcel above a head would hide everybody behind it
    /** how many go round at once: from seven people up about one for every two, so that nobody stands about, and in a crowd rather fewer, so that everybody can see who has got one */
    const K = ALL ? n : crowd ? 7 + Math.round((n - 14) / 8) : n > 6 ? Math.round(n / 2.1) : Math.max(1, Math.floor(n / 3)), size0 = hug ? (crowd ? 1.05 : 0.92 * S) : S;
    const STACK = (SONG ? 1.6 : 1.1) * S; // how far apart two parcels sit on one head
    /** seconds of ordinary post, and by how much every fuse is stretched. The last parcel has a clock of its own */
    const T = g.span(14, 33, 63), F = g.tough(1.35, 1, 0.7), LAST = g.span(0.75, 1, 1.15);
    /** in the hands of somebody who asked for a helping hand a parcel grows old more slowly */
    const ease = (q: Guy) => g.kind(q.p, 1, 0.77);
    /** phones that run the show in step hear from each other a little later than a TV does: seconds more for a thumb whose message is still on its way */
    const LATE = (g as unknown as { steady?: boolean }).steady ? 0.12 : 0;
    const surprises = drawer<Inside>(g, ['socks', 'bird', 'doll']), treats = crowd ? g.span(2, 4, 4) : g.span(1, 2, 3); let nextSurprise = g.rng.int(2, 3), opened = 0;
    const guys: Guy[] = g.players.map((p, i) => {
      const h = homes[i]!, u = g.puppet(p), tag = new Name(p.name, p.c, tagSize, n <= 12, tagRoom); w.set.add(tag.s); tag.write(0, false);
      return { p, u, x: h.x, y: h.y, z: h.z, boxes: [], pocket: 0, lost: 0, worstLoss: 0, booms: 0, steals: 0, gets: 0, state: 'home', t: 0, fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, aim: null, cool: 0, hole: null, soot: 0, tag, pad: '', padAt: 0, to: [], toFor: -1, sent: new Set(), lastLoss: 0, from: null, hop: 0, sock: null, sockFor: 0, rays: null, last: null, bare: 0, bt: 0, bplan: -1, bwant: 1, bored: 0, had: false };
    });
    const of = new Map(guys.map(q => [q.p, q])), bySlot = new Map(guys.map(q => [q.p.slot, q]));
    let boxes: Box[] = [], ids = 0, pending = 0, open = false, finale = false, over = false, stage = 0, lastSay = -9, bangs = 0, leader: Guy | null = null, victim: Guy | null = null, huge = null as unknown as Box, tickAt = 0, thinkAt = 0, longest = 0, calm = g.now + g.span(4.5, 10, 10), booms1 = true;
    const speak = (k: string, o: { p?: Player; q?: Player } = {}, gap = 5) => { if (g.now - lastSay < gap) return; lastSay = g.now; void g.say(k, o).catch(() => {}); };
    /** how near it looks to going off. The singing ones never swell: with those you have to listen */
    const real = (b: Box) => clamp(b.age / (b.fuse * b.fib)), swell = (b: Box) => (SONG ? b.pitch * 0.6 : real(b)), room = (q: Guy) => q.state === 'home' || q.state === 'back';
    const boxSize = (b: Box) => b.size * (1 + swell(b) * (b === huge ? 0.3 : hug ? 0.34 : 0.5));
    const shuffleFree = (l: Guy[]) => g.rng.pick(l.filter(q => !g.extra(q.p)).length && g.rng.chance(0.75) ? l.filter(q => !g.extra(q.p)) : l);

    /** who sent whom through the roof, in big letters up among the rafters where nothing else happens */
    let shoutAt = -9, board: THREE.Sprite | null = null; const shout = (text: string, colour: string, x: number, boom = false) => {
      if (g.now - shoutAt < (boom ? 1.35 : 2)) return; shoutAt = g.now; if (board) board.visible = false; // one at a time, and long enough to be read. Only a bang may take the place of an older one
      const c = document.createElement('canvas'), q = c.getContext('2d')!, F = `800 64px ${FONT.hand}`; q.font = F; const W = Math.ceil(q.measureText(text).width) + 60, a = W / 100; c.width = W; c.height = 100;
      q.font = F; q.fillStyle = '#fffdf6'; q.strokeStyle = colour; q.lineWidth = 9; q.beginPath(); q.roundRect(6, 6, W - 12, 88, 28); q.fill(); q.stroke(); q.fillStyle = TINT.ink; q.textBaseline = 'middle'; q.fillText(text, 30, 53);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); s.renderOrder = 45; s.scale.setScalar(0.001); w.set.add(s); board = s;
      const h = H * 0.078, lim = Math.max(0, half * 0.8 - (h * a) / 2); if (finale) { const o = huge.at ?? huge.dest; s.position.set(o.x > 0 ? -lim : lim, lerp(shot.ly, o.y + 2, n <= 4 ? 0 : 0.28) + H * 0.35, 1); } else s.position.set(clamp(x, -lim, lim), H * 0.82, 1); // never on top of the last parcel
      g.during((_, t2) => { const k = Math.min(1, t2 * 6), o = clamp((1.9 - t2) * 6), z = h * k * (1 + Math.sin(k * Math.PI) * 0.35) * o; s.scale.set(Math.max(0.001, z * a), Math.max(0.001, z), 1); if (t2 > 1.95) { s.removeFromParent(); t.dispose(); return true; } });
    };
    // ------------------------------------------------------------ parcels
    const make = (mult: number, size: number, fuse: number): Box => {
      const box = new Wrapped(mult > 1, ids, look), o = box.o; o.scale.setScalar(0.01); w.set.add(o); w.film(o);
      const b: Box = { id: ++ids, o, w: box, skin: box.skin, label: box.label, inside: 'bang', layer: 0, swerve: false, pitch: 0, lieAt: g.rng.range(0.3, 0.7), lie: g.rng.pick([-0.45, -0.3, 0.4]) * g.tough(0.5, 1, 1), beats: 0, mult, size, state: 'fly', at: null, by: null, age: 0, fuse, fib: g.rng.range(g.tough(0.72, 0.86, 0.86), g.tough(0.94, 1.22, 1.22)), since: 0, graces: 0, k: 0, T: 1, x0: 0, y0: 0, z0: 0, dest: guys[0]!, arc: 2, spin: 0, beat: 0, kick: 0, doom: 0, nicked: false, grabs: [], grabAt: 0, shown: -1 };
      boxes.push(b); return b;
    };
    const lob = (b: Box, dest: Guy, x: number, y: number, z: number, from: string) => {
      const far = Math.hypot(dest.x - x, dest.y - y); Object.assign(b, { swerve: false, nicked: false, state: 'fly', at: null, dest, k: 0, T: clamp(0.62 + far * 0.035, 0.7, 1.05) * (b === huge ? 1.25 : 1), x0: x, y0: y, z0: z, spin: (dest.x > x ? -1 : 1) * Math.PI * 2, grabs: [], grabAt: 0 });
      b.arc = Math.max(0.6, roofY0 + (n <= 4 ? -0.4 : 0.7) - (y + dest.y + 2.4) / 2 - b.size * 0.6); b.label.write('To ' + dest.p.name, from); g.play('whoosh', { vol: crowd ? 0.35 : 0.6, pan: clamp(x / half, -1, 1) * 0.6 });
    };
    const spare = (not: Guy[] = [], calm = false): Guy => {
      let l = guys.filter(q => !not.includes(q) && room(q) && (q.p.on || !!q.p.bot) && !q.boxes.length && !boxes.some(b => b.state === 'fly' && b.T < 100 && b.dest === q));
      if (!l.length) l = guys.filter(q => !not.includes(q) && (q.p.on || !!q.p.bot) && room(q)); if (!l.length) l = guys.filter(q => !not.includes(q)); if (!l.length) l = guys;
      if (calm) { const m = Math.min(...l.map(q => q.gets)); l = l.filter(q => q.gets <= m + (g.extra(q.p) ? -1 : 0)).length ? l.filter(q => q.gets <= m + (g.extra(q.p) ? -1 : 0)) : l.filter(q => q.gets <= m); } return shuffleFree(l);
    };
    /** one or two parcels in a visit are not what they seem. When everybody has one, a good many are only socks */
    const fill = (b: Box) => {
      if (ALL && g.rng.chance(clamp(0.15 + n * 0.014, 0, 0.55))) { b.inside = 'socks'; return; }
      if (ids >= nextSurprise + 1 && opened < treats && b.mult < 3) { b.inside = surprises[opened % surprises.length]!; spent(g, b.inside); opened++; nextSurprise = ids + Math.max(2, Math.round(K * g.span(1.3, 1.3, 2.2))); }
    };
    const deliver = (mult = 1, size = size0, fuse?: number, to?: Guy) => {
      const b = make(mult, size, fuse ?? (stage === 0 ? g.rng.range(7.5, 12) : g.rng.range(6, 9.5)) * F * (ALL ? clamp(n * 0.09, 1, 1.7) : n < 6 ? 0.8 : 1)); fill(b); REG.punch(0.35); REG.jolt(0.3); REG.mood = 'cheer'; g.later(0.5, () => { REG.mood = 'idle'; });
      lob(b, to ?? spare([], true), REG.x + 0.6, 2.6 * REG.scale, REG.z, mult > 1 ? 'pays ' + (mult > 2 ? 'triple' : 'double') : 'love, Reginald'); return b;
    };
    const take = (b: Box, q: Guy) => {
      b.at = q; b.state = 'hold'; b.since = g.ms; b.shown = -1; b.grabs = []; b.grabAt = 0; q.boxes.push(b); q.gets++; q.bplan = -1; q.toFor = -1;
      // whoever catches a very old parcel always gets a fair chance to throw it on, a little less each time
      const left = b.fuse - b.age, least = Math.max(g.tough(2.5, 0.9, 0.9), (finale ? g.tough(4.4, 2, 1.6) : g.tough(4, 1.7, 1.3)) - b.graces * 0.25); if (left < least) { b.fuse = b.age + least; b.graces++; }
      q.u.punch(-0.32); g.play('land', { vol: crowd ? 0.3 : 0.55 }); w.bits.burst('puff', q.u.x, q.u.y + q.u.tall, q.u.z + 0.3, 3, { speed: 2 }); choices(q); sync(q, true); g.fx(q.p, { v: [70, 30, 70] });
    };
    const bank = (b: Box, at = g.ms) => { const q = b.at!; const s = (at - b.since) / 1000, c = haul(s, b.mult); longest = Math.max(longest, s); q.pocket += c; q.boxes.splice(q.boxes.indexOf(b), 1); b.at = null; if (c > 20) { w.bits.burst('coin', q.u.x, q.u.y + q.u.tall, q.u.z + 0.4, clamp(Math.round(c / 25), 2, crowd ? 5 : 10), { colours: [GOLD, '#ffe28a'], speed: 3, up: 4, size: 0.3, floor: q.y }); g.play('coin', { vol: 0.4 }); } return c; };
    const toss = (q: Guy, b: Box, to: Guy, at: number) => {
      const x = q.u.x, y = q.u.y + q.u.tall + 0.4, z = q.u.z + 0.2; bank(b, at); b.by = q; q.cool = g.ms + 1300; q.u.punch(0.4); q.u.jolt(to.x > q.x ? 0.3 : -0.3); q.u.face = to.x > q.x ? 1 : -1; to.from = q; lob(b, to, x, y, z, 'love, ' + q.p.name); b.swerve = WRONG && g.rng.chance(b === huge ? 0.45 : 0.62);
      g.fx(to.p, { v: [30, 40, 30], m: 'CATCH!', sub: 'from ' + q.p.name, ms: 650 }); sync(q, true);
    };
    /** halfway across, a parcel with wings thinks again. Now and then it goes home */
    const astray = (b: Box) => {
      const by = b.by, was = b.dest, home = !!by && room(by) && !by.boxes.length && g.rng.chance(0.3), to = home ? by! : spare(by ? [was, by] : [was]); if (to === was) return;
      const { x, y, z } = b.o.position; lob(b, to, x, y, z, home ? 'no, thank you' : 'love, somebody'); b.arc = 0.9; b.T *= 0.85; g.play('boing', { vol: 0.6, rate: 1.3 }); w.bits.burst('feather', x, y, z, crowd ? 4 : 8, { colours: ['#ffffff', '#e8e2d8'], speed: 3, up: 1, gravity: 3 }); g.fx(to.p, { v: [30, 40, 30], m: home ? 'IT CAME BACK!' : 'CATCH!', sub: home ? 'Wrong address' : 'It changed its mind', ms: 650 });
      if (home && !crowd) shout(`Back to ${to.p.name}!`, to.p.c, to.x);
    };
    /** the ticking stops and it is not a bang at all */
    const open1 = (b: Box) => {
      const q = b.at!, u = q.u, x = u.x, y = b.o.position.y, z = u.z + 0.6; w.bits.burst('paper', x, y, z, crowd ? 8 : 16, { colours: [KRAFT, '#e5342b', '#fffdf6'], speed: 6, size: 0.4 }); g.play('pop', { vol: 1, rate: 0.8 });
      if (b.inside === 'doll') { // another one inside, and it is in more of a hurry
        b.inside = 'bang'; b.layer++; b.size *= 0.72; b.state = 'hold'; b.age = 0; b.fuse = g.rng.range(2.6, 3.8) * F; b.fib = 1; b.graces = 2; b.shown = -1; b.doom = 0; b.lieAt = 9; u.mood = 'float'; u.punch(0.4); if (!crowd) shout('Another one inside!', q.p.c, x); g.play('boing'); g.fx(q.p, { m: 'ANOTHER ONE!', sub: 'Quick!', v: [60, 40, 60], ms: 700 }); sync(q, true); speak('parcel.doll', { p: q.p }, 3); return;
      }
      const got = bank(b); boxes = boxes.filter(o => o !== b); b.o.visible = false; u.punch(0.45); q.cool = g.ms + 900; g.play('squeak', { vol: 0.8, rate: 0.7 }); u.mood = 'cheer';
      if (b.inside === 'bird' && !bird.on && BIRD.y > roofY0 + 2) { bird.on = q; bird.t = 0; BIRD.y = y; w.bits.burst('feather', x, y, z, 14, { colours: ['#ffffff', '#cfd5de'], speed: 4, up: 3, gravity: 3 }); if (!crowd) shout(`A pigeon, for ${q.p.name}`, q.p.c, x); g.fx(q.p, { m: 'PIGEON!', sub: got ? `${got} coins safe. Wear it well` : 'Wear it well', s: 'pop', ms: 1200 }); }
      else { q.sock ??= w.add(sock()); q.sockFor = 7; w.bits.burst('puff', x, y, z, 6, { speed: 2 }); if (!crowd && !ALL) shout(`Socks, for ${q.p.name}`, q.p.c, x); g.fx(q.p, { m: 'SOCKS!', sub: got ? `${got} coins safe. Put them on` : 'Put them on', s: 'pop', ms: 1200 }); speak('parcel.socks', { p: q.p }, ALL ? 8 : 3); }
      sync(q, true);
    };
    const choices = (q: Guy) => {
      const l = guys.filter(o => o !== q && (o.p.on || !!o.p.bot)), busy = (o: Guy) => (o.state === 'sky' || o.state === 'fall' ? 9 : 0) + o.boxes.length * 3 + (boxes.some(b => b.state === 'fly' && b.dest === o) ? 3 : 0);
      const pool = (l.length ? l : guys.filter(o => o !== q)).map(o => ({ o, v: busy(o) + o.gets * 0.45 + g.rng.next() * 2.2 - (o === q.boxes[0]?.by ? 1 : 0) - (o === leader ? 0.6 : 0) + (g.extra(o.p) ? 1.2 : 0) })).sort((a, b) => a.v - b.v).slice(0, 4).map(e => e.o);
      q.to = g.rng.shuffle(pool);
    };
    const beams: THREE.Mesh[] = []; let holes = 0; const dig = (q: Guy) => { // a hole in the roof, in the shape of enthusiasm
      const lx = q.u.x, lz = (q.u.z - roofZ0) / Math.cos(TILT);
      if (q.hole) { q.hole.scale.multiplyScalar(1.18); } else {
        const h = new THREE.Group(), jag = (r: number, k: number) => { const s = new THREE.Shape(); for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, e = r * (i % 2 ? 0.76 + k * 0.1 : 1.05 + 0.18 * Math.sin(i * 2.7 + q.p.slot)); s.lineTo(Math.cos(a) * e, Math.sin(a) * e * 1.05); } return new THREE.ShapeGeometry(s); };
        for (const [r, c, d] of [[1.12, '#f3d3a0', 0], [0.92, '#6b4022', 0.02], [0.82, '#b9ecfb', 0.04]] as const) { const m = new THREE.Mesh(jag(r, d), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.z = d; h.add(m); }
        h.rotation.x = Math.PI / 2; h.position.set(lx, -0.42, lz); roof.add(h); q.hole = h;
        if (holes++ > 7 || finaleBang) { /* enough daylight */ } else { const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.25, 9, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#fff6c8', transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })); const y = roofAt(q.u.z); beam.position.set(lx, y - 4.8, q.u.z - 0.4); w.set.add(beam); beams.push(beam); if (crowd) (beam.material as THREE.MeshBasicMaterial).opacity = 0.07; }
      }
      w.bits.burst('paper', lx, roofAt(q.u.z) - 0.6, q.u.z, crowd ? 8 : 18, { colours: ['#d49b63', '#8a5733', '#f3d3a0'], speed: 5, up: 1, size: 0.42, gravity: 11, floor: q.y }); g.play('crack', { vol: 0.8 }); w.shake(crowd ? 0.12 : 0.25);
    };
    const launch = (q: Guy, v = 21) => { q.state = 'sky'; q.t = 0; q.u.vy = v; q.u.mood = 'flail'; q.soot = 1; q.u.flashColour.set(SOOT); q.u.flash = 0.9; };
    const blow = (b: Box) => {
      const q = b.at!, u = q.u, big = b === huge, got = bank(b, b.doom); bangs++; boxes = boxes.filter(o => o !== b); b.o.visible = false;
      const due = Math.ceil(q.pocket * g.tough(0.3, 0.5, 0.7) * g.kind(q.p, 1, 0.67)), loss = g.level < 0 ? Math.min(q.pocket, Math.max(got, due)) : due; q.pocket -= loss; q.lost += loss; q.lastLoss = loss; q.worstLoss = Math.max(q.worstLoss, loss); q.booms++; if (big || loss === q.worstLoss) q.last = b;
      for (const o of [...q.boxes]) { q.boxes.splice(q.boxes.indexOf(o), 1); o.at = null; lob(o, spare([q]), u.x, u.y + u.tall, u.z, 'sorry about this'); }
      const y = u.y + u.tall + 0.3, z = u.z + 0.6; w.bits.burst('bang', u.x, y, z, 1, { colours: ['#fff3b0'], size: big ? 14 : 4.6, speed: 0, up: 0, life: 0.2, gravity: 0 }); w.bits.burst('bang', u.x, y, z, 2, { colours: ['#ff7f1f', '#ffc61a'], size: big ? 9 : 3.2, speed: 1, up: 0, life: 0.26, gravity: 0 });
      w.bits.burst('puff', u.x, y, z, crowd ? 9 : 16, { colours: ['#3a3440', '#5a5262', '#8b8292'], speed: 6, size: 0.95, life: 1.3 }); w.bits.burst('paper', u.x, y, z, crowd ? 8 : 16, { colours: [KRAFT, '#e5342b', '#fffdf6'], speed: 7, size: 0.4 });
      w.bits.burst('coin', u.x, y, z, clamp(Math.round(loss / 14), 3, crowd ? 8 : 20), { colours: [GOLD, '#ffe28a', '#e09a10'], speed: 6, up: 8, size: 0.36, floor: 0.05, life: 2.4 });
      g.play('bang', { vol: crowd ? 0.75 : 1, pan: clamp(u.x / half, -1, 1) * 0.5 }); w.shake(big ? 0.9 : crowd ? 0.22 : 0.42); w.hitstop(big ? 0.14 : 0.06); if (!crowd || bangs % 3 === 1) w.punch(0.7);
      const who = b.by; if (!big) { launch(q); g.moment(q.p, 1 + loss / 1000 + (g.extra(q.p) ? -1 : 0)); if (bangs === 1) { w.slow = 0.3; g.later(0.5, () => { w.slow = 1; }); g.play('gasp', { delay: 0.35 }); } }
      q.p.spot++; if (!big) shout(b.nicked ? `${q.p.name} stole a bomb!` : who && who !== q ? `${who.p.name} blew up ${q.p.name}!` : `Goodbye, ${q.p.name}!`, q.p.c, u.x, true);
      DOTTY.mood = 'flail'; DOTTY.punch(0.3); g.later(0.7, () => { if (!over) DOTTY.mood = 'idle'; });
      g.fx(q.p, { m: 'BOOM!', sub: loss ? `You lost ${loss} coins` : 'Nothing to lose, luckily', f: '#ff7f1f', v: [200, 60, 120], s: 'hurt', ms: 1100 }); if (who && who !== q) g.fx(who.p, { m: 'Delivered!', sub: q.p.name + ' says thank you', v: [30], ms: 900 });
      // the neighbours get a fright
      for (const o of guys) if (o !== q && o.state === 'home' && Math.hypot(o.x - q.x, (o.y - q.y) * 1.2) < 3.2) { o.u.jolt(o.x > q.x ? 0.45 : -0.45); o.u.punch(-0.3); o.soot = Math.max(o.soot, 0.45); o.u.flashColour.set(SOOT); }
      if (!big) { if (got > 230 * b.mult) speak('parcel.greedy', { p: q.p }); else if (who && who !== q && g.rng.chance(0.6)) speak('parcel.thanks', { p: q.p, q: who.p }); else speak('parcel.bang', { p: q.p }); }
      for (const o of guys) if (o.boxes.length) { choicesIfStale(o, q); } sync(q, true); return q;
    };
    const choicesIfStale = (o: Guy, gone: Guy) => { if (guys.length > 5 && o.to.includes(gone)) { const i = o.to.indexOf(gone), alt = spare([o, ...o.to]); if (!o.to.includes(alt) && alt !== o) o.to[i] = alt; } };

    // ------------------------------------------------------------ phones
    /** may this one snatch that parcel yet? Whoever has had nothing to do for a while may do it sooner */
    const loose = (b: Box, q: Guy) => b.state === 'hold' && !!b.at && b.at.state === 'home' && (g.ms - b.since) / 1000 > Math.max(0.5, (finale ? g.tough(2.4, 1.5, 1.1) : g.now < calm ? g.tough(6, 4, 3) : g.tough(3.6, 2.4, 1.7)) * (n > 6 ? 1 - clamp((q.bored - (finale ? 1 : 2.5)) / 3) : 1)) * b.at.p.body.grip;
    const target = (q: Guy) => { let best: Box | null = null, bd = 1e9; for (const b of boxes) if (loose(b, q) && b.at !== q) { const d = Math.hypot(b.at!.x - q.x, (b.at!.y - q.y) * 1.3); if (d < bd) { bd = d; best = b; } } return best; };
    const sync = (q: Guy, now = false) => {
      const b = q.boxes[0], sky = q.state === 'sky' || q.state === 'fall', mode = b ? 'hold' : sky ? 'sky' : 'grab', t = mode === 'grab' ? target(q) : null; q.aim = q.state === 'dive' ? q.aim : t;
      const key = b ? `h${b.id}:${b.layer}:${q.boxes.length}:${b.graces}:${q.to.map(o => o.p.slot).join()}` : mode + (sky ? '' : `${t?.at?.p.slot ?? ''}:${Math.round(q.cool)}`) + ':' + q.pocket;
      if (key === q.pad || (!now && g.ms - q.padAt < 280)) return; q.pad = key; q.padAt = g.ms;
      const up: Record<string, unknown> = { mode, pocket: q.pocket, cool: q.cool, lost: q.lastLoss, from: t?.at ? { s: t.at.p.slot, n: t.at.p.name, c: t.at.p.c } : null, box: null };
      if (b) { up.to = q.to.map(o => o.p.slot); up.box = { id: b.id, at: b.since, mult: b.mult, n: q.boxes.length, from: b.by?.p.name ?? '', s0: SONG ? 0.3 : +(swell(b) - ((g.ms - b.since) / 1000 / (b.fuse * b.fib)) * ease(q)).toFixed(2), s1: SONG ? 0 : +(ease(q) / (b.fuse * b.fib)).toFixed(3) }; const fresh: ParcelPad['who'] = {}; for (const o of q.to) if (!q.sent.has(o.p.slot)) { q.sent.add(o.p.slot); fresh[o.p.slot] = { n: o.p.name, c: o.p.c, d: q.p.bot ? null : o.p.look ?? o.p.d }; } up.who = fresh; }
      // keep every face in the pad the TV remembers, so a phone that reconnects gets them all again
      const all = q.p.pad?.k === 'custom' ? { ...(q.p.pad.who as object), ...((up.who as object) ?? {}) } : {}; g.up(q.p, up); if (q.p.pad?.k === 'custom') q.p.pad.who = all;
    };
    g.pads(() => ({ k: 'custom', kind: 'parcel', mode: 'grab', pocket: 0, from: null, cool: 0, box: null, to: [], who: {}, lost: 0 }));

    g.onInput = (p, i) => {
      const q = of.get(p); if (!q || over) return; const t = i.t ?? g.ms;
      if (typeof i.to === 'number') {
        const b = q.boxes.find(o => o.id === i.b), to = bySlot.get(i.to as number); if (!b || !to || to === q) return;
        if (b.state === 'doomed' && t > b.doom) return; if (b.grabAt && b.grabs.some(e => e.t < t)) return;
        for (const e of b.grabs) if (e.g.aim === b) e.g.aim = null; toss(q, b, to, Math.min(t, g.ms)); return;
      }
      if (q.state === 'sky' || q.state === 'fall') { w.bits.burst('feather', q.u.x, Math.min(q.u.y, roofAt(q.z) - 0.8), q.z + 0.3, 2, { colours: ['#ffffff', q.p.c], speed: 2, up: 0, gravity: 3 }); g.play('squeak', { vol: 0.25 }); return; }
      if (q.boxes.length || q.state !== 'home') return;
      if (typeof i.g === 'number' && i.g >= 0 && t >= q.cool - 50) {
        const h = bySlot.get(i.g as number), b = h?.boxes.find(o => o.state !== 'fly' && !(o.state === 'doomed' && t > o.doom)); q.state = 'dive'; q.t = 0; q.fx = q.u.x; q.fy = q.u.y; q.fz = q.u.z; q.aim = b ?? null; const o = h ?? q; q.tx = o.x + (q.x < o.x ? -0.55 : 0.55); q.ty = o.y; q.tz = o.z + 0.5; q.u.face = o.x > q.x ? 1 : -1; q.u.mood = 'air'; q.u.punch(0.35); g.play('jump', { vol: 0.4 });
        if (b) { b.grabs.push({ g: q, t }); if (!b.grabAt) b.grabAt = g.now + 0.34 + LATE; }
      } else if (typeof i.g === 'number' && q.hop <= 0) { q.u.punch(0.22); q.hop = 0.32; }
    };

    // ------------------------------------------------------------ everything that moves
    const home = (q: Guy) => { q.state = 'back'; q.t = 0; q.fx = q.u.x; q.fy = q.u.y; q.fz = q.u.z; q.u.spin = 0; };
    const step = (dt: number) => {
      dt *= w.slow;
      for (const b of [...boxes]) {
        if (SONG) { const e = real(b), on = b.state === 'hold' && b.age / b.fuse > b.lieAt && b.age / b.fuse < b.lieAt + 0.17; b.pitch = damp(b.pitch, clamp(e + (on ? b.lie : 0), 0.02, 1), 9, dt); }
        const s = boxSize(b), sw = swell(b); b.w.move(g.now + b.id, b.state === 'doomed' ? 1 : SONG && b.state === 'hold' ? b.kick * (0.5 + b.pitch * 0.5) : 0, b.state === 'fly'); b.beat -= dt; b.kick = damp(b.kick, 0, 9, dt);
        if (b.state === 'fly') {
          b.k += dt / b.T; const k = clamp(b.k), e = b.dest, ey = e.y + e.u.tall + 0.35, bulge = Math.sin(k * Math.PI);
          b.o.position.set(lerp(b.x0, e.x, k), lerp(b.y0, ey, k) + bulge * b.arc, lerp(b.z0, e.z + 0.25, k) + bulge * 1.9); b.o.rotation.z = Math.sin(k * Math.PI * 2) * 0.32 * Math.sign(b.spin); b.o.rotation.x = 0; b.o.scale.setScalar(s * (1 + bulge * (b === huge ? 0.12 : 0.42)) * Math.min(1, b.k * 5 + 0.3)); b.age += dt * 0.4;
          if (Math.random() < dt * (crowd ? 9 : 22)) w.bits.burst(b.mult > 1 ? 'star' : 'puff', b.o.position.x, b.o.position.y, b.o.position.z - 0.3, 1, { speed: 0.6, up: 0.4, size: 0.3, life: 0.5, colours: b.mult > 1 ? [GOLD] : undefined });
          if (b.swerve && b.k > 0.52) { b.swerve = false; astray(b); continue; }
          if (b.k >= 1) { if (!room(e) || over) { const o = spare([e]); g.play('boing', { vol: 0.5 }); lob(b, o, b.o.position.x, b.o.position.y, b.o.position.z, 'nobody home'); } else take(b, e); }
          continue;
        }
        const q = b.at!, u = q.u, slot = q.boxes.indexOf(b); if (b.state === 'hold') b.age += dt * ease(q);
        const jx = b.state === 'doomed' ? 0 : Math.sin(g.now * 47 + b.id) * 0.05 * sw * sw; u.x += jx * 0.35;
        const held = (g.ms - b.since) / 1000, low = hug && b !== huge; if (low) b.o.position.set(u.x + jx * 2 + slot * 0.3 * S, u.y + 0.1 + 0.5 * s + slot * 0.75 * s, u.z + 0.55 - slot * 0.2); else b.o.position.set(u.x + jx * 2, u.y + u.tall + 0.12 + 0.46 * s + slot * STACK, u.z + 0.25); b.o.rotation.set(0, 0, b.state === 'doomed' ? 0 : Math.sin(g.now * (3 + sw * 22)) * (0.04 + sw * 0.09)); b.o.scale.set(s * (1 + b.kick * 0.16), s * (1 + b.kick * 0.16), s); 
        b.skin.color.set(b.mult > 1 ? GOLD : KRAFT).lerp(RED, clamp((sw - 0.35) * 1.2)); b.skin.emissive.set('#ff3a1a'); b.skin.emissiveIntensity = b.kick * sw * 0.8;
        if (b.state === 'hold') {
          const m = haul(held, b.mult), st = m < 100 ? 1 : 5, show = Math.floor(m / st) * st; if (show !== b.shown && g.ms - b.doom > 110) { b.shown = show; b.doom = g.ms; b.label.write('+' + show); }
          if (Math.random() < dt * (1 + held * 1.8) * (crowd ? 0.5 : 1)) w.bits.burst('coin', b.o.position.x, b.o.position.y + 0.4 * s, b.o.position.z, 1, { colours: [GOLD, '#ffe28a'], speed: 1.6, up: 4, size: 0.28, life: 0.8 });
          if (sw > 0.55 && Math.random() < dt * 16 * sw) w.bits.burst('spark', b.o.position.x, b.o.position.y + 0.5 * s, b.o.position.z, 1, { colours: ['#fff3b0', '#ff7f1f'], speed: 2.4, up: 3, size: 0.3, life: 0.45 });
          if (SONG && b.beat <= 0) { b.beat = lerp(0.42, 0.2, b.pitch); b.kick = 1; b.beats++; const c = NOTES[Math.min(5, Math.floor(b.pitch * 6))]!; w.bits.burst('note', b.o.position.x, b.o.position.y + 0.7 * s, b.o.position.z + 0.3, 1, { colours: [c], speed: 1.4, up: 3 + b.pitch * 3, size: 0.6, life: 0.9, gravity: 2 }); if (g.now - tickAt > 0.1 && !boxes.some(o => o !== b && o.state === 'hold' && o.pitch > b.pitch + 0.05)) { tickAt = g.now; g.sound.ladder(Math.round(b.pitch * 13) + (b.beats % 2), 0.5 + b.pitch * 0.3); } }
          else if (b.beat <= 0) { b.beat = lerp(0.72, 0.11, sw); b.kick = 1; if (g.now - tickAt > 0.07 && !boxes.some(o => o !== b && o.state === 'hold' && swell(o) > sw + 0.05)) { tickAt = g.now; g.play(b.id % 2 ? 'tick' : 'tock', { vol: 0.35 + sw * 0.5, rate: 0.9 + sw * 0.5 }); } }
          if (!q.p.on && !q.p.bot && held > 1.5) { choices(q); toss(q, b, q.to[0]!, g.ms); continue; }
          if (b === huge && g.extra(q.p) && real(b) > 0.8 && guys.some(o => !g.extra(o.p) && o.p.on)) { choices(q); toss(q, b, q.to.find(o => !g.extra(o.p) && (o.p.on || !!o.p.bot)) ?? g.rng.pick(guys.filter(o => !g.extra(o.p))), g.ms); b.fuse += 0.8; continue; }
          if (b.age >= b.fuse && !b.grabAt) { if (b === huge) { g.later(HUSH - 0.35, () => { if (b.at === q && b.state === 'doomed') g.moment(q.p, 5); }); g.sound.dip(0.02, 0.05); } b.state = 'doomed'; b.doom = g.ms; b.kick = 0; u.mood = 'freeze'; b.label.write('uh oh'); }
        } else if (g.ms - b.doom > (b === huge ? HUSH * 1000 : b.inside === 'bang' ? 400 + LATE * 1000 : 650) && !b.grabAt) { if (b.inside !== 'bang') { open1(b); continue; } if (b === huge) victim = q; blow(b); continue; }
        // a robbery: the earliest thumb wins, everybody else meets the floor
        if (b.grabAt && g.now >= b.grabAt) {
          const l = b.grabs.filter(e => e.g.state === 'dive').sort((x, y) => x.t - y.t), win = l[0]?.g; b.grabAt = 0; b.grabs = [];
          if (win) { const from = q.p.name; b.state = 'hold'; b.w.move(0, 0); const paid = bank(b); if (g.level < 0) q.pocket -= Math.round(paid * 0.75); b.by = q; q.u.jolt(win.x < q.x ? 0.5 : -0.5); q.u.mood = 'idle'; win.steals++; win.cool = g.ms + 6000; win.from = q; take(b, win); b.nicked = true; g.fx(q.p, { m: 'Robbed!', sub: 'by ' + win.p.name, s: 'no', v: [40, 30, 40], ms: 800 }); g.fx(win.p, { m: 'YOINK!', sub: 'from ' + from, ms: 600 }); sync(q, true); if (crowd) w.bits.burst('star', win.x, win.y + 2, 1, 8, { colours: [win.p.c, '#ffffff'], speed: 5, size: 0.4, life: 0.7 }); else shout(`${win.p.name} robs ${from}!`, win.p.c, win.x); g.play('zap', { vol: 0.35 }); if (win.steals === 1 || !crowd) speak('parcel.steal', { p: win.p }, 9); }
        }
      }
      for (const q of guys) {
        const u = q.u; q.t += dt; if (q.state !== 'home' || q.boxes.length) q.bored = 0; else if (q.aim) q.had = true; else if (q.had) { q.had = false; q.bored = 0; } else q.bored += dt; q.soot = Math.max(over ? q.soot : 0, q.soot - dt * 0.16); u.flash = clamp(q.soot * 1.15, 0, 0.9);
        if (q.soot > 0.3 && Math.random() < dt * 3 * q.soot) w.bits.burst('puff', u.x, u.y + u.tall, u.z, 1, { colours: ['#6d6575'], speed: 0.4, up: 1, size: 0.4 });
        if (q.state === 'home') {
          u.x = damp(u.x, q.x, 14, dt); q.hop -= dt; u.y = q.y + (q.hop > 0 ? Math.sin((q.hop / 0.32) * Math.PI) * 0.55 : 0); u.z = q.z; u.vx = u.vz = 0; u.spin = damp(u.spin, 0, 10, dt);
          const hot = q.boxes.length ? 1 : 0, inc = boxes.find(b => b.state === 'fly' && b.dest === q); if (hot) { if (q.boxes[0]!.state !== 'doomed') u.mood = 'float'; }
          else if (inc) { u.mood = inc.k > 0.25 ? 'cheer' : 'idle'; u.face = inc.o.position.x > u.x ? 1 : -1; }
          else if (finale && huge?.at && huge.state === 'doomed') { u.mood = 'brace'; u.face = huge.at.x > q.x ? 1 : -1; }
          else { let near: Box | null = null, d = 1e9; for (const b of boxes) { const e = Math.abs(b.o.position.x - q.x) + Math.abs(b.o.position.y - q.y - 2) * 0.7; if (e < d) { d = e; near = b; } } u.mood = near && d < 3.4 && near.state !== 'fly' && swell(near) > 0.6 ? 'brace' : q.sockFor > 5.4 || (bird.on === q && bird.t < 1.4 && q.cool > g.ms - 600) ? 'cheer' : 'idle'; if (near) u.face = near.o.position.x > q.x ? 1 : -1; }
        } else if (q.state === 'dive') {
          const k = clamp(q.t / 0.32); u.x = lerp(q.fx, q.tx, k); u.y = lerp(q.fy, q.ty, k) + Math.sin(k * Math.PI) * 1; u.z = lerp(q.fz, q.tz, k) + Math.sin(k * Math.PI) * 0.9; u.vx = (q.tx - q.fx) / 0.32; u.vy = 2; u.spin = -u.face * k * 0.9;
          if (q.boxes.length) { home(q); } else if (q.t > 0.5) { q.state = 'flat'; q.t = 0; q.cool = g.ms + g.tough(1700, 2400, 2900) * g.kind(q.p, 1, 0.67); u.punch(-0.5); u.vx = u.vy = 0; g.play('thud', { vol: 0.45 }); w.bits.burst('puff', u.x, u.y + 0.3, u.z + 0.3, 4); sync(q, true); }
        } else if (q.state === 'flat') { u.mood = 'dizzy'; u.spin = damp(u.spin, (u.face > 0 ? -1 : 1) * 1.45, 16, dt); if (q.t > (q.soot > 0.6 ? 1 : 0.8)) home(q); }
        else if (q.state === 'back') { const T = 0.42 / q.p.body.stride, k = clamp(q.t / T); u.x = lerp(q.fx, q.x, k); u.y = lerp(q.fy, q.y, k) + Math.sin(k * Math.PI) * 0.9; u.z = lerp(q.fz, q.z, k); u.vx = (q.x - q.fx) / T; u.mood = q.boxes.length ? 'float' : 'air'; if (Math.abs(u.vx) > 0.5) u.face = u.vx > 0 ? 1 : -1; if (k >= 1) { q.state = 'home'; u.vx = 0; u.punch(-0.25); sync(q, true); } }
        else if (q.state === 'sky') {
          const was = u.y; if (finaleBang) u.vy += 34 * dt; u.y = Math.min(u.y + u.vy * dt, H * 1.35); u.spin += dt * 9 * -u.face; const ry = roofAt(u.z) - 0.8; if (was < ry && u.y >= ry && roof.visible) dig(q);
          if (q.t > (finaleBang ? 2.35 : 1.5)) { q.state = 'fall'; q.t = 0; u.y = finaleBang ? shot.ly * 2 + 3 : roofAt(u.z) + 1.6; u.vy = -4; u.spin = Math.PI; if (!over && !bird.on && BIRD.y > roofY0 + 2 && (booms1 || g.rng.chance(0.6))) { booms1 = false; bird.on = q; bird.t = 0; } g.play('wind', { vol: 0.3 }); w.bits.burst('feather', u.x, roofAt(u.z) - 0.9, u.z, 6, { speed: 2, up: 0, gravity: 2.4, colours: ['#fff', '#e8e2d8'] }); }
        } else if (q.state === 'fall') {
          u.vy -= 34 * dt; u.y += u.vy * dt; u.spin = damp(u.spin, 1.5 * u.face, 3, dt); if (u.y <= q.y) { u.y = q.y; u.vy = 0; q.state = 'flat'; q.t = 0; u.punch(-0.7); g.play(finaleBang ? 'crash' : 'thud', { vol: 0.8 }); w.shake(crowd ? 0.08 : 0.18); w.bits.burst('puff', u.x, u.y + 0.2, u.z + 0.3, 10, { colours: ['#3a3440', '#8b8292'], speed: 4 }); q.cool = g.ms + 900; sync(q, true); }
        }
        q.sockFor -= dt; if (q.sock) { q.sock.visible = q.sockFor > 0 && u.visible; q.sock.position.set(u.x + 0.1, u.y + u.tall - 0.02 * S, u.z + 0.12); q.sock.scale.setScalar(S * 0.95 * clamp(q.sockFor * 4) * (1 + 0.25 * clamp(q.sockFor - 6.7) * 3)); q.sock.rotation.z = 0.25 * Math.sin(g.now * 3) - u.spin; }
        if (hug && !ALL) { const on = q.boxes.length > 0 && !over; if (on && !q.rays) q.rays = w.add(rays(q.p.c)); if (q.rays) { q.rays.visible = on; q.rays.position.set(u.x, u.y + u.tall * 0.55, u.z - 0.42); q.rays.scale.setScalar(1.75 + Math.sin(g.now * 9) * 0.08); q.rays.rotation.z = g.now * 0.8; } }
        const topY = hug && q.boxes[0] !== huge ? u.tall + 0.02 + (q.sockFor > 0 ? 0.7 : 0) : q.boxes.length ? u.tall + 0.2 + boxSize(q.boxes[0]!) * (SONG ? 1.42 : 0.98) + (q.boxes.length - 1) * STACK : u.tall + 0.1; // a big parcel is worth more than the name of somebody standing behind it, and in the last silence there is only one name
        const hid = boxes.some(b => b.at !== q && (!hug || b === huge) && b.o.position.z > u.z + 0.3 && Math.abs(b.o.position.x - u.x) < 0.62 * boxSize(b) + tagRoom * 0.3 && Math.abs(b.o.position.y - u.y - u.tall - 0.45) < 0.46 * boxSize(b) + 0.15), alone = finale && huge?.state === 'doomed' && huge.at !== q;
        q.tag.s.visible = q.state !== 'sky' && q.state !== 'fall' && !over && !hid && !alone; q.tag.place(u.x, u.y + topY, u.z + 0.4, dt, crowd && (!ALL || finale) && q.boxes.length ? 1.2 : 1);
        // when everybody gets one, the postman never lets anybody go without for long
        if (ALL && open && q.state === 'home' && !q.boxes.length && (q.p.on || !!q.p.bot) && !boxes.some(b => b.state === 'fly' && b.dest === q)) { q.bare += dt; if (q.bare > 1.2 && boxes.length < n + Math.ceil(n / 4)) { q.bare = 0; deliver(stage && g.rng.chance(0.35) ? 2 : 1, size0, undefined, q); } } else q.bare = 0;
      }
      // the pigeon comes down with somebody, sits on whatever is on top of them, and leaves when it has had enough
      if (!over) {
        bird.t += dt; const q = bird.on;
        if (q) { const topY = q.boxes.length && !(hug && q.boxes[0] !== huge) ? q.u.tall + 0.1 + boxSize(q.boxes[0]!) * 1.05 : q.u.tall - 0.12; BIRD.x = q.u.x; BIRD.z = q.u.z + 0.05; BIRD.y = q.u.y + topY; BIRD.spin = q.state === 'flat' ? 0 : damp(BIRD.spin, 0, 8, dt); BIRD.mood = q.state === 'fall' ? 'flail' : 'idle'; if (Math.random() < dt * 1.3) { BIRD.face *= -1; BIRD.punch(0.2); } if (bird.t > 8 || q.state === 'sky') { bird.on = null; BIRD.vy = q.state === 'sky' ? 22 : 7; g.play('squeak', { vol: 0.3 }); } }
        else { BIRD.mood = 'flail'; BIRD.y = Math.min(H * 2, BIRD.y + BIRD.vy * dt); BIRD.x += dt * 2 * BIRD.face; }
      }
      if (g.now > thinkAt) { thinkAt = g.now + 0.12; const best = [...guys].sort((a, b) => b.pocket - a.pocket)[0]!; leader = best.pocket > 0 ? best : null; for (const q of guys) { q.tag.write(q.pocket, q === leader, crowd && (!ALL || finale) && q.boxes.length > 0); if (!over) sync(q); } if (REG.mood === 'idle') REG.face = 1; }
    };
    let finaleBang = false; g.during(dt => { step(dt); });

    // ------------------------------------------------------------ robots with opinions
    g.botPlay = (p, dt, send) => {
      const q = of.get(p), m = p.bot!; if (!q || over) return true; q.bt -= dt; const b = q.boxes[0];
      if (b) {
        if (q.bplan !== b.id) { q.bplan = b.id; q.bt = g.rng.range(0.5, 1) + (1 - m.speed) * 0.7; q.bwant = lerp(0.42, 1.02, m.nerve) + g.rng.bell() * 0.3 * (1.2 - m.skill); }
        const held = (g.ms - b.since) / 1000; if (q.bt <= 0 && b.state === 'hold' && ((SONG ? b.pitch : swell(b)) > q.bwant || held > (finale && g.extra(p) ? (n > 6 ? 1.9 : 1.2) : lerp(2.4, 7, m.nerve) * F))) { const to = leader && q.to.includes(leader) && g.rng.chance(0.3 + m.skill * 0.3) ? leader : g.rng.pick(q.to); q.bt = 0.4; send({ to: to.p.slot, b: b.id, t: g.ms }); }
      } else if (q.state === 'home' && g.ms > q.cool) {
        const a = q.aim; if (a?.at && loose(a, q) && swell(a) < 0.3 + m.nerve * 0.5) { if (g.rng.chance(dt * (finale ? 0.35 : 0.5) * (g.extra(p) ? 0.5 : 1) * (0.4 + m.speed) / Math.max(1, n / K / 3))) send({ g: a.at.p.slot, t: g.ms }); } else if (g.rng.chance(dt * 0.12)) send({ g: -1, t: g.ms });
      } else if (q.state === 'sky' && g.rng.chance(dt * 5)) send({ f: 1, t: g.ms });
      return true;
    };

    // ------------------------------------------------------------ the running order
    g.hud.prompt('Keep it for money. Pass it before it blows!', undefined, true); g.play('go', { vol: 0.6 }); await g.wait(1.1);
    open = true; const until = g.now + T; g.hud.timer(until);
    for (let i = 0; i < K; i++) { deliver(1, size0, g.rng.range(5, 8) * F * (ALL ? g.rng.range(0.9, 1.7) : 1)); await g.wait(clamp(2.4 / K, 0.07, 0.8)); }
    g.later(2, () => g.hud.prompt(null)); // it hangs exactly where the parcels fly
    let rush = 0; const keep = () => { while (boxes.length + pending < K + rush && open) { pending++; g.later(g.rng.range(0.5, 1.1), () => { pending--; if (open) deliver(stage && g.rng.chance(0.6) ? 2 : 1); }); } };
    const more = async (left: number, word: string, tempo: number) => { await g.loop(() => { keep(); return g.now > until - left; }); stage++; g.sound.hurry(tempo); g.play('fanfare', { vol: 0.7 }); void g.hud.big(word, { secs: 1.2, c: GOLD }).catch(() => {}); lastSay = -9; speak('parcel.gold'); deliver(2, 1.15 * size0); };
    // halfway: the good post arrives, one parcel more than there was before
    await more(g.span(7, 16.5, 41), 'GOLD PAYS DOUBLE!', 1.12);
    // in a long morning it comes in waves, and in the last one there is one more for everybody to worry about
    if (g.length > 0) { await more(20, 'RUSH HOUR!', 1.2); if (n > 3 && !ALL) rush = 1; }
    await g.loop(() => { keep(); return g.now > until - 3; });
    open = false; for (const b of boxes) b.fuse = Math.min(b.fuse, b.age + g.rng.range(1.2, 3.6) * Math.max(1, F));
    await g.loop((_, t) => (!boxes.length && !pending && guys.every(q => q.state !== 'sky' && q.state !== 'fall')) || t > 5.5);
    g.hud.timer(null); for (const b of [...boxes]) { if (b.at) bank(b); b.o.visible = false; } boxes = []; for (const q of guys) sync(q, true);

    // ------------------------------------------------------------ the last parcel
    finale = true; REG.mood = 'brace'; lastSay = -9; speak('parcel.last'); g.hud.prompt('THE LAST PARCEL', 'It pays triple', false);
    huge = make(3, S * (n <= 4 ? 1.4 : 1.6), g.rng.range(7, 9.5) * F * LAST); huge.state = 'fly'; huge.k = 0; huge.T = 1e6; huge.x0 = REG.x; huge.y0 = 3; huge.label.write('To', 'somebody nice');
    { const need = REG.tall + huge.size * (SONG ? 1.7 : 1.3) + 0.9, mid = REG.x + need * 0.52; w.look({ x: mid, y: need * 0.5, z: REG.z + (need * 1.12) / (2 * Math.tan((15 * Math.PI) / 180)), lx: mid, ly: need * 0.5 - 0.2, lz: REG.z }, 0.7); }
    const show = { on: true }; g.during(() => { if (!show.on) return true; huge.k = 0; huge.o.position.set(REG.x, REG.tall + 0.9 + Math.sin(g.now * 30) * 0.02, REG.z + 0.2); huge.o.scale.setScalar(huge.size); });
    await g.hush(1.8); show.on = false; REG.mood = 'cheer'; REG.punch(0.6); w.look(shot, 0.7); g.sound.hurry(1.28); g.play('horn', { vol: 0.6 }); lob(huge, spare([], true), REG.x, REG.tall + 0.9, REG.z, 'pays triple'); g.later(1.8, () => g.hud.prompt(null)); g.later(0.6, () => { REG.mood = 'idle'; });
    let quiet = false; await g.loop((_, t) => {
      const q = huge.at ?? huge.dest, k = 0.28, near = huge.state === 'doomed', tall = q.u.tall + boxSize(huge) * (SONG ? 1.6 : 1.25) + 0.9, back = q.z + (tall * 1.12) / (2 * Math.tan((15 * Math.PI) / 180));
      if (near) w.chase({ x: q.x * 0.94, y: q.y + tall * 0.55, z: back, lx: q.x, ly: q.y + tall * 0.47, lz: q.z }, 6); // so close that there is nothing else in the world
      else { // whoever has it, the parcel and the name on top of it are always inside the picture
        let high = 2.2, z = shot.z * (n <= 4 ? 1.04 : 0.93), ly = lerp(shot.ly, q.y + 2, n <= 4 ? 0 : k); const up = () => Math.max(q.y, q.u.y) + tall - ly - (z - q.z) * Math.tan((14.4 * Math.PI) / 180); if (up() > 0) { z = shot.z * 1.05; ly += Math.max(0, up()); high = 4.5; }
        w.chase({ x: q.x * k, y: shot.y, z, lx: q.x * k, ly, lz: 0 }, high);
      }
      if (near !== quiet) { quiet = near; if (near) { DOTTY.mood = 'brace'; g.play('ding', { vol: 0.9 }); g.play('creak', { vol: 0.5, delay: 0.55 }); } else g.sound.dip(1, 0.05); } if (t > g.tough(17, 14, 11) * LAST && huge.state === 'hold') huge.fuse = Math.min(huge.fuse, huge.age); return !!victim;
    });
    // ---- everybody, and the roof
    const v = victim as unknown as Guy; over = true; finaleBang = true; g.pads({ k: 'wait', msg: 'KABOOM!', sub: 'Look at the TV!', up: true }); g.fx(g.players, { f: '#ff7f1f', v: [300, 80, 200], s: 'thud', ms: 500 });
    g.hit(v.u, 3, GOLD); launch(v, 13); w.slow = 0.4; g.play('crash'); w.look({ ...shot, z: shot.z * 1.06, y: shot.y + 0.4 }, 0.12); g.play('bang', { rate: 0.6 }); g.play('gasp', { delay: 0.5, vol: 0.7 });
    for (const q of guys) if (q !== v) { q.soot = 1; q.u.flashColour.set(SOOT); q.u.punch(-0.6); q.u.jolt(q.x > v.x ? 0.6 : -0.6); }
    for (const u of [REG, DOTTY]) { u.flashColour.set(SOOT); u.flash = 0.9; u.punch(-0.5); u.mood = 'freeze'; }
    w.bits.burst('puff', v.u.x, v.y + 2, 1.5, 26, { colours: ['#3a3440', '#5a5262', '#8b8292'], speed: 15, size: 1.3, life: 0.9 });
    for (const b of beams) b.visible = false; // no roof, no holes, no light coming through them
    let rv = 15, ra = 0; g.during((dt, t) => { const k = dt * w.slow; rv -= 5 * k; ra += k; roof.position.y += rv * k; roof.position.z -= 7 * k; roof.rotation.z = Math.sin(ra * 1.3) * 0.5; roof.rotation.x = -TILT - ra * 0.5; if (t > 3.4) { roof.visible = false; return true; } });
    g.later(0.5, () => { w.slow = 1; w.light('day', { sky: SKY, spread: Math.max(11, half + 3) }); });
    // nobody moves. nobody speaks. something small comes down and lands on somebody important.
    const last = drawer(g, ['on-bird', 'on-sock', 'on-shade'])[0]!, host = last === 'on-shade' ? DOTTY : REG, knit = sock(); spent(g, last); if (last === 'on-sock') w.add(knit); if (last === 'on-shade') w.set.attach(SHADE); for (const q of guys) q.sockFor = 0; bird.on = null;
    let sat = false; await g.loop((_, t) => {
      for (const q of guys) if (q !== v) q.u.mood = 'freeze'; const k = clamp((t - 0.9) / 1), sway = Math.sin(k * 11) * (1 - k), ty = host.y + host.tall, y = lerp(H * 1.15, ty, last === 'on-shade' ? k * k : k);
      if (last === 'on-bird') { BIRD.face = -1; BIRD.x = lerp(host.x + 7, host.x, k); BIRD.z = host.z + 0.1; BIRD.y = lerp(H * 1.1, ty - 0.15, k * k) + Math.abs(Math.sin(k * 12)) * (1 - k) * 0.6; BIRD.vx = -4 * (1 - k); BIRD.spin = 0; BIRD.mood = k < 1 ? 'flail' : 'idle'; }
      else if (last === 'on-sock') { knit.visible = true; knit.position.set(host.x + sway * 1.2, y, host.z + 0.2); knit.rotation.z = sway * 0.8 + 0.15; knit.scale.setScalar(S * 1.3); }
      else { SHADE.position.set(host.x, y + 0.05, host.z + 0.1); SHADE.rotation.set(0.1, 0, (1 - k) * 5); SHADE.scale.setScalar(S * 1.35); }
      if (k >= 1 && !sat) { sat = true; host.punch(-0.35); g.play(last === 'on-bird' ? 'squeak' : last === 'on-sock' ? 'pop' : 'bell', { vol: 0.8 }); if (last === 'on-bird') BIRD.punch(-0.4); w.bits.burst(last === 'on-bird' ? 'feather' : 'puff', host.x, ty + 0.4, host.z + 0.3, 4, { colours: ['#cfd5de', '#ffffff'], speed: 1.5, up: 2, gravity: 2 }); } return t > 2.5;
    });
    for (const q of guys) if (q !== v) { q.u.mood = 'sad'; }
    await g.loop((_, t) => { for (const q of guys) if (q !== v) q.u.mood = 'sad'; return (v.state === 'flat' && v.t > 0.1) || t > 3; });
    g.sound.dip(1, 0.4); lastSay = -9; speak('parcel.after'); await g.loop((_, t) => { for (const q of guys) if (q !== v) q.u.mood = 'dizzy'; return t > 1.1; });

    // ------------------------------------------------------------ counting the money
    const list = g.rank(p => of.get(p)!.pocket), real1 = new Set(g.cast), firsts = list.map(l => l.filter(p => real1.has(p))).find(l => l.length)!, champ = of.get(firsts[0]!)!, sad = guys.filter(q => real1.has(q.p) && !firsts.includes(q.p) && !list[0]!.includes(q.p));
    g.during(() => { champ.u.mood = 'cheer'; champ.u.spin = 0; champ.soot = damp(champ.soot, 0, 3, 0.03); for (const q of guys) if (q !== champ && q.state === 'home') q.u.mood = firsts.includes(q.p) ? 'cheer' : 'idle'; });
    w.look({ x: champ.x * 0.7, y: champ.y + 2.4, z: champ.z + shot.z * 0.55, lx: champ.x * 0.7, ly: champ.y + 1.6, lz: champ.z }, 0.8); g.play('win'); g.play('cheer'); w.bits.burst('coin', champ.x, champ.y + 7, champ.z + 0.8, 60, { colours: [GOLD, '#ffe28a', '#e09a10'], speed: 3, up: 1, size: 0.42, life: 3, floor: champ.y + 0.05, gravity: 9 }); w.bits.confetti(champ.x, champ.y + 7, champ.z + 2, 12, 90);
    w.tag(champ.u, `${champ.p.name}: ${plural(champ.pocket, 'coin')}`, { c: champ.p.c, size: 1.4 }); await g.wait(1.9);
    const worst = sad.includes(v) ? v : sad.sort((a, b) => b.booms * 150 + b.lost - (a.booms * 150 + a.lost))[0], times = ['', 'once', 'twice', 'three times', 'four times', 'five times'];
    // the replay shows the parcel by itself, but not the bang, so that goes off again the moment the parcel is gone
    if (worst?.last) { const o = worst.last.o, colours = ['#3a3440', '#8b8292']; let there = false, gone = false, clean = false; w.every(() => { if (!w.replaying) return; if (!clean) { clean = true; w.untag(champ.u); for (const q of guys) q.u.flash = 0; REG.flash = DOTTY.flash = 0; } if (gone) return; const u = worst.u; if ((there && !o.visible) || (u.y > worst.y + 0.25 && u.vy > 1)) { gone = true; for (const q of guys) if (q === worst || worst === v) { q.u.flashColour.set(SOOT); q.u.flash = 0.9; } const y = u.y + u.tall; w.bits.burst('bang', u.x, y, u.z + 0.6, 1, { colours: [GOLD], size: 6, speed: 0, up: 0, life: 0.5, gravity: 0 }); w.bits.burst('bang', u.x, y, u.z + 0.7, 2, { colours: ['#ff7f1f'], size: 4, speed: 1, up: 0, life: 0.6, gravity: 0 }); w.bits.burst('puff', u.x, y, u.z + 0.5, 14, { colours, speed: 5, size: 1, life: 1 }); g.play('bang'); } there = o.visible; }); }
    const why = (l: string[]) => g.rng.pick(l), c = champ.pocket, few = worst?.lost ? `${plural(worst.lost, 'coin')} lighter` : 'nothing to lose';
    g.finish({
      order: list, marks: { of: new Map(guys.map(q => [q.p, q.pocket])), say: x => plural(Math.round(x), 'coin') },
      best: champ.booms === 0 ? why([`Pocketed ${c} coins and kept both eyebrows`, `${c} coins and not a scorch mark`]) : champ.steals > 2 ? why([`${c} coins, mostly stolen from relatives`, `Robbed ${champ.steals} people. Banked ${c} coins`]) : why([`${c} coins, only slightly on fire`, `${c} coins, and most of a hat`]),
      worst: worst && { p: worst.p, why: worst === v ? (v.lastLoss > 20 ? `Lost ${v.lastLoss} coins and the entire roof` : 'Signed for the parcel that removed the roof') : worst.booms ? `Through the roof ${times[Math.min(5, worst.booms)]}, ${few}` : why(['Never exploded. Never got rich either', 'Perfectly safe, and perfectly poor']) },
    });
  },
};
/** wood that is lit a little from inside, because the underside of a roof never sees the sun */
const glow = (hex: string, k: number) => { const m = paint(hex).clone(); m.userData = {}; m.map = null; m.emissive.set(hex); m.emissiveIntensity = k; return m; };
export default parcel;
