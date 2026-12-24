import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import type { Doodle } from '../../shared/doodle';
import { clamp, damp, lerp, ordinal, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { paint, poster, sign, TINT } from '../world/kit';
import type { Prop } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { FLOORS, glow, pickBlocks, rung, wall, type Spot } from './_climb-blocks';
import { card, D, levelY, stack, top, type Climber, type Ctx, type Knock, type Past, type Plat } from './_climb-core';
import { haunt, type Haunt } from './_climb-haunts';
import { bake, balloon, DUCK, FRIDGE, GOOSE, PIANO, rays, SAFE, star, storey, TEAPOT, throne, trapJelly, wave } from './_climb-set';
import { backdrop, PLACES, TRUNKS } from './_climb-venue';

/**
 * The Climb, the grand final. A tower of silly things stands in a rising sea of custard with a throne on top.
 * Contestants pace up and down their ledge by themselves and one tap jumps. Early swims are forgiven
 * (the custard spits you out), later you stay in and fire custard at everybody above you.
 * When somebody reaches the last ledge, or time is short, the custard throws everybody up there for one last leap.
 *
 * Nothing is the same twice: five blocks from a drawer (_climb-blocks), props from tonight's events (_climb-haunts),
 * five places with a rule of physics each (_climb-venue), and shuffled cargo, thrones and endings in here.
 */
interface Blob { by: Climber; o: THREE.Mesh; x: number; y: number; vy: number; top: number }
interface Patch { on: Plat; dx: number; left: number; o: THREE.Mesh }
interface Goose { u: Puppet; x: number; y: number; dir: number; wait: number; hit: boolean; by?: Player; hunt?: boolean; rider?: Puppet }
/** a jelly left on a ledge by somebody who was Worst in Show */
interface Lump { by: Player; on: Plat; x: number; o: THREE.Object3D; wob: THREE.Object3D; bump: number; last: Map<Climber, number>; rider: Puppet }
interface Cargo { u: Puppet; name: string; word: string; tag: string }

/** how far up tonight's tower goes: its blocks, the last ledge and the throne above it. These and the next are set while the curtain is closed */
let BLOCKS = 5, LAST = BLOCKS * 4, TOP = LAST + 2;
/** for this many seconds the custard spits everybody out. After that it does so once more each */
let MERCY = 18;
/** when the custard loses patience and throws everybody up to the last ledge */
let PATIENCE = 39;
/** whatever builds up on the way takes this many times as long */
let RAMP = 1;
const EDGE = 10, DIST = 46, TILT = 0.17, GOO = ['#ffdf6b', '#ffe99a', '#f7c93e'];
const SIGNS = ['No jumping', 'Nearly halfway', 'Who put this here', 'Mind the goose', 'You are not allowed up here', 'Please use the stairs', 'Wet paint. And custard', 'Not insured', 'Emergency exit: down', 'Do not feed the judges'];
/** thrones, endings and reasons that have been out this evening */
const spent = (g: Game) => g.memo('climb.spent', () => ({ l: [] as string[] }));
/** something from a drawer, preferring what has not been out this evening */
function fresh<T extends string>(g: Game, drawer: readonly T[], from: string): T { const s = spent(g); let l = drawer.filter(q => !s.l.includes(from + q)); if (!l.length) { s.l = s.l.filter(k => !drawer.some(q => from + q === k)); l = [...drawer]; } const q = g.rng.pick(l); s.l.push(from + q); return q; }

/** why somebody won. No sentence comes back before midnight, however many finals there are, and a number does not make it a new one */
function reason(g: Game, first: string[], then: string[]): string { const s = spent(g), key = (q: string) => 'why' + q.replace(/(Climbed|That was|Swallowed) [\w]+/, '$1'), left = (l: string[]) => l.filter(q => !s.l.includes(key(q))), a = left(first), b = left(then), q = g.rng.pick(a.length ? a : b.length ? b : [...first, ...then]); if (!s.l.includes(key(q))) s.l.push(key(q)); return q; }

let plats: Plat[] = [], rows: Plat[][] = [], sea: THREE.Group, waves: THREE.Mesh[] = [], shine: THREE.Group, seat: THREE.Group, bal: THREE.Group, string: THREE.Mesh, judgesU: Puppet[] = [], lumps: Lump[] = [], cargo: Cargo[] = [], pianoAt = 0, geyser: THREE.Mesh, duck: Puppet, pot: Prop, slots: { on: Plat; x: number }[] = [], beam: THREE.Group | null = null, sock: THREE.Group | null = null, chevrons: { o: THREE.InstancedMesh; p: Plat }[] = [], arrows: THREE.InstancedMesh[] = [], mood = 'still';
/** height of the custard */
let goo = -0.7;
/** how far above its place the last step still hangs */
let gate = 0;
/** the throne comes down after the step, slowly, so that everybody can push for a good spot first */
let sink = 0;
/** height of the custard at each person's worst moment, so that the replay is not under water */
let gooThen = new Map<Player, number>();
/** things that fall or fly into people. The replay has to show them, or somebody is flattened by nothing at all */
let foes = new Set<Puppet>(), tidied = false;
/** once, when the replay starts */
function tidyReplay(g: Game) {
  // the replay takes off anything well in front of the star, which here is the very fridge that hits them
  const p = g.result?.worst?.p, m = p && g.world.moments.get(p); if (m) for (const q of m.frames) { const me = q.s.find(z => z.u === m.u); if (!me) continue;
    // in a crowd the star stands in the front row, for once
    for (const z of q.s) if (foes.has(z.u)) z.z = Math.min(z.z, me.z + 0.4); else if (z.u !== m.u && !judgesU.includes(z.u)) z.z = Math.min(z.z, me.z - 0.12);
    for (const z of q.o) if (z.o === bal && z.p.z > me.z + 0.9) z.v = false; }
  // only the star wears a name in the replay, not whoever won
  if (p && m) { for (const q of g.players) { const u = g.world.puppet(q); if (u !== m.u) g.world.untag(u); } g.world.tag(m.u, p.name, { c: p.c, size: 1 }); }
  // and when it takes away the body of a ledge, the rest goes too: a cow is more than her spots
  for (const l of plats) { let big: THREE.Mesh | null = null, size = 0; l.o.traverse(o => { const q = o as THREE.Mesh; if (!q.isMesh) return; if (!q.geometry.boundingSphere) q.geometry.computeBoundingSphere(); const d = q.geometry.boundingSphere!.radius; if (d > size) { size = d; big = q; } }); if (big && !(big as THREE.Mesh).visible) l.o.visible = false; }
}

const shotAt = (mid: number, h: number, x = 0) => ({ x: x * 0.6, y: mid + Math.sin(TILT) * DIST, z: Math.cos(TILT) * DIST, lx: x, ly: mid, lz: 0, fov: (Math.atan(h / 2 / DIST) * 360) / Math.PI });
/** the person who sent a trap, riding on it */
const rider = (g: Game, p: Player, sc: number) => { const u = g.world.extra((p.look ?? p.d ?? GOOSE) as Doodle, p.c); u.scale = sc; u.mood = 'cheer'; u.visible = false; foes.add(u); return u; };

const climb: Round = {
  id: 'climb', final: true, name: 'The Climb', how: 'Tap to jump. The custard is rising!', mood: 'chaos', thumb: 'btn', min: 2, max: 40, secs: 60, music: 'finale', light: 'day',
  lines: {
    'climb.title': [{ w: 'R', t: 'One tower. One throne. An unreasonable amount of custard.' }, { w: 'R', t: 'The grand final. My moustache is trembling.' }, { w: 'D', t: 'This is it! Somebody hold my bow!' }, { w: 'R', t: 'Every champion has stood on that throne. Briefly.' }, { w: 'D', t: 'We built it ourselves! Please do not lean on it!' }],
    'climb.up': [{ w: 'D', t: 'The custard is coming, sweethearts! Up, up, up!' }, { w: 'R', t: 'Do hurry. It is still warm.' }, { w: 'D', t: 'Do not look down! It is delicious down there!' }, { w: 'R', t: 'Nobody has checked if this is safe.' }],
    'climb.burp': [{ w: 'R', t: 'Sent back by the custard: {p}.' }, { w: 'D', t: 'It spat them out! It has standards!' }, { w: 'R', t: 'Even the custard did not want {p}.' }],
    'climb.in': [{ w: 'R', t: '{p} is now a pudding.' }, { w: 'R', t: 'Lost to dessert: {p}.' }, { w: 'D', t: 'They are armed now, Reginald. With custard.' }],
    'climb.fall': [{ w: 'R', t: 'All the way down goes {p}.' }, { w: 'D', t: 'They hit every single thing on the way!' }, { w: 'R', t: 'Gravity remains undefeated.' }, { w: 'D', t: 'Ooh. They bounced. Twice!' }],
    'climb.drop': [{ w: 'D', t: 'Reginald, I have dropped something. Something big.' }, { w: 'R', t: 'Who tied this? Who tied this knot?' }, { w: 'D', t: 'Look out below! Sorry! Sorry!' }, { w: 'R', t: 'That was a loan.' }],
    'climb.trap': [{ w: 'R', t: 'With warm regards from {p}.' }, { w: 'R', t: 'Revenge, by {p}.' }, { w: 'D', t: 'Oh, that one was personal!' }],
    'climb.last': [{ w: 'D', t: 'Everybody back in! One last leap!' }, { w: 'R', t: 'The custard has thrown them all up again. Charming.' }, { w: 'D', t: 'It is anybody\'s! It is really anybody\'s!' }, { w: 'R', t: 'Form an orderly queue. Or do not.' }],
    'climb.miss': [{ w: 'R', t: 'Missed. Oh, that is going to sting.' }, { w: 'D', t: 'So close! And now so far!' }, { w: 'R', t: 'One does not simply sit down.' }],
    'climb.win': [{ w: 'R', t: 'Everybody, please stand for {p}!' }, { w: 'R', t: 'The throne belongs to {p}!' }, { w: 'R', t: 'Ruler of all this furniture: {p}!' }],
  },

  set(g) {
    const w = g.world, n = g.players.length, r = g.rng, v = clamp(Math.floor(g.venue), 0, 4), place = PLACES[v]!;
    BLOCKS = g.span(2, 5, 9); LAST = D.LAST = BLOCKS * 4; TOP = LAST + 2; RAMP = g.span(0.45, 1, 1.8); PATIENCE = g.span(17, 39, 70); MERCY = g.span(8, 18, 32) * g.tough(99, 1, 0.7); D.books = g.memo('climb.books', () => ({ n: 0 }));
    D.venue = v; D.STEP = n > 20 ? 3 : n > 12 ? 3.25 : n > 6 ? 3.5 : 3.7; D.SC = n > 20 ? 1.08 : n > 12 ? 1.16 : n > 6 ? 1.24 : 1.34; D.VIEW = D.STEP * 4.85;
    // on the moon everybody jumps twice as high and takes twice as long about it
    const h1 = D.STEP * 1.38, moon = v === 4, h = moon ? h1 * 2 : h1; D.G = h1 * (moon ? 3.1 : 8); D.VJ = Math.sqrt(2 * D.G * h); D.AIR = D.VJ / D.G + Math.sqrt((2 * (h - D.STEP * (moon ? 2 : 1))) / D.G); D.GLIDE = moon ? 0.52 : 1; D.FALL = moon ? 10 : 21;
    goo = -0.7; gate = sink = 7.5; gooThen = new Map(); foes = new Set(); tidied = false; waves = []; judgesU = []; lumps = []; slots = []; chevrons = []; arrows = []; beam = sock = null;
    backdrop(w, v, r, levelY(TOP));

    // ---- the tower: a ground floor, five blocks out of the drawer, a last ledge, a step and a throne
    plats = []; rows = Array.from({ length: TOP + 1 }, () => []);
    const place1 = (lv: number, q: Spot, wide: boolean, hang = 8) => {
      const o = rung(q.k, q.w, r, v, D.STEP, hang, wide), rags = o.getObjectByName('rags'); if (rags) o.remove(rags); bake(o); if (rags) o.add(rags); w.add(o, q.x, levelY(lv), 0);
      const p: Plat = { lv, kind: q.k, w: q.w, wide, home: q.x, y0: levelY(lv), x: q.x, y: levelY(lv), dy: 0, vx: 0, amp: q.amp ?? 0, per: q.per ?? 7, ph: q.ph ?? 0, o, wob: o.getObjectByName('wob') ?? null, crack: 0, gone: 0, bump: 0, fall: 0, trick: q.trick ?? '', tilt: 0, tiltV: 0, belt: q.belt ?? 0, t: q.trick === 'door' || q.trick === 'puff' || q.trick === 'hic' ? q.ph ?? 0 : 0, shut: false };
      plats.push(p); rows[lv]!.push(p); return p;
    };
    const blocks = pickBlocks(g, BLOCKS), floors = r.shuffle(FLOORS[v]!), scrawl = g.played.includes('scribble') ? r.int(1, Math.max(1, BLOCKS - 2)) : -1; let k = r.int(0, 6);
    place1(0, { k: floors[3]!, x: 0, w: 21 }, true);
    blocks.forEach((b, i) => {
      const lv = 1 + i * 4;
      b.rows.forEach((row, j) => { for (const q of row) place1(lv + j, q, false, (3 - j) * D.STEP - 0.3); });
      if (i === scrawl) { const j = b.rows.findIndex(row => row.length === 1 && row[0]!.w < 11), at = lv + (j < 0 ? 1 : j), x = j < 0 ? 0 : 8 * (r.chance(0.5) ? 1 : -1); place1(at, { k: 'scrawl', x, w: 4.4 }, false); }
      const f = place1(lv + 3, { k: i === BLOCKS - 1 ? (v === 0 ? 'cake' : floors[1]!) : floors[i % 4]!, x: 0, w: i === BLOCKS - 1 ? 20.4 : 19.4 }, true);
      if (v === 2 && i < BLOCKS - 1) { // the big city never stands still: moving pavements
        f.belt = i % 2 ? 2 : -2; const s = new THREE.Shape(); const d = Math.sign(f.belt); s.moveTo(-0.3 * d, 0); s.lineTo(0.1 * d, 0); s.lineTo(0.4 * d, 0.22); s.lineTo(0.1 * d, 0.44); s.lineTo(-0.3 * d, 0.44); s.lineTo(0, 0.22); const m = new THREE.InstancedMesh(new THREE.ShapeGeometry(s), glow('#8dff9a'), 16), o = new THREE.Object3D(); for (let q = 0; q < 16; q++) { o.position.set((q - 7.5) * 1.18, -0.72, 1.42); o.updateMatrix(); m.setMatrixAt(q, o.matrix); } m.frustumCulled = false; f.o.add(m); chevrons.push({ o: m, p: f });
      }
      const wide = lerp(12, 8, i / BLOCKS);
      if (b.wall) { const m = wall(b.wall, D.STEP * 4 - 0.2, r); w.add(m, r.range(-0.2, 0.2), levelY(lv - 1), -1.85); }
      for (let j = 0; j < 4; j++) { const q = (b.wall ? b.wall.w + 2.4 : wide) + r.range(-0.8, 0.8), t = TRUNKS[v]; const m = t ? poster(q, D.STEP + 0.05, (c, W, H) => { t(c, W, H, r); c.fillStyle = 'rgba(50,40,90,.22)'; c.fillRect(0, 0, W, H); }, { px: 40, depth: 1.6 }) : storey(k++, q, D.STEP + 0.05, r); m.castShadow = false; w.add(bake(m), r.range(-0.4, 0.4), levelY(lv - 1 + j), -2.9); }
      const at = sign(r.pick(b.signs), 5.8, 1.15, { bg: TINT.paper }); at.rotation.z = r.range(-0.05, 0.05); w.add(at, r.pick([-2.6, 0, 2.6]), levelY(lv - 1) + D.STEP - 2.35, -1.35);
    });
    const read: number[] = []; for (let i = 0; i < Math.ceil((BLOCKS - 1) / 2); i++) { const lv = 3 + i * 8; let q = (g.venue * 2 + i + 1 + r.int(0, 7)) % SIGNS.length; while (read.includes(q)) q = (q + 1) % SIGNS.length; read.push(q); const s = sign(SIGNS[q]!, 5.4, 1.1, { bg: '#ffe9a8' }); s.rotation.z = r.range(-0.08, 0.08); w.add(s, r.pick([-6.4, 6.4]), levelY(lv) + D.STEP - 2.2, -1.5); }
    place1(LAST + 1, { k: 'gold', x: 0, w: n > 12 ? 6 : 7.4 }, false);
    // a throne with a temper: it stands still only for a small family. On the moon it hangs a storey higher, or one jump would do
    mood = fresh(g, n > 6 ? ['slide', 'bob'] : ['still', 'slide', 'bob'], 'throne'); const high = place1(TOP, { k: 'gold', x: 0, w: n > 6 ? 3 : 3.5, amp: mood === 'slide' ? g.tough(1.2, 2.3, 3) : 0, per: g.tough(7, 5, 4.2) }, false); if (v === 4) high.y0 += D.STEP * 0.95;
    shine = rays(9); bake(shine); for (const c of shine.children) c.renderOrder = -1; w.add(shine, 0, levelY(TOP) + 2.4, -5);
    seat = throne(); bake(seat); w.add(seat, 0, levelY(TOP), 0);

    // ---- revenge: jellies go on the wide ledges, one each, and carry the name and the face of whoever sent them
    slots = r.shuffle(blocks.slice(1).flatMap((_, i) => (BLOCKS > 2 ? [-1, 1] : [-1, 0, 1]).map(s => ({ on: rows[i * 4 + 4]![0]!, x: s * r.range(4.6, 6.8) }))));
    for (const t of g.traps.filter(q => q.what === 'jelly')) { const s = slots.shift(); if (!s) break; const o = trapJelly(t.p.name); w.add(o, s.x, s.on.y, 0); lumps.push({ by: t.p, on: s.on, x: s.x, o, wob: o.getObjectByName('wob')!, bump: 0, last: new Map(), rider: rider(g, t.p, 0.62) }); }

    // ---- stars, further and further from home
    for (let i = 0; i < g.span(14, 24, 36); i++) { const s = bake(star(r.range(0.25, 0.6), r.pick(['#ffd766', '#fff3c4', '#ffc61a']))), x = (i % 2 ? 1 : -1) * r.range(4, 21), ph = r.range(0, 6); w.add(s, x, r.range(levelY(v === 4 ? 2 : Math.round((TOP * 7) / 11)), levelY(TOP) + 9), r.range(-13, -6)); w.every((_, t) => { s.rotation.z = Math.sin(t * 0.8 + ph) * 0.03; s.position.x = x + Math.sin(t * 0.8 + ph) * 0.2; }); }

    // ---- the sea of custard
    sea = new THREE.Group(); const block = new THREE.Mesh(new THREE.BoxGeometry(110, 26, 12.5), paint(place.custard, 0.45)); block.position.set(0, -13.12, -4.8); block.receiveShadow = true; sea.add(block);
    for (const [z, hex, amp, len] of [[1.55, '#ffdf6b', 0.17, 6], [3.3, '#ffe68a', 0.2, 7.5]] as const) { const m = wave(110, hex, amp, len, z); m.position.z = z; m.userData.len = len; sea.add(m); waves.push(m); }
    if (v === 4) { const m = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 26), paint('#e0b83a', 0.6), 24), o = new THREE.Object3D(); for (let i = 0; i < 24; i++) { const s = r.range(0.5, 1.6); o.position.set((i - 12) * 2.4 + r.range(-0.8, 0.8), -1 - s * 0.6 - r.range(0, 2.2), 3.66); o.scale.set(s, s * 0.45, 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.frustumCulled = false; sea.add(m); }
    w.set.add(sea); geyser = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 1, 20), paint('#ffe07a', 0.4)); geyser.visible = false; w.set.add(geyser);
    duck = w.extra(DUCK, '#ff7f1f'); duck.scale = 0.8; duck.mood = 'sit'; pot = w.prop(TEAPOT, 1.7, 0, -5, 2.6, { still: true });

    // ---- the judges, and the things they were asked not to bring
    bal = balloon(); bake(bal); w.set.add(bal); w.film(bal); string = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), paint(TINT.ink)); string.position.y = -1.3; bal.add(string);
    for (const [d, c] of [[REGINALD, '#24305e'], [DOT, '#f56fae']] as const) { const u = w.extra(d, c); u.scale = 1.05; u.mood = 'idle'; judgesU.push(u); }
    const things = r.shuffle([[PIANO, 'grand piano', 'PLONK!', 'Help'], [FRIDGE, 'fridge', 'CLONK!', 'Brrr'], [SAFE, 'safe', 'CLANG!', 'Perfectly safe']] as const);
    cargo = things.map(([d, name, word, tag]) => { const u = w.extra(d as Doodle, '#c0392b'); u.scale = 1.2; u.mood = 'float'; u.visible = false; foes.add(u); return { u, name, word, tag }; }); pianoAt = cargo.findIndex(q => q.name === 'grand piano');

    // ---- what is different about this place
    if (v === 3) { beam = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ color: '#fff6d0', transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }), c = new THREE.Mesh(new THREE.CircleGeometry(2.1, 40), m), cone = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-2.1, 0), new THREE.Vector2(2.1, 0), new THREE.Vector2(0.35, 26), new THREE.Vector2(-0.35, 26)])), m.clone()); (cone.material as THREE.MeshBasicMaterial).opacity = 0.1; beam.add(c, cone); beam.visible = false; w.set.add(beam); }
    if (v === 1) { sock = new THREE.Group(); for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.62 - i * 0.08, 0.7 - i * 0.08, 0.7, 14), paint(i % 2 ? '#fffaf0' : '#ff7f1f')); c.position.x = 0.35 + i * 0.7; c.rotation.z = Math.PI / 2; sock.add(c); } const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 6, 8), paint(TINT.ink)); pole.position.y = -2.6; const hold = new THREE.Group(); hold.add(bake(sock), pole); hold.name = 'sock'; w.set.add(hold); }
    // in a crowd everybody has an arrow in their own colour, and tapping makes it jump
    if (n > 12) for (const [s, hex] of [[1.4, '#1d1a26'], [1, '#ffffff']] as const) { const m = new THREE.InstancedMesh(new THREE.ConeGeometry(0.2 * s, 0.36 * s, 4), new THREE.MeshBasicMaterial({ color: hex }), n), c = new THREE.Color(); m.frustumCulled = false; g.players.forEach((p, i) => m.setColorAt(i, c.set(s > 1 ? '#1d1a26' : p.c))); if (s > 1) (m.material as THREE.MeshBasicMaterial).color.set('#ffffff'); arrows.push(m); w.set.add(m); }

    // only what people stand on throws a shadow: the scenery behind it would cost as much again for nothing
    for (const o of w.set.children) if (o.position.z < -1 || o === sea || o === bal || (n > 12 && o === seat)) o.traverse(q => { q.castShadow = false; });
    if (n > 12) for (const p of plats) { let first = true; p.o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh || !m.castShadow) return; if (!first) m.castShadow = false; first = false; }); }
    w.light(v === 4 ? 'space' : v === 3 ? 'theatre' : v === 2 ? 'dusk' : 'day', { spread: 24 }); w.cam.far = 260;
    const sky = place.sky, cs = sky.map(s => new THREE.Color(s[0])), bg = w.scene.background as THREE.Color, day = w.sun.color.clone(), late = new THREE.Color(v < 2 ? '#ffe2c4' : '#ffffff').lerp(day, 0.3), dir = new THREE.Vector3();
    w.every((dt, t) => {
      const ly = w.shot.ly, q = clamp(ly / levelY(TOP)); let i = 0; while (i < sky.length - 2 && q > sky[i + 1]![1]) i++;
      bg.lerpColors(cs[i]!, cs[i + 1]!, smooth((q - sky[i]![1]) / (sky[i + 1]![1] - sky[i]![1]))); w.sun.color.lerpColors(day, late, clamp(q * 1.4));
      // the sun follows the camera only part of the way up, so slide its shadow window the rest
      dir.subVectors(w.sun.position, w.sun.target.position).normalize(); const up = ly * 0.6 * Math.sqrt(Math.max(0, 1 - dir.y * dir.y)), c = w.sun.shadow.camera, R = 21; c.left = -R; c.right = R; c.bottom = up - R * 0.62; c.top = up + R * 0.62; c.near = 1; c.far = 120; c.updateProjectionMatrix();
      if (w.replaying && !tidied) { tidied = true; tidyReplay(g); }
      const worst = g.result?.worst?.p, y = w.replaying && worst ? (gooThen.get(worst) ?? goo) : goo; sea.position.y = y + Math.sin(t * 1.3) * 0.06;
      waves.forEach((m, j) => { const len = m.userData.len as number; m.position.x = ((t * (j ? 1.5 : -1.1)) % len); });
      shine.rotation.z += dt * 0.25; pot.mesh.position.set(9 - ((t * 0.4) % 26), y - 0.9 + Math.sin(t * 1.7) * 0.12, 2.6); pot.mesh.rotation.z = Math.sin(t * 1.2) * 0.2;
      for (const q of lumps) { const s = 1 + Math.sin(t * 6 + q.x) * 0.03 + q.bump; q.wob.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); }
      for (const p of plats) if (p.wob) { const s = 1 + Math.sin(t * (p.trick === 'hic' ? 1.7 : 7) + p.lv) * (p.trick === 'hic' ? 0.035 : 0.02) + p.bump; p.wob.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); }
      for (const q of chevrons) q.o.position.x = (t * q.p.belt) % 1.18;
      stack(w, dt);
      if (arrows.length) { const hide = w.replaying; for (const a of arrows) a.visible = !hide; }
    });
    w.look(shotAt(levelY(TOP) + 1.6, 13), 0);
  },

  async play(g) {
    const w = g.world, r = g.rng, n = g.players.length, v = D.venue, place = PLACES[v]!, { STEP, SC, VIEW, G, VJ, AIR, GLIDE, FALL } = D, fs: Climber[] = [], blobs: Blob[] = [], patches: Patch[] = [], geese: Goose[] = [];
    let live = false, over = false, clock = 0, outs = 0, champ: Climber | null = null, lead = levelY(0), leadLv = 0, lastSay = -9, camMid = 0, camH = VIEW, camX = 0, hushFor: Climber | null = null, hushAt = -9, dropped = 0, nextGoose = g.span(5, 8, 8), nextToast = 0, nextName = 0, rankAt = 0, trapSaid = false, carried = false;
    /** climb: everybody for themselves. gather: the custard throws everybody up to the last ledge. leap: the step is down, first on the throne wins */
    let phase: 'climb' | 'gather' | 'leap' = 'climb', phaseAt = 0;
    /** what climbing well is worth when everybody is gathered: told on their phone, and gone when something knocks them over after all */
    const perk = new Map<Climber, string>(), leapt = new Set<Climber>();
    const ahead = (a: Climber, b: Climber) => b.lv - a.lv || (a.arr && b.arr ? a.arr - b.arr : b.y - a.y);
    const of = new Map<Player, Climber>(), RUN = (v === 4 ? 3.7 : 4.3) * g.tough(0.82, 1, 1.15), th = rows[TOP]![0]!, step1 = rows[LAST + 1]![0]!, ledge = rows[LAST]![0]!; th.shut = step1.shut = true;
    const talk = (key: string, p?: Player, gap = 5) => { if (g.now - lastSay < gap) return; lastSay = g.now; void g.say(key, p ? { p } : {}).catch(() => {}); };
    const pace = (f: Climber) => RUN * (0.45 + 0.55 * f.p.body.stride) * (1 + clamp(clock / (60 * RAMP)) * 0.18);
    const alive = () => fs.filter(f => f.st !== 'swim');
    const halfW = () => (camH * 16) / 18, seen = (y: number) => Math.abs(y - camMid) < camH * 0.6;
    /** the ledges at which the balloon lets go of something, and the seconds after which it does so anyway, without names on it and with */
    const DROPS = g.span([[3, 5, 6], [5, 9, 12]], [[6, 12, 15, 18], [13, 23, 31, 36]], [[6, 13, 20, 27, 31], [13, 27, 41, 55, 63]]), PLAIN = g.span(1, 2, 3);
    const JUMP = { k: 'btn', mode: 'tap', label: 'JUMP!', tone: '#23994a' } as const;

    // ---- everybody on the ground floor, the leaders of the evening a ledge or two up
    const byScore = [...g.players].sort((a, b) => b.score - a.score), scored = byScore[0]!.score > byScore[byScore.length - 1]!.score;
    const start = (p: Player) => { const i = byScore.indexOf(p); return !scored ? 0 : i === 0 ? (n > 3 ? g.span(1, 2, 2) : 1) : i < Math.min(3, n / 3) ? g.span(0, 1, 1) : 0; };
    r.shuffle(g.players).forEach((p, i) => {
      const u = w.puppet(p), lv = start(p); u.scale = SC;
      const on = r.pick(rows[lv]!.filter(q => q.kind !== 'scrawl')), x = lv ? on.x + r.range(-0.3, 0.3) * on.w : (n === 1 ? 0 : -8.8 + (17.6 * i) / (n - 1)), lane = ((i % 3) - 1) * 0.62;
      const f: Climber = { p, u, st: 'run', x, y: levelY(lv), vx: 0, vy: 0, dir: i % 2 ? 1 : -1, lane, z: lane, on, lv, from: levelY(lv), best: lv, t: 0, drop: 0, skip: null, safe: 0, slip: 0, buf: -9999, past: [], ox: 0, oy: 0, lives: 1 + g.span(0, 0, 1) + g.kind(p, 0, 1), dips: 0, out: 0, how: 0, why: '', by: null, byAt: -9, reload: 0, paid: 0, named: 0, knocks: 0, coat: 0, falls: 0, note: '', spin: 0, tapAt: -9999, up: 0, arr: 0, own: false, ride: null, big: 0, pose: 0, posed: 0, chute: false, ping: 0, grip: Math.min(0.7, g.tough(0.5, 0.22, 0.12) + g.kind(p, 0, 0.3)), was: null, think: r.range(0.1, 1), err: 0 };
      u.place(x, f.y, f.z); u.face = f.dir; u.mood = 'run'; fs.push(f); of.set(p, f);
    });
    g.pads({ ...JUMP, sub: 'Tap to find yourself', note: 'Look at the TV' });

    // ---------------------------------------------------------------- what can happen to a contestant
    const shame = (f: Climber, how: number, why: string) => { if (how < f.how) return; f.how = how; f.why = why; gooThen.set(f.p, goo); g.moment(f.p, how); };
    /** where the feet will cross the height of the throne on the way down, or null when they never get that high */
    const cross = (f: Climber, vx: number, vy: number) => { const up = th.y - f.y, d = vy * vy - 2 * G * up; if (d < 0) return null; const t = (vy + Math.sqrt(d)) / G, a = clock + t; return { x: f.x + vx * t, th: th.home + (th.amp ? Math.sin(a * ((Math.PI * 2) / th.per) + th.ph) * th.amp : 0), t }; };
    const jump = (f: Climber, power = 1, late = false) => {
      if (f.on?.trick === 'bed' && f.own) power *= v === 4 ? 1.12 : 1.32;
      f.from = f.y; f.on = null; f.st = 'air'; f.vx = f.dir * pace(f) * GLIDE; f.vy = (live ? VJ : VJ * 0.5) * (v === 4 ? 1 + (power - 1) * 0.4 : power); f.skip = null; f.slip = 0; f.pose = 0; f.buf = -9999; if (f.own && phase === 'leap') leapt.add(f);
      f.u.punch(0.28); g.play('jump', { vol: n > 12 ? 0.18 : 0.35, pan: f.x / 14, rate: 1.25 - (f.p.body.heft - 1) }); if (!late) w.bits.burst('puff', f.x, f.y + 0.1, f.z, 2, { speed: 1.5, size: 0.2 });
      // the last leap: everybody holds their breath
      if (phase === 'leap' && !over && !hushFor && f.own && g.now - hushAt > 2.4) { const c = cross(f, f.vx, f.vy); if (c && Math.abs(c.x - c.th) < 2.9) { hushFor = f; hushAt = g.now; w.slow = v === 4 ? 0.42 : 0.3; g.sound.dip(0.08, 0.12); g.play('ooh', { rate: 0.8 }); g.play('roll', { vol: 0.6 }); w.tag(f.u, f.p.name, { c: f.p.c, secs: 2.6, size: 1.5 }); f.named = g.now + 2.7; g.fx(f.p, { v: [20, 60, 20, 60, 20, 60, 20], ms: 900 }); } }
    };
    /** the sender signs one victim, not nine at once */
    const love = (f: Climber, by: Player) => { if (g.now < nextToast) return; nextToast = g.now + 1.1; nextName = g.now + 0.9; card(w, f.u, `Love from ${by.name}`, 1.6); f.named = g.now + 1.7; };
    const breathe = () => { if (!hushFor) return; hushFor = null; w.slow = 1; g.sound.dip(1, 0.3); };
    /** remember how things stood before a mishap. Whoever jumped at least `ms` earlier would have been spared, even if their tap is still on its way */
    const mark = (f: Climber, ms = 1e9) => { const at = g.now * 1000; if (!f.was || at - f.was.at > 700) f.was = { at, by: at - ms, lives: f.lives, dips: f.dips, knocks: f.knocks, how: f.how, why: f.why, from: f.by, fromAt: f.byAt, perk: perk.get(f) }; };
    const knock = (f: Climber, o: Knock) => {
      if (f.st === 'under' || f.st === 'swim' || f.st === 'throne' || f.st === 'tumble' || f.st === 'ride' || clock < f.safe || over) return false;
      if (f.big > 0) { f.u.punch(-0.3); return false; }
      if (hushFor === f) breathe();
      mark(f, o.dodge); perk.delete(f); f.st = 'tumble'; f.own = false; f.chute = false; f.from = f.y; f.on = null; f.vx = o.vx; f.vy = o.vy; f.drop = g.kind(f.p, o.drop, Math.floor(o.drop * 0.7)); f.skip = null; f.spin = (o.vx >= 0 ? -1 : 1) * r.range(8, 13); if (o.by) { f.by = o.by; f.byAt = clock; }
      f.u.flash = 0.5; f.u.punch(-0.35); g.hit(f.u, 1); g.fx(f.p, { m: o.word, sub: o.sub, v: [90, 40, 60], s: 'hurt', ms: 1100, f: f.p.c }); if (n > 12 && g.now > nextName) { nextName = g.now + 0.35; w.tag(f.u, f.p.name, { c: f.p.c, secs: 1.6, size: 0.9 }); }
      f.knocks++; const many = 2.4 + f.knocks * 0.35; if (f.knocks > 2 && many > o.how) shame(f, many, `Knocked off the tower ${words(f.knocks)} times`); else shame(f, o.how, o.why); return true;
    };
    const launch = (f: Climber, power: number, word?: string, sub?: string) => { if (hushFor === f) breathe(); f.own = false; f.ride = null; f.drop = 0; f.st = 'run'; jump(f, power); if (word) g.fx(f.p, { m: word, sub, v: [40, 30, 90], s: 'pop', ms: 1100 }); };
    const ride = (f: Climber, o: Omit<NonNullable<Climber['ride']>, 't'>) => { if (hushFor === f) breathe(); f.st = 'ride'; f.on = null; f.own = false; f.vx = f.vy = 0; f.slip = 0; f.spin = 0; f.ride = { ...o, t: 0 }; };
    const swallow = (f: Climber) => {
      if (hushFor === f) breathe();
      mark(f, 0);
      const floors = Math.round((f.from - goo) / STEP); f.on = null; f.vx = 0; f.coat = 1; f.chute = false; f.big = 0;
      w.bits.burst('drop', f.x, goo + 0.3, 2.4, n > 12 ? 12 : 22, { colours: GOO, speed: 5, up: 8, size: 0.34 }); g.play('splash', { pan: f.x / 14, vol: 0.8 }); w.shake(0.12);
      if (f.by && clock - f.byAt < 3.5 && f.by !== f && f.by.paid < 4) { f.by.paid++; g.bonus(f.by.p, 50, `Custarded ${f.p.name}`); }
      if (f.st === 'tumble' || f.st === 'air') { if (floors >= 3) shame(f, 3 + floors, `Fell ${words(floors)} floors, straight into the custard`); }
      f.dips++;
      // everybody takes part in the last leap: from the gathering until the throne has landed, and until they have had a jump of their own, the custard always hands people back
      if (phase === 'gather' || (phase === 'leap' && (sink > 0 || ((g.level < 0 || !leapt.has(f)) && clock - phaseAt < g.tough(12, 7, 5))))) { perk.delete(f); f.st = 'under'; f.t = 0.4; f.y = goo - 3; f.spin = 0; g.fx(f.p, { m: 'GLUG!', sub: 'You are coming back up', v: [160], s: 'thud', ms: 700, f: '#ffdf6b' }); return; }
      if (phase === 'climb' && (clock < MERCY || f.lives > 0)) { if (clock >= MERCY) f.lives--; f.st = 'under'; f.t = 0.95; f.y = goo - 3; g.fx(f.p, { m: 'GLUG!', sub: 'Wait for it', v: [160], s: 'thud', ms: 900, f: '#ffdf6b' }); shame(f, 1.4 + f.dips * 0.45, f.dips > 2 ? `The custard gave them back ${words(f.dips)} times` : 'Even the custard would not keep them'); return; }
      f.st = 'swim'; f.out = ++outs; f.t = 0; f.reload = 0.6; f.dir = f.x > 0 ? -1 : 1; f.spin = 0;
      // the old button stays for half a second more, because a jump that is still on its way belongs to it
      const mine = f.out; g.later(0.5, () => { if (f.st === 'swim' && f.out === mine && !over) g.pad(f.p, { k: 'btn', mode: 'tap', label: 'FIRE!', sub: 'Custard goes straight up', tone: '#f5b52e', meter: 1, note: phase === 'leap' ? 'Stop them sitting down!' : 'You will get one more go at the top' }); });
      g.fx(f.p, { m: 'SPLOSH!', sub: 'Now fire custard at them!', v: [120, 40, 60], s: 'hurt', ms: 1700, f: '#ffdf6b' }); if (outs === 1) shame(f, 2.5, 'First to be a pudding'); g.spot(f.p, f.p.name, 1.6); f.named = g.now + 1.7; if (phase === 'climb') talk('climb.in', f.p, 5);
    };
    /** out of the custard and straight onto the last ledge, never onto the throne */
    const back = (f: Climber) => {
      const x0 = f.x, y0 = goo - 0.5, x1 = (x0 > 0 ? 1 : -1) * r.range(2.5, 8.5), y1 = levelY(LAST); f.safe = clock + 3; f.dir = x1 > 0 ? -1 : 1; f.note = '';
      w.bits.burst('drop', x0, goo + 0.3, 2.4, 14, { colours: GOO, speed: 4, up: 18, size: 0.34 }); g.play('deflate', { rate: 0.6, vol: 0.6, pan: x0 / 14 }); if (!over) g.fx(f.p, { m: 'UP YOU GO!', sub: 'You are still in it', v: [40, 30, 140], s: 'pop', ms: 1000, f: '#23994a' });
      ride(f, { secs: 0.9, mood: 'flail', spin: x0 > 0 ? 9 : -9, at: k => ({ x: lerp(x0, x1, smooth(k)), y: lerp(y0, y1, smooth(k)) + Math.sin(k * Math.PI) * STEP * 0.7 }), end: () => { f.st = 'down'; f.on = ledge; f.lv = LAST; f.y = y1; f.t = 0.3; f.u.punch(-0.5); g.play('thud', { vol: 0.35, pan: x1 / 14 }); w.bits.burst('puff', x1, y1 + 0.1, 1.4, 3); if (!champ) { w.tag(f.u, f.p.name, { c: f.p.c, secs: n > 12 ? 1.6 : undefined }); f.named = 0; } } });
    };
    const land = (f: Climber, p: Plat) => {
      const floors = Math.round((f.from - p.y) / STEP), hard = f.vy, rel = f.x - p.x; f.y = top(p, f.x); f.on = p; if (f.own && f.st === 'air' && p.lv > f.lv) f.up += p.lv - f.lv; f.own = false; f.chute = false; f.lv = p.lv; f.vy = 0; f.skip = null; f.spin = 0; f.slip = 0; if (hushFor === f && p.lv < TOP) { breathe(); talk('climb.miss', undefined, 2.5); shame(f, 4.5, r.pick(['Missed the throne by one whole bottom', 'Sat down next to the throne', 'Leapt for glory. Landed beside it'])); g.play('aww', { vol: 0.6 }); g.fx(f.p, { m: 'MISSED!', sub: 'Again! Quick!', v: [120], ms: 900 }); }
      p.bump = -0.3; f.think = f.p.bot ? r.range(0.1, 1) * (1.6 - f.p.bot.speed) + (1 - f.p.bot.skill) * 0.4 : 0; f.err = r.bell() * (1 - (f.p.bot?.skill ?? 1)) * 2.6;
      if (p.lv === TOP) { win(f); return; }
      if (p.lv === LAST && !f.arr && phase === 'climb') { f.arr = clock; g.fx(f.p, { m: `${ordinal(fs.filter(q => q.arr).length)} UP!`, sub: 'Stay here. Wait for the step', v: [40, 30, 80], s: 'win', ms: 1500 }); }
      // ---- everything answers in its own way
      if (p.kind === 'piano') { g.sound.ladder(Math.floor(((f.x + 10) / 20) * 14), 0.45); w.bits.burst('note', f.x, p.y + 0.5, 1, 2, { up: 4 }); }
      else if (p.kind === 'bath' || p.kind === 'soap') { g.play('squeak', { vol: 0.35, pan: f.x / 14 }); w.bits.burst('snow', f.x, p.y + 0.2, 0.8, 5, { colours: ['#ffffff', '#dff4fa'], speed: 2, up: 3 }); }
      else if (p.kind === 'bed' || p.kind === 'pillow') { g.play('boing', { vol: 0.25, rate: 1.3, pan: f.x / 14 }); w.bits.burst('feather', f.x, p.y + 0.3, 1, 3, { colours: ['#ffffff'], speed: 2, up: 3 }); }
      else if (p.kind === 'hay') w.bits.burst('leaf', f.x, p.y + 0.2, 1, 3, { colours: ['#e8c35a', '#f3dc8a'], speed: 2, up: 3 });
      if (p.trick === 'crack' && p.crack <= 0) { p.crack = 1.25; g.play('crack', { vol: 0.4, pan: f.x / 14 }); }
      if (p.trick === 'saw' && live) { // land on one end and whoever is on the other end leaves
        p.tiltV -= Math.sign(rel) * clamp(-hard / 14) * 2.2; let any = false; for (const q of fs) if (q !== f && q.on === p && q.st === 'run' && (q.x - p.x) * rel < 0 && Math.abs(q.x - p.x) > 0.9 && Math.abs(rel) > 0.9 && clock > q.safe - 1) { launch(q, 1.4, 'WHEEE!', `${f.p.name} landed on the other end`); q.spin = 9; q.safe = clock + 0.9; any = true; } if (any) { g.play('boing', { rate: 0.8 }); g.play('cheer', { vol: 0.25 }); }
      }
      if (floors >= 2) { f.st = 'down'; f.t = 0.5 + Math.min(0.4, floors * 0.08); f.falls += floors; f.u.punch(-0.6); g.hit(f.u, floors >= 4 ? 2 : 1); g.play(floors >= 4 ? 'crash' : 'thud', { pan: f.x / 14 }); g.play('splat', { vol: 0.5, delay: 0.05 }); if (floors >= 3) { shame(f, 2 + floors, `Fell ${words(floors)} floors and bounced`); talk('climb.fall', f.p, 6); g.spot(f.p, f.p.name, 1.5); f.named = g.now + 1.6; } return; }
      if (f.drop > 0 || f.st === 'tumble') { f.st = 'down'; f.t = 0.45; f.u.punch(-0.5); g.play('thud', { vol: 0.5, pan: f.x / 14 }); return; }
      f.st = 'run'; f.u.punch(clamp(hard * 0.012, -0.4, -0.12)); g.play('land', { vol: n > 12 ? 0.12 : 0.25, pan: f.x / 14 });
      if (p.lv > f.best) f.best = p.lv;
      if (p.trick === 'bounce' && live) { f.safe = Math.max(f.safe, clock + 0.3); p.bump = -0.5; g.play('boing', { vol: 0.7, pan: f.x / 14 }); launch(f, 1.42); f.u.punch(0.5); return; }
      if (g.now * 1000 - f.buf < 170) { f.own = true; jump(f); }
    };
    const under = (f: Climber, was: number) => { if (f.vy > 0) return null; for (const p of plats) if (p.gone <= 0 && !p.shut && p !== f.skip && Math.abs(f.x - p.x) < p.w / 2 + f.grip) { const y = top(p, f.x); if (was >= y - p.dy - 0.03 && f.y <= y) return p; } return null; };

    // ---------------------------------------------------------------- the weather and other rules of the place
    let wind = 0, gust = 4, gustDir = r.chance(0.5) ? 1 : -1; const lamp = { x: 0, y: 0, t: 5, on: null as Climber | null };
    const rule = (dt: number) => {
      if (v === 1) { // the county: a wind that carries everybody
        if (live && !over) gust -= dt; const blow = gust < 0 && gust > -2.2, warn = gust < 1 && gust > 0; wind = damp(wind, blow ? gustDir * 3 : 0, 5, dt); if (gust < 1 && gust + dt >= 1) g.play('whistle', { rate: 0.6, vol: 0.35 }); if (gust < 0 && gust + dt >= 0) { g.play('wind', { vol: 0.9 }); g.play('whoosh', { rate: 0.6 }); } if (gust < -2.2) { gust = r.range(4, 6); if (r.chance(0.6)) gustDir = -gustDir; }
        if (blow && r.chance(dt * 34)) w.bits.burst('leaf', -gustDir * halfW(), camMid + r.range(-0.5, 0.5) * camH, r.range(-1, 3), 1, { colours: ['#e8c35a', '#f3dc8a', '#a7b95a'], dx: gustDir, speed: 16, up: 0, spread: 0.1, gravity: 0.6, drag: 0.2, size: 0.4, life: 1.8 });
        const hold = sock?.parent; if (hold) { hold.position.set(halfW() - 3.6, camMid - camH * 0.12, -1.9); sock!.rotation.set(0, wind + (warn ? gustDir : 0) < -0.2 ? Math.PI : 0, -(1 - clamp(Math.abs(wind) / 2.4 + (warn ? 0.35 : 0))) * 1.25 + Math.sin(g.now * 14) * 0.06); }
      } else if (v === 3 && beam) { // the Nationals: stand in the light and you simply have to pose
        const up = fs.filter(f => f.st === 'run' && f.y > goo + 1 && seen(f.y)); lamp.t -= dt; if (live && !over && phase === 'climb' && lamp.t < 0 && up.length) { lamp.on = up.sort((a, b) => a.posed - b.posed)[0]!; lamp.t = 3.4; } beam.visible = live && !!lamp.on && phase === 'climb'; const f = lamp.on; if (f && beam.visible) { lamp.x = damp(lamp.x, f.x, 4, dt); lamp.y = damp(lamp.y, f.y + 1.1, 4, dt); beam.position.set(lamp.x, lamp.y, -1.05); beam.children[1]!.rotation.z = -lamp.x * 0.03;
          if (lamp.t < 2.2) { const hit = fs.filter(q => q.st === 'run' && Math.hypot(q.x - lamp.x, q.y + 1 - lamp.y) < 1.9 && clock > q.posed); for (const q of hit) { q.pose = 0.9; q.posed = clock + 6; q.u.punch(0.4); g.fx(q.p, { m: 'POSE!', sub: 'You are on television', f: '#ffffff', v: [30], ms: 700 }); } if (hit.length) { g.play('ding', { vol: 0.4 }); g.play('tick'); w.bits.burst('spark', lamp.x, lamp.y + 0.6, 2.2, 8, { colours: ['#ffffff', '#fff3c4'], speed: 5, gravity: 0 }); } } }
      }
    };

    /** one step of one body */
    const step = (f: Climber, dt: number) => {
      if (f.st === 'run') {
        const p = f.on!, posing = f.pose > 0; if (posing) f.pose -= dt; const s = posing ? 0 : pace(f) * (f.slip > 0 ? 2.1 : p.trick === 'slick' ? 1.6 : 1); f.slip -= dt; f.x += (f.dir * s + p.vx + p.belt + wind * 0.4) * dt; f.y = top(p, f.x); f.vx = f.dir * s;
        const rel = f.x - p.x, end = p.w / 2 - 0.3, x0 = f.x;
        if (p.gone > 0 || p.shut) { mark(f, 0); f.on = null; f.st = 'air'; f.from = f.y; f.vy = 0; f.vx *= 0.3; }
        else if (rel * f.dir > end) { if (f.slip > 0) { if (rel * f.dir > end + 0.6) { mark(f, 0); f.on = null; f.st = 'air'; f.from = f.y; f.vy = 2; shame(f, 2.2, 'Slipped off and simply left'); } } else { f.dir = -f.dir; f.x = p.x + end * -f.dir; } }
        else if (Math.abs(rel) > end + 0.05) f.x = p.x + Math.sign(rel) * end;
        // whoever just about made it takes a step onto the ledge instead of a leap
        if (f.on && f.grip > 0.22) f.ox += x0 - f.x;
      } else if (f.st === 'air' || f.st === 'tumble') {
        const was = f.y; f.vy -= G * dt * (f.st === 'tumble' ? 0.8 : 1); f.vy = Math.max(f.vy, f.chute ? -4.5 : -FALL); f.y += f.vy * dt; f.x += (f.vx + wind) * dt;
        // falling past the side of the tower: the draught carries you back in
        if (Math.abs(f.x) > EDGE - 0.6 && f.vy < 0) { f.x = damp(f.x, Math.sign(f.x) * (EDGE - 1.4), 4, dt); f.vx *= 1 - 3 * dt; } f.x = clamp(f.x, -EDGE - 1.5, EDGE + 1.5);
        const p = under(f, was); if (p) { if (f.st === 'tumble' && f.drop > 0 && p.y - STEP > goo && p.lv < LAST) { f.drop--; f.y = p.y; f.vy = STEP * 2.2; f.vx = r.range(-3.5, 3.5); f.spin = -f.spin; f.skip = p; f.u.punch(-0.45); p.bump = -0.3; g.play(r.pick(['boing', 'thud', 'squeak'] as const), { vol: 0.45, pan: f.x / 14 }); w.bits.burst('puff', f.x, p.y, 1.8, 4); } else land(f, p); }
      } else if (f.st === 'down') { f.t -= dt; const p = f.on; if (p) { f.x += (p.vx + p.belt) * dt; f.x = clamp(f.x, p.x - p.w / 2, p.x + p.w / 2); f.y = top(p, f.x); if (p.gone > 0 || p.shut) { f.st = 'air'; f.on = null; f.from = f.y; f.vx = 0; } } if (f.t <= 0 && f.st === 'down') { f.st = 'run'; const wet = fs.filter(q => q.st === 'swim').length; f.safe = clock + g.kind(f.p, 1.4, 2) + Math.min(2.6, (wet / Math.max(1, n - wet)) * 0.7); f.drop = 0; f.u.punch(0.25); } }
    };

    // ---------------------------------------------------------------- thumbs
    const hop = (f: Climber, late = false) => { f.own = true; jump(f, 1, late); };
    /** the way they came, for the last second */
    const trail = (f: Climber, t: number) => { f.past.push({ t, x: f.x, y: f.y, dir: f.dir, on: f.on, run: f.st === 'run' }); if (f.past.length > 60) f.past.shift(); };
    /** could somebody stand on it, that many milliseconds ago */
    const here = (p: Plat, ms: number) => !p.shut && (p.gone <= 0 || p.fall * 1000 < ms);
    g.onInput = (p, i) => {
      const f = of.get(p); if (!f || !i.n) return; const now = g.now * 1000, t = i.t ?? now;
      // one tap in 300 milliseconds is all that counts, so a calm thumb beats a fast one
      if (t - f.tapAt < 300 && t >= f.tapAt) return; f.tapAt = t; f.ping = 0.45;
      if (!live && !over) { w.tag(f.u, p.name, { c: p.c, secs: n > 12 ? 1.1 : Infinity, size: n > 12 ? 1 : 1.15 }); }
      let lag = clamp(now - t, 0, 600), k = f.past.length - 1; while (k >= 0 && f.past[k]!.t > t) k--; let then = f.past[k] ?? null; const u = f.was;
      // knocked over, dropped or swallowed while this tap was still on its way: it came first, so none of that has happened
      if (!over && u && t < u.by && now - u.at < 700 && then?.run && then.on && here(then.on, lag) && (f.st === 'tumble' || f.st === 'under' || f.st === 'swim' || (f.st === 'air' && !f.own))) {
        f.lives = u.lives; f.dips = u.dips; f.knocks = u.knocks; f.how = u.how; f.why = u.why; f.by = u.from; f.byAt = u.fromAt; f.was = null; f.out = 0; f.drop = 0; f.spin = 0; f.st = 'run'; if (u.perk) perk.set(f, u.perk); if (n <= 12) w.tag(f.u, p.name, { c: p.c });
      }
      if (f.st === 'swim') { fire(f, lag, then); return; }
      if (over) { f.u.punch(0.4); return; }
      // it came down in the air, a moment before the feet did: then the jump begins where they landed
      if (f.st === 'run' && then && !then.run && lag >= 34) { const l = f.past.slice(k + 1).find(q => q.run) ?? null; if (l && l.t - t >= 170) return; then = l; if (l) lag = Math.max(34, now - l.t); }
      if (f.st === 'run' && (!then || then.run || lag < 34)) {
        // rewind to where they were when the thumb came down, jump there, and catch up. What they did since then has not happened, or a second tap would find them there
        if (then?.on && here(then.on, lag) && lag >= 34) { const ox = f.x, oy = f.y; f.x = then.x; f.y = then.y; f.dir = then.dir; f.on = then.on; f.lv = then.on.lv; f.past.length = f.past.indexOf(then) + 1; hop(f, true); for (let q = lag / 1000; q > 0; q -= 1 / 60) { step(f, Math.min(q, 1 / 60) * w.slow); trail(f, now - Math.max(0, q - 1 / 60) * 1000); } f.ox += ox - f.x; f.oy += oy - f.y; } else hop(f);
      } else f.buf = t;
    };
    // a dollop with a tail: the tail points away from where it is going
    const ballGeo = new THREE.SphereGeometry(0.4, 14, 12); { const a = ballGeo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) { const y = a.getY(i) / 0.4; if (y < 0) { const k = 1 - 0.72 * (-y) ** 1.2; a.setXYZ(i, a.getX(i) * k, a.getY(i) * 2.2, a.getZ(i) * k); } } ballGeo.computeVertexNormals(); }
    const patchGeo = new THREE.CylinderGeometry(0.85, 0.95, 0.09, 18), gooM = paint('#ffd84f', 0.35);
    const fire = (f: Climber, lag: number, then: Past | null) => {
      if (f.reload > 0 || blobs.length > 30) return; const crowd = fs.filter(q => q.st === 'swim').length; f.reload = 0.85 + Math.min(1.5, crowd * 0.07) - lag / 1000;
      const o = new THREE.Mesh(ballGeo, gooM); o.castShadow = true; w.set.add(o); const h = STEP * r.range(3.1, 4.2); const b: Blob = { by: f, o, x: then ? then.x : f.x, y: goo + 1.2, vy: Math.sqrt(2 * 20 * h), top: goo + h }; blobs.push(b); f.u.punch(0.45); f.t = 0.3; g.play('pop', { vol: 0.35, pan: f.x / 14, rate: 0.7 }); w.bits.burst('drop', f.x, goo + 0.6, 2.6, 4, { colours: GOO, speed: 2, up: 5 });
      g.up(f.p, { meter: 0, label: 'Loading', tone: '#8b8494' });
      for (let q = lag / 1000; q > 0 && blobs.includes(b); q -= 1 / 60) fly(b, Math.min(q, 1 / 60) * w.slow);
    };
    /** one step of one dollop, and whoever it meets */
    const fly = (b: Blob, dt: number) => {
      b.vy -= 20 * dt; b.y += b.vy * dt; b.o.position.set(b.x, b.y, 1.75); b.o.scale.set(1, clamp(b.vy * 0.12, -1, 1), 1); if (r.chance(dt * 7)) w.bits.burst('drop', b.x, b.y - 0.5, 1.75, 1, { colours: GOO, speed: 0.6, up: 0, size: 0.22 }); let dead = b.y < goo;
      for (const f of fs) if (!dead && (f.st === 'run' || f.st === 'air') && Math.abs(f.x - b.x) < 0.75 * SC && b.y > f.y - 0.2 && b.y < f.y + 1.9 * SC && clock > f.safe) { dead = true; if (hushFor === f) continue; if (knock(f, { vx: r.range(-3, 3), vy: 8, drop: f.p.body.heft > 1.1 ? 0 : 1, by: b.by, how: 2.1, why: `Shot off the tower by ${b.by.p.name}`, word: 'SPLAT!', sub: `${b.by.p.name} did that` })) { f.coat = 1; g.play('splat', { pan: f.x / 14 }); w.bits.burst('splat', f.x, f.y + 1, 1.9, 6, { colours: GOO, speed: 4, size: 0.45 }); g.fx(b.by.p, { m: 'GOT THEM!', sub: f.p.name, v: [30, 30, 30], s: 'pop', ms: 800 }); if (g.now > nextToast) { nextToast = g.now + 1.2; card(w, f.u, `${b.by.p.name} did this!`, 1.5); f.named = g.now + 1.5; } } }
      if (!dead && champ && Math.abs(b.x - champ.x) < 0.9 && Math.abs(b.y - champ.y - 1) < 1) { dead = true; champ.coat = 1; champ.u.punch(-0.3); g.play('splat'); w.bits.burst('splat', champ.x, b.y, 1.6, 6, { colours: GOO, speed: 4, size: 0.4 }); }
      if (!dead && b.vy < -1) for (const p of plats) if (p.gone <= 0 && !p.shut && p.lv < TOP && p.trick !== 'bounce' && p.trick !== 'swing' && p.trick !== 'door' && b.y <= p.y + 0.1 && b.y > p.y - 0.7 && Math.abs(b.x - p.x) < p.w / 2 - 0.5) { dead = true; g.play('splat', { vol: 0.3, pan: b.x / 14 }); if (patches.length < 12) { const o = new THREE.Mesh(patchGeo, gooM); o.receiveShadow = true; w.set.add(o); patches.push({ on: p, dx: b.x - p.x, left: 5.5, o }); } break; }
      if (dead) { b.o.removeFromParent(); blobs.splice(blobs.indexOf(b), 1); w.bits.burst('drop', b.x, b.y, 1.8, 4, { colours: GOO, speed: 2.5, up: 3 }); }
    };

    // ---------------------------------------------------------------- robots
    /** where a jump from here would land, looking a little ahead */
    const aim = (f: Climber, err: number): Plat | null => {
      let x = f.x + err, y = f.y, vy = VJ * (f.on?.trick === 'bed' ? (v === 4 ? 1.12 : 1.32) : 1); const vx = f.dir * pace(f) * GLIDE, h = 1 / 30;
      for (let t = 0; t < 2.6; t += h) { const was = y; vy = Math.max(vy - G * h, -FALL); y += vy * h; x += vx * h; if (vy > 0) continue; for (let lv = Math.max(0, f.lv - 1); lv <= Math.min(TOP, f.lv + 5); lv++) for (const p of rows[lv]!) { const q = p.y + p.tilt * (x - p.x); if (!p.shut && p.gone <= 0 && was >= q - 0.02 && y <= q && Math.abs(x - p.x - p.vx * Math.min(t, 1) * 0.8) < p.w / 2 - 0.1) return p; } if (y < f.y - STEP * 1.2) return null; }
      return null;
    };
    g.botPlay = (p, dt, send) => {
      const f = of.get(p), b = p.bot!; if (!f || p.pad?.k !== 'btn') return false;
      f.think -= dt; if (f.think > 0 || over) return true;
      if (f.st === 'swim') { if (f.reload > 0) return true; const near = fs.some(q => (q.st === 'run' || q.st === 'air') && Math.abs(q.x + q.vx * 0.35 - f.x) < 0.5 + (1 - b.skill) * 1.6 && q.y - goo < STEP * 3.6); if (near || r.chance(dt * 0.4)) { send({ n: 1, t: g.now * 1000 }); f.think = r.range(0.1, 0.5) + (1 - b.speed) * 0.6; } return true; }
      if (f.st !== 'run') return true;
      if (!live) { if (r.chance(dt * 0.5)) send({ n: 1, t: g.now * 1000 }); return true; }
      if (phase !== 'leap' && f.lv >= LAST) { if (r.chance(dt * 0.35)) send({ n: 1, t: g.now * 1000 }); return true; }
      const to = aim(f, f.err * (f.lv >= LAST ? 1.5 : 1)), ok = !!to && to.lv > f.lv;
      if (ok && to.lv === TOP && g.extra(p)) return true; // the staff know better than to sit in that chair
      if (ok || r.chance((1 - b.skill) * 0.5 * dt)) { send({ n: 1, t: g.now * 1000 }); f.think = 0.15; } return true;
    };

    // ---------------------------------------------------------------- the judges' cargo, and everything with a name on it
    const sent = (what: string) => r.shuffle(g.traps.filter(t => t.what === what).map(t => t.p)), geeseBy = sent('goose'), pianosBy = sent('piano');
    const piano = { st: 'hang' as 'hang' | 'aim' | 'fall' | 'float' | 'gone', x: 0, y: 0, vy: 0, t: 0, hit: new Set<Climber>(), bx: -15, by: levelY(3), last: 0 }; let load = pianosBy.length && pianoAt >= 0 ? pianoAt : 0, pianoBy: Player | null = null, boss: Puppet | null = null;
    const bossOf = new Map<Player, Puppet>(); for (const p of pianosBy) if (!bossOf.has(p)) bossOf.set(p, rider(g, p, 0.72));
    const dropPiano = () => {
      pianoBy = load === pianoAt ? pianosBy.shift() ?? null : null; boss = pianoBy ? bossOf.get(pianoBy)! : null; dropped++; if (pianoBy) g.fx(pianoBy, { m: 'YOUR PIANO!', sub: 'Look at the TV', v: [60, 40, 60], ms: 1400 });
      const best = fs.filter(f => (f.st === 'run' || f.st === 'air') && f.p !== pianoBy).sort((a, b) => b.y - a.y).slice(0, 3); piano.x = clamp(best.length ? r.pick(best).x : 0, -7, 7); piano.st = 'aim'; piano.t = g.tough(2.8, 2.1, 1.6); piano.hit.clear(); g.play('creak'); g.play('creak', { delay: 0.7 }); const c = cargo[load]!; if (pianoBy) { g.play('laugh', { rate: 0.8, vol: 0.7 }); card(w, boss!, `Piano, by ${pianoBy.name}`, 6); if (!trapSaid) { trapSaid = true; talk('climb.trap', pianoBy, 1); } } else card(w, c.u, c.tag, 3.2);
    };
    const goose = (o: { by?: Player; hunt?: boolean; label?: string }) => {
      const few = fs.filter(f => (f.st === 'run' || f.st === 'air') && f.p !== o.by).sort((a, b) => b.y - a.y), t = few[o.hunt ? 0 : Math.min(few.length - 1, r.int(0, 2))]; if (!t || geese.length > 3) return false;
      const mine = !!o.by || !!o.hunt, u = w.extra(mine ? GOOSE : place.bird, '#ff7f1f'), dir = r.chance(0.5) ? 1 : -1; u.scale = o.by ? 1.15 : 0.95; u.mood = 'flail'; u.face = dir; foes.add(u);
      const q: Goose = { u, x: -dir * (halfW() - 1.4), y: Math.max(levelY(Math.max(1, t.lv)) + 0.15, goo + STEP * 0.7), dir, wait: mine ? g.tough(2.1, 1.7, 1.4) : g.tough(1.9, 1.25, 0.95), hit: false, by: o.by, hunt: o.hunt }; u.place(q.x - dir * 4, q.y, 1.5); geese.push(q);
      if (o.by) { q.rider = rider(g, o.by, 0.6); card(w, q.rider, `Goose, by ${o.by.name}`, 5); g.fx(o.by, { m: 'YOUR GOOSE!', sub: 'Look at the TV', v: [60, 40, 60], ms: 1400 }); if (!trapSaid) { trapSaid = true; talk('climb.trap', o.by, 1); } } else card(w, u, o.label ?? place.cry, o.label ? 2.6 : 1.4);
      if (mine || v !== 3) for (const k of [0, 0.5]) g.play('horn', { rate: (v === 1 && !mine ? 0.8 : v === 2 && !mine ? 2.1 : 1.5) + k * 0.4, vol: 0.7, delay: k, pan: -dir * 0.8 }); else g.play('ding'); return true;
    };
    const ctx: Ctx = { g, fs, plats, of, clock: () => clock, goo: () => goo, on: () => live && !over && phase === 'climb', leader: () => fs.filter(f => f.st === 'run' || f.st === 'air').sort((a, b) => b.y - a.y)[0] ?? null, half: halfW, knock, launch, ride, goose };
    const haunts: Haunt[] = haunt(ctx, w, r, g.played, slots);

    // ---------------------------------------------------------------- the trick of every ledge
    const tricks = (p: Plat, dt: number) => {
      const y0 = p.y, lift = p.lv === TOP ? sink : p.lv > LAST ? gate : 0; let y = p.y0 + lift;
      if (p.trick === 'swing') { const R = STEP * 2.2, a = Math.sin(clock * ((Math.PI * 2) / p.per) + p.ph) * (p.amp / R), x = p.home + Math.sin(a) * R; p.vx = dt > 0 ? (x - p.x) / dt : 0; p.x = x; y += (1 - Math.cos(a)) * R; p.o.getObjectByName('rod')!.rotation.z = a; if (seen(p.y) && live && Math.floor(clock / (p.per / 2)) !== Math.floor((clock - dt) / (p.per / 2))) g.play(Math.floor(clock / (p.per / 2)) % 2 ? 'tock' : 'tick', { vol: 0.6 }); }
      else if (p.trick === 'lift') { const k = smooth(clamp(Math.sin((clock * Math.PI * 2) / p.per) * 0.85 + 0.5)); y += k * STEP; if (seen(p.y) && live && Math.abs(p.dy) < 1e-4 && k > 0.01 && k < 0.99) g.play('ding', { vol: 0.35 }); }
      else if (p.amp) { const x = p.home + Math.sin(clock * ((Math.PI * 2) / p.per) + p.ph) * p.amp; p.vx = dt > 0 ? (x - p.x) / dt : 0; p.x = x; if (p.kind === 'seat') p.o.rotation.z = Math.sin(clock * ((Math.PI * 2) / p.per) + p.ph) * -0.035; }
      if (p.lv === TOP && mood === 'bob') y += Math.sin(clock * 1.5) * g.tough(0.4, 0.75, 1.15);
      p.y = y; p.dy = y - y0; p.bump = damp(p.bump, 0, 7, dt);
      // weight: a see saw always, and in the village every narrow ledge leans a little
      if (p.trick === 'saw' || (v === 0 && !p.wide && !p.trick && p.lv < LAST)) { let m = 0; for (const f of fs) if (f.on === p) m += (f.x - p.x) * f.p.body.heft; const saw = p.trick === 'saw', want = clamp(-m * (saw ? 0.04 : 0.016), saw ? -0.2 : -0.12, saw ? 0.2 : 0.12); p.tiltV += ((want - p.tilt) * 42 - p.tiltV * 6) * dt; p.tilt = clamp(p.tilt + p.tiltV * dt, -0.26, 0.26); (p.o.getObjectByName('plank') ?? p.o).rotation.z = Math.atan(p.tilt); }
      if (p.crack > 0) { p.crack -= dt; if (p.crack <= 0) { p.gone = 3.2; p.fall = 0; g.play('crash', { vol: 0.4, pan: p.x / 14 }); for (let i = 0; i < 4; i++) w.bits.burst('paper', p.x + (i / 3 - 0.5) * p.w, p.y, 1, 3, { colours: ['#dca65c', '#b57f3a', '#fff3d6'], speed: 3 }); } }
      if (p.gone > 0) { p.gone -= dt; p.fall += dt; }
      const on = () => fs.filter(f => f.on === p && f.st === 'run'); let sx = 1, shake = p.crack > 0 ? Math.sin(clock * 60) * 0.06 : 0;
      if (p.trick === 'puff') { const was = p.t; p.t = (p.t + (live && !over ? dt : 0)) % 3.4; const k = clamp((p.t - 2.5) / 0.9); if (k > 0) { p.bump = -0.28 * k; shake = Math.sin(clock * 70) * 0.05 * k; } if (seen(p.y) && r.chance(dt * (3 + k * 14))) w.bits.burst('puff', p.x + r.range(-1, 1), p.y + 0.3, 0.2, 1, { colours: ['#d8d2dc', '#b9b2c2'], speed: 0.6, up: 2 + k * 3, size: 0.4 }); if (p.t < was && live) { p.bump = 0.45; if (seen(p.y)) { g.play('deflate', { rate: 0.5, vol: 0.7 }); g.play('whoosh'); w.bits.burst('puff', p.x, p.y + 0.4, 0.4, 22, { colours: ['#d8d2dc', '#8b8494', '#ffffff'], speed: 2.5, up: 15, size: 0.75 }); } for (const f of on()) { launch(f, 1.52, 'PUFF!', 'Up the chimney'); f.safe = clock + 0.8; f.u.flash = 0.8; f.u.flashColour.set('#3a3040'); } } }
      else if (p.trick === 'hic') { const was = p.t; p.t = (p.t + (live && !over ? dt : 0)) % 4.6; const k = clamp((p.t - 4) / 0.6); if (k > 0) p.bump = 0.16 * k; if (p.t < was && live) { p.bump = -0.3; if (seen(p.y)) { g.play('horn', { rate: 0.42, vol: 0.55, pan: p.x / 14 }); w.bits.burst('note', p.x + 2, p.y + 0.4, 1.4, 2, { up: 4 }); } for (const f of on()) { f.oy = 0; launch(f, 1.02, 'MOO!', 'The cow had a hiccup'); } } }
      else if (p.trick === 'door') { p.t = (p.t + (live && !over ? dt : 0)) % p.per; const t = p.t, open = t < 3.9 ? 1 : t < 4.15 ? 1 - (t - 3.9) * 4 : t < 5.1 ? 0 : (t - 5.1) / 0.3; if (t > 3.1 && t < 3.9) { shake = Math.sin(clock * 50) * 0.07; if (r.chance(dt * 12) && seen(p.y)) g.play('creak', { vol: 0.3 }); } sx = Math.max(0.05, open); const shut = open < 0.6; if (shut && !p.shut) { if (seen(p.y)) g.play('thud', { rate: 0.8 }); for (const f of on()) { const x0 = f.x, y1 = f.y; f.safe = clock + 2; g.fx(f.p, { m: 'MOTHS!', sub: 'You are in the wardrobe', v: [80, 60, 30, 60, 30], ms: 1100 }); ride(f, { secs: 1, hide: true, at: q => ({ x: lerp(x0, 0, q), y: lerp(y1, p.y + STEP * 0.8, q) }), end: () => { f.y = p.y + STEP + 0.3; f.lv = p.lv + 1; launch(f, 1, 'POP!', 'Out of the top'); g.play('pop'); w.bits.burst('petal', f.x, f.y, 1.4, 10, { colours: ['#c9b79a', '#e8dcc6'], speed: 4, up: 5 }); w.tag(f.u, f.p.name, { c: f.p.c, secs: 1.3 }); f.named = g.now + 1.4; } }); } } p.shut = shut; }
      if (p.lv > LAST) p.shut = phase !== 'leap';
      const side = p.trick === 'door' ? Math.sign(p.home) : 0; p.o.position.set(p.x + shake - side * (p.w / 2) * (1 - sx), p.gone > 0 ? p.y - 13 * p.fall * p.fall : p.y + (p.wob ? 0 : p.bump * 0.35), 0); if (p.kind !== 'scrawl') p.o.scale.x = sx; if (p.gone > 0) p.o.rotation.z = p.fall * 0.7; else if (p.trick === 'crack') p.o.rotation.z = shake * 0.2; p.o.visible = p.gone <= 0 || p.fall < 1.6;
      if (p.gone > 0 && p.gone < 0.35) { p.o.visible = true; p.o.rotation.z = 0; p.o.position.y = p.y - 0.8 * (p.gone / 0.35); }
      const rags = p.belt ? p.o.getObjectByName('rags') : null; if (rags && seen(p.y)) { const q = p.w / 6; for (const m of rags.children) { m.position.x += p.belt * dt; if (Math.abs(m.position.x) > p.w / 2) m.position.x -= Math.sign(p.belt) * q * 6; m.rotation.z = Math.sin(g.now * 3 + m.position.x) * 0.12 - Math.sign(p.belt) * 0.1; } }
    };

    // ---------------------------------------------------------------- everything, every frame
    const spin = new THREE.Object3D();
    g.during(real => {
      const dt = real * w.slow; if (live && !over) clock += dt;
      for (const p of plats) tricks(p, dt);
      seat.position.set(th.x, th.y, 0); shine.position.set(th.x * 0.6, th.y + 2.4, -5); rule(dt); if (live) for (const h of haunts) h.tick(dt); else for (const h of haunts) if (h.id !== 'scribble') h.tick(0);
      // ---- bodies
      for (const f of fs) {
        f.big = Math.max(0, f.big - dt); f.ping = Math.max(0, f.ping - real);
        if (f.st === 'ride') { const q = f.ride!; q.t += dt / q.secs; const a = q.at(clamp(q.t)); f.x = a.x; f.y = a.y; if (q.t >= 1) { f.ride = null; q.end(); if ((f.st as string) === 'ride') { f.st = 'air'; f.from = f.y; } } }
        else if (f.st === 'under') { f.t -= dt; f.y = goo - 3; f.x = damp(f.x, clamp(f.x, -8, 8), 3, dt); if (r.chance(dt * 14)) w.bits.burst('snow', f.x, goo + 0.1, 2.4, 1, { colours: GOO, speed: 1, up: 2.5, size: 0.4 }); if (f.t <= 0 && phase !== 'climb') back(f); else if (f.t <= 0) { f.st = 'air'; f.y = goo - 0.2; f.from = goo; const gap = clamp((lead - goo) / STEP - 2, 0, 1.6); f.vy = Math.sqrt(2 * G * STEP * (r.range(2.6, 3.3) + gap)); f.vx = -Math.sign(f.x || 1) * r.range(0.4, 3) * GLIDE; f.dir = f.vx > 0 ? 1 : -1; f.safe = clock + 3; f.spin = 9; w.bits.burst('drop', f.x, goo + 0.3, 2.4, 14, { colours: GOO, speed: 4, up: 13, size: 0.34 }); g.play('deflate', { rate: 0.55, vol: 0.9, pan: f.x / 14 }); g.play('bubble'); g.fx(f.p, { m: 'BUUURP!', sub: 'Second chance. Go!', v: [40, 30, 140], s: 'pop', ms: 1200, f: '#23994a' }); w.tag(f.u, f.p.name, { c: f.p.c, secs: n > 12 ? 2 : Infinity }); talk('climb.burp', f.p, 6); } }
        else if (f.st === 'swim') { f.t -= dt; f.x += f.dir * 3.1 * (0.45 + 0.55 * f.p.body.stride) * dt; if (Math.abs(f.x) > EDGE) f.dir = f.x > 0 ? -1 : 1; f.y = damp(f.y, goo - 0.95 * SC, 9, dt); if (f.reload > 0) { f.reload -= dt; if (f.reload <= 0) g.up(f.p, { meter: 1, label: 'FIRE!', tone: '#f5b52e' }); } }
        else if (f.st !== 'throne') { step(f, dt); if (f.y < goo - 0.25 && (f.st === 'run' || f.st === 'down' || f.vy < 0) && !over) swallow(f); }
        trail(f, g.now * 1000);
      }
      // ---- landing on heads, bowling each other over
      for (const a of fs) {
        if (a.st === 'air' && a.vy < -3 && live && !over && a !== hushFor) { for (const b of fs) if (b !== a && b.st === 'run' && Math.abs(a.lane - b.lane) < 0.1 && Math.abs(a.x - b.x) < 0.62 * SC && a.y > b.y + 1.0 * SC && a.y < b.y + 1.75 * SC && clock > b.safe - 1) { a.from = a.y; a.vy = VJ * 0.92; a.u.punch(0.4); b.st = 'down'; b.t = 0.4; b.safe = clock + 1.5; b.u.punch(-0.85); g.play('boing', { vol: 0.5, pan: a.x / 14, rate: 1.2 }); w.bits.burst('star', a.x, b.y + 1.6 * SC, 1.4, 4, { speed: 3, up: 3 }); g.fx(b.p, { m: 'BOINK!', sub: `${a.p.name} used your head`, v: [60], ms: 800 }); break; } }
        if (a.st === 'tumble' && Math.abs(a.vy) > 3) for (const b of fs) if (b !== a && b.st === 'run' && Math.abs(a.x - b.x) < 0.75 * SC && Math.abs(a.y - b.y) < 1.1 * SC) { if (knock(b, { vx: a.vx * 0.7 + r.range(-2, 2), vy: 7, drop: 0, by: a.by ?? undefined, how: 1.8, why: `Knocked over by a falling ${a.p.name}`, word: 'OOF!', sub: `${a.p.name} fell on you` })) g.play('thud', { vol: 0.6, pan: a.x / 14 }); }
        if (a.big > 0 && a.st === 'run') for (const b of fs) if (b !== a && b.st === 'run' && b.on === a.on && b.big <= 0 && Math.abs(a.x - b.x) < 1.3 * SC && clock > b.safe) { b.dir = b.x < a.x ? -1 : 1; b.slip = 0.7; b.safe = clock + 1.4; b.u.punch(-0.5); g.play('boing', { rate: 0.6, vol: 0.6 }); g.fx(b.p, { m: 'OOF!', sub: `${a.p.name} is enormous`, v: [60], ms: 800 }); }
      }
      // ---- custard on its way up
      for (const b of [...blobs]) fly(b, dt);
      for (const q of [...patches]) { q.left -= dt; const x = q.on.x + q.dx, k = clamp(q.left * 2); q.o.position.set(x, q.on.o.position.y + q.on.tilt * q.dx + 0.04, 0.1); q.o.scale.set(k * 1.1, 1, k * 1.25); if (q.left <= 0 || q.on.gone > 0 || q.on.y < goo) { q.o.removeFromParent(); patches.splice(patches.indexOf(q), 1); continue; } for (const f of fs) if (f.st === 'run' && f.on === q.on && f.slip <= 0 && clock > f.safe && f.big <= 0 && Math.abs(f.x - x) < 0.6) { f.slip = 0.75; f.safe = clock + 1.6; g.play('slide', { vol: 0.5, pan: f.x / 14 }); g.play('squeak', { vol: 0.3 }); g.fx(f.p, { m: 'WHOOPS!', v: [40, 20, 40], ms: 600 }); } }
      // ---- rude birds. The ones with a name on them come first, and none of them is ever left over
      if (live && !champ && clock > nextGoose && (phase === 'climb' || (phase === 'leap' && clock - phaseAt > 0.6))) { const by = geeseBy[0]; if (goose({ by })) geeseBy.shift(); nextGoose = clock + (geeseBy.length ? 2.6 : g.tough(1.5, 1, 0.7) * (phase === 'leap' ? 3.4 : lerp(7, 4.4, clamp(clock / (40 * RAMP))))); }
      for (const q of [...geese]) {
        q.wait -= dt; const u = q.u; if (q.wait > 0) { const x = q.dir * -(halfW() - 1.6); u.x = damp(u.x, x, 6, dt); q.x = u.x; if (q.hunt) { const l = ctx.leader(); if (l) q.y = damp(q.y, Math.max(l.y + 0.1, goo + 2), 5, dt); } } else { q.x += q.dir * (v === 4 ? 9 : 13) * dt; u.x = q.x; if (q.wait > -0.05) g.play('whoosh', { vol: 0.6 }); }
        u.y = q.y + Math.sin(g.now * 9) * 0.18; u.z = 1.5; u.vx = q.wait > 0 ? 0 : q.dir * 13; u.spin = q.wait > 0 ? Math.sin(g.now * 30) * 0.06 : -q.dir * 0.12; if (r.chance(dt * 7)) w.bits.burst(v === 3 && !q.by && !q.hunt ? 'spark' : 'feather', u.x, u.y + 1, 1.5, 1, { colours: ['#ffffff'], speed: 1.5, up: 1 });
        if (q.rider) { const m = q.rider; m.visible = true; m.x = u.x - q.dir * 0.25; m.y = u.y + u.tall * 0.62; m.z = 1.42; m.face = q.dir; m.vx = u.vx; m.spin = u.spin; }
        if (q.wait <= 0) for (const f of fs) if ((f.st === 'run' || f.st === 'air') && f !== hushFor && Math.abs(f.x - q.x) < 0.9 && f.y - q.y < 0.85 && f.y - q.y > -1.5 && knock(f, { vx: q.dir * r.range(3, 6), vy: 9, drop: r.int(0, 2), by: q.by && of.get(q.by), how: q.by ? 3.1 : 2.6, why: q.by ? (q.by === f.p ? 'Attacked by their own goose' : `Lost to a goose sent by ${q.by.name}`) : q.hunt ? 'The derby goose never forgets' : `Lost an argument with a ${place.insult}`, word: q.by || q.hunt ? 'HONK!' : place.cry.toUpperCase(), sub: q.by ? `${q.by.name} sent that goose` : `That was a ${q.hunt ? 'goose' : place.insult}`, dodge: 50 })) { g.play('gasp', { vol: 0.5 }); w.bits.burst('feather', f.x, f.y + 1, 1.7, 8, { colours: ['#ffffff', '#f4f0e6'], speed: 4 }); if (q.by && q.by !== f.p) { g.play('laugh', { vol: 0.5 }); g.bonus(q.by, 40, `Your goose got ${f.p.name}`); love(f, q.by); } q.hit = true; }
        if (Math.abs(q.x) > halfW() + 5) { for (const o of q.rider ? [q.rider, u] : [u]) if (q.hit) { o.visible = false; w.untag(o); } else w.removePuppet(o); /* one that hit somebody may be wanted for the replay */ geese.splice(geese.indexOf(q), 1); }
      }
      // ---- jellies with a name on them: walk in and you are thrown out
      for (const q of lumps) {
        q.bump = damp(q.bump, 0, 6, dt); const wet = q.on.y < goo - 2.5; q.o.visible = !wet; q.rider.visible = !wet; q.rider.x = q.x; q.rider.y = q.on.y + 1.15 + Math.abs(Math.sin(g.now * 5 + q.x)) * 0.35 + q.bump; q.rider.z = 0; q.rider.mood = 'dance'; if (wet) continue; const by = of.get(q.by);
        for (const f of fs) if (f.st === 'run' && f.on === q.on && Math.abs(f.x - q.x) < 1.15 && clock - (q.last.get(f) ?? -9) > 5) { const away = f.x < q.x ? -1 : 1; if (knock(f, { vx: away * r.range(5, 8), vy: 15, drop: 1, by, how: 3.1, why: q.by === f.p ? 'Bounced off their own jelly' : `Bounced off a jelly from ${q.by.name}`, word: 'BOING!', sub: q.by === f.p ? 'That was your jelly' : `${q.by.name} left that there`, dodge: 0 })) { q.last.set(f, clock); q.bump = -0.55; q.rider.punch(0.6); g.play('boing', { rate: 0.7, pan: q.x / 14 }); w.bits.burst('drop', q.x, q.on.y + 1, 1.6, 8, { colours: ['#d31b8f', '#f56fae'], speed: 4, up: 6 }); if (by && by !== f) { love(f, q.by); g.bonus(q.by, 40, `Your jelly got ${f.p.name}`); if (!trapSaid) { trapSaid = true; talk('climb.trap', q.by, 2); } } } }
      }
      // ---- the balloon and its cargo
      const roof = camMid + camH / 2, item = cargo[load]!, u0 = item.u; { const aim = piano.st === 'aim', hx = -Math.min(halfW() - 2.4, 15.2), hy = camMid - camH * 0.05; piano.bx = damp(piano.bx, aim ? piano.x : hx, aim ? 2.6 : 1.3, dt); piano.by = damp(piano.by, aim ? roof - 1.5 : hy, aim ? 3 : 2, dt); const s = Math.sin(g.now * 1.1); bal.position.set(piano.bx, piano.by + s * 0.25, aim ? 3 : damp(bal.position.z, -1.8, 5, dt)); bal.rotation.z = Math.sin(g.now * 0.9) * 0.03; judgesU.forEach((u, i) => { u.x = piano.bx + (i ? 0.72 : -0.68); u.y = bal.position.y + 0.28; u.z = bal.position.z - 0.15; u.face = piano.bx < 0 ? 1 : -1; u.mood = champ ? 'cheer' : piano.st === 'fall' || piano.st === 'aim' ? 'flail' : 'idle'; }); }
      const hung = piano.st === 'hang' || piano.st === 'aim'; string.visible = hung; if (hung) { u0.visible = true; u0.x = piano.bx + Math.sin(g.now * 1.7) * 0.14; u0.y = bal.position.y - 4.5; u0.z = bal.position.z; u0.spin = Math.sin(g.now * 1.7) * 0.07; u0.mood = piano.st === 'aim' ? 'flail' : 'float'; u0.vy = 0; }
      if (live && !champ && piano.st === 'hang' && (!dropped || clock - piano.last > g.span(5, 8, 8)) && ((phase === 'climb' && dropped < PLAIN + Math.min(2, pianosBy.length) && (leadLv >= DROPS[0]![dropped]! || clock > DROPS[1]![dropped]!)) || (phase === 'gather' && pianosBy.length && clock - phaseAt > 0.6))) dropPiano();
      if (piano.st === 'aim') { piano.t -= dt; if (r.chance(dt * 9)) g.play('creak', { vol: 0.25 }); if (piano.t <= 0 && !champ) { piano.st = 'fall'; piano.y = u0.y; piano.vy = 0; piano.last = clock; g.play('crack'); g.play('whistle', { rate: 0.7 }); g.play('gasp'); talk('climb.drop', undefined, 3.5); } }
      else if (piano.st === 'fall') {
        const was = piano.y; piano.vy -= (v === 4 ? 12 : 26) * dt; piano.vy = Math.max(piano.vy, v === 4 ? -11 : -19); piano.y += piano.vy * dt; u0.x = piano.x; u0.y = piano.y; u0.z = 1.8; u0.vy = piano.vy; u0.mood = 'flail'; u0.spin = Math.sin(piano.y * 0.9) * 0.3;
        for (const p of plats) if (!p.shut && p.y + 0.3 < was && p.y + 0.3 >= piano.y && Math.abs(p.x - piano.x) < p.w / 2 + 1 && p.y > goo) { p.bump = -0.7; if (p.trick === 'saw') p.tiltV -= Math.sign(piano.x - p.x) * 5; g.play('crash', { vol: 0.8, rate: 0.9 + r.next() * 0.3 }); if (load === pianoAt) { g.sound.ladder(r.int(0, 10), 0.6); g.sound.ladder(r.int(0, 10), 0.6); } w.shake(0.34); w.bits.burst(load === pianoAt ? 'note' : 'star', piano.x, p.y + 0.6, 2, 6, { colours: ['#1d1a26', '#ffffff', '#ffc61a'], speed: 6, up: 7, size: 0.5 }); w.bits.burst('paper', piano.x, p.y, 2, 8, { colours: ['#c89a62', '#fff3d6', '#b57f3a'], speed: 6, up: 5 }); }
        for (const f of fs) if (!piano.hit.has(f) && (f.st === 'run' || f.st === 'air' || f.st === 'down') && Math.abs(f.x - piano.x) < 1.6 && f.y + 1 > piano.y && f.y < piano.y + 1.6) { piano.hit.add(f); f.safe = 0; if (f.st === 'down') f.st = 'run'; const by = pianoBy; if (knock(f, { vx: r.range(-5, 5), vy: 6, drop: 2, by: by ? of.get(by) : undefined, how: by ? 3.8 : r.range(2.1, 3.7), why: by ? (by === f.p ? 'Flattened by their own piano' : `Flattened by a piano from ${by.name}`) : `Flattened by a falling ${item.name}`, word: item.word, sub: by ? `From ${by.name}, with love` : `That was a ${item.name}` })) { f.u.punch(-1.1); if (by && by !== f.p) love(f, by); else if (piano.hit.size < 3) { g.spot(f.p, f.p.name, 1.7); f.named = g.now + 1.8; } if (by && by !== f.p) g.bonus(by, 40, `Your piano got ${f.p.name}`); } }
        if (piano.y < goo - 0.4) { piano.st = 'float'; piano.t = g.span(3, 6, 6); w.bits.burst('drop', piano.x, goo + 0.4, 2.4, 46, { colours: GOO, speed: 8, up: 13, size: 0.5 }); g.play('splash', { rate: 0.7 }); g.play('bang', { vol: 0.4 }); w.shake(0.4); if (piano.hit.size) { g.play('laugh', { vol: 0.5, delay: 0.3 }); card(w, boss ?? u0, piano.hit.size > 1 ? `Got ${words(piano.hit.size)} of them` : 'Got one', 3); } }
      } else if (piano.st === 'float') { piano.t -= dt; u0.mood = 'float'; u0.spin = Math.sin(g.now * 1.3) * 0.2; u0.vy = 0; u0.z = 2.4; u0.y = damp(u0.y, goo - 1.1, 4, dt); if (piano.t <= 0) { u0.visible = false; if (boss) boss.visible = false; boss = null; piano.st = 'hang'; load = pianosBy.length ? pianoAt : (load + 1) % cargo.length; g.play('ding', { vol: 0.3 }); } }
      if (boss && piano.st !== 'hang') { boss.visible = true; boss.x = u0.x; boss.y = u0.y + u0.tall * 0.86; boss.z = u0.z + 0.05; boss.spin = u0.spin; boss.vy = u0.vy; boss.mood = piano.st === 'fall' ? 'flail' : 'cheer'; }
      duck.x = Math.sin(g.now * 0.23) * 8; duck.vx = Math.cos(g.now * 0.23) * 1.6; duck.face = duck.vx > 0 ? 1 : -1; duck.y = goo - 0.35 + Math.sin(g.now * 1.9) * 0.1; duck.z = 2.0; duck.spin = Math.sin(g.now * 1.5) * 0.1;

      // ---- the race between the custard and whoever is winning
      const up = alive(); if (up.length) { let hi = -9, lv = 0; for (const f of up) if (f.st !== 'under' && f.st !== 'ride') { const y = f.on ? f.on.y : Math.min(f.y, levelY(f.lv)); if (y > hi) { hi = y; lv = f.lv; } } if (hi > -9) { lead = hi; leadLv = lv; } }
      if (live && !champ) {
        if (phase === 'climb' && up.length) { const gap = (lead - goo) / STEP - g.tough(0.7, 0, -0.2), base = STEP * g.tough(0.65, 1, 1.15) * (0.37 + 0.16 * clamp(clock / (40 * RAMP))); goo += Math.min(clock < 1.5 ? 0.8 : base * (clamp((gap - 0.5) / 3, 0.27, 2) + Math.max(0, gap - 3) * 2.2), STEP * 2.6) * dt; goo = Math.min(goo, levelY(LAST) - 2.2); }
        else if (phase === 'gather') goo = damp(goo, levelY(LAST) - 2.4, 2.6, dt);
        else if (phase === 'leap' && clock - phaseAt > g.tough(10, 7, 5.5)) goo += STEP * 0.22 * dt;
      }
      // ---- camera
      if (live && !champ) {
        const q = hushFor as Climber | null;
        if (phase === 'climb') { // whoever is thrown up higher than the leader belongs in the picture too, so look at where every jump will end
          let hi = lead + STEP * 2.25; for (const f of fs) if (f.st !== 'swim' && f.st !== 'under' && !f.ride?.hide) hi = Math.max(hi, f.y + (!f.on && f.st !== 'ride' && f.vy > 0 ? (f.vy * f.vy) / (2 * G) : 0) + 2.3 * SC + 0.7);
          const lo = goo - 1.5, need = clamp(hi - lo, VIEW * 0.88, VIEW * g.tough(1.42, 1.32, 1.32)); camH = damp(camH, need, 1.6, dt); camMid = damp(camMid, Math.max(hi - camH / 2, lo + camH / 2), 4, dt); w.chase(shotAt(camMid, camH), 5); }
        else { const lo = levelY(LAST) - 3.6, hi = th.y0 + 5.6; camH = damp(camH, hi - lo, 2.2, dt); camMid = damp(camMid, (hi + lo) / 2, 2.2, dt); if (q) w.chase(shotAt(lerp(q.y, th.y, 0.45) + 1.5, 9.2, lerp(q.x, th.x, 0.5)), 4.5); else w.chase(shotAt(camMid, camH), 4); }
        camX = damp(camX, 0, 3, dt);
      }

      // ---- puppets
      fs.forEach((f, i) => {
        const u = f.u, busy = f.st; f.ox = damp(f.ox, 0, 13, dt); f.oy = damp(f.oy, 0, 13, dt); if (busy === 'run' && f.on?.trick === 'bed') f.oy = Math.max(f.oy, Math.abs(Math.sin(clock * 8 + i)) * 0.4); const wantZ = busy === 'tumble' ? 1.9 : busy === 'swim' ? 2.35 + f.lane * 0.5 : busy === 'under' || (busy === 'air' && f.spin) ? 2.1 : busy === 'throne' ? 0.35 : busy === 'ride' ? 1.6 : f.lane; f.z = damp(f.z, wantZ, 12, dt);
        u.scale = damp(u.scale, SC * (f.big > 0 ? 1.75 : 1), 8, dt); u.x = f.x + f.ox; u.y = f.y + f.oy; u.z = f.z; u.vx = busy === 'run' ? f.vx : busy === 'air' ? f.vx * 0.6 : busy === 'swim' ? f.dir * 1.5 : f.ride?.mood === 'run' ? 5 : 0; u.vy = f.vy; u.visible = busy !== 'under' && !f.ride?.hide;
        if (busy !== 'tumble' && busy !== 'throne') u.face = f.dir; u.spin = busy === 'tumble' || (busy === 'air' && f.spin) ? u.spin + f.spin * dt : busy === 'ride' && f.ride?.spin ? u.spin + f.ride.spin * dt : damp(wrap(u.spin), f.slip > 0 || (busy === 'run' && f.on?.trick === 'slick') ? f.dir * 0.35 : -wind * 0.09, 12, dt); if (busy === 'air' && f.spin && f.vy < -4) f.spin = 0;
        u.mood = busy === 'run' ? (f.pose > 0 ? 'cheer' : f.slip > 0 ? 'sit' : 'run') : busy === 'air' ? (f.chute ? 'float' : f.from - f.y > STEP * 1.3 || f.spin ? 'flail' : 'air') : busy === 'tumble' ? 'flail' : busy === 'down' ? (f.t > 0.2 ? 'dizzy' : 'brace') : busy === 'swim' ? (f.t > 0 ? 'cheer' : 'float') : busy === 'ride' ? f.ride?.mood ?? 'flail' : u.mood;
        if (busy === 'down' && r.chance(dt * 5)) w.bits.burst('star', u.x, u.y + 2 * SC, u.z + 0.2, 1, { speed: 1.2, up: 1.5, size: 0.2 });
        f.coat = busy === 'swim' ? 1 : Math.max(0, f.coat - dt * 0.12); if (u.flash < 0.3) u.flashColour.set('#ffd84f'); u.flash = damp(u.flash, f.coat * (busy === 'swim' ? 0.1 : 0.2), u.flash > 0.3 ? 2.5 : 6, dt); if (f.coat > 0.2 && busy !== 'swim' && r.chance(dt * 3)) w.bits.burst('drop', u.x, u.y + 0.6, u.z + 0.2, 1, { colours: GOO, speed: 0.6, up: 0.4, size: 0.2 });
        arrows.forEach((m, k) => { const s = u.visible ? 1 + f.ping * 3.2 : 0; spin.position.set(u.x, u.y + u.tall + 0.34 + Math.sin(g.now * 5 + i) * 0.05 + f.ping * 0.5, u.z + (k ? 0.34 : 0)); spin.rotation.set(Math.PI, 0, 0); spin.scale.setScalar(s); spin.updateMatrix(); m.setMatrixAt(g.players.indexOf(f.p), spin.matrix); m.instanceMatrix.needsUpdate = true; });
      });
      if (n <= 12 && !champ) for (const f of fs) if (f.named && g.now > f.named) { f.named = 0; w.tag(f.u, f.p.name, { c: f.p.c }); }
      // ---- phones and names, once a second
      if (live && !champ && g.now > rankAt) {
        rankAt = g.now + 1; const list = [...up].sort(ahead);
        list.forEach((f, i) => { const near = f.y - goo < STEP * 0.9 && f.st !== 'under' && phase === 'climb', by = f.on ? list.find(q => q !== f && q.on === f.on && Math.abs(q.x - f.x) < 4) : null, note = phase !== 'climb' && f.st === 'under' ? 'You are coming back up' : phase === 'gather' ? perk.get(f) ?? 'Wait for the golden step' : phase === 'leap' ? (sink > 0 ? 'The throne is coming down!' : 'The throne is down. Jump!') : near ? 'CUSTARD! CUSTARD!' : `You are ${ordinal(i + 1)} of ${n}${n > 12 && by ? `, next to ${by.p.name}` : ''}`; if (note !== f.note) { f.note = note; g.up(f.p, { note, sub: phase === 'gather' ? 'Get ready!' : phase === 'leap' ? 'Get on the throne!' : near ? 'Get up there!' : i === 0 ? 'You are winning!' : 'Land on the ledge above', tone: near ? '#d8392f' : phase === 'climb' ? '#23994a' : '#c98a10' }); if (near) g.fx(f.p, { v: [30, 30, 30] }); } });
        if (n > 12) for (const f of list.slice(0, phase === 'leap' ? 6 : 4)) w.tag(f.u, f.p.name, { c: f.p.c, secs: 1.4, size: 0.9 });
      }
    });

    // ---------------------------------------------------------------- somebody sits down
    const win = (f: Climber) => {
      if (champ) { f.st = 'down'; f.t = 9; return; } champ = f; over = true; hushFor = null; f.st = 'throne'; f.x = th.x; f.vx = 0; f.vy = 0; f.spin = 0; f.y = th.y + 0.72; f.dir = 1; f.big = 0; f.u.face = 1; f.u.spin = 0; f.u.mood = 'sit'; f.u.punch(-0.7); f.oy = 0.9;
      // everybody who was pushing for the same seat is politely blown off it, or nobody could see who won
      for (const q of fs) if (q !== f && q.st !== 'swim' && q.y > levelY(LAST) + 0.6) { const away = q.x < f.x ? -1 : 1; q.st = 'tumble'; q.on = null; q.ride = null; q.vx = away * r.range(7, 11); q.vy = r.range(5, 9); q.spin = -away * 11; q.drop = 0; q.from = q.y; w.untag(q.u); }
      // a beat of nothing at all, and then everything
      w.slow = 0.12; g.sound.dip(0, 0.05); g.play('thud'); w.tag(f.u, f.p.name, { c: f.p.c, size: 1.6 }); w.look(shotAt(th.y + 2.2, 7.4, th.x), 0.5);
      g.later(0.6, () => {
        w.slow = 1; g.sound.dip(1, 0.1); f.u.mood = 'cheer'; f.u.punch(0.7); g.hit(f.u, 3, f.p.c); w.punch(1.2); g.play('win'); g.play('cheer'); g.play('fanfare', { delay: 0.35 }); w.bits.confetti(th.x, th.y + 8, 3, 18, 240); w.bits.burst('star', th.x, th.y + 2, 1.5, 24, { speed: 9, up: 8, size: 0.5 });
        g.fx(f.p, { m: 'THE THRONE!', sub: 'You did it!', f: '#ffc61a', v: [80, 40, 80, 40, 240], s: 'win', ms: 3000 }); w.look(shotAt(th.y + 2.0, 10.6, th.x * 0.7), 0.9);
      });
    };

    // ---------------------------------------------------------------- the running order
    camMid = goo - 1.9 + camH / 2; g.play('chime'); g.play('ooh', { delay: 0.3 }); await g.wait(g.span(0.5, 0.8, 0.8));
    g.play('whoosh', { rate: 0.6 }); w.look(shotAt(camMid, camH), g.span(1.5, 2, 2.6)); await g.wait(g.span(1.2, 1.7, 2.2));
    if (n <= 12) w.tagAll(g.players); else fs.forEach((f, i) => g.later((i % 3) * 0.75, () => w.tag(f.u, f.p.name, { c: f.p.c, secs: 1.3, size: 0.85 })));
    g.hud.prompt('Tap to jump!', 'Get to the throne before the custard gets you', false); await g.wait(n > 12 ? 1.2 : g.span(0.2, 0.4, 0.4));
    await g.countdown('CLIMB!'); live = true; w.chase(shotAt(camMid, camH), 5); g.ups({ sub: 'Land on the ledge above', note: 'Go go go!' }); g.play('bubble'); g.later(1.1, () => { if (phase === 'climb') g.hud.prompt(null); }); g.later(2.6, () => talk('climb.up'));
    let tagged = 0;
    await g.loop(() => {
      g.sound.hurry(1 + clamp(leadLv / LAST) * 0.12);
      if (n > 12 && tagged < g.span(1, 2, 5) && leadLv >= g.span(4, 6, 6) + tagged * 6) { tagged++; fs.filter(f => f.st !== 'swim').forEach((f, i) => g.later((i % 3) * 0.7, () => { if (!champ) w.tag(f.u, f.p.name, { c: f.p.c, secs: 1.2, size: 0.8 }); })); }
      // once the first one is up there, a short scramble for second and third
      const up = fs.filter(f => f.arr), first = Math.min(...up.map(f => f.arr)); return (up.length > 0 && clock - first > (up.length >= Math.min(4, Math.ceil(n / 2)) ? 1.6 : g.span(3, 4, 5))) || clock > PATIENCE || !fs.some(f => f.st === 'run' || f.st === 'air' || f.st === 'down' || f.st === 'tumble' || f.st === 'under' || f.st === 'ride');
    });

    // ---- the custard has had enough: everybody up, best climbers first
    phase = 'gather'; phaseAt = clock; rankAt = 0; breathe(); g.hud.prompt('One last leap!', 'The golden step is coming down', false); g.play('bubble'); g.play('growl', { rate: 0.6 }); w.shake(0.5); lastSay = -9; talk('climb.last', undefined, 0);
    const all = [...fs].sort((a, b) => Number(a.st === 'swim') - Number(b.st === 'swim') || (a.st === 'swim' ? b.out - a.out : ahead(a, b))), late = all.filter(f => f.on !== ledge); let lots = 0; const wait = pianosBy.length ? 3.4 : 2.4; // whoever climbed highest has the clearest head when the step comes down
    // the best climbers get something for it, and their phone says what: a clear head while the others still see stars
    all.forEach((f, i) => { const stays = f.on === ledge, k = late.indexOf(f); if (stays) perk.set(f, `${i ? 'You made it up here' : 'You were first'}. You keep your feet.`); else if (!i) perk.set(f, `${f.st === 'swim' ? 'You lasted longest' : 'You were first'}. You get up first.`); else if (i < 3 && f.st !== 'swim' && k < late.length / 3) perk.set(f, `You were ${i === 1 ? 'second' : 'third'}. You get up early.`); if (stays) { f.note = ''; f.safe = Math.max(f.safe, clock + wait + 1.4); g.fx(f.p, { m: 'WELL CLIMBED!', sub: perk.get(f), v: [40, 30, 80], s: 'win', ms: 1800, f: '#ffc61a' }); } });
    late.forEach((f, i) => {
      const was = f.st, x0 = f.x, y0 = Math.max(f.y, goo - 0.5), x1 = clamp((i % 2 ? 1 : -1) * r.range(1.5, 9.2), -9.2, 9.2), y1 = levelY(LAST), k0 = 0.12 + (i / Math.max(6, late.length)) * 0.4;
      if (was === 'swim') g.pad(f.p, { ...JUMP, sub: 'Get ready!', note: perk.get(f) ?? 'Wait for the golden step' }); f.note = ''; f.lives = 0; f.safe = clock + wait + 1.6; f.dir = x1 > 0 ? -1 : 1; f.coat = 1;
      g.fx(f.p, { m: 'WHOOSH!', sub: perk.get(f) ?? 'Everybody gets one last leap', v: [120, 40, 160], s: 'pop', ms: perk.has(f) ? 2000 : 1500, f: '#ffdf6b' }); if (lots++ < 9) { g.later(k0, () => { w.bits.burst('drop', x0, Math.max(goo, camMid - camH * 0.5), 2.4, 16, { colours: GOO, speed: 4, up: 22, size: 0.42 }); g.play('deflate', { rate: 0.5 + r.next() * 0.3, vol: 0.5, pan: x0 / 14 }); }); }
      ride(f, { secs: 1.5 + k0, mood: 'flail', spin: (i % 2 ? 1 : -1) * 9, at: k => { const q = clamp((k * (1.5 + k0) - k0) / 1.5); return { x: lerp(x0, x1, smooth(q)), y: lerp(y0, y1, smooth(q)) + Math.sin(q * Math.PI) * STEP * 1.25 }; }, end: () => { f.st = 'down'; f.on = ledge; f.lv = LAST; f.y = y1; f.t = Math.max(0.4, wait + 1.3 - 1.5 - k0 + (i / late.length) * 1.5 - 0.5) * g.kind(f.p, 1, 0.7); f.u.punch(-0.6); g.play('thud', { vol: 0.35, pan: x1 / 14 }); w.bits.burst('puff', x1, y1 + 0.1, 1.4, 3); } });
    });
    if (n > 12) g.later(2.2, () => fs.forEach((f, i) => g.later((i % 3) * 0.6, () => { if (!champ) w.tag(f.u, f.p.name, { c: f.p.c, secs: 1.1, size: 0.85 }); })));
    await g.wait(wait); g.play('roll'); g.sound.dip(0.25, 0.3);
    const g0 = gate; await g.loop((_, t) => { const k = clamp(t / 1.3); gate = g0 * (1 - k * k); sink = 7.5 - k * 1.5; if (r.next() < 0.1) g.play('creak', { vol: 0.2 }); return k >= 1; });
    gate = 0; phase = 'leap'; phaseAt = clock; rankAt = 0; nextGoose = clock + (geeseBy.length ? 0.7 : 2.5); g.sound.dip(1, 0.1); g.sound.hurry(1.18); g.play('crash', { vol: 0.6 }); g.play('go'); w.shake(0.4); w.bits.burst('star', 0, levelY(LAST + 1), 1.6, 16, { speed: 7 }); g.hud.prompt(null); void g.hud.big('LEAP!', { secs: 0.7, c: '#ffd34d' }).catch(() => {}); g.fx(g.players, { m: 'LEAP!', v: [90], ms: 700 });
    const s0 = sink; g.play('roll', { vol: 0.5, delay: 0.8 });
    await g.loop(dt => { if (sink > 0) { const k = clamp((clock - phaseAt - 0.8) / 3.4); sink = s0 * (1 - smooth(k)); if (r.chance(dt * 5)) g.play('creak', { vol: 0.25 }); if (sink <= 0) { g.play('ding'); w.shake(0.25); w.bits.burst('star', th.x, th.y, 1.4, 10, { speed: 5 }); } } return !!champ || !fs.some(f => f.st !== 'swim') || (clock - phaseAt > 14 && (clock - phaseAt > 17 || !fs.some(f => f.st === 'air' || f.st === 'tumble'))); }); // whoever is in the air may still land

    // ---- nobody made it: the custard chooses its favourite
    let stood = false;
    if (!champ) {
      over = true; breathe(); const real = fs.filter(f => !g.extra(f.p)), last = [...(real.length ? real : fs)].sort((a, b) => Number(a.st === 'swim') - Number(b.st === 'swim') || b.out - a.out || b.y - a.y)[0]!; g.sound.dip(0.1, 0.2); await g.wait(0.4); await g.hush(1.2);
      if (!champ) {
      stood = last.st !== 'swim' && last.st !== 'under';
      g.hud.prompt('Nobody made it!', stood ? 'The last one standing takes the throne' : 'The last one swallowed takes the throne');
      const y0 = Math.min(goo, last.y), y1 = th.y + 3.2; last.st = 'throne'; last.u.mood = 'flail'; geyser.visible = true; g.play('splash', { rate: 0.6 }); g.play('bubble'); g.play('whoosh', { rate: 0.7 }); g.fx(last.p, { m: 'WHOOSH!', sub: 'You lasted longest', v: [200, 40, 200], ms: 1600, f: '#ffdf6b' }); w.tag(last.u, last.p.name, { c: last.p.c, size: 1.3 });
      const x0 = last.x; await g.loop((dt, t) => { const k = smooth(t / 1.6), y = lerp(y0, y1, k); last.x = lerp(x0, th.x, smooth(k * 1.3)); last.y = y; last.u.spin += dt * 9 * (1 - k); geyser.position.set(last.x, (y0 + y) / 2 - 0.4, 1.4); geyser.scale.set(1 + Math.sin(t * 30) * 0.08, Math.max(0.1, y - y0), 1); w.bits.burst('drop', last.x, y, 2, 2, { colours: GOO, speed: 4, up: 3, size: 0.4 }); w.chase(shotAt(lerp(camMid, th.y + 1.6, k), 13), 6); return k >= 1; });
      carried = true; g.later(0.25, () => { geyser.visible = false; }); win(last);
      }
    }
    const c = champ as unknown as Climber, up = alive().filter(f => f !== c);
    await g.wait(1.1); lastSay = -9; talk('climb.win', c.p, 0); g.hud.prompt(null);
    g.up(c.p, { label: 'HOORAY!', sub: 'You are on the throne', note: 'Champion of all this furniture' }); for (const f of fs) if (f !== c) g.up(f.p, f.st === 'swim' ? { note: 'So close!', sub: 'A salute for the winner' } : { label: 'JUMP!', note: 'So close!', sub: 'Jump for joy anyway' });
    for (let i = 0; i < 3; i++) g.later(0.4 + i * 0.7, () => { w.bits.confetti(r.range(-5, 5), th.y + 8, 2, 16, 110); g.play('pop'); c.u.punch(0.35); });
    g.later(0.7, () => { for (const f of up) if (f.st === 'run') { f.st = 'throne'; f.u.mood = 'cheer'; } });
    await g.wait(0.8); await epilogue(g, c);

    // ---------------------------------------------------------------- decide
    // whoever has reached the top is told "1st UP!", "2nd UP!", so that is how they come in. Ledges only count for all the others
    const order = g.rank(p => { const f = of.get(p)!; return f === c ? 1e9 : (f.lv === LAST + 1 && f.st !== 'swim' ? 1e8 : 0) + (f.arr ? 1e6 - f.arr * 1000 : f.up * 100 + f.best + f.out * 0.001); });
    const real = g.cast.map(p => of.get(p)!), sad = real.filter(f => f !== c && f.how > 0).sort((a, b) => b.how - a.how || a.up - b.up)[0] ?? real.filter(f => f !== c).pop() ?? fs.filter(f => f !== c).pop();
    // the reason on the prize card: something true, and never the same sentence twice in an evening
    const most = Math.max(...fs.map(f => f.up)), swallowed = c.dips === 2 ? 'twice' : `${words(c.dips)} times`, why: string[] = [], any = ['Took the only good seat in the house', 'One tower, one throne, one very pleased bottom', 'Sat down, and nobody could stop them', 'Now rules a tower, a throne and a lot of custard', 'Got the chair, and custard for the whole family', 'Climbs like a cupboard, sits like a monarch', 'The throne is still warm, and it is theirs', 'Not the tidiest way up, but the only one that counted'];
    if (carried) why.push(...(stood ? ['Last one standing, so the custard carried them up', ...(c.dips ? [] : ['Would not fall in, so the custard came and got them'])] : ['Swallowed last, so the custard carried them up', 'Nobody reached the throne, so the custard picked a favourite']));
    else {
      if (c.arr && c.arr === Math.min(...fs.map(f => f.arr || 1e9))) why.push('First to the top, first to sit down', 'Reached the top before everybody, twice');
      if (c.up === most && c.up > LAST * 0.4) why.push(`Climbed ${words(c.up)} ledges, then sat on it`, `Nobody climbed more. That was ${words(c.up)} ledges`);
      if (!why.length) why.push(...(c.dips > 1 ? [`Swallowed ${swallowed}, crowned anyway`, 'Eaten by a pudding, then in charge of it', 'Ruled the custard from the inside, then the outside'] : c.dips ? ['From pudding to monarch in one leap', 'The custard had them once and wants them back'] : ['Never swallowed once, straight to the throne', 'The custard never got so much as a taste']));
      any.push('One last leap, and one very good landing', 'Everybody leapt. Only one of them sat down');
    }
    const best = reason(g, why, any);
    g.finish({ order, best, worst: sad ? { p: sad.p, why: sad.why || 'Stayed for the custard' } : undefined, marks: { of: new Map(real.map(f => [f.p, f.up])), say: k => `${k} ledge${k === 1 ? '' : 's'}` } });
  },
};

/** One more thing wants the good seat. A different one every evening. */
async function epilogue(g: Game, c: Climber) {
  const w = g.world, head = () => c.u.y + c.u.tall * 0.97, how = fresh(g, ['goose', 'bucket', 'spring'], 'end');
  if (how === 'goose') {
    const u = w.extra(GOOSE, '#ff7f1f'); u.scale = 0.72; u.mood = 'flail'; u.face = -1; u.place(13, c.u.y + 6, 0.8); g.play('horn', { rate: 1.5, pan: 0.7 }); let sat = false;
    await g.loop((_, t) => { const k = clamp(t / 0.75), y = head(); u.x = lerp(13, c.x + 0.1, k); u.y = y + (1 - k) * 2 + Math.sin(k * Math.PI) * 1.6; u.vx = -9 * (1 - k); u.spin = 0.15 * (1 - k); if (k >= 1 && !sat) { sat = true; u.mood = 'sit'; c.u.punch(-0.9); u.punch(-0.4); g.play('horn', { rate: 1.6 }); g.play('squeak'); g.play('laugh', { delay: 0.25 }); w.shake(0.2); w.bits.burst('feather', c.x, y + 0.6, 1.2, 14, { colours: ['#ffffff', '#f4f0e6'], speed: 4 }); w.untag(c.u); card(w, u, 'HONK!'); g.fx(c.p, { m: 'HONK!', sub: 'It is your goose now', v: [60, 40, 60], ms: 1500 }); } return t > 1.9; });
  } else if (how === 'bucket') { // the judges wish to congratulate the winner, warmly
    g.play('creak'); g.play('ooh', { vol: 0.5 }); let poured = false; const x = c.x;
    await g.loop((dt, t) => { if (t > 0.55 && t < 1.25) { for (let i = 0; i < 3; i++) w.bits.burst('drop', x + (i - 1) * 0.5, head() + 6 - (t - 0.55) * 4, 1, 3, { colours: GOO, speed: 1, up: -6, size: 0.6, gravity: 26, life: 1 }); } if (t > 0.95 && !poured) { poured = true; c.coat = 3; c.u.flashColour.set('#ffd84f'); c.u.flash = 0.9; c.u.punch(-1); c.u.mood = 'dizzy'; g.play('splat'); g.play('splash'); g.play('laugh', { delay: 0.3 }); w.shake(0.35); w.bits.burst('splat', x, head(), 1.5, 22, { colours: GOO, speed: 7, up: 6, size: 0.7 }); g.fx(c.p, { m: 'SPLOSH!', sub: 'The judges say well done', v: [200], f: '#ffdf6b', s: 'thud', ms: 1500 }); } if (poured && t > 1.5) c.u.mood = 'cheer'; if (poured) c.u.flash = Math.max(c.u.flash, 0.5 - (t - 1) * 0.1); return t > 2.2; });
  } else { // somebody left a cushion on the throne
    c.u.mood = 'sit'; let gone = false; const y0 = c.y; await g.wait(0.35); g.play('deflate', { rate: 0.45 }); g.play('gasp', { delay: 0.2 });
    await g.loop((_, t) => { const k = clamp((t - 0.25) / 1.5); if (t > 0.25 && !gone) { gone = true; g.play('boing', { rate: 0.7 }); g.play('whistle'); g.play('laugh', { delay: 0.6 }); c.u.punch(0.9); w.shake(0.3); w.bits.burst('puff', c.x, y0, 1.2, 18, { speed: 5, colours: ['#b7dd8f', '#d6f0b4', '#ffffff'], size: 0.6 }); g.fx(c.p, { m: 'PFFFT!', sub: 'There was a cushion', v: [250], s: 'pop', ms: 1500 }); } c.y = y0 + Math.sin(k * Math.PI) * 5.4; c.u.spin = k * Math.PI * 2; c.u.mood = k > 0 && k < 1 ? 'flail' : k >= 1 ? 'cheer' : 'sit'; if (k >= 1 && t < 1.8) c.u.punch(-0.2); return t > 2.2; }); c.u.spin = 0; g.play('thud');
  }
}
const words = (n: number) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export default climb;
