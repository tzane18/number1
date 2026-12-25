import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import { clamp, damp, lerp, ordinal, smooth } from '../../shared/rng';
import { dice } from '../../shared/steady';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { h, pic } from '../ui/hud';
import { FONT, letter, paint, slab } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { blame, GOOSE, leaders, nasties, PIANO, rider, slowed, trapJelly, type Nasty } from './_final';
import { bareFoot, bedside, CARPETS, carpet, Count, footShadow, hall, sockFoot, type Bedside, type Foot, type Hall } from './_foot-set';

/**
 * The Giant's Foot, a grand final. Three to five carpets run down an endless hall, everybody runs along them by themselves, and a thumb only
 * chooses the carpet. The foot stamps on the fullest one, its shadow always shows which that is, and so everybody carries it along with them.
 * At the end both feet come in the dark and only the emptiest carpet has light.
 *
 * Lane and progress are two numbers for each person, and nothing else decides anything. `z` runs down the hall: the door is far away at -z.
 */
interface Runner {
  p: Player; u: Puppet; i: number;
  /** steps along the hall */ s: number; lane: number; /** steps they still have to pay for changing */ debt: number; pace: number;
  x: number; y: number; dx: number; home: number; hop: number;
  /** a choice that came after the deadline waits here until the foot has fallen */ buf: number; tapAt: number; dashAt: number; from: number;
  /** seconds left as a pancake */ flat: number; pan: THREE.Object3D; wrap: THREE.Group; slot: number; /** on the sole: where */ stuck: { foot: Rig; x: number; z: number; t: number } | null; /** fluttering down from up there */ fall: { x: number; y: number; z: number; t: number } | null;
  tum: number; /** taps in the sprint, and when the last one was */ taps: number; tapped: number; flats: number; how: number; why: string; how_slot: number; calm: number;
  think: number; lean: number; leanT: number; to: number; nerve: number; style: number;
  lit: boolean; /** where they run in the sprint: the carpets are over, everybody gets room */ goal: number; wake: number; gone: boolean; leaving: boolean; place: string;
}
interface Rig { f: Foot; x: number; y: number; z: number; tilt: number; roll: number; sx: number; spread: number; tx: number; ty: number; /** follows its target by itself */ free: boolean; k: number }
interface Set { L: number; LW: number; SC: number; feet: Rig[]; sock: Rig; shade: THREE.Group[]; wide: THREE.Group; hall: Hall; lanes: THREE.Mesh[]; counts: Count[]; bed: Bedside; judges: Puppet[]; cart: THREE.Group; beam: THREE.Group; rings: THREE.InstancedMesh; crownRing: THREE.Mesh; slots: THREE.Group[]; heap: THREE.Group | null; hemi: THREE.HemisphereLight; /** the strip of light also falls on whoever stands in it */ spot: THREE.SpotLight; /** three letters that say he is asleep */ zed: THREE.Group }
let S: Set;

const STEP = 1.2, WIN = 9, LEN = 12.5, PACE = 0.95, BED = 260, HOV = 6.9, GONE = 34;
/** the gaps between the stamps. The curtain, the final and the bedside come on top */
const plan = (g: Game) => { const l = g.span([6.2, 5.6, 5], [7.4, 6.2, 5.8, 6.4, 5.2, 4.8], [7.8, 7.2, 6.8, 6.6, 6.2, 7.2, 6, 5.6, 5.2, 4.9, 4.6]), k = g.tough(1.07, 1, 0.92); return { gaps: l.map(x => x * k), sock: Math.floor(l.length / 2) }; };
const course = (g: Game) => Math.round(plan(g).gaps.reduce((a, b) => a + b, 0) * 0.86) + 6;

const foot: Round = {
  id: 'foot', final: true, name: 'The Giant\'s Foot', how: 'Change lanes. The foot stamps on the fullest one.', mood: 'wits', thumb: 'custom', min: 2, max: 40, secs: 74, music: 'chaos2', light: 'dusk',
  editions: [
    { id: 'tap', name: 'The Giant\'s Tap Shoes', note: 'It stamps twice: on the two fullest carpets!', min: 4 },
    { id: 'sleep', name: 'The Sleepwalking Giant', note: 'No warning. When the snoring stops, run!' },
    { id: 'wash', name: 'The Giant\'s Washing Day', note: 'One carpet is full of laundry. It moves!' },
  ],
  lines: {
    'foot.title': [{ w: 'R', t: 'We are in his house. Nobody asked him.' }, { w: 'D', t: 'Somebody lives here, Reginald. Somebody big.' }, { w: 'R', t: 'The grand final. Kindly wipe your feet.' }, { w: 'D', t: 'I love the wallpaper! I fear the ceiling!' }],
    'foot.run': [{ w: 'D', t: 'It goes where the most of you go, sweethearts!' }, { w: 'R', t: 'Spread out. Like butter.' }, { w: 'D', t: 'You are bringing the shadow with you!' }, { w: 'R', t: 'Running together. A classic mistake.' }],
    'foot.many': [{ w: 'R', t: 'That was nearly a carpet of its own.' }, { w: 'D', t: 'Oh! A whole row of bookmarks!' }, { w: 'R', t: 'Remarkable teamwork. Terrible idea.' }, { w: 'D', t: 'They all agreed! At the wrong moment!' }],
    'foot.one': [{ w: 'R', t: 'Now available as a poster: {p}.' }, { w: 'R', t: 'Would fit under any door now: {p}.' }, { w: 'R', t: 'Pressed and ready: {p}.' }, { w: 'R', t: 'Mind the new rug. It is {p}.' }],
    'foot.calm': [{ w: 'R', t: 'Never moved. Never worried. Well done, {p}.' }, { w: 'D', t: 'Standing still! What a strategy!' }, { w: 'R', t: 'All alone and perfectly round: {p}.' }],
    'foot.sole': [{ w: 'R', t: 'He has trodden in something. It is {p}.' }, { w: 'D', t: 'Ew! They are waving at us! From his foot!' }, { w: 'R', t: 'Kindly scrape them off, sir.' }],
    'foot.sock': [{ w: 'R', t: 'He has found a sock. Hold your noses.' }, { w: 'D', t: 'It is twice as wide! And it has a hole!' }, { w: 'R', t: 'That sock has seen things.' }, { w: 'D', t: 'Look at that hole! You could live in it!' }],
    'foot.dark': [{ w: 'D', t: 'Who turned off the lights? Oh. Two feet.' }, { w: 'R', t: 'Both feet. In the dark. Find the light.' }, { w: 'D', t: 'One strip of light! Do not all go at once!' }],
    'foot.peel': [{ w: 'R', t: 'They are peeling. They are up!' }, { w: 'D', t: 'Run, pancakes! Run!' }, { w: 'R', t: 'To the door! Those of you with a shape!' }],
    'foot.win': [{ w: 'R', t: 'Good night, sir. And well run, {p}.' }, { w: 'R', t: 'He has decided to keep {p}.' }, { w: 'R', t: 'Next to the teeth. A place of honour, {p}.' }, { w: 'R', t: 'Tucked in for the night: {p}!' }],
  },

  set(g) {
    const w = g.world, n = g.players.length, r = g.rng, base = n <= 9 ? 3 : n <= 17 ? 4 : 5, L = Math.min(5, base + (g.edition === 'wash' ? 1 : 0)), LW = L === 3 ? 5.4 : L === 4 ? 4.9 : 4.5, SC = clamp(n <= 4 ? 1.55 : n <= 9 ? 1.45 : n <= 17 ? 1.34 : 1.12, 1, 1.55), half = (L * LW) / 2 + 6.2, end = -course(g) * STEP;
    const H = hall((o, x = 0, y = 0, z = 0) => w.add(o, x, y, z), half, end, r), lanes = Array.from({ length: L }, (_, i) => w.add(carpet(LW - 0.34, 26 - end, i), (i - (L - 1) / 2) * LW, 0, (26 + end) / 2 + 0.01));
    const rig = (f: Foot): Rig => { w.set.add(f.g); return { f, x: 0, y: GONE, z: 0, tilt: 0, roll: 0, sx: 1, spread: 0, tx: 0, ty: GONE, free: true, k: 5 }; };
    const FW = LW * 0.96, feet = [rig(bareFoot(FW, LEN, 1, g.edition === 'tap')), rig(bareFoot(FW, LEN, -1, g.edition === 'tap'))], sock = rig(sockFoot(LW * 1.95, LEN * 1.15));
    const shade = [0, 1].map(() => { const o = footShadow(FW, LEN, LW - 0.3); o.visible = false; w.set.add(o); return o; }), wide = footShadow(LW * 1.95, LEN * 1.1, LW * 2 - 0.3, true); wide.visible = false; w.set.add(wide);
    const counts = CARPETS.slice(0, L).map(c => { const o = new Count(c[1]); w.set.add(o.o); return o; });
    // the strip of light
    const beam = new THREE.Group(), add = (geo: THREE.BufferGeometry, o: number, c = '#ffe08a') => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.renderOrder = 3; beam.add(m); return m; };
    add(new THREE.PlaneGeometry(LW - 0.2, 40).rotateX(-Math.PI / 2), 0.5).position.y = 0.2; for (const z of [-7, 0, 6]) { const s = add(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-LW * 0.47, 0), new THREE.Vector2(LW * 0.47, 0), new THREE.Vector2(LW * 0.25, 30), new THREE.Vector2(-LW * 0.25, 30)])), z < 0 ? 0.15 : 0.04); s.position.z = z; } beam.visible = false; w.set.add(beam);
    // it burns from the beginning, at nothing, so that no material has to be made again when it is needed
    const spot = new THREE.SpotLight('#ffe2a0', 0, 0, Math.atan(LW * 0.5 / 32), 0.25, 0); w.set.add(spot, spot.target);
    // rings in the colour of everybody's shoes
    const ringG = new THREE.RingGeometry(0.62, 0.86, 26).rotateX(-Math.PI / 2), rings = new THREE.InstancedMesh(ringG, new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide }), n), c = new THREE.Color(); g.players.forEach((p, i) => rings.setColorAt(i, c.set(p.c))); rings.frustumCulled = false; w.set.add(rings);
    const star: number[] = []; for (let i = 0; i < 32; i++) { const a = (i / 32) * 6.283, q = i % 2 ? 1.34 : 1.06; star.push(Math.cos(a) * q, Math.sin(a) * q); } const ss = new THREE.Shape(); for (let i = 0; i < 32; i++) ss.lineTo(star[i * 2]!, star[i * 2 + 1]!); const crownRing = new THREE.Mesh(new THREE.ShapeGeometry(ss).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd34d' })); w.set.add(crownRing);
    const slots = Array.from({ length: Math.min(n, 21) }, () => { const o = new THREE.Group(); w.set.add(o); return o; }); w.film(...slots, feet[0]!.f.g, feet[1]!.f.g, sock.f.g);
    // the judges come along on a roller skate
    const cart = new THREE.Group(); { const b = slab(3.6, 0.3, 2.2, '#3f8f7d'); b.position.y = 0.75; cart.add(b); for (const x of [-1.2, 1.2]) for (const z of [-0.8, 0.8]) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), paint('#d8392f')); q.position.set(x, 0.42, z); cart.add(q); } w.set.add(cart); }
    const judges = ([[REGINALD, '#24305e'], [DOT, '#f56fae']] as const).map(([d, q]) => { const u = w.extra(d, q); u.scale = 1; u.mood = 'sit'; return u; });
    let heap: THREE.Group | null = null; if (g.edition === 'wash') { heap = new THREE.Group(); const cols = ['#c9412f', '#fff0d0', '#4d86c9', '#f07db0', '#2f7d6b']; for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), paint(cols[i % 5]!)); m.scale.set(LW * r.range(0.16, 0.26), r.range(0.35, 0.7), r.range(0.9, 1.6)); m.position.set(r.range(-0.3, 0.3) * LW, r.range(0.3, 1.5), (i / 25 - 0.5) * 17); m.rotation.set(r.range(-0.3, 0.3), r.range(0, 3), r.range(-0.3, 0.3)); m.castShadow = true; heap.add(m); } w.set.add(heap); }
    const zed = new THREE.Group(); zed.visible = false; w.set.add(zed); if (g.edition === 'sleep') { const c = document.createElement('canvas'); c.width = c.height = 128; letter(c.getContext('2d')!, 'Z', 64, 68, 110, 116, { colour: '#fff', font: FONT.hand }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false })); m.renderOrder = 29; zed.add(m); } }
    const bed = bedside(); bed.g.position.set(0, 0, BED); bed.g.visible = false; w.set.add(bed.g);
    w.light('dusk', { sky: '#5a2f3a', spread: 20 }); w.cam.far = 330; const hemi = w.scene.children.find(o => o instanceof THREE.HemisphereLight) as THREE.HemisphereLight;
    S = { L, LW, SC, feet, sock, shade, wide, hall: H, lanes, counts, bed, judges, cart, beam, rings, crownRing, slots, heap, hemi, spot, zed };
    // the first picture: tiny, at the bottom of an enormous door
    w.look({ x: -half * 0.35, y: 1.6, z: end + 15, lx: 2, ly: 15, lz: end, fov: 52 }, 0);
  },

  async play(g) {
    const w = g.world, r = g.rng, n = g.players.length, { L, LW, SC, feet, sock, counts, hall: H } = S, A = feet[0]!, B = feet[1]!, { gaps, sock: SOCK } = plan(g), DOOR = course(g), tap = g.edition === 'tap', sleep = g.edition === 'sleep', wash = g.edition === 'wash';
    const laneX = (i: number) => (i - (L - 1) / 2) * LW, zOf = (s: number) => -s * STEP, open = Array.from({ length: L }, () => true), COST = g.tough(0.35, 0.5, 0.6), FLAT = g.tough(2.3, 2.8, 3.3), BACK = g.tough(1.4, 2, 2.4);
    const saidAt = new Map<string, number>(); let mode: 'wait' | 'track' | 'hold' | 'dark' | 'judge' | 'sprint' | 'bed' = 'wait', deadline = Infinity, lead = 0, zc = 0, cam: 'free' | 'run' | 'dark' | 'sprint' = 'free', dark = 0, wantDark = 0, lastSay = -9, mult = 1, darkAt = 0, dust = 0;
    /** the carpets in the shadow, and the one that would like to be */
    let cur: number[] = [], cand = -1, candAt = 0, wideNow = false, lit = -1, shut = -1, champ: Runner | null = null, hot = false, zs = 0, settled = false, mid = 0, landed = false, fixed = false, /** steps that are still missing before the dark, for everybody alike */ pull = 0, after = 0;
    const talk = (key: string, p?: Player, gap = 5) => { if (g.now - lastSay < gap || g.now - (saidAt.get(key) ?? -99) < 13) return; lastSay = g.now; saidAt.set(key, g.now); void g.say(key, p ? { p } : {}).catch(() => {}); };
    const tween = (secs: number, fn: (k: number) => void) => { let t = 0; return g.loop(dt => { t += slowed(g, dt); fn(clamp(t / secs)); return t >= secs; }); };

    // ---- everybody on the carpets, the leaders of the evening a few steps ahead
    const top = leaders(g), order = r.shuffle(g.players), fs: Runner[] = [], of = new Map<Player, Runner>();
    if (wash) { shut = r.int(0, L - 1); open[shut] = false; }
    const free = () => open.map((o, i) => (o ? i : -1)).filter(i => i >= 0);
    g.players.forEach((p, i) => {
      const u = w.puppet(p), l = free(), k = order.indexOf(p), lane = l[k % l.length]!, a = top.indexOf(p), d = p.look ?? p.d;
      const pan = new THREE.Group(); { const c = dice.aside(() => pic(d ?? GOOSE, 220)), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(u.w * 1.3 * SC, u.h * 1.75 * SC).translate(0, u.h * 0.875 * SC, 0).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95 })); m.receiveShadow = true; pan.add(m); for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.CircleGeometry(0.3 * SC, 14).scale(1, 0.8, 1).rotateX(-Math.PI / 2), paint(p.c)); q.position.set(s * 0.36 * SC, 0.01, 0.2 * SC); pan.add(q); } }
      const f: Runner = { p, u, i, s: WIN * 0.35 + (a >= 0 ? 3 - a : 0) + (((k / l.length) | 0) % 5) * 0.55 + r.range(0, 0.4), lane, debt: 0, pace: 1 + (p.body.stride - 1) * 0.16, x: laneX(lane), y: 0, dx: 0, home: r.range(-0.22, 0.22) * LW, hop: 0, buf: -1, tapAt: -9999, dashAt: -9, from: lane, flat: 0, pan, wrap: new THREE.Group(), slot: -1, stuck: null, fall: null, tum: 0, taps: 0, tapped: -9, flats: 0, how: 0, why: '', how_slot: -1, calm: 0, think: r.range(0.5, 2), lean: 0, leanT: 0, to: -1, nerve: r.range(0.6, 3.6), style: r.next(), lit: false, goal: 0, wake: 0, gone: false, leaving: false, place: '' };
      u.scale = SC; u.flashColour.set('#160f33'); u.place(f.x, 0.14, zOf(f.s)); fs.push(f); of.set(p, f);
    });
    const here = () => fs.filter(f => !f.gone && !f.leaving), front = () => here().reduce((a, b) => (b.s > a.s ? b : a)), heads = () => { const c = Array.from({ length: L }, () => 0); for (const f of here()) c[f.lane]!++; return c; };
    lead = front().s; zc = zs = zOf(lead - WIN / 2);

    // ---------------------------------------------------------------- whose carpet is it
    /** the fullest carpet, or the fullest two side by side. If it is a draw the one with the front runner */
    const fullest = (width: number, not = -1): number => { const c = heads(), l = front().lane; let best = -1, v = -1; for (let i = 0; i + width <= L; i++) { let q = 0, ok = false; for (let k = i; k < i + width; k++) { q += c[k]!; if (open[k] && k !== not) ok = true; if (k === l) q += 0.5; } if (!ok || (width === 1 && (!open[i] || i === not))) continue; if (i === cur[0]) q += 0.1; if (q > v) { v = q; best = i; } } return best; };
    /** there is room for one in the light. It begins on the emptiest carpet that has anybody on it, and if that is a draw with the one who is the furthest behind, so that somebody in front has to come to the others. As long as there is one person in it, or nobody, it stays. As soon as there are two it runs away: to an empty carpet if there is one, and the first to jump after it has it alone. Only at the very end it stays where it is, and then everybody who is quick enough shares it and there is a race */
    const emptiest = (): number => { const c = heads(), l = free(); if (lit >= 0 && open[lit] && (c[lit]! < 2 || l.every(i => c[i]! >= c[lit]!))) return lit; let best = -1, v = 1e9; for (const i of l) if (c[i] || lit >= 0) { const nap = snooze && of.get(snooze)!.lane === i ? 5e5 : 0, q = c[i]! * 1000 + (c[i] ? Math.max(...here().filter(f => f.lane === i).map(f => f.s)) : -Math.abs(i - lit)) + nap; if (q < v) { v = q; best = i; } } return best; };
    /** somebody who plays alone and has not touched anything all evening. The light does not come to the bedside */
    const solo = g.people.length === 1 ? g.people[0]! : null; let snooze: Player | null = null;

    // ---------------------------------------------------------------- phones
    const pad = (p: Player) => { const f = of.get(p)!; return { k: 'custom' as const, kind: 'foot', cols: CARPETS.slice(0, L).map(c => c[1]), lane: f.lane, n: heads(), sh: [] as number[], off: open.map((o, i) => (o ? -1 : i)).filter(i => i >= 0), je: [] as [number, number][], hot: false, flat: false, lit: -1, run: false, place: '', word: 'Pick a carpet!' }; };
    g.pads(pad);
    let sent = '', sentAt = 0, placeAt = 0;
    const news = (force = false) => {
      const u = { n: heads(), sh: mode === 'track' || mode === 'hold' ? cur : [], off: open.map((o, i) => (o ? -1 : i)).filter(i => i >= 0), je: jellies.map(j => [j.lane, j.side] as [number, number]), hot, lit: mode === 'dark' || mode === 'judge' ? lit : -1 }, k = JSON.stringify(u);
      if (k !== sent && (force || g.now - sentAt > 0.34)) { sent = k; sentAt = g.now; g.share(u); }
      if (g.now - placeAt > 1.1 && mode === 'track') { placeAt = g.now; const l = here().sort((a, b) => b.s - a.s); l.forEach((f, i) => { const q = `You are ${ordinal(i + 1)}`; if (q !== f.place) { f.place = q; g.up(f.p, { place: q }); } }); if (n > 12) l.forEach((f, i) => { if (i < 3) w.tag(f.u, f.p.name, { c: f.p.c, size: 0.95 }); else if (g.now - began > 9) w.untag(f.u); }); }
    };
    /** somebody goes to another carpet, by their own thumb or not */
    const move = (f: Runner, to: number, own: boolean) => {
      if (to === f.lane || !open[to] || f.gone || f.leaving) return; f.from = f.lane; f.lane = to; f.dx = 0; f.debt = Math.min(1.5, f.debt + (own ? COST : 0)); f.calm = 0; if (own) f.dashAt = g.now; if (f.p.pad) (f.p.pad as Record<string, unknown>).lane = to;
      if (f.flat <= 0) { f.hop = 0.26; f.u.punch(0.22); g.play('jump', { vol: n > 12 ? 0.1 : 0.22, pan: f.x / 14, rate: 1.3 }); } else g.play('paper', { vol: 0.3, pan: f.x / 14 }); f.u.face = laneX(to) > f.x ? 1 : -1; if (!own) g.up(f.p, { lane: to, push: true });
    };
    g.onInput = (p, i) => {
      const f = of.get(p), to = i.i; if (!f || typeof to !== 'number' || !Number.isInteger(to) || to < 0 || to >= L) return; const t = i.t ?? g.now * 1000; if (t < f.tapAt) return; f.tapAt = t;
      if (mode === 'bed') { f.u.punch(0.35); return; }
      // the last few steps belong to the thumb as well: a push each, but only eight of them, so that a slow thumb loses next to nothing
      if (mode === 'sprint') { f.u.punch(f.flat > 0 ? 0 : 0.2); if (f.taps < 8 && g.now - f.tapped > 0.13) { f.taps++; f.tapped = g.now; if (f.flat > 0) { f.flat -= 0.05; f.wrap.scale.set(1.12, 1, 1.12); } else f.s += 0.07; } return; }
      if (!open[to]) { g.up(p, { lane: f.lane, push: true }); return; }
      if (to === f.lane) { f.buf = -1; if (mode === 'wait') f.hop = 0.26; return; }
      // what counts is when the thumb came down, not when we heard of it
      if ((mode === 'hold' || mode === 'judge') && t > deadline * 1000) { f.buf = to; return; }
      move(f, to, true);
    };
    const late = () => { for (const f of here()) if (f.buf >= 0) { const to = f.buf; f.buf = -1; move(f, to, true); } };

    // ---------------------------------------------------------------- robots: some run at once, some wait, one follows the leader. Each leans first
    g.botPlay = (p, dt, send) => {
      const f = of.get(p), b = p.bot!; if (!f || p.pad?.k !== 'custom') return false; if (mode === 'sprint') { if ((f.think -= dt) < 0) { f.think = r.range(0.16, 0.5) / (0.6 + b.speed); send({ i: f.lane, t: g.now * 1000 }); } return true; } if (mode !== 'track' && mode !== 'dark') return true;
      if (f.leanT > 0) { f.leanT -= dt; if (f.leanT <= 0) { f.lean = 0; if (f.to >= 0 && open[f.to]) send({ i: f.to, t: g.now * 1000 }); f.think = r.range(0.35, 1.1) / (0.5 + b.speed); } return true; }
      f.think -= dt; if (f.think > 0) return true; f.think = r.range(0.12, 0.4); const left = deadline - g.now, c = heads(), l = free(), go = (to: number) => { if (to === f.lane) return; f.to = to; f.leanT = mode === 'dark' ? 0.22 : 0.42; f.lean = Math.sign(to - f.lane); };
      const low = () => l.filter(i => i !== f.lane).sort((a, q) => c[a]! - c[q]!)[0] ?? f.lane;
      if (mode === 'dark') { if (f.lane !== lit) { if (r.chance((0.3 + b.skill * 0.45 + (fixed ? 0.15 : 0)) * (solo ? g.tough(0.5, 0.85, 1.05) : 1))) go(r.chance(0.8) ? lit : low()); } else if (!fixed && c[lit]! > 1 && here().some(q => q.lane === lit && q.s > f.s) && r.chance(left < 1.6 ? 0.3 : 0.14)) go(low()); return true; }
      const bad = cur.includes(f.lane);
      if (bad && left < (sleep ? 9 : f.nerve + 0.5)) { f.nerve = r.range(0.5, 3.4); go(f.style < 0.14 && front().lane !== f.lane ? front().lane : r.chance(0.35 + b.skill * 0.5) ? low() : r.pick(l)); }
      else if (!bad && r.chance(0.025)) go(r.pick(l)); return true;
    };

    // ---------------------------------------------------------------- flat as a letter
    const shame = (f: Runner, how: number, why: string) => { if (how >= f.how) { f.how = how; f.why = why; f.how_slot = f.slot; } g.moment(f.p, how); };
    const flatten = (f: Runner, secs: number, rig: Rig, o: { many: number; stick?: boolean; sock?: boolean; last?: boolean; slip?: boolean }) => {
      f.flat = g.kind(f.p, secs, secs * 0.72); f.tum = 0; f.hop = 0; f.flats++; f.s -= BACK * (2 - f.p.body.heft) * (o.last ? 0 : 1); f.u.scale = 0.01; f.stuck = null; f.fall = null;
      f.slot = n <= 21 ? f.i : S.slots.findIndex((_, i) => !fs.some(q => q !== f && q.flat > 0 && q.slot === i)); if (!S.slots.includes(f.wrap)) f.wrap.removeFromParent(); if (f.slot >= 0) { f.wrap = S.slots[f.slot]!; f.wrap.clear(); } else w.set.add(f.wrap = new THREE.Group()); f.wrap.add(f.pan); f.wrap.visible = true; f.wrap.scale.set(1.35, 1, 1.35);
      if (o.stick) f.stuck = { foot: rig, x: clamp((f.x - rig.x) / rig.sx, -rig.f.w * 0.26, rig.f.w * 0.26), z: r.range(-0.42, 0) * LEN, t: 0 };
      const quick = g.now - f.dashAt < 1.6; shame(f, 1 + f.flats * 0.5 + Math.min(o.many, 9) * 0.12 + (o.stick ? 1.6 : 0) + (o.sock ? 0.8 : 0) + (quick ? 1.4 : 0) + (o.slip ? 1.2 : 0) + (o.last ? 0.4 : 0),
        o.stick ? 'Left on the sole of an enormous foot' : o.slip ? 'Flattened by a foot that slipped on jelly' : quick ? 'Ran out of the shadow and took it along' : o.sock ? 'Flattened by a sock with a hole in it' : f.flats > 2 ? `Flattened ${['', '', 'twice', 'three', 'four', 'five', 'six', 'seven'][f.flats] ?? 'many'} times and still quite cheerful` : o.many > 3 ? `One of ${o.many} pancakes in a very neat row` : 'Can now be sent by post');
      g.fx(f.p, { m: o.sock ? 'WOOLLY SPLAT!' : 'SPLAT!', sub: o.stick ? 'You are stuck to the sole' : 'You are a pancake', f: f.p.c, v: [140, 40, 60], s: 'hurt', ms: 1100 }); g.up(f.p, { flat: true });
    };
    const rise = (f: Runner) => { f.flat = 0; f.stuck = null; f.fall = null; f.wrap.visible = false; f.u.scale = SC; f.u.punch(0.7); g.play('pop', { vol: n > 12 ? 0.18 : 0.35, pan: f.x / 14 }); g.up(f.p, { flat: false }); };
    /** the ground jumps, and dust comes out on both sides */
    const boom = (rig: Rig, wide: number, tier: 2 | 3) => {
      g.play('stamp', { vol: 1, rate: 0.55 }); g.play('crash', { vol: 0.7, rate: 0.6 }); g.play('thud', { rate: 0.5, vol: 1 }); g.play('splat', { delay: 0.05, vol: 0.8 }); w.shake(tier === 3 ? 0.9 : 0.55); w.hitstop(0.1); w.punch(0.7);
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) w.bits.burst('puff', rig.x + s * wide * 0.5, 0.4, rig.z + (i / 6 - 0.5) * LEN, 3, { colours: ['#fff3dc', '#e9cfa6', '#d9b88c'], speed: 5, up: 2.5, dx: s, spread: 0.4, size: 0.85, life: 1.1 });
      for (const f of here()) if (f.flat <= 0) { f.hop = 0.34; f.u.punch(0.3); } dust = 1; g.fx(here().map(f => f.p), { v: [50] });
    };
    const stampOn = (lanes: number[], rig: Rig, o: { sock?: boolean; slip?: boolean } = {}) => {
      const hit = here().filter(f => lanes.includes(f.lane)), rest = here().filter(f => !hit.includes(f) && f.flat <= 0), sticky = hit.length && !tap ? r.shuffle(hit).slice(0, Math.min(3, Math.ceil(hit.length / 3))).filter(() => r.chance(hit.length > 2 ? 0.85 : 0.4)) : [];
      boom(rig, LW * lanes.length, 2); for (const f of hit) flatten(f, FLAT, rig, { many: hit.length, stick: sticky.includes(f), ...o }); for (const f of rest) { f.calm++; if (hit.length) g.fx(f.p, { v: [20], ms: 500 }); }
      const seen = hit.filter(f => !g.extra(f.p)); g.later(0.8, () => { if (sticky.length) { const q = sticky.find(f => !g.extra(f.p)); if (q) talk('foot.sole', q.p, 3.5); } else if (hit.length > 3) talk('foot.many'); else if (rest.length === 1 && rest[0]!.calm > 1 && !g.extra(rest[0]!.p)) talk('foot.calm', rest[0]!.p); else if (seen.length) talk('foot.one', g.leastSeen(seen.map(f => f.p))); });
      if (hit.length) { g.play('gasp', { vol: 0.5 }); g.later(0.6, () => g.play('laugh', { vol: 0.55 })); if (n > 12) for (const f of seen.slice(0, 5)) w.tag(f.u, f.p.name, { c: f.p.c, secs: 1.7, size: 0.85 }); }
      const alone = rest.filter(f => f.calm > 1); if (rest.length === 1 && alone.length && hit.length > 1) w.tag(alone[0]!.u, 'Never moved', { c: alone[0]!.p.c, secs: 1.8, size: 1.15 });
      return sticky;
    };

    // ---------------------------------------------------------------- tonight's traps
    interface Jelly { lane: number; side: number; o: THREE.Object3D; wob: THREE.Object3D; arrow: THREE.Group; ride: Puppet | null; y: number; life: number; z: number }
    const jellies: Jelly[] = [], acts: ((dt: number) => boolean)[] = []; let began = Infinity;
    const roomFor = (n0: Nasty): boolean => {
      const lane = fullest(1), label = (u?: Puppet) => blame(g, n0, u, 3.6);
      if (n0.what === 'jelly') {
        if (jellies.length) return false; const l = free(), side = lane === l[0] || !open[lane - 1] ? 1 : lane === l[l.length - 1] || !open[lane + 1] ? -1 : r.chance(0.5) ? 1 : -1; if (!open[lane + side]) return true;
        const o = trapJelly(n0.by?.name ?? 'mistake'); o.scale.setScalar(1.55); w.set.add(o); const arrow = new THREE.Group(), sh = new THREE.Shape([[-1.5, -0.45], [0.3, -0.45], [0.3, -1.1], [1.7, 0], [0.3, 1.1], [0.3, 0.45], [-1.5, 0.45]].map(q => new THREE.Vector2(q[0]!, q[1]!))); for (const [k, c] of [[1.22, '#fffaf0'], [1, '#ff5f86']] as const) { const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true })); m.scale.setScalar(k); m.renderOrder = k > 1 ? 20 : 21; arrow.add(m); } arrow.scale.setScalar(1.15); arrow.rotation.z = side < 0 ? Math.PI : 0; w.set.add(arrow);
        const j: Jelly = { lane, side, o, wob: o.getObjectByName('wob') ?? o, arrow, ride: n0.by ? rider(g, n0.by, 0.8) : null, y: 14, life: 2, z: zs + 1 }; jellies.push(j); if (j.ride) label(j.ride); g.play('whistle', { vol: 0.4 }); return true;
      }
      if (n0.what === 'goose') {
        const u = w.extra(GOOSE, '#ff7f1f'), ride = n0.by ? rider(g, n0.by, 0.7) : null, stay = clamp(deadline - g.now - 1.6, 1.4, 3.6); let t = 0; const nip = new Map<Runner, number>(); u.scale = 1.7 * SC; u.mood = 'flail'; u.place(laneX(lane) - 18, 9, zs + 2); if (ride) ride.place(laneX(lane) - 18, 12, zs + 2); label(ride ?? u); g.play('horn', { rate: 1.6 }); g.play('horn', { rate: 2, delay: 0.4 });
        acts.push(dt => { t += dt; const out = t > 1.2 + stay, x = laneX(lane), z = zs + Math.sin((t - 1.2) * 2.6) * WIN * STEP * 0.42, k = smooth(t / 1.1); u.place(out ? x + (t - 1.2 - stay) * 16 : lerp(x - 18, x, k), out ? (t - 1.2 - stay) * 14 : Math.max(0.14, (1 - k) * 9), t < 1.2 ? zs + 2 : z); u.mood = t < 1.1 || out ? 'flail' : 'run'; u.vx = 6; u.vz = 5; u.face = Math.cos(t * 2.6) > 0 ? 1 : -1; if (ride) ride.place(u.x, u.y + u.tall * 0.72, u.z + 0.1);
          if (t > 1.15 && !out && mode === 'track') for (const f of here()) if (f.lane === lane && f.flat <= 0 && f.tum <= 0 && Math.abs(zOf(f.s) - u.z) < 1.7 && (nip.get(f) ?? -9) < t - 1) { nip.set(f, t); const l = [lane - 1, lane + 1].filter(i => open[i]); if (!l.length) continue; move(f, r.pick(l), false); f.debt += 0.5; f.u.jolt(0.4); g.play('squeak', { pan: f.x / 14 }); w.bits.burst('feather', f.x, 1.5, zOf(f.s) + 0.4, 5, { colours: ['#ffffff'], speed: 3, up: 3 }); g.fx(f.p, { m: 'HONK!', sub: 'You have been nipped', v: [40, 30, 40], s: 'pop', ms: 900 }); if (n <= 12) w.tag(f.u, 'Ow!', { c: f.p.c, secs: 0.8 }); }
          if (t > 2.4 + stay) { w.removePuppet(u); if (ride) w.removePuppet(ride); return true; } return false; }); return true;
      }
      const at = r.chance(0.6) ? front().lane : lane, u = w.extra(PIANO, '#c0392b'), ride = n0.by ? rider(g, n0.by, 0.75) : null, hit = new Set<Runner>(); let t = 0, note = 0; u.scale = LW * 0.42; u.mood = 'sit'; u.place(laneX(at), 0.14, zs - WIN * STEP * 0.5 - 8); if (ride) ride.place(u.x, u.tall * 0.86, u.z + 0.1); label(ride ?? u); g.play('creak'); g.play('creak', { delay: 0.6 });
      acts.push(dt => { t += dt; const z0 = zs - WIN * STEP * 0.5 - 8, k = Math.max(0, t - 1.5) / 1.15, z = z0 + k * k * (WIN * STEP + 28); u.place(laneX(at) + (k ? 0 : Math.sin(t * 40) * 0.1), Math.abs(Math.sin(t * 15)) * (k ? 0.5 : 0.1) + 0.14, z); u.spin = Math.sin(t * 11) * (k ? 0.14 : 0.05); if (ride) ride.place(u.x, u.y + u.tall * 0.86, z + 0.1); if (k && (note -= dt) < 0) { note = 0.07; g.sound.ladder(Math.floor((1 - (k % 1)) * 14), 0.6); w.bits.burst('note', u.x, 3, z, 2, { up: 6 }); }
        for (const f of here()) if (k && f.lane === at && !hit.has(f) && Math.abs(zOf(f.s) - z) < 1.6) { hit.add(f); if (f.flat > 0) { f.flat += 0.5; f.wrap.scale.set(1.6, 1, 1.6); g.fx(f.p, { m: 'AND A PIANO!', v: [90], ms: 900 }); } else { f.s -= 2; f.tum = 0.75; f.u.punch(-0.4); g.hit(f.u, 1); shame(f, 2 + f.flats * 0.2, 'Run over by a grand piano, indoors'); g.fx(f.p, { m: 'PLONK!', sub: 'Two steps back', v: [100, 40, 60], s: 'hurt', ms: 1000 }); } g.play('crash', { vol: 0.5 }); }
        if (k > 1) { w.removePuppet(u); if (ride) w.removePuppet(ride); return true; } return false; }); return true;
    };

    // ---------------------------------------------------------------- everything, every frame
    const O = new THREE.Object3D(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), FLIP = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI)), hemi0 = S.hemi.intensity, sun0 = w.sun.intensity, sky0 = (w.scene.background as THREE.Color).clone(), night = new THREE.Color('#0d0a1f'), seeds = fs.map(() => r.range(0, 6));
    const wideD = (L * LW + (n <= 4 ? 2 : 2.6)) / 0.93, shot = (k = 1, z = zs) => { const d = Math.max(21, wideD) * k; return { x: mid, y: 2.5 + d * Math.sin(0.4), z: z + d * Math.cos(0.4), lx: mid, ly: 2.7, lz: z, fov: 30 }; };
    let tidied = false;
    /** the replay stands so close that all of a foot is only skin. So there it comes down with its toes on the star, and whoever sticks goes along */
    const stage = (f: Runner) => {
      const m = w.moments.get(f.p), q = m?.frames.reduce((a, b) => (Math.abs(b.t - m.at) < Math.abs(a.t - m.at) ? b : a)); if (!m || !q) return; const me = q.s.find(z => z.u === f.u), rigs = [A, B, sock].map(x => x.f), hit = q.o.filter(z => rigs.some(x => x.g === z.o) && z.v && z.p.y < 3).sort((a, b) => Math.abs(a.p.x - (me?.x ?? 0)) - Math.abs(b.p.x - (me?.x ?? 0)))[0]; if (!me || !hit) return;
      const dz = me.z + 0.9 - rigs.find(x => x.g === hit.o)!.len / 2 - hit.p.z, wrap = S.slots[f.how_slot]; for (const x of m.frames) { for (const z of x.o) if (z.o === hit.o || (z.o === wrap && z.p.y > 1)) z.p.z += dz; for (const z of x.s) if (z.u === f.u && z.scale < 0.1 && z.y > 1) z.z += dz; }
    };
    const draw = () => {
      if (w.replaying && !tidied) { tidied = true; S.rings.visible = S.crownRing.visible = false; for (const c of counts) c.o.visible = false; S.beam.visible = false; const p = g.result?.worst?.p, f = p && of.get(p); if (f && f.how_slot >= 0) { const s = S.slots[f.how_slot]!; s.clear(); s.add(f.pan); } dark = 0; S.spot.intensity = 0; for (const o of w.set.children) o.visible = o !== S.bed.g && !S.slots.includes(o as THREE.Group); S.rings.visible = S.crownRing.visible = S.beam.visible = false; for (const c of counts) c.o.visible = false; if (f) stage(f); S.hemi.intensity = hemi0; w.sun.intensity = sun0; w.scene.background = sky0; for (const s of [...S.shade, S.wide]) s.visible = false; for (const q of fs) { q.u.flash = 0; if (q.gone) q.u.visible = false; } }
    };
    w.every(draw);
    g.during(real => {
      const dt = slowed(g, real); if (mode === 'bed') return; const all = here(), ld = front(); lead = ld.s; const running = mode === 'track';
      if (running) { const left = Math.max(2, darkAt - g.now), want = (DOOR - 4.5 - lead) / left / PACE; mult = damp(mult, clamp(want, lead > DOOR - 3.4 ? 0 : 0.5, 3), 1.5, dt); }
      zc = zOf(Math.min(lead, DOOR + 1) - WIN / 2); zs = damp(zs, zc, 2.2, dt);
      if (pull > 0) after = Math.max(0, pull - 4.5 * dt);
      for (const f of fs) {
        const u = f.u; if (f.gone) continue; f.hop = Math.max(0, f.hop - dt);
        if (f.leaving) { const tx = H.hole.x + 0.4, dx = tx - f.x, dz = H.hole.z - u.z, d = Math.hypot(dx, dz); if ((f.wake -= dt) > 0) { u.mood = 'idle'; continue; } const v = 15 * dt; if (d < 0.8) { f.gone = true; u.visible = false; w.untag(u); g.play('pop', { vol: 0.4 }); continue; } f.x += (dx / d) * Math.min(v, d); u.z += (dz / d) * Math.min(v, d); u.x = f.x; u.vx = 6; u.vz = 3; u.face = 1; u.mood = 'run'; u.y = 0.1; continue; }
        // ---- along
        if (running && f.flat <= 0 && f.tum <= 0) f.s += PACE * mult * f.pace * dt * (hot && !sleep ? 1.1 : 1);
        if (pull > 0) f.s += Math.min(pull, 4.5 * dt);
        // paid out of their own running, so nobody ever goes backwards, not even a room that presses all the time
        if (f.debt > 0) { const q = Math.min(f.debt, 0.72 * PACE * (running ? mult : 1.4) * dt); f.debt -= q; f.s -= q; }
        // every moment in the light is a step towards the door, so whoever keeps finding it is ahead in the race
        if (mode === 'dark' && f.lane === lit && f.flat <= 0) f.s = Math.max(f.s, Math.min(DOOR - 3, f.s + 1.1 * dt));
        if (mode === 'sprint' && f.flat <= 0) { f.s += (f.lit ? 3 + clamp((ld.s - f.s) * 0.3, 0, 1.1) : 2.15 + clamp((ld.s - f.s - 1) * 0.2, 0, 0.7)) * (f.p === snooze ? 0.5 : 1) * f.pace * dt; }
        else if (mode !== 'sprint') f.s = Math.max(f.s, lead - (mode === 'dark' || mode === 'judge' ? 6.5 : WIN - 1.9) + (f.i % 5) * 0.12);
        // ---- across: nobody stands behind anybody
        const race = mode === 'sprint', m = Math.max(0.2, LW / 2 - 0.72 * SC) + (race ? LW * 0.3 : 0), deep = race ? 7 : 1.9; let push = (f.home - f.dx) * 0.8; for (const q of all) if (q !== f && q.lane === f.lane) { const dz = Math.abs(q.s - f.s) * STEP, ox = 1.45 * SC - Math.abs(q.dx - f.dx); if (dz < deep && ox > 0) push += (f.dx > q.dx || (f.dx === q.dx && f.i > q.i) ? 1 : -1) * ox * 5 * (1 - dz / deep); } f.dx = clamp(f.dx + clamp(push, -6, 6) * dt, -m, m);
        const x0 = f.x; f.x = race && f.lit ? damp(f.x, f.goal, 2.6, dt) : damp(f.x, laneX(f.lane) + f.dx, f.flat > 0 ? 7 : 12, dt); const vx = dt > 0 ? (f.x - x0) / dt : 0, z = zOf(f.s);
        // ---- flat, on the sole, or on their own feet
        if (f.flat > 0) {
          const o = f.wrap; o.scale.x = o.scale.z = damp(o.scale.x, 1, 5, dt); if (!(mode === 'judge')) f.flat -= dt;
          if (f.stuck) { const q = f.stuck.foot, G = q.f.g; f.flat = Math.max(f.flat, 1.7); G.updateMatrixWorld(); V.set(f.stuck.x, -0.12, f.stuck.z).applyMatrix4(G.matrixWorld); o.position.copy(V); o.quaternion.copy(G.quaternion).multiply(FLIP); u.x = V.x; u.y = V.y; u.z = V.z; }
          else if (f.fall) { const q = f.fall; q.t += dt / 1.15; const k = smooth(q.t), sw = Math.sin(q.t * 11 + f.i) * (1 - k); o.position.set(lerp(q.x, f.x, k) + sw * 1.6, lerp(q.y, 0.2, q.t < 1 ? q.t : 1), lerp(q.z, z, k)); o.rotation.set(0.5 * (1 - k), sw * 0.5, sw * 0.7); if (q.t >= 1) { f.fall = null; g.play('paper', { vol: 0.5 }); f.flat = Math.max(f.flat, 0.55); } u.x = o.position.x; u.y = o.position.y; u.z = o.position.z; }
          else { const up = clamp(1 - f.flat / 0.42); o.position.set(f.x, 0.2 + f.i * 0.004, z); o.rotation.set(smooth(up) * 1.5, 0, Math.abs(vx) > 1 ? Math.sin(g.now * 30) * 0.08 : 0); u.x = f.x; u.y = 0.14; u.z = z; }
          u.mood = 'dizzy'; if (f.flat <= 0) rise(f);
        } else {
          let y = 0.14 + (f.hop > 0 ? Math.sin((f.hop / 0.34) * Math.PI) * 0.8 : 0); if (f.tum > 0) { f.tum -= dt; y += Math.sin(clamp(f.tum / 0.75) * Math.PI) * 2; u.spin = (f.tum / 0.75) * 6.283; if (f.tum <= 0) u.spin = 0; }
          if (S.heap && shut >= 0) y += 2.3 * smooth(1 - Math.abs(f.x - S.heap.position.x) / (LW * 0.6)); u.x = f.x; u.y = y; u.z = z; const goes = running || mode === 'sprint'; u.vx = vx; u.vz = goes ? -3.4 : 0; const danger = (mode === 'track' || mode === 'hold') && cur.includes(f.lane);
          u.mood = f.tum > 0 ? 'flail' : mode === 'sprint' ? 'run' : mode === 'hold' ? (danger ? 'flail' : 'brace') : mode === 'judge' ? (f.lane === lit ? 'brace' : 'flail') : goes ? 'run' : mode === 'wait' ? (began === Infinity && A.y < HOV - 1 ? 'flail' : 'idle') : Math.abs(vx) > 1 ? 'run' : 'brace'; if (f.lean) u.jolt(f.lean * dt * 5);
          const shadeK = mode === 'dark' || mode === 'judge' || (dark > 0.05 && mode === 'sprint') ? (f.lane === lit || mode === 'sprint' ? 0 : 0.2 * dark) : danger ? 0.26 : 0; u.flashColour.set(dark > 0.3 ? '#2b2a66' : '#160f33'); u.flash = damp(u.flash, shadeK, 14, dt);
        }
      }
      pull = after;
      // ---- rings on the floor
      for (const f of fs) { const on = !f.gone && !f.leaving && !f.stuck && !f.fall; O.position.set(f.x, 0.165, zOf(f.s) + 0.1); O.scale.setScalar(on ? SC * (f.flat > 0 ? 1.15 : 1) : 0); O.updateMatrix(); S.rings.setMatrixAt(f.i, O.matrix); } S.rings.instanceMatrix.needsUpdate = true; S.crownRing.position.set(ld.x, 0.155, zOf(ld.s) + 0.1); S.crownRing.scale.setScalar(ld.flat > 0 || mode === 'sprint' ? 0 : SC); S.crownRing.rotation.y += dt;
      // ---- the shadow: it moves only when another carpet has been fuller for a quarter of a second
      if (mode === 'track' && !wideNow) { const q = fullest(1); if (q !== cur[0]) { if (q !== cand) { cand = q; candAt = g.now; } else if (g.now - candAt > 0.25) { cur = tap ? [q, fullest(1, q)] : [q]; if (began < g.now) g.play('whoosh', { vol: 0.3, rate: 0.7, pan: laneX(q) / 14 }); } } else { cand = q; if (tap) cur = [q, fullest(1, q)]; } }
      else if (mode === 'track') { const q = fullest(2); if (q !== cur[0]) { if (q !== cand) { cand = q; candAt = g.now; } else if (g.now - candAt > 0.25) cur = [q, q + 1]; } else cand = q; }
      // the last taps may still be on their way: while the picture holds, shadow and light follow them at once
      if (mode === 'hold' && !settled) { const q = fullest(wideNow ? 2 : 1); cur = wideNow ? [q, q + 1] : tap ? [q, fullest(1, q)] : [q]; }
      if (mode === 'dark' && !fixed) { const q = emptiest(); if (q !== lit) { if (q !== cand) { cand = q; candAt = g.now; } else if (g.now - candAt > g.tough(0.4, 0.28, 0.2)) { lit = q; g.play('ding', { vol: 0.5, rate: 0.8 + q * 0.12 }); g.play('gasp', { vol: 0.2 }); } } else cand = q; }
      S.beam.visible = dark > 0.3 && lit >= 0 && mode !== 'sprint'; if (S.beam.visible) S.beam.position.set(damp(S.beam.position.x, laneX(lit), 16, dt), 0, zs - 4); S.spot.intensity = S.beam.visible ? 3.4 * dark : 0; S.spot.position.set(S.beam.position.x, 26, zs + 20); S.spot.target.position.set(S.beam.position.x, 0, zs - 0.5); S.spot.target.updateMatrixWorld();
      const showing = (mode === 'track' || mode === 'hold') && cur.length > 0; S.wide.visible = showing && wideNow; S.shade.forEach((o, i) => { o.visible = showing && !wideNow && (i === 0 || tap) && cur[i] !== undefined && cur[i]! >= 0; if (o.visible) { o.position.set(damp(o.position.x, laneX(cur[i]!), 13, dt), i * 0.004, zs); const near = 1 + clamp((A.y - 1) / HOV) * 0.05; o.scale.set(near, 1, 1); } }); if (S.wide.visible) S.wide.position.set(damp(S.wide.position.x, (laneX(cur[0]!) + laneX(cur[0]! + 1)) / 2, 11, dt), 0, zs);
      // ---- feet
      if (A.free && showing && !wideNow) A.tx = laneX(cur[0]!); if (sock.free && showing && wideNow) sock.tx = (laneX(cur[0]!) + laneX(cur[0]! + 1)) / 2; if (tap && showing && B.free) B.tx = laneX(cur[1] ?? 0);
      for (const q of [A, B, sock]) { if (q.free) { q.x = damp(q.x, q.tx, 6, dt); q.y = damp(q.y, q.ty + (q.ty < 20 ? Math.sin(g.now * 2.1) * 0.22 : 0), q.k, dt); q.z = damp(q.z, zs, 9, dt); q.tilt = damp(q.tilt, q.ty < 20 ? -0.05 + Math.sin(g.now * 1.3) * 0.03 : 0, 5, dt); q.roll = damp(q.roll, 0, 5, dt); } const G = q.f.g; G.visible = q.y < GONE - 3; G.position.set(q.x, q.y, q.z); G.rotation.set(q.tilt, 0, q.roll); G.scale.set(q.sx, 1, 1); q.f.toes.forEach((t, i) => { const m = i - (q.f.toes.length - 1) / 2; t.rotation.y = damp(t.rotation.y, m * 0.16 * q.spread * (q === B ? -1 : 1), 10, dt); t.rotation.x = -Math.abs(Math.sin(g.now * 3 + i * 0.7)) * 0.16 - q.spread * 0.3; }); }
      // ---- numbers of heads
      const c = heads(); counts.forEach((q, i) => { const hold = mode === 'hold' || mode === 'judge', d2 = mode === 'dark' || mode === 'judge', bad = d2 ? i === lit : cur.includes(i); q.show(c[i]!, d2 ? (bad ? 2 : 0) : bad ? 1 : 0); q.o.visible = open[i]! && !landed && (mode === 'track' || hold || mode === 'dark'); q.size = damp(q.size, (hold ? (bad ? 1.85 : 1.3) : 0.82) * (L === 3 ? 1.1 : 0.95), 13, dt); q.o.scale.setScalar(q.size); q.o.position.set(laneX(i) * (1 - Math.max(0, q.size - 1.1) * 0.13), 0.98 + q.size * 0.62, zs + (WIN * STEP) / 2 + 0.7); });
      for (const j of jellies) { j.y = Math.max(0.14, j.y - 26 * dt); j.z = zs + 1.4; const wb = 1 + Math.sin(g.now * 8) * 0.05; j.o.position.set(laneX(j.lane), j.y, j.z); j.wob.scale.set(1 / wb, wb, 1 / wb); j.arrow.position.set(laneX(j.lane) + j.side * (LW * 0.5 + Math.sin(g.now * 6) * 0.35), 1.9, j.z + 1.6); if (j.ride) j.ride.place(laneX(j.lane), j.y + 2.4, j.z + 0.1); }
      for (let i = acts.length - 1; i >= 0; i--) if (acts[i]!(dt)) acts.splice(i, 1);
      if (S.heap && shut >= 0) S.heap.position.set(damp(S.heap.position.x, laneX(shut), 4, dt), S.heap.position.y, zs - 1);
      // ---- light, lamp, judges
      dust = Math.max(0, dust - dt); H.lamp.rotation.z = Math.sin(g.now * 2.2) * (0.02 + dust * 0.12); if (dark !== wantDark || dark > 0) { dark = damp(dark, wantDark, 7, dt); if (Math.abs(dark - wantDark) < 0.004) dark = wantDark; S.hemi.intensity = lerp(hemi0, 0.62, dark); w.sun.intensity = lerp(sun0, 0.3, dark); (w.scene.background as THREE.Color).lerpColors(sky0, night, dark); H.beams.forEach((b, i) => ((b.material as THREE.MeshBasicMaterial).opacity = (i % 2 ? 0.2 : 0.1) * (1 - dark))); }
      const jx = H.half - 4.3, jz = zs - 4.6; S.cart.position.set(jx, 0, jz); S.judges.forEach((u, i) => { u.x = jx + (i - 0.5) * 1.6; u.y = 1.05; u.z = jz + 0.2; u.face = -1; u.mood = mode === 'hold' ? 'brace' : 'sit'; });
      if (cam === 'run') w.chase(shot(), 3.2); else if (cam === 'dark') w.chase(shot(0.98), 2.4);
      if (began < g.now) news();
    });
    // where everybody has a phone of their own the picture stays with them, wide enough to show the carpets next to theirs
    const mine = () => { w.own = (u, s) => ({ x: clamp(u.x, -LW, LW) * 0.75, lx: clamp(u.x, -LW, LW) * 0.75, y: s.y * 0.92, z: zs + (s.z - zs) * 0.91, ly: s.ly - 0.25 }); };

    // ================================================================ curtain up
    g.later(4.3, () => g.hud.prompt('Get out of the shadow!', undefined, true)); g.play('wind', { vol: 0.4 }); w.tagAll(g.players);
    for (const [t, v] of [[0.5, 0.3], [1.35, 0.55]] as const) g.later(t, () => { g.play('thud', { rate: 0.45, vol: v }); g.play('stamp', { rate: 0.4, vol: v }); w.shake(v * 0.5); dust = v; for (const f of fs) { f.hop = 0.3; f.u.punch(-0.2 * v); } });
    await g.wait(0.6); { const q = shot(1.12); w.look({ ...q, y: 4.6, ly: 5.1 }, 1.8); } await g.wait(1.75);
    // he comes in. One step right behind everybody, all of it, toes to pyjamas: nobody has to be told what this is about
    A.free = false; A.x = A.tx = laneX(cur[0] = fullest(1)); A.z = zs - LEN * 0.5 - 5.4; A.y = GONE - 4; A.spread = 1; for (const f of fs) f.u.mood = 'flail'; g.play('whoosh', { rate: 0.5, vol: 1 }); await tween(0.3, t => { A.y = lerp(GONE - 4, 0.12, t * t); }); boom(A, LW, 2); for (const f of fs) { f.hop = 0.34; g.fx(f.p, { v: [120], ms: 300 }); } g.play('gasp', { vol: 0.6 }); await g.wait(0.95); A.spread = 0; w.look(shot(), 0.9); await tween(0.5, t => { A.y = lerp(0.12, HOV, smooth(t)); }); A.free = true; A.ty = HOV; if (tap) { B.ty = HOV + 0.6; B.tx = laneX(fullest(1, cur[0])); } await g.wait(0.4); cam = 'run'; mine();
    // ---------------------------------------------------------------- the stamps
    mode = 'track'; began = g.now; g.ups({ word: '' }); darkAt = g.now + gaps.reduce((a, b) => a + b, 0) + 0.9; const traps = nasties(g, gaps[0]! + 1.2, gaps.reduce((a, b) => a + b, 0) - gaps[gaps.length - 1]! - 1.6); talk('foot.run', undefined, 3);
    g.during(() => { if (mode !== 'track' || !traps.length) return mode === 'dark'; const left = deadline - g.now; if (wideNow || left > 40 || left < 3) return false; const t = traps[0]!; if (g.now - began >= t.at && roomFor(t)) traps.shift(); return false; });
    for (let k = 0; k < gaps.length; k++) {
      const wide = k === SOCK, rig = wide ? sock : A; mode = 'track'; hot = false; const free0 = deadline === Infinity ? g.now : deadline; deadline = free0 + gaps[k]! * (sleep ? r.range(0.75, 1.3) : 1); if (k === gaps.length - 1) for (const t of traps.splice(0)) roomFor(t);
      if (wide) { // it goes away, and nobody believes it
        A.ty = GONE + 6; if (tap) B.ty = GONE + 6; cur = []; wideNow = true; cand = -1; g.sound.dip(0.35, 0.3); g.later(0.9, () => { g.sound.dip(1, 0.3); sock.ty = HOV + 0.4; sock.k = 4; sock.x = sock.tx = 0; g.play('horn', { rate: 0.5, vol: 0.5 }); talk('foot.sock', undefined, 1.5); });
      }
      if (sleep) { const till = deadline - 1.3; let next = g.now + 0.3; g.during(() => { const over = mode !== 'track' || g.now > till; if (over) { S.zed.visible = false; return true; } S.zed.visible = true; if (g.now >= next) { next = g.now + 1.15; g.play('snore', { vol: 0.7 }); } const q = wide ? sock : A; S.zed.children.forEach((z, i) => { const t = (g.now * 0.42 + i / 3) % 1; z.position.set(q.x + LW * 0.36 + t * 2 + Math.sin(t * 7) * 0.3, 6.1 + t * 1.6, zs + 4.6); z.scale.setScalar((0.5 + t) * Math.min(1, (1 - t) * 6)); }); return false; }); }
      await g.loop(() => g.now >= deadline - (sleep ? 1.3 : 2)); hot = true; rig.spread = 1; rig.ty = HOV + 1.3; if (sleep) { g.play('gasp'); void g.hud.big('!', { secs: 0.6, c: '#ffd34d' }).catch(() => {}); } else g.play('roll', { vol: 0.8 }); if (wide) g.during(() => { if (!hot) return true; if (r.chance(0.3)) w.bits.burst('snow', sock.x + r.range(-1, 1) * LW, sock.y + 1, sock.z + r.range(-4, 6), 1, { colours: ['#fff0d0', '#c9412f'], speed: 1, up: 0, gravity: 3, size: 0.3 }); return false; });
      await g.loop(() => g.now >= deadline);
      // ---- everything holds its breath: who is where, in giant figures
      settled = false; mode = 'hold'; g.sound.dip(0.15, 0.08); g.play('tick'); await g.wait(0.44); let hit = wide ? fullest(2) : fullest(1); const second = tap && !wide ? fullest(1, hit) : -1; cur = wide ? [hit, hit + 1] : second >= 0 ? [hit, second] : [hit]; settled = true; news(true); g.play('ding', { rate: 0.6 }); await g.wait(0.3);
      const down = async (q: Rig, x: number, secs = 0.24) => { q.free = false; const y0 = q.y, x0 = q.x; q.spread = 1; g.play('whoosh', { rate: 0.6, vol: 0.9 }); await tween(secs, t => { q.y = lerp(y0, 0.12, t * t * t); q.x = lerp(x0, x, smooth(t * 1.6)); q.tilt = -0.16 * (1 - t); }); q.spread = 0; };
      const j = wide ? undefined : jellies.find(q => q.lane === hit); let stuck: Runner[] = [];
      if (j) { // it lands on the jelly, and leaves again sideways
        await down(rig, laneX(hit)); g.play('boing', { rate: 0.6 }); g.play('squeak', { rate: 0.7 }); w.bits.burst('splat', laneX(hit), 1, j.z, 16, { colours: ['#ff5f86', '#ff9db4'], speed: 7, size: 0.5 }); w.shake(0.3); const to = hit + j.side, x0 = laneX(hit), x1 = laneX(to); await tween(0.5, t => { rig.x = lerp(x0, x1, smooth(t)); rig.y = 0.12 + Math.sin(t * Math.PI) * 3.4; rig.roll = -j.side * Math.sin(t * Math.PI) * 0.35; }); rig.roll = 0; hit = to; cur = [to]; stuck = stampOn([to], rig, { slip: true }); g.hud.toast('It slipped!', '#ff5f86', 1.4);
      } else { await down(rig, wide ? (laneX(hit) + laneX(hit + 1)) / 2 : laneX(hit)); stuck = stampOn(wide ? [hit, hit + 1] : [hit], rig, { sock: wide }); }
      for (let q = jellies.length - 1; q >= 0; q--) { const y = jellies[q]!; if (y === j || --y.life <= 0 || cur.includes(y.lane)) { y.o.removeFromParent(); y.arrow.removeFromParent(); if (y.ride) w.removePuppet(y.ride); jellies.splice(q, 1); } }
      g.sound.dip(1, 0.3); await g.wait(0.34);
      if (second >= 0) { await down(B, laneX(second), 0.3); stampOn([second], B); g.play('tick', { rate: 0.7 }); B.ty = HOV + 0.6; g.later(0.4, () => { B.free = true; }); }
      // ---- up again, and whoever sticks goes with it
      const y0 = rig.y, up = (t: number) => { rig.y = lerp(y0, HOV, smooth(t)); }; mode = 'track'; hot = false; cur = []; cand = -1; late(); for (const f of here()) if (f.stuck && !stuck.includes(f)) f.stuck = null;
      if (stuck.length) { const z0 = rig.z, x0 = rig.x; void (async () => { await tween(0.42, t => { up(t); const q = smooth(t); rig.tilt = -1.32 * q; rig.y = lerp(y0, 8.6, q); rig.z = lerp(z0, zs - 9, q); rig.x = lerp(x0, x0 * 0.5, q); }); g.play('ooh', { vol: 0.5 }); let t = 0; await g.loop(dt => { t += dt; rig.z = damp(rig.z, zs - 9, 5, dt); rig.roll = Math.sin(t * 22) * 0.12 * clamp(t * 2 - 0.9); rig.f.toes.forEach((o, i) => { o.rotation.x = Math.sin(t * 12 + i) * 0.3; }); if (t > 0.75) for (const f of stuck) if (f.stuck) { f.fall = { x: f.u.x, y: f.u.y, z: f.u.z, t: 0 }; f.stuck = null; g.play('paper', { vol: 0.6 }); } return t > 1.1; }); rig.free = true; rig.ty = wide || wideNow ? GONE + 6 : HOV; if (wide) A.ty = HOV; })().catch(() => {}); }
      else { void tween(0.4, up).then(() => { rig.free = true; rig.ty = wide || wideNow ? GONE + 6 : HOV; if (wide) A.ty = HOV; }).catch(() => {}); }
      if (wide) wideNow = false; if (tap && k !== gaps.length - 1) B.ty = HOV + 0.6; if (k === 0) g.hud.prompt(null); if (wash && k % 2 === 1 && S.heap) { shut = -1; open.fill(true); const to = r.pick(free().filter(i => i !== hit)); shut = to; open[to] = false; g.play('whoosh'); for (const f of here()) if (f.lane === to) { const l = [to - 1, to + 1].filter(i => open[i]); move(f, r.pick(l), false); } }
      g.sound.hurry(1 + (k + 1) * 0.035);
      await g.loop(() => g.now >= deadline + 1.7 || (k === gaps.length - 1 && g.now >= deadline + 2.2));
    }
    await ending();

    // ================================================================ the end: both feet, one strip of light
    async function ending() {
      await g.wait(0.3); mode = 'wait'; deadline = Infinity; pull = Math.max(0, DOOR - 4.5 - lead); A.free = B.free = sock.free = true; A.ty = B.ty = sock.ty = GONE + 8; A.k = B.k = 3; w.own = null; for (const f of here()) f.s = Math.max(f.s, lead - 6.5); for (const j of jellies.splice(0)) { j.o.removeFromParent(); j.arrow.removeFromParent(); if (j.ride) w.removePuppet(j.ride); }
      // the staff know when to go home. Whoever plays alone keeps two of them, the two that are closest, for a fair race
      const me = solo && of.get(solo)!, crew = here().filter(f => f !== me).sort((a, b) => (me ? Math.abs(a.s - me.s) - Math.abs(b.s - me.s) : 0) || a.i - b.i), staff = solo ? crew.slice(2) : here().filter(f => g.extra(f.p)); if (staff.length) { staff.forEach((f, i) => { if (f.flat > 0) rise(f); f.leaving = true; f.wake = 0.25 + i * 0.16; f.u.spin = 0; }); w.tag(staff[0]!.u, 'Tea break!', { secs: 1.6, size: 1.2 }); g.play('bell', { vol: 0.6 }); await g.wait(1.5); }
      // a handful of people get fewer carpets, or the light would always lie on an empty one
      const c = here().length, want = c <= 2 ? 2 : c <= 5 ? 3 : L; let l = free(); if (wash && S.heap) { const o = S.heap, y0 = o.position.y; shut = -1; open.fill(true); l = free(); g.play('whoosh'); void tween(0.7, t => { o.position.y = y0 + t * t * 34; }).then(() => { o.visible = false; }).catch(() => {}); }
      if (l.length > want) { g.play('slide'); g.play('boing', { delay: 0.3 }); const gone: number[] = []; while (l.length > want) { const q = gone.length % 2 ? l.shift()! : l.pop()!; gone.push(q); open[q] = false; } for (const f of here()) if (!open[f.lane]) move(f, l.reduce((a, b) => (Math.abs(b - f.lane) < Math.abs(a - f.lane) ? b : a)), false); void tween(0.9, t => { for (const q of gone) S.lanes[q]!.position.z = -t * t * 90; }).then(() => { for (const q of gone) S.lanes[q]!.visible = false; }).catch(() => {}); await g.wait(0.5); }
      l = free(); mid = l.length < L ? l.reduce((a, i) => a + laneX(i), 0) / l.length : 0;
      // click
      g.sound.dip(0.1, 0.2); g.play('tock', { vol: 1, rate: 0.6 }); wantDark = 1; cam = 'dark'; await g.wait(0.75); talk('foot.dark', undefined, 0.5);
      for (const q of [A, B]) { g.play('thud', { rate: 0.42, vol: 1 }); g.play('stamp', { rate: 0.4, vol: 0.9 }); w.shake(0.35); for (const f of here()) f.hop = 0.3; q.ty = HOV + 0.7; q.k = 4; await g.wait(0.42); }
      const both = () => { const o = l.filter(i => i !== lit), m = Math.ceil(o.length / 2), left = o.filter(i => i < lit), mix = left.length > 0 && left.length < o.length, /* one on each side of the light: never across it */ a = mix ? left : o.slice(0, m), b = mix ? o.filter(i => i > lit) : o.slice(m), put = (q: Rig, k: number[], side: number) => { if (k.length) { q.tx = k.reduce((s, i) => s + laneX(i), 0) / k.length; q.sx = damp(q.sx, 1 + (k[k.length - 1]! - k[0]!) * 0.98, 8, 1 / 60); } else { q.tx = laneX(l[side < 0 ? 0 : l.length - 1]!) + side * LW * 1.02; q.sx = 1; } }; put(A, a, -1); put(B, b, 1); };
      snooze = solo && of.get(solo)!.tapAt < 0 ? solo : null; cand = lit = -1; lit = emptiest(); mode = 'dark'; hot = true; const T = g.span(5.4, 6.8, 9); deadline = g.now + T; g.sound.dip(0.75, 0.3); g.sound.hurry(1.25); g.hud.prompt('Into the light!', undefined, true); g.during(() => { if (mode !== 'dark' && mode !== 'judge') return true; if (A.free) both(); return false; });
      let beat = 0; await g.loop(() => { const left = deadline - g.now; if (g.now > beat) { beat = g.now + clamp(left / 9, 0.16, 0.7); g.play('drum', { vol: 0.8, rate: 0.8 }); A.spread = B.spread = left < 2 ? 1 : 0; } if (!fixed && left < g.tough(1.25, 1, 0.8) * (solo ? g.kind(solo, 0.6, 0.8) : c <= 5 ? 0.75 : c <= 12 ? 0.5 : 0.4)) { if (heads()[lit]! > 1) lit = emptiest(); /* it jumps once more, and then it stays */ fixed = true; g.play('bell', { vol: 0.9, rate: 1.3 }); g.hud.prompt('NOW!', undefined, true); g.share({ fix: true, lit }); } return left <= 0; });
      // ---- the music stops. Who is where
      settled = false; mode = 'judge'; g.sound.dip(0, 0.05); g.hud.prompt(null); await g.wait(0.46); settled = true; news(true); both(); g.play('ding', { rate: 0.7 }); await g.wait(0.95);
      const safe = here().filter(f => f.lane === lit), hit = here().filter(f => f.lane !== lit); A.free = B.free = false; const ya = A.y, yb = B.y, xa = A.x, xb = B.x; g.play('whoosh', { rate: 0.5, vol: 1 }); await tween(0.26, t => { A.y = lerp(ya, 0.12, t * t * t); B.y = lerp(yb, 0.12, t * t * t); A.x = lerp(xa, A.tx, smooth(t * 2)); B.x = lerp(xb, B.tx, smooth(t * 2)); A.tilt = B.tilt = 0; });
      landed = true; boom(A, LW * A.sx, 3); boom(B, LW * B.sx, 3); for (const f of hit) { f.lit = false; flatten(f, 3, A, { many: hit.length, last: true }); } for (const f of safe) { f.lit = true; f.u.mood = 'brace'; } const flash = h('div', { style: 'position:absolute;inset:0;background:#fff6dc;opacity:.85;pointer-events:none' }); if (!w.calm) g.hud.layer.append(flash);
      let t0 = 0; await g.loop(dt => { t0 += dt; flash.style.opacity = String(0.85 * (1 - smooth(t0 / 0.5))); return t0 > 0.55; }); await g.wait(0.75);
      // ---- nothing moves. The feet go up, and there they are
      g.play('creak', { rate: 0.6 }); await tween(0.7, t => { A.y = lerp(0.12, GONE + 2, t * t); B.y = lerp(0.12, GONE + 2, t * t); }); 
      // they fan out over the whole hall, the front runner in the middle of them
      { const o = [...safe].sort((a, b) => b.s - a.s), gap = Math.min(2.1 * SC, (L * LW + 3) / Math.max(1, o.length)), room = Math.max(0, (L * LW + 3 - gap * (o.length - 1)) / 2), at = clamp(laneX(lit), -room, room); o.forEach((f, i) => { f.goal = at + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * gap; }); }
      if (n > 12) for (const f of here()) w.untag(f.u); for (const f of safe.length > 6 ? [...safe].sort((a, b) => b.s - a.s).slice(0, 3) : safe) w.tag(f.u, f.p.name, { c: f.p.c, size: 1.15 }); if (safe.length && safe.length < 4) g.play('ooh'); if (!hit.length || !safe.length) void g.hud.big(hit.length ? 'Nobody!' : 'Missed!', { secs: 0.9 }).catch(() => {}); await g.wait(hit.length && safe.length ? 0.55 : 0.9);
      // ---- run
      const rank = [...hit].sort((a, b) => b.s - a.s); rank.forEach((f, i) => { f.flat = safe.length ? 1.35 + Math.min(i, 12) * 0.1 + r.range(0, 0.3) : 0.6 + Math.min(i, 14) * 0.13 + r.range(0, 0.34); }); mode = 'sprint'; cam = 'sprint'; wantDark = 0.22; g.share({ run: true, lit: -1, sh: [] }); g.sound.dip(1, 0.1); g.sound.hurry(1.4); g.play('go'); g.play('cheer', { vol: 0.6 }); g.later(1.2, () => talk('foot.peel', undefined, 0.5));
      let tense = false, back = 0, first: Runner | null = null; await g.loop(dt => { const f = here().filter(q => q.flat <= 0).sort((a, b) => b.s - a.s)[0], a = f ?? front(), z = zOf(Math.min(a.s, DOOR)); if (f && f !== first && (!first || f.s > first.s + 0.12)) { if (first && n > 12) w.untag(first.u); else if (first) w.tag(first.u, first.p.name, { c: first.p.c, size: 1 }); first = f; w.tag(f.u, f.p.name, { c: f.p.c, size: 1.5 }); } const k = tense ? 0.66 : 1, next = Math.max(-99, ...here().filter(q => q !== a).map(q => q.s)); back = damp(back, clamp((a.s - next) * STEP - 2.2, 0, 7), 2.5, dt); w.chase({ x: a.x * 0.75, y: 1 + 6.2 * k + back * 0.25, z: z + 2 + 16 * k + back, lx: a.x * 0.75, ly: 2.6, lz: z - 1, fov: 33 }, 3); if (f && !tense && f.s > DOOR - 1.3) { tense = true; w.slow = 0.3; g.sound.dip(0.05, 0.1); g.play('roll', { vol: 0.7 }); } if (f && f.s >= DOOR + 0.4) { champ = f; return true; } return false; });
      w.slow = 1; const best = champ!; news(true); await bedtime(best, safe);
    }

    async function bedtime(best: Runner, safe: Runner[]) {
      const w1 = h('div', { style: 'position:absolute;inset:0;background:#fff2c2;opacity:0;pointer-events:none' }); g.hud.layer.append(w1); g.play('chime'); let t = 0; await g.loop(dt => { t += dt; w1.style.opacity = String(clamp(t / 0.3)); return t > 0.34; });
      const rest = here().filter(f => f !== best).sort((a, b) => b.s - a.s), table = [best, ...rest], B0 = S.bed; g.rest('Look up!'); mode = 'bed'; dark = wantDark = S.spot.intensity = 0; S.hemi.intensity = 1.05; w.sun.intensity = 1.7; (w.scene.background as THREE.Color).set('#26305a'); for (const o of w.set.children) o.visible = o === B0.g; for (const u of S.judges) u.visible = false; w.spread(14); for (const f of table) { if (f.flat > 0) rise(f); f.u.flash = 0; w.untag(f.u); }
      rest.forEach((f, i) => { const row = i % 3, k = Math.floor(i / 3), per = Math.ceil(rest.length / 3); f.u.visible = true; f.u.scale = rest.length > 16 ? 1 : 1.25; const px = (k - (per - 1) / 2) * Math.min(3.4, 22 / per) + (row - 1) * 0.8 + 0.01; f.u.place(px + Math.sign(px) * 2.6, -0.2 + row * 1.3, BED - 9.4 - row * 2.4); f.u.mood = 'cheer'; f.u.vx = f.u.vz = 0; });
      for (const f of fs) if (f.gone) f.u.visible = false; const u = best.u; u.scale = 1.7; u.spin = 0; u.vx = u.vz = 0; u.mood = 'flail'; const tall = u.tall, hang = (y: number, x: number) => { B0.hand.position.set(x, y + tall * 0.98, 0.5); u.x = x; u.y = y; u.z = BED + 0.4; }; u.place(3, 12, BED + 0.4); hang(12, 3);
      const wide = { x: 0, y: 8.6, z: BED + 24, lx: 0, ly: 4, lz: BED, fov: 31 }; w.look(wide, 0); B0.g.visible = true; t = 0; await g.loop(dt => { t += dt; w1.style.opacity = String(1 - clamp(t / 0.5)); const k = smooth(t / 1.9); hang(lerp(11, 0, k), lerp(4, 0, k)); u.spin = Math.sin(t * 5) * 0.22 * (1 - k); return t > 1.95; }); w1.remove();
      u.spin = 0; u.mood = 'dizzy'; u.punch(-0.25); g.play('land', { vol: 0.8 }); g.play('win'); w.look({ x: -1.4, y: 6.2, z: BED + 17, lx: -1.4, ly: 3, lz: BED, fov: 31 }, 1.2); g.hud.layer.append(h('div.show', { style: 'position:absolute;left:0;right:0;top:5%;text-align:center;font-family:Shantell;font-weight:800;line-height:1.1;font-size:calc(190 * var(--u));color:#ffd34d;-webkit-text-stroke:calc(26 * var(--u)) #1d1a26;paint-order:stroke fill;pointer-events:none' }, best.p.name)); talk('foot.win', best.p, 0);
      t = 0; let chat = 0; await g.loop(dt => { t += dt; const k = smooth(t / 0.5), pat = t > 1 && t < 1.9 ? Math.abs(Math.sin((t - 1) * 7)) : 0; B0.finger.rotation.z = -0.3 * k * (pat ? 0.2 : 1); B0.hand.position.y = tall + 0.3 + (t < 1 ? k * 1.7 : t < 1.9 ? 1.7 - pat * 1.75 : 1.7 + (t - 1.9) ** 2 * 7); if (pat > 0.95 && t - chat > 0.3) { chat = t; u.punch(-0.55); g.play('squeak', { rate: 0.8 }); } u.mood = t > 1.9 ? 'cheer' : 'dizzy';
        // his teeth are the first to applaud
        if (t > 1.5) { const c = Math.abs(Math.sin(t * 11)); B0.jaw.position.y = 1.72 + c * 0.55; B0.teeth.rotation.z = Math.sin(t * 22) * 0.03; if (c > 0.97) g.play('tick', { vol: 0.5, rate: 0.7 }); } if (t > 2 && t - dt <= 2) { w.bits.confetti(0, 8, BED + 3, 14, 150); g.play('clap'); g.play('cheer'); } return t > 3.9; });
      // ---- who was what
      g.hud.layer.replaceChildren();
      const why = safe.includes(best) ? (safe.length === 1 ? 'The only one standing in the light' : best.flats === 0 ? 'Never flattened. Not even once' : `Flat ${best.flats === 1 ? 'once' : best.flats === 2 ? 'twice' : best.flats + ' times'}, then found the light`) : 'Peeled off the floor faster than anybody'; const last = fs.filter(f => f.gone).sort((a, b) => b.s - a.s), cast = rest.filter(f => !g.extra(f.p)), sad = [...cast].sort((a, b) => b.how - a.how || b.i - a.i)[0];
      g.finish({ order: [...table, ...last].map(f => [f.p]), best: why, worst: sad ? { p: sad.p, why: sad.why || 'Ran the whole way for a door' } : undefined });
    }
  },
};
export default foot;
