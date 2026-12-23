import { clamp, damp, ordinal, plural } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import type { Puppet } from '../world/puppet';
import { along, BX, GOOSE, UP, roofSet, rulerSet, type Cannon, type Roof, type Truth } from './_tenset';

/**
 * Ten Seconds Exactly. Everybody sits on a cannon and counts in their head while the judges, the clock
 * and a goose do their best to ruin it. Press and you are fired into the clouds. Then everybody falls
 * out of the sky onto a giant ruler, worst first, and the ruler never lies.
 */
interface Flyer { p: Player; u: Puppet; c: Cannon; at: number | null; err: number; errs: number[]; state: 'sit' | 'up' | 'sky' | 'hang' | 'fall' | 'rest' | 'champ'; vx: number; vy: number; tx: number; ty: number; tz: number; raw: (number | null)[]; how: 'bell' | 'stand' | 'stuck' | 'sleep'; rung: boolean; hops: number; spinTo: number }

const GOES = [10, 7, 5], WORD: Record<number, string> = { 10: 'ten', 7: 'seven', 5: 'five' };
const LATE = 1.9; // seconds past the target before the cannons go off by themselves
const ASLEEP = 3.5; // what it costs never to press at all
const CAP = 5; // no single go can cost more than this
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const say2 = (e: number) => (Math.abs(e) < 0.005 ? 'EXACTLY!' : `${Math.abs(e).toFixed(2)} ${e < 0 ? 'early' : 'late'}`);

/** phones where a red button would disappear */
const REDDISH = ['#e5342b', '#ff7f1f', '#8d1f3c', '#ff6b5e', '#b4491c', '#c00f3f', '#d31b8f'];

let roof: Roof, truth: Truth;

const ten: Round = {
  id: 'ten', name: 'Ten Seconds Exactly', how: 'Press after ten seconds. Ignore everything we say.', mood: 'wits', thumb: 'btn', min: 2, max: 40, secs: 72, music: 'nerve', light: 'day',
  lines: {
    'ten.title': [{ w: 'R', t: 'This requires total silence. You will not get it.' }, { w: 'D', t: 'We promise to be quiet! We will not be quiet.' }, { w: 'R', t: 'Ignore my colleague. Ignore me. Ignore the goose.' }],
    'ten.count': [{ w: 'R', t: 'Three. Four. Nine.' }, { w: 'R', t: 'Six. Seven. Six again. Seven.' }, { w: 'R', t: 'Two. Four. Six. Eleven. Three.' }, { w: 'R', t: 'Five. Four. Three. Four. Five.' }, { w: 'R', t: 'One. Two. Eight. Is it eight?' }, { w: 'R', t: 'Four, Dot. It is always four.' }, { w: 'R', t: 'Eleven. No. Two.' }, { w: 'R', t: 'Seven, Dot. Or nine.' }],
    'ten.ask': [{ w: 'D', t: 'What time is it, Reginald?' }, { w: 'D', t: 'Reginald, how old is that goose?' }, { w: 'D', t: 'How many sugars, Reginald?' }, { w: 'D', t: 'Quick, Reginald! What is six plus two?' }],
    'ten.now': [{ w: 'R', t: 'Now! No. Not now.' }, { w: 'D', t: 'Is it now? It feels like now!' }, { w: 'R', t: 'I would press it. I would not press it.' }, { w: 'D', t: 'Somebody press something!' }],
    'ten.gone': [{ w: 'R', t: '{p} has gone already.' }, { w: 'R', t: 'Good luck up there, {p}.' }, { w: 'D', t: 'Ooh! Somebody has itchy fingers!' }, { w: 'R', t: 'Was that on purpose, {p}?' }],
    'ten.miss': [{ w: 'R', t: '{p} does not own a clock.' }, { w: 'R', t: 'Head first. Very tidy, {p}.' }, { w: 'D', t: 'Are those feet? Those are feet!' }, { w: 'R', t: 'A different time zone, {p}.' }],
    'ten.sleep': [{ w: 'R', t: '{p} is still counting.' }, { w: 'R', t: 'Would somebody please wake {p}?' }, { w: 'D', t: 'Somebody forgot to press! Bless them!' }],
    'ten.goose': [{ w: 'R', t: 'The goose is not eligible.' }, { w: 'R', t: 'Nobody is to congratulate that goose.' }, { w: 'D', t: 'Even the goose did it!' }],
    'ten.bell': [{ w: 'R', t: 'I may weep. Well rung, {p}.' }, { w: 'D', t: 'Right on the nose! Did you hear that?' }, { w: 'R', t: '{p} is better than the clock.' }, { w: 'D', t: 'Ding dong! That is how you count!' }],
  },

  set(g) { g.world.light('day', { sky: '#ffc59a' }); roof = roofSet(g); truth = rulerSet(g); g.world.look(roof.shot, 0); g.world.spread(Math.max(roof.wide * 0.8, 15)); },

  async play(g) {
    const w = g.world, n = g.players.length, { reg, dot, board, hand } = roof, T = truth, small = n <= 12;
    const fs: Flyer[] = g.players.map((p, i) => { const u = w.puppet(p); return { p, u, c: roof.cannons[i]!, at: null, err: 0, errs: [], raw: [], state: 'sit', vx: 0, vy: 0, tx: 0, ty: 0, tz: 0, how: 'stand', rung: false, hops: 0, spinTo: 0 }; });
    const of = new Map(fs.map(f => [f.p, f]));
    const geese = [0, 1, 2].map(i => { const u = w.extra(GOOSE, '#ff7f1f', 256); u.scale = 1.35 * Math.max(0.9, roof.k); u.visible = false; u.place(-99, 0, 3.2 + i * 0.1); return { u, dir: 1, step: 0, on: false, gap: 0.83, next: 0 }; });
    let counting = false, go = 0, t0 = 0, target = 10, clockAt = 0, shove = 0, swing = 0, swingV = 0, honkAt = 0, flips: { at: number; s: string; hot: boolean }[] = [], tickAt = 0;

    const sit = (f: Flyer) => { const s = roof.sc, u = f.u; f.state = 'sit'; f.at = null; f.rung = false; f.hops = 0; f.vx = f.vy = 0; u.visible = true; u.scale = s; u.spin = 0; u.mood = 'idle'; u.vx = u.vy = u.vz = 0; u.face = f.c.x > 0 ? -1 : 1; u.place(f.c.x, f.c.y + (1.66 - u.legLen * 0.72) * s, f.c.z); };
    const names = () => { for (const f of fs) { w.untag(f.u); w.tag(f.u, f.p.name, small ? { c: f.p.c, size: n > 8 ? 0.82 : 1 } : { c: f.p.c, secs: 4.5, size: 0.72 }); } };
    const launch = (f: Flyer, self = true) => {
      f.state = 'up'; f.c.kick = 1; f.vy = 25 + g.rng.range(0, 5) / f.p.body.heft; f.vx = g.rng.range(-1.4, 1.4); f.u.mood = 'flail'; f.u.punch(0.6);
      const y = f.c.y + 1.7 * roof.sc; w.bits.burst('puff', f.c.x, y, f.c.z + 0.4, 14, { speed: 4, up: 3.5, size: 0.6, colours: ['#fff8ea', '#f3e6cd', '#e3cdb6'] }); w.bits.burst('spark', f.c.x, y, f.c.z + 0.5, 8, { colours: ['#ffc61a', '#ff7f1f', '#ffffff'], speed: 6 });
      g.play('bang', { vol: n > 12 ? 0.5 : 0.8, pan: f.c.x / roof.wide }); if (!g.sound.noise(f.p.voice, { vol: 0.7, rate: 1.2 })) g.play('whoosh', { rate: 1.3, vol: 0.5, pan: f.c.x / roof.wide }); w.shake(n > 12 ? 0.12 : 0.22);
      if (self) { w.tag(f.u, f.p.name, { c: f.p.c, size: 1.05 }); g.fx(f.p, { m: 'BOOM!', sub: 'Up you go', f: f.p.c, v: [90, 30, 40], s: 'thud', ms: 900 }); }
    };
    const honk = (vol: number, pan = 0, rate = 1.7) => g.play('horn', { vol, rate, pan });

    // ---- everything that moves, all the time
    g.during(dt => {
      for (const c of roof.cannons) { c.kick = damp(c.kick, 0, 7, dt); c.barrel.scale.set(1 + c.kick * 0.22, 1 - c.kick * 0.38, 1 + c.kick * 0.22); }
      for (const f of fs) {
        const u = f.u;
        if (f.state === 'sit') { const left = target - (g.ms - t0) / 1000; u.mood = !counting ? 'idle' : left < 1.2 ? 'brace' : 'idle'; if (counting && left < 1.2) u.y = f.c.y + (1.66 - u.legLen * 0.36) * u.scale; }
        else if (f.state === 'up') { f.vy -= 5 * dt; u.x += f.vx * dt; u.y += f.vy * dt; u.vy = f.vy; u.spin += (f.vx > 0 ? -1 : 1) * 4 * dt; if (u.y > roof.shot.ly + roof.wide * 0.45) { f.state = 'sky'; u.visible = false; } }
        else if (f.state === 'hang') { u.y = f.ty + Math.sin(g.now * 3 + f.p.slot * 1.7) * 0.25; u.spin = Math.sin(g.now * 2 + f.p.slot) * 0.2; }
        else if (f.state === 'fall') {
          f.vy -= 30 * dt; u.y += f.vy * dt; u.x = damp(u.x, BX + f.tx, 5, dt); u.vy = f.vy; if (f.how !== 'stuck' && f.how !== 'sleep') u.spin = damp(u.spin, 0, f.hops ? 9 : 4, dt); else u.spin = damp(u.spin, f.spinTo, 9, dt);
          if (f.how === 'bell' && !f.rung && u.y < T.bellY - 0.6) { f.rung = true; f.vy = 5; swingV += 5.5; u.punch(-0.6); g.hit({ x: BX, y: T.bellY - 1, z: 0.8 }, 2, '#ffc61a'); g.play('bell', { rate: 0.6 }); g.play('bell', { rate: 0.9, delay: 0.06 }); g.play('cheer', { vol: 0.8 }); w.bits.burst('note', BX, T.bellY - 1.2, 1, 14, { speed: 7, up: 5, colours: ['#ffc61a', '#ffffff', '#d8392f'], size: 0.4 }); }
          if (u.y <= f.ty) land(f);
        } else if (f.state === 'rest') { if (f.how === 'stuck' || f.how === 'sleep') u.spin = f.spinTo + Math.sin(g.now * 9 + f.p.slot) * 0.07; else u.spin = damp(u.spin, 0, 8, dt); u.vy = 0; }
      }
      // the bell on its rope
      swingV += (-swing * 34 - swingV * 1.3) * dt; swing += swingV * dt; T.bell.rotation.z = swing * 0.45;
      // the clock does whatever it likes, and people in the sky shove it about
      if (counting) {
        const t = (g.ms - t0) / 1000, rate = go === 0 ? (t < 3 ? 1 : t < 6 ? 2.4 : 0.35) : go === 1 ? (t < 2 ? 1 : -1.7) : Math.sin(t * 2.2) * 6 + 2;
        clockAt += rate * dt; const beat = go === 0 ? 0.86 : go === 1 ? 1.22 : 0.44; if (t > tickAt) { tickAt = t + beat * (0.9 + 0.3 * Math.sin(t * 3)); g.play(g.rng.chance(0.5) ? 'tick' : 'tock', { vol: 0.55 }); }
        while (flips[0] && g.now >= flips[0].at) { const q = flips.shift()!; board.set(q.s, q.hot); reg.punch(0.32); reg.jolt(0.12); g.play('stamp', { vol: 0.35 }); }
      }
      shove = damp(shove, 0, 3, dt); clockAt += shove * dt; hand.rotation.z = -(clockAt / 12) * Math.PI * 2; board.update(dt);
      for (const q of geese) if (q.on) {
        const u = q.u, lim = roof.wide * 0.62; u.vx = q.dir * 3.1; u.x += u.vx * dt; u.face = q.dir; u.mood = 'run';
        if (g.now > q.next) { q.next = g.now + q.gap; u.punch(0.4); u.jolt(-0.25); honk(0.5, u.x / roof.wide, 1.5 + u.scale * 0.2); w.bits.burst('note', u.x + q.dir * 0.7, u.y + u.tall, u.z + 0.2, 2, { speed: 2, up: 3, gravity: 1, size: 0.42, colours: ['#1d1a26'] }); }
        if (Math.abs(u.x) > lim && Math.sign(u.x) === q.dir) { q.on = false; u.visible = false; }
      }
    });

    const land = (f: Flyer) => {
      const u = f.u, x = u.x, e = f.err, hard = Math.abs(e) >= 1; u.y = f.ty;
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
        f.at = Math.max(0, (p.heldAt - t0) / 1000); launch(f); gone.push(f);
        g.pad(p, { k: 'btn', mode: 'tap', label: 'HONK!', sub: 'Tap to put the others off', tone: '#ff7f1f', note: 'You are in the clouds' });
      } else if (p.pad?.k === 'btn' && p.pad.mode === 'tap' && p.taps) {
        p.taps = 0; shove += g.rng.chance(0.5) ? 9 : -9; shove = clamp(shove, -26, 26);
        if (g.now > honkAt) { honkAt = g.now + 0.24; const x = f.c.x; honk(0.28, x / roof.wide, 2 + (p.slot % 7) * 0.12); w.bits.burst('feather', x, roof.shot.ly + roof.wide * 0.27, f.c.z + 1, 2, { speed: 1.4, up: 0, life: 3, colours: [p.c, '#ffffff'], size: 0.42 }); roof.face.scale.setScalar(1.06); g.later(0.1, () => roof.face.scale.setScalar(1)); }
      }
    };
    let gone: Flyer[] = [];
    // robots count in their heads too, some of them rather quickly
    const plan = new Map<Player, number>();
    g.botPlay = (p, _dt, send) => { const f = of.get(p); if (!f || p.pad?.k !== 'btn') return false; if (p.pad.mode === 'tap') return f.state === 'sit'; if (!counting || f.at !== null) return true; const at = plan.get(p) ?? 1e9; if ((g.ms - t0) / 1000 >= at) send({ v: 1, t: t0 + at * 1000 }); return true; };

    /** let the judges talk nonsense, and turn the board to match */
    const nonsense = (key: string) => { if (g.talk.busy) return; void g.say(key).catch(() => {}); const l = g.talk.log[g.talk.log.length - 1]; if (!l) return; if (l.who === 'D') { dot.punch(0.4); dot.jolt(0.2); } const ws = l.text.toLowerCase().split(/[^a-z]+/).map(q => NUM.indexOf(q)).filter(i => i >= 0), gap = clamp((l.text.length * 0.06) / Math.max(1, ws.length), 0.5, 0.85); if (l.who === 'R') flips = ws.map((v, i) => ({ at: g.now + 0.12 + i * gap, s: String(v), hot: false })); if (/\bnow\b/i.test(l.text) && key === 'ten.now') flips = [{ at: g.now, s: 'NOW!', hot: true }, { at: g.now + 1.1, s: 'NO', hot: false }]; };
    const at = (this_: number, s: number, fn: () => void) => g.later(s, () => { if (go === this_ && counting) fn(); });
    const loose = (i: number, dir: number, gap: number) => { const q = geese[i]!; q.on = true; q.dir = dir; q.gap = gap; q.next = g.now + 0.3; q.u.visible = true; q.u.place(-dir * roof.wide * 0.58, -0.02, 3.2 + i * 0.6); };

    for (go = 0; go < GOES.length; go++) {
      target = GOES[go]!; gone = [];
      // ---- load the cannons
      for (const f of fs) sit(f); names(); board.set(String(target)); clockAt = 0; reg.mood = dot.mood = 'idle';
      w.look(roof.shot, go ? 0 : 0.01);
      g.pads(p => ({ k: 'btn', mode: 'once', label: 'PRESS', sub: `at exactly ${WORD[target]} seconds`, tone: REDDISH.includes(p.c) ? '#1d1a26' : '#e5342b', lock: true, note: 'Wait for COUNT, then count in your head' }));
      g.hud.prompt(go ? `Now exactly ${target} seconds` : 'Count to 10 in your head', go ? undefined : 'Then press your button');
      g.play('stamp'); await g.wait(go ? 0.8 : 2);
      for (const f of fs) { const b = f.p.bot; if (!b) continue; let e = g.rng.bell() * (1.25 - b.skill) * 2.3 * (target / 10 + 0.35) + (b.nerve - 0.6) * 0.5; if (g.rng.chance(0.12 * (1.4 - b.skill))) e = -target * g.rng.range(0.3, 0.75); if (g.rng.chance(0.03)) e = 99; plan.set(f.p, Math.max(0.4, target + e)); }
      await g.countdown('COUNT!'); g.sound.dip(0.25, 0.4);
      // ---- count in your head
      t0 = g.ms; tickAt = 0; flips = []; counting = true; g.ups({ lock: false, note: 'One go only. Do not trust the TV' });
      g.hud.prompt(`Press at exactly ${target} seconds`, undefined, true); const me = go;
      if (go === 0) { at(me, 1.4, () => nonsense('ten.count')); at(me, 4.7, () => nonsense('ten.ask')); at(me, 6.7, () => nonsense('ten.count')); at(me, 9.0, () => nonsense('ten.count')); }
      else if (go === 1) { at(me, 0.7, () => loose(0, 1, 0.83)); at(me, 1.6, () => nonsense('ten.count')); at(me, 4.4, () => nonsense('ten.now')); at(me, 6.6, () => nonsense('ten.count')); }
      else { at(me, 0.4, () => { loose(0, 1, 0.61); loose(1, -1, 0.83); }); at(me, 1.3, () => loose(2, 1, 0.47)); at(me, 0.7, () => nonsense('ten.now')); at(me, 2.7, () => nonsense('ten.count')); at(me, 4.9, () => nonsense('ten.ask')); g.sound.hurry(1.2); }
      let told = false;
      await g.loop(() => {
        const t = (g.ms - t0) / 1000;
        if (!told && gone.length && !g.talk.busy) { told = true; if (t < target - 0.8) void g.say('ten.gone', { p: gone[0]!.p }).catch(() => {}); }
        if (gone.length >= n) return t > (gone[gone.length - 1]!.at ?? 0) + 0.55; return t > target + LATE + 0.35;
      });
      counting = false; flips = []; g.sound.dip(0.6, 0.3); g.hud.prompt(null);
      // anybody who never pressed is fired without being asked
      const idle = fs.filter(f => f.at === null); for (const f of idle) { launch(f, false); g.fx(f.p, { m: 'TOO LATE!', sub: 'The cannon got bored', s: 'hurt', v: [120, 40, 120], ms: 1400 }); }
      for (const f of fs) { f.err = f.at === null ? ASLEEP : Math.min(LATE, f.at - target); f.errs.push(Math.min(CAP, Math.abs(f.err))); f.raw.push(f.at); }
      g.rest('Look at the TV!', g.players, 'Where will you land?'); for (const q of geese) { q.on = false; q.u.visible = false; }
      // ---- up through the clouds, and across to the ruler
      g.play('whoosh', { rate: 0.7 }); w.look({ y: roof.shot.y + 26, ly: roof.shot.ly + 30 }, 0.7); await g.wait(0.6);
      await reveal(g, fs, small);
    }

    async function reveal(g: Game, fs: Flyer[], small: boolean) {
      const S = T.shot, order = [...fs].sort((a, b) => Math.abs(b.err) - Math.abs(a.err)); place(order);
      // one glimpse of the whole family hanging in the clouds, regretting it
      const tiers = n > 16 ? 3 : n > 8 ? 2 : 1, per = Math.ceil(n / tiers), land_ = new Map(order.map(f => [f, f.ty]));
      g.rng.shuffle(fs).forEach((f, i) => { const u = f.u, r = i % tiers, c = Math.floor(i / tiers); w.untag(u); f.state = 'hang'; u.visible = true; u.scale = T.sc * 1.1; u.mood = i % 3 ? 'flail' : 'float'; u.vx = u.vy = 0; f.ty = S.ly + UP - 1.4 + (r - (tiers - 1) / 2) * -3 * T.sc; u.place(S.lx + ((c + 0.5 + (r % 2) * 0.4) / per - 0.55) * (T.right - T.left) * 0.88, f.ty, r * 0.4); if (small) w.tag(u, f.p.name, { c: f.p.c, size: 0.8 }); });
      w.look({ ...S, y: S.y + UP - 2, ly: S.ly + UP, z: S.z * 0.92 }, 0); g.sound.dip(0.35, 0.3); g.play('gasp', { vol: 0.7 }); await g.wait(go ? 0.7 : 1); w.look(S, 0.65); g.play('whistle', { vol: 0.3, rate: 0.7 }); await g.wait(0.26);
      // out of sight early, so that the replay of the first arrival never starts up in the clouds
      for (const f of fs) { f.ty = land_.get(f)!; f.state = 'sky'; w.untag(f.u); f.u.visible = false; f.u.place(BX + f.tx * 0.9, T.top + S.z * 0.44, f.tz); } await g.wait(0.36);
      const last = order.length - 1, quick = clamp((n > 14 ? 3 : 2.4) / Math.max(1, last - 2), 0.1, 0.65); let spoke = false;
      for (let i = 0; i <= last; i++) {
        const f = order[i]!, u = f.u, left = last - i;
        if (left === 0 && n > 2) { await g.wait(0.15); w.look({ ...S, z: S.z * 0.72, x: BX + f.tx * 0.5, lx: BX + f.tx * 0.5, ly: T.top + 2.5 * T.sc, y: S.y - 1 }, 0.8); await g.hush(go === 2 ? 0.9 : 0.6); }
        w.untag(u); u.visible = true; u.scale = T.sc; u.mood = 'flail'; u.face = f.tx > 0 ? -1 : 1; u.place(BX + f.tx * 0.9, T.top + S.z * 0.44, f.tz); u.spin = f.how === 'stuck' || f.how === 'sleep' ? f.spinTo * 0.3 : g.rng.range(-2, 2); f.vy = -9; f.state = 'fall'; f.hops = 0; f.rung = false;
        if (left < 4 || i === 0) g.play('whistle', { vol: 0.25, rate: 0.8 });
        const show = small || left < 4 || i < 3; const txt = f.how === 'sleep' ? 'forgot!' : say2(f.err);
        g.later(0.62, () => {
          w.tag(u, small || show ? `${f.p.name} ${txt}` : f.p.name, { c: f.p.c, size: left === 0 ? 1.35 : small ? 1.1 : 0.85 }); f.p.spot++;
          g.fx(f.p, { m: f.how === 'sleep' ? 'Zzz' : say2(f.err), sub: f.how === 'bell' ? 'You rang the bell!' : `${plural(i, 'person', 'people')} did worse`, s: f.how === 'bell' ? 'win' : Math.abs(f.err) > 1 ? 'hurt' : 'pop', f: f.how === 'bell' ? '#f5b52e' : undefined, v: [50], ms: 2200 }); if (left === 0) return;
          g.later(small ? Math.max(0.8, quick * 1.5) : 0.7, () => { w.tag(u, f.how === 'sleep' ? 'Zzz' : Math.abs(f.err).toFixed(2), { c: f.p.c, size: small ? 0.9 : 0.68 }); });
        });
        if (i === 0) { g.later(0.75, () => { if (!spoke && Math.abs(f.err) > 0.8) { spoke = true; void g.say(f.how === 'sleep' ? 'ten.sleep' : 'ten.miss', { p: f.p, now: true }).catch(() => {}); } }); await g.wait(0.9); }
        else if (left > 0) await g.wait(left < 3 ? Math.max(quick, 0.55) : quick);
      }
      const win = order[last]!; await g.wait(0.65);
      if (win.how === 'bell') { win.u.mood = 'cheer'; for (const f of fs) if (f.how === 'bell') g.bonus(f.p, 80, 'Rang the bell'); if (go !== 1) void g.say('ten.bell', { p: win.p, now: true }).catch(() => {}); } else g.play('aww', { vol: 0.7 });
      g.hud.prompt(win.how === 'bell' ? `${win.p.name} rang the bell!` : `${win.p.name} was closest`, undefined, true); g.sound.dip(1, 0.6);
      const avg = (f: Flyer) => f.errs.reduce((a, b) => a + b, 0) / f.errs.length, table = [...fs].sort((a, b) => avg(a) - avg(b));
      g.pads(p => { const f = of.get(p)!; return { k: 'wait', msg: f.how === 'sleep' ? 'Never pressed' : say2(f.err), sub: `${ordinal(table.indexOf(f) + 1)} of ${n} so far`, boop: true }; });
      await g.wait(go === 1 ? 0.7 : 1.15); if (go !== 1) return;
      // and then, from the clouds, a professional
      const q = geese[0]!.u, up = Math.max(0, T.bellY + 2.6 * T.sc + 1 - S.ly - S.z * 0.277); w.untag(win.u); w.look({ ...S, y: S.y + up, ly: S.ly + up }, 0.45); q.visible = true; q.scale = T.sc * 1.05; q.mood = 'air'; q.face = 1; q.vx = 0; q.spin = 0; q.place(BX, T.bellY + 13, 0.95); g.play('whistle', { vol: 0.35, rate: 1.1 });
      await g.loop((_, t) => { q.vy = -8 - 26 * t; q.y = Math.max(T.bellY - 0.3, T.bellY + 13 - 8 * t - 26 * t * t / 2); return q.y <= T.bellY - 0.3; });
      q.vy = 0; q.mood = 'idle'; q.punch(-0.6); swingV += 5; g.play('bell', { rate: 0.75 }); honk(0.6); g.hit({ x: BX, y: T.bellY - 0.6, z: 1.3 }, 2, '#ffffff'); w.tag(q, 'Goose EXACTLY!', { c: '#ff7f1f', size: 1.35 }); g.hud.prompt(null); g.later(0.35, () => { void g.say('ten.goose', { now: true }).catch(() => {}); });
      await g.wait(1.5); q.visible = false; w.untag(q);
    }
    /** Work out where everybody will come down, so that nobody is hidden behind anybody. */
    function place(order: Flyer[]) {
      const lanes: number[][] = Array.from({ length: T.lanes }, () => []), room = 1.55 * T.sc;
      for (const f of [...order].reverse()) {
        const e = f.err, sleep = f.at === null; f.how = sleep ? 'sleep' : Math.abs(e) <= 0.15 ? 'bell' : Math.abs(e) >= 1 ? 'stuck' : 'stand';
        const want = sleep ? T.right - 1.9 : along(e, T.W), out = want < 0 ? -1 : 1, edge = out < 0 ? -T.left - 0.7 : T.right - 0.7; let best = { x: want, l: 0, c: 1e9 };
        for (let l = 0; l < T.lanes; l++) for (let s = 0; s < 130; s++) { const d = s * 0.2, x = [want + out * d, want - out * d].find(q => out * q <= edge && q > T.left + 0.7 && q < T.right - 0.7 && lanes[l]!.every(v => Math.abs(v - q) >= room)); if (x === undefined) continue; const wrong = x * out < -0.05, c = d + l * 0.5 + (wrong ? 9 : 0); if (c < best.c) best = { x, l, c }; if (!wrong) break; }
        lanes[best.l]!.push(best.x); f.tx = best.x; f.tz = -best.l * T.deep; f.spinTo = Math.PI * (g.rng.chance(0.5) ? 1 : -1); const u = f.u, piv = u.legLen * 0.86 + u.h * 0.42;
        f.ty = T.top + best.l * T.step + (f.how === 'stuck' || sleep ? (u.legLen + u.h * 0.38 - 2 * piv) * T.sc : 0);
      }
    }

    // ---- decide: the average of three
    const avg = (f: Flyer) => f.errs.reduce((a, b) => a + b, 0) / f.errs.length, table = [...fs].sort((a, b) => avg(a) - avg(b)), champ = table[0]!, S = T.shot;
    g.hud.prompt('Closest over all three'); g.pads(p => { const f = of.get(p)!; return { k: 'wait', msg: `${avg(f).toFixed(2)} off`, sub: `${ordinal(table.indexOf(f) + 1)} of ${n} over all three`, boop: true }; }); await g.hush(0.8);
    // the best clock in the family stands on the bell
    for (const f of fs) { w.untag(f.u); if (f !== champ && f.how !== 'stuck' && f.how !== 'sleep') f.u.mood = f.p.slot % 2 ? 'cheer' : 'dance'; }
    const u = champ.u, x0 = u.x, y0 = Math.max(u.y, T.top), top0 = T.bellY - 0.3; champ.state = 'champ'; u.mood = 'air'; u.punch(0.6); g.play('jump'); g.hud.prompt(null);
    w.look({ x: BX, y: top0 + 1.5, z: S.z * 0.62, lx: BX, ly: top0 + 0.3, lz: 0 }, 0.65);
    await g.loop((_, t) => { const k = clamp(t / 0.6); u.x = x0 + (BX - x0) * k; u.z = champ.tz + (0.95 - champ.tz) * k; u.y = y0 + (top0 - y0) * k + Math.sin(k * Math.PI) * 2.6; u.vy = (0.55 - k) * 14; u.spin = Math.sin(k * Math.PI * 0.5) * Math.PI * 2 * (x0 > BX ? 1 : -1); return k >= 1; });
    u.spin = 0; u.vy = 0; u.mood = 'cheer'; swingV += 5; g.hit({ x: BX, y: top0, z: 1.2 }, 3, champ.p.c); g.play('bell', { rate: 0.6 }); g.play('win'); g.play('cheer'); w.bits.confetti(BX, top0 + 7, 2, 14); w.tag(u, `${champ.p.name} ${avg(champ).toFixed(2)} off`, { c: champ.p.c, size: 1.5 });
    await g.wait(1.9);
    const order = g.rank(p => -avg(of.get(p)!), g.players, 0.016), top = new Set(order[0]);
    const bad = fs.filter(f => !top.has(f.p)).map(f => ({ f, i: f.errs.indexOf(Math.max(...f.errs)), e: Math.max(...f.errs) })).sort((a, b) => b.e - a.e)[0];
    g.finish({ order, best: champ.raw.every(q => q === null) ? 'Nobody counted. The goose was closest' : `Only ${avg(champ).toFixed(2)} seconds out on average`, worst: bad ? { p: bad.f.p, why: bad.f.raw[bad.i] == null ? 'Asked to count. Is still counting' : `Pressed after ${bad.f.raw[bad.i]!.toFixed(2)} seconds. We asked for ${WORD[GOES[bad.i]!]}` } : undefined });
  },
};
export default ten;
