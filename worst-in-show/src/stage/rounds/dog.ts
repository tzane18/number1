import * as THREE from 'three';
import { DOT, REGINALD } from '../../content/cast';
import type { Doodle } from '../../shared/doodle';
import { clamp, damp, lerp, ordinal, smooth } from '../../shared/rng';
import type { Game, Round } from '../game';
import type { Player } from '../players';
import { paint } from '../world/kit';
import type { Puppet } from '../world/puppet';
import { CROWN, Dog, ends, LYING, NOSE, where, type Hump } from './_dog-body';
import { biscuit, bulbs, crown, FLEA, glove, land, lights, MORNINGS, noDogs, trapJelly, type Land } from './_dog-set';
import { blame, GOOSE, leaders, nasties, PIANO, rider, rivals, slowed, type Nasty } from './_final';

/**
 * The Big Dog, a grand final. A lovely golden hill opens one eye and stands up: it is a sheepdog called Tiny.
 * Everybody runs along her back by themselves, from the tail to the nose. When she shakes, a hump travels along her back. Whoever holds the button
 * when it arrives grips the fur, and whoever does not is fired over the church, caught by the tail and flicked back on.
 *
 * Fair on a bad line: the instant at which a hump meets somebody is written down, and judged 350 milliseconds later by the time stamps of the thumb.
 */
type State = 'run' | 'fly' | 'slap' | 'flick' | 'down' | 'bounce' | 'goose' | 'slide' | 'watch' | 'gone' | 'champ';
interface Pending { at: number; kind: 'hump' | 'goose' | 'piano' | 'flop' | 'sneeze' | 'flea'; dir: number; by: Player | null; o?: Goose; h?: Hump }
interface Runner {
  p: Player; u: Puppet; /** how far along the dog */ s: number; z: number; x: number; y: number; st: State; t: number; len: number; x0: number; y0: number; x1: number; h: number; spin: number;
  /** the times at which the thumb went down and up */ holds: { a: number; b: number }[]; /** seconds of holding without a pause */ grip: number; slip: boolean; pend: Pending | null; flap: number; flapDir: number; safe: number; ox: number; oy: number;
  flights: number; metres: number; how: number; why: string; note: string; label: string; meter: number; plans: { id: object; from: number; to: number }[]; big: number; pull: number; lead: number; hop: number; extra: boolean; named: number;
}
interface Goose { u: Puppet; r: Puppet | null; n: Nasty; s: number; met: Set<Runner>; hop: number; carry: number }
interface Lump { o: THREE.Group; n: Nasty; s: number; met: Set<Runner>; left: number; bump: number; r: Puppet | null }
interface Drop { u: Puppet; r: Puppet | null; n: Nasty; s: number; t: number; y: number; shade: THREE.Mesh; down: boolean; vy: number; x: number }
interface Flea { u: Puppet; s: number; from: number; to: number; t: number; z: number }

let dog: Dog, scene: Land, bone: THREE.Group, hand: THREE.Group, notice: THREE.Group, nest: THREE.Mesh, hat: THREE.Group, judges: Puppet[] = [], arrows: THREE.InstancedMesh[] = [];
let SC = 1, WIN = 24;
const D = 46, TILT = 0.16;
/** a picture `wide` units wide, looking at x and at the height y */
const shot = (x: number, y: number, wide: number) => { const h = (wide * 9) / 16; return { x, y: y + Math.sin(TILT) * D, z: Math.cos(TILT) * D, lx: x, ly: y, lz: 0, fov: (Math.atan(h / 2 / D) * 360) / Math.PI }; };
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], word = (n: number) => WORDS[n] ?? String(n), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${word(n)} times`);

const round: Round = {
  id: 'dog', final: true, name: 'The Big Dog', how: 'Let go to run. Hold when the dog shakes.', mood: 'chaos', thumb: 'btn', min: 2, max: 40, secs: 74, music: 'race2', light: 'dusk',
  editions: [
    { id: 'soap', name: 'The Clean Dog', note: 'She has had a bath. Nobody can grip for long' },
    { id: 'back', name: 'The Dog in Reverse', note: 'Tonight every shake starts at her tail' },
    { id: 'fleas', name: 'The Dog with Fleas', note: 'Three fleas as big as sheep' },
  ],
  lines: {
    'dog.title': [{ w: 'R', t: 'The last event. It has fur.' }, { w: 'D', t: 'I found the loveliest hill for the finale!' }, { w: 'R', t: 'Nobody mention the word walk.' }, { w: 'D', t: 'She is very friendly. She is also very big.' }],
    'dog.view': [{ w: 'D', t: 'What a lovely hill! So soft!' }, { w: 'D', t: 'Breathe in that morning air! Smells like dog.' }, { w: 'D', t: 'Reginald, is this hill warm?' }],
    'dog.up': [{ w: 'R', t: 'The hill is a dog. I repeat, a dog.' }, { w: 'R', t: 'Her name is Tiny. Somebody had a sense of humour.' }, { w: 'D', t: 'Who is a good girl? That enormous one!' }, { w: 'R', t: 'I did ask for a hill without legs.' }],
    'dog.shake': [{ w: 'D', t: 'Hold on to your hair! And hers!' }, { w: 'R', t: 'Here comes a big one.' }, { w: 'D', t: 'She is shaking! Grab some dog!' }, { w: 'R', t: 'Brace. Brace. Oh dear.' }],
    'dog.fling': [{ w: 'R', t: 'Over the church goes {p}.' }, { w: 'R', t: '{p} has left the dog.' }, { w: 'R', t: 'Now arriving on the moon: {p}.' }, { w: 'D', t: 'They let go! Why did they let go!' }, { w: 'R', t: 'A fine morning for flying, {p}.' }],
    'dog.tail': [{ w: 'D', t: 'Twice! It slapped them twice!' }, { w: 'R', t: 'The tail means it kindly.' }, { w: 'D', t: 'And back on they go! Good tail!' }],
    'dog.lake': [{ w: 'D', t: 'Oh no. She has seen the lake.' }, { w: 'R', t: 'She would not. She is going to.' }, { w: 'D', t: 'Tiny, no! Tiny! Tiny, no!' }],
    'dog.wet': [{ w: 'R', t: 'And now, the wet dog shake.' }, { w: 'D', t: 'Umbrellas up, everybody!' }, { w: 'R', t: 'I had just dried my moustache.' }],
    'dog.wait': [{ w: 'D', t: 'Wait, Tiny. Wait.' }, { w: 'D', t: 'Good girl. Do not eat it. Wait.' }, { w: 'D', t: 'That is for the winner, Tiny. Wait.' }],
    'dog.burp': [{ w: 'R', t: 'Chewed, swallowed and crowned: {p}!' }, { w: 'R', t: 'The dog has returned our champion: {p}!' }, { w: 'R', t: 'Slightly damp, entirely victorious: {p}!' }],
  },

  set(g) {
    const w = g.world, n = g.players.length, r = g.rng, m = MORNINGS[clamp(Math.floor(g.venue), 0, 4)]!; judges = []; arrows = [];
    SC = n > 20 ? 1.12 : n > 12 ? 1.2 : n > 6 ? 1.3 : 1.45; WIN = n > 20 ? 27 : n > 12 ? 25.5 : n > 6 ? 24 : 21.5;
    w.light('dusk', { sky: m.sky[1]![0], spread: 19 }); const hemi = w.scene.children.find(o => o instanceof THREE.HemisphereLight) as THREE.HemisphereLight | undefined; if (hemi) { hemi.color.set('#fff4e6'); hemi.groundColor.set(m.ground); hemi.intensity = m.glow; } w.sun.color.set(m.light); w.sun.intensity = 2.5; w.cam.far = 300;
    scene = land(w, r, m); dog = new Dog(); dog.build(w, g.edition === 'soap');
    notice = noDogs(); w.set.add(notice); w.film(notice); bone = biscuit(); bone.visible = false; w.set.add(bone); w.film(bone); hand = glove(); hand.visible = false; w.set.add(hand); hat = crown(); hat.visible = false; w.set.add(hat); w.film(hat);
    nest = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 14), paint('#ffcf6e')); nest.scale.set(2.1, 1.1, 1.5); nest.visible = false; nest.castShadow = true; w.set.add(nest); w.film(nest);
    for (const [d, c, x] of [[REGINALD, '#24305e', 13.4], [DOT, '#f56fae', 15.4]] as const) { const u = w.extra(d, c); u.scale = SC * 1.05; u.mood = 'idle'; u.face = -1; u.place(x, dog.back(x), -0.6); judges.push(u); }
    if (n > 8) for (const [s, hex] of [[1.4, '#1d1a26'], [1, '#ffffff']] as const) { const a = new THREE.InstancedMesh(new THREE.ConeGeometry(0.22 * s, 0.4 * s, 4), new THREE.MeshBasicMaterial({ color: hex }), n), c = new THREE.Color(); a.frustumCulled = false; g.players.forEach((p, i) => a.setColorAt(i, c.set(s > 1 ? '#ffffff' : p.c))); arrows.push(a); w.set.add(a); }
    w.paint(() => { const x = w.shot.lx; scene.sky.position.x = x * 0.97; for (const a of arrows) a.visible = !w.replaying; });
    w.look(shot(8, dog.back(8) + 2.6, 19), 0);
  },

  async play(g) {
    const w = g.world, r = g.rng, n = g.players.length, soap = g.edition === 'soap', reverse = g.edition === 'back', may = new Set(rivals(g)), pose = dog.pose, first = leaders(g);
    const SPEED = 1.95, SLIDE = g.tough(6.5, 5, 4) * (soap ? 0.42 : 1), RACE = g.span(11.5, 29.5, 56), GRACE = g.tough(180, 100, 60);
    let phase: 'open' | 'race' | 'lake' | 'bow' | 'nose' | 'end' = 'open', clock = 0, view = 8, viewY = 0, lead = 6, lastSay = -9, cam = true, flown = 0, shakes = 0, float = 0, tailKick = 0, champ: Runner | null = null, walk = 0, twitchAt = -1, sneezed = false, rankAt = 0, wide = WIN, sneezeHump: Hump | null = null, size = SC; const SMALL = SC * (n > 20 ? 0.74 : n > 12 ? 0.76 : n > 6 ? 0.82 : 0.9);
    /** whoever has gone home, or has never once touched the button while others play, is not given the biscuit */ let played = false, stare = 0.55; const duel = g.people.length === 1, ours = (p: Player) => duel && !!p.bot?.npc; const able = (f: Runner) => may.has(f.p) && (!played || (f.p.on && f.holds.length > 0));
    const talk = (key: string, p?: Player, gap = 5) => { if (g.now - lastSay < gap) return; lastSay = g.now; void g.say(key, p ? { p } : {}).catch(() => {}); };
    const geese: Goose[] = [], lumps: Lump[] = [], drops: Drop[] = [], fleas: Flea[] = [], rs: Runner[] = [], of = new Map<Player, Runner>();

    // ---- everybody on the lovely hill, the leaders of the evening a little further up
    r.shuffle(g.players).forEach((p, i) => {
      const u = w.puppet(p), k = first.indexOf(p), ahead = k < 0 ? 0 : [4.5, 3, 1.7][k]!, s = (n === 1 ? 6 : 1.6 + (i / (n - 1)) * (n > 6 ? 6.6 : 4.6)) + ahead, z = [1.5, 0.5, -0.5, -1.4][i % 4]!; u.scale = SC;
      const f: Runner = { p, u, s, z, x: s, y: dog.back(s), st: 'run', t: 0, len: 1, x0: s, y0: 0, x1: s, h: 0, spin: 0, holds: [], grip: 0, slip: false, pend: null, flap: 0, flapDir: 1, safe: 0, ox: 0, oy: 0, flights: 0, metres: 0, how: 0, why: '', note: '', label: '', meter: 0, plans: [], big: 0, pull: 1, lead: ahead, hop: 0, extra: g.extra(p), named: 0 };
      u.place(s, f.y, z); u.face = 1; u.mood = 'idle'; rs.push(f); of.set(p, f);
    });
    g.pads({ k: 'btn', mode: 'hold', label: 'HOLD', sub: 'Let go to run', tone: '#c8641e', meter: 0, note: 'What a lovely hill' });
    const holding = (f: Runner) => { const h = f.holds[f.holds.length - 1]; return !!h && h.b === Infinity; };
    /** was the thumb down at that moment, give or take a little? */
    const gripped = (f: Runner, t: number) => { const late = g.kind(f.p, GRACE, GRACE + 150); return f.holds.some(h => h.a <= t + late && h.b >= t - 90); };
    const shame = (f: Runner, how: number, why: string) => { if (how < f.how) return; f.how = how; f.why = why; g.moment(f.p, how); };
    const pan = (x: number) => clamp((x - view) / 14, -1, 1);
    let named = -9; const name = (f: Runner, secs = 1.5, size = 0.95) => { if (n > 12 && g.now - named < 0.3) return; named = g.now; if (n > 8) w.tag(f.u, f.p.name, { c: f.p.c, secs, size }); };

    // ---------------------------------------------------------------- what can happen to somebody
    const fly = (f: Runner, st: State, x1: number, secs: number, h: number, spin: number) => { f.x0 = f.x; f.y0 = f.y; f.x1 = x1; f.st = st; f.t = 0; f.len = secs; f.h = h; f.spin = spin; f.pend = null; f.grip = 0; f.slip = false; };
    /** off she goes: into the sky, on to the tail, slap, slap, and back on to the dog */
    const fling = (f: Runner, q: Pending) => {
      f.flights++; flown++; const h = r.range(6.5, 10.5) * (SC / 1.2); f.metres += Math.round(h * 6 + Math.abs(f.s - pose.tx) * 3); fly(f, 'fly', pose.tx, r.range(1.15, 1.5), h, (q.dir < 0 ? 1 : -1) * r.range(10, 16)); f.u.punch(0.6);
      const by = q.by && q.by !== f.p ? q.by.name : ''; shame(f, 1 + f.flights * 0.6 + (q.kind === 'piano' ? 1 : 0) + (q.kind === 'sneeze' ? (r.chance(0.5) ? 1.3 : -0.7) : 0), q.kind === 'sneeze' ? (f.flights > 1 ? r.pick([`Flew ${times(f.flights)}, the last time on a sneeze`, 'Sneezed off the nose, three steps too greedy']) : r.pick(['Sneezed off the nose, three steps too greedy', 'Could smell the biscuit. Then she sneezed', 'Left the final inside a sneeze'])) : q.kind === 'piano' ? (by ? `Launched by a piano from ${by}` : 'Launched by a piano, as in a circus') : f.flights > 1 ? r.pick([`Fired over the church ${times(f.flights)}`, `Slapped by the tail ${times(f.flights * 2)}`, `Boarded the same dog ${times(f.flights + 1)}`]) : 'Left the dog without saying goodbye');
      const loud = n > 12 ? 0.35 : 0.7; g.play('whoosh', { vol: loud, pan: pan(f.x) }); g.play(r.pick(['whistle', 'slide', 'boing'] as const), { vol: loud, rate: r.range(0.9, 1.35), pan: pan(f.x) }); w.bits.burst('feather', f.x, f.y + 1, f.z + 0.5, n > 12 ? 4 : 9, { colours: ['#f6bd52', '#ffcf6e', '#fff3d6'], speed: 5, up: 6, size: 0.36 }); w.shake(0.12);
      g.fx(f.p, { m: r.pick(['WHEEEE!', 'BYE BYE!', 'WHOOSH!']), sub: q.kind === 'sneeze' ? 'Bless you' : 'Hold on next time', v: [180, 40, 60], s: 'whee', ms: 1300, f: f.p.c }); name(f, 2.4, 1); if (phase === 'race' && (n <= 8 || flown % 3 === 1)) talk('dog.fling', f.p, 6);
    };
    const gotIt = (f: Runner, q: Pending) => {
      if (q.kind === 'goose') { f.u.punch(-0.7); g.play('squeak', { pan: pan(f.x) }); g.fx(f.p, { m: 'OOF!', sub: 'She walked over you. Well held!', v: [40, 30, 40], ms: 800 }); }
      else if (q.kind === 'piano') { f.u.punch(-0.9); g.fx(f.p, { m: 'HELD!', sub: 'Under a piano', v: [40, 30, 40], ms: 800 }); }
      else g.fx(f.p, { m: 'HELD!', v: [30], s: 'pop', ms: 450 });
      if (shakes < 3) f.safe = Math.max(f.safe, pose.t);
    };
    const judge = (f: Runner, q: Pending) => {
      f.pend = null; if (f.st !== 'run' || phase === 'end') return; if (gripped(f, q.at)) { gotIt(f, q); return; }
      if (q.kind === 'goose' && q.o) { fly(f, 'goose', 0, 1.15, 0, 0); q.o.carry = 1.2; const by = q.by; shame(f, 2.1, by && by !== f.p ? `Taken away by the goose of ${by.name}` : 'Taken for a ride by a goose'); g.play('horn', { rate: 1.6, vol: 0.6, pan: pan(f.x) }); g.fx(f.p, { m: 'HONK!', sub: 'You are going backwards', v: [80, 40, 80], s: 'hurt', ms: 1200 }); name(f); return; }
      if (q.kind === 'flop') { fly(f, 'bounce', Math.max(1.5, f.s - r.range(1.6, 3)), 1, r.range(4, 7), r.range(-9, 9)); g.fx(f.p, { m: 'BOING!', v: [90], s: 'pop', ms: 700 }); return; }
      if (q.kind === 'flea') { fly(f, 'bounce', Math.max(1.5, f.s - r.range(1.5, 2.6)), 0.9, r.range(3, 4.5), -9); g.fx(f.p, { m: 'BOING!', sub: 'That was a flea', v: [90], s: 'pop', ms: 800 }); g.play('boing', { pan: pan(f.x) }); return; }
      fling(f, q);
    };
    const meet = (f: Runner, kind: Pending['kind'], dir: number, o: Partial<Pending> = {}) => { if (f.pend || f.st !== 'run' || pose.t < f.safe) return; f.pend = { at: g.ms, kind, dir, by: null, ...o }; f.flapDir = dir; };

    // ---------------------------------------------------------------- shaking
    type Kind = 'first' | 'quick' | 'slow' | 'tail' | 'turn' | 'double';
    const jingle = (secs: number, dir: number) => { dog.jingle(); for (let i = 0; i < 5; i++) g.play('ding', { rate: 1 + i * 0.16, vol: 0.5, delay: (i * secs) / 5, pan: dir * 0.7 }); g.play('rattle', { vol: 0.4 }); g.fx(g.players, { v: [25, 40, 25], ms: 200 }); };
    const hump = (way: number[], v: number, wd: number, a: number, wait: number, wet = false): Hump => { const h: Hump = { t0: pose.t + wait, way, v, w: wd, a, wet, met: new Map() }; dog.humps.push(h); return h; };
    const shake = (kind: Kind) => {
      const R = Math.min(47, view + wide / 2 + 2.5), L = view - wide / 2 - 4, k = g.tough(0.84, 1, 1.22), way = reverse ? [L, R + 5] : [R, L - 4], dir = reverse ? -1 : 1; shakes++; g.play('growl', { vol: 0.35, rate: 1.3 });
      if (kind === 'first') { jingle(1, dir); hump(way, 8.5 * k, 3.3, 3.6, 0.8); }
      else if (kind === 'quick') { jingle(0.55, dir); hump(way, 17 * k, 2, 2.5, 0.6); }
      else if (kind === 'slow') { jingle(1.4, dir); g.play('stretch', { rate: 0.6 }); hump(way, 6.4 * k, 4.6, 5.2, 0.6); }
      else if (kind === 'tail') { jingle(0.9, -1); hump([L, R + 5], 10.5 * k, 2.8, 3.4, 0.7); }
      else if (kind === 'turn') { jingle(0.9, -1); hump([L, Math.min(46, lead + 4.5), L - 4], 11.5 * k, 2.7, 3.3, 0.7); }
      else { jingle(0.7, dir); hump(way, 14 * k, 2.2, 2.8, 0.6); hump(way, 14 * k, 2.2, 3.2, 0.6 + g.tough(1.15, 0.95, 0.85)); }
      if (shakes === 1 || r.chance(0.45)) g.later(0.4, () => talk('dog.shake', undefined, 5));
      if (shakes === 1) { g.hud.prompt('Here it comes! Hold tight!', undefined, true); g.later(3.2, () => { if (phase === 'race') g.hud.prompt(null); }); }
    };
    /** when a hump comes past a place, on the dog's clock, or never */
    const arrival = (h: Hump, s: number, after: number) => { let d = 0; for (let i = 1; i < h.way.length; i++) { const a = h.way[i - 1]!, b = h.way[i]!; if ((s - a) * (s - b) <= 0) { const t = h.t0 + (d + Math.abs(s - a)) / h.v; if (t > after) return t; } d += Math.abs(b - a); } return Infinity; };

    // ---------------------------------------------------------------- things that people have sent
    const send = (q: Nasty) => {
      const right = view + wide / 2 + 1.5;
      if (q.what === 'goose') { const u = w.extra(GOOSE as Doodle, '#ff7f1f'); u.scale = SC * 1.25; u.face = -1; u.mood = 'run'; const o: Goose = { u, r: q.by ? rider(g, q.by, SC * 0.62) : null, n: q, s: right, met: new Set(), hop: 0, carry: 0 }; u.place(right, dog.back(right), 0.8); geese.push(o); blame(g, q, o.r ?? u, 5); for (const d of [0, 0.35, 0.8]) g.play('horn', { rate: 1.5 + d * 0.3, vol: 0.65, delay: d, pan: 0.8 }); }
      else if (q.what === 'jelly') { const o = trapJelly(q.by ? q.by.name : 'mistake'), s = Math.min(43, lead + 5.4), plate = o.children[1]; if (plate) plate.position.set(0, 3, 0.2); o.scale.setScalar(0.01); w.set.add(o); w.film(o); lumps.push({ o, n: q, s, met: new Set(), left: 9.5, bump: 0, r: q.by ? rider(g, q.by, SC * 0.55) : null }); blame(g, q); g.play('splat'); g.play('boing', { rate: 0.7, delay: 0.1 }); }
      else { const s = clamp(lead + r.range(1.2, 3.4), 5, 43), u = w.extra(PIANO as Doodle, '#1d1a26'); u.scale = SC * 1.75; u.mood = 'float'; const shade = new THREE.Mesh(new THREE.CircleGeometry(1, 30), new THREE.MeshBasicMaterial({ color: '#4a2410', transparent: true, opacity: 0.45, depthWrite: false })); shade.rotation.x = -Math.PI / 2 + 0.25; w.set.add(shade); u.place(s, dog.back(s) + 24, 0.6); drops.push({ u, r: q.by ? rider(g, q.by, SC * 0.62) : null, n: q, s, t: g.tough(2.7, 2.2, 1.8), y: 24, shade, down: false, vy: 0, x: s }); blame(g, q); g.play('whistle', { rate: 0.6, vol: 0.8 }); g.play('creak'); }
    };
    const unsend = (u: Puppet | null) => { if (u) { u.visible = false; w.untag(u); } };

    // ---------------------------------------------------------------- thumbs
    g.onInput = (p, i) => {
      const f = of.get(p); if (!f || typeof i.v !== 'number') return; const t = i.t ?? g.ms, late = clamp((g.ms - t) / 1000, 0, 0.6);
      if (i.v === 1) { if (holding(f)) return; f.holds.push({ a: t, b: Infinity }); if (f.holds.length > 8) f.holds.shift(); f.u.punch(-0.22); if (f.st === 'run' && !f.pend && (phase === 'race' || phase === 'nose') && late > 0.03) { const d = pace(f) * late; f.s -= d; f.ox += d; } }
      else { const h = f.holds[f.holds.length - 1]; if (h && h.b === Infinity) h.b = Math.max(h.a, t); if (f.st === 'run' && !f.pend && (phase === 'race' || phase === 'nose') && late > 0.03) { const d = pace(f) * late; f.s += d; f.ox -= d; } }
    };
    /** Deep fur slows the leaders down a little and the tail helps whoever is behind, so everybody stays in the picture and the order still means something. */
    const pace = (f: Runner) => {
      const own = 0.72 + 0.28 * f.p.body.stride; if (phase === 'nose') return 1.5 * own * (1 + clamp((lead - f.s) * 0.045, 0, 0.5)) * (ours(f.p) ? g.tough(0.86, 0.93, 1) : g.kind(f.p, 1, 1.08));
      const par = lerp(6, 38.5, clamp(clock / RACE)); return SPEED * own * clamp(1 - (f.s - par) * 0.04, 0.55, 1.25) * (1 + clamp((lead - 9 - f.s) * 0.12, 0, 0.8));
    };

    /** a picture for one phone: close, and leaning towards the hump that comes next. Only for the eye */
    let lean = 2.4; const mine = (u: Puppet) => { const f = rs.find(q => q.u === u), far = !!f && f.st !== 'run' && f.st !== 'down'; let near = Infinity, side = 1; if (f) for (const h of dog.humps) { if (pose.t < h.t0 - 0.8 || pose.t > ends(h)) continue; const at = arrival(h, f.s, pose.t), q = where(h, Math.max(h.t0, pose.t)); if (q && at < near) { near = at; side = q.x > f.s ? 1 : -1; } } lean += ((far ? 0 : side * 2.6) - lean) * 0.05; return { x: u.x + lean, y: u.y + 4.6, z: 24, lx: u.x + lean, ly: u.y + (far ? 0.8 : 1.9), lz: 0, fov: far ? 27 : 22.5 }; };

    /** on one phone the forehead comes closer the further you get: you, the biscuit, and what is in between. Only for the eye */
    const near = (u: Puppet, s: { ly: number }) => { if (u.y > s.ly + 4) return null; const b = NOSE + 3.4, k = clamp(b - Math.max(38.5, u.x - 3), 13, 24); return shot(b - k / 2, s.ly - 0.2, k); };

    // ---------------------------------------------------------------- robots
    const plan = (f: Runner, id: object, at: number, dread = 0) => { if (f.plans.some(q => q.id === id)) return; const b = f.p.bot!, slip = r.chance(0.07 + (1 - b.skill) * 0.4), early = 0.2 + (1 - b.nerve) * 0.75 + dread, from = slip ? at + r.range(0.12, 0.4) : at - early; f.plans.push({ id, from, to: Math.max(at, from) + r.range(0.18, 0.6) }); if (f.plans.length > 8) f.plans.shift(); };
    g.botPlay = (p, _dt, tell) => {
      const f = of.get(p), b = p.bot; if (!f || !b || p.pad?.k !== 'btn') return false; const t = pose.t;
      if (phase === 'open') { if (r.chance(0.004)) tell({ v: holding(f) ? 0 : 1, t: g.ms }); return true; }
      if (f.st === 'run') {
        for (const h of dog.humps) if (h !== sneezeHump && t > h.t0 - 0.2 && t < ends(h)) { const at = arrival(h, f.s, t); if (at - t < 1.6) { const key = where(h, Math.max(h.t0, at))?.leg === 2 ? h.way : h; plan(f, key, at); } }
        for (const o of geese) if (!o.met.has(f) && o.s > f.s && o.s - f.s < 5) plan(f, o, t + (o.s - f.s) / 5.6);
        for (const o of drops) if (!o.down && Math.abs(o.s - f.s) < 2.4 && o.t < 1.4) plan(f, o, t + o.t);
        if (phase === 'lake') plan(f, scene, t + 0.9, 1.2);
        if (twitchAt >= 0 && phase === 'nose') { const wait = 0.2 + (1 - b.speed) * 0.55 + b.nerve * 0.25, id = twitches; if (!f.plans.some(q => q.id === id)) f.plans.push({ id, from: t + wait * r.range(0.7, 1.5) + (r.chance(ours(p) ? g.tough(0.6, 0.47, 0.28) : 0.12 + (1 - b.skill) * 0.3) ? 1.2 : 0), to: t + r.range(1.5, 2.5) }); }
      }
      const want = f.st === 'run' && f.plans.some(q => t >= q.from && t < q.to); if (want !== holding(f)) tell({ v: want ? 1 : 0, t: g.ms }); return true;
    };
    let twitches: object = {};

    // ---------------------------------------------------------------- everything, every frame
    const spin = new THREE.Object3D(), up = () => rs.filter(f => f.st !== 'gone' && f.st !== 'champ'), floor = (x: number, z: number) => dog.back(x) - dog.side(z);
    const place = (f: Runner, i: number, dt: number) => {
      const u = f.u, hold = holding(f), swell = clamp(dog.swell(f.s, pose.t) / 1.6); f.ox = damp(f.ox, 0, 12, dt); f.flap = damp(f.flap, f.st === 'run' && (hold || f.pend) ? swell : 0, 12, dt);
      if (f.st === 'run') {
        f.x = f.s; f.y = floor(f.x, f.z); const running = !hold && !f.pend && (phase === 'race' || phase === 'nose'); f.oy = damp(f.oy, float * (hold ? 0.25 : 1) * (2.2 + (i % 4) * 0.5), 7, dt);
        const flut = Math.sin(g.now * 31 + i) * 0.16; u.mood = f.oy > 0.5 ? 'float' : f.flap > 0.25 ? (hold ? 'float' : 'flail') : f.slip ? 'sit' : hold ? 'brace' : running ? 'run' : phase === 'open' || phase === 'end' ? 'idle' : 'air'; u.spin = damp(wrap(u.spin), f.flap * f.flapDir * (hold ? 1.25 + flut : 0.5) + (f.oy > 0.5 ? Math.sin(g.now * 1.7 + i) * 0.7 : 0) + (phase === 'nose' && running ? Math.sin(g.now * 7 + i) * 0.07 : 0), 14, dt);
        u.vx = running ? (phase === 'nose' ? 2.2 : 4.6) : 0; u.vy = 0;
      } else if (f.st === 'watch') { f.x = f.s; f.y = floor(f.x, f.z); u.spin = damp(wrap(u.spin), 0, 10, dt); f.oy = 0; }
      else if (f.st === 'slide') { u.mood = 'sit'; u.spin = damp(wrap(u.spin), -0.35, 10, dt); u.vx = 6; }
      else if (f.st === 'down') { f.x = f.s; f.y = floor(f.x, f.z); u.mood = 'dizzy'; u.spin = damp(wrap(u.spin), 0, 14, dt); u.vx = 0; f.oy = 0; }
      else if (f.st !== 'champ') { u.spin += f.spin * dt; u.mood = f.st === 'slap' ? 'dizzy' : f.st === 'goose' ? 'sit' : 'flail'; u.vx = 0; f.oy = 0; if (f.st === 'slap' || f.st === 'goose') u.spin = damp(wrap(u.spin), f.st === 'goose' ? 0.3 : 0, 10, dt); }
      if (f.st === 'champ') return; u.scale = size; u.x = f.x + f.ox; u.y = f.y + f.oy + (f.flap > 0.2 && hold ? f.flap * 0.5 : 0); u.z = damp(u.z, f.st === 'fly' || f.st === 'slap' || f.st === 'flick' ? 2.6 : f.z, 10, dt); u.visible = f.st !== 'gone';
    };
    g.during(real => {
      const dt = slowed(g, real); pose.t += dt; pose.step += dt * (1.2 + walk * 1.4); pose.walk = walk; if (phase === 'race' || phase === 'open') scene.group.position.x -= walk * dt * 1.5;
      if (phase === 'race') clock += dt;
      // ---- the tail waits at the edge of the picture
      size = damp(size, phase === 'nose' || phase === 'end' ? SMALL : SC, 3, dt); pose.pop = damp(pose.pop, phase === 'nose' ? 1 : phase === 'end' ? stare : 0, 4, dt); played = rs.some(f => may.has(f.p) && f.p.on && f.holds.length > 0);
      const live = up(), real_ = live.filter(f => f.st === 'run' || f.st === 'down' || f.st === 'bounce'), front = real_.length ? Math.max(...real_.map(f => f.s)) : lead; lead = damp(lead, front, front > lead ? 6 : 1.6, dt); tailKick = damp(tailKick, 0, 7, dt);
      const tx = phase === 'open' ? -7 : stare === 0 ? 37 : view - wide * 0.4; pose.tx = damp(pose.tx, tx + Math.sin(pose.t * 5.2) * 0.5, 5, dt); pose.ty = damp(pose.ty, dog.back(clamp(tx, 0, 60)) + (phase === 'open' ? 5 : stare === 0 ? 1.5 : wide * 0.2) + Math.sin(pose.t * 5.2) * 0.8, 6, dt) - tailKick * dt * 30;
      // ---- humps on their way
      for (const h of dog.humps) { const q = where(h, pose.t); if (!q) continue; if (h.wet && r.chance(dt * 40)) w.bits.burst('drop', q.x + r.range(-1, 1), dog.back(q.x), r.range(-1, 2.5), 3, { colours: ['#bfeaf5', '#7fd0e6', '#ffffff'], speed: 6, up: 9, size: 0.34 });
        const was = where(h, Math.max(h.t0, pose.t - dt)), x0 = was && was.leg === q.leg ? was.x : h.way[q.leg - 1]!, a = Math.min(x0, q.x), b = Math.max(x0, q.x), dir = Math.sign(h.way[q.leg]! - h.way[q.leg - 1]!);
        if (q.k > 0.35) for (const f of rs) if (f.st === 'run' && h.met.get(f) !== q.leg && f.s >= a - 0.12 && f.s <= b + 0.12) { h.met.set(f, q.leg); meet(f, h === sneezeHump ? 'sneeze' : 'hump', dir, { h }); }
        for (const l of lumps) if (l.left < 7 && l.s >= a && l.s <= b) l.left = Math.min(l.left, 0.6);
        if (notice.visible && !loose && phase === 'race' && 11 >= a && 11 <= b) { loose = 1; g.play('crack'); for (const [i, u] of judges.entries()) { u.mood = 'flail'; thrown[i] = 0.01; } g.play('gasp', { vol: 0.6 }); } }
      // the notice and the judges leave with the first shake
      if (loose) { loose += dt; notice.position.x -= dt * 9; notice.position.y += (17 - loose * 15) * dt; notice.rotation.z += dt * 7; if (loose > 3.5) notice.visible = false; judges.forEach((u, i) => { thrown[i]! += dt; const t = thrown[i]!; u.x -= dt * (3 + i * 2); u.y += (19 - t * 11) * dt; u.z -= dt * 5; u.spin += dt * (7 + i * 3); if (t > 4) u.visible = false; }); }
      else { notice.position.set(11, dog.back(11) - 0.3, -1.4); judges.forEach((u, i) => { u.y = dog.back(u.x); u.x = 13.4 + i * 2.1; }); }
      // ---- people. Two who run on the very same spot make room for each other: the order stays, and everybody can be seen
      if (phase === 'race' && n <= 12) { const free = rs.filter(f => f.st === 'run' && !f.pend && !holding(f)), room = n > 6 ? 1.2 : 1.6; for (let i = 0; i < free.length; i++) for (let j = 0; j < i; j++) { const a = free[i]!, b = free[j]!, d = a.s - b.s; if (Math.abs(d) < room) { const q = (room - Math.abs(d)) * 0.4 * dt * (d < 0 ? -1 : 1); a.s += q; b.s -= q; } } }
      rs.forEach((f, i) => {
        if (f.pend && g.ms - f.pend.at >= 350) judge(f, f.pend);
        if (f.st === 'run') {
          const hold = holding(f), go = phase === 'race' || phase === 'nose';
          if (hold && go) { f.grip += dt; f.slip = f.grip > SLIDE * g.kind(f.p, 1, 1.3) && !f.pend; if (f.slip) { f.s -= 2.6 * dt; if (r.chance(dt * 5)) g.play('squeak', { vol: 0.2, pan: pan(f.x) }); } }
          else { f.grip = Math.max(0, f.grip - dt * 4); f.slip = false; if (go && !f.pend) f.s += pace(f) * dt; }
          if (phase === 'race') f.s = clamp(f.s, Math.max(1.5, lead - WIN * 0.62), 43.2); else if (phase === 'nose') f.s = Math.max(f.s, 38.6);
          if (go && !f.pend) {
            for (const l of lumps) if (!l.met.has(f) && l.left > 0.5 && !hold && Math.abs(f.s - l.s) < 0.8) { l.met.add(f); l.bump = -0.5; fly(f, 'bounce', Math.min(43, f.s + 3.4), 1.25, 5.2, -6); f.u.punch(0.6); g.play('boing', { vol: 0.8, pan: pan(f.x) }); g.fx(f.p, { m: 'BOING!', sub: 'Nothing to hold on to!', v: [60, 30, 90], s: 'pop', ms: 1000 }); name(f); break; }
            for (const o of geese) if (!o.met.has(f) && Math.abs(o.s - f.s) < 1) { o.met.add(f); o.hop = 0.5; meet(f, 'goose', -1, { o, by: o.n.by }); }
          }
          if (phase === 'nose' && !champ && f.s >= NOSE - 0.5 && able(f)) { win(f); }
          else if (phase === 'nose' && f.s > NOSE - 1.6 && !able(f)) f.s = NOSE - 1.6;
        } else if (f.st !== 'watch' && f.st !== 'gone' && f.st !== 'champ') {
          f.t += dt; const k = clamp(f.t / f.len);
          if (f.st === 'fly') { const x1 = pose.tx, y1 = pose.ty; f.x = lerp(f.x0, x1, k); f.y = lerp(f.y0, y1, k) + 4 * f.h * k * (1 - k); if (k >= 1) { f.st = 'slap'; f.t = 0; f.len = 0.72; f.hop = 0; f.u.punch(-0.7); tailKick = 1; g.play('splat', { vol: n > 12 ? 0.35 : 0.7, pan: -0.7 }); if (f.flights === 1 && phase === 'race') talk('dog.tail', undefined, 7); } }
          else if (f.st === 'slap') { f.x = pose.tx + (i % 3) * 0.3; f.y = pose.ty + Math.abs(Math.sin(k * Math.PI * 2)) * 1.7; if (k > 0.5 && !f.hop) { f.hop = 1; f.u.punch(-0.8); tailKick = 1; g.play('boing', { vol: n > 12 ? 0.35 : 0.7, rate: 1.3, pan: -0.7 }); w.bits.burst('star', f.x, f.y + 1, 3, 4, { speed: 3 }); } if (k >= 1) { const s1 = phase === 'nose' || phase === 'end' ? r.range(43.5, 46) : Math.min(f.s - 2.5, Math.max(r.range(2, 4), lead - WIN * 0.42 + r.range(-1, 1))); fly(f, 'flick', Math.max(2, s1), 0.75, 3.4, -11); f.s = f.x1; g.play('jump', { vol: 0.4, pan: -0.6 }); } }
          else if (f.st === 'goose') { const o = geese.find(q => q.met.has(f) && q.u.visible); if (o) { f.x = o.s - 1.35 * SC; f.y = o.u.y + 0.9 * SC; } if (k >= 1 || !o) { f.s = Math.max(1.5, f.x); f.st = 'down'; f.t = 0; f.len = 0.4; f.safe = pose.t + 0.5; } }
          else if (f.st === 'slide') { const q = smooth(k); f.x = lerp(f.x0, f.x1, q); f.y = lerp(f.y0, floor(f.x, f.z), clamp(k * 5)); f.s = f.x; if (k >= 1) { f.s = f.x1; f.st = 'run'; f.holds = f.holds.slice(-1); } }
          else if (f.st === 'flick' || f.st === 'bounce') { f.x = lerp(f.x0, f.x1, k); f.y = lerp(f.y0, floor(f.x1, f.z), k) + 4 * f.h * k * (1 - k); f.s = f.x; if (k >= 1) { f.s = f.x1; f.st = 'down'; f.t = 0; f.len = f.st === 'down' && f.h > 6 ? 0.45 : 0.3; f.safe = pose.t + 0.35; f.u.punch(-0.5); g.play('land', { vol: 0.35, pan: pan(f.x) }); w.bits.burst('feather', f.x, f.y + 0.2, f.z + 0.5, 3, { colours: ['#f6bd52', '#ffcf6e'], speed: 2, up: 3, size: 0.3 }); } }
          else if (f.st === 'down' && k >= 1) { f.st = 'run'; f.u.punch(0.25); }
        }
        place(f, i, dt);
      });
      // ---- geese, jellies, pianos and fleas
      for (const o of geese) { if (!o.u.visible) continue; o.hop = Math.max(0, o.hop - dt); o.carry -= dt; o.s -= dt * 4.3; const y = dog.back(o.s) + Math.sin((o.hop / 0.5) * Math.PI) * 1.3; o.u.x = o.s; o.u.y = y; o.u.z = 0.9; o.u.vx = -5; o.u.face = -1; if (o.r) { o.r.x = o.s + 0.35 * SC; o.r.y = y + 1.5 * SC; o.r.z = 0.95; o.r.face = -1; } if (o.s < view - wide / 2 - 4) { unsend(o.u); unsend(o.r); } }
      for (const l of lumps) { if (!l.o.visible) continue; l.left -= dt; l.bump = damp(l.bump, 0, 6, dt); const grow = l.left < 0.5 ? Math.max(0.01, l.left * 2) : smooth(clamp((9.5 - l.left) * 3)), wob = 1 + Math.sin(pose.t * 9) * 0.05 + l.bump, y = dog.back(l.s) - 0.25 + (l.left < 0.5 ? (0.5 - l.left) * 26 : 0); l.o.position.set(l.s - (l.left < 0.5 ? (0.5 - l.left) * 14 : 0), y, 0); const b = SC * 0.95 * grow; l.o.scale.set(b / Math.sqrt(wob), b * wob, b); if (l.r) { l.r.x = l.o.position.x; l.r.y = y + 2.3 * b * wob; l.r.z = 0.3; l.r.visible = grow > 0.4; } if (l.left <= 0) { l.o.visible = false; unsend(l.r); } }
      for (const o of drops) { if (!o.u.visible) continue; o.t -= dt; const y0 = dog.back(o.s);
        if (!o.down) { const k = clamp(1 - o.t / 0.55), h = o.t > 0.55 ? 15 + Math.sin(pose.t * 6) * 0.4 : 15 * (1 - k * k); o.y = h; o.u.x = o.s; o.u.y = y0 + h; o.u.spin = Math.sin(pose.t * 5) * 0.12; o.shade.position.set(o.s, y0 + 0.35, 1.2); const s = lerp(1.1, 2.3, clamp(1 - o.t / 2.2)) * SC; o.shade.scale.set(s, s * 0.6, 1);
          if (o.t <= 0) { o.down = true; o.vy = 9; o.shade.visible = false; g.play('crash'); g.play('bang', { vol: 0.5 }); for (let i = 0; i < 4; i++) g.play('chime', { rate: 0.5 + i * 0.13, vol: 0.4, delay: i * 0.05 }); w.shake(0.5); w.punch(0.6); w.bits.burst('note', o.s, y0 + 1.5, 2, 14, { speed: 7, up: 8, size: 0.6 }); hump([o.s, Math.min(47, o.s + 15)], 11, 2.4, 3, 0); hump([o.s, o.s - 17], 11, 2.4, 3, 0); for (const h of dog.humps.slice(-2)) for (const f of rs) if (Math.abs(f.s - o.s) < 1.5) h.met.set(f, 1); for (const f of rs) if (Math.abs(f.s - o.s) < 1.7) meet(f, 'piano', f.s < o.s ? -1 : 1, { by: o.n.by }); } }
        else { o.vy -= 26 * dt; o.y += o.vy * dt; o.x += 5 * dt; o.u.x = o.x; o.u.y = y0 + o.y; o.u.z += dt * 7; o.u.spin -= dt * 4; if (o.y < -16) { unsend(o.u); unsend(o.r); } }
        if (o.r && o.u.visible) { o.r.x = o.u.x; o.r.y = o.u.y + o.u.tall * 0.82; o.r.z = o.u.z + 0.05; o.r.spin = o.u.spin; } }
      for (const q of fleas) { if (!q.u.visible) continue; q.t += dt / 1.15; const k = clamp(q.t); q.s = lerp(q.from, q.to, k); q.u.x = q.s; q.u.y = dog.back(q.s) + Math.sin(k * Math.PI) * 4.4; q.u.z = q.z; q.u.vy = Math.cos(k * Math.PI) * 9; q.u.mood = 'air';
        if (k >= 1) { q.u.punch(-0.7); g.play('boing', { vol: 0.3, rate: 1.6, pan: pan(q.s) }); for (const f of rs) if (Math.abs(f.s - q.s) < 1.05 && phase === 'race') meet(f, 'flea', -1); q.from = q.s; q.t = 0; const l = rs.filter(f => f.st === 'run'); q.to = clamp((l.length && r.chance(0.6) ? r.pick(l).s + 1.3 : lead + r.range(-9, 4)), Math.max(2, q.s - 7), Math.min(43, q.s + 7)); q.u.face = q.to > q.from ? 1 : -1; if (phase !== 'race') { q.u.visible = false; } } }
      // ---- camera: a window around the front runners
      if (cam && (phase === 'race' || phase === 'nose')) { const x = phase === 'nose' ? clamp(lerp(lead + 1.5, NOSE - 2, 0.45), 46, 56) : lead - wide * 0.17; const tail = Math.min(...rs.filter(f => f.st === 'run').map(f => f.s), lead); wide = damp(wide, phase === 'nose' ? lerp(WIN, 17.5, clamp((lead - 47) / 8)) : clamp(lead - tail + 9, WIN * 0.8, WIN), 1.2, dt); view = damp(view, x, 2.4, dt); viewY = damp(viewY, STANDS(view, phase === 'nose'), 3, dt); w.chase(shot(view, viewY, wide), 5); }
      // ---- eyes and nose
      if (phase !== 'end') { const l = rs.filter(f => f.st !== 'gone').sort((a, b) => b.s - a.s)[0]; if (l && phase === 'nose') { pose.ex = damp(pose.ex, l.x, 6, dt); pose.ey = damp(pose.ey, l.y + 1, 6, dt); } }
      dog.remember();
      if (arrows.length) for (const [k, m] of arrows.entries()) { rs.forEach(f => { const u = f.u, s = f.st === 'gone' || f.st === 'champ' || !u.visible ? 0 : 1 + (holding(f) ? 0 : 0.12); spin.position.set(u.x, u.y + u.tall + 0.3 + Math.sin(g.now * 5 + f.z) * 0.05, u.z + (k ? 0.35 : 0)); spin.rotation.set(Math.PI, 0, 0); spin.scale.setScalar(s); spin.updateMatrix(); m.setMatrixAt(g.players.indexOf(f.p), spin.matrix); }); m.instanceMatrix.needsUpdate = true; }
      phones();
    });
    let loose = 0; const thrown = [0, 0], STANDS = (x: number, nose: boolean) => dog.back(clamp(x, 0, 58), CALM(pose)) + (nose ? 1.6 : wide * 0.135);
    const calm = { ...pose }, CALM = (p: typeof pose) => Object.assign(calm, p, { t: -99, pitch: 0, step: 0 });

    // ---- what the phones say, four times a second and only when it is new
    const phones = () => {
      if (g.now < rankAt) return; rankAt = g.now + 0.27; if (phase !== 'race' && phase !== 'nose') return; const list = up().sort((a, b) => b.s - a.s), t = pose.t;
      list.forEach((f, i) => {
        const hold = holding(f), warn = f.st === 'run' && (shakes < 3 || g.level < 0 || f.p.help) && phase === 'race' && dog.humps.some(h => t > h.t0 - 0.3 && arrival(h, f.s, t) - t < 1), out = f.st !== 'run' && f.st !== 'down';
        const label = out ? 'WHEEE!' : warn ? 'HOLD ON!' : f.slip ? 'SLIPPING!' : hold ? 'GOT IT!' : 'HOLD', note = phase === 'nose' ? (i === 0 ? 'You are first! Watch her nose' : `${ordinal(i + 1)}. Watch her nose`) : `${i === 0 ? 'You are winning!' : `You are ${ordinal(i + 1)} of ${n}`}`, meter = Math.round(clamp(f.grip / SLIDE) * 5) / 5;
        if (label === f.label && note === f.note && meter === f.meter) return; f.label = label; f.note = note; f.meter = meter; g.up(f.p, { label, sub: out ? 'The tail has got you' : f.slip ? 'Let go for a moment!' : 'Let go to run', note, meter, tone: out ? '#5aa9d6' : warn || f.slip ? '#d8392f' : hold ? '#23994a' : '#c8641e' });
      });
      if (n > (phase === 'nose' ? 4 : 8)) { const at: number[] = []; for (const f of list.slice(0, 5)) { if (at.length > (phase === 'nose' ? 1 : 2)) break; if (at.some(x => Math.abs(x - f.x) < 2.7)) continue; at.push(f.x); w.tag(f.u, f.p.name, { c: f.p.c, secs: 0.5, size: 0.9 }); } }
    };

    /** Her back has just moved: everybody goes with it at once, or a slow television shows them inside the fur. */
    const stick = () => { for (const f of rs) if (f.st === 'run' || f.st === 'down' || f.st === 'watch' || (f.st === 'slide' && f.t > f.len * 0.2)) { const y = floor(f.x, f.z); f.u.y += y - f.y; f.y = y; } };

    // ================================================================ the ending: somebody sits down on the biscuit
    const win = (f: Runner) => { if (champ) return; champ = f; phase = 'end'; f.st = 'champ'; f.pend = null; };

    // ================================================================ the running order
    // ---- a lovely hill
    const quick = g.span(true, false, false); talk('dog.view', undefined, 0); g.play('chime', { vol: 0.4 }); for (const f of rs) f.u.mood = 'idle'; await g.wait(quick ? 0.9 : 2.1);
    w.look(shot(50.5, dog.back(51) + 1.2, 17), 1.1); g.play('whoosh', { rate: 0.6, vol: 0.5 }); await g.wait(1.15); g.sound.dip(0.1, 0.2); g.play('creak', { rate: 0.6 });
    // one eye, and then the other
    pose.ex = 40; pose.ey = 14; await g.loop((_, t) => { pose.lid = 1 - smooth(t / 0.45) * 0.92; return t > 0.8; }); g.play('gasp'); pose.ex = 53; pose.ey = 6; await g.wait(0.35); g.play('growl', { rate: 0.7 });
    await g.loop((_, t) => { pose.jaw = Math.sin(clamp(t / 0.9) * Math.PI); pose.pitch = pose.jaw * 0.35; pose.lid = 0.08 + pose.jaw * 0.6; return t > 0.95; }); pose.jaw = pose.pitch = 0; pose.lid = 0.1;
    // and up she gets
    g.sound.dip(1, 0.2); w.look(shot(27, 16.5, 84), 1.25); g.play('stretch', { rate: 0.5 }); g.play('fanfare', { vol: 0.7, delay: 0.5 }); w.shake(0.5); g.later(0.8, () => talk('dog.up', undefined, 0)); for (const f of rs) f.u.mood = 'flail';
    await g.loop(dt => { pose.lift = Math.min(0, pose.lift + dt * 7.4); pose.tilt = Math.sin(clamp((pose.lift - LYING) / -LYING) * Math.PI) * -0.07; stick(); return pose.lift >= 0; }); pose.lift = pose.tilt = 0; stick(); g.play('thud', { rate: 0.6 }); pose.ex = 80; pose.ey = 26; await g.wait(quick ? 0.3 : 1.2);
    view = 6 + WIN * 0.1; viewY = STANDS(view, false); w.look(shot(view, viewY, WIN), 1.3); g.play('whoosh', { rate: 0.7 }); await g.wait(1.25);
    if (n <= 8) w.tagAll(g.players); else rs.forEach((f, i) => g.later((i % 3) * 0.55, () => w.tag(f.u, f.p.name, { c: f.p.c, secs: 1.1, size: 0.85 }))); g.hud.prompt('To the head! Let go to run!', 'Hold tight when she shakes'); await g.wait(n > 8 ? 1.5 : 0.9);
    // ---- along the back
    phase = 'race'; walk = 1.4; g.play('go'); g.play('growl', { rate: 1.8 }); void g.hud.big('GO!', { secs: 0.5, c: '#ffd34d' }).catch(() => {}); g.fx(g.players, { m: 'GO!', sub: 'You run by yourself', v: [90], ms: 900 });
    w.own = mine;
    if (g.edition === 'fleas') for (let i = 0; i < 3; i++) { const u = w.extra(FLEA, '#7b4b2d'); u.scale = SC * 0.95; fleas.push({ u, s: 12 + i * 2, from: 14 + i * 3, to: 9 + i * 2, t: -0.4 - i * 0.4, z: 1.3 - i }); }
    const pool: Kind[] = []; const next = (): Kind => { if (!pool.length) pool.push(...r.shuffle(['quick', 'slow', 'tail', 'turn', 'double'] as Kind[])); return pool.pop()!; };
    const list: { at: number; go: () => void }[] = nasties(g, g.span(3.4, 5.6, 6), RACE - g.span(3, 5, 5), g.span(2.4, 5.2, 5.2)).map(q => ({ at: q.at, go: () => send(q) })); const gap = g.tough(5.4, 4.9, 4.2); for (let t = 1.1, i = 0; t < RACE - 3.4; t += gap, i++) list.push({ at: t, go: () => shake(i === 0 ? 'first' : next()) }); list.sort((a, b) => a.at - b.at);
    g.later(2.6, () => { if (shakes === 0) g.hud.prompt(null); });
    await g.loop(() => { while (list.length && list[0]!.at <= clock) list.shift()!.go(); g.sound.hurry(1 + clamp(clock / RACE) * 0.14); return clock >= RACE && !rs.some(f => f.pend); });

    // ---- the lake
    phase = 'lake'; w.own = null; cam = false; g.hud.prompt(null); lastSay = -9; talk('dog.lake', undefined, 0); g.play('growl', { rate: 1.9 }); g.play('growl', { rate: 2.1, delay: 0.3 }); pose.ex = 90; pose.ey = 16; w.look(shot(29, 15.5, 76), 0.8); g.ups({ label: 'HOLD', sub: 'She is going to jump!', note: 'Oh no. The lake', tone: '#2f7fc8', meter: 0 });
    const gx = scene.group.position.x; g.play('gallop'); for (let i = 1; i < 6; i++) g.play('gallop', { delay: i * 0.17 });
    await g.loop((dt, t) => { const k = smooth(t / 1.25); walk = 3; scene.group.position.x = lerp(gx, -236, k); scene.lake.position.x = lerp(150, 26, k); pose.step += dt * 9; pose.lift = -Math.max(0, Math.sin(clamp((t - 0.95) / 0.35) * Math.PI)) * 2.2; stick(); return t > 1.3; });
    walk = 0; g.play('whoosh', { rate: 0.5 }); g.play('ooh'); w.slow = 0.5; g.sound.dip(0.25, 0.2); view = clamp(lead - 5, 10, 36); w.look(shot(view, 33, WIN), 0.75);
    await g.loop((_, t) => { const k = clamp(t / 2.1); pose.lift = Math.sin(clamp(k * 1.12) * Math.PI * 0.86) * 12.5; pose.tilt = lerp(0.12, -0.09, smooth(k)); float = Math.sin(k * Math.PI) * 1.05; stick(); w.chase(shot(view, dog.back(view) + 4.9, WIN * 1.16), 9); return k >= 1; });
    w.slow = 1; w.look(shot(29, 14, 74), 0.35); const top = pose.lift; await g.loop((_, t) => { const k = clamp(t / 0.36); pose.lift = lerp(top, -9.4, k * k); pose.tilt = -0.09 * (1 - k); float = 0.3 * (1 - k); stick(); return k >= 1; });
    // splat
    float = 0; g.sound.dip(1, 0.1); g.play('splash', { rate: 0.6 }); g.play('splash', { delay: 0.1 }); g.play('bang', { vol: 0.6 }); g.play('splat', { rate: 0.6 }); w.shake(0.9); w.punch(1); for (let i = 0; i < 13; i++) for (const z of [-5, 5.5]) w.bits.burst('drop', -4 + i * 5.6, 2, z, 9, { colours: ['#bfeaf5', '#7fd0e6', '#ffffff', '#4fb3cf'], speed: 5, up: 22, size: 1.05, life: 1.7, gravity: 20 }); for (const f of rs) meet(f, 'flop', -1);
    await g.loop((_, t) => { pose.lift = -9.4 + Math.sin(clamp(t / 0.8) * Math.PI) * 1.6; stick(); return t > 0.75; });
    view = clamp(lead - 4, 10, 38); wide = WIN; w.look(shot(view, 20.5, WIN), 0.8); await g.loop((_, t) => { pose.lift = lerp(-9.4, -1.6, smooth(t / 0.8)); stick(); return t > 0.85; }); lastSay = -9; talk('dog.wet', undefined, 0); w.own = mine;
    // ---- the wet dog shake, three in a row. Whoever belongs to the house goes home with the third
    { const turns = g.span(2, 3, 3), R = Math.min(47, view + WIN / 2 + 2), L = view - WIN / 2 - 4, ways = reverse ? [L, R + 4] : [R, L - 3], gapW = g.tough(1.25, 1.05, 0.9), t0 = pose.t; jingle(1, 1); g.ups({ label: 'HOLD!', sub: `${turns === 2 ? 'Two' : 'Three'} shakes in a row`, note: 'Wet dog!', tone: '#d8392f', meter: 0 }); for (let i = 0; i < turns; i++) hump(ways, 12.5, 2.7, 3.3 + i * 0.5, 0.75 + i * gapW, true); for (let i = 0; i < turns; i++) g.later(0.75 + i * gapW, () => { g.play('rattle'); g.play('splash', { vol: 0.5, rate: 1.3 }); w.shake(0.25); });
      await g.loop(() => { viewY = damp(viewY, STANDS(view, false), 3, 1 / 60); w.chase(shot(view, dog.back(view, CALM(pose)) + WIN * 0.135, WIN), 5); return pose.t - t0 > 0.75 + (turns - 1) * gapW + 1.5 && !rs.some(f => f.pend); }); }
    const house = rs.filter(f => f.extra); if (house.length) { g.play('whoosh'); g.play('laugh', { vol: 0.5 }); g.hud.toast('The house goes home', '#2f7fc8', 2); for (const f of house) { f.u.punch(0.6); fly(f, 'fly', 0, 9, 0, r.range(-14, 14)); const vx = r.range(-7, 7), vy = r.range(15, 22); f.st = 'watch'; f.how = 0; let t = 0; f.st = 'gone'; g.during(dt => { t += dt; f.u.visible = t < 1.7; f.u.mood = 'flail'; f.u.x += vx * dt; f.u.y += (vy - t * 7) * dt; f.u.z -= 9 * dt; f.u.spin += 12 * dt; return t > 1.8; }); } }

    // ---- she bows, and everybody slides down to the collar: same order, smaller gaps
    phase = 'bow'; w.own = null; pose.ex = 75; pose.ey = 8; g.play('slide', { rate: 0.7 }); g.play('whistle', { rate: 0.8, vol: 0.5 }); w.look(shot(33, 17.5, 40), 0.7);
    const order = up().sort((a, b) => b.s - a.s), step = Math.min(1.5, 7.2 / Math.max(1, order.length - 1)), tall = pose.lift; order.forEach((f, i) => { fly(f, 'slide', 46.2 + g.span(2, 0, 0) - i * step + (first.includes(f.p) ? 0.25 : 0), 1.7 + (i / order.length) * 0.35, 0, 0); f.z = [1.3, 0.3, -0.7, 1.9][i % 4]!; }); g.ups(p => { const i = order.findIndex(f => f.p === p); return { label: 'WHEEE!', sub: 'She wants to play', note: i < 0 ? '' : `You are ${ordinal(i + 1)}. The nose is close`, tone: '#5aa9d6', meter: 0 }; }); g.fx(g.players, { m: 'WHEEE!', sub: 'All the way down', v: [200], s: 'whee', ms: 1500 });
    await g.loop((_, t) => { pose.bow = smooth(t / 0.45); stick(); if (t > 0.6) w.chase(shot(lerp(33, 45, smooth((t - 0.6) / 1.2)), 18, lerp(40, WIN, smooth((t - 0.6) / 1.2))), 5); return t > 2.05; });
    // ---- the biscuit
    hand.visible = bone.visible = true; g.play('whoosh', { rate: 0.8 }); g.sound.dip(0.3, 0.8); view = 50.5; w.look(shot(view, 24, 24), 1.1); let laid = false;
    const nose = () => dog.back(NOSE) + 0.75; await g.loop((_, t) => { pose.bow = 1 - smooth(t / 0.9); pose.lift = lerp(tall, 0, smooth(t / 0.9)); stick(); const k = smooth(t / 1.15), y = lerp(nose() + 15, nose(), k); bone.position.set(NOSE, y, 0.5); hand.position.set(NOSE, y + 0.6, 0.2); pose.ex = NOSE; pose.ey = y; return t > 1.25; }); laid = true; pose.lift = pose.bow = 0;
    const bones = () => { if (laid && !tossed) bone.position.set(NOSE, nose() + Math.abs(pose.twitch) * Math.sin(g.now * 40) * 0.05, 0.5); }; let tossed = false; g.during(() => { bones(); }); g.play('thud', { rate: 1.3 }); pose.lid = 0; lastSay = -9; talk('dog.wait', undefined, 0); g.later(0.5, () => { g.play('whoosh', { vol: 0.4 }); });
    g.during(dt => { hand.position.y += dt * 13; if (hand.position.y > nose() + 22) { hand.visible = false; return true; } return false; });
    // the music stops. Everybody tiptoes down her forehead
    g.sound.dip(0, 0.5); viewY = 24; wide = 24; phase = 'nose'; cam = true; w.own = near; if (n > 4) for (const f of rs) w.untag(f.u); lead = Math.max(...order.map(f => f.s), 45); g.hud.prompt('First to the biscuit!', 'Hold when her nose twitches'); g.later(3, () => { if (phase === 'nose') g.hud.prompt(null); });
    const from = g.now, LIMIT = g.span(16, 20, 26), fakes = [r.range(48.6, 50.5), ...(g.level > 0 || g.length > 0 ? [r.range(51.4, 53.2)] : [])], real = NOSE - r.range(2.7, 3.7); let tick = 0, far = 0, moved = g.now, asked = false;
    await g.loop(() => {
      const t = pose.t, l = Math.max(0, ...rs.filter(f => f.st === 'run' && may.has(f.p)).map(f => f.s)); if (g.now > tick && !champ) { tick = g.now + 0.5; g.play('step', { vol: 0.35, rate: 1.4, pan: r.range(-0.4, 0.4) }); }
      if (twitchAt < 0 && !champ) { const fake = fakes.length && l > fakes[0]!; if (fake || (!sneezed && l > real)) { if (fake) fakes.shift(); twitches = { real: !fake }; twitchAt = t; g.play('inflate', { rate: fake ? 1.2 : 0.8 }); if (!fake) g.play('inflate', { rate: 1, delay: 0.55 }); g.play('ooh', { vol: 0.4 }); g.fx(g.players, { v: [20, 40, 20, 40, 20, 40, 20], ms: 300 }); } }
      if (twitchAt >= 0) { const k = t - twitchAt, isReal = (twitches as { real: boolean }).real; pose.twitch = clamp(k * 4) * (isReal ? 1.2 : 0.8); pose.pitch = clamp(k / 1.1) * (isReal ? 0.16 : 0.06); pose.lid = clamp(k / 1.1) * (isReal ? 0.75 : 0.4);
        if (!isReal && k > 0.95) { twitchAt = -1; pose.twitch = pose.pitch = 0; pose.lid = 0; g.play('deflate', { vol: 0.5, rate: 1.2 }); g.play('laugh', { vol: 0.25, delay: 0.2 }); w.bits.burst('puff', NOSE + 2, dog.back(NOSE), 1, 4, { speed: 2 }); }
        else if (isReal && k > 1.2) { twitchAt = -1; sneezed = true; pose.twitch = 0; pose.pitch = -0.1; pose.lid = 1; sneezeHump = hump([61.5, 42], g.tough(12, 15, 18), 2.5, 3.6, 0); g.play('bang', { rate: 1.3 }); g.play('splash', { rate: 1.4 }); g.play('horn', { rate: 0.6, vol: 0.7 }); w.shake(0.7); w.punch(1.3); w.bits.burst('drop', NOSE + 2.6, dog.back(NOSE) - 0.4, 1.4, 60, { colours: ['#ffffff', '#cdeef6', '#d9f2c4'], dx: 1.6, speed: 9, up: 5, size: 0.4 }); g.fx(g.players, { m: 'ACHOO!', v: [160], ms: 600 }); g.later(0.45, () => { if (!champ) { pose.pitch = 0; pose.lid = 0; } }); } }
      // everybody holds on and nobody runs: remind them, and then send for the hand
      if (l > far + 0.3) { far = l; moved = g.now; if (asked) { asked = false; g.hud.prompt(null); } } if (!asked && !champ && g.now - moved > 2.6) { asked = true; g.hud.prompt('Let go to run!', undefined, true); }
      return !!champ || g.now - from > LIMIT || g.now - moved > 6.5;
    });
    // nobody dares: the hand helps whoever is nearest
    if (!champ) { const l = rs.filter(f => able(f) && f.st !== 'gone').sort((a, b) => b.s - a.s)[0] ?? rs[0]!; phase = 'end'; l.st = 'champ'; hand.visible = true; const x0 = l.x, y0 = l.y; w.tag(l.u, l.p.name, { c: l.p.c, size: 1.2 }); g.play('whoosh'); l.u.mood = 'float'; await g.loop((_, t) => { const k = smooth((t - 0.5) / 1.1), dn = smooth(t / 0.45), x = lerp(x0, NOSE, k), y = lerp(y0, nose() + 0.2, k) + Math.sin(k * Math.PI) * 4; l.u.x = l.x = x; l.u.y = l.y = y; l.u.z = 0.8; hand.position.set(x, y + 2.1 * SC + 14 * (1 - dn) + smooth((t - 1.7) / 0.6) * 24, 0.6); return t > 2.2; }); hand.visible = false; champ = l; }
    await finale(g, champ!);

    async function finale(g: Game, c: Runner) {
      phase = 'end'; cam = false; w.own = null; twitchAt = -1; pose.twitch = pose.pitch = 0; g.hud.prompt(null); g.sound.dip(0, 0.05); dog.humps = dog.humps.filter(h => ends(h) < pose.t || h === sneezeHump); const u = c.u, seat = () => nose() - 0.12, others = up().filter(f => f !== c).sort((a, b) => b.s - a.s);
      // she sits down. Nothing moves, nobody breathes
      u.mood = 'sit'; u.spin = 0; u.vx = u.vy = 0; u.face = 1; c.x = NOSE; u.punch(-0.6); g.play('squeak', { rate: 0.8, vol: 0.5 }); w.tag(u, c.p.name, { c: c.p.c, size: 1.35 }); w.look(shot(55.2, dog.back(55) + 1.2, 14.5), 0.55); g.up(c.p, { label: 'SHHH', sub: 'Do not move', note: 'You are on the biscuit', tone: '#d42a4c', meter: 0 }); for (const f of others) g.up(f.p, { label: 'SHHH', sub: 'So close', note: 'Nobody move', tone: '#24305e', meter: 0 });
      others.forEach((f, i) => { f.pend = null; if (f.st === 'run') f.st = 'watch'; f.u.mood = 'freeze'; f.x0 = f.s; f.x1 = Math.min(f.s, 49.3 - i * Math.min(0.75, 5 / Math.max(1, others.length))); }); pose.lid = 0; 
      await g.loop((_, t) => { u.scale = lerp(size, SC * 1.05, smooth(t / 0.7)); u.x = NOSE; u.y = seat(); u.z = 0.75; pose.ex = NOSE; pose.ey = seat() + 1.5; for (const f of others) if (f.st === 'watch') { const s = lerp(f.x0, f.x1, smooth((t - 0.25) / 1.3)); f.u.mood = Math.abs(s - f.x1) > 0.05 && t > 0.25 ? 'run' : 'idle'; f.u.vx = f.u.mood === 'run' ? -1.4 : 0; f.s = s; } pose.lid = t > 2 && t < 2.18 ? 1 : 0; return t > 2.9; });
      // the toss
      tossed = true; g.play('whoosh', { rate: 0.9 }); w.look(shot(56, dog.back(55) + 4.6, 24), 0.4); g.moment(c.p, 0.1); u.mood = 'flail'; const y0 = seat();
      await g.loop((_, t) => { const dip = Math.sin(clamp(t / 0.2) * Math.PI) * -0.13, k = clamp((t - 0.16) / 1.15), ups = clamp((t - 0.16) / 0.25); pose.pitch = dip + smooth(ups) * 0.5; pose.jaw = smooth(clamp((t - 0.35) / 0.3)); const x = k < 0.8 ? lerp(NOSE, 62.6, smooth(k / 0.8)) : lerp(62.6, 57.6, (k - 0.8) / 0.2), y = lerp(y0, dog.back(56) - 2.6, k) + 4 * 7.2 * k * (1 - k); u.x = x; u.y = y; u.z = lerp(2.7, 0.4, smooth((k - 0.8) / 0.2)); u.spin -= 0.21; bone.position.set(x + Math.sin(k * 9) * 0.8, y - 1.2, u.z - 0.7); bone.rotation.z += 0.16; u.scale = SC * 1.05; pose.ex = x; pose.ey = y; if (t < 0.3 && t > 0.2) g.sound.dip(0, 0); return k >= 1; });
      // snap
      u.visible = false; bone.visible = false; w.untag(u); pose.jaw = 0; pose.pitch = 0.06; g.play('munch', { rate: 0.7 }); g.play('thud', { rate: 1.2 }); g.play('crack'); w.shake(0.55); w.punch(1.6); pose.ex = 66; pose.ey = 22; g.fx(c.p, { m: 'GULP!', sub: 'It is dark in here', v: [220], f: '#8d2340', s: 'thud', ms: 2300 }); g.up(c.p, { label: 'GULP', sub: 'It is dark in here', tone: '#5a1a30' }); for (const f of others) { f.u.mood = 'freeze'; f.u.punch(-0.3); }
      await g.wait(0.45); g.play('bubble', { rate: 0.5 }); dog.humps.push({ t0: pose.t, way: [53, 45], v: 7, w: 1.9, a: 1.5, met: new Map(others.map(f => [f, 1])) });
      // silence. She looks left, she looks right. She has done nothing
      await g.loop((_, t) => { pose.pitch = 0.06 * (1 - smooth(t / 0.3)); pose.ex = t < 0.55 ? 66 : t < 1.1 ? 38 : 60; pose.ey = 27; pose.lid = t > 1.2 && t < 1.35 ? 1 : 0.12; return t > 1.75; });
      // burp
      stare = 0; g.play('growl', { rate: 0.55 }); g.play('horn', { rate: 0.33, vol: 0.9 }); g.play('deflate', { rate: 0.45, vol: 0.8 }); w.shake(0.8); u.visible = true; u.mood = 'flail'; hat.visible = true; nest.visible = true; u.scale = SC * 1.15; const s0 = CROWN, by = () => dog.back(CROWN) + 0.75; nest.position.set(s0, by() - 0.55, 0); w.bits.burst('puff', 61, dog.back(58) - 1.5, 2, 26, { colours: ['#d6f0b4', '#b7dd8f', '#fff8ea'], dx: 0.8, speed: 7, up: 3, size: 0.9 }); const plate = lights(c.p.name, c.p.c), dots = bulbs(); plate.add(dots); plate.visible = false; w.set.add(plate); w.film(plate); w.look(shot(51.5, dog.back(50) + 3.4, 22), 0.5); w.slow = 0.75;
      others.forEach((f, i) => { f.x0 = f.s; f.x1 = Math.min(f.s, s0 - 2.7 - i * Math.min(0.9, 6 / Math.max(1, others.length))); });
      await g.loop((_, t) => { const k = clamp(t / 1.35), j = Math.sin(clamp(t / 0.55) * Math.PI); pose.jaw = j; pose.pitch = j * 0.22; pose.lid = 0.2 + j * 0.6; const x = lerp(60, s0, k), y = lerp(dog.back(58) - 2.4, by(), k) + 4 * 7 * k * (1 - k); u.x = x; u.y = y; u.z = 1.2; u.spin += 0.24; hat.position.set(x + Math.sin(u.spin) * -1, y + u.tall * (0.6 + 0.6 * Math.cos(u.spin)), 1.3); hat.rotation.z = u.spin; pose.ex = x; pose.ey = y; for (const f of others) if (f.st === 'watch') f.s = lerp(f.x0, f.x1, smooth(t / 0.8)); return k >= 1; });
      // between her ears
      w.slow = 1; u.spin = 0; u.mood = 'cheer'; u.punch(-0.8); g.hit(u, 3, c.p.c); g.sound.dip(1, 0.05); g.play('win'); g.play('cheer'); g.play('fanfare', { delay: 0.3 }); w.untag(u); for (const d of [-10.5, 11]) w.bits.confetti(s0 + d, by() + 8, 3, 5, 90); w.bits.confetti(s0, by() + 9, -7, 22, 130); g.fx(c.p, { m: 'CHAMPION!', sub: 'And only a little chewed', f: '#ffc61a', v: [80, 40, 80, 40, 240], s: 'win', ms: 3000 }); g.up(c.p, { label: 'HOORAY!', sub: 'Best friend of the dog', note: 'You are between her ears', tone: '#c98a10' }); for (const f of others) g.up(f.p, { label: 'WOOF!', sub: 'So close', note: 'Give the dog a biscuit', tone: '#c8641e' });
      plate.visible = true; for (const f of others) if (f.st === 'watch') f.u.mood = 'cheer'; g.later(0.45, () => { lastSay = -9; talk('dog.burp', c.p, 0); }); w.look(shot(49.6, by() + 2.5, 18.5), 0.7); for (let i = 1; i < 4; i++) g.later(i * 0.7, () => { w.bits.confetti(s0 + r.range(-5, 5), by() + 9, -7, 18, 90); g.play('pop'); u.punch(0.3); });
      const col = new THREE.Color(); g.during(dt => { const t = g.now, y = by(); u.x = s0; u.y = y; u.z = 0.3; hat.position.set(s0, y + u.tall * 0.89 + Math.abs(Math.sin(t * 6.4)) * 0.2, 0.45); hat.rotation.z = Math.sin(t * 6) * 0.08; hat.scale.setScalar(SC * 0.95); plate.position.set(s0 + 0.4, y + 4.9, -3.4); nest.position.y = y - 0.55; for (let i = 0; i < 34; i++) dots.setColorAt(i, col.set((i + Math.floor(t * 4)) % 3 ? '#ffd766' : '#ffffff')); dots.instanceColor!.needsUpdate = true; pose.jaw = 0.28 + Math.sin(t * 11) * 0.06; pose.lid = 0.18; pose.ex = s0; pose.ey = y + 2; pose.tx += Math.cos(t * 9) * 9 * dt; });
      await g.wait(2.7);
      // ---- the result
      const rest = others.map(f => [f.p]), away = rs.filter(f => f !== c && !others.includes(f)).map(f => [f.p]), bad = rs.filter(f => f !== c && (g.cast.includes(f.p)) && f.how > 0).sort((a, b) => b.how - a.how)[0] ?? rs.filter(f => f !== c && g.cast.includes(f.p)).sort((a, b) => a.s - b.s)[0];
      const why = c.flights === 0 ? r.pick(['Never once let go. Swallowed anyway', 'Held on to every single hair', 'Swallowed whole, returned as champion']) : r.pick([`Flew off ${times(c.flights)} and still got the biscuit`, `Fired into the sky ${times(c.flights)}, then swallowed`, 'Eaten by a dog and better for it']);
      g.finish({ order: [[c.p], ...rest, ...away], best: why, worst: bad ? { p: bad.p, why: bad.why || 'Admired the view from the tail end' } : undefined, marks: { of: new Map(rs.filter(f => f.metres > 0).map(f => [f.p, f.metres])), say: q => `${Math.round(q)} metres through the air` } });
    }
   
  },
};
export default round;
