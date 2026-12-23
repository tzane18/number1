import * as THREE from 'three';
import { CLOUD, DOT, REGINALD } from '../../content/cast';
import { clamp, damp, lerp, ordinal, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { paint, sign, TINT } from '../world/kit';
import type { Prop } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { green } from '../world/sets';
import { bake, balloon, DUCK, GOOSE, ledge, MOON, PIANO, rays, star, storey, TEAPOT, throne, trapJelly, wave, type Kind } from './_climb-set';

/**
 * The Climb, the grand final. A tower of furniture stands in a rising sea of custard with a throne on top.
 * Contestants pace up and down their ledge by themselves and one tap jumps. Early swims are forgiven
 * (the custard spits you out), later you stay in and fire custard at everybody above you.
 */
interface Plat { lv: number; kind: Kind; w: number; home: number; x: number; y: number; vx: number; amp: number; per: number; ph: number; o: THREE.Group; wob: THREE.Object3D | null; crack: number; gone: number; bump: number; fall: number }
interface Past { t: number; x: number; y: number; dir: number; on: Plat | null; run: boolean }
interface Climber {
  p: Player; u: Puppet; st: 'run' | 'air' | 'tumble' | 'down' | 'under' | 'swim' | 'throne';
  x: number; y: number; vx: number; vy: number; dir: number; lane: number; z: number; on: Plat | null;
  /** level last stood on, and height it fell from */ lv: number; from: number; best: number;
  t: number; drop: number; skip: Plat | null; safe: number; slip: number; buf: number; past: Past[]; ox: number; oy: number;
  lives: number; dips: number; out: number; how: number; why: string; by: Climber | null; byAt: number; reload: number; paid: number; named: number; knocks: number; coat: number; falls: number; note: string; spin: number;
  /** robots only */ think: number; err: number;
}
interface Blob { by: Climber; o: THREE.Mesh; x: number; y: number; vy: number; top: number }
interface Patch { on: Plat; dx: number; left: number; o: THREE.Mesh }
interface Goose { u: Puppet; x: number; y: number; dir: number; wait: number; hit: boolean; by?: Player }

type Spot = [kind: Kind, x: number, w: number, amp?: number, per?: number, phase?: number];
const LEVELS: Spot[][] = [
  [['cake', 0, 21]],
  [['sofa', -5.6, 7.6], ['books', 5.8, 7]],
  [['cake', 0, 10.5]],
  [['books', -5.4, 8.4], ['bath', 6.6, 5.4]],
  [['table', 0, 20.5]],
  [['wafer', -7.3, 4.6], ['jelly', 0, 4.4], ['books', 7.3, 4.6]],
  [['bath', -6.6, 5.6], ['sofa', 5.2, 8]],
  [['sausage', 0, 6.8, 4, 7.5]],
  [['piano', 0, 20]],
  [['choc', -5.8, 7.4], ['jelly', 5.6, 5]],
  [['wafer', -7.4, 4.4], ['sofa', 0, 5], ['wafer', 7.4, 4.4]],
  [['sausage', -4.9, 5.4, 2.6, 6.5], ['sausage', 4.9, 5.4, 2.6, 6.5, Math.PI]],
  [['choc', 0, 20]],
  [['bath', -5.6, 6], ['jelly', 5.4, 4.6]],
  [['sausage', 0, 6.4, 3.8, 6.5]],
  [['wafer', -6.8, 5], ['sofa', 1.4, 5.8], ['wafer', 7.9, 4.2]],
  [['piano', 0, 19]],
  [['books', -1, 7.6]],
  [['jelly', -6.8, 4.6], ['sofa', 4.8, 7.4]],
  [['bath', -4.4, 5.6], ['wafer', 6.4, 5]],
  [['table', 0, 19.5]],
  [['cloud', -6, 6.4, 1.5, 6], ['books', 4.8, 6.4]],
  [['cloud', 0, 7.6, 3.4, 8]],
  [['wafer', -6.8, 4.8], ['jelly', 0, 4], ['wafer', 6.8, 4.8]],
  [['cloud', 0, 19]],
  [['cloud', -5, 5.8, 2.4, 6.5], ['cloud', 5.2, 5.2, 2.4, 6.5, 2]],
  [['gold', 0, 9]],
  [['gold', 0, 3.6]],
];
/** for this many seconds the custard spits everybody out. After that it does so once more each */
const MERCY = 20;
const TOP = LEVELS.length - 1, EDGE = 10, DIST = 46, TILT = 0.17;
const GOO = ['#ffdf6b', '#ffe99a', '#f7c93e'];

/** a jelly left on a ledge by somebody who was Worst in Show */
interface Lump { by: Player; on: Plat; x: number; o: THREE.Object3D; wob: THREE.Object3D; bump: number; last: Map<Climber, number> }
// everything that depends on how many are playing, set while the curtain is closed
let STEP = 3.3, SC = 1, VIEW = 20, G = 36, VJ = 18, AIR = 0.76;
let plats: Plat[] = [], sea: THREE.Group, waves: THREE.Mesh[] = [], glow: THREE.Group, seat: THREE.Group, bal: THREE.Group, string: THREE.Mesh, judgesU: Puppet[] = [], lumps: Lump[] = [], pianoU: Puppet, geyser: THREE.Mesh, duck: Puppet, pot: Prop;
/** height of the custard */
let goo = -0.7;
/** height of the custard at each person's worst moment, so that the replay is not under water */
let gooThen = new Map<Player, number>();
const levelY = (lv: number) => 1.6 + lv * STEP;

const shotAt = (mid: number, h: number, x = 0) => ({ x: x * 0.6, y: mid + Math.sin(TILT) * DIST, z: Math.cos(TILT) * DIST, lx: x, ly: mid, lz: 0, fov: (Math.atan(h / 2 / DIST) * 360) / Math.PI });

const climb: Round = {
  id: 'climb', name: 'The Climb', how: 'Tap to jump. The custard is rising!', mood: 'chaos', thumb: 'btn', min: 2, max: 40, secs: 70, music: 'finale', light: 'day',
  lines: {
    'climb.title': [{ w: 'R', t: 'One tower. One throne. An unreasonable amount of custard.' }, { w: 'R', t: 'The grand final. I have ironed my whiskers.' }, { w: 'D', t: 'This is it! I am already crying!' }, { w: 'R', t: 'Every champion has stood on that throne. Briefly.' }],
    'climb.up': [{ w: 'D', t: 'The custard is coming, sweethearts! Up, up, up!' }, { w: 'R', t: 'Do hurry. It is still warm.' }, { w: 'D', t: 'Do not look down! It is delicious down there!' }, { w: 'R', t: 'That is somebody\'s good sofa.' }],
    'climb.burp': [{ w: 'R', t: 'The custard has sent {p} back.' }, { w: 'D', t: 'It spat them out! It has standards!' }, { w: 'R', t: 'Even the custard did not want {p}.' }, { w: 'D', t: 'And up they come again!' }],
    'climb.in': [{ w: 'R', t: '{p} is now a pudding.' }, { w: 'R', t: 'We have lost {p} to dessert.' }, { w: 'D', t: 'Gone! With a lovely plop!' }, { w: 'R', t: 'Farewell, {p}.' }, { w: 'D', t: 'They are armed now, Reginald. With custard.' }],
    'climb.fall': [{ w: 'R', t: 'That took a whole minute to climb. {p}!' }, { w: 'R', t: 'All the way down goes {p}.' }, { w: 'D', t: 'They hit every single thing on the way!' }, { w: 'R', t: 'Gravity remains undefeated.' }, { w: 'D', t: 'Ooh. They bounced. Twice!' }],
    'climb.goose': [{ w: 'R', t: 'Goose.' }, { w: 'D', t: 'That goose does this every year!' }, { w: 'R', t: 'The goose is not part of the event.' }, { w: 'D', t: 'She is just excited to see everybody!' }],
    'climb.piano': [{ w: 'D', t: 'Reginald, I have dropped the piano.' }, { w: 'R', t: 'Who tied this? Who tied this knot?' }, { w: 'D', t: 'Look out below! Sorry! Sorry!' }, { w: 'R', t: 'That piano was a loan.' }],
    'climb.near': [{ w: 'R', t: 'The throne. I can smell the velvet.' }, { w: 'D', t: 'One more jump! I cannot watch! I am watching!' }, { w: 'R', t: 'Nobody breathe.' }],
    'climb.miss': [{ w: 'R', t: 'Missed. Oh, that is going to sting.' }, { w: 'D', t: 'So close! And now so far!' }, { w: 'R', t: 'One does not simply sit down.' }],
    'climb.win': [{ w: 'R', t: 'All rise for {p}!' }, { w: 'R', t: 'The throne belongs to {p}!' }, { w: 'R', t: 'Ruler of all this furniture: {p}!' }],
  },

  set(g) {
    const w = g.world, n = g.players.length, r = g.rng;
    STEP = n > 20 ? 3 : n > 12 ? 3.25 : n > 6 ? 3.6 : 3.8; SC = n > 20 ? 0.9 : n > 12 ? 1.02 : n > 6 ? 1.18 : 1.28; VIEW = STEP * 5.3;
    const h = STEP * 1.38; G = h * 8; VJ = Math.sqrt(2 * G * h); AIR = VJ / G + Math.sqrt((2 * (h - STEP)) / G);
    goo = -0.7; gooThen = new Map(); waves = []; judgesU = [];
    green(w, { width: 34, back: -13 });

    // ---- the tower
    plats = [];
    LEVELS.forEach((row, lv) => row.forEach(([kind, x, wide, amp = 0, per = 7, ph = 0]) => {
      const o = ledge(kind, wide, r, (LEVELS.findIndex((q, j) => j > lv && q[0]![2] > 18) - lv) * STEP - 0.3); bake(o); w.add(o, x, levelY(lv), 0);
      plats.push({ lv, kind, w: wide, home: x, x, y: levelY(lv), vx: 0, amp, per, ph, o, wob: o.getObjectByName('wob') ?? null, crack: 0, gone: 0, bump: 0, fall: 0 });
    }));
    let k = r.int(0, 6);
    for (let lv = 0; lv < TOP - 1; lv++) { const wide = lerp(12, 5.4, lv / TOP) + r.range(-1, 1); if (lv > 20) { if (lv % 2) { const c = w.prop(CLOUD, 4.6, r.range(-3, 3), levelY(lv) - 1, -2.8, { still: true, res: 128 }); c.mesh.castShadow = c.mesh.receiveShadow = false; } w.add(bake(storey(k++, wide * 0.7, STEP + 0.05, r)), r.range(-0.5, 0.5), levelY(lv), -2.6); continue; } w.add(bake(storey(k++, wide, STEP + 0.05, r)), r.range(-0.7, 0.7), levelY(lv), -2.6); }
    for (const [lv, text, x] of [[4, 'No jumping', -3.4], [8, 'Nearly halfway', 3.4], [12, 'Still nearly halfway', -3], [16, 'Lift out of order', 2.6], [20, 'Who put this here', -2.8], [24, 'Mind the goose', -2.6]] as const) { const s = sign(text, 5.6, 1.15, { bg: TINT.paper }); s.rotation.z = r.range(-0.05, 0.05); w.add(s, x, levelY(lv) + STEP - 2.35, -1.5); }
    glow = rays(9); bake(glow); for (const c of glow.children) c.renderOrder = -1; w.add(glow, 0, levelY(TOP) + 2.4, -5);
    seat = throne(); bake(seat); w.add(seat, 0, levelY(TOP), 0);

    // ---- revenge: jellies go on the wide ledges, one each, and carry the name of whoever sent them
    lumps = []; const wideOnes = r.shuffle(plats.filter(q => q.w > 18 && q.lv > 2 && q.kind !== 'piano'));
    g.traps.filter(t => t.what === 'jelly').forEach((t, i) => { const on = wideOnes[i]; if (!on) return; const o = trapJelly(t.p.name), x = r.range(3, 6.5) * (r.chance(0.5) ? 1 : -1); w.add(o, x, on.y, 0); lumps.push({ by: t.p, on, x, o, wob: o.getObjectByName('wob')!, bump: 0, last: new Map() }); });

    // ---- sky, further and further from home
    for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, c = w.prop(CLOUD, r.range(3, 5.5), s * r.range(11, 24), levelY(2.6 + i * 1.6), r.range(-16, -6), { still: true, res: 128 }); c.mesh.castShadow = c.mesh.receiveShadow = false; const v = r.range(0.15, 0.5) * s; w.every(dt => { c.mesh.position.x -= v * dt; }); }
    for (let i = 0; i < 26; i++) { const s = bake(star(r.range(0.25, 0.6), r.pick(['#ffd766', '#fff3c4', '#ffc61a']))), x = (i % 2 ? 1 : -1) * r.range(4, 21), ph = r.range(0, 6); w.add(s, x, r.range(levelY(19), levelY(TOP) + 9), r.range(-13, -6)); w.every((_, t) => { s.rotation.z = Math.sin(t * 0.8 + ph) * 0.03; s.position.x = x + Math.sin(t * 0.8 + ph) * 0.2; }); }
    const moon = w.prop(MOON, 6.5, 12.5, levelY(TOP) - 5.5, -11); moon.mesh.castShadow = moon.mesh.receiveShadow = false;

    // ---- the sea of custard
    sea = new THREE.Group(); const block = new THREE.Mesh(new THREE.BoxGeometry(110, 26, 12.5), paint('#f9d458', 0.45)); block.position.set(0, -13.12, -4.8); block.receiveShadow = true; sea.add(block);
    for (const [z, hex, amp, len] of [[1.55, '#ffdf6b', 0.17, 6], [3.3, '#ffe68a', 0.2, 7.5]] as const) { const m = wave(110, hex, amp, len, z); m.position.z = z; m.userData.len = len; sea.add(m); waves.push(m); }
    w.set.add(sea); geyser = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 1, 20), paint('#ffe07a', 0.4)); geyser.visible = false; w.set.add(geyser);
    duck = w.extra(DUCK, '#ff7f1f'); duck.scale = 0.8; duck.mood = 'sit'; pot = w.prop(TEAPOT, 1.7, 0, -5, 2.6, { still: true });

    // ---- the judges, and the piano they were asked not to bring
    bal = balloon(); bake(bal); w.set.add(bal); string = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), paint(TINT.ink)); string.position.y = -1.3; bal.add(string);
    for (const [d, c] of [[REGINALD, '#24305e'], [DOT, '#f56fae']] as const) { const u = w.extra(d, c); u.scale = 1.05; u.mood = 'idle'; judgesU.push(u); }
    pianoU = w.extra(PIANO, '#c0392b'); pianoU.scale = 1.15; pianoU.mood = 'float';

    w.light('day', { spread: 24 }); w.cam.far = 260;
    const sky = [['#bfe8f2', 0], ['#a3daf4', 0.24], ['#f4d3e2', 0.4], ['#ffc394', 0.54], ['#e58bb0', 0.68], ['#7a5cb8', 0.8], ['#2b2960', 0.95]] as const, cs = sky.map(s => new THREE.Color(s[0])), bg = w.scene.background as THREE.Color, day = new THREE.Color('#fff4dc'), late = new THREE.Color('#ffe2c4'), dir = new THREE.Vector3();
    w.every((dt, t) => {
      const ly = w.shot.ly, q = clamp(ly / levelY(TOP)); let i = 0; while (i < sky.length - 2 && q > sky[i + 1]![1]) i++;
      bg.lerpColors(cs[i]!, cs[i + 1]!, smooth((q - sky[i]![1]) / (sky[i + 1]![1] - sky[i]![1]))); w.sun.color.lerpColors(day, late, clamp(q * 1.4));
      // the sun follows the camera only part of the way up, so slide its shadow window the rest
      dir.subVectors(w.sun.position, w.sun.target.position).normalize(); const up = ly * 0.6 * Math.sqrt(Math.max(0, 1 - dir.y * dir.y)), c = w.sun.shadow.camera, R = 21; c.left = -R; c.right = R; c.bottom = up - R * 0.8; c.top = up + R * 0.8; c.near = 1; c.far = 120; c.updateProjectionMatrix();
      const worst = g.result?.worst?.p, y = w.replaying && worst ? (gooThen.get(worst) ?? goo) : goo; sea.position.y = y + Math.sin(t * 1.3) * 0.06;
      waves.forEach((m, j) => { const len = m.userData.len as number; m.position.x = ((t * (j ? 1.5 : -1.1)) % len); });
      glow.rotation.z += dt * 0.25; pot.mesh.position.set(9 - ((t * 0.4) % 26), y - 0.9 + Math.sin(t * 1.7) * 0.12, 2.6); pot.mesh.rotation.z = Math.sin(t * 1.2) * 0.2;
      for (const q of lumps) { const s = 1 + Math.sin(t * 6 + q.x) * 0.03 + q.bump; q.wob.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); }
      for (const p of plats) if (p.wob) { const s = 1 + Math.sin(t * 7 + p.lv) * 0.02 + p.bump; p.wob.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)); }
    });
    w.look(shotAt(levelY(TOP) + 1.6, 13), 0);
  },

  async play(g) {
    const w = g.world, r = g.rng, n = g.players.length, fs: Climber[] = [], blobs: Blob[] = [], patches: Patch[] = [], geese: Goose[] = [];
    let live = false, over = false, clock = 0, outs = 0, champ: Climber | null = null, lead = levelY(0), leadLv = 0, lastSay = -9, camMid = 0, camH = VIEW, hushFor: Climber | null = null, hushAt = -9, dropped = 0, nextGoose = 7, nextToast = 0, rankAt = 0;
    const of = new Map<Player, Climber>(), RUN = 4.3;
    const talk = (key: string, p?: Player, gap = 5) => { if (g.now - lastSay < gap) return; lastSay = g.now; void g.say(key, p ? { p } : {}).catch(() => {}); };
    const pace = (f: Climber) => RUN * (0.45 + 0.55 * f.p.body.stride) * (1 + clamp(clock / 60) * 0.18);
    const alive = () => fs.filter(f => f.st !== 'swim');
    const halfW = () => (camH * 16) / 18;

    // ---- everybody on the ground floor, the leaders of the evening a ledge or two up
    const byScore = [...g.players].sort((a, b) => b.score - a.score), scored = byScore[0]!.score > byScore[byScore.length - 1]!.score;
    const start = (p: Player) => { const i = byScore.indexOf(p); return !scored ? 0 : i === 0 ? (n > 3 ? 2 : 1) : i < Math.min(3, n / 3) ? 1 : 0; };
    r.shuffle(g.players).forEach((p, i) => {
      const u = w.puppet(p), lv = start(p); u.scale = SC;
      const row = plats.filter(q => q.lv === lv), on = r.pick(row), x = lv ? on.x + r.range(-0.3, 0.3) * on.w : (n === 1 ? 0 : -8.8 + (17.6 * i) / (n - 1)), lane = ((i % 3) - 1) * 0.62;
      const f: Climber = { p, u, st: 'run', x, y: levelY(lv), vx: 0, vy: 0, dir: i % 2 ? 1 : -1, lane, z: lane, on, lv, from: levelY(lv), best: lv, t: 0, drop: 0, skip: null, safe: 0, slip: 0, buf: -9999, past: [], ox: 0, oy: 0, lives: 1, dips: 0, out: 0, how: 0, why: '', by: null, byAt: -9, reload: 0, paid: 0, named: 0, knocks: 0, coat: 0, falls: 0, note: '', spin: 0, think: r.range(0.1, 1), err: 0 };
      u.place(x, f.y, f.z); u.face = f.dir; u.mood = 'run'; fs.push(f); of.set(p, f);
    });
    g.pads({ k: 'btn', mode: 'tap', label: 'JUMP!', sub: 'Have a practice', tone: '#23994a', note: 'Find yourself on the TV' });

    // ---------------------------------------------------------------- what can happen to a contestant
    const shame = (f: Climber, how: number, why: string) => { if (how < f.how) return; f.how = how; f.why = why; gooThen.set(f.p, goo); g.moment(f.p, how); };
    const jump = (f: Climber, power = 1, late = false) => {
      f.from = f.y; f.on = null; f.st = 'air'; f.vx = f.dir * pace(f); f.vy = (live ? VJ : VJ * 0.55) * power; f.skip = null; f.slip = 0; f.buf = -9999;
      f.u.punch(0.28); g.play('jump', { vol: n > 12 ? 0.18 : 0.35, pan: f.x / 14, rate: 1.25 - (f.p.body.heft - 1) }); if (!late) w.bits.burst('puff', f.x, f.y + 0.1, f.z, 2, { speed: 1.5, size: 0.2 });
      // the last leap: everybody holds their breath
      if (live && !champ && f.lv === TOP - 1 && power === 1 && g.now - hushAt > 3.5) { const th = plats[plats.length - 1]!; if (Math.abs(f.x + f.vx * AIR - th.x) < 3.4) { hushFor = f; hushAt = g.now; w.slow = 0.32; g.sound.dip(0.12, 0.15); g.play('ooh', { rate: 0.8 }); g.play('roll', { vol: 0.6 }); w.tag(f.u, f.p.name, { c: f.p.c, secs: 2.4, size: 1.3 }); f.named = g.now + 2.5; } }
    };
    const breathe = () => { if (!hushFor) return; hushFor = null; w.slow = 1; g.sound.dip(1, 0.3); };
    const knock = (f: Climber, o: { vx: number; vy: number; drop: number; by?: Climber; how: number; why: string; word: string; sub: string }) => {
      if (f.st === 'under' || f.st === 'swim' || f.st === 'throne' || f.st === 'tumble' || clock < f.safe) return false;
      if (hushFor === f) breathe();
      f.st = 'tumble'; f.from = f.y; f.on = null; f.vx = o.vx; f.vy = o.vy; f.drop = o.drop; f.skip = null; f.spin = (o.vx >= 0 ? -1 : 1) * r.range(8, 13); if (o.by) { f.by = o.by; f.byAt = clock; }
      f.u.flash = 0.5; f.u.punch(-0.35); g.hit(f.u, 1); g.fx(f.p, { m: o.word, sub: o.sub, v: [90, 40, 60], s: 'hurt', ms: 1100, f: f.p.c }); if (n > 12) w.tag(f.u, f.p.name, { c: f.p.c, secs: 1.6, size: 0.9 });
      f.knocks++; const many = 2.4 + f.knocks * 0.5; if (f.knocks > 2 && many > o.how) shame(f, many, `Knocked off the tower ${words(f.knocks)} times`); else shame(f, o.how, o.why); return true;
    };
    const swallow = (f: Climber) => {
      if (hushFor === f) breathe();
      const floors = Math.round((f.from - goo) / STEP); f.on = null; f.vx = 0; f.coat = 1;
      w.bits.burst('drop', f.x, goo + 0.3, 2.4, n > 12 ? 12 : 22, { colours: GOO, speed: 5, up: 8, size: 0.34 }); g.play('splash', { pan: f.x / 14, vol: 0.8 }); w.shake(0.12);
      if (f.by && clock - f.byAt < 3.5 && f.by !== f && f.by.paid < 4) { f.by.paid++; g.bonus(f.by.p, 50, `Custarded ${f.p.name}`); }
      if (f.st === 'tumble' || f.st === 'air') { if (floors >= 3) shame(f, 3 + floors, `Fell ${words(floors)} floors, straight into the custard`); }
      f.dips++; if (clock < MERCY || f.lives > 0) { if (clock >= MERCY) f.lives--; f.st = 'under'; f.t = 0.95; f.y = goo - 3; g.fx(f.p, { m: 'GLUG!', sub: 'Wait for it', v: [160], s: 'thud', ms: 900, f: '#ffdf6b' }); shame(f, 1.4 + f.dips * 0.45, f.dips > 2 ? `The custard gave them back ${words(f.dips)} times` : 'Even the custard would not keep them'); return; }
      f.st = 'swim'; f.out = ++outs; f.t = 0; f.reload = 0.6; f.dir = f.x > 0 ? -1 : 1; f.spin = 0;
      g.pad(f.p, { k: 'btn', mode: 'tap', label: 'FIRE!', sub: 'Custard goes straight up', tone: '#f5b52e', meter: 1, note: 'Wait until somebody is above you' });
      g.fx(f.p, { m: 'SPLOSH!', sub: 'Now fire custard at them!', v: [120, 40, 60], s: 'hurt', ms: 1700, f: '#ffdf6b' }); if (outs === 1) shame(f, 2.5, 'First to be a pudding'); g.spot(f.p, f.p.name, 1.6); f.named = g.now + 1.7; talk('climb.in', f.p, 4.5);
    };
    const land = (f: Climber, p: Plat) => {
      const floors = Math.round((f.from - p.y) / STEP), hard = f.vy; f.y = p.y; f.on = p; f.lv = p.lv; f.vy = 0; f.skip = null; f.spin = 0; f.slip = 0; if (hushFor === f && p.lv < TOP) { breathe(); if (p.lv < TOP - 1) { talk('climb.miss', undefined, 2.5); shame(f, 6 + floors, 'Missed the throne and landed on a sofa'); } }
      p.bump = -0.3; f.think = f.p.bot ? r.range(0.1, 1) * (1.6 - f.p.bot.speed) + (1 - f.p.bot.skill) * 0.4 : 0; f.err = r.bell() * (1 - (f.p.bot?.skill ?? 1)) * 2.6;
      if (p.lv === TOP) { win(f); return; }
      if (p.kind === 'piano') { g.sound.ladder(Math.floor(((f.x + 10) / 20) * 14), 0.45); w.bits.burst('note', f.x, p.y + 0.5, 1, 2, { up: 4 }); }
      else if (p.kind === 'bath') { g.play('squeak', { vol: 0.35, pan: f.x / 14 }); w.bits.burst('snow', f.x, p.y + 0.2, 0.8, 5, { colours: ['#ffffff', '#dff4fa'], speed: 2, up: 3 }); }
      if (p.kind === 'wafer' && p.crack <= 0) { p.crack = 1.15; g.play('crack', { vol: 0.4, pan: f.x / 14 }); }
      if (floors >= 2) { f.st = 'down'; f.t = 0.55 + Math.min(0.4, floors * 0.08); f.falls += floors; f.u.punch(-0.6); g.hit(f.u, floors >= 4 ? 2 : 1); g.play(floors >= 4 ? 'crash' : 'thud', { pan: f.x / 14 }); g.play('splat', { vol: 0.5, delay: 0.05 }); if (floors >= 3) { shame(f, 2 + floors, `Fell ${words(floors)} floors and bounced`); talk('climb.fall', f.p, 6); g.spot(f.p, f.p.name, 1.5); f.named = g.now + 1.6; } return; }
      if (f.drop > 0 || f.st === 'tumble') { f.st = 'down'; f.t = 0.45; f.u.punch(-0.5); g.play('thud', { vol: 0.5, pan: f.x / 14 }); return; }
      f.st = 'run'; f.u.punch(clamp(hard * 0.012, -0.4, -0.12)); g.play('land', { vol: n > 12 ? 0.12 : 0.25, pan: f.x / 14 });
      if (p.lv > f.best) { f.best = p.lv; }
      if (p.kind === 'jelly' && live) { f.safe = Math.max(f.safe, clock + 0.3); p.bump = -0.5; g.play('boing', { vol: 0.7, pan: f.x / 14 }); jump(f, 1.42); f.u.punch(0.5); return; }
      if (g.ms - f.buf < 190) jump(f);
    };
    const under = (f: Climber, was: number) => { if (f.vy > 0) return null; for (const p of plats) if (p.gone <= 0 && p !== f.skip && was >= p.y - 0.02 && f.y <= p.y && Math.abs(f.x - p.x) < p.w / 2 + 0.22) return p; return null; };

    /** one step of one body */
    const step = (f: Climber, dt: number) => {
      if (f.st === 'run') {
        const p = f.on!, v = pace(f) * (f.slip > 0 ? 2.1 : 1); f.slip -= dt; f.x += (f.dir * v + p.vx) * dt; f.y = p.y; f.vx = f.dir * v;
        const rel = f.x - p.x, end = p.w / 2 - 0.3;
        if (p.gone > 0) { f.on = null; f.st = 'air'; f.from = f.y; f.vy = 0; f.vx *= 0.3; }
        else if (rel * f.dir > end) { if (f.slip > 0) { if (rel * f.dir > end + 0.6) { f.on = null; f.st = 'air'; f.from = f.y; f.vy = 2; shame(f, 2.2, 'Slipped on custard and simply left'); } } else { f.dir = -f.dir; f.x = p.x + end * -f.dir; } }
      } else if (f.st === 'air' || f.st === 'tumble') {
        const was = f.y; f.vy -= G * dt * (f.st === 'tumble' ? 0.8 : 1); f.vy = Math.max(f.vy, -21); f.y += f.vy * dt; f.x += f.vx * dt;
        // falling past the side of the tower: the draught carries you back in
        if (Math.abs(f.x) > EDGE - 0.6 && f.vy < 0) { f.x = damp(f.x, Math.sign(f.x) * (EDGE - 1.4), 4, dt); f.vx *= 1 - 3 * dt; } f.x = clamp(f.x, -EDGE - 1.5, EDGE + 1.5);
        const p = under(f, was); if (p) { if (f.st === 'tumble' && f.drop > 0 && p.y - STEP > goo) { f.drop--; f.y = p.y; f.vy = STEP * 2.2; f.vx = r.range(-3.5, 3.5); f.spin = -f.spin; f.skip = p; f.u.punch(-0.45); p.bump = -0.3; g.play(r.pick(['boing', 'thud', 'squeak'] as const), { vol: 0.45, pan: f.x / 14 }); w.bits.burst('puff', f.x, p.y, 1.8, 4); } else land(f, p); }
      } else if (f.st === 'down') { f.t -= dt; const p = f.on; if (p) { f.x += p.vx * dt; if (p.gone > 0) { f.st = 'air'; f.on = null; f.from = f.y; f.vx = 0; } } if (f.t <= 0 && f.st === 'down') { f.st = 'run'; const wet = fs.filter(q => q.st === 'swim').length; f.safe = clock + 1.7 + Math.min(2.6, (wet / Math.max(1, n - wet)) * 0.7); f.drop = 0; f.u.punch(0.25); } }
    };

    // ---------------------------------------------------------------- thumbs
    g.onInput = (p, i) => {
      const f = of.get(p); if (!f || !i.n) return; const t = i.t ?? g.ms;
      if (f.st === 'swim') { fire(f); return; }
      if (over) { f.u.punch(0.4); return; }
      const lag = clamp(g.ms - t, 0, 450); let then: Past | null = null; for (let k = f.past.length - 1; k >= 0; k--) if (f.past[k]!.t <= t) { then = f.past[k]!; break; }
      if (f.st === 'run' && (!then || then.run || lag < 34)) {
        // rewind to where they were when the thumb came down, jump there, and catch up
        if (then?.on && then.on.gone <= 0 && lag >= 34) { const ox = f.x, oy = f.y; f.x = then.x; f.y = then.y; f.dir = then.dir; f.on = then.on; f.lv = then.on.lv; jump(f, 1, true); for (let q = lag / 1000; q > 0; q -= 1 / 60) step(f, Math.min(q, 1 / 60) * w.slow); f.ox += ox - f.x; f.oy += oy - f.y; } else jump(f);
      } else if (f.st === 'run' && then && lag >= 34) jump(f); else f.buf = t;
    };
    // a dollop with a tail: the tail points away from where it is going
    const ballGeo = new THREE.SphereGeometry(0.4, 14, 12); { const a = ballGeo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < a.count; i++) { const y = a.getY(i) / 0.4; if (y < 0) { const k = 1 - 0.72 * (-y) ** 1.2; a.setXYZ(i, a.getX(i) * k, a.getY(i) * 2.2, a.getZ(i) * k); } } ballGeo.computeVertexNormals(); }
    const patchGeo = new THREE.CylinderGeometry(0.85, 0.95, 0.09, 18), gooM = paint('#ffd84f', 0.35);
    const fire = (f: Climber) => {
      if (f.reload > 0 || blobs.length > 34) return; const crowd = fs.filter(q => q.st === 'swim').length; f.reload = 0.85 + Math.min(1.5, crowd * 0.07);
      const o = new THREE.Mesh(ballGeo, gooM); o.castShadow = true; w.set.add(o); const h = STEP * r.range(3.1, 4.2); blobs.push({ by: f, o, x: f.x, y: goo + 1.2, vy: Math.sqrt(2 * 20 * h), top: goo + h }); f.u.punch(0.45); f.t = 0.3; g.play('pop', { vol: 0.35, pan: f.x / 14, rate: 0.7 }); w.bits.burst('drop', f.x, goo + 0.6, 2.6, 4, { colours: GOO, speed: 2, up: 5 });
      g.up(f.p, { meter: 0, label: 'Loading' });
    };

    // ---------------------------------------------------------------- robots
    g.botPlay = (p, dt, send) => {
      const f = of.get(p), b = p.bot!; if (!f || p.pad?.k !== 'btn') return false;
      f.think -= dt; if (f.think > 0 || over) return true;
      if (f.st === 'swim') { if (f.reload > 0) return true; const near = fs.some(q => (q.st === 'run' || q.st === 'air') && Math.abs(q.x + q.vx * 0.35 - f.x) < 0.5 + (1 - b.skill) * 1.6 && q.y - goo < STEP * 3.6); if (near || r.chance(dt * 0.4)) { send({ n: 1, t: g.ms }); f.think = r.range(0.1, 0.5) + (1 - b.speed) * 0.6; } return true; }
      if (f.st !== 'run') return true;
      if (!live) { if (r.chance(dt * 0.5)) send({ n: 1, t: g.ms }); return true; }
      const at = f.x + f.dir * pace(f) * AIR + f.err, ok = plats.some(q => q.lv === f.lv + 1 && q.gone <= 0 && Math.abs(q.x + q.vx * AIR * 0.8 - at) < q.w / 2 - 0.15);
      if (ok || r.chance((1 - b.skill) * 0.5 * dt)) { send({ n: 1, t: g.ms }); f.think = 0.15; } return true;
    };

    // ---------------------------------------------------------------- the judges' piano
    const piano = { st: 'hang' as 'hang' | 'aim' | 'fall' | 'float' | 'gone', x: 0, y: 0, vy: 0, t: 0, hit: new Set<Climber>(), bx: -15, by: levelY(3), last: 0 };
    const sent = (what: string) => g.traps.filter(t => t.what === what).map(t => t.p), geeseBy = r.shuffle(sent('goose')), pianosBy = r.shuffle(sent('piano')); let pianoBy: Player[] = [];
    const dropPiano = () => { pianoBy = pianosBy.filter((_, i) => i % 3 === dropped); dropped++; if (pianoBy.length) g.fx(pianoBy, { m: 'YOUR PIANO!', sub: 'Look at the TV', v: [60, 40, 60], ms: 1400 }); const top = [...fs].filter(f => f.st === 'run' || f.st === 'air').sort((a, b) => b.y - a.y).slice(0, 3); piano.x = clamp(top.length ? r.pick(top).x : 0, -7, 7); piano.st = 'aim'; piano.t = 2.3; piano.hit.clear(); g.play('creak'); g.play('creak', { delay: 0.7 }); w.tag(pianoU, pianoBy.length ? `Piano, by ${pianoBy.map(q => q.name).join(' and ')}` : 'Help', { c: pianoBy[0]?.c ?? '#e5342b', secs: 3.4, size: 1.2 }); };

    // ---------------------------------------------------------------- everything, every frame
    g.during(real => {
      const dt = real * w.slow; if (live && !over) clock += dt;
      // ---- ledges
      for (const p of plats) {
        if (p.amp) { const x = p.home + Math.sin(clock * ((Math.PI * 2) / p.per) + p.ph) * p.amp; p.vx = dt > 0 ? (x - p.x) / dt : 0; p.x = x; }
        p.bump = damp(p.bump, 0, 7, dt);
        if (p.crack > 0) { p.crack -= dt; if (p.crack <= 0) { p.gone = 3.2; p.fall = 0; g.play('crash', { vol: 0.4, pan: p.x / 14 }); for (let i = 0; i < 4; i++) w.bits.burst('paper', p.x + (i / 3 - 0.5) * p.w, p.y, 1, 3, { colours: ['#dca65c', '#b57f3a', '#fff3d6'], speed: 3 }); } }
        if (p.gone > 0) { p.gone -= dt; p.fall += dt; }
        const shake = p.crack > 0 ? Math.sin(clock * 60) * 0.06 : 0; p.o.position.set(p.x + shake, p.gone > 0 ? p.y - 13 * p.fall * p.fall : p.y + (p.wob ? 0 : p.bump * 0.35), 0); p.o.rotation.z = p.gone > 0 ? p.fall * 0.7 : shake * 0.2; p.o.visible = p.gone <= 0 || p.fall < 1.6;
        if (p.gone > 0 && p.gone < 0.35) { p.o.visible = true; p.o.rotation.z = 0; p.o.position.y = p.y - 0.8 * (p.gone / 0.35); }
      }
      // ---- bodies
      for (const f of fs) {
        if (f.st === 'under') { f.t -= dt; f.y = goo - 3; f.x = damp(f.x, clamp(f.x, -8, 8), 3, dt); if (r.chance(dt * 14)) w.bits.burst('snow', f.x, goo + 0.1, 2.4, 1, { colours: GOO, speed: 1, up: 2.5, size: 0.4 }); if (f.t <= 0) { f.st = 'air'; f.y = goo - 0.2; f.from = goo; f.vy = Math.sqrt(2 * G * STEP * r.range(2.6, 3.3)); f.vx = -Math.sign(f.x || 1) * r.range(0.4, 3); f.dir = f.vx > 0 ? 1 : -1; f.safe = clock + 3; f.spin = 9; w.bits.burst('drop', f.x, goo + 0.3, 2.4, 14, { colours: GOO, speed: 4, up: 13, size: 0.34 }); g.play('deflate', { rate: 0.55, vol: 0.9, pan: f.x / 14 }); g.play('bubble'); g.fx(f.p, { m: 'BUUURP!', sub: 'Second chance. Go!', v: [40, 30, 140], s: 'pop', ms: 1200, f: '#23994a' }); w.tag(f.u, f.p.name, { c: f.p.c, secs: n > 12 ? 2 : Infinity }); talk('climb.burp', f.p, 6); } }
        else if (f.st === 'swim') { f.t -= dt; f.x += f.dir * 3.1 * (0.45 + 0.55 * f.p.body.stride) * dt; if (Math.abs(f.x) > EDGE) f.dir = f.x > 0 ? -1 : 1; f.y = damp(f.y, goo - 0.95 * SC, 9, dt); if (f.reload > 0) { f.reload -= dt; if (f.reload <= 0) g.up(f.p, { meter: 1, label: 'FIRE!' }); } }
        else if (f.st !== 'throne') { step(f, dt); if (f.y < goo - 0.25 && (f.st === 'run' || f.st === 'down' || f.vy < 0) && !over) swallow(f); }
        f.past.push({ t: g.ms, x: f.x, y: f.y, dir: f.dir, on: f.on, run: f.st === 'run' }); if (f.past.length > 60) f.past.shift();
      }
      // ---- landing on heads, bowling each other over
      for (const a of fs) {
        if (a.st === 'air' && a.vy < -3 && live) { for (const b of fs) if (b !== a && b.st === 'run' && Math.abs(a.lane - b.lane) < 0.1 && Math.abs(a.x - b.x) < 0.62 * SC && a.y > b.y + 1.0 * SC && a.y < b.y + 1.75 * SC && clock > b.safe - 1) { a.from = a.y; a.vy = VJ * 0.92; a.u.punch(0.4); b.st = 'down'; b.t = 0.4; b.safe = clock + 1.5; b.u.punch(-0.85); g.play('boing', { vol: 0.5, pan: a.x / 14, rate: 1.2 }); w.bits.burst('star', a.x, b.y + 1.6 * SC, 1.4, 4, { speed: 3, up: 3 }); g.fx(b.p, { m: 'BOINK!', sub: `${a.p.name} used your head`, v: [60], ms: 800 }); break; } }
        if (a.st === 'tumble' && Math.abs(a.vy) > 3) for (const b of fs) if (b !== a && b.st === 'run' && Math.abs(a.x - b.x) < 0.75 * SC && Math.abs(a.y - b.y) < 1.1 * SC) { if (knock(b, { vx: a.vx * 0.7 + r.range(-2, 2), vy: 7, drop: 0, by: a.by ?? undefined, how: 1.8, why: `Knocked over by a falling ${a.p.name}`, word: 'OOF!', sub: `${a.p.name} fell on you` })) g.play('thud', { vol: 0.6, pan: a.x / 14 }); }
      }
      // ---- custard on its way up
      for (const b of [...blobs]) {
        b.vy -= 20 * dt; b.y += b.vy * dt; b.o.position.set(b.x, b.y, 1.75); b.o.scale.set(1, clamp(b.vy * 0.12, -1, 1), 1); if (r.chance(dt * 7)) w.bits.burst('drop', b.x, b.y - 0.5, 1.75, 1, { colours: GOO, speed: 0.6, up: 0, size: 0.22 }); let dead = b.y < goo;
        for (const f of fs) if (!dead && (f.st === 'run' || f.st === 'air') && Math.abs(f.x - b.x) < 0.75 * SC && b.y > f.y - 0.2 && b.y < f.y + 1.9 * SC && clock > f.safe) { dead = true; if (hushFor === f) continue; if (knock(f, { vx: r.range(-3, 3), vy: 8, drop: f.p.body.heft > 1.1 ? 0 : 1, by: b.by, how: 2.1, why: `Shot off the tower by ${b.by.p.name}`, word: 'SPLAT!', sub: `${b.by.p.name} did that` })) { f.coat = 1; g.play('splat', { pan: f.x / 14 }); w.bits.burst('splat', f.x, f.y + 1, 1.9, 6, { colours: GOO, speed: 4, size: 0.45 }); g.fx(b.by.p, { m: 'GOT THEM!', sub: f.p.name, v: [30, 30, 30], s: 'pop', ms: 800 }); if (g.now > nextToast) { nextToast = g.now + 1.2; w.tag(f.u, `${b.by.p.name} did this!`, { c: b.by.p.c, secs: 1.5 }); f.named = g.now + 1.5; } } }
        if (!dead && champ && Math.abs(b.x) < 0.9 && Math.abs(b.y - champ.y - 1) < 1) { dead = true; champ.coat = 1; champ.u.punch(-0.3); g.play('splat'); w.bits.burst('splat', 0, b.y, 1.6, 6, { colours: GOO, speed: 4, size: 0.4 }); }
        if (!dead && b.vy < -1) for (const p of plats) if (p.gone <= 0 && p.lv < TOP && p.kind !== 'jelly' && b.y <= p.y + 0.1 && b.y > p.y - 0.7 && Math.abs(b.x - p.x) < p.w / 2 - 0.5) { dead = true; g.play('splat', { vol: 0.3, pan: b.x / 14 }); if (patches.length < 12) { const o = new THREE.Mesh(patchGeo, gooM); o.receiveShadow = true; w.set.add(o); patches.push({ on: p, dx: b.x - p.x, left: 5.5, o }); } break; }
        if (dead) { b.o.removeFromParent(); blobs.splice(blobs.indexOf(b), 1); w.bits.burst('drop', b.x, b.y, 1.8, 4, { colours: GOO, speed: 2.5, up: 3 }); }
      }
      for (const q of [...patches]) { q.left -= dt; const x = q.on.x + q.dx, k = clamp(q.left * 2); q.o.position.set(x, q.on.o.position.y + 0.04, 0.1); q.o.scale.set(k * 1.1, 1, k * 1.25); if (q.left <= 0 || q.on.gone > 0 || q.on.y < goo) { q.o.removeFromParent(); patches.splice(patches.indexOf(q), 1); continue; } for (const f of fs) if (f.st === 'run' && f.on === q.on && f.slip <= 0 && clock > f.safe && Math.abs(f.x - x) < 0.6) { f.slip = 0.75; f.safe = clock + 1.6; g.play('slide', { vol: 0.5, pan: f.x / 14 }); g.play('squeak', { vol: 0.3 }); g.fx(f.p, { m: 'WHOOPS!', v: [40, 20, 40], ms: 600 }); } }
      // ---- geese
      if (live && !champ && clock > nextGoose) { const by = geeseBy.shift(); nextGoose = clock + lerp(7, 4, clamp(clock / 45)) * (geeseBy.length ? 0.7 : 1); const few = fs.filter(f => (f.st === 'run' || f.st === 'air') && f.p !== by).sort((a, b) => b.lv - a.lv), t = few[Math.min(few.length - 1, r.int(0, 2))]; if (by && !(t && geese.length < 3)) geeseBy.unshift(by); if (t && geese.length < 3) { const u = w.extra(GOOSE, '#ff7f1f'), dir = r.chance(0.5) ? 1 : -1; u.scale = 0.85; u.mood = 'flail'; u.face = dir; const go: Goose = { u, x: -dir * (halfW() - 1.4), y: Math.max(levelY(Math.max(1, t.lv)) + 0.15, goo + STEP * 0.7), dir, wait: by ? 1.6 : 1.25, hit: false, by }; if (by) g.fx(by, { m: 'YOUR GOOSE!', sub: 'Look at the TV', v: [60, 40, 60], ms: 1400 }); u.place(go.x - dir * 4, go.y, 1.5); geese.push(go); w.tag(u, by ? `Goose, by ${by.name}` : 'HONK!', { c: by?.c ?? '#e5342b', secs: by ? 2.6 : 1.4, size: 1.1 }); g.play('horn', { rate: 1.5, vol: 0.7, pan: -dir * 0.8 }); g.play('horn', { rate: 1.7, vol: 0.7, delay: 0.5, pan: -dir * 0.8 }); } }
      for (const q of [...geese]) {
        q.wait -= dt; const u = q.u; if (q.wait > 0) { const x = q.dir * -(halfW() - 1.6); u.x = damp(u.x, x, 6, dt); q.x = u.x; } else { q.x += q.dir * 13 * dt; u.x = q.x; if (q.wait > -0.05) g.play('whoosh', { vol: 0.6 }); }
        u.y = q.y + Math.sin(g.now * 9) * 0.18; u.z = 1.5; u.vx = q.wait > 0 ? 0 : q.dir * 13; u.spin = q.wait > 0 ? Math.sin(g.now * 30) * 0.06 : -q.dir * 0.12; if (r.chance(dt * 7)) w.bits.burst('feather', u.x, u.y + 1, 1.5, 1, { colours: ['#ffffff'], speed: 1.5, up: 1 });
        if (q.wait <= 0) for (const f of fs) if ((f.st === 'run' || f.st === 'air') && f !== hushFor && Math.abs(f.x - q.x) < 0.9 && f.y - q.y < 0.85 && f.y - q.y > -1.5 && knock(f, { vx: q.dir * r.range(3, 6), vy: 9, drop: r.int(0, 2), by: q.by && of.get(q.by), how: 2.6, why: q.by ? (q.by === f.p ? 'Attacked by their own goose' : `Lost to a goose sent by ${q.by.name}`) : 'Lost an argument with a goose', word: 'HONK!', sub: q.by ? `${q.by.name} sent that goose` : 'That was a goose' })) { g.play('gasp', { vol: 0.5 }); w.bits.burst('feather', f.x, f.y + 1, 1.7, 8, { colours: ['#ffffff', '#f4f0e6'], speed: 4 }); if (!q.hit) { q.hit = true; talk('climb.goose', undefined, 6); } }
        if (Math.abs(q.x) > halfW() + 5) { w.removePuppet(u); geese.splice(geese.indexOf(q), 1); }
      }
      // ---- jellies with a name on them: walk in and you are thrown out
      for (const q of lumps) {
        q.bump = damp(q.bump, 0, 6, dt); if (q.on.y < goo - 2.5) { q.o.visible = false; continue; } const by = of.get(q.by);
        for (const f of fs) if (f.st === 'run' && f.on === q.on && Math.abs(f.x - q.x) < 1.15 && clock - (q.last.get(f) ?? -9) > 5) { const away = f.x < q.x ? -1 : 1; if (knock(f, { vx: away * r.range(5, 8), vy: 15, drop: 1, by, how: 2.7, why: q.by === f.p ? 'Bounced off their own jelly' : `Bounced off a jelly from ${q.by.name}`, word: 'BOING!', sub: q.by === f.p ? 'That was your jelly' : `${q.by.name} left that there` })) { q.last.set(f, clock); q.bump = -0.55; g.play('boing', { rate: 0.7, pan: q.x / 14 }); w.bits.burst('drop', q.x, q.on.y + 1, 1.6, 8, { colours: ['#d31b8f', '#f56fae'], speed: 4, up: 6 }); if (by && by !== f) g.fx(q.by, { m: 'BOING!', sub: `Your jelly got ${f.p.name}`, v: [30, 30, 30], ms: 1000 }); } }
      }
      // ---- the balloon and its cargo
      const top = camMid + camH / 2; { const aim = piano.st === 'aim', hx = -Math.min(halfW() - 2.6, 15.2), hy = camMid - camH * 0.05; piano.bx = damp(piano.bx, aim ? piano.x : hx, aim ? 2.6 : 1.3, dt); piano.by = damp(piano.by, aim ? top - 1.5 : hy, aim ? 3 : 2, dt); const s = Math.sin(g.now * 1.1); bal.position.set(piano.bx, piano.by + s * 0.25, aim ? 3 : damp(bal.position.z, 1, 1.5, dt)); bal.rotation.z = Math.sin(g.now * 0.9) * 0.03; judgesU.forEach((u, i) => { u.x = piano.bx + (i ? 0.72 : -0.68); u.y = bal.position.y + 0.28; u.z = bal.position.z - 0.15; u.face = piano.bx < 0 ? 1 : -1; u.mood = champ ? 'cheer' : piano.st === 'fall' || piano.st === 'aim' ? 'flail' : 'idle'; }); }
      string.visible = piano.st === 'hang' || piano.st === 'aim';
      if (string.visible) { pianoU.x = piano.bx + Math.sin(g.now * 1.7) * 0.14; pianoU.y = bal.position.y - 4.5; pianoU.z = bal.position.z; pianoU.spin = Math.sin(g.now * 1.7) * 0.07; pianoU.mood = piano.st === 'aim' ? 'flail' : 'float'; pianoU.visible = true; }
      if (live && !champ && piano.st === 'hang' && dropped < 3 && (!dropped || clock - piano.last > 10) && (leadLv >= [8, 15, 22][dropped]! || clock > [22, 38, 54][dropped]!)) dropPiano();
      if (piano.st === 'aim') { piano.t -= dt; if (r.chance(dt * 9)) g.play('creak', { vol: 0.25 }); if (piano.t <= 0 && !champ) { piano.st = 'fall'; piano.y = pianoU.y; piano.vy = 0; piano.last = clock; g.play('crack'); g.play('whistle', { rate: 0.7 }); g.play('gasp'); talk('climb.piano', undefined, 1.5); } }
      else if (piano.st === 'fall') {
        const was = piano.y; piano.vy -= 26 * dt; piano.vy = Math.max(piano.vy, -19); piano.y += piano.vy * dt; pianoU.x = piano.x; pianoU.y = piano.y; pianoU.z = 1.8; pianoU.vy = piano.vy; pianoU.mood = 'flail'; pianoU.spin = Math.sin(piano.y * 0.9) * 0.3;
        for (const p of plats) if (p.y + 0.3 < was && p.y + 0.3 >= piano.y && Math.abs(p.x - piano.x) < p.w / 2 + 1 && p.y > goo) { p.bump = -0.7; g.play('crash', { vol: 0.8, rate: 0.9 + r.next() * 0.3 }); g.sound.ladder(r.int(0, 10), 0.6); g.sound.ladder(r.int(0, 10), 0.6); w.shake(0.34); w.bits.burst('note', piano.x, p.y + 0.6, 2, 6, { colours: ['#1d1a26', '#ffffff', '#ffc61a'], speed: 6, up: 7, size: 0.5 }); w.bits.burst('paper', piano.x, p.y, 2, 8, { colours: ['#c89a62', '#fff3d6', '#b57f3a'], speed: 6, up: 5 }); }
        for (const f of fs) if (!piano.hit.has(f) && (f.st === 'run' || f.st === 'air' || f.st === 'down') && Math.abs(f.x - piano.x) < 1.55 && f.y + 1 > piano.y && f.y < piano.y + 1.6) { piano.hit.add(f); f.safe = 0; if (f.st === 'down') f.st = 'run'; if (knock(f, { vx: r.range(-5, 5), vy: 6, drop: 2, by: pianoBy[0] && of.get(pianoBy[0]), how: 3.6, why: pianoBy[0] ? (pianoBy[0] === f.p ? 'Flattened by their own piano' : `Flattened by a piano from ${pianoBy[0].name}`) : 'Flattened by a falling grand piano', word: 'PLONK!', sub: pianoBy[0] ? `From ${pianoBy[0].name}, with love` : 'That was a piano' })) { f.u.punch(-1.1); g.spot(f.p, f.p.name, 1.6); f.named = g.now + 1.7; } }
        if (piano.y < goo - 0.4) { piano.st = 'float'; piano.t = 7; w.bits.burst('drop', piano.x, goo + 0.4, 2.4, 46, { colours: GOO, speed: 8, up: 13, size: 0.5 }); g.play('splash', { rate: 0.7 }); g.play('bang', { vol: 0.4 }); w.shake(0.4); if (piano.hit.size) w.tag(pianoU, piano.hit.size > 1 ? `Got ${piano.hit.size} of them` : 'Got one', { c: '#1d1a26', secs: 3 }); }
      } else if (piano.st === 'float') { piano.t -= dt; pianoU.mood = 'float'; pianoU.spin = Math.sin(g.now * 1.3) * 0.2; pianoU.vy = 0; pianoU.z = 2.4; pianoU.y = damp(pianoU.y, goo - 1.1, 4, dt); if (piano.t <= 0) { piano.st = 'hang'; g.play('ding', { vol: 0.3 }); } }
      duck.x = Math.sin(g.now * 0.23) * 8; duck.vx = Math.cos(g.now * 0.23) * 1.6; duck.face = duck.vx > 0 ? 1 : -1; duck.y = goo - 0.35 + Math.sin(g.now * 1.9) * 0.1; duck.z = 2.0; duck.spin = Math.sin(g.now * 1.5) * 0.1;

      // ---- the race between the custard and whoever is winning
      const up = alive(); if (up.length) { let hi = -9, lv = 0; for (const f of up) if (f.st !== 'under') { const y = f.on ? f.on.y : Math.min(f.y, levelY(f.lv)); if (y > hi) { hi = y; lv = f.lv; } } if (hi > -9) { lead = hi; leadLv = lv; } }
      if (live && !champ && up.length) {
        const gap = (lead - goo) / STEP, base = STEP * (0.39 + 0.16 * clamp(clock / 45)); let v = clock < 1.5 ? 0.8 : base * (clamp((gap - 0.5) / 3, 0.27, 2) + Math.max(0, gap - 3.1) * 2.4);
        if (clock > 50) v = Math.max(v, STEP * (0.42 + (clock - 50) * 0.05)); goo += v * dt;
      }
      // ---- camera
      if (live && !champ) { const hi = lead + STEP * 1.6, lo = goo - 2.6, need = clamp(hi - lo, VIEW * 0.85, VIEW * 1.28); camH = damp(camH, need, 1.6, dt); const mid = Math.max(hi - camH / 2, lo + camH / 2); camMid = damp(camMid, mid, 2.8, dt); const q = hushFor as Climber | null; if (q) w.chase(shotAt(lerp(camMid, q.y + 1.5, 0.75), camH * 0.62, q.x * 0.5), 4); else w.chase(shotAt(camMid, camH), 5); }

      // ---- puppets
      for (const f of fs) {
        const u = f.u, busy = f.st; f.ox = damp(f.ox, 0, 13, dt); f.oy = damp(f.oy, 0, 13, dt); const wantZ = busy === 'tumble' ? 1.9 : busy === 'swim' ? 2.35 + f.lane * 0.5 : busy === 'under' || (busy === 'air' && f.spin) ? 2.1 : busy === 'throne' ? 0.35 : f.lane; f.z = damp(f.z, wantZ, 12, dt);
        u.x = f.x + f.ox; u.y = f.y + f.oy; u.z = f.z; u.vx = busy === 'run' ? f.vx : busy === 'air' ? f.vx * 0.6 : busy === 'swim' ? f.dir * 1.5 : 0; u.vy = f.vy; u.visible = busy !== 'under';
        if (busy !== 'tumble' && busy !== 'throne') u.face = f.dir; u.spin = busy === 'tumble' ? u.spin + f.spin * dt : busy === 'air' && f.spin ? u.spin + f.spin * dt : damp(wrap(u.spin), f.slip > 0 ? f.dir * 0.5 : busy === 'down' ? 0 : 0, 12, dt); if (busy === 'air' && f.spin && f.vy < -4) f.spin = 0;
        u.mood = busy === 'run' ? (f.slip > 0 ? 'sit' : 'run') : busy === 'air' ? (f.from - f.y > STEP * 1.3 || f.spin ? 'flail' : 'air') : busy === 'tumble' ? 'flail' : busy === 'down' ? (f.t > 0.2 ? 'dizzy' : 'brace') : busy === 'swim' ? (f.t > 0 ? 'cheer' : 'float') : u.mood;
        if (busy === 'down' && r.chance(dt * 5)) w.bits.burst('star', u.x, u.y + 2 * SC, u.z + 0.2, 1, { speed: 1.2, up: 1.5, size: 0.2 });
        f.coat = busy === 'swim' ? 1 : Math.max(0, f.coat - dt * 0.12); u.flashColour.set('#ffd84f'); u.flash = damp(u.flash, f.coat * (busy === 'swim' ? 0.1 : 0.2), 6, dt); if (f.coat > 0.2 && busy !== 'swim' && r.chance(dt * 3)) w.bits.burst('drop', u.x, u.y + 0.6, u.z + 0.2, 1, { colours: GOO, speed: 0.6, up: 0.4, size: 0.2 });
      }
      if (n <= 12) for (const f of fs) if (f.named && g.now > f.named) { f.named = 0; w.tag(f.u, f.p.name, { c: f.p.c }); }
      // ---- phones and names, once a second
      if (live && !champ && g.now > rankAt) {
        rankAt = g.now + 1; const list = [...up].sort((a, b) => b.lv - a.lv || b.y - a.y);
        list.forEach((f, i) => { const near = f.y - goo < STEP * 0.9 && f.st !== 'under', note = near ? 'CUSTARD! CUSTARD!' : `You are ${ordinal(i + 1)} of ${n}`; if (note !== f.note) { f.note = note; g.up(f.p, { note, sub: near ? 'Get up there!' : i === 0 ? 'You are winning!' : 'Land on the ledge above', tone: near ? '#d8392f' : '#23994a' }); if (near) g.fx(f.p, { v: [30, 30, 30] }); } });
        if (n > 12) for (const f of list.slice(0, 4)) w.tag(f.u, f.p.name, { c: f.p.c, secs: 1.4, size: 0.9 });
      }
    });

    // ---------------------------------------------------------------- somebody sits down
    const win = (f: Climber) => {
      if (champ) { f.st = 'down'; f.t = 9; return; } champ = f; over = true; w.slow = 1; hushFor = null; g.sound.dip(1, 0.2); f.st = 'throne'; f.x = 0; f.vx = 0; f.vy = 0; f.spin = 0; f.y = levelY(TOP) + 0.72; f.dir = 1; f.u.face = 1; f.u.spin = 0; f.u.mood = 'cheer'; f.u.punch(-0.7); f.oy = 1.4;
      g.hit(f.u, 3, f.p.c); w.punch(1.2); g.play('win'); g.play('cheer'); g.play('fanfare', { delay: 0.35 }); w.bits.confetti(0, levelY(TOP) + 9, 3, 18, 240); w.tag(f.u, f.p.name, { c: f.p.c, size: 1.6 });
      g.fx(f.p, { m: 'THE THRONE!', sub: 'You did it!', f: '#ffc61a', v: [80, 40, 80, 40, 240], s: 'win', ms: 3000 }); w.look(shotAt(levelY(TOP) + 2.4, 10.2), 0.9);
    };

    // ---------------------------------------------------------------- the running order
    camMid = goo - 2.6 + camH / 2; g.play('chime'); g.play('ooh', { delay: 0.3 }); await g.wait(0.9);
    g.play('whoosh', { rate: 0.6 }); w.look(shotAt(camMid, camH), 2.1); await g.wait(1.7); w.tagAll(g.players);
    await g.wait(n > 12 ? 1.1 : 0.5); g.hud.prompt('Tap to jump!', 'Get to the throne before the custard gets you', false);
    await g.countdown('CLIMB!'); live = true; w.chase(shotAt(camMid, camH), 5); g.ups({ sub: 'Land on the ledge above', note: 'Go go go!' }); g.play('bubble'); g.later(2.2, () => g.hud.prompt(null)); g.later(2.6, () => talk('climb.up'));
    let near = false, tagged = 0;
    await g.loop(() => {
      g.sound.hurry(1 + clamp(leadLv / TOP) * 0.14);
      if (!near && leadLv >= TOP - 2) { near = true; talk('climb.near', undefined, 2); g.play('drum'); }
      if (n > 12 && tagged < 2 && leadLv >= 6 + tagged * 6) { tagged++; for (const f of alive()) w.tag(f.u, f.p.name, { c: f.p.c, secs: 2.2, size: 0.72 }); }
      return !!champ || !alive().length;
    });

    // ---- nobody made it: the custard chooses its favourite
    if (!champ) {
      over = true; const last = [...fs].sort((a, b) => b.out - a.out)[0]!; g.sound.dip(0.1, 0.2); g.hud.prompt(null); await g.wait(0.5); await g.hush(1.3);
      const y0 = goo, y1 = levelY(TOP) + 3.2; last.st = 'throne'; last.u.mood = 'flail'; geyser.visible = true; g.play('splash', { rate: 0.6 }); g.play('bubble'); g.play('whoosh', { rate: 0.7 }); g.fx(last.p, { m: 'WHOOSH!', sub: 'The custard likes you', v: [200, 40, 200], ms: 1600, f: '#ffdf6b' }); w.tag(last.u, last.p.name, { c: last.p.c, size: 1.3 });
      const x0 = last.x; await g.loop((dt, t) => { const k = smooth(t / 1.7), y = lerp(y0, y1, k); last.x = lerp(x0, 0, smooth(k * 1.3)); last.y = y; last.u.spin += dt * 9 * (1 - k); geyser.position.set(last.x, (y0 + y) / 2 - 0.4, 1.4); geyser.scale.set(1 + Math.sin(t * 30) * 0.08, Math.max(0.1, y - y0), 1); w.bits.burst('drop', last.x, y, 2, 2, { colours: GOO, speed: 4, up: 3, size: 0.4 }); w.chase(shotAt(lerp(camMid, levelY(TOP) + 1.6, k), 14), 6); return k >= 1; });
      g.later(0.25, () => { geyser.visible = false; }); win(last);
    }
    const c = champ as unknown as Climber, up = alive().filter(f => f !== c);
    await g.wait(0.55); lastSay = -9; talk('climb.win', c.p, 0); g.hud.prompt(null);
    g.up(c.p, { label: 'HOORAY!', sub: 'You are on the throne', note: 'Champion of all this furniture' }); for (const f of up) g.up(f.p, { note: 'So close!', sub: 'Jump for joy anyway' });
    for (let i = 0; i < 3; i++) { g.later(0.5 + i * 0.75, () => { w.bits.confetti(r.range(-5, 5), levelY(TOP) + 9, 2, 16, 110); g.play('pop'); c.u.punch(0.35); }); }
    g.later(0.9, () => { for (const f of up) if (f.st === 'run') { f.st = 'throne'; f.u.mood = 'cheer'; } });
    // one more guest wants the good seat
    const late = w.extra(GOOSE, '#ff7f1f'); late.scale = 0.72; late.mood = 'flail'; late.face = -1; late.place(13, levelY(TOP) + 6, 0.8);
    g.later(1.0, () => g.play('horn', { rate: 1.5, pan: 0.7 })); await g.wait(1.35); let sat = false;
    await g.loop((_, t) => { const k = clamp(t / 0.75), top = c.u.y + c.u.tall * 0.97; late.x = lerp(13, 0.1, k); late.y = top + (1 - k) * 2 + Math.sin(k * Math.PI) * 1.6; late.vx = -9 * (1 - k); late.spin = 0.15 * (1 - k); if (k >= 1 && !sat) { sat = true; late.mood = 'sit'; c.u.punch(-0.9); late.punch(-0.4); g.play('horn', { rate: 1.6 }); g.play('squeak'); g.play('laugh', { delay: 0.25 }); w.shake(0.2); w.bits.burst('feather', 0, top + 0.6, 1.2, 14, { colours: ['#ffffff', '#f4f0e6'], speed: 4 }); w.untag(c.u); w.tag(late, 'HONK!', { c: '#e5342b', size: 1.3 }); g.fx(c.p, { m: 'HONK!', sub: 'It is your goose now', v: [60, 40, 60], ms: 1500 }); } return t > 2.1; });

    // ---------------------------------------------------------------- decide
    const order = g.rank(p => { const f = of.get(p)!; return f === c ? 1e6 : f.out ? f.out : 1e4 + f.lv * 10 + clamp((f.y - levelY(f.lv)) / STEP, 0, 1); });
    const sad = fs.filter(f => f !== c && f.how > 0).sort((a, b) => b.how - a.how || a.out - b.out)[0] ?? fs.filter(f => f !== c).pop();
    g.finish({ order, best: c.out ? 'Last one swimming, carried up by custard' : c.dips ? `Swallowed ${c.dips === 1 ? 'once' : c.dips === 2 ? 'twice' : words(c.dips) + ' times'}, crowned anyway` : 'Never swallowed once, straight to the throne', worst: sad ? { p: sad.p, why: sad.why || 'Stayed for the custard' } : undefined });
  },
};
const words = (n: number) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export default climb;
