import { clamp, damp, lerp, ordinal, plural, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { h, pic } from '../ui/hud';
import type { Puppet } from '../world/puppet';
import { Fog } from './_derby_fog';
import { buildStreet, GOOSE, LANE, makeCourse, SNAIL, within, type Course, type Set as Street } from './_derby_set';

/**
 * The Derby. The phone is a pair of lungs: hold to run, let go to breathe, hold too long and lie down for a bit.
 * The nearer you are to fainting the faster you go, so the whole race is a bet against your own nerve.
 * After the photo finish everybody who is home cheers for the snail, and the last ones race it for their dignity.
 */
const WALK = 1.7, TOP = 6.2;
/**
 * Everybody's own pair of lungs, the same on the phone and on the stage: seconds of puff, seconds to get it back, seconds of lying down, and how fast they walk while they breathe.
 * The helping hand is for the two things that small children do. Some never let go: longer lungs and shorter naps. Some let go whenever they like: long steps.
 * Both end up in the middle of the field, which has been measured. With more help than this, never letting go wins every race.
 */
const lungs = (g: Game, p: Player) => ({ drain: g.tough(4.2, 3.1, 2.3) * g.kind(p, 1, g.tough(1.05, 1.26, 1.33)), fill: g.tough(1.6, 2, 2.2), faint: g.tough(1.9, 3.2, 4) * g.kind(p, 1, g.tough(0.9, 0.7, 0.64)), walk: g.kind(p, WALK, g.tough(2.6, 2, 1.9)) });

interface Runner {
  p: Player; u: Puppet; x: number; y: number; z: number; v: number; vy: number;
  /** lane they drift back to */ lane: number;
  /** how far back on the grid they stood. Paid back in the first seconds so the grid costs nobody anything */ lag: number;
  /** how far the paper sticks out in front of the feet. Whoever drew a long face wins the photo */ nose: number;
  lung: ReturnType<typeof lungs>; air: number; out: number; held: boolean;
  /** metres that got lost while a message was on its way, or were run too many. Settled in the next half second */ owed: number; /** how the road is underfoot: 1, or less in the mud and the water */ road: number;
  faints: number; pond: boolean; flown: number; caked: boolean;
  coat: number; coatC: string; spin: number; puff: number;
  /** everybody they are tied to, themselves included. Alone unless it is the Three Legged Derby */ team: Runner[]; /** a somersault still to be finished */ roll: number; flat: boolean;
  fly: { t: number; T: number; x0: number; x1: number; h: number; z1: number } | null;
  /** seconds on the race clock when their nose crossed */ done: number; place: number;
}

let street: Street, course: Course, favs: Player[] = [];

/** Who is worth a bet: the people, or for somebody who is here alone the whole field. */
const stable = (g: Game) => (g.people.length > 1 ? g.people : g.players);
const derby: Round = {
  id: 'derby', name: 'The Derby', how: 'Place your bet. Then run, and remember to breathe!', mood: 'nerve', thumb: 'puff', min: 2, max: 40, secs: 65, music: 'race', light: 'day',
  editions: [
    { id: 'fog', name: 'The Foggy Derby', note: 'Thick fog. Look for your own little circle' },
    { id: 'legs', name: 'The Three Legged Derby', note: 'Tied to a neighbour. Faint and get dragged', min: 4 },
    { id: 'back', name: 'The Backwards Derby', note: 'Everybody runs backwards. Bottoms count' },
  ],
  lines: {
    'derby.title': [{ w: 'R', t: 'Four hundred years of history. All of it regrettable.' }, { w: 'D', t: 'Every single one of them forgot to train.' }, { w: 'R', t: 'The sport of kings. Performed by this lot.' }],
    'derby.rule': [{ w: 'D', t: 'Hold to run. Let go to breathe.' }],
    'derby.off': [{ w: 'R', t: 'And they are off! Some of them forwards!' }, { w: 'D', t: 'Look at all those tiny shoes!' }, { w: 'R', t: 'They are running! I use the word loosely.' }, { w: 'D', t: 'Remember to breathe, everybody!' }],
    'derby.faint': [{ w: 'R', t: '{p} has forgotten to breathe.' }, { w: 'R', t: 'A short lie down for {p}.' }, { w: 'D', t: 'Is it nap time already?' }, { w: 'R', t: '{p} is inspecting the road.' }, { w: 'D', t: 'Lungs! We talked about lungs!' }],
    'derby.cake': [{ w: 'R', t: 'That was a wedding cake.' }, { w: 'D', t: 'That cake took them four days!' }, { w: 'R', t: 'The wedding is off. Thank you, {p}.' }, { w: 'R', t: 'Three tiers. Mostly mine.' }],
    'derby.pants': [{ w: 'R', t: 'Those are my pants, {p}.' }, { w: 'D', t: 'Oh, I ironed those!' }, { w: 'R', t: 'I should like them back, {p}.' }],
    'derby.goose': [{ w: 'R', t: 'Who opened the crate?' }, { w: 'D', t: 'Nobody told me there was a goose!' }, { w: 'R', t: 'It was clearly labelled. Nobody reads.' }, { w: 'D', t: 'Run, babies! Run!' }],
    'derby.fling': [{ w: 'R', t: 'The goose has taken {p}.' }, { w: 'D', t: 'That is one way to travel!' }, { w: 'R', t: 'First class goose for {p}.' }, { w: 'R', t: 'The goose is within its rights.' }],
    'derby.photo': [{ w: 'R', t: 'Nobody breathe. That is how we got here.' }, { w: 'D', t: 'Whose nose is that? Is that a nose?' }, { w: 'R', t: 'We shall need the ruler.' }],
    'derby.snail': [{ w: 'R', t: 'And now, the snail.' }, { w: 'D', t: 'I bet my best bow on the snail!' }, { w: 'R', t: 'The snail has trained all year for this.' }, { w: 'D', t: 'Come on, snail! Sorry, everyone else!' }],
    'derby.beaten': [{ w: 'R', t: 'Beaten by a snail. Magnificent, {p}.' }, { w: 'D', t: 'The snail did it! I am crying!' }, { w: 'R', t: 'History will remember {p}.' }, { w: 'R', t: 'In fairness, a very quick snail.' }],
  },

  set(g) {
    const real = stable(g); favs = real.length <= 8 ? [...real] : g.rng.shuffle(real).slice(0, 6);
    course = makeCourse(g.rng, g.edition === 'back' ? 'pond' : undefined, g.span(-1, 0, 1)); street = buildStreet(g, favs, course); grid(g);
    const w = g.world; if (g.edition === 'back') w.light('dusk', { sky: '#ffb08a', spread: 22 }); else w.light('day', { sky: g.edition === 'fog' ? '#dfe2e2' : '#ffe2c4', spread: 22 }); w.look({ x: -4.2, y: 5.6, z: 24, lx: -4.2, ly: 4.3, lz: -2, fov: 28 }, 0);
  },
  play: race,
};
export default derby;

const scaleFor = (n: number) => (n <= 6 ? 1.42 : n <= 12 ? 1.2 : n <= 20 ? 1 : 0.88);

/** Line them up in a grid so that nobody stands behind anybody. */
function grid(g: Game): Runner[] {
  const n = g.players.length, sc = scaleFor(n), legs = g.edition === 'legs', rows = legs ? (n <= 12 ? 2 : 4) : n <= 8 ? 1 : n <= 14 ? 2 : n <= 20 ? 3 : 4, cols = Math.ceil(n / rows), gap = Math.min(2.1 * sc, 13 / cols);
  // tied together, real people come first, so that somebody in the room is dragged by somebody in the room
  const order = legs ? [...g.rng.shuffle(g.people), ...g.players.filter(p => !g.people.includes(p))] : g.rng.shuffle(g.players);
  const rs = order.map((p, i): Runner => {
    const c = Math.floor(i / rows), row = i % rows, u = g.puppet(p); u.scale = sc;
    const z = rows === 1 ? (c % 2 ? 2 : 0) : lerp(LANE - 0.2, rows > 2 ? -3.6 : -2.6, row / (rows - 1)), x = -0.6 - c * gap - (legs ? 0 : (row * gap) / rows), nose = u.w * 0.5 * sc;
    u.place(x, 0, z); u.face = g.edition === 'back' ? -1 : 1; u.mood = 'idle';
    return { p, u, x, y: 0, z, v: 0, vy: 0, lane: rows === 1 ? lerp(-LANE, LANE, (i * 0.618) % 1) : z + g.rng.range(-1, 1), lag: -x, nose, lung: lungs(g, p), air: 1, out: 0, held: false, owed: 0, road: 1, faints: 0, pond: false, flown: 0, caked: false, coat: 0, coatC: '#7d4f30', spin: 0, puff: 0, team: [], roll: 0, flat: false, fly: null, done: 0, place: 0 };
  });
  for (const r of rs) r.team = [r];
  // the odd one out makes a team of three, unless there are only three: that would not be a race
  if (legs) for (let i = 0; i < n; i += 2) { const t = i + 3 === n && n > 3 ? rs.slice(i, i + 3) : rs.slice(i, i + 2), base = clamp(rows === 2 ? lerp(-LANE, LANE, ((i / 2) * 0.618 + 0.1) % 1) : t.reduce((a, r) => a + r.lane, 0) / t.length, -LANE + 0.6 * sc, LANE - 0.4 * sc); t.forEach((r, k) => { r.team = t; r.lane = base + (k - (t.length - 1) / 2) * 1.15 * sc; }); if (t.length === 3) break; }
  return rs;
}

async function race(g: Game) {
  const w = g.world, C = course, S = street, n = g.players.length, sc = scaleFor(n), rs = grid(g), of = new Map(rs.map(r => [r.p, r]));
  let F: number = C.end, T = 0, going = false, home1 = false;
  // how long this street takes compared with the usual one, so that whatever goes by the clock keeps step with it
  const par = (C.end / 134) * g.tough(0.92, 1, 1.1);
  // the closer to fainting the faster, the last ones get a little push, and the snail has better days than others. `loud` is what the cheering is worth to it, in seconds
  const rush = g.tough(0.3, 0.42, 0.55), push = g.tough(0.24, 0.14, 0.06), slime = g.tough(4.3, 5.9, 6.6), loud = g.tough(0.12, 0.3, 0.36);
  const ed = g.edition, back2 = ed === 'back', part = back2 ? 'bottom' : 'nose', folk = rs.filter(r => !g.extra(r.p)), lastReal = (l: Runner[]) => { const z = l[l.length - 1]!; return l.filter(r => !g.extra(r.p) && r.x < z.x + 7).pop() ?? z; };
  const nose = (r: Runner) => r.x + r.nose, running = () => rs.filter(r => !r.done), tagAlways = n <= 12;
  const name = (r: Runner, secs = 1.8, size = 1) => { if (!tagAlways) w.tag(r.u, r.p.name, { c: r.p.c, secs, size }); };

  // ------------------------------------------------------------ the betting
  const all = favs.length === stable(g).length, which = all ? 'Who will win?' : 'Which of these goes furthest?'; // with more runners than places on the board the winner may not be on it
  w.tagAll(g.players, 12); g.hud.prompt(which, 'Back somebody. Nobody will know.', true);
  const bets = await g.choose({ ask: all ? 'Back a winner!' : which, secs: g.span(6, 8, 8), cols: 2, who: g.people, opts: favs.map(p => ({ t: p.name, d: p.look ?? p.d ?? undefined, c: p.c })) });
  const count = favs.map((_, i) => [...bets.values()].filter(v => v === i).length); S.board(count); g.play('stamp'); w.shake(0.12); g.hud.prompt(null);
  g.pads(p => ({ k: 'puff', label: 'RUN!', rest: 'let go to breathe', ...of.get(p)!.lung, lock: true }));
  await g.wait(g.span(1.2, 1.6, 1.6)); // long enough to read the board before a card covers the top of it
  g.hud.prompt('Hold to run. Let go to breathe!', 'Hold too long and you faint', true); if (!g.edition) void g.say('derby.rule').catch(() => {}); // the rule is spoken when it is needed
  const wide = n <= 6 ? 17.5 : n <= 12 ? 19.5 : 23, shot = (cx: number, width = wide) => { const d = width / 0.887; return { x: cx + 1.5, y: 1.6 + d * 0.21, z: d, lx: cx, ly: 1.9 + width * 0.03, lz: 0, fov: 28 }; };
  // where the camera is looking, worked out here and never read back from it: how often a phone draws must not decide who squeaks or which dice are rolled
  let eye = -3, aim = -3, follow = 5, from = 0, gone = 0, glide = 0;
  const look = (s: ReturnType<typeof shot>, secs: number) => { w.look(s, secs); aim = s.lx; glide = secs; gone = 0; if (secs > 0) from = eye; else eye = aim; }, chase = (s: ReturnType<typeof shot>, k: number) => { w.chase(s, k); aim = s.lx; glide = 0; follow = k; };
  /** once at the end of every step, just as the camera does it */ const track = (dt: number) => { if (glide > 0) { gone += dt; eye = lerp(from, aim, smooth(gone / glide)); if (gone >= glide) glide = 0; } else eye = damp(eye, aim, follow, dt); };
  w.look(shot(-3), 1.5); const fog = ed === 'fog' ? new Fog(g) : null; if (fog) { fog.want = 0.55; g.during(dt => fog.draw(dt, rs.map(r => r.u), S.snail, S.goose, S.cheese)); g.play('horn', { rate: 0.5, vol: 0.6 }); } for (const r of rs) r.u.mood = 'brace';
  await g.wait(0.8); await g.countdown('RUN!'); g.hud.prompt(null); if (fog) fog.want = 1;

  // ------------------------------------------------------------ the map along the top: everybody can always find themselves
  const px = (v: number) => g.hud.px(v), MW = 1330, icon = n > 16 ? 58 : 74, pins = new Map<object, HTMLElement>();
  const bar = h('div.card', { style: `position:absolute;left:${px(40)};top:${px(30)};width:${px(MW + 60)};height:${px(104)};opacity:.96` });
  const seg = (a: number, b: number, c: string) => bar.append(h('i', { style: `position:absolute;left:${px(30 + (a / C.end) * MW)};width:${px(((b - a) / C.end) * MW)};top:${px(66)};height:${px(20)};background:${c};border-radius:${px(9)}` }));
  seg(0, C.end, '#e6cfa3'); for (const q of C.mud) seg(...q, '#8b5a34'); seg(...C.shop, '#f3a5b5'); for (const q of C.pond) seg(...q, '#5cb8d6'); seg(C.end - 1.4, C.end, '#d8392f');
  const pin = (key: object, d: Parameters<typeof pic>[0], c: string, size: number, zi: number) => { const cv = pic(d, 110); cv.style.cssText = `max-width:100%;max-height:100%;filter:drop-shadow(0 0 ${px(3)} ${c}) drop-shadow(0 0 ${px(2)} ${c})`; const e = h('div', { style: `position:absolute;left:0;bottom:${px(24)};width:${px(size)};height:${px(size)};margin-left:${px(30 - size / 2)};display:grid;grid-template:100%/100%;place-items:end center;z-index:${zi}` }, cv); pins.set(key, e); bar.append(e); return e; };
  for (const r of rs) pin(r, r.p.look ?? r.p.d, r.p.c, g.extra(r.p) ? icon * 0.75 : icon, 2); pin('snail' as unknown as object, SNAIL, '#37a93c', 60, 1); const gpin = pin('goose' as unknown as object, GOOSE, '#ff8a1f', 88, 60); gpin.style.display = 'none';
  g.hud.layer.append(bar);
  let pinT = 0; const pinTo = (e: HTMLElement, x: number) => { e.style.transform = `translateX(${px(clamp(x / F, -0.01, 1.012) * MW)})`; };
  const movePins = (dt: number) => { pinT -= dt; if (pinT > 0) return; pinT = 0.12; const l = [...rs].sort((a, b) => a.x - b.x); l.forEach((r, i) => { const e = pins.get(r)!; pinTo(e, r.x); e.style.zIndex = String(2 + i); }); pinTo(pins.get('snail' as unknown as object)!, S.snail.x); if (S.goose.visible) { gpin.style.display = 'grid'; pinTo(gpin, S.goose.x); } };

  // every phone knows how its owner is doing, and in a crowd the names take turns
  let tellT = 7, nameT = 2; const told = new Map<Runner, number>(), called = new Map<Runner, number>();
  const tellPlaces = (dt: number) => { tellT -= dt; if (tellT > 0 || !going || home1) return; tellT = 1.4; [...rs].sort((a, b) => b.x - a.x).forEach((r, i) => { if (told.get(r) === i || r.p.bot) return; told.set(r, i); g.up(r.p, { sub: `You are ${ordinal(i + 1)}` }); }); };
  const callNames = (dt: number) => { nameT -= dt; if (tagAlways || nameT > 0 || home1) return; nameT = 1.1; const l = rs.filter(r => !r.done && Math.abs(r.x - eye) < wide * 0.45).sort((a, b) => (called.get(a) ?? 0) - (called.get(b) ?? 0)), out: Runner[] = []; for (const r of l) if (out.length < 4 && out.every(q => Math.abs(q.x - r.x) > 2.6 || Math.abs(q.z - r.z) > 2.6)) out.push(r); for (const r of out) { called.set(r, g.now); name(r, 2.1, 0.9); } };

  const headline = (text: string, c: string, secs: number, top = 158) => { g.hud.layer.querySelector('.derbynews')?.remove(); const e = h('div.card.toast.derbynews', { style: `--c:${c};position:absolute;left:${px(40)};top:${px(top)};font-size:${px(56)}` }, text); g.hud.layer.append(e); g.later(secs, () => e.remove()); };

  // ------------------------------------------------------------ thumbs
  g.onInput = (p, i) => {
    const r = of.get(p); if (!r || p.pad?.k !== 'puff' || !going) return;
    // every message was on its way for a moment, and the phone has been living with it all that time. So the lungs and the legs catch up: a slow line costs nobody a nose
    const q = g.now - i.t! / 1000, late = q < 0.004 ? 0 : Math.min(q, 0.5), { drain, fill, faint: lie } = r.lung, catchUp = (v: number) => { r.owed += (v * r.road - r.v) * late * w.slow; };
    if (i.v === 1) {
      if (r.out > 0 && r.out < 0.6) { r.out = 0; r.air = 1; r.vy = 4.2; } // their phone is already up again
      if (!r.held && r.out <= 0) { r.air = (r.air < 1 ? r.air - late / fill : 1) - late / drain; catchUp(TOP); } r.held = true;
    } else if (i.v === 0) { if (r.held && r.out <= 0) { r.air = Math.min(1, r.air + late / drain + late / fill); catchUp(r.lung.walk); } r.held = false; }
    else if (i.v === 2) { r.held = false; if (r.out <= 0) catchUp(0); faint(r); r.out = Math.min(r.out, lie - late); }
  };
  g.botPlay = (p, dt, send) => {
    const b = p.bot!, r = of.get(p); if (!r || p.pad?.k !== 'puff') return false; if (p.pad.lock || !going) return true;
    if (r.out > 0) { b.t = g.rng.range(0.1, 0.5); return true; }
    b.t -= dt; if (b.plan > 3 || b.plan < -3) b.plan = 0;
    // plan is how much puff they mean to keep. The bold and clumsy ones plan on none at all
    if (r.held) { if (r.air <= 0.012) { send({ v: 2, t: g.now * 1000 }); return true; } if (r.air < b.plan) { send({ v: 0, t: g.now * 1000 }); b.plan = 0.5 + b.skill * 0.35 + g.rng.range(-0.15, 0.12); b.t = 0.1; } }
    else if (b.t <= 0 && r.air > Math.min(0.95, Math.max(0.35, b.plan))) { send({ v: 1, t: g.now * 1000 }); b.plan = 0.04 + (1 - b.nerve) * 0.2 + g.rng.bell() * 0.21 * (1.3 - b.skill); }
    return true;
  };

  // ------------------------------------------------------------ disasters
  let said = 0, birdAt = 0; const nests: (Runner | null)[] = S.birds.map(() => null), stars = { cake: false, goose: 0, gooseCd: 0, bite: 0, prey: null as Runner | null };
  /** on a very long street nothing is said twice */ const spoken = new Map<string, number>();
  const say = (key: string, o: { p?: Player } = {}, gap = 5) => { if (g.now - said < gap) return; const k = spoken.get(key) ?? 0; if (g.length > 0 && k >= derby.lines![key]!.length) return; spoken.set(key, k + 1); said = g.now; void g.say(key, o).catch(() => {}); };
  const inPond = (x: number) => within(C.pond, x, -0.3, -0.2), inMud = (x: number) => within(C.mud, x);
  const seen = (r: Runner) => Math.abs(r.x - eye) < wide * 0.55;
  function faint(r: Runner) {
    if (r.out > 0 || r.done) return; r.out = r.lung.faint; r.air = 0; r.faints++; r.held = false; if (inPond(r.x)) r.pond = true;
    g.moment(r.p, inPond(r.x) || inMud(r.x) ? 2 : 1); nests[birdAt++ % nests.length] = r;
    if (seen(r)) { g.play(r.faints % 2 ? 'thud' : 'boing', { pan: (r.x - eye) / 14 }); g.play('deflate', { vol: 0.5 }); name(r); r.u.punch(-0.35); w.shake(0.1); say('derby.faint', { p: r.p }, 7); }
  }
  const fling = (r: Runner, lead: number) => {
    const x1 = Math.max(r.x + 6, Math.min(r.x + 17, lead - 3)); for (const q of r.team) { q.fly = { t: 0, T: 1.25, x0: q.x, x1: x1 + q.x - r.x, h: 5.4, z1: q.z }; q.flown += x1 - r.x; q.roll = 0; }
    g.moment(r.p, 3); g.hit({ x: r.x, y: 0.4, z: r.z, tall: 2 }, 2, r.p.c); g.play('horn', { rate: 1.5 }); g.play('whoosh'); w.bits.burst('feather', r.x, 1.6, r.z + 0.4, 16, { colours: ['#ffffff', '#fff3df'], speed: 5 });
    g.fx(r.p, { m: 'GOOSE!', sub: 'You may land soon', v: [120, 40, 160], s: 'hurt', ms: 1300, f: '#ff8a1f' }); g.spot(r.p); say('derby.fling', { p: r.p }, 3.5);
  };

  // ------------------------------------------------------------ one step of the race. `slow` bends movement but never anybody's breath
  const bed = C.gags.bed;
  /** the three legged pull on each other all the way. If one goes down, the other one drags them */
  const tied = (dt: number) => {
    if (ed !== 'legs') return; let i = 0;
    for (const t of new Set(rs.map(r => r.team))) {
      const l = t.filter(r => !r.done && !r.fly); if (l.length > 1) { const off = (r: Runner) => (t.indexOf(r) - (t.length - 1) / 2) * 0.8 * sc, m = l.reduce((a, r) => a + r.x - off(r), 0) / l.length; for (const r of l) { r.x = damp(r.x, m + off(r), 12, dt); r.u.x = r.x; if (r.out > 0 && r.v < 0.5 && l.some(q => q.out <= 0 && q.v > 2) && g.rng.chance(dt * 7) && seen(r)) w.bits.burst('puff', r.x, 0.15, r.z + 0.3, 1, { colours: ['#efd7a6'], speed: 1, up: 1, size: 0.3, life: 0.5 }); } }
      for (let k = 1; k < t.length; k++) { const a = t[k - 1]!.u, b = t[k]!.u, m = S.ties[i++]; if (!m) continue; const dx = b.x - a.x, dz = b.z - a.z; m.visible = !t[k]!.done; m.position.set((a.x + b.x) / 2, Math.max(0.3, (t[k - 1]!.y + t[k]!.y) / 2 + 0.3), (a.z + b.z) / 2 + 0.12); m.rotation.y = -Math.atan2(dz, dx); m.scale.x = Math.max(0.4, Math.hypot(dx, dz)); }
    }
  };
  const step = (dt: number) => {
    const real = dt; dt *= w.slow; T += dt; const live = running(), lead = Math.max(...rs.map(nose));
    for (const r of rs) {
      const u = r.u;
      if (r.done) { // home: catch your breath in the winners' enclosure and look back at the misery
        const tx = F + 2.6 + (r.place % 5) * 1.75 * sc + (Math.floor(r.place / 5) % 2) * 0.85 * sc, tz = 4 - Math.floor(r.place / 5) * 1.6; r.x = damp(r.x, tx, 1.6, dt); r.z = damp(r.z, tz, 1.6, dt); u.vx = tx - r.x; u.face = tx - r.x > 0.7 && !back2 ? 1 : -1; u.mood = tx - r.x > 0.7 ? 'run' : 'cheer'; r.spin = damp(r.spin, 0, 9, dt); r.y = damp(r.y, 0, 9, dt); u.flash = damp(u.flash, 0.0, 1, dt); u.x = r.x; u.y = r.y; u.z = r.z; u.spin = r.spin; continue;
      }
      // a phone that has gone quiet cannot hold its breath for ever
      if (!r.p.on && !r.p.bot) r.held = false;
      const down = r.out > 0; if (down) { r.out -= real; if (r.out <= 0) { r.air = 1; r.held = r.p.held; r.vy = 4.2; if (seen(r)) g.play('jump', { vol: 0.4 }); } }
      else if (r.held) { r.air -= real / r.lung.drain; if (r.air < -0.22 * (3.1 / r.lung.drain)) faint(r); } else r.air = Math.min(1, r.air + real / r.lung.fill);
      const hot = r.held && !down ? clamp((0.34 - r.air) / 0.34) : 0, wet = inPond(r.x), mud = inMud(r.x), b = r.p.body;
      if (r.fly) {
        const f = r.fly; f.t += dt; const k = clamp(f.t / f.T); r.x = lerp(f.x0, f.x1, k); r.y = Math.sin(k * Math.PI) * f.h; r.spin = -k * Math.PI * 4; u.mood = 'flail'; u.vx = 9; u.vy = Math.cos(k * Math.PI) * 9;
        if (k >= 1) { r.fly = null; r.y = 0; r.spin = 0; r.v = 4; r.vy = 0; u.punch(-0.5); const pd = inPond(r.x); w.bits.burst(pd ? 'drop' : 'puff', r.x, 0.3, r.z + 0.3, 16, pd ? { colours: ['#d9f4fb', '#8fd6ea'], up: 7 } : {}); if (seen(r)) { g.play(pd ? 'splash' : 'splat'); w.shake(0.2); } }
        u.x = r.x; u.y = r.y; u.z = r.z; u.spin = r.spin; continue;
      }
      const behind = clamp((lead - nose(r)) / 45), ground = mud ? 0.66 * (0.72 + 0.28 * b.grip) : wet ? 0.74 * (0.78 + 0.22 * b.drag) : 1;
      const best = g.extra(r.p) ? Math.max(...folk.map(nose)) : 0, manners = !g.extra(r.p) ? 1 : home1 ? 1.2 : nose(r) > best - 2.5 ? 0.82 : 1; // the staff do not win, and do not lose to snails
      const want = down ? 0 : manners * (ed === 'legs' ? 1.13 : 1) * (r.held ? TOP * (1 + (b.stride - 1) * 0.22) * (1 + hot * rush) * (1 + behind * push) : r.lung.walk) * ground; r.road = ground;
      r.v = damp(r.v, want, down ? 2.6 : r.held ? 2.5 / b.heft : 4.5, dt);
      const back = n <= 12 && ed !== 'legs' ? r.lag * (1 - Math.exp(-0.45 * dt)) : r.lag * clamp(dt / Math.max(dt, Math.min(18, 18 * par) - T)); r.lag -= back; r.x += r.v * dt + (T > 0 ? back : 0);
      if (r.owed) { const pay = Math.max(r.owed * (1 - Math.exp(-6 * dt)), r.v * dt * -0.7); r.x += pay; r.owed = Math.abs(r.owed - pay) < 0.001 ? 0 : r.owed - pay; } // never backwards
      // stay out of each other's pockets
      for (const q of live) if (q !== r && !r.team.includes(q) && Math.abs(q.x - r.x) < 0.9 * sc) { const dz = r.z - q.z || (r.p.slot > q.p.slot ? 0.01 : -0.01); if (Math.abs(dz) < 0.85 * sc) {
        if (q.out > 0 && !down && r.y <= 0.01 && r.v > 1.5 && Math.abs(q.x - r.x) < 0.4) { r.vy = 5.4; q.u.punch(-0.35); if (seen(r)) g.play('squeak', { vol: 0.7 }); } // a relative makes a good trampoline
        r.z += Math.sign(dz) * dt * 0.9; } }
      r.z = clamp(damp(r.z, r.lane, 0.5, dt), -LANE, LANE + 0.5);
      if (bed !== undefined && Math.abs(r.x - bed) < 2.1 && r.y < 0.75 && r.vy <= 0.1) { r.vy = down ? 5 : 10.5; if (!down) r.roll = Math.PI * 2; u.punch(-0.3); if (seen(r)) g.play(g.rng.chance(0.5) ? 'boing' : 'jump', { rate: g.rng.range(0.85, 1.25), vol: 0.6 }); }
      if (r.roll > 0) r.roll = Math.max(0, r.roll - dt * 7.4);
      r.y += r.vy * dt; r.vy -= 19 * dt; const floor = wet ? -0.78 * sc : 0; if (r.y <= floor) { if (r.vy < -4 && !wet) u.punch(-0.2); if (wet && r.y < floor) { r.y = Math.min(floor, r.y + 3 * dt); if (r.y > floor - 0.02) r.y = floor; } else r.y = floor; r.vy = Math.max(0, r.vy); }
      if (!wet && r.y < 0) { r.y = 0; r.vy = 3.4; }
      // what the course leaves on people
      if (mud && r.coat < 0.55) { r.coat = Math.min(0.55, r.coat + r.v * dt * 0.05); r.coatC = '#7d4f30'; }
      if (r.x > C.shop[0] + 3 && r.x < C.shop[1] - 6 && !r.caked) { r.coat = Math.min(0.62, (r.coatC === '#fff6ea' ? r.coat : 0.1) + r.v * dt * 0.07); r.coatC = '#fff6ea'; }
      if (wet) { if (r.coat > 0.01 || !r.puff) r.coat = damp(r.coat, 0, 1.6, dt); }
      r.puff -= dt * (1 + r.v);
      if (r.puff <= 0 && seen(r)) {
        r.puff = 1.7; const X = r.x - 0.4 * sc, Z = r.z + 0.25;
        if (wet) w.bits.burst('drop', r.x, 0.1, Z, r.held ? 4 : 1, { colours: ['#d9f4fb', '#8fd6ea', '#ffffff'], speed: 2.4, up: 4.5, size: 0.2 });
        else if (mud) w.bits.burst('splat', X, 0.2, Z, r.held ? 3 : 1, { colours: ['#7d4f30', '#5f3a22'], speed: 2.4, up: 4.4, size: 0.24, floor: 0.04 });
        else if (r.coatC === '#fff6ea' && r.coat > 0.2) w.bits.burst('puff', X, 1.1 * sc, Z, 1, { colours: ['#ffffff'], speed: 0.8, up: 0.6, size: 0.3, life: 0.45 });
        else if (r.held && r.v > 3) { if (g.rng.chance(0.4)) w.bits.burst('puff', X, 0.12, Z, 1, { colours: ['#efd7a6'], speed: 0.7, up: 0.5, size: 0.24, life: 0.4 }); };
        const thin = n <= 14 || g.rng.chance(0.35); // thirty people breathing out is weather
        if (hot > 0.25 && !down && thin) w.bits.burst('puff', r.x, u.tall * 0.96 + r.y, Z, 1, { colours: ['#ffffff'], speed: 0.8, up: 2.6, size: 0.3, life: 0.4 });
        if (!r.held && !down && r.v < 2.4 && thin) w.bits.burst('puff', r.x + r.nose + 0.1, u.tall * 0.6 + r.y, Z, 1, { colours: ['#ffffff'], speed: 0.7, dx: 1.6, up: 0.3, size: 0.24, life: 0.4 });
      }
      // body language. A held breath shows: they go red, then redder
      r.spin = damp(r.spin, down ? (wet ? -Math.PI : -Math.PI / 2) : 0, down ? 9 : 12, dt); const flat = Math.min(1, Math.abs(r.spin) / (Math.PI / 2)), drop = (u.legLen * 0.86 + u.h * 0.42 - u.w * 0.42) * u.scale * flat;
      u.mood = down ? 'dizzy' : r.y > 0.4 ? 'air' : r.v > 0.5 ? 'run' : 'idle'; if (wet && !down) u.mood = r.held ? 'flail' : 'float';
      if (!down && !r.held && !wet) u.jolt(Math.sin(T * 9 + r.p.slot) > 0.85 ? 0.11 : 0);
      if (hot > 0.02) { u.flashColour.set('#f0281a'); u.flash = 0.12 + hot * 0.5; if (hot > 0.55) u.punch(Math.sin(T * 60 + r.p.slot) * 0.02); } else { u.flashColour.set(r.coatC); u.flash = r.coat; }
      u.vx = r.v; u.vy = r.vy; u.vz = 0; u.face = back2 ? -1 : 1; u.x = r.x; u.y = r.y - (wet ? drop * 0.35 : drop) + (wet && down ? 0.35 : 0); u.z = r.z; u.spin = r.spin + r.roll;
      if (nose(r) >= F && going) { r.done = T - (nose(r) - F) / Math.max(1, r.v); r.place = rs.filter(q => q.done && q !== r).length; u.flash = 0; r.spin = 0; r.roll = 0; for (const q of r.team) if (!q.done) { q.done = r.done; q.place = r.place; q.u.flash = 0; q.fly = null; q.out = 0; } }
    }
    tied(dt);
    for (const [i, r] of nests.entries()) S.birds[i]!.forEach((m, k) => { m.visible = !!r && r.out > 0 && !r.fly; if (!r || !m.visible) return; const a = T * 5 + k * 2.1; m.position.set(r.x + (inPond(r.x) ? 0 : r.u.h * 0.5 * sc) + Math.cos(a) * 0.75 * sc, r.u.w * 0.9 * sc + 0.55 + Math.sin(a * 2) * 0.1, r.z + 0.2 + Math.sin(a) * 0.5); m.scale.x = Math.sin(a) > 0 ? -1 : 1; });
    movePins(real); tellPlaces(real); callNames(real);
  };

  // ------------------------------------------------------------ the snail, the cake, the goose
  /** let everybody enjoy what just happened at the front before looking elsewhere */ const calm = () => { nextBack = Math.max(nextBack, T + 3.2); };
  let view = 0, back = 0, nextBack = 6.5, lastCut = 0, half = false, hurry = 0;
  let snailV = 1.1, cheer = 0;
  const snail = (dt: number, racing: boolean) => {
    const u = S.snail; if (!racing) { const l = running().map(r => r.x).sort((a, b) => a - b), aim = (l[Math.floor(l.length * 0.3)] ?? 0) + 2; snailV = damp(snailV, Math.abs(u.x - eye) < wide * 0.7 ? 1.3 : clamp((aim - u.x) * 0.5, 0.6, 7), 3, dt); }
    u.x = Math.min(u.x + snailV * dt, F - 9 + (racing ? 99 : 0)); u.z = 5.2; u.vx = 0; u.mood = snailV > 1.6 ? 'cheer' : 'idle'; if (inPond(u.x)) u.y = -0.1; else u.y = 0; u.jolt(Math.sin(g.now * 5) * 0.02);
  };
  const cake = (r0: Runner) => {
    if (stars.cake) return; const near = r0.x > C.cake - 12; if (back > 0 && r0.x > C.cake - 6) back = 0; if (near && !S.cake.userData.z) S.cake.userData.z = 1;
    if (near) { S.cake.position.z = damp(S.cake.position.z, r0.z, 2.6, 1 / 40); S.bakers.forEach((u, i) => { u.z = S.cake.position.z - 0.1; u.x = C.cake + (i ? 1.9 : -1.9); u.mood = 'run'; u.vx = 2; if (!i) u.z -= 1.4; }); S.cake.rotation.z = Math.sin(g.now * 7) * 0.05; }
    if (nose(r0) < C.cake - 0.7) return; stars.cake = true; calm(); S.cake.visible = false;
    w.bits.burst('splat', C.cake, 2, r0.z + 0.5, 60, { colours: ['#fff3f5', '#f7a9b8', '#ffffff', '#e5342b'], speed: 7, up: 8, size: 0.5, life: 2.2, floor: 0.05 });
    g.hit({ x: C.cake, y: 1, z: r0.z, tall: 2 }, 2, '#f7a9b8'); g.play('splat'); g.play('crash', { delay: 0.08, vol: 0.6 }); g.play('gasp', { delay: 0.3 }); g.moment(r0.p, 2); r0.v = 0.4; r0.u.punch(-0.5);
    for (const r of rs) if (Math.abs(r.x - C.cake) < 3.4) { r.caked = true; r.coatC = '#ffc3d0'; r.coat = r === r0 ? 0.72 : 0.45; }
    S.bakers.forEach(u => { u.mood = 'sad'; u.vx = 0; }); g.fx(r0.p, { m: 'SPLAT!', sub: 'That was a wedding cake', f: '#f7a9b8', v: [90, 40, 90], ms: 1200 }); g.spot(r0.p); said = 0; say('derby.cake', { p: r0.p });
  };
  // whatever else is lying about in the road today
  let wearer: Runner | null = null, rolled = false; const squashed: Runner[] = [], hopped = new Set<Runner>();
  const gags = (r0: Runner, dt: number) => {
    const m = S.pants, k = S.cheese; dt *= w.slow;
    if (m && !wearer && r0.x > C.gags.wash! - 0.3 && !r0.fly) {
      wearer = r0; calm(); g.play('whoosh'); g.play('ooh', { delay: 0.1, vol: 0.6 }); w.bits.burst('drop', r0.x, 3, r0.z + 0.3, 12, { colours: ['#d9f4fb'], up: 3, size: 0.18 }); g.moment(r0.p, 2); r0.u.punch(-0.25); g.spot(r0.p); g.fx(r0.p, { m: 'PANTS!', sub: 'On your head. Not yours', f: '#f56fae', v: [60, 40, 60], ms: 1500 }); if (back <= 0) headline(`${r0.p.name} is wearing the washing`, '#f56fae', 2.4); said = 0; say('derby.pants', { p: r0.p });
    }
    if (k && !rolled && r0.x > C.gags.cheese!) { rolled = true; calm(); k.visible = true; k.position.set(nose(r0) + wide * 0.75, 1.7, r0.z * 0.6); g.play('growl', { vol: 0.7, rate: 0.8 }); }
    if (k?.visible) {
      k.position.x -= 9.5 * dt; k.rotation.z += (9.5 / 1.7) * dt; const water = inPond(k.position.x); k.position.y = damp(k.position.y, water ? 1.1 : 1.7, 8, dt);
      for (const r of running()) { if (r.fly || r.done || Math.abs(r.z - k.position.z) > 1.9) continue; const d = k.position.x - r.x;
        if (r.out > 0) { if (Math.abs(d) < 0.6 && !squashed.includes(r)) { squashed.push(r); r.u.punch(-0.6); g.moment(r.p, 3.5); g.hit({ x: r.x, y: 0.2, z: r.z }, 2, '#ffc83d'); g.play('splat'); g.play('squeak', { delay: 0.15 }); g.spot(r.p); g.fx(r.p, { m: 'CHEESED!', sub: 'Flattened by a cheese', f: '#ffc83d', v: [140], s: 'hurt', ms: 1300 }); } }
        else if (d > 0 && d < 3.3 && !hopped.has(r)) { hopped.add(r); r.vy = 11.6; r.u.punch(0.25); if (seen(r)) g.play('jump', { vol: 0.5, rate: g.rng.range(0.9, 1.3) }); } }
      const tail = Math.min(...rs.map(r => r.x)); if (k.position.x < tail - wide) k.visible = false;
    }
  };
  /** the pants stay on whoever ran into them, for the photograph and for ever */
  const dress = () => { const m = S.pants; if (!m || !wearer) return; const u = wearer.u, a = u.spin, up = u.tall * 0.8; m.position.set(u.x - Math.sin(a) * up, u.y + Math.cos(a) * up + (Math.abs(a) > 1 ? 0.5 : 0), u.z + 0.12); m.rotation.z = a + Math.sin(T * 9) * 0.05; m.scale.setScalar(0.55 * sc); };
  const goose = (dt: number) => {
    const u = S.goose; if (!u.visible) return; dt *= w.slow; stars.gooseCd -= dt;
    const l = running().filter(r => !r.fly).sort((a, b) => a.x - b.x), last = l.length ? lastReal([...l].reverse()) : undefined, lead = Math.max(...rs.map(r => r.x)); u.y = inPond(u.x) ? -0.9 : 0;
    if (!last) { u.vx = 0; u.mood = 'idle'; return; }
    if (stars.bite > 0) { stars.bite -= dt; const r = stars.prey!; if (stars.bite <= 0 && !r.done && !r.fly) { fling(r, lead); u.jolt(-0.5); stars.gooseCd = g.span(2.3, 2.3, 4.2); } return; }
    const gap = last.x - u.x, rest = stars.gooseCd > 0, tame = last.x > lead - 7 || last.x > F - 14, v = rest ? 1.2 : tame ? clamp((gap - 3.4) * 2, 0, 9) : clamp(gap * 2.2, 4.5, 11.5);
    u.x += v * dt; u.z = damp(u.z, last.z - 0.25, 2.5, dt); u.vx = v; u.face = 1; u.mood = rest ? 'cheer' : 'run'; u.vy = 0;
    if (!rest && !tame && gap < 2.4) { stars.bite = 0.35; stars.prey = last; u.jolt(0.6); u.punch(0.2); g.play('munch');
      // never let the goose do its best work off camera
      if (!seen(last) && going && T > lastCut + 4.5 && lead < F - 26) { back = 2.3; lastCut = T; nextBack = Math.max(nextBack, T + 7); view = 1; look(shot(last.x + 4, wide * 0.85), 0); } }
  };

  // ------------------------------------------------------------ where to look
  const meanwhile = g.rng.shuffle(['Meanwhile, at the back', 'And now, the others', 'Still running, technically', 'Elsewhere in the same race', ...g.span([], [], ['Remember these?', 'Further down the road', 'They are also in this'])]); let cuts = 0;
  /** nothing important is about to happen at the front */ const soon = (at: number, x: number, over: boolean) => over || x < at - 22 || x > at + 1;
  const camera = (dt: number) => {
    if (back > 0) lastCut = T;
    const l = running().sort((a, b) => nose(b) - nose(a)), a = l[0]!, z = lastReal(l); back -= dt;
    if (back <= 0 && T > nextBack && a.x - z.x > wide * 0.62 && nose(a) < F - 24 && soon(C.cake, a.x, stars.cake) && soon(C.crate, a.x, half) && soon(C.gags.wash ?? -99, a.x, false)) { back = 2.7; nextBack = T + 9.5; headline(meanwhile[cuts++ % meanwhile.length]!, '#8a3fd1', 2.5); g.play('paper'); look(shot(z.x + wide * 0.16, wide * 0.8), 0); }
    if (back > 0) { chase(shot(z.x + wide * 0.16, wide * 0.8), 4); view = 1; if (!tagAlways) for (const r of l.slice(-3)) name(r, 0.6, 0.9); return; }
    // keep the front of the race on the right hand side and as many others as fit behind them
    const mates = l.slice(0, Math.max(2, Math.ceil(l.length * 0.6))), tail = mates[mates.length - 1]!, width = clamp(a.x - tail.x + 9 * sc, wide * 0.78, wide * 1.22), s = shot(nose(a) + 2.4 - width * 0.38, width);
    if (view === 1) { view = 0; look(s, 0); } else chase(s, 4.5);
    if (!tagAlways) for (const r of l.slice(0, 3)) name(r, 0.6, 0.9);
  };

  // ------------------------------------------------------------ go!
  going = true; g.ups({ lock: false }); for (const r of rs) { r.air = 1; r.held = false; } said = g.now - 3.8; say('derby.off'); g.play('gallop', { vol: 0.8 });
  let thump = 0, closeT = 0, steps = 0, closing = false, carried = false, trot = 0;
  await g.loop(dt => {
    step(dt); const l = running().sort((a, b) => nose(b) - nose(a)), a = l[0]!;
    if (rs.some(r => r.done)) return true;
    snail(dt, false); cake(a); gags(a, dt); dress(); goose(dt); trot -= dt * w.slow; if (trot <= 0) { trot = 0.42; g.play(steps++ % 4 === 0 ? 'gallop' : 'step', { vol: 0.28 }); }
    const want = nose(a) > C.end - g.span(20, 32, 48) ? 1.22 : half ? 1.1 : 1; if (want !== hurry) { hurry = want; g.sound.hurry(want); }
    // halfway: somebody has opened the crate
    if (!half && nose(a) > C.crate) {
      half = true; const z = lastReal(l), u = S.goose; S.crate.children.forEach((m, i) => { m.rotation.z = 0.5 - i * 0.7; m.position.y += 0.4; }); u.visible = true; u.place(z.x - 8, 0, z.z); back = Math.max(3.4, 0); nextBack = T + 10; view = 1;
      g.play('crash'); g.play('horn', { rate: 1.4, delay: 0.25 }); look(shot(z.x - 1.5, wide * 0.9), 0); headline(g.rng.pick(['It was a goose', 'That was not a parcel', 'Goose']), '#ff8a1f', 2.8); said = 0; say('derby.goose'); g.fx(g.players, { v: [50, 40, 50] });
    }
    // nobody gets there in time? then the line is brought to them
    if (T > 25 * par && !closing) { const need = (F - nose(a)) / Math.max(1, 38 * par - T), short = need - 4.3; if (short > 0.2) { F -= Math.min(short, 16) * dt; S.line.position.x = F; S.reg.x = F + 5; S.dot.x = F + 7.6; S.reg.mood = S.dot.mood = 'run'; S.reg.vx = S.dot.vx = -6; if (!carried && T > 26.5 * par) { carried = true; headline('They are bringing the line to them', '#d8392f', 3.4); g.play('whistle'); } } else if (carried) { S.reg.mood = S.dot.mood = 'idle'; S.reg.vx = S.dot.vx = 0; } }
    if (closing) { closeT += dt; w.slow = damp(w.slow, a.v < 2.6 || closeT > 4.2 ? 0.75 : 0.22, 4, dt); thump -= dt; if (thump <= 0) { thump = 0.42; g.play('drum', { vol: 0.55, rate: 0.6 }); g.fx(g.players, { v: [14] }); } chase({ x: F - 0.4, y: 2.1, z: a.z + 11.5 * sc ** 0.6, lx: F - 1.7 * sc, ly: 1.75 * sc ** 0.6, lz: a.z, fov: 27 }, 3); if (!tagAlways) for (const r of l.slice(0, 2)) name(r, 0.6, 0.9); }
    else if (F - nose(a) < clamp(a.v * 0.85, 2.2, 6)) { closing = true; back = 0; if (view === 1) look(shot(nose(a) - 4), 0); g.sound.dip(0.1, 0.2); g.play('roll', { vol: 0.9 }); if (fog) fog.want = 0.35; }
    else camera(dt);
    track(dt); return false;
  });

  // ------------------------------------------------------------ the photograph
  going = false; w.slow = 0.0005; g.ups({ lock: true, label: 'Say cheese!', sub: 'They are measuring' });
  // whoever was lying down gets a fresh pair of lungs, or their phone would still be out cold when the snail starts
  for (const r of rs) if (r.out > 0 && !r.p.bot) g.pad(r.p, { k: 'puff', label: 'Say cheese!', rest: 'They are measuring', ...r.lung, lock: true });
  // what everybody managed on their own two feet, before the judges start tidying up
  const speed = new Map(rs.map(r => [r.p, Math.max(0, ((Math.min(r.x, F) - r.flown) * 0.42 * 3.6) / Math.max(5, T))])); for (const r of rs) { r.p.held = false; r.held = false; }
  const first = rs.filter(r => r.done).sort((a, b) => a.done - b.done)[0]!; first.place = 0;
  const winners = rs.filter(r => r.team === first.team || (r.done && r.done - first.done <= 0.05) || (!r.done && !r.out && !r.fly && nose(r) + r.v * 0.05 >= F));
  const second = rs.filter(r => !winners.includes(r)).sort((a, b) => nose(b) - nose(a))[0]; const cm = second ? Math.max(1, Math.round((nose(first) - nose(second)) * 42)) : 0;
  const far = cm >= 100 ? plural(Math.round(cm / 100), 'metre') : `${cm} centimetres`;
  look({ x: F - 0.1, y: 2.1, z: first.z + 11.5 * sc ** 0.6, lx: F - 1.4 * sc, ly: 1.75 * sc ** 0.6, lz: first.z, fov: 26 }, 0);
  for (const r of winners) { r.done ||= first.done; }
  g.sound.dip(0.01, 0.05); dress(); if (fog) fog.want = 0; await g.wait(0.5); // nobody in the room breathes either
  let lineAt = 0.6; const photo = document.createElement('canvas'); photo.width = 1200; photo.height = 675;
  { // take the picture off the stage itself, in black and white, as the law requires
    w.renderer.render(w.scene, w.cam); const c = photo.getContext('2d')!; c.filter = 'grayscale(1) contrast(1.25) brightness(1.06)'; const cw = w.canvas.width, ch = w.canvas.height, sh = Math.min(ch, (cw * 675) / 1200), sy = (ch - sh) / 2; c.drawImage(w.canvas, 0, sy, cw, sh, 0, 0, 1200, 675); c.filter = 'none';
    const at = (x: number, y: number, z: number) => { const q = w.screen(x, y, z); return [(q.x / innerWidth) * 1200, (((q.y / innerHeight) * ch - sy) / sh) * 675] as const; };
    const [lx] = at(F, 1, first.z); lineAt = clamp(lx / 1200, 0.1, 0.95);
    const show = [...winners, ...rs.filter(r => !winners.includes(r) && F - nose(r) < 5).sort((a, b) => nose(b) - nose(a)).slice(0, 2)];
    show.forEach((r, i) => { const [nx, ny] = at(nose(r), r.u.y + r.u.tall * 0.55, r.z); c.strokeStyle = '#ffd34d'; c.lineWidth = 4; if (i >= winners.length) { c.setLineDash([12, 9]); c.beginPath(); c.moveTo(nx, ny - 60); c.lineTo(nx, ny + 60); c.stroke(); c.beginPath(); c.moveTo(nx, ny); c.lineTo(lx, ny); c.stroke(); c.setLineDash([]); } });
  }
  const heat = winners.length > first.team.length || (winners.length > 1 && ed !== 'legs'), who = winners.map(r => r.p.name).join(' and ');
  const title = heat ? 'Dead heat!' : ed === 'legs' ? 'One finish, three legs!' : cm < 100 ? `By ${cm} centimetres of ${part}!` : second ? `${far} clear of ${second.p.name}` : 'What a finish!';
  const flash = h('div', { style: 'position:absolute;inset:0;background:#fff;transition:opacity .5s;z-index:5;opacity:' + (w.calm ? 0 : 1) }), dark = h('div', { style: 'position:absolute;inset:0;background:rgba(29,20,30,.72);z-index:1' });
  photo.style.cssText = `width:${px(1200)};height:${px(675)};display:block`;
  const ruler = h('div', { style: `position:absolute;top:0;bottom:0;left:100%;width:${px(9)};margin-left:${px(-4)};background:#e5342b` }), frame = h('div', { style: `position:relative;overflow:hidden;width:${px(1200)};height:${px(675)}` }, photo, ruler);
  const cap = h('div', { style: `text-align:center;font-size:${px(who.length > 24 ? 64 : 92)};line-height:1.05;padding:${px(12)} 0 ${px(2)};visibility:hidden` }, who), foot = h('div', { style: `text-align:center;font-size:${px(48)};line-height:1.1;font-weight:700;visibility:hidden` }, title);
  const card = h('div', { style: `position:absolute;left:50%;top:${px(36)};transform:translateX(-50%) rotate(-1.6deg);background:#fffdf6;padding:${px(26)} ${px(26)} ${px(18)};box-shadow:0 ${px(20)} ${px(50)} rgba(0,0,0,.5);z-index:2` }, frame, cap, foot);
  bar.style.display = 'none'; g.hud.layer.append(dark, card, flash); g.play('bang', { vol: 0.5, rate: 1.7 }); g.fx(g.players, { f: '#ffffff', ms: 300 });
  await g.wait(0.08); flash.style.opacity = '0'; said = 0; say('derby.photo'); await g.wait(0.45);
  // the ruler comes in from the far side and stops at the first thing it touches
  g.play('stretch', { vol: 0.5, rate: 0.7 }); await g.loop((_, t) => { const k = clamp(t / g.span(1.05, 1.35, 1.35)); ruler.style.left = `${lerp(100, lineAt * 100, 1 - (1 - k) ** 2)}%`; return k >= 1; }); g.play('tock');
  await g.wait(g.span(0.4, 0.55, 0.55));
  // and out of the photograph, in full colour
  const stars3 = winners.slice(0, 3), heroes = stars3.map((r, i) => { const cv = pic(r.p.look ?? r.p.d, 520); cv.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block'; const S1 = stars3.length > 1 ? 400 : 560; return h('div', { style: `position:absolute;left:calc(50% + ${px(-S1 / 2 + (i - (stars3.length - 1) / 2) * S1 * 0.95)});top:${px(650 - S1)};width:${px(S1)};height:${px(S1)};display:grid;grid-template:100%/100%;place-items:center;z-index:4;transform:scale(0);transform-origin:50% 90%;filter:drop-shadow(0 0 ${px(7)} #fffdf6) drop-shadow(0 0 ${px(7)} #fffdf6) drop-shadow(0 ${px(14)} ${px(16)} rgba(0,0,0,.45))` }, cv); });
  g.hud.layer.append(...heroes); cap.style.visibility = foot.style.visibility = 'visible'; g.sound.dip(1, 0.3); g.play('stamp'); g.play('win', { delay: 0.08 }); g.play('cheer', { delay: 0.15 }); w.shake(0.5);
  for (const r of winners) g.fx(r.p, { m: 'FIRST!', sub: `Your ${part} did that`, f: '#f5b52e', s: 'win', v: [60, 40, 160], ms: 1600 });
  const paid = (ok: (i: number) => boolean) => { const l = [...bets].filter(([, v]) => v >= 0 && ok(v)).map(([p]) => p); for (const p of l) g.bonus(p, 150, 'Your bet came in!'); return l; };
  const lucky = paid(i => winners.some(r => r.p === favs[i]));
  await g.loop((_, t) => { heroes.forEach((e, i) => { const k = clamp((t - i * 0.12) / 0.3), pop = k < 1 ? 1.25 * Math.sin((k * Math.PI) / 1.6) : 1; e.style.transform = `translateY(${px(-Math.abs(Math.sin(t * 7 + i)) * 34)}) scale(${pop}) rotate(${Math.sin(t * 7 + i) * 5}deg)`; }); return t > g.span(1.4, 1.75, 1.75); });

  // ------------------------------------------------------------ and now, the snail
  const rest = rs.filter(r => !winners.includes(r)).sort((a, b) => nose(b) - nose(a)), kin = rest.filter(r => !g.extra(r.p)), deep = Math.max(1, ...(kin.length ? kin : rest).map(r => F - nose(r)));
  // nobody can see the street behind the photograph, so everybody left is brought close enough to matter, and the last real person has far enough to go to find the button again
  for (const r of rest) { r.done = 0; const far = F - nose(r), q = Math.min(far, deep), late = Math.min(far - q, 3); r.x = F - late - Math.max(0.4, deep < 11 ? q + (11 - deep) * (q / deep) ** 3 : q < 6 ? q : 6 + ((q - 6) * Math.min(deep - 6, 11)) / (deep - 6)) - r.nose; r.fly = null; r.lag = 0; r.v = Math.min(r.v, 3); r.air = 1; r.spin = 0; r.roll = 0; r.out = 0; r.owed = 0; }
  winners.forEach((r, i) => { r.place = i; }); S.snail.place(F - S.snail.w * 0.5 * S.snail.scale - clamp(Math.max(0, ...rest.map(r => F - nose(r))) * 0.32, 3, 6), 0, 5.2); S.goose.visible = false; back = 0;
  // the winner, large as life, with the paper still falling
  winners.forEach((r, i) => { r.x = F + 2.6 * sc + i * 1.7 * sc; r.z = 3.4 - (i % 2) * 0.6; r.y = 0; r.spin = r.roll = 0; r.u.place(r.x, 0, r.z); r.u.spin = 0; r.u.vx = 0; r.u.mood = 'cheer'; r.u.flash = 0; w.tag(r.u, r.p.name, { c: r.p.c, size: 1.3, secs: 3.4 }); }); for (const t of S.ties) t.visible = false;
  for (const r of rest) { r.u.place(r.x, 0, r.z); r.u.spin = 0; r.u.vx = 0; r.u.mood = 'idle'; }
  if (S.cheese) S.cheese.visible = false; dress(); w.slow = 1; const hx = first.x + ((winners.length - 1) * 1.7 * sc) / 2, hy = first.u.tall * 0.5; look({ x: hx - 1, y: hy + 1.2, z: 3.4 + 8.4 * sc ** 0.5 + winners.length, lx: hx, ly: hy + 0.55, lz: 3, fov: 27 }, 0); for (const e of [dark, card, flash, ...heroes]) e.remove();
  if (lucky.length) headline(`${lucky.length > 3 ? plural(lucky.length, 'person', 'people') : lucky.map(p => p.name).join(', ')} backed the winner. Plus 150!`, '#23994a', 2.1, 128); // now, before the snail, and above the winner's head
  g.hit({ x: hx, y: 0.3, z: 1.6, tall: 1 }, 3, first.p.c); w.bits.confetti(hx, 6.5, 3, 11, 190); g.play('fanfare', { vol: 0.8 }); await g.loop((_, t) => { dress(); return t > g.span(1.2, 1.5, 1.5); });
  look(shot(F - 4.6, n > 12 ? 23 : 20), 0.7); going = true; home1 = true;
  const home = (r: Runner) => { g.pad(r.p, { k: 'btn', mode: 'tap', label: 'GO SNAIL!', sub: `You came ${ordinal(r.place + 1)}. Cheer for the snail!`, tone: '#37a93c' }); };
  for (const r of winners) home(r); g.ups({ lock: false, label: 'RUN!', sub: 'Beat the snail!' }, rest.map(r => r.p)); w.tag(S.snail, 'The Snail', { c: '#37a93c' });
  g.hud.prompt('Do not lose to the snail!', undefined, true); bar.style.display = 'none'; g.sound.hurry(1.3); said = 0; say('derby.snail');
  const order: Runner[] = [...winners];  let slug = 0, tense = false; /** what sort of day the snail is having, in seconds */ const form = g.rng.range(-0.15, 0.2); for (const r of rest) name(r, 3);
  if (rest.length) await g.loop((dt, t) => {
    step(dt); dress();
    for (const r of rest) if (r.done && !order.includes(r)) { r.place = order.length; order.push(r); home(r); g.sound.ladder(order.length, 0.4); name(r, 1.2); g.fx(r.p, { m: ordinal(r.place + 1) + '!', sub: 'Safe from the snail', v: [40], ms: 900 }); }
    let taps = 0; for (const r of order) { taps += r.p.taps; r.p.taps = 0; } cheer = Math.max(0, cheer + (taps * 0.17) / order.length ** 0.8 - cheer * 1.1 * dt); 
    // it is always closer than it should be. How loudly the finished ones cheer decides who gets there first
    { const l = running().filter(r => !g.extra(r.p)), sr = Math.max(0.1, F - S.snail.x - S.snail.w * 0.5 * S.snail.scale), lr = l.length ? Math.max(0, F - Math.min(...l.map(nose))) : 0; snailV = damp(snailV, clamp(sr / Math.max(0.1, lr / slime + form - Math.min(1, cheer) * loud), 0.95, 4.8), 8, dt); }
    snail(dt * w.slow, true);
    const sn = S.snail.x + S.snail.w * 0.5 * S.snail.scale, l = running(), last = l.length ? Math.max(...l.map(nose)) : F; if (taps) { S.snail.punch(0.05); if (g.rng.chance(0.15)) w.bits.burst('heart', S.snail.x, 1.6, 5.8, 1, { up: 3, speed: 1 }); }
    if (!tense && l.length && l.length <= 3 && F - sn < 2.2 && F - last < 7) { tense = true; w.slow = 0.5; g.play('ooh'); g.sound.dip(0.2); const T = shot(F - 2.2, 14.5); look({ ...T, ly: T.ly - 1.45 }, 0.8); }
    track(dt);
    if (sn >= F && l.length) { slug = g.now; return true; }
    return !l.length || t > 10;
  });
  w.slow = 1; g.sound.dip(1, 0.3); g.hud.prompt(null);
  const lost = running().sort((a, b) => nose(b) - nose(a)); going = false;
  // whoever came in at the last moment still has to stop running
  if (lost.length) for (const r of order) { r.u.vx = 0; r.u.mood = 'cheer'; } else g.during(dt => { step(dt); dress(); track(dt); });
  const goat = lost.filter(r => !g.extra(r.p)).pop() ?? lost[lost.length - 1];
  if (goat && slug) {
    // glory, one centimetre per second
    for (const r of lost) { r.u.mood = 'sad'; r.u.vx = 0; g.fx(r.p, { m: 'SNAILED!', sub: 'By an actual snail', f: '#37a93c', v: [160, 60, 160], s: 'hurt', ms: 1700 }); }
    goat.u.mood = 'flail'; goat.u.flash = 0; g.moment(goat.p, 4); const W = clamp(F - goat.x + 10, 14.5, 24), S1 = shot((F + goat.x) / 2, W); look({ ...S1, ly: S1.ly - W * 0.1 }, 0.7); /* lower than usual: the snail is close to us, and the captions want the bottom of the picture */ g.hit({ x: F, y: 0.5, z: 5.5, tall: 1.5 }, 2, '#37a93c'); w.bits.confetti(F, 8, 2, 14, 150); g.play('win'); g.play('cheer'); g.play('laugh', { delay: 0.5 }); S.snail.mood = 'cheer'; w.tag(S.snail, 'The Snail wins!', { c: '#37a93c', size: 1.3 }); w.tag(goat.u, goat.p.name, { c: goat.p.c, size: 1.3 }); goat.p.spot++;
    said = 0; say('derby.beaten', { p: goat.p });
    g.during((dt, t) => { goat.u.spin = damp(goat.u.spin, -Math.PI / 2, 5, dt * (t > 0.5 ? 1 : 0)); const k = clamp(Math.abs(goat.u.spin) / (Math.PI / 2)); goat.u.y = -(goat.u.legLen * 0.86 + goat.u.h * 0.42 - goat.u.w * 0.42) * goat.u.scale * k; if (t > 0.9) goat.u.mood = 'dizzy'; S.snail.x += dt * 0.7; });
  } else { g.play('win'); g.play('cheer'); w.bits.confetti(F, 8, 2, 16, 120); S.snail.mood = 'sad'; look(shot(F + 3, wide * 0.85), 0.9); g.hud.toast(g.rng.pick(['Everybody beat the snail. The snail is fine.', 'The snail would like a rematch.', 'The snail blames the shell.']), '#37a93c', 2.4); }
  g.rest('Look at the TV!');
  let read = g.span(2.3, 2.7, 2.7); if (!all && !winners.some(r => favs.includes(r.p))) { // the winner was not on the board, so the best of those who were pays out
    const rank = (p: Player) => { const r = of.get(p)!, i = order.indexOf(r); return i >= 0 ? (winners.includes(r) ? 0 : i) : 1000 - nose(r); }, top = Math.min(...favs.map(rank)), l = paid(i => rank(favs[i]!) === top), f = favs.filter(p => rank(p) === top).map(p => p.name).join(' and ');
    // the snail and whoever lost to it come first, and the note goes above them, not in front of them
    if (l.length) { await g.wait(1.5); read = 2.4; headline(`Of those six, ${f} went furthest. ${plural(l.length, 'person', 'people')} knew.`, '#23994a', 9, 128); }
  }
  await g.wait(read); g.hud.layer.querySelector('.derbynews')?.remove();

  // ------------------------------------------------------------ prizes
  const places: Player[][] = [winners.map(r => r.p)]; let since = -1;
  for (const r of order.slice(winners.length).sort((a, b) => a.done - b.done)) { if (since >= 0 && r.done - since <= 0.05) places[places.length - 1]!.push(r.p); else { places.push([r.p]); since = r.done; } }
  for (const r of lost) places.push([r.p]);
  // the prizes are written for people who are in the room
  const field = rs.filter(r => !winners.includes(r) && !g.extra(r.p)), top = (f: (r: Runner) => number) => [...field].sort((a, b) => f(b) - f(a))[0], most = top(r => r.faints), air = top(r => r.flown), tail = lost.filter(r => !g.extra(r.p)).pop() ?? order.filter(r => field.includes(r)).pop();
  const times = (k: number) => ['never', 'once', 'twice', 'three times', 'four times', 'five times'][k] ?? k + ' times', flat = squashed.find(r => field.includes(r)), gapS = goat ? Math.max(1, Math.round((F - nose(goat)) * 0.42)) : 0, dressed = wearer as Runner | null;
  const worst = goat && slug && field.includes(goat) ? { p: goat.p, why: `Lost to a snail by ${plural(gapS, 'metre')}` }
    : flat ? { p: flat.p, why: 'Fainted, then flattened by a cheese' }
    : most && most.faints >= g.span(2, 3, 5) ? { p: most.p, why: `Fainted ${times(most.faints)}${most.pond ? ', once in a pond' : ` in one ${g.span('short ', 'short ', '')}race`}` }
    : air && air.flown > 3 ? { p: air.p, why: `Travelled ${Math.round(air.flown * 0.42)} metres by goose` }
    : most?.pond ? { p: most.p, why: 'Fainted in a duck pond' }
    : dressed && field.includes(dressed) ? { p: dressed.p, why: 'Wore the washing and still lost' }
    : tail ? { p: tail.p, why: most && most === tail && most.faints ? 'Last home, after a lovely lie down' : 'Barely beat a snail' } : undefined;
  const best = heat ? 'A dead heat, too close to measure' : ed === 'legs' ? 'Crossed the line on three legs' : dressed === first ? 'Won it wearing the washing' : cm < 100 && second ? `Won by ${cm} centimetres of ${part}` : first.faints ? `Won by ${far}, despite fainting ${times(first.faints)}` : `Won by ${far} without fainting once`;
  g.finish({ order: places, best, worst, marks: { of: speed, say: q => `${q.toFixed(1)} kilometres an hour` } });
}
