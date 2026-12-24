import { clamp, damp, ordinal, plural } from '../../shared/rng';
import { REGINALD } from '../../content/cast';
import type { Game, Round } from '../game';
import { isHouse, type Player } from '../players';
import type { Puppet } from '../world/puppet';
import { along, bellFor, BX, CAT, GOOSE, SKY, UP, roofSet, rulerSet, type Cannon, type Roof, type Truth } from './_tenset';

/**
 * Ten Seconds Exactly. Everybody sits on a cannon and counts in their head while the judges, the clock
 * and a goose do their best to ruin it. Press and you are fired into the clouds. Then everybody falls
 * out of the sky onto a giant ruler, worst first, and the ruler never lies. The music is a waltz on purpose:
 * it counts to three for ever while you try to count to ten.
 */
interface Flyer { p: Player; u: Puppet; c: Cannon; at: number | null; err: number; errs: number[]; state: 'sit' | 'up' | 'sky' | 'hang' | 'fall' | 'rest' | 'party' | 'champ'; vx: number; vy: number; tx: number; ty: number; tz: number; raw: (number | null)[]; how: 'bell' | 'stand' | 'stuck' | 'sleep'; rung: boolean; hops: number; spinTo: number }

const LATE = 1.6; // seconds past the target before the cannons go off by themselves
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen'];
const word = (n: number) => NUM[n] ?? String(n), times = (n: number) => (n === 2 ? 'twice' : `${word(n)} times`);
/** the same mistake for somebody with a helping hand: a third smaller, but never by so much that anybody could see it with their own eyes */
const kinder = (e: number) => e - Math.sign(e) * Math.min(Math.abs(e) / 3, 0.4);
const say2 = (e: number) => (Math.abs(e) < 0.005 ? 'EXACTLY!' : `${Math.abs(e).toFixed(2)} ${e < 0 ? 'early' : 'late'}`);

/** phones where a red button would disappear */
const REDDISH = ['#e5342b', '#ff7f1f', '#8d1f3c', '#ff6b5e', '#b4491c', '#c00f3f', '#d31b8f'];

let roof: Roof, truth: Truth;

const ten: Round = {
  id: 'ten', name: 'Ten Seconds Exactly', how: 'Count in your head, then press. Ignore everything we say.', mood: 'wits', thumb: 'btn', min: 2, max: 40, secs: 72, music: 'waltz', light: 'day',
  editions: [
    { id: 'silent', name: 'Ten Seconds of Silence', note: 'Nobody will say a word. This is worse.' },
    { id: 'geese', name: 'Ten Seconds of Geese', note: 'The geese have brought their friends.' },
    { id: 'thirteen', name: 'Thirteen Seconds', note: 'Unlucky number. Black cats. Longer counting.' },
  ],
  lines: {
    'ten.title': [{ w: 'R', t: 'This requires total silence. You will not get it.' }, { w: 'D', t: 'We promise to be quiet! We will not be quiet.' }, { w: 'R', t: 'Ignore my colleague. Ignore me. Ignore the goose.' }],
    'ten.count': [{ w: 'R', t: 'Three. Four. Nine.' }, { w: 'R', t: 'Six. Seven. Six again. Seven.' }, { w: 'R', t: 'Two. Four. Six. Eleven. Three.' }, { w: 'R', t: 'Five. Four. Three. Four. Five.' }, { w: 'R', t: 'One. Two. Eight. Is it eight?' }, { w: 'R', t: 'Four, Dot. It is always four.' }, { w: 'R', t: 'Eleven. No. Two.' }, { w: 'R', t: 'Seven, Dot. Or nine.' }],
    'ten.ask': [{ w: 'D', t: 'What time is it, Reginald?' }, { w: 'D', t: 'Reginald, how old is that goose?' }, { w: 'D', t: 'How many sugars, Reginald?' }, { w: 'D', t: 'Quick, Reginald! What is six plus two?' }],
    'ten.now': [{ w: 'R', t: 'Now! No. Not now.' }, { w: 'D', t: 'Is it now? It feels like now!' }, { w: 'R', t: 'I would press it. I would not press it.' }, { w: 'D', t: 'Somebody press something!' }],
    'ten.gone': [{ w: 'R', t: 'Good luck up there, {p}.' }, { w: 'D', t: 'Ooh! Somebody has itchy fingers!' }, { w: 'R', t: 'Was that on purpose, {p}?' }],
    'ten.miss': [{ w: 'R', t: '{p} does not own a clock.' }, { w: 'R', t: 'Head first. Very tidy, {p}.' }, { w: 'D', t: 'Are those feet? Those are feet!' }, { w: 'R', t: 'A different time zone, {p}.' }],
    'ten.sleep': [{ w: 'R', t: '{p} is still counting.' }, { w: 'R', t: 'Would somebody please wake {p}?' }, { w: 'D', t: 'No rush, honey. Take your time!' }],
    'ten.goose': [{ w: 'R', t: 'The goose is not eligible.' }, { w: 'R', t: 'Nobody is to congratulate that goose.' }, { w: 'D', t: 'That goose has a coach!' }],
    'ten.judge': [{ w: 'R', t: 'I was testing the ruler.' }, { w: 'D', t: 'And he is in charge, folks!' }, { w: 'R', t: 'Strike that from the record.' }],
    'ten.bell': [{ w: 'R', t: 'Exquisite. Well rung, {p}.' }, { w: 'D', t: 'Right on the nose! Did you hear that?' }, { w: 'R', t: '{p} is better than the clock.' }],
  },

  set(g) { const k = SKY[g.edition] ?? SKY['']!; g.world.light(k.mix, { sky: k.sky }); roof = roofSet(g); truth = rulerSet(g); g.world.look(roof.shot, 0); g.world.spread(Math.max(roof.wide * 0.8, 15)); },

  async play(g) {
    const w = g.world, n = g.players.length, { reg, dot, board, hand } = roof, T = truth, small = n <= 12, E = g.edition, mute = E === 'silent', people = g.cast, sky = SKY[E] ?? SKY['']!, wide = Math.max(roof.wide * 0.8, 15);
    // the first number is on the title card. The ones after it are a surprise every time
    const MORE = g.span([[3], [4], [5]], E === 'thirteen' ? [[8, 3], [7, 4], [6, 3]] : [[7, 5], [7, 4], [6, 4], [6, 3], [8, 3], [8, 4]], [[7, 4, 6, 3], [6, 3, 8, 4], [8, 5, 6, 3], [6, 4, 7, 3], [7, 5, 6, 4], [8, 4, 7, 3]]);
    const GOES = [E === 'thirteen' ? 13 : 10, ...g.rng.pick(MORE)], LAST = GOES.length - 1, ALL = g.span('both', 'all three', 'all five');
    // Seconds: near enough for the bell, far enough out to land on your head, the most that one go can cost, and what it costs never to press at all.
    const BELL = bellFor(g), HEAD = g.tough(1.6, 1, 0.8), CAP = g.tough(2.5, 5, 5), ASLEEP = g.tough(2.5, 3.5, 5);
    // The big clock is as mad as a hatter. For the little ones it is right, and for old hands it is steady and nearly right, which is much worse.
    const CLOCK = g.tough('right', 'mad', 'nearly'), TICKS = g.span([0.86, 0.44], [0.86, 1.22, 0.44], [0.86, 1.22, 0.7, 1.35, 0.44]), CHAT = g.tough([4, 5], [2.4, 3.1], [1.8, 2.4]), SHOVE = g.tough(0.35, 1, 1), COUGH = g.tough(true, false, false);
    // everybody who is still waiting holds on tight just before the time is up, for those who notice such things
    const HINT = g.tough(1.2, 1.2, -9);
    const speak = (key: string, o: Parameters<typeof g.say>[1] = {}) => { if (!mute) void g.say(key, o).catch(() => {}); };
    const fs: Flyer[] = g.players.map((p, i) => { const u = w.puppet(p); return { p, u, c: roof.cannons[i]!, at: null, err: 0, errs: [], raw: [], state: 'sit', vx: 0, vy: 0, tx: 0, ty: 0, tz: 0, how: 'stand', rung: false, hops: 0, spinTo: 0 }; });
    const of = new Map(fs.map(f => [f.p, f]));
    const geese = [0, 1, 2].map(i => { const u = w.extra(E === 'thirteen' ? CAT : GOOSE, E === 'thirteen' ? '#1d1a26' : '#ff7f1f', 256); u.scale = 1.35 * Math.max(0.9, roof.k); u.visible = false; u.place(-99, 0, 3.2 + i * 0.1); return { u, dir: 1, step: 0, on: false, gap: 0.83, next: 0 }; });
    let counting = false, go = 0, t0 = 0, target = 10, clockAt = 0, shove = 0, swing = 0, swingV = 0, honkAt = 0, flips: { at: number; s: string; hot: boolean }[] = [], tickAt = 0, beat = 1;
    // the state of tonight's nonsense
    let frozen = 0, dark = 0, regV = 0, regH = 0, regUp = false, tilt = 0, tiltV = 0, hang = 0, claps = 0, clapAt = 0, clapGap = 0.6, rate = (_: number) => 1, partyAt = 0, flockAt = 0;
    const regY = reg.y, dotY = dot.y, megaY = roof.mega.position.y;
    const lights = (on: boolean) => { if (on) w.light(sky.mix, { sky: sky.sky }); else w.light('night', { sky: '#0c0a18' }); w.spread(wide); };

    const avg_ = (f: Flyer) => f.errs.reduce((a, b) => a + b, 0) / Math.max(1, f.errs.length), standing = () => people.map(p => of.get(p)!).sort((a, b) => avg_(a) - avg_(b)), cent = (f: Flyer) => Math.round(avg_(f) * 100), place_ = (f: Flyer) => 1 + people.filter(p => cent(of.get(p)!) < cent(f)).length; // people tie when they read the same number
    let judge: Puppet | null = null;
    /** A shot of the ruler that is sure to hold everything between two heights, whatever size we all are tonight. */
    const frame = (x: number, lo: number, hi: number, least = 0) => { const v = Math.max(hi - lo, least * T.shot.z * 0.554), z = v / 0.554; return { x, y: lo + v * 0.5 + z * 0.075, z, lx: x, ly: lo + v * 0.5, lz: 0 }; };
    const sit = (f: Flyer) => { const s = roof.sc, u = f.u; f.state = 'sit'; f.at = null; f.rung = false; f.hops = 0; f.vx = f.vy = 0; u.visible = true; u.scale = s; u.spin = 0; u.mood = 'idle'; u.vx = u.vy = u.vz = 0; u.face = f.c.x > 0 ? -1 : 1; u.place(f.c.x, f.c.y + (1.66 - u.legLen * 0.72) * s, f.c.z); };
    const names = () => { for (const f of fs) { w.untag(f.u); w.tag(f.u, f.p.name, { c: f.p.c, size: n > 12 ? 0.74 : n > 8 ? 0.82 : 1 }); } };
    const launch = (f: Flyer, self = true) => {
      f.state = 'up'; f.c.kick = 1; f.vy = 25 + g.rng.range(0, 5) / f.p.body.heft; f.vx = g.rng.range(-1.4, 1.4); f.u.mood = 'flail'; f.u.punch(0.6);
      const y = f.c.y + 1.7 * roof.sc; w.bits.burst('puff', f.c.x, y, f.c.z + 0.4, 14, { speed: 4, up: 3.5, size: 0.6, colours: ['#fff8ea', '#f3e6cd', '#e3cdb6'] }); w.bits.burst('spark', f.c.x, y, f.c.z + 0.5, 8, { colours: ['#ffc61a', '#ff7f1f', '#ffffff'], speed: 6 });
      g.play('bang', { vol: n > 12 ? 0.5 : 0.8, pan: f.c.x / roof.wide }); if (!g.sound.noise(f.p.voice, { vol: 0.7, rate: 1.2 })) g.play('whoosh', { rate: 1.3, vol: 0.5, pan: f.c.x / roof.wide }); w.shake(n > 12 ? 0.12 : 0.22);
      if (self) { w.tag(f.u, f.p.name, { c: f.p.c, size: 1.05 }); g.fx(f.p, { m: 'BOOM!', sub: 'Up you go', f: f.p.c, v: [90, 30, 40], s: 'thud', ms: 900 }); }
    };
    const honk = (vol: number, pan = 0, rate = 1.7) => (E === 'thirteen' ? g.play('squeak', { vol, rate: rate * 0.42, pan }) : g.play('horn', { vol, rate, pan }));

    /** the green part may be wider than the bell, but nobody rings it without touching it */
    const aim = (x: number) => (BELL > 0.2 ? clamp(x, -1.1, 1.1) : x);

    // ---- everything that moves, all the time
    g.during(dt => {
      for (const c of roof.cannons) { c.kick = damp(c.kick, 0, 7, dt); c.barrel.scale.set(1 + c.kick * 0.22, 1 - c.kick * 0.38, 1 + c.kick * 0.22); }
      for (const f of fs) {
        const u = f.u;
        if (f.state === 'sit') { const left = target - (g.ms - t0) / 1000; u.mood = !counting ? 'idle' : left < HINT ? 'brace' : 'idle'; if (counting && left < HINT) u.y = f.c.y + (1.66 - u.legLen * 0.36) * u.scale; }
        else if (f.state === 'up') { f.vy -= 5 * dt; u.x += f.vx * dt; u.y += f.vy * dt; u.vy = f.vy; u.spin += (f.vx > 0 ? -1 : 1) * 4 * dt; if (u.y > roof.shot.ly + roof.wide * 0.45) { f.state = 'sky'; u.visible = false; } }
        else if (f.state === 'hang') { u.y = f.ty + Math.sin(g.now * 3 + f.p.slot * 1.7) * 0.25; u.spin = Math.sin(g.now * 2 + f.p.slot) * 0.2; }
        else if (f.state === 'fall') {
          f.vy -= 30 * dt; u.y += f.vy * dt; u.x = damp(u.x, BX + (f.how === 'bell' && !f.rung ? aim(f.tx) : f.tx), 5, dt); u.vy = f.vy; if (f.how !== 'stuck' && f.how !== 'sleep') u.spin = damp(u.spin, 0, f.hops ? 9 : 4, dt); else u.spin = damp(u.spin, f.spinTo, 9, dt);
          if (f.how === 'bell' && !f.rung && u.y < T.bellY - 0.6) { f.rung = true; f.vy = 5; swingV += 5.5; u.punch(-0.6); g.hit({ x: BX, y: T.bellY - 1, z: 0.8 }, 2, '#ffc61a'); g.play('bell', { rate: 0.6 }); g.play('bell', { rate: 0.9, delay: 0.06 }); g.play('cheer', { vol: 0.8 }); w.bits.burst('note', BX, T.bellY - 1.2, 1, 14, { speed: 7, up: 5, colours: ['#ffc61a', '#ffffff', '#d8392f'], size: 0.4 }); }
          if (u.y <= f.ty) land(f);
        } else if (f.state === 'rest') { if (f.how === 'stuck' || f.how === 'sleep') u.spin = f.spinTo + Math.sin(g.now * 9 + f.p.slot) * 0.07; else u.spin = damp(u.spin, 0, 8, dt); u.vy = 0; }
        else if (f.state === 'party') { const h = Math.abs(Math.sin((g.now - partyAt) * 5.2 + f.p.slot * 0.9)); u.y = f.ty + h * 0.75 * T.sc; u.vy = 0; }
      }
      // the bell on its rope
      swingV += (-swing * 34 - swingV * 1.3) * dt; swing += swingV * dt; T.bell.rotation.z = swing * 0.45;
      // the clock does whatever it likes, and people in the sky shove it about
      const still = g.now < frozen;
      // a clock that is right goes on ticking while everybody stares
      if (counting && !mute && CLOCK === 'right' && (g.ms - t0) / 1000 >= tickAt) g.play(tickAt++ % 2 ? 'tick' : 'tock', { vol: 0.8 });
      if (counting && !still) {
        const t = (g.ms - t0) / 1000; clockAt += rate(t) * dt; if (CLOCK === 'right') clockAt = damp(clockAt, t, 3, dt);
        if (!mute && CLOCK !== 'right' && t > tickAt) { tickAt = t + (CLOCK === 'nearly' ? beat : TICKS[go]! * (0.9 + 0.3 * Math.sin(t * 3))); g.play(g.rng.chance(0.5) ? 'tick' : 'tock', { vol: 0.55 }); }
        while (flips[0] && g.now >= flips[0].at) { const q = flips.shift()!; board.set(q.s, q.hot); reg.punch(0.32); reg.jolt(0.12); g.play('stamp', { vol: 0.35 }); }
      }
      if (dark && g.now > dark) { dark = 0; lights(true); g.play('zap', { vol: mute ? 0.2 : 0.5 }); }
      // a judge who has left the building, and is coming back
      if (regUp) { regV -= 11 * roof.k * dt; regH += regV * dt; reg.vy = regV; reg.spin += dt * (regV > 0 ? 5 : -5); if (regH <= 0) { regUp = false; regH = 0; reg.vy = 0; reg.spin = 0; reg.mood = 'dizzy'; reg.punch(-0.7); g.play('thud'); g.play('squeak', { delay: 0.1 }); w.shake(0.2); w.bits.burst('puff', reg.x, regY, reg.z + 0.4, 9, { size: 0.5 }); } reg.y = regY + regH; roof.mega.position.y = megaY + regH; }
      // a clock that has come off its nail
      tiltV += ((hang - tilt) * 38 - tiltV * 2.4) * dt; tilt += tiltV * dt; roof.face.rotation.z = tilt;
      if (claps && g.now > clapAt) { claps--; clapAt = g.now + clapGap; dot.punch(0.5); dot.mood = 'cheer'; g.play('clap', { vol: 0.75 }); g.play('drum', { vol: 0.35, rate: 1.4 }); w.bits.burst('note', dot.x - 0.6, dot.y + dot.tall, dot.z + 0.3, 2, { speed: 2, up: 3, size: 0.4, colours: ['#f56fae', '#ffffff'] }); if (!claps) dot.mood = 'idle'; }
      { const lean = still ? 1.28 : 1; reg.scale = damp(reg.scale, 1.32 * roof.k * lean, 9, dt); dot.scale = damp(dot.scale, 1.32 * roof.k * lean, 9, dt); dot.y = dotY; if (still && !regUp) reg.mood = dot.mood = 'freeze'; else if (dot.mood === 'freeze') { dot.mood = 'idle'; if (!regUp) reg.mood = 'idle'; } }
      for (const q of roof.flock) if (!still && counting) { q.m.position.x += q.v * dt; const lim = roof.wide * 0.64; if (Math.abs(q.m.position.x) > lim && Math.sign(q.m.position.x) === Math.sign(q.v)) q.m.position.x = -Math.sign(q.v) * lim; const st = g.now * 7 + q.z; q.m.rotation.z = Math.sin(st) * 0.11; q.m.position.y = Math.abs(Math.cos(st)) * 0.16; }
      if (roof.flock.length && counting && !still && g.now > flockAt) { flockAt = g.now + g.rng.range(0.22, 0.75); const q = g.rng.pick(roof.flock), x = q.m.position.x; honk(0.32, x / roof.wide, g.rng.range(1.3, 2.2)); w.bits.burst('note', x, 2, q.m.position.z + 0.3, 1, { speed: 2, up: 3, gravity: 1, size: 0.42, colours: ['#1d1a26'] }); }
      shove = damp(shove, 0, 3, dt); clockAt += shove * dt; hand.rotation.z = -(clockAt / 12) * Math.PI * 2; board.update(dt);
      for (const q of geese) if (q.on && !still) {
        const u = q.u, lim = roof.wide * 0.62; u.vx = q.dir * (mute ? 2.1 : 3.1); u.x += u.vx * dt; u.face = q.dir; u.mood = 'run';
        if (g.now > q.next) { q.next = g.now + q.gap; u.punch(0.4); u.jolt(-0.25); if (mute) g.play('squeak', { vol: 0.13, rate: 1.5, pan: u.x / roof.wide }); else honk(0.5, u.x / roof.wide, 1.5 + u.scale * 0.2); if (!mute) w.bits.burst('note', u.x + q.dir * 0.7, u.y + u.tall, u.z + 0.2, 2, { speed: 2, up: 3, gravity: 1, size: 0.42, colours: ['#1d1a26'] }); }
        if (Math.abs(u.x) > lim && Math.sign(u.x) === q.dir) { q.on = false; u.visible = false; }
      }
    });

    const land = (f: Flyer) => {
      const u = f.u, x = u.x, e = f.err, hard = Math.abs(e) >= HEAD; u.y = f.ty;
      const deck = T.top + Math.round(-f.tz / T.deep) * T.step;
      if (f.how === 'stuck' || f.how === 'sleep') {
        f.state = 'rest'; u.mood = 'flail'; u.spin = f.spinTo; f.vy = 0; u.punch(-0.7); g.moment(f.p, Math.abs(e)); w.shake(n > 12 ? 0.2 : 0.34); w.hitstop(0.05);
        w.bits.burst('paper', x, deck + 0.1, f.tz + 0.6, 12, { colours: ['#f3c258', '#dfa33a', '#8f6233', '#fff0d0'], speed: 5, up: 7, floor: deck }); w.bits.burst('puff', x, deck, f.tz + 0.7, 8, { size: 0.5 }); g.play('crack', { vol: 0.8, pan: f.tx / T.W }); g.play('thud', { vol: 0.8, delay: 0.03 });
      } else if (f.hops < (f.how === 'bell' ? 1 : hard ? 1 : 2)) {
        const first = !f.hops; f.hops++; f.vy = first ? 7.5 : 4; u.punch(-0.55); u.jolt(g.rng.range(-0.4, 0.4)); w.bits.burst('puff', x, deck, f.tz + 0.5, first ? 7 : 3); g.play(first ? 'boing' : 'land', { pan: f.tx / T.W, vol: n > 12 ? 0.5 : 0.8 }); if (first && f.how !== 'bell') { g.moment(f.p, Math.abs(e)); w.shake(0.12); }
      } else { f.state = 'rest'; f.vy = 0; u.mood = f.how === 'bell' ? 'cheer' : Math.abs(e) < 0.45 ? 'idle' : 'dizzy'; u.punch(-0.25); }
    };

    g.onInput = (p, i) => {
      const f = of.get(p); if (!f || !counting) return;
      if (p.pad?.k === 'btn' && p.pad.mode === 'once' && i.v === 1 && f.state === 'sit' && f.at === null) {
        const at = Math.max(0, (p.heldAt - t0) / 1000);
        // small thumbs jump at the word COUNT, along with everything else. Then the cannon only coughs, and they get their button back
        if (at < 1 && !p.bot && g.kind(p, COUGH, true)) { p.done = false; f.c.kick = 0.4; g.play('squeak', { vol: mute ? 0.25 : 0.5, pan: f.c.x / roof.wide }); w.bits.burst('puff', f.c.x, f.c.y + 1.7 * roof.sc, f.c.z + 0.4, 4, { size: 0.4 }); g.fx(p, { m: 'NOT YET!', sub: `Count to ${word(target)} first`, v: [40, 40, 40], ms: 1000 }); g.up(p, { lock: false }); return; }
        f.at = at; launch(f); gone.push(f);
        g.pad(p, { k: 'btn', mode: 'tap', label: 'HONK!', sub: 'Tap to put the others off', tone: '#ff7f1f', note: 'You are in the clouds' });
      } else if (p.pad?.k === 'btn' && p.pad.mode === 'tap' && p.taps) {
        p.taps = 0; shove += (g.rng.chance(0.5) ? 9 : -9) * SHOVE; shove = clamp(shove, -26, 26);
        if (g.now > honkAt) { honkAt = g.now + (mute ? 1.3 : 0.24); const x = f.c.x; honk(mute ? 0.4 : 0.28, x / roof.wide, 2 + (p.slot % 7) * 0.12); w.bits.burst('feather', x, roof.shot.ly + roof.wide * 0.27, f.c.z + 1, 2, { speed: 1.4, up: 0, life: 3, colours: [p.c, '#ffffff'], size: 0.42 }); roof.face.scale.setScalar(1.06); g.later(0.1, () => roof.face.scale.setScalar(1)); }
      }
    };
    let gone: Flyer[] = [];
    // robots count in their heads too, some of them rather quickly
    const plan = new Map<Player, number>();
    g.botPlay = (p, _dt, send) => { const f = of.get(p); if (!f || p.pad?.k !== 'btn') return false; if (p.pad.mode === 'tap') return f.state === 'sit'; if (!counting || f.at !== null) return true; const at = plan.get(p) ?? 1e9; if ((g.ms - t0) / 1000 >= at) send({ v: 1, t: t0 + at * 1000 }); return true; };

    /** let the judges talk nonsense, and turn the board to match */
    const nonsense = (key: string) => { if (mute || g.talk.busy || regUp || g.now < frozen) return; void g.say(key).catch(() => {}); const l = g.talk.log[g.talk.log.length - 1]; if (!l) return; if (l.who === 'D') { dot.punch(0.4); dot.jolt(0.2); } const ws = l.text.toLowerCase().split(/[^a-z]+/).map(q => NUM.indexOf(q)).filter(i => i >= 0), gap = clamp((l.text.length * 0.06) / Math.max(1, ws.length), 0.5, 0.85); if (l.who === 'R') flips = ws.map((v, i) => ({ at: g.now + 0.12 + i * gap, s: String(v), hot: false })); if (/\bnow\b/i.test(l.text) && key === 'ten.now') flips = [{ at: g.now, s: 'NOW!', hot: true }, { at: g.now + 1.1, s: 'NO', hot: false }]; };
    const loose = (i: number, dir: number, gap: number) => { const q = geese[i]!; q.on = true; q.dir = dir; q.gap = gap; q.next = g.now + 0.3; q.u.visible = true; q.u.spin = 0; q.u.vy = 0; q.u.place(-dir * roof.wide * 0.58, -0.02, 3.2 + i * 0.6); };
    /** A pack of cards that is shuffled when it runs out, so nothing comes twice before everything came once. */
    const pack = <T,>(l: T[]) => { let q: T[] = []; return () => (q.length ? q : (q = g.rng.shuffle(l))).pop()!; };
    let bird = 0; /** the professionals we have seen on the ruler */ const had: string[] = [], parade = () => { const i = bird++ % geese.length, d = g.rng.chance(0.5) ? 1 : -1; loose(i, d, g.rng.pick([0.47, 0.61, 0.83])); };
    const stare = () => { frozen = g.now + 1.5; g.sound.dip(0, 0.05); g.later(1.5, () => { g.sound.dip(mute ? 0 : 0.45, 0.2); if (counting) { honk(mute ? 0.25 : 0.7); shove += 14 * SHOVE; } }); };
    const blackout = () => { dark = g.now + 1.5; lights(false); g.play('zap', { vol: mute ? 0.2 : 0.6 }); };
    const unhook = () => { hang = g.rng.pick([-1, 1]) * g.rng.range(0.7, 1.1); tiltV += hang * 4; g.play('crack', { vol: mute ? 0.25 : 0.7 }); g.play('creak', { vol: mute ? 0.2 : 0.5, delay: 0.25 }); };
    // two that only a long evening needs, so that nothing has to come twice: a countdown to nothing at all, and somebody who celebrates too early
    const lull = () => { const gap = g.rng.range(0.45, 0.75); flips = ['3', '2', '1', 'NO'].map((s, i) => ({ at: g.now + i * gap, s, hot: i > 2 })); if (mute) g.later(gap * 3 + 1.2, () => { if (counting) board.set('SHH'); }); };
    const hooray = () => { if (regUp || g.now < frozen) return parade(); flips = []; board.set('HOORAY', true); g.play('win', { vol: 0.45 }); w.bits.confetti(0, roof.shot.ly + roof.wide * 0.32, 2, roof.wide * 0.4, 70); dot.mood = 'cheer'; dot.punch(0.5); reg.punch(0.4); g.later(1.2, () => { if (counting && !regUp) board.set('OOPS'); if (dot.mood === 'cheer' && !claps) dot.mood = 'idle'; }); };
    // the loud drawer and the very quiet one. Every one of them can come at any second, so none of them tells the time
    const next = pack<() => void>([...g.span<(() => void)[]>([], [], mute ? [lull] : [lull, hooray]), ...(mute ? [
      parade, stare, unhook, blackout,
      () => { g.play('growl', { vol: 0.5, rate: 1.5 }); reg.jolt(0.4); reg.punch(-0.25); board.set('SORRY'); g.later(1.3, () => { if (counting) board.set('SHH'); }); },
      () => { g.play('deflate', { vol: 0.55, rate: 0.8 }); dot.punch(0.5); dot.jolt(-0.4); w.bits.burst('puff', dot.x, dot.y + 0.6, dot.z + 0.5, 7, { colours: ['#b9d58a', '#d8e6a8'], size: 0.5, speed: 1.5 }); board.set('DOT!'); g.later(1.3, () => { if (counting) board.set('SHH'); }); },
      () => { g.play('snore', { vol: 0.45 }); reg.mood = 'sad'; g.later(1.8, () => { if (!regUp) { reg.mood = 'idle'; reg.punch(0.5); } }); },
    ] : [
      parade, parade, stare, blackout, unhook,
      () => { if (g.now < frozen) return parade(); regUp = true; regV = 13 * roof.k; reg.mood = 'flail'; g.play('bang', { vol: 0.8 }); g.play('whoosh', { delay: 0.1 }); w.bits.burst('puff', reg.x, regY, reg.z + 0.5, 16, { speed: 4, up: 3 }); w.shake(0.25); flips = []; board.set('HELP', true); },
      () => { claps = 7; clapAt = g.now; clapGap = g.rng.pick([0.52, 0.68, 0.81]); },
      () => { const q = geese[2]!; if (q.on) return parade(); const u = q.u, x = g.rng.range(-0.3, 0.3) * roof.wide; let v = 17; u.visible = true; u.mood = 'flail'; u.place(x, 0.2, 3.6); g.play('bang'); w.bits.burst('puff', x, 0.4, 3.8, 14, { speed: 4, up: 3.5, size: 0.6 }); w.shake(0.2); honk(0.6, 0, 2); w.tag(u, 'Not a contestant', { c: '#ff7f1f', secs: 1.1 }); g.during(dt => { if (q.on || !counting) return true; v -= 5 * dt; u.y += v * dt; u.spin += 7 * dt; if (u.y < roof.shot.ly + roof.wide * 0.5) return; u.visible = false; u.spin = 0; return true; }); },
    ])]);
    const chat = pack([['ten.ask', 'ten.count'], ['ten.count'], ['ten.now'], ['ten.count']]);
    const lie = pack<(t: number) => number>([t => (t < 3 ? 1 : t < 6 ? 2.4 : 0.35), t => (t < 2 ? 1 : -1.7), t => Math.sin(t * 2.2) * 6 + 2, t => (Math.sin(t * 3.4) > 0 ? 3 : 0), t => 0.4 + t * 0.3]);

    for (go = 0; go < GOES.length; go++) {
      target = GOES[go]!; gone = [];
      // ---- load the cannons
      for (const f of fs) sit(f); names(); board.set(String(target)); clockAt = 0; hang = tilt = tiltV = 0; claps = 0; reg.mood = dot.mood = 'idle'; rate = CLOCK === 'mad' ? lie() : CLOCK === 'right' ? () => 1 : ((beat = g.rng.pick([0.88, 1.13])), () => 1 / beat); if (dark) { dark = 0; lights(true); }
      w.look(roof.shot, go ? 0 : 0.01);
      g.pads(p => ({ k: 'btn', mode: 'once', label: 'PRESS', sub: `at exactly ${word(target)} seconds`, tone: REDDISH.includes(p.c) ? '#1d1a26' : '#e5342b', lock: true, note: 'Wait for COUNT, then count in your head' }));
      g.hud.prompt(go ? `Now exactly ${target} seconds` : `Count to ${target} in your head`, go ? undefined : 'Then press your button');
      g.play('stamp'); await g.wait(go ? 0.6 : g.span(1.3, 1.7, 1.7));
      for (const f of fs) { const b = f.p.bot; if (!b) continue; let e = g.rng.bell() * (1.25 - b.skill) * 2.3 * (target / 10 + 0.35) + (b.nerve - 0.6) * 0.5; if (g.rng.chance(0.12 * (1.4 - b.skill))) e = -target * g.rng.range(0.3, 0.75); if (g.rng.chance(0.03)) e = 99; plan.set(f.p, Math.max(0.4, target + e)); }
      await g.countdown('COUNT!'); g.sound.dip(mute ? 0 : 0.45, 0.4); if (mute) { board.set('SHH'); g.talk.hush(); w.look({ ...roof.shot, z: roof.shot.z * 0.93 }, target + 2); }
      // ---- count in your head
      t0 = g.ms; tickAt = g.tough(1, 0, beat); flips = []; counting = true; g.ups({ lock: false, note: 'One go only. Do not trust the TV' });
      g.hud.prompt(`Press at exactly ${target} seconds`, undefined, true); const me = go, on = (sec: number, fn: () => void) => g.later(sec, () => { if (go === me && counting) fn(); });
      // the rule has been read by now, and the clock behind it has more important things to say
      on(3.4, () => g.hud.prompt(null));
      for (let i = 0, k = g.tough(0, Math.floor((go * 2) / LAST) + (target > 9 ? 1 : 0), Math.floor((go * 2) / LAST) + (target > 9 ? 2 : 1)) + 1; i < k; i++) on(1 + ((i + g.rng.range(0.1, 0.9)) / k) * (target - 0.8), next());
      for (let q: string[] = [], t = g.rng.range(0.6, 1.3); t < target + 0.4; t += g.rng.range(CHAT[0]!, CHAT[1]!)) { if (!q.length) q = [...chat()]; const key = q.shift()!; on(t, () => nonsense(key)); }
      if (go === LAST) g.sound.hurry(1.2);
      let told = go > 2; // three jokes about itchy fingers are plenty
      await g.loop(() => {
        const t = (g.ms - t0) / 1000;
        if (!told && gone.length && !g.talk.busy) { told = true; const f = gone.find(q => !isHouse(q.p)); if (f && t < target - 0.8) speak('ten.gone', { p: f.p }); }
        if (gone.length >= n) return t > (gone[gone.length - 1]!.at ?? 0) + 0.55; return t > target + LATE + (fs.some(f => f.at === null && !f.p.bot) ? 0.55 : 0.35); // a press may still be on its way, but not from a robot
      });
      counting = false; flips = []; frozen = 0; claps = 0; if (dark) { dark = 0; lights(true); } g.sound.dip(0.6, 0.3); g.hud.prompt(null);
      // anybody who never pressed is fired without being asked
      const idle = fs.filter(f => f.at === null); for (const f of idle) { launch(f, false); g.fx(f.p, { m: 'TOO LATE!', sub: 'The cannon got bored', s: 'hurt', v: [120, 40, 120], ms: 1400 }); }
      for (const f of fs) { if (f.at !== null) f.at = g.kind(f.p, f.at, target + kinder(f.at - target)); f.err = f.at === null ? ASLEEP : Math.min(LATE, f.at - target); f.errs.push(Math.min(f.at === null ? CAP : g.kind(f.p, CAP, CAP / 1.5), Math.abs(f.err))); f.raw.push(f.at); }
      g.rest('Look at the TV!', g.players, 'Where will you land?'); for (const q of geese) { q.on = false; q.u.visible = false; w.untag(q.u); }
      // ---- up through the clouds, and across to the ruler
      g.play('whoosh', { rate: 0.7 }); w.look({ y: roof.shot.y + 26, ly: roof.shot.ly + 30 }, 0.7); await g.wait(0.6);
      await reveal(g, fs, small);
    }

    async function reveal(g: Game, fs: Flyer[], small: boolean) {
      const pro = g.span<number[]>([], [1], [1, 3]).includes(go), S = T.shot, order = [...fs].sort((a, b) => Math.abs(b.err) - Math.abs(a.err)); place(order);
      // one glimpse of the whole family hanging in the clouds, regretting it
      const tiers = n > 16 ? 3 : n > 8 ? 2 : 1, per = Math.ceil(n / tiers), land_ = new Map(order.map(f => [f, f.ty]));
      g.rng.shuffle(fs).forEach((f, i) => { const u = f.u, r = i % tiers, c = Math.floor(i / tiers); w.untag(u); f.state = 'hang'; u.visible = true; u.scale = T.sc * 1.1; u.mood = i % 3 ? 'flail' : 'float'; u.vx = u.vy = 0; f.ty = S.ly + UP - 1.4 + (r - (tiers - 1) / 2) * -3 * T.sc; u.place(S.lx + ((c + 0.5 + (r % 2) * 0.4) / per - 0.55) * (T.right - T.left) * 0.88, f.ty, r * 0.4); w.tag(u, f.p.name, { c: f.p.c, size: small ? 0.95 : 0.74 }); });
      w.look({ ...S, y: S.y + UP - 2, ly: S.ly + UP, z: S.z * 0.92 }, 0); g.sound.dip(0.35, 0.3); g.play('gasp', { vol: 0.7 }); await g.wait(go ? 0.7 : g.span(0.7, 1.2, 1.2)); w.look(S, 0.65); g.play('whistle', { vol: 0.3, rate: 0.7 }); await g.wait(0.26);
      // out of sight early, so that the replay of the first arrival never starts up in the clouds
      for (const f of fs) { f.ty = land_.get(f)!; f.state = 'sky'; w.untag(f.u); f.u.visible = false; f.u.place(BX + f.tx * 0.9, T.top + S.z * 0.44, f.tz); } await g.wait(0.36);
      const last = order.length - 1, quick = clamp((n > 14 ? 2.7 : 2.4) * (go === LAST ? 0.8 : g.span(0.8, 1, 1)) / Math.max(1, last - 2), 0.09, 0.6); let spoke = false;
      for (let i = 0; i <= last; i++) {
        const f = order[i]!, u = f.u, left = last - i;
        // the misses get smaller, so the camera comes closer
        if (i > 1 && i === Math.ceil(last * 0.5) && left > 1) w.look({ ...S, z: S.z * 0.8, y: S.y - 0.8, x: BX - 0.4, lx: BX - 0.4, ly: T.top + (S.ly - T.top) * 0.85 }, 1);
        if (i === 0) { u.visible = true; u.scale = T.sc; u.mood = 'float'; await g.wait(0.3); }
        if (left === 0 && n > 2) { await g.wait(0.15); w.look(frame(BX + f.tx * 0.5, T.top - 1, T.bellY - 0.6, 0.56), 0.7); await g.hush(go === LAST ? 0.7 : 0.6); }
        w.untag(u); u.visible = true; u.scale = T.sc; u.mood = 'flail'; u.face = f.tx > 0 ? -1 : 1; u.place(BX + f.tx * 0.9, T.top + S.z * 0.44, f.tz); u.spin = f.how === 'stuck' || f.how === 'sleep' ? f.spinTo * 0.3 : g.rng.range(-2, 2); f.vy = -9; f.state = 'fall'; f.hops = 0; f.rung = false;
        if (left < 4 || i === 0) g.play('whistle', { vol: 0.25, rate: 0.8 });
        const show = small || left < 4 || i < 3; const txt = f.how === 'sleep' ? 'forgot!' : say2(f.err);
        g.later(0.62, () => {
          w.tag(u, small || show ? `${f.p.name} ${txt}` : f.p.name, { c: f.p.c, size: left === 0 ? 1.35 : small ? 1.1 : 0.85 }); f.p.spot++;
          g.fx(f.p, { m: f.how === 'sleep' ? 'Zzz' : say2(f.err), sub: f.how === 'bell' ? 'You rang the bell!' : `${plural(i, 'person', 'people')} did worse`, s: f.how === 'bell' ? 'win' : Math.abs(f.err) > HEAD ? 'hurt' : 'pop', f: f.how === 'bell' ? '#f5b52e' : undefined, v: [50], ms: 2200 }); if (left === 0) return;
          g.later(small ? Math.max(0.8, quick * 1.5) : 0.7, () => { w.tag(u, small ? (f.how === 'sleep' ? 'Zzz' : Math.abs(f.err).toFixed(2)) : f.p.name, { c: f.p.c, size: small ? 1 : 0.74 }); });
        });
        if (i === 0) { g.later(0.75, () => { if (!spoke && Math.abs(f.err) > 0.8 && !isHouse(f.p)) { spoke = true; speak(f.how === 'sleep' ? 'ten.sleep' : 'ten.miss', { p: f.p, now: true }); } }); await g.wait(0.9); }
        else if (left > 0) await g.wait(left < 3 ? Math.max(quick, 0.55) : quick);
      }
      const win = order[last]!; await g.wait(0.65); g.later(0.35, () => w.look(S, 0.8));
      if (win.how === 'bell') { win.u.mood = 'cheer'; for (const f of fs) if (f.how === 'bell') g.bonus(f.p, 80, 'Rang the bell'); if (!pro && !isHouse(win.p)) speak('ten.bell', { p: win.p, now: true }); } else g.play('aww', { vol: 0.7 });
      g.hud.prompt(win.how === 'bell' ? `${win.p.name} rang the bell!` : `${win.p.name} was closest`, undefined, true); g.sound.dip(1, 0.6);
      const table = standing();
      g.pads(p => { const f = of.get(p)!; return { k: 'wait', msg: f.how === 'sleep' ? 'Never pressed' : say2(f.err), sub: table.includes(f) ? `${ordinal(place_(f))} of ${table.length} so far` : undefined, boop: true }; });
      await g.wait(pro ? 0.6 : 0.8); if (!pro) return;
      // and then, from the clouds, a professional. Which one is anybody's guess
      const act = g.rng.pick((E === 'geese' ? ['flock', 'flock', 'judge'] : ['goose', 'judge', 'flock']).filter(q => !had.includes(q))), up = Math.max(0, T.bellY + 2.6 * T.sc + 1 - S.ly - S.z * 0.277), pet = E === 'thirteen' ? 'Cat' : 'Goose'; w.untag(win.u); g.hud.prompt(null);
      const drop = async (u: Puppet, x: number, to: number, z: number, from = 13) => { w.untag(u); u.visible = true; u.scale = T.sc * 1.05; u.mood = 'air'; u.face = 1; u.vx = 0; u.spin = 0; u.place(x, to + from, z); g.play('whistle', { vol: 0.35, rate: 1.1 }); await g.loop((_, t) => { u.vy = -8 - 26 * t; u.y = Math.max(to, to + from - 8 * t - 13 * t * t); return u.y <= to; }); u.vy = 0; u.mood = 'idle'; u.punch(-0.6); };
      had.push(act); if (act === 'judge') {
        // the chief judge has a go himself
        const u = judge ??= w.extra(REGINALD, '#1d1a26', 384), x = BX + T.left + 5.6, sc = T.sc * 1.25, piv = u.legLen * 0.86 + u.h * 0.42; await drop(u, x, T.top + (u.legLen + u.h * 0.38 - 2 * piv) * sc + 1.4, 0.62); u.scale = sc; u.spin = Math.PI; u.y -= 1.4; u.mood = 'flail';
        w.look(frame(x + 2, T.top - 1.6, T.top + 4.4 * T.sc, 0.56), 0.4); g.play('crack'); g.play('thud'); w.shake(0.35); w.hitstop(0.06); w.bits.burst('paper', x, T.top + 0.1, 1.8, 14, { colours: ['#f3c258', '#8f6233', '#fff0d0'], speed: 5, up: 7, floor: T.top }); w.tag(u, 'Sir Reginald 4.31 early', { c: '#1d1a26', size: 1.35 }); g.later(0.3, () => g.play('laugh', { vol: 0.8 })); g.later(0.45, () => speak('ten.judge', { now: true }));
        await g.wait(1.8); u.visible = false; w.untag(u);
      } else {
        w.look({ ...S, y: S.y + up, ly: S.ly + up }, 0.45);
        for (let i = 0, k = act === 'flock' ? 3 : 1; i < k; i++) { const u = geese[i]!.u; await drop(u, BX + (i ? (i === 1 ? -1.9 : 1.9) * T.sc : 0), T.bellY - 0.3 - (i ? 0.5 : 0), 0.95 + i * 0.1, i ? 8 : 13); if (i) { u.mood = 'cheer'; u.spin = i === 1 ? 0.3 : -0.3; } swingV += i ? 1 : 5; g.play('bell', { rate: 0.75 + i * 0.2 }); honk(0.6, 0, 1.7 + i * 0.3); g.hit({ x: u.x, y: T.bellY - 0.6, z: 1.3 }, i ? 1 : 2, '#ffffff'); w.tag(u, i ? 'Also exactly' : `${pet} EXACTLY!`, { c: '#ff7f1f', size: i ? 0.9 : 1.35 }); }
        if (E !== 'thirteen') g.later(0.35, () => speak('ten.goose', { now: true }));
        await g.wait(1.5); for (const q of geese) { q.u.visible = false; q.u.spin = 0; w.untag(q.u); }
      }
    }
    /** Work out where everybody will come down, so that nobody is hidden behind anybody. */
    function place(order: Flyer[]) {
      const lanes: number[][] = Array.from({ length: T.lanes }, () => []), room = 1.55 * T.sc;
      for (const f of [...order].reverse()) {
        const e = f.err, sleep = f.at === null; f.how = sleep ? 'sleep' : Math.abs(e) <= BELL ? 'bell' : Math.abs(e) >= HEAD ? 'stuck' : 'stand';
        const want = sleep ? T.right - 1.9 : along(e, T.W), out = want < 0 ? -1 : 1, edge = out < 0 ? -T.left - 0.7 : T.right - 0.7; let best = { x: want, l: 0, c: 1e9 };
        for (let l = 0; l < T.lanes; l++) for (let s = 0; s < 130; s++) { const d = s * 0.2, x = [want + out * d, want - out * d].find(q => out * q <= edge && q > T.left + 0.7 && q < T.right - 0.7 && lanes[l]!.every(v => Math.abs(v - q) >= room)); if (x === undefined) continue; const wrong = x * out < -0.05, c = d + l * 0.5 + (wrong ? 9 : 0); if (c < best.c) best = { x, l, c }; if (!wrong) break; }
        lanes[best.l]!.push(best.x); f.tx = best.x; f.tz = -best.l * T.deep; f.spinTo = Math.PI * (g.rng.chance(0.5) ? 1 : -1); const u = f.u, piv = u.legLen * 0.86 + u.h * 0.42;
        f.ty = T.top + best.l * T.step + (f.how === 'stuck' || sleep ? (u.legLen + u.h * 0.38 - 2 * piv) * T.sc : 0);
      }
    }

    // ---- decide: the average of all goes. Third, second, a breath, and then the bell
    const avg = avg_, table = standing(), champ = table[0]!, S = T.shot, top0 = T.bellY - 0.3;
    const calm = (f: Flyer) => f.how !== 'stuck' && f.how !== 'sleep', off = (f: Flyer) => `${avg(f).toFixed(2)} off`;
    g.sound.hurry(1); g.hud.prompt(`Closest over ${ALL}`, undefined, true); w.look(S, 0.6); for (const f of fs) { w.untag(f.u); if (calm(f)) f.u.mood = 'brace'; }
    g.pads(p => { const f = of.get(p)!; return { k: 'wait', msg: off(f), sub: table.includes(f) ? `${ordinal(place_(f))} of ${table.length} over ${ALL}` : undefined, boop: true }; });
    await g.hush(g.span(0.6, 0.9, 0.9));
    const twins = table.filter(f => f !== champ && place_(f) === 1), rest = table.filter(f => place_(f) > 1), steps = table.length > 2 ? [table.length > 3 && g.span(false, true, true) ? rest[1] : undefined, rest[0]] : [], nth = (f: Flyer) => ['', 'First', 'Second', 'Third'][place_(f)] ?? ordinal(place_(f));
    for (const [i, f] of steps.entries()) if (f) { w.look(frame(BX + f.tx * 0.75, T.top - 1, T.top + (T.lanes - 1) * T.step + 3.7 * T.sc, 0.54), 0.35); g.sound.dip(0.12, 0.1); g.play('drum'); f.u.punch(0.4); if (i && steps[0]) w.untag(steps[0].u); w.tag(f.u, `${nth(f)}: ${f.p.name} ${off(f)}`, { c: f.p.c, size: 1.2 }); g.fx(f.p, { m: `${nth(f).toUpperCase()}!`, sub: off(f), f: f.p.c, v: [60, 40, 60], ms: 1500 }); if (calm(f)) f.u.mood = 'cheer'; await g.wait(i ? 0.95 : 0.8); }
    // an empty bell, and nobody breathes
    g.hud.prompt(null); const head = champ.u.tall * 1.25 + 1.5; w.look(frame(BX, top0 - 1.6, top0 + head, 0.45), 0.55); g.sound.dip(0, 0.08); await g.wait(g.span(0.75, 1.05, 1.05)); g.play('creak', { vol: 0.35 }); await g.wait(0.35);
    const u = champ.u, x0 = clamp(u.x, BX - 7, BX + 7), y0 = Math.max(u.y, T.top), z0 = champ.tz; champ.state = 'champ'; u.mood = 'air'; u.punch(0.6); g.play('jump'); g.play('whoosh', { vol: 0.6 });
    await g.loop((_, t) => { const k = clamp(t / 0.6); u.scale = T.sc * (1 + k * 0.25); u.x = x0 + (BX - x0) * k; u.z = z0 + (0.95 - z0) * k; u.y = y0 + (top0 - y0) * k + Math.sin(k * Math.PI) * 2.6; u.vy = (0.55 - k) * 14; u.spin = Math.sin(k * Math.PI * 0.5) * Math.PI * 2 * (x0 > BX ? 1 : -1); return k >= 1; });
    u.spin = 0; u.vy = 0; u.mood = 'cheer'; swingV += 5; g.hit({ x: BX, y: top0, z: 1.2 }, 3, champ.p.c); g.play('bell', { rate: 0.6 }); g.play('bell', { rate: 0.8, delay: 0.3 }); g.play('win'); g.play('cheer'); w.punch(1); g.sound.dip(1, 0.3); w.bits.confetti(BX, top0 + 7, 2, 14); w.tag(u, `${champ.p.name} ${off(champ)}`, { c: champ.p.c, size: 1.6 }); g.fx(champ.p, { m: 'BEST CLOCK!', sub: off(champ), f: champ.p.c, v: [90, 40, 90, 40, 200], s: 'win', ms: 2500 });
    for (const f of twins) { w.tag(f.u, `${f.p.name} ${off(f)} too!`, { c: f.p.c, size: 1.1 }); g.fx(f.p, { m: 'BEST CLOCK!', sub: 'You tied for first', f: f.p.c, v: [90, 40, 200], s: 'win', ms: 2500 }); }
    // the whole family loses its head, and the camera backs off to let us see it
    partyAt = g.now; for (const f of fs) if (f !== champ && calm(f)) { f.state = 'party'; f.u.mood = f.p.slot % 2 ? 'cheer' : 'air'; }
    await g.wait(1.1); w.look(frame(BX, T.top - 1.2, top0 + head, 0.7), 1.1); w.bits.confetti(BX, top0 + 7, 2, 14); g.play('cheer', { vol: 0.6 });
    await g.wait(g.span(0.8, 1.3, 1.3));
    const order = g.rank(p => -cent(of.get(p)!), g.players), top = new Set([...order[0]!, champ.p]); order[0]!.sort((a, b) => Number(b === champ.p) - Number(a === champ.p)); /* the prize shows whoever stood on the bell */ const bells = champ.errs.filter(e => e <= BELL).length;
    const bad = fs.filter(f => !top.has(f.p) && !g.extra(f.p)).map(f => { const real = f.raw.map((q, i) => (q === null ? ASLEEP : Math.abs(Math.min(LATE, q - GOES[i]!)))), e = Math.max(...real); return { f, i: real.indexOf(e), e }; }).sort((a, b) => b.e - a.e)[0];
    for (const f of fs) w.untag(f.u);
    const said = bad ? bad.f.raw[bad.i] : null, asked = bad ? word(GOES[bad.i]!) : '';
    g.finish({
      order,
      best: champ.raw.every(q => q === null) ? 'Nobody counted. The goose was closest' : bells > 1 ? `Rang the bell ${times(bells)}. ${avg(champ).toFixed(2)} seconds out` : `Only ${avg(champ).toFixed(2)} seconds out on average`,
      worst: bad ? { p: bad.f.p, why: said == null ? g.rng.pick(['Asked to count. Is still counting', 'Never pressed. The cannon got bored', `Was told ${asked} seconds. Took the evening`]) : `Pressed after ${said.toFixed(2)} seconds. We asked for ${asked}` } : undefined,
      marks: { of: new Map(fs.filter(f => f.raw.some(q => q !== null)).map(f => [f.p, avg(f)])), less: true, say: q => `${q.toFixed(2)} seconds out` },
    });
  },
};
export default ten;
