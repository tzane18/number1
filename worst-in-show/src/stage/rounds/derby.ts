import { clamp, damp, lerp, ordinal, plural } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { h, pic } from '../ui/hud';
import type { Puppet } from '../world/puppet';
import { buildStreet, COURSE, GOOSE, LANE, SNAIL, type Set as Street } from './_derby_set';

/**
 * The Derby. The phone is a pair of lungs: hold to run, let go to breathe, hold too long and lie down for a bit.
 * The nearer you are to fainting the faster you go, so the whole race is a bet against your own nerve.
 * After the photo finish everybody who is home cheers for the snail, and the last ones race it for their dignity.
 */
const DRAIN = 3.1, FILL = 2.0, FAINT = 3.2;
const WALK = 1.7, TOP = 6.2;

interface Runner {
  p: Player; u: Puppet; x: number; y: number; z: number; v: number; vy: number;
  /** lane they drift back to */ lane: number;
  /** how far back on the grid they stood. Paid back in the first seconds so the grid costs nobody anything */ lag: number;
  /** how far the paper sticks out in front of the feet. Whoever drew a long face wins the photo */ nose: number;
  air: number; out: number; held: boolean;
  faints: number; pond: boolean; flown: number; caked: boolean;
  coat: number; coatC: string; spin: number; puff: number;
  fly: { t: number; T: number; x0: number; x1: number; h: number; z1: number } | null;
  /** seconds on the race clock when their nose crossed */ done: number; place: number;
}

let street: Street, favs: Player[] = [];

const derby: Round = {
  id: 'derby', name: 'The Derby', how: 'Hold to run. Let go to breathe.', mood: 'nerve', thumb: 'puff', min: 2, max: 40, secs: 65, music: 'race', light: 'day',
  lines: {
    'derby.title': [{ w: 'R', t: 'Four hundred years of history. All of it regrettable.' }, { w: 'D', t: 'Every single one of them forgot to train.' }, { w: 'R', t: 'The sport of kings. Performed by this lot.' }],
    'derby.off': [{ w: 'R', t: 'And they are off! Some of them forwards!' }, { w: 'D', t: 'Look at all those tiny shoes!' }, { w: 'R', t: 'They are running! I use the word loosely.' }, { w: 'D', t: 'Remember to breathe, everybody!' }],
    'derby.faint': [{ w: 'R', t: '{p} has forgotten to breathe.' }, { w: 'R', t: 'A short lie down for {p}.' }, { w: 'D', t: 'Face first! Straight into the street!' }, { w: 'R', t: '{p} is inspecting the road.' }, { w: 'D', t: 'Is it nap time already?' }],
    'derby.cake': [{ w: 'R', t: 'That was a wedding cake.' }, { w: 'D', t: 'That cake took them four days!' }, { w: 'R', t: 'The wedding is off. Thank you, {p}.' }, { w: 'R', t: 'Three tiers. Mostly mine.' }],
    'derby.goose': [{ w: 'R', t: 'Who opened the crate?' }, { w: 'D', t: 'The goose is loose!' }, { w: 'R', t: 'It said do not open. In capitals.' }, { w: 'D', t: 'Run, babies! Run from the goose!' }],
    'derby.fling': [{ w: 'R', t: 'The goose has taken {p}.' }, { w: 'D', t: 'That is one way to travel!' }, { w: 'R', t: 'First class goose for {p}.' }, { w: 'R', t: 'The goose is within its rights.' }],
    'derby.photo': [{ w: 'R', t: 'It is all about the nose.' }, { w: 'D', t: 'Somebody check the noses!' }, { w: 'R', t: 'Nobody breathe. That is how we got here.' }],
    'derby.snail': [{ w: 'R', t: 'And now, the snail.' }, { w: 'D', t: 'Do not lose to the snail!' }, { w: 'R', t: 'The snail has trained all year for this.' }, { w: 'D', t: 'Come on, snail! Sorry, everyone else!' }],
    'derby.beaten': [{ w: 'R', t: 'Beaten by a snail. Magnificent, {p}.' }, { w: 'D', t: 'The snail did it! I am crying!' }, { w: 'R', t: 'History will remember {p}.' }, { w: 'R', t: 'In fairness, a very quick snail.' }],
  },

  set(g) {
    const n = g.players.length; favs = n <= 8 ? [...g.players] : g.rng.shuffle(g.players).slice(0, 6);
    street = buildStreet(g, favs); grid(g);
    const w = g.world; w.light('day', { sky: '#ffe2c4', spread: 22 }); w.look({ x: -4.2, y: 5.4, z: 23.5, lx: -4.2, ly: 3.75, lz: -2, fov: 28 }, 0);
  },
  play: race,
};
export default derby;

const scaleFor = (n: number) => (n <= 6 ? 1.25 : n <= 12 ? 1.05 : n <= 20 ? 0.92 : 0.8);

/** Line them up in a grid so that nobody stands behind anybody. */
function grid(g: Game): Runner[] {
  const n = g.players.length, sc = scaleFor(n), rows = n <= 8 ? 1 : n <= 18 ? 2 : 3, cols = Math.ceil(n / rows), gap = Math.min(2.1 * sc, 13 / cols), order = g.rng.shuffle(g.players);
  return order.map((p, i) => {
    const c = Math.floor(i / rows), row = i % rows, u = g.puppet(p); u.scale = sc;
    const z = rows === 1 ? (c % 2 ? 2 : 0) : lerp(LANE - 0.4, -2.6, row / (rows - 1)), x = -0.6 - c * gap - (row * gap) / rows, nose = u.w * 0.5 * sc;
    u.place(x, 0, z); u.face = 1; u.mood = 'idle';
    return { p, u, x, y: 0, z, v: 0, vy: 0, lane: rows === 1 ? lerp(-LANE, LANE, (i * 0.618) % 1) : z + g.rng.range(-1.3, 1.3), lag: -x, nose, air: 1, out: 0, held: false, faints: 0, pond: false, flown: 0, caked: false, coat: 0, coatC: '#7d4f30', spin: 0, puff: 0, fly: null, done: 0, place: 0 };
  });
}

async function race(g: Game) {
  const w = g.world, C = COURSE, S = street, n = g.players.length, sc = scaleFor(n), rs = grid(g), of = new Map(rs.map(r => [r.p, r]));
  let F: number = C.end, T = 0, going = false;
  const nose = (r: Runner) => r.x + r.nose, running = () => rs.filter(r => !r.done), tagAlways = n <= 12;
  const name = (r: Runner, secs = 1.8, size = 1) => { if (!tagAlways) w.tag(r.u, r.p.name, { c: r.p.c, secs, size }); };

  // ------------------------------------------------------------ the betting
  w.tagAll(g.players, 12); g.hud.prompt('Who will win?', 'Back somebody. Nobody will know.', true);
  const bets = await g.choose({ ask: n <= 8 ? 'Back a winner!' : 'Which of these goes furthest?', secs: 9, cols: 2, opts: favs.map(p => ({ t: p.name, d: p.look ?? p.d ?? undefined, c: p.c })) });
  const count = favs.map((_, i) => [...bets.values()].filter(v => v === i).length); S.board(count); g.play('stamp'); w.shake(0.12); g.hud.prompt(null);
  g.pads({ k: 'puff', label: 'RUN!', rest: 'let go to breathe', drain: DRAIN, fill: FILL, faint: FAINT, lock: true });
  await g.wait(1.3);
  g.hud.prompt('Hold to run. Let go to breathe!', 'Hold too long and you faint', true);
  const wide = n <= 6 ? 19 : n <= 12 ? 22 : 25, shot = (cx: number, width = wide) => { const d = width / 0.887; return { x: cx + 1.5, y: 1.6 + d * 0.21, z: d, lx: cx, ly: 1.9 + width * 0.03, lz: 0, fov: 28 }; };
  w.look(shot(-3), 1.7); for (const r of rs) r.u.mood = 'brace';
  await g.wait(0.9); await g.countdown('RUN!'); g.hud.prompt(null);

  // ------------------------------------------------------------ the map along the top: everybody can always find themselves
  const px = (v: number) => g.hud.px(v), MW = 1330, icon = n > 16 ? 58 : 74, pins = new Map<object, HTMLElement>();
  const bar = h('div.card', { style: `position:absolute;left:${px(40)};top:${px(30)};width:${px(MW + 60)};height:${px(104)};opacity:.96` });
  const seg = (a: number, b: number, c: string) => bar.append(h('i', { style: `position:absolute;left:${px(30 + (a / C.end) * MW)};width:${px(((b - a) / C.end) * MW)};top:${px(66)};height:${px(20)};background:${c};border-radius:${px(9)}` }));
  seg(0, C.end, '#e6cfa3'); seg(C.mud[0], C.mud[1], '#8b5a34'); seg(C.shop[0], C.shop[1], '#f3a5b5'); seg(C.pond[0], C.pond[1], '#5cb8d6'); seg(C.end - 1.4, C.end, '#d8392f');
  const pin = (key: object, d: Parameters<typeof pic>[0], c: string, size: number, zi: number) => { const cv = pic(d, 110); cv.style.cssText = `max-width:100%;max-height:100%;filter:drop-shadow(0 0 ${px(3)} ${c}) drop-shadow(0 0 ${px(2)} ${c})`; const e = h('div', { style: `position:absolute;left:0;bottom:${px(24)};width:${px(size)};height:${px(size)};margin-left:${px(30 - size / 2)};display:grid;place-items:end center;z-index:${zi}` }, cv); pins.set(key, e); bar.append(e); return e; };
  for (const r of rs) pin(r, r.p.look ?? r.p.d, r.p.c, icon, 2); pin('snail' as unknown as object, SNAIL, '#37a93c', 60, 1); const gpin = pin('goose' as unknown as object, GOOSE, '#ff8a1f', 88, 60); gpin.style.display = 'none';
  g.hud.layer.append(bar);
  let pinT = 0; const pinTo = (e: HTMLElement, x: number) => { e.style.transform = `translateX(${px(clamp(x / F, -0.01, 1.012) * MW)})`; };
  const movePins = (dt: number) => { pinT -= dt; if (pinT > 0) return; pinT = 0.12; const l = [...rs].sort((a, b) => a.x - b.x); l.forEach((r, i) => { const e = pins.get(r)!; pinTo(e, r.x); e.style.zIndex = String(2 + i); }); pinTo(pins.get('snail' as unknown as object)!, S.snail.x); if (S.goose.visible) { gpin.style.display = 'grid'; pinTo(gpin, S.goose.x); } };

  const headline = (text: string, c: string, secs: number) => { g.hud.layer.querySelector('.derbynews')?.remove(); const e = h('div.card.toast.derbynews', { style: `--c:${c};position:absolute;left:${px(40)};top:${px(158)};font-size:${px(56)}` }, text); g.hud.layer.append(e); g.later(secs, () => e.remove()); };

  // ------------------------------------------------------------ thumbs
  g.onInput = (p, i) => {
    const r = of.get(p); if (!r || p.pad?.k !== 'puff' || !going) return;
    if (i.v === 1) { r.held = true; if (r.out > 0 && r.out < 0.6) r.out = 0; } else if (i.v === 0) r.held = false; else if (i.v === 2) { r.held = false; faint(r); }
  };
  g.botPlay = (p, dt, send) => {
    const b = p.bot!, r = of.get(p); if (!r || p.pad?.k !== 'puff') return false; if (p.pad.lock || !going) return true;
    if (r.out > 0) { b.t = g.rng.range(0.1, 0.5); return true; }
    b.t -= dt; if (b.plan > 3 || b.plan < -3) b.plan = 0;
    // plan is how much puff they mean to keep. The bold and clumsy ones plan on none at all
    if (r.held) { if (r.air <= 0.012) { send({ v: 2, t: g.ms }); return true; } if (r.air < b.plan) { send({ v: 0, t: g.ms }); b.plan = 0.5 + b.skill * 0.35 + g.rng.range(-0.15, 0.12); b.t = 0.1; } }
    else if (b.t <= 0 && r.air > Math.min(0.95, Math.max(0.35, b.plan))) { send({ v: 1, t: g.ms }); b.plan = 0.04 + (1 - b.nerve) * 0.2 + g.rng.bell() * 0.21 * (1.3 - b.skill); }
    return true;
  };

  // ------------------------------------------------------------ disasters
  let said = 0, birdAt = 0; const nests: (Runner | null)[] = S.birds.map(() => null), stars = { cake: false, goose: 0, gooseCd: 0, bite: 0, prey: null as Runner | null };
  const say = (key: string, o: { p?: Player } = {}, gap = 5) => { if (g.now - said < gap) return; said = g.now; void g.say(key, o).catch(() => {}); };
  const inPond = (x: number) => x > C.pond[0] + 0.3 && x < C.pond[1] - 0.2, inMud = (x: number) => x > C.mud[0] && x < C.mud[1];
  const seen = (r: Runner) => Math.abs(r.x - w.shot.lx) < wide * 0.55;
  function faint(r: Runner) {
    if (r.out > 0 || r.done) return; r.out = FAINT; r.air = 0; r.faints++; r.held = false; if (inPond(r.x)) r.pond = true;
    g.moment(r.p, inPond(r.x) || inMud(r.x) ? 2 : 1); nests[birdAt++ % nests.length] = r;
    if (seen(r)) { g.play(r.faints % 2 ? 'thud' : 'boing', { pan: (r.x - w.shot.lx) / 14 }); g.play('deflate', { vol: 0.5 }); name(r); r.u.punch(-0.35); w.shake(0.1); say('derby.faint', { p: r.p }, 7); }
  }
  const fling = (r: Runner, lead: number) => {
    const x1 = Math.max(r.x + 6, Math.min(r.x + 17, lead - 3)); r.fly = { t: 0, T: 1.25, x0: r.x, x1, h: 5.4, z1: r.z }; r.flown += x1 - r.x;
    g.moment(r.p, 3); g.hit({ x: r.x, y: 0.4, z: r.z, tall: 2 }, 2, r.p.c); g.play('horn', { rate: 1.5 }); g.play('whoosh'); w.bits.burst('feather', r.x, 1.6, r.z + 0.4, 16, { colours: ['#ffffff', '#fff3df'], speed: 5 });
    g.fx(r.p, { m: 'GOOSE!', sub: 'You may land soon', v: [120, 40, 160], s: 'hurt', ms: 1300, f: '#ff8a1f' }); g.spot(r.p); say('derby.fling', { p: r.p }, 3.5);
  };

  // ------------------------------------------------------------ one step of the race. `slow` bends movement but never anybody's breath
  const step = (dt: number) => {
    const real = dt; dt *= w.slow; T += dt; const live = running(), lead = Math.max(...rs.map(nose));
    for (const r of rs) {
      const u = r.u;
      if (r.done) { // home: catch your breath in the winners' enclosure and look back at the misery
        const tx = F + 2.6 + (r.place % 5) * 1.75 * sc + (Math.floor(r.place / 5) % 2) * 0.85 * sc, tz = 4 - Math.floor(r.place / 5) * 1.6; r.x = damp(r.x, tx, 1.6, dt); r.z = damp(r.z, tz, 1.6, dt); u.vx = tx - r.x; u.face = tx - r.x > 0.7 ? 1 : -1; u.mood = tx - r.x > 0.7 ? 'run' : 'cheer'; r.spin = damp(r.spin, 0, 9, dt); r.y = damp(r.y, 0, 9, dt); u.flash = damp(u.flash, 0.0, 1, dt); u.x = r.x; u.y = r.y; u.z = r.z; u.spin = r.spin; continue;
      }
      // a phone that has gone quiet cannot hold its breath for ever
      if (!r.p.on && !r.p.bot) r.held = false;
      const down = r.out > 0; if (down) { r.out -= real; if (r.out <= 0) { r.air = 1; r.held = r.p.held; r.vy = 4.2; if (seen(r)) g.play('jump', { vol: 0.4 }); } }
      else if (r.held) { r.air -= real / DRAIN; if (r.air < -0.22) faint(r); } else r.air = Math.min(1, r.air + real / FILL);
      const hot = r.held && !down ? clamp((0.34 - r.air) / 0.34) : 0, wet = inPond(r.x), mud = inMud(r.x), b = r.p.body;
      if (r.fly) {
        const f = r.fly; f.t += dt; const k = clamp(f.t / f.T); r.x = lerp(f.x0, f.x1, k); r.y = Math.sin(k * Math.PI) * f.h; r.spin = -k * Math.PI * 4; u.mood = 'flail'; u.vx = 9; u.vy = Math.cos(k * Math.PI) * 9;
        if (k >= 1) { r.fly = null; r.y = 0; r.spin = 0; r.v = 4; r.vy = 0; u.punch(-0.5); const pd = inPond(r.x); w.bits.burst(pd ? 'drop' : 'puff', r.x, 0.3, r.z + 0.3, 16, pd ? { colours: ['#d9f4fb', '#8fd6ea'], up: 7 } : {}); if (seen(r)) { g.play(pd ? 'splash' : 'splat'); w.shake(0.2); } }
        u.x = r.x; u.y = r.y; u.z = r.z; u.spin = r.spin; continue;
      }
      const behind = clamp((lead - nose(r)) / 45), ground = mud ? 0.66 * (0.72 + 0.28 * b.grip) : wet ? 0.74 * (0.78 + 0.22 * b.drag) : 1;
      const want = down ? 0 : (r.held ? TOP * (1 + (b.stride - 1) * 0.22) * (1 + hot * 0.42) * (1 + behind * 0.14) : WALK) * ground;
      r.v = damp(r.v, want, down ? 2.6 : r.held ? 2.5 / b.heft : 4.5, dt);
      const back = r.lag * (1 - Math.exp(-0.45 * dt)); r.lag -= back; r.x += r.v * dt + (T > 0 ? back : 0);
      // stay out of each other's pockets
      for (const q of live) if (q !== r && Math.abs(q.x - r.x) < 0.9 * sc) { const dz = r.z - q.z || (r.p.slot > q.p.slot ? 0.01 : -0.01); if (Math.abs(dz) < 0.85 * sc) {
        if (q.out > 0 && !down && r.y <= 0.01 && r.v > 1.5 && Math.abs(q.x - r.x) < 0.4) { r.vy = 5.4; q.u.punch(-0.35); if (seen(r)) g.play('squeak', { vol: 0.7 }); } // a relative makes a good trampoline
        r.z += Math.sign(dz) * dt * 0.9; } }
      r.z = clamp(damp(r.z, r.lane, 0.5, dt), -LANE, LANE + 0.5);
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
        if (hot > 0.25 && !down) w.bits.burst('puff', r.x, u.tall * 0.96 + r.y, Z, 1, { colours: ['#ffffff'], speed: 0.8, up: 2.6, size: 0.3, life: 0.4 });
        if (!r.held && !down && r.v < 2.4) w.bits.burst('puff', r.x + r.nose + 0.1, u.tall * 0.6 + r.y, Z, 1, { colours: ['#ffffff'], speed: 0.7, dx: 1.6, up: 0.3, size: 0.24, life: 0.4 });
      }
      // body language. A held breath shows: they go red, then redder
      r.spin = damp(r.spin, down ? (wet ? -Math.PI : -Math.PI / 2) : 0, down ? 9 : 12, dt); const flat = Math.min(1, Math.abs(r.spin) / (Math.PI / 2)), drop = (u.legLen * 0.86 + u.h * 0.42 - u.w * 0.42) * u.scale * flat;
      u.mood = down ? 'dizzy' : r.y > 0.4 ? 'air' : r.v > 0.5 ? 'run' : 'idle'; if (wet && !down) u.mood = r.held ? 'flail' : 'float';
      if (!down && !r.held && !wet) u.jolt(Math.sin(T * 9 + r.p.slot) > 0.85 ? 0.11 : 0);
      if (hot > 0.02) { u.flashColour.set('#f0281a'); u.flash = 0.12 + hot * 0.5; if (hot > 0.55) u.punch(Math.sin(T * 60 + r.p.slot) * 0.02); } else { u.flashColour.set(r.coatC); u.flash = r.coat; }
      u.vx = r.v; u.vy = r.vy; u.vz = 0; u.face = 1; u.x = r.x; u.y = r.y - (wet ? drop * 0.35 : drop) + (wet && down ? 0.35 : 0); u.z = r.z; u.spin = r.spin;
      if (nose(r) >= F && going) { r.done = T - (nose(r) - F) / Math.max(1, r.v); r.place = rs.filter(q => q.done && q !== r).length; u.flash = 0; r.spin = 0; }
    }
    for (const [i, r] of nests.entries()) S.birds[i]!.forEach((m, k) => { m.visible = !!r && r.out > 0 && !r.fly; if (!r || !m.visible) return; const a = T * 5 + k * 2.1; m.position.set(r.x + (inPond(r.x) ? 0 : r.u.h * 0.5 * sc) + Math.cos(a) * 0.75 * sc, r.u.w * 0.9 * sc + 0.55 + Math.sin(a * 2) * 0.1, r.z + 0.2 + Math.sin(a) * 0.5); m.scale.x = Math.sin(a) > 0 ? -1 : 1; });
    movePins(real);
  };

  // ------------------------------------------------------------ the snail, the cake, the goose
  let view = 0, back = 0, nextBack = 6.5, lastCut = 0, half = false, hurry = 0;
  let snailV = 1.1, cheer = 0;
  const snail = (dt: number, racing: boolean) => {
    const u = S.snail; if (!racing) { const l = running().map(r => r.x).sort((a, b) => a - b), aim = (l[Math.floor(l.length * 0.3)] ?? 0) + 2; snailV = damp(snailV, Math.abs(u.x - w.shot.lx) < wide * 0.7 ? 1.3 : clamp((aim - u.x) * 0.5, 0.6, 7), 3, dt); }
    u.x = Math.min(u.x + snailV * dt, F - 9 + (racing ? 99 : 0)); u.z = 5.2; u.vx = 0; u.mood = snailV > 1.6 ? 'cheer' : 'idle'; if (inPond(u.x)) u.y = -0.1; else u.y = 0; u.jolt(Math.sin(g.now * 5) * 0.02);
  };
  const cake = (r0: Runner) => {
    if (stars.cake) return; const near = r0.x > C.cake - 12; if (near && !S.cake.userData.z) S.cake.userData.z = 1;
    if (near) { S.cake.position.z = damp(S.cake.position.z, r0.z, 2.6, 1 / 40); S.bakers.forEach((u, i) => { u.z = S.cake.position.z - 0.1; u.x = C.cake + (i ? 1.9 : -1.9); u.mood = 'run'; u.vx = 2; if (!i) u.z -= 1.4; }); S.cake.rotation.z = Math.sin(g.now * 7) * 0.05; }
    if (nose(r0) < C.cake - 0.7) return; stars.cake = true; S.cake.visible = false;
    w.bits.burst('splat', C.cake, 2, r0.z + 0.5, 60, { colours: ['#fff3f5', '#f7a9b8', '#ffffff', '#e5342b'], speed: 7, up: 8, size: 0.5, life: 2.2, floor: 0.05 });
    g.hit({ x: C.cake, y: 1, z: r0.z, tall: 2 }, 2, '#f7a9b8'); g.play('splat'); g.play('crash', { delay: 0.08, vol: 0.6 }); g.play('gasp', { delay: 0.3 }); g.moment(r0.p, 2); r0.v = 0.4; r0.u.punch(-0.5);
    for (const r of rs) if (Math.abs(r.x - C.cake) < 3.4) { r.caked = true; r.coatC = '#ffc3d0'; r.coat = r === r0 ? 0.72 : 0.45; }
    S.bakers.forEach(u => { u.mood = 'sad'; u.vx = 0; }); g.fx(r0.p, { m: 'SPLAT!', sub: 'That was a wedding cake', f: '#f7a9b8', v: [90, 40, 90], ms: 1200 }); g.spot(r0.p); said = 0; say('derby.cake', { p: r0.p });
  };
  const goose = (dt: number) => {
    const u = S.goose; if (!u.visible) return; dt *= w.slow; stars.gooseCd -= dt;
    const l = running().filter(r => !r.fly).sort((a, b) => a.x - b.x), last = l[0], lead = Math.max(...rs.map(r => r.x)); u.y = inPond(u.x) ? -0.9 : 0;
    if (!last) { u.vx = 0; u.mood = 'idle'; return; }
    if (stars.bite > 0) { stars.bite -= dt; const r = stars.prey!; if (stars.bite <= 0 && !r.done) { fling(r, lead); u.jolt(-0.5); stars.gooseCd = 2.3; } return; }
    const gap = last.x - u.x, rest = stars.gooseCd > 0, tame = last.x > lead - 7 || last.x > F - 14, v = rest ? 1.2 : tame ? clamp((gap - 3.4) * 2, 0, 9) : clamp(gap * 2.2, 4.5, 11.5);
    u.x += v * dt; u.z = damp(u.z, last.z - 0.25, 2.5, dt); u.vx = v; u.face = 1; u.mood = rest ? 'cheer' : 'run'; u.vy = 0;
    if (!rest && !tame && gap < 2.4) { stars.bite = 0.35; stars.prey = last; u.jolt(0.6); u.punch(0.2); g.play('munch');
      // never let the goose do its best work off camera
      if (!seen(last) && going && T > lastCut + 4.5 && lead < F - 26) { back = 2.3; lastCut = T; nextBack = Math.max(nextBack, T + 7); view = 1; w.look(shot(last.x + 4, wide * 0.85), 0); } }
  };

  // ------------------------------------------------------------ where to look
  const camera = (dt: number) => {
    if (back > 0) lastCut = T;
    const l = running().sort((a, b) => nose(b) - nose(a)), a = l[0]!, z = l[l.length - 1]!; back -= dt;
    if (back <= 0 && T > nextBack && a.x - z.x > wide * 0.62 && nose(a) < F - 24 && !(a.x > C.cake - 27 && !half)) { back = 2.9; nextBack = T + 9.5; headline('Meanwhile, at the back', '#8a3fd1', 2.7); g.play('paper'); w.look(shot(z.x + wide * 0.16, wide * 0.8), 0); }
    if (back > 0) { w.chase(shot(z.x + wide * 0.16, wide * 0.8), 4); view = 1; if (!tagAlways) for (const r of l.slice(-3)) name(r, 0.6, 0.9); return; }
    // keep the front of the race on the right hand side and as many others as fit behind them
    const mates = l.slice(0, Math.max(2, Math.ceil(l.length * 0.6))), tail = mates[mates.length - 1]!, width = clamp(a.x - tail.x + 9 * sc, wide * 0.78, wide * 1.22), s = shot(nose(a) + 2.4 - width * 0.38, width);
    if (view === 1) { view = 0; w.look(s, 0); } else w.chase(s, 4.5);
    if (!tagAlways) for (const r of l.slice(0, 3)) name(r, 0.6, 0.9);
  };

  // ------------------------------------------------------------ go!
  going = true; g.ups({ lock: false }); for (const r of rs) { r.air = 1; r.held = false; } said = g.now - 3.8; say('derby.off'); g.play('gallop', { vol: 0.8 });
  let steps = 0, closing = false, carried = false, trot = 0;
  await g.loop(dt => {
    step(dt); const l = running().sort((a, b) => nose(b) - nose(a)), a = l[0]!;
    if (rs.some(r => r.done)) return true;
    snail(dt, false); cake(a); goose(dt); trot -= dt * w.slow; if (trot <= 0) { trot = 0.42; g.play(steps++ % 4 === 0 ? 'gallop' : 'step', { vol: 0.28 }); }
    const want = nose(a) > C.end - 32 ? 1.22 : half ? 1.1 : 1; if (want !== hurry) { hurry = want; g.sound.hurry(want); }
    // halfway: somebody has opened the crate
    if (!half && nose(a) > C.crate) {
      half = true; const z = l[l.length - 1]!, u = S.goose; S.crate.children.forEach((m, i) => { m.rotation.z = 0.5 - i * 0.7; m.position.y += 0.4; }); u.visible = true; u.place(z.x - 8, 0, z.z); back = Math.max(3.4, 0); nextBack = T + 10; view = 1;
      g.play('crash'); g.play('horn', { rate: 1.4, delay: 0.25 }); w.look(shot(z.x - 1.5, wide * 0.9), 0); headline('The goose is loose!', '#ff8a1f', 2.8); said = 0; say('derby.goose'); g.fx(g.players, { v: [50, 40, 50] });
    }
    // nobody gets there in time? then the line is brought to them
    if (T > 33 && !closing) { const need = (F - nose(a)) / Math.max(1, 43 - T), short = need - 4.3; if (short > 0.2) { F -= Math.min(short, 16) * dt; S.line.position.x = F; S.reg.x = F + 5; S.dot.x = F + 7.6; S.reg.mood = S.dot.mood = 'run'; S.reg.vx = S.dot.vx = -6; if (!carried && T > 35) { carried = true; headline('They are bringing the line to them', '#d8392f', 3.4); g.play('whistle'); } } else if (carried) { S.reg.mood = S.dot.mood = 'idle'; S.reg.vx = S.dot.vx = 0; } }
    if (closing) { w.slow = damp(w.slow, 0.3, 5, dt); w.chase({ x: F, y: 2.4, z: 15 * sc ** 0.6, lx: F - 1.8 * sc, ly: 1.95 * sc ** 0.6, lz: 0, fov: 27 }, 3.4); }
    else if (F - nose(a) < 6.5) { closing = true; back = 0; if (view === 1) w.look(shot(nose(a) - 4), 0); g.sound.dip(0.1, 0.2); g.play('roll', { vol: 0.9 }); headline('Photo finish!', '#d8392f', 1.6); }
    else camera(dt);
    return false;
  });

  // ------------------------------------------------------------ the photograph
  going = false; w.slow = 0.0005; g.ups({ lock: true, label: 'Say cheese!' }); for (const r of rs) { r.p.held = false; r.held = false; }
  const first = rs.filter(r => r.done).sort((a, b) => a.done - b.done)[0]!; first.place = 0;
  const winners = rs.filter(r => r === first || (r.done && r.done - first.done <= 0.05) || (!r.done && !r.out && !r.fly && nose(r) + r.v * 0.05 >= F));
  const second = rs.filter(r => !winners.includes(r)).sort((a, b) => nose(b) - nose(a))[0]; const cm = second ? Math.max(1, Math.round((nose(first) - nose(second)) * 42)) : 0;
  const far = cm >= 100 ? plural(Math.round(cm / 100), 'metre') : `${cm} centimetres`;
  const pz = first.z; Object.assign(w.shot, { x: F - 0.1, y: 2.1, z: pz + 11.5 * sc ** 0.6, lx: F - 1.4 * sc, ly: 1.75 * sc ** 0.6, lz: pz, fov: 26 }); w.look({ ...w.shot }, 0);
  for (const r of winners) { r.done ||= first.done; }
  g.sound.dip(0.02, 0.05); g.play('stamp'); await g.wait(0.06);
  const photo = document.createElement('canvas'); photo.width = 1200; photo.height = 675;
  { // take the picture off the stage itself, in black and white, as the law requires
    w.renderer.render(w.scene, w.cam); const c = photo.getContext('2d')!; c.filter = 'grayscale(1) contrast(1.25) brightness(1.06)'; c.drawImage(w.canvas, 0, 0, 1200, 675); c.filter = 'none';
    const at = (x: number, y: number, z: number) => { const q = w.screen(x, y, z); return [(q.x / innerWidth) * 1200, (q.y / innerHeight) * 675] as const; };
    const [lx] = at(F, 1, first.z); c.strokeStyle = '#e5342b'; c.lineWidth = 5; c.beginPath(); c.moveTo(lx, 0); c.lineTo(lx, 675); c.stroke();
    const show = [...winners, ...rs.filter(r => !winners.includes(r) && F - nose(r) < 5).sort((a, b) => nose(b) - nose(a)).slice(0, 2)];
    show.forEach((r, i) => { const [nx, ny] = at(nose(r), r.u.y + r.u.tall * 0.55, r.z); c.strokeStyle = '#ffd34d'; c.lineWidth = 4; if (i >= winners.length) { c.setLineDash([12, 9]); c.beginPath(); c.moveTo(nx, ny - 60); c.lineTo(nx, ny + 60); c.stroke(); c.beginPath(); c.moveTo(nx, ny); c.lineTo(lx, ny); c.stroke(); c.setLineDash([]); } });
  }
  const title = winners.length > 1 ? 'DEAD HEAT!' : cm < 100 ? 'By a nose!' : 'What a finish!', who = winners.map(r => r.p.name).join(' and ');
  const flash = h('div', { style: 'position:absolute;inset:0;background:#fff;transition:opacity .5s;z-index:3' }), dark = h('div', { style: 'position:absolute;inset:0;background:rgba(29,20,30,.72);z-index:1' });
  photo.style.cssText = `width:${px(1200)};height:${px(675)};display:block`;
  const cap = h('div', { style: `text-align:center;font-size:${px(76)};line-height:1.05;padding:${px(14)} 0 ${px(4)};visibility:hidden` }, who), foot = h('div', { style: `text-align:center;font-size:${px(46)};line-height:1.1;font-weight:700;visibility:hidden` }, winners.length > 1 ? title : `${title}${second ? ` ${far} clear of ${second.p.name}` : ''}`);
  const card = h('div', { style: `position:absolute;left:50%;top:${px(40)};transform:translateX(-50%) rotate(-1.6deg);background:#fffdf6;padding:${px(26)} ${px(26)} ${px(20)};box-shadow:0 ${px(20)} ${px(50)} rgba(0,0,0,.5);z-index:2` }, photo, cap, foot);
  bar.style.display = 'none'; g.hud.layer.append(dark, card, flash); g.play('bang', { vol: 0.5, rate: 1.7 }); g.fx(g.players, { f: '#ffffff', ms: 300 }); 
  await g.wait(0.08); flash.style.opacity = '0'; await g.wait(0.95);
  said = 0; say('derby.photo'); await g.wait(1.0);
  cap.style.visibility = foot.style.visibility = 'visible'; g.sound.dip(1, 0.3); g.play('win'); g.play('cheer', { delay: 0.15 }); for (const r of winners) g.fx(r.p, { m: 'FIRST!', sub: 'Your nose did that', f: '#f5b52e', s: 'win', v: [60, 40, 160], ms: 1600 });
  const paid = (ok: (i: number) => boolean) => { const l = [...bets].filter(([, v]) => v >= 0 && ok(v)).map(([p]) => p); for (const p of l) g.bonus(p, 150, 'Your bet came in!'); return l; };
  const lucky = n <= 8 ? paid(i => winners.some(r => r.p === favs[i])) : [];
  await g.wait(1.9);

  // ------------------------------------------------------------ and now, the snail
  const rest = rs.filter(r => !winners.includes(r)).sort((a, b) => nose(b) - nose(a)), deep = Math.max(1, ...rest.map(r => F - nose(r)));
  // nobody can see the street behind the photograph, so everybody left is brought close enough to matter
  for (const r of rest) { r.done = 0; const q = F - nose(r); r.x = F - Math.max(0.4, deep < 11 ? q + (11 - deep) * (q / deep) ** 3 : q < 6 ? q : 6 + ((q - 6) * Math.min(deep - 6, 11)) / (deep - 6)) - r.nose; r.fly = null; r.lag = 0; r.v = Math.min(r.v, 3); r.air = 1; if (F === C.end && r.x < C.pond[1]) r.x = C.pond[1] + g.rng.range(0, 0.6); }
  winners.forEach((r, i) => { r.place = i; }); S.snail.place(F - S.snail.w * 0.5 * S.snail.scale - clamp(Math.max(0, ...rest.map(r => F - nose(r))) * 0.32, 3, 6), 0, 5.2); S.goose.visible = false; back = 0;
  w.slow = 1; w.look(shot(F - 4.6, n > 12 ? 23 : 21), 0); going = true; bar.style.display = ''; for (const e of [dark, card, flash]) e.remove();
  if (lucky.length) g.hud.toast(`${lucky.length > 3 ? plural(lucky.length, 'person', 'people') : lucky.map(p => p.name).join(', ')} backed the winner. Plus 150!`, '#23994a', 3.4);
  const home = (r: Runner) => { g.pad(r.p, { k: 'btn', mode: 'tap', label: 'GO SNAIL!', sub: `You came ${ordinal(r.place + 1)}. Cheer for the snail!`, tone: '#37a93c' }); };
  for (const r of winners) home(r); g.ups({ lock: false, label: 'BEAT THE SNAIL!' }, rest.map(r => r.p)); w.tag(S.snail, 'The Snail', { c: '#37a93c' });
  g.hud.prompt('Do not lose to the snail!', undefined, true); bar.style.display = 'none'; g.sound.hurry(1.3); said = 0; say('derby.snail');
  const order: Runner[] = [...winners]; let slug = 0, tense = false; const t0 = T; for (const r of rest) name(r, 3);
  if (rest.length) await g.loop((dt, t) => {
    step(dt); goose(dt);
    for (const r of rest) if (r.done && !order.includes(r)) { r.place = order.length; order.push(r); home(r); g.sound.ladder(order.length, 0.4); name(r, 1.2); g.fx(r.p, { m: ordinal(r.place + 1) + '!', sub: 'Safe from the snail', v: [40], ms: 900 }); }
    let taps = 0; for (const r of order) { taps += r.p.taps; r.p.taps = 0; } cheer = Math.max(0, cheer + (taps * 0.17) / order.length ** 0.8 - cheer * 1.1 * dt); snailV = (0.8 + Math.min(1.2, cheer)) * w.slow; snail(dt, true);
    const sn = S.snail.x + S.snail.w * 0.5 * S.snail.scale, l = running(), last = l.length ? Math.max(...l.map(nose)) : F; if (taps) { S.snail.punch(0.05); if (g.rng.chance(0.15)) w.bits.burst('heart', S.snail.x, 1.6, 5.8, 1, { up: 3, speed: 1 }); }
    if (!tense && l.length && l.length <= 3 && F - sn < 2.2 && F - last < 7) { tense = true; w.slow = 0.4; g.play('ooh'); g.sound.dip(0.2); w.look({ ...shot(F - 2.2, 14) }, 0.8); }
    if (sn >= F && l.length) { slug = g.now; return true; }
    return !l.length || t > 11;
  });
  w.slow = 1; g.sound.dip(1, 0.3); void t0; g.hud.prompt(null);
  const lost = running().sort((a, b) => nose(b) - nose(a)); going = false;
  const goat = lost[lost.length - 1];
  if (goat && slug) {
    // glory, one centimetre per second
    for (const r of lost) { r.u.mood = 'sad'; r.u.vx = 0; g.fx(r.p, { m: 'SNAILED!', sub: 'It had a head start', f: '#37a93c', v: [160, 60, 160], s: 'hurt', ms: 1700 }); }
    goat.u.mood = 'flail'; goat.u.flash = 0; g.moment(goat.p, 4); w.look({ ...shot((F + goat.x) / 2, clamp(F - goat.x + 9, 13, 24)) }, 0.7); g.hit({ x: F, y: 0.5, z: 5.5, tall: 1.5 }, 3, '#37a93c'); w.bits.confetti(F, 8, 2, 14, 150); g.play('win'); g.play('cheer'); g.play('laugh', { delay: 0.5 }); S.snail.mood = 'cheer'; w.tag(S.snail, 'The Snail wins!', { c: '#37a93c', size: 1.3 }); w.tag(goat.u, goat.p.name, { c: goat.p.c, size: 1.3 }); goat.p.spot++;
    said = 0; say('derby.beaten', { p: goat.p });
    g.during((dt, t) => { goat.u.spin = damp(goat.u.spin, -Math.PI / 2, 5, dt * (t > 0.5 ? 1 : 0)); const k = clamp(Math.abs(goat.u.spin) / (Math.PI / 2)); goat.u.y = -(goat.u.legLen * 0.86 + goat.u.h * 0.42 - goat.u.w * 0.42) * goat.u.scale * k; if (t > 0.9) goat.u.mood = 'dizzy'; S.snail.x += dt * 0.7; });
  } else { g.play('win'); g.play('cheer'); w.bits.confetti(F, 8, 2, 16, 120); S.snail.mood = 'sad'; w.look({ ...shot(F + 3, wide * 0.85) }, 0.9); g.hud.toast('Everybody beat the snail. The snail is fine.', '#37a93c', 2.4); }
  g.rest('Look at the TV!');
  if (n > 8) { // the best of the six favourites pays out
    const rank = (p: Player) => { const r = of.get(p)!, i = order.indexOf(r); return i >= 0 ? (winners.includes(r) ? 0 : i) : 1000 - nose(r); }, top = Math.min(...favs.map(rank)), l = paid(i => rank(favs[i]!) === top), f = favs.filter(p => rank(p) === top).map(p => p.name).join(' and ');
    if (l.length) g.hud.toast(`${f} was the best bet. ${plural(l.length, 'person', 'people')} knew.`, '#23994a', 2.6);
  }
  await g.wait(2.7);

  // ------------------------------------------------------------ prizes
  const places: Player[][] = [winners.map(r => r.p)]; let since = -1;
  for (const r of order.slice(winners.length).sort((a, b) => a.done - b.done)) { if (since >= 0 && r.done - since <= 0.05) places[places.length - 1]!.push(r.p); else { places.push([r.p]); since = r.done; } }
  for (const r of lost) places.push([r.p]);
  const field = rs.filter(r => !winners.includes(r)), most = [...field].sort((a, b) => b.faints - a.faints)[0], air = [...field].sort((a, b) => b.flown - a.flown)[0], tail = lost[lost.length - 1] ?? order[order.length - 1]!, times = (k: number) => ['never', 'once', 'twice', 'three times', 'four times', 'five times'][k] ?? k + ' times';
  const gapS = goat ? Math.max(1, Math.round((F - nose(goat)) * 0.42)) : 0;
  const worst = goat && slug && !winners.includes(goat) ? { p: goat.p, why: `Lost to a snail by ${plural(gapS, 'metre')}` }
    : most && most.faints >= 3 ? { p: most.p, why: `Fainted ${times(most.faints)}${most.pond ? ', once in a pond' : ' in one short race'}` }
    : air && air.flown > 3 ? { p: air.p, why: `Travelled ${Math.round(air.flown * 0.42)} metres by goose` }
    : most?.pond ? { p: most.p, why: 'Fainted in a duck pond' }
    : tail && !winners.includes(tail) ? { p: tail.p, why: most && most === tail && most.faints ? 'Last home, after a lovely lie down' : 'Barely beat a snail' } : undefined;
  g.finish({ order: places, best: winners.length > 1 ? 'A dead heat, nose to nose' : cm < 100 && second ? `Won by ${cm} centimetres of nose` : first.faints ? `Won by ${far}, despite fainting ${times(first.faints)}` : `Won by ${far} without fainting once`, worst });
}
