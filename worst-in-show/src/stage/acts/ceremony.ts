import * as THREE from 'three';
import type { Lines } from '../../content/lines';
import { dressed } from '../../shared/body';
import { inkBox, type Doodle } from '../../shared/doodle';
import { inkOn, type Pad } from '../../shared/proto';
import { NEAR } from '../../shared/near';
import { clamp, lerp, smooth } from '../../shared/rng';
import type { Game } from '../game';
import type { Player } from '../players';
import { h } from '../ui/hud';
import { makeCutout } from '../world/cutout';
import { FONT, letter, paint, poster, slab, TINT } from '../world/kit';
import type { Mood, Puppet } from '../world/puppet';
import { dateInWords, placeWords, shareOut, type Award } from './_ceremony_awards';
import { buildHall, GOLD, GOOSE, HATCH, HIGH, medal, PURPLE, sign, SKY } from './_ceremony_set';

/**
 * The end of the evening: silly prizes out of a trapdoor, the podium, the other top prize (exactly as big),
 * and one photograph with everybody in it that people can keep.
 */
export const ceremonyLines: Lines = {
  'end.open': [{ w: 'R', t: 'Ladies and gentlemen. The prizes.' }, { w: 'R', t: 'Please remain calm. There are trophies.' }, { w: 'D', t: 'Prizes, Reginald! I already cried in the car.' }],
  'end.award': [{ w: 'R', t: 'And the prize for effort goes to {p}.' }, { w: 'R', t: 'A unanimous decision: {p}!' }, { w: 'R', t: 'Nobody else even entered. {p}!' }, { w: 'R', t: 'Please be upstanding for {p}.' }, { w: 'R', t: 'The judges wept. Well done, {p}.' }, { w: 'R', t: 'By a margin of one biscuit: {p}!' }],
  'end.third': [{ w: 'R', t: 'In third place: {p}!' }, { w: 'R', t: 'Third, and proud of it: {p}!' }],
  'end.second': [{ w: 'R', t: 'In second place: {p}!' }, { w: 'R', t: 'So very close. {p}!' }],
  'end.hush': [{ w: 'R', t: 'And now, the winner. Let me find my glasses.' }, { w: 'D', t: 'I cannot look. I am looking.' }, { w: 'R', t: 'Silence, please. This is history.' }],
  'end.win': [{ w: 'R', t: 'Best in Show, for the whole evening: {p}!' }, { w: 'R', t: 'Your champion: {p}!' }, { w: 'R', t: 'Bow down. It is {p}!' }],
  'end.equal': [{ w: 'R', t: 'Sit down. There is another top prize.' }, { w: 'R', t: 'One more trophy. It is exactly as big.' }, { w: 'D', t: 'Wait! The other top prize! The good one!' }],
  'end.worst': [{ w: 'R', t: 'Worst in Show, for the whole evening: {p}!' }, { w: 'R', t: 'Nobody has ever failed so beautifully. {p}!' }, { w: 'R', t: 'A disaster from start to finish. Bravo, {p}!' }],
  'end.goose': [{ w: 'D', t: 'Is that a goose? That is a goose.' }, { w: 'R', t: 'The goose is fully qualified.' }, { w: 'D', t: 'The goose has the rosette! Stay calm!' }],
  'end.photo': [{ w: 'D', t: 'Family photo! Everybody squeeze in!' }, { w: 'D', t: 'Photo time! Tummies in! Tentacles in!' }],
  'end.three': [{ w: 'D', t: 'Three!' }], 'end.two': [{ w: 'D', t: 'Two!' }],
  'end.one': [{ w: 'D', t: 'One! Say trousers!' }, { w: 'D', t: 'One! Say gravy!' }],
  'end.bye': [{ w: 'R', t: 'It is on your phones. Treasure it.' }, { w: 'R', t: 'The standard was appalling. Same time next year.' }, { w: 'D', t: 'Check your phones! Everybody won something!' }],
};

const POSES: Mood[] = ['cheer', 'dance', 'flail', 'dizzy', 'brace', 'air', 'sad', 'float', 'sit'];
const RIBBON = ['#d8392f', '#2563d9', '#23994a', '#d31b8f', '#0f8b8b', '#c65a12'];

/** Break text into lines that fit, and shrink it until there are few enough of them. */
function block(c: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, size: number, rows: number, o: { font?: string; colour?: string; weight?: number; lead?: number } = {}): number {
  let s = size, out: string[] = [];
  for (;; s *= 0.93) { c.font = `${o.weight ?? 800} ${s}px ${o.font ?? FONT.hand}`; out = ['']; for (const q of text.split(' ')) { const t = out[out.length - 1]!; if (t && c.measureText(t + ' ' + q).width > maxW) out.push(q); else out[out.length - 1] = t ? t + ' ' + q : q; } if (out.length === 2) { const ws = text.split(' '); let b = 1e9; for (let i = 1; i < ws.length; i++) { const l = [ws.slice(0, i).join(' '), ws.slice(i).join(' ')], m = Math.max(...l.map(v => c.measureText(v).width)); if (m < b) { b = m; out = l; } } } if ((out.length <= rows && out.every(l => c.measureText(l).width <= maxW)) || s < 16) break; }
  const lead = s * (o.lead ?? 1.05); c.fillStyle = o.colour ?? TINT.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; out.forEach((l, i) => c.fillText(l, x, y + (i - (out.length - 1) / 2) * lead)); return out.length * lead;
}

/** The photograph on its paper: picture, title, date in words, and the names of the two champions. */
function develop(shot: HTMLCanvasElement, best: string, worst: string, blind: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas'), W = (c.width = 1280), H = (c.height = 960), q = c.getContext('2d')!, m = 38, pw = W - m * 2, ph = Math.round((pw * 9) / 16);
  q.fillStyle = '#fffaf0'; q.fillRect(0, 0, W, H);
  const a = shot.width / shot.height, k = 16 / 9, sw = a > k ? shot.height * k : shot.width, sh = a > k ? shot.height : shot.width / k;
  if (!blind) q.drawImage(shot, (shot.width - sw) / 2, (shot.height - sh) / 2, sw, sh, m, m, pw, ph);
  const v = q.createRadialGradient(W / 2, m + ph / 2, ph * 0.55, W / 2, m + ph / 2, pw * 0.62); v.addColorStop(0, 'rgba(60,25,10,0)'); v.addColorStop(1, 'rgba(60,25,10,.28)'); q.fillStyle = v; q.fillRect(m, m, pw, ph);
  q.strokeStyle = 'rgba(29,26,38,.85)'; q.lineWidth = 5; q.strokeRect(m, m, pw, ph);
  const y = m + ph; letter(q, 'Worst in Show', W / 2, y + 62, 620, 92, { font: FONT.show, weight: 400 }); letter(q, dateInWords(), W / 2, y + 128, W - 160, 33, { colour: '#6b5a45', weight: 700 });
  for (const [x, col, t, who] of [[W * 0.27, '#c98a10', 'Best in Show', best], [W * 0.73, PURPLE, 'Worst in Show', worst]] as const) { q.font = `800 32px ${FONT.hand}`; const full = `${t}: ${who}`; letter(q, full, x, y + 176, 540, 36, { colour: col }); }
  for (const [x, col] of [[W * 0.13, GOLD], [W * 0.87, PURPLE]] as const) { q.save(); q.translate(x, y + 66); for (const [R, f] of [[46, col], [35, '#fffaf0'], [27, col]] as const) { q.fillStyle = f; q.beginPath(); for (let i = 0; i < 36; i++) { const r = i % 2 ? R : R * 0.88, an = (i / 36) * Math.PI * 2; q.lineTo(Math.cos(an) * r, Math.sin(an) * r); } q.fill(); } letter(q, '1', 0, 3, 40, 36, { colour: '#fff', font: FONT.show, weight: 400 }); q.restore(); }
  return c;
}
/** As a small file: under a quarter of a megabyte whatever is in it. */
function squeeze(c: HTMLCanvasElement): string { let q = 0.8, s = c.toDataURL('image/jpeg', q); while (s.length > 330_000 && q > 0.35) { q -= 0.1; s = c.toDataURL('image/jpeg', q); } return s; }

/** `all` are the people who can win something (no house contestants), `wreck` is whoever deserves to be Worst in Show for the evening. */
/** `reveal` runs at the moment the TV shows who has won, so that no phone can say it first. */
export async function ceremony(g: Game, all: Player[] = [...g.all], wreck: Player = all[0]!, reveal: () => void = () => {}): Promise<void> {
  const w = g.world, n = all.length; if (!n) return;
  g.players = all;
  const order = [...all].sort((a, b) => b.score - a.score || a.slot - b.slot), win = order[0]!, place = (p: Player) => order.findIndex(q => q.score === p.score) + 1;
  const both = wreck === win;
  /** why they won, in one line. A close finish is the best story of the evening, and it has to be told */
  const margin = () => { const q = order[1], by = q ? win.score - q.score : 0, pts = win.score.toLocaleString('en-GB'); return !q || !win.score ? 'Best in Show, the whole evening' : by <= 0 ? `${pts} points, exactly like ${q.name}. The judges tossed a sausage` : by <= win.score * 0.12 ? `${pts} points. ${q.name} missed it by ${by.toLocaleString('en-GB')}!` : `${pts} points, ${by.toLocaleString('en-GB')} more than ${q.name}`; };
  const awards = shareOut(order, g.rng, g.memo('awards', () => ({} as Record<string, string[]>))), date = dateInWords();
  // the quiet ones first: whoever has been on screen least, and nobody who is about to get a top prize unless we are very few
  // whoever came last is always among them: that is the saddest seat in the house, and it gets a rosette
  const tail = order[order.length - 1]!, fame = new Map(all.map(p => [p, p.spot + p.prizes.length * 2 + (p === win || p === wreck ? 100 : p === tail ? -50 : order.indexOf(p) < 3 ? 6 : 0) + g.rng.next() * 0.5]));
  const stars = [...all].sort((a, b) => fame.get(a)! - fame.get(b)!).slice(0, Math.min(n, n <= 16 ? 3 : 4));

  // ---------------------------------------------------------------- phones
  let sent = false, photo: string | undefined;
  const keepsake = (p: Player): Pad => { const a = awards.get(p)!; return { k: 'custom', kind: 'keepsake', name: p.name, c: p.c, d: p.look ?? p.d, place: placeWords(place(p), n), title: a.title, why: a.why, date, top: p === win && both ? 'Best and Worst in Show' : p === win ? 'Best in Show' : p === wreck ? 'Worst in Show' : undefined, photo }; };
  /** Everybody's certificate. All pads get the same number, so that the photo can go out to every phone in one single message. */
  const deliver = () => { if (sent) return; sent = true; g.pads(p => keepsake(p), all); };
  const post = (url: string) => { photo = url; if (sent) g.share({ photo }, all); };

  let over = false, frozen = false;
  /** background motion that ends with the ceremony */
  const live = (fn: (dt: number, t: number) => boolean | void) => g.during((dt, t) => over || (frozen ? false : fn(dt, t)));
  const quiet = (q: Promise<unknown>) => { q.catch(() => {}); };

  try {
    // ================================================================ behind the curtain
    await g.hud.close(); w.strike(); g.hud.clear(); w.crew.update(0.016); g.sound.hurry(1); g.sound.dip(1, 0.2); g.sound.music('awards');
    g.hud.title('Prize Giving', '', 'The moment everybody came for'); g.play('stamp'); g.rest('The prizes!', all, 'Look at the TV');
    const t0 = g.now, hall = buildHall(g, n), { reginald, dot } = hall; quiet(g.say('end.open', { now: true }));
    const bare = (p: Player): Doodle | null => (p.d ? dressed(p.d, { plasters: p.wear.plasters, crown: false }) : null);
    const home = new Map<Player, { x: number; y: number; z: number }>(), big = n > 20 ? 0.92 : 1;
    // nobody wears a crown yet: that would give the game away
    all.forEach((p, i) => { const s = hall.seats[i % hall.seats.length]!, u = w.puppet(p, bare(p)); home.set(p, { ...s, z: s.z + Math.floor(i / hall.seats.length) * 0.6 }); u.scale = big; u.place(s.x, s.y, home.get(p)!.z); u.mood = 'idle'; u.face = s.x < 0 ? 1 : -1; });
    const U = (p: Player) => w.puppetOf(p)!;

    // ---------------------------------------------------------------- stagehands
    const job = new Map<Puppet, number>();
    /** Send a puppet through the air (or across the floor when h is small). A later order replaces an earlier one. */
    const leap = (u: Puppet, to: { x: number; y: number; z: number }, T: number, hi: number, o: { mood?: Mood; rest?: Mood; spin?: number; scale?: number; face?: number; quiet?: boolean } = {}): Promise<void> => {
      const a = { x: u.x, y: u.y, z: u.z, s: u.scale }, my = (job.get(u) ?? 0) + 1; job.set(u, my); u.mood = o.mood ?? 'flail'; if (Math.abs(to.x - a.x) > 0.3) u.face = to.x > a.x ? 1 : -1;
      return g.loop((_, t) => {
        if (job.get(u) !== my) return true; const k = clamp(t / T), py = u.y; u.x = lerp(a.x, to.x, k); u.z = lerp(a.z, to.z, k); u.y = lerp(a.y, to.y, k) + Math.sin(k * Math.PI) * hi * (o.mood === 'run' ? Math.abs(Math.sin(k * 9)) : 1); u.vx = (to.x - a.x) / T; u.vz = (to.z - a.z) / T; u.vy = (u.y - py) * 30; u.spin = (o.spin ?? 0) * k * Math.PI * 2; if (o.scale) u.scale = lerp(a.s, o.scale, k);
        if (k < 1) return false; u.spin = 0; u.vx = u.vy = u.vz = 0; u.mood = o.rest ?? 'cheer'; if (o.face) u.face = o.face; u.punch(-0.3); if (!o.quiet) { w.bits.burst('puff', u.x, u.y + 0.15, u.z + 0.3, 6); g.play('land', { vol: 0.5, pan: u.x / 12 }); } return true;
      });
    };
    const drop = (o: { position: THREE.Vector3; rotation: THREE.Euler }, y: number, T = 0.7) => { const y0 = o.position.y; return g.loop((_, t) => { const k = clamp(t / T), b = k < 0.62 ? (k / 0.62) ** 2 : 1 - Math.sin(((k - 0.62) / 0.38) * Math.PI) * 0.07; o.position.y = lerp(y0, y, b); if (k >= 1) { o.rotation.z = 0; return true; } o.rotation.z = Math.sin(t * 14) * 0.1 * k; return false; }); };
    const cheerAll = (secs = 2.4) => { for (const p of all) if (home.has(p) && Math.abs(U(p).y - home.get(p)!.y) < 0.2) U(p).mood = 'cheer'; for (const u of hall.extras) u.mood = 'cheer'; g.later(secs, () => { if (frozen || over) return; for (const u of hall.extras) u.mood = 'sit'; for (const p of all) if (home.has(p) && U(p).mood === 'cheer' && Math.abs(U(p).y - home.get(p)!.y) < 0.2) U(p).mood = 'idle'; }); };
    const pins: { o: THREE.Object3D; at: () => [number, number, number]; }[] = []; w.every(() => { for (const q of pins) q.o.position.set(...q.at()); });
    const pin = (p: Player, hex: string, word = '') => { const o = medal(hex, word), u = U(p); w.set.add(o); pins.push({ o, at: () => { o.visible = w.puppetOf(p)!.visible; const v = w.puppetOf(p) ?? u; o.scale.setScalar(v.scale * 0.82); return [v.x + v.w * 0.24 * v.scale, v.y + v.tall * 0.5, v.z + 0.16]; } }); };

    // ---------------------------------------------------------------- the audience may throw things
    const star = { x: 0, z: 3 }, air: { o: THREE.Object3D; a: THREE.Vector3; b: THREE.Vector3; t: number; T: number; hi: number; tom: boolean }[] = [], fallen: THREE.Object3D[] = [], last = new Map<Player, number>(); let lastTom = -9;
    const headG = new THREE.IcosahedronGeometry(0.19, 0), stemG = new THREE.CylinderGeometry(0.03, 0.03, 0.8, 5), tomG = new THREE.SphereGeometry(0.24, 12, 9); headG.translate(0, 0.42, 0);
    const rose = () => { const o = new THREE.Group(), a = new THREE.Mesh(headG, paint('#e5342b')), b = new THREE.Mesh(stemG, paint('#2f8f4a')); a.castShadow = b.castShadow = true; o.add(a, b); return o; };
    const tomato = () => { const o = new THREE.Mesh(tomG, paint('#ff4a34', 0.5)); o.castShadow = true; return o; };
    g.onInput = (p, i) => {
      if (p.pad?.k === 'throw' && (i.w === 'rose' || i.w === 'tomato')) {
        if (air.length > 26 || g.now - (last.get(p) ?? -9) < 0.35) return; last.set(p, g.now); const tom = i.w === 'tomato'; if (tom) { if (g.now - lastTom < 0.4) return; lastTom = g.now; }
        const x = typeof i.x === 'number' && Number.isFinite(i.x) ? clamp(i.x, -1, 1) : 0, o = tom ? tomato() : rose(), a = new THREE.Vector3((tom ? reginald.x : star.x) + ((p.slot * 37) % 7) - 3, -0.5, 12);
        // a tomato always finds Sir Reginald. Nobody has ever been able to explain it
        const b = tom ? new THREE.Vector3(reginald.x + g.rng.range(-0.5, 0.5), reginald.y + g.rng.range(1.2, 2.7), reginald.z + 0.3) : new THREE.Vector3(star.x + x * 3 + g.rng.range(-1.6, 1.6), 0.1, star.z + g.rng.range(0.6, 2.2));
        o.position.copy(a); w.set.add(o); air.push({ o, a, b, t: 0, T: g.rng.range(0.7, 0.95), hi: g.rng.range(2.4, 4), tom }); g.play('whoosh', { vol: 0.14, rate: 1.5 });
      } else if (p.pad?.k === 'btn' && !frozen && (i.n || i.v === 1)) { const u = w.puppetOf(p); if (!u) return; /* a house creature that still holds a button of the final */ const k = POSES.indexOf(u.mood); u.mood = POSES[(k + 1 + (g.rng.chance(0.3) ? 1 : 0)) % POSES.length]!; u.punch(0.22); if (g.rng.chance(0.3)) u.face *= -1; g.play('squeak', { vol: 0.16, rate: 0.8 + (p.slot % 7) * 0.1 }); p.taps = 0; }
    };
    live(dt => {
      for (const q of [...air]) {
        q.t += dt; const k = clamp(q.t / q.T); q.o.position.lerpVectors(q.a, q.b, k); q.o.position.y += Math.sin(k * Math.PI) * q.hi; q.o.rotation.z += dt * 7; q.o.rotation.x += dt * 4; if (k < 1) continue; air.splice(air.indexOf(q), 1);
        if (q.tom) { q.o.removeFromParent(); w.bits.burst('splat', q.b.x, q.b.y, q.b.z + 0.5, 3, { colours: ['#ff4a34', '#d8261b'], speed: 1.2, life: 0.6, size: 0.5, gravity: 5 }); w.bits.burst('drop', q.b.x, q.b.y, q.b.z + 0.5, 6, { colours: ['#ff4a34'], speed: 3 }); reginald.punch(-0.2); reginald.jolt(g.rng.range(-0.25, 0.25)); g.play('splat', { vol: 0.35, pan: -0.5 }); }
        else { q.o.rotation.set(Math.PI / 2, 0, g.rng.range(-2, 2)); fallen.push(q.o); if (fallen.length > 24) fallen.shift()!.removeFromParent(); }
      }
    });
    g.botPlay = (p, dt, send) => { const b = p.bot!; if (p.pad?.k !== 'btn') return false; if (b.plan !== p.padId) { b.plan = p.padId; b.t = g.rng.range(1.6, 3); } b.t -= dt; if (b.t <= 0) { b.t = g.rng.range(0.7, 2); send({ n: 1, t: g.ms }); } return true; };

    // ---------------------------------------------------------------- the trapdoor
    let lid = 0, wantLid = 0; live(dt => { lid += clamp(wantLid - lid, -dt * 7, dt * 9); hall.flaps.forEach((f, i) => { f.rotation.z = (i ? 1 : -1) * lid * -1.75; }); });
    const face = (back: boolean, p: Player, a: Award, col: string) => hall.face(back, (c, W, H) => {
      c.fillStyle = '#fffaf0'; c.fillRect(0, 0, W, H); c.strokeStyle = col; c.lineWidth = 16; c.strokeRect(24, 24, W - 48, H - 48); c.lineWidth = 4; c.strokeRect(44, 44, W - 88, H - 88);
      block(c, a.title, W / 2, H * 0.3, W * 0.88, 196, 2, { font: FONT.show, weight: 400, lead: 0.98, colour: col }); block(c, a.why, W / 2, H * 0.62, W * 0.84, 82, 2, { weight: 700, lead: 1.1 });
      c.font = `800 104px ${FONT.hand}`; const tw = Math.min(W * 0.72, c.measureText(p.name).width) + 130; c.fillStyle = p.c; c.beginPath(); c.moveTo(W / 2 - tw / 2, H * 0.755); c.lineTo(W / 2 + tw / 2, H * 0.755); c.lineTo(W / 2 + tw / 2 - 34, H * 0.84); c.lineTo(W / 2 + tw / 2, H * 0.925); c.lineTo(W / 2 - tw / 2, H * 0.925); c.lineTo(W / 2 - tw / 2 + 34, H * 0.84); c.fill();
      letter(c, p.name, W / 2, H * 0.846, W * 0.7, 100, { colour: inkOn(p.c) });
    });
    hall.face(false, (c, W, H) => { c.fillStyle = TINT.red; c.fillRect(0, 0, W, H); c.strokeStyle = GOLD; c.lineWidth = 18; c.strokeRect(34, 34, W - 68, H - 68); block(c, 'Special Prizes', W / 2, H * 0.42, W * 0.84, 230, 1, { font: FONT.show, weight: 400, colour: '#fffaf0' }); block(c, 'For very particular achievements', W / 2, H * 0.68, W * 0.8, 76, 1, { colour: '#ffdf94', weight: 700 }); });

    // ================================================================ curtain up
    w.look({ x: 0, y: 5.6, z: 25, lx: 0, ly: 4.6, lz: 0, fov: 34 }, 0);
    await g.wait(Math.max(0.2, 2 - (g.now - t0))); await g.hud.open(); g.play('cheer', { vol: 0.7 }); cheerAll(2);
    g.pads({ k: 'throw', ask: 'Throw something!', things: ['rose', 'tomato'], note: 'Roses for the winners. Tomatoes for Sir Reginald.' }, all);
    quiet(drop(hall.board, 0.75, 1)); g.play('slide'); w.look({ x: -0.9, y: 3.7, z: 20, lx: -0.9, ly: 3.4, lz: 2, fov: 32 }, 1.3); star.x = HATCH.x; star.z = HATCH.z; await g.wait(1.1);

    // ================================================================ silly prizes
    let turns = 0;
    for (const [i, p] of stars.entries()) {
      const a = awards.get(p)!, u = U(p), col = RIBBON[i % RIBBON.length]!; face(i % 2 === 0, p, a, col);
      g.play('rattle'); g.play('roll', { vol: 0.5 }); await g.loop((_, t) => { hall.flaps.forEach((f, k) => { f.position.y = 0.035 + Math.abs(Math.sin(t * 44 + k)) * 0.09; }); return t > 0.26; }); for (const f of hall.flaps) f.position.y = 0.035;
      wantLid = 1; job.set(u, (job.get(u) ?? 0) + 1); u.scale = 2; u.place(HATCH.x, -4.6, HATCH.z); u.spin = 0; u.face = 1; g.play('boing'); w.bits.burst('puff', HATCH.x, 0.2, HATCH.z, 12, { speed: 3 }); g.later(0.42, () => { wantLid = 0; });
      quiet(leap(u, { x: HATCH.x, y: 0, z: HATCH.z }, 0.72, 4.4, { spin: i % 2 ? 1 : 0, rest: 'cheer' }));
      const from = turns * Math.PI; turns++; await g.loop((_, t) => { const k = clamp((t - 0.22) / 0.5), b = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; hall.board.rotation.y = from + Math.PI * b; return k >= 1; });
      hall.board.rotation.y = turns * Math.PI; g.play('stamp'); w.shake(0.15); pin(p, col); p.spot++; w.bits.burst('star', u.x, 2.6, u.z + 0.4, 16, { speed: 6 }); g.sound.ladder(i + 2); g.play('clap', { vol: 0.8 }); cheerAll(1.6);
      g.fx(p, { f: col, m: 'YOU!', sub: a.title, s: 'win', v: [60, 40, 60, 40, 140], ms: 2400 });
      const t1 = g.now; await g.say('end.award', { p, now: true }); u.mood = i % 2 ? 'dance' : 'idle'; await g.wait(Math.max(0.15, 2.1 - (g.now - t1)));
      // thank you, that will be all
      wantLid = 1; g.play('creak', { vol: 0.6 }); u.mood = 'flail'; g.play('slide', { rate: 1.3 }); let v = 0; const y0 = u.y; job.set(u, (job.get(u) ?? 0) + 1);
      await g.loop((dt, t) => { if (t > 0.14) { v -= 36 * dt; u.y += v * dt; } else u.y = y0; u.vy = v; u.spin = Math.max(0, t - 0.14) * 1.4; return u.y < -4.8; });
      const hm = home.get(p)!; u.spin = 0; u.vy = 0; u.scale = big; u.place(hm.x, hm.y, hm.z); u.mood = 'cheer'; u.face = hm.x < 0 ? 1 : -1; wantLid = 0;
    }

    // ================================================================ the podium
    g.play('whoosh'); { const y0 = hall.board.position.y; quiet(g.loop((_, t) => { hall.board.position.y = y0 + 34 * t * t; if (t < 0.75) return false; hall.board.visible = false; return true; })); }
    star.x = 0; star.z = 1.6; w.look({ x: 0, y: 4.5, z: 18.5, lx: 0, ly: 3.9, lz: 0, fov: 34 }, 1.1);
    const second = order[1], third = order[2], sc = 1.32, up = new Map<Player, { x: number; y: number }>();
    const arrive = async (p: Player | undefined, x: number, y: number, key: string, tier: 1 | 2) => {
      if (!p) return; const u = U(p); home.delete(p); up.set(p, { x, y }); u.scale = sc; u.place(x, 13, 0); u.mood = 'flail'; g.play('whoosh'); const line = g.say(key, { p, now: true }); quiet(line); let v = -9;
      await g.loop(dt => { v -= 30 * dt; u.y += v * dt; u.vy = v; return u.y <= y; }); u.y = y; u.vy = 0; u.mood = 'cheer'; u.punch(-0.5); g.hit(u, tier, p.c); g.play('land'); g.play('clap'); w.tag(u, p.name, { c: p.c, size: 1.3 }); g.fx(p, { f: tier === 1 ? '#c07a45' : '#8fa3b3', m: tier === 1 ? 'THIRD!' : 'SECOND!', s: 'win', v: [80, 40, 80], ms: 1800 }); cheerAll(1.3); await line; await g.wait(0.2);
    };
    await g.wait(0.5); await arrive(third, 3, HIGH[2], 'end.third', 1); await arrive(second, -3, HIGH[1], 'end.second', 2);

    // ---- lights out
    hall.playing = false; g.play('thud'); w.light('night', { sky: '#120d24', spread: 15 }); let locked = 0; for (const s of hall.spots) s.visible = true;
    live((_, t) => { hall.spots.forEach((s, i) => { const lx = locked ? 0 : Math.sin(t * (1.5 + i * 0.4) + i * 2) * 8, ly = locked ? HIGH[0] : 1.5 + Math.cos(t * 1.9 + i) * 1.5; s.lookAt(lx, ly, 0); s.rotateX(-Math.PI / 2); }); return !hall.spots[0]!.visible; });
    for (const p of all) if (home.has(p)) U(p).mood = 'brace'; for (const u of hall.extras) u.mood = 'brace';
    w.look({ z: 15.5, ly: 4.2 }, 3.6); await g.say('end.hush', { now: true });
    // one member of the band has lost his place in the music
    g.later(0.75, () => { const u = hall.band[1]!; u.punch(0.5); g.play('horn', { rate: 0.55, vol: 0.9 }); w.bits.burst('note', 9.4, 3.6, 0.8, 1, { colours: ['#ffffff'], speed: 0.6, up: 2, gravity: 0.6, life: 1.6, size: 0.7 }); reginald.face = 1; dot.face = 1; });
    await g.hush(1.8);

    // ---- and out of the sky
    const wu = U(win), gold = hall.trolley, beam = hall.spots.map(s => s.material as THREE.MeshBasicMaterial); home.delete(win); up.set(win, { x: 0, y: HIGH[0] }); locked = 1; wu.scale = 1.45; wu.place(0, 21, 0); wu.mood = 'flail'; g.play('whistle', { rate: 0.7, vol: 0.5 }); g.play('gasp');
    { const sh = new THREE.Mesh(new THREE.CircleGeometry(1.1, 28), new THREE.MeshBasicMaterial({ color: '#1d1a26', transparent: true, opacity: 0.4 })); sh.rotation.x = -Math.PI / 2; w.add(sh, 0, HIGH[0] + 0.02, 0); let v = -6; await g.loop(dt => { const near = wu.y < HIGH[0] + 3 && wu.y > HIGH[0] + 0.7, q = near ? dt * 0.13 : dt; v -= 26 * q; wu.y += v * q; wu.vy = v; wu.spin += q * 5; sh.scale.setScalar(clamp(1.2 - (wu.y - HIGH[0]) / 18, 0.05, 1)); return wu.y <= HIGH[0]; }); sh.removeFromParent(); }
    wu.y = HIGH[0]; wu.vy = 0; wu.spin = 0; wu.mood = 'cheer'; wu.punch(-0.8); w.light('day', { sky: SKY, spread: 15 }); hall.playing = true; live(dt => { for (const b of beam) b.opacity = Math.max(0, b.opacity - dt * 0.12); if (beam[0]!.opacity > 0) return false; for (const s of hall.spots) s.visible = false; return true; }); g.hit(wu, 3, win.c); w.punch(1.4); w.bits.confetti(0, 11, 2, 18, 220); g.play('bang'); g.play('fanfare', { delay: 0.1 }); g.play('cheer'); g.play('win', { delay: 0.2 });
    g.fx(win, { f: GOLD, m: 'CHAMPION', sub: 'Best in Show', s: 'win', v: [100, 50, 100, 50, 300], ms: 4000 }); g.hud.prompt(win.name, margin()); reveal();
    // everybody else feels it too
    for (const [p, s] of up) if (p !== win) quiet(leap(U(p), { x: s.x, y: s.y, z: 0 }, 0.6, 1.5)); for (const u of [reginald, dot, ...hall.band]) quiet(leap(u, { x: u.x, y: u.y, z: u.z }, 0.5, 0.9, { rest: 'cheer', quiet: true, face: u === reginald || u === dot ? 1 : -1 })); cheerAll(5);
    g.later(0.5, () => { for (const o of [hall.goldRosette]) { o.visible = true; o.position.set(0, 15, -0.95); quiet(drop(o, HIGH[0] + 2.35)); } g.play('whoosh'); });
    const ib = win.d ? inkBox(win.d) : null; let topX = 0; if (win.d && ib) { let best = 1e9; for (const s of win.d.s) if (s.c !== 11) for (let i = 0; i < s.p.length; i += 2) if (s.p[i + 1]! < best) { best = s.p[i + 1]!; topX = (s.p[i]! - ib.x) / ib.w - 0.5; } }
    g.later(1.25, () => { const c = hall.crown; wu.mood = 'idle'; c.visible = true; c.position.set(wu.x + topX * wu.w * wu.scale * 0.85, 13, 0.1); wu.face = 1; quiet(g.loop((_, t) => { c.position.y = 13 - 16 * t * t; c.rotation.y = t * 9; if (c.position.y > wu.y + wu.tall - 0.1) return false; c.visible = false; if (win.d) wu.redraw(makeCutout(dressed(win.d, { plasters: win.wear.plasters, crown: true }))); wu.punch(-0.6); wu.mood = 'cheer'; g.play('ding'); w.bits.burst('spark', c.position.x, c.position.y, 0.5, 22, { colours: [GOLD, '#ffffff'], speed: 6 }); return true; })); });
    { const t1 = g.now; await g.wait(0.35); await g.say('end.win', { p: win, now: true }); await g.wait(Math.max(0.5, 2.9 - (g.now - t1))); }

    // ================================================================ the other top prize, equal in every way
    g.hud.prompt(null); if (second) w.untag(U(second)); if (third) w.untag(U(third)); hall.playing = false; g.play('squeak', { rate: 0.5 }); w.look({ x: 0, y: 5, z: 19.4, lx: both ? 0 : 0.2, ly: 4.7, lz: 0, fov: 34 }, 1.2);
    const speech = g.say('end.equal', { now: true }); quiet(speech); await g.wait(0.9);
    let px = 0;
    if (!both) {
      // budge up
      g.play('creak'); const riders = [...up].filter(([p]) => p !== wreck); for (const [p] of riders) { job.set(U(p), (job.get(U(p)) ?? 0) + 1); U(p).mood = 'dizzy'; } g.during((_, t) => { const k = smooth(t / 0.9), dx = k * 3; gold.position.x = dx; hall.goldRosette.position.x = dx; for (const [p, s] of riders) { U(p).x = s.x + dx; U(p).y = s.y; } return k >= 1; });
      hall.purple.visible = true; px = -3; g.play('rattle', { delay: 0.3 }); await g.loop((_, t) => { const k = clamp((t - 0.3) / 1); hall.purple.position.y = lerp(-3.4, 0, k) + (k > 0 && k < 1 ? Math.sin(t * 60) * 0.03 : 0); if (k > 0) w.shake(0.012); return k >= 1; }); g.play('thud'); w.shake(0.25); for (const [p] of riders) { up.get(p)!.x += 3; U(p).mood = 'idle'; } wu.mood = 'idle';
      if (up.has(wreck)) { const s = up.get(wreck)!, note = sign('Back soon', 1.7, 0.7); note.rotation.z = 0.06; gold.add(note); note.position.set(s.x, s.y, 0.2); up.delete(wreck); }
    }
    await speech;
    const xu = U(wreck); home.delete(wreck); up.set(wreck, { x: px, y: HIGH[0] }); g.play('roll', { vol: 0.7 });
    if (!both) { xu.visible = true; g.play('whoosh'); quiet(leap(xu, { x: px, y: HIGH[0], z: 0 }, 0.95, 4.6, { spin: 2, scale: 1.45, rest: 'dizzy', face: 1 })); }
    // delivered by air
    const goose = w.extra(GOOSE, '#ff8a1f', 320), pr = hall.purpleRosette, gx = both ? 2.7 : px, gy = HIGH[0] + 2.35; goose.scale = 1.25; goose.place(17, 8.4, -1.3); goose.mood = 'flail'; goose.face = -1; pr.visible = true; const string = slab(0.06, 1, 0.06, TINT.ink, { raw: true }); w.set.add(string);
    g.play('horn', { rate: 1.7, vol: 0.6 }); g.later(0.8, () => g.play('horn', { rate: 1.5, vol: 0.7 })); g.later(1.1, () => { quiet(g.say('end.goose')); }); let honk = 0;
    await g.loop((dt, t) => {
      const k = clamp(t / 2.4), x = lerp(17, gx, smooth(k)), sag = Math.sin(clamp((k - 0.25) / 0.55) * Math.PI); goose.x = x; goose.vx = -7; goose.y = lerp(7.8, gy + 1.85, k) - sag * 1.5 + Math.sin(t * 11) * 0.24; goose.vy = Math.cos(t * 11) * 3; goose.spin = 0.16 + Math.sin(t * 9) * 0.1;
      pr.position.set(x - Math.sin(t * 3) * 0.35, goose.y - 1.85, -1.05); pr.rotation.z = Math.sin(t * 3.2) * 0.22; string.position.set((x + pr.position.x) / 2, pr.position.y + 1.2, -1.1); string.scale.y = Math.max(0.1, goose.y + 0.4 - pr.position.y - 1.2);
      honk += dt; if (honk > 0.16) { honk = 0; w.bits.burst('feather', x, goose.y + 1, -0.6, 2, { colours: ['#ffffff', '#f4efe2'], speed: 2, up: 1.5, life: 1.8, gravity: 1.6, size: 0.4 }); } return k >= 1;
    });
    string.removeFromParent(); { const y0 = pr.position.y; g.during((_, t) => { const k = clamp(t / 0.2); pr.position.y = lerp(y0, gy, k * k); pr.rotation.z = Math.sin(t * 16) * 0.14 * (1 - k); return k >= 1; }); }
    // exactly the same amount of glory
    hall.playing = true; xu.mood = 'cheer'; xu.punch(-0.8); xu.spin = 0; g.hit(xu, 3, PURPLE); w.punch(1.4); w.bits.confetti(0, 11, 2, 18, 220); g.play('bang'); g.play('fanfare', { delay: 0.1 }); g.play('cheer'); cheerAll(5); if (!both) wu.mood = 'cheer';
    g.fx(wreck, { f: PURPLE, m: 'WORST IN SHOW', sub: 'The highest honour there is', s: 'win', v: [100, 50, 100, 50, 300], ms: 4000 }); { const sad = wreck.prizes.filter(q => q.title === 'Worst in Show'); g.hud.prompt(wreck.name, sad.length > 1 ? `Worst in Show ${sad.length} times in a single show` : sad[0]?.why ? `Worst in Show. ${sad[0].why}` : 'Worst in Show, the whole evening'); }
    const perch = { on: false }; w.every(() => { if (perch.on) { const v = U(wreck); goose.x = v.x; goose.y = v.y + v.tall * 0.93; goose.z = v.z + 0.06; } });
    goose.spin = 0; quiet(leap(goose, { x: px, y: HIGH[0] + xu.tall * 0.95, z: 0.06 }, 0.6, 0.8, { rest: 'sit', quiet: true, scale: 0.72, face: 1 }).then(() => { perch.on = true; U(wreck).punch(-0.35); g.play('boing'); }));
    { const t1 = g.now; await g.wait(0.35); await g.say('end.worst', { p: wreck, now: true }); await g.wait(Math.max(0.5, 2.9 - (g.now - t1))); }

    // ================================================================ the family photo
    g.hud.prompt('Family photo!', 'Tap your phone for a new pose', true); g.pads({ k: 'btn', mode: 'tap', label: 'POSE!', sub: 'Tap for a new one', tone: PURPLE }, all); w.untag(xu); quiet(g.say('end.photo', { now: true })); g.play('go');
    const family = all.filter(p => home.has(p)).map(U), crowdIn = [...family, ...hall.extras.slice(0, Math.max(0, 5 - family.length))], m = crowdIn.length, per = m <= 7 ? Math.max(1, m) : m <= 16 ? Math.ceil(m / 2) : Math.ceil(m / 3), rows = Math.ceil(m / per), fs = m <= 3 ? 1.35 : m <= 7 ? 1.2 : m <= 12 ? 1.08 : m <= 16 ? 0.95 : 0.86, rise = 0.5;
    for (let r = 0; r < rows - 1; r++) { const y = (rows - 1 - r) * rise, b = slab(14.4, y, 1.2, r % 2 ? '#d8a45c' : '#c8923e'); w.add(b, 0, 0, 2 + r * 1.25); }
    crowdIn.forEach((u, i) => { const r = Math.floor(i / per), k = i % per, inRow = Math.min(per, m - r * per), gap = Math.min(3, 11.4 / Math.max(1, inRow - 0.3)), x = (k - (inRow - 1) / 2) * gap + (r % 2 ? gap * 0.25 : 0); g.later(g.rng.range(0, 0.7), () => { quiet(leap(u, { x, y: (rows - 1 - r) * rise, z: 2 + r * 1.25 }, g.rng.range(1.1, 1.6), 1.1, { mood: 'run', rest: g.rng.pick(POSES.slice(0, 4)), scale: fs })); }); }); home.clear();
    // the chief judge does not stand on floors
    quiet(leap(reginald, { x: -7, y: 1.4, z: 1.1 }, 1.1, 1.6, { mood: 'air', rest: 'idle', scale: 1.5, face: 1 })); for (const o of hall.hatch) o.visible = false;
    for (const [p, s] of up) { const u = U(p); if (Math.abs(u.x - s.x) > 0.1) u.x = s.x; u.mood = 'cheer'; }
    const lowest = rows > 1 ? 0.2 : 0; w.look({ x: 0, y: 4.4, z: 17.6, lx: 0, ly: 3.1 - lowest, lz: 1, fov: 30 }, 1.6);
    const cx = (s: string) => h('i', { style: `position:absolute;width:calc(130*var(--u));height:calc(130*var(--u));border:0 solid #fff;${s}` }), finder = h('div', { style: 'position:absolute;inset:calc(44*var(--u));filter:drop-shadow(0 calc(3*var(--u)) calc(4*var(--u)) rgba(0,0,0,.6))' }, ...[['left:0;top:0', 'left', 'top'], ['right:0;top:0', 'right', 'top'], ['left:0;bottom:0', 'left', 'bottom'], ['right:0;bottom:0', 'right', 'bottom']].map(([s, a, b]) => cx(`${s};border-${a}-width:calc(12*var(--u));border-${b}-width:calc(12*var(--u))`)));
    await g.wait(1.5); g.hud.layer.append(finder); if (n <= 16) w.tagAll(all); await g.wait(1.1);
    for (const [k, t] of [['end.three', '3'], ['end.two', '2']] as const) { g.hud.prompt(t); g.play('tick'); g.fx(all, { v: [20] }); const t1 = g.now; await g.say(k, { now: true }); await g.wait(Math.max(0, 0.95 - (g.now - t1))); }
    for (const p of all) w.untag(U(p)); g.hud.prompt('1'); g.play('tick'); g.fx(all, { v: [20] }); w.bits.confetti(0, 9.5, 3, 16, 110);
    // the photographer would like to be in it too
    quiet(leap(dot, { x: 6.6, y: 0, z: 3.2 }, 1.5, 0.5, { mood: 'run', rest: 'flail', scale: 1.35 })); { const t1 = g.now; await g.say('end.one', { now: true }); const left = 1.36 - (g.now - t1); if (left > 0) await g.wait(left); }
    dot.y = 0.7; dot.spin = -0.45; dot.mood = 'flail';

    // ---- click
    const flash = h('div', { style: 'position:absolute;inset:0;background:#fff;z-index:30' });
    g.hud.prompt(null); finder.remove(); g.play('zap'); g.play('stamp', { delay: 0.04 }); if (!w.calm) g.hud.layer.append(flash);
    // the photograph is sharp even when a slow laptop has turned its own picture down
    if (!w.blind) w.renderer.setPixelRatio(Math.max(w.renderer.getPixelRatio(), 1600 / innerWidth)); w.frame(0);
    const shot = document.createElement('canvas'); { const k = Math.min(1, 1600 / w.canvas.width); shot.width = Math.max(2, Math.round(w.canvas.width * k)); shot.height = Math.max(2, Math.round(w.canvas.height * k)); shot.getContext('2d')!.drawImage(w.canvas, 0, 0, shot.width, shot.height); if (!w.blind) w.size(); }
    frozen = true; w.slow = 0; g.fx(all, { f: '#ffffff', v: [90], ms: 500 });
    quiet(g.loop((_, t) => { flash.style.opacity = String(clamp(1.15 - t / 0.55)); if (t < 0.7) return false; flash.remove(); return true; }));
    const print = develop(shot, win.name, wreck.name, w.blind); await g.wait(1.25); frozen = false; w.slow = 1;
    dot.spin = 0; dot.y = 0; dot.mood = 'sad'; dot.punch(-0.5); g.play('thud', { vol: 0.6 });

    // ================================================================ and home
    if (!NEAR) deliver(); // on one phone the certificate would cover the last dance, so there it comes afterwards
    post(squeeze(print)); g.play('fanfare'); g.play('cheer'); quiet(g.say('end.bye', { now: true }));
    const pw = 7.2, phh = (pw * print.height) / print.width, card = poster(pw, phh, (c, W, H) => c.drawImage(print, 0, 0, W, H), { px: 168 }), hang = new THREE.Group(); card.position.y = -phh; { const ms = card.material as THREE.Material[]; ms[4] = new THREE.MeshBasicMaterial({ map: (ms[4] as THREE.MeshStandardMaterial).map }); } hang.add(card); for (const s of [-1, 1]) { const o = slab(0.07, 14, 0.07, TINT.ink, { raw: true }); o.position.set(s * pw * 0.36, 0, 0); hang.add(o); }
    w.add(hang, 0, 20, 5.4); w.every((_, t) => { hang.rotation.z = Math.sin(t * 1.3) * 0.022; }); w.look({ x: 0, y: 5, z: 23.5, lx: 0, ly: 5.4, lz: 1, fov: 34 }, 1.8);
    { const y0 = 20, y1 = 10.7; quiet(g.loop((_, t) => { const k = clamp(t / 1.1), b = k < 0.7 ? smooth(k / 0.7) * 1.04 : lerp(1.04, 1, smooth((k - 0.7) / 0.3)); hang.position.y = lerp(y0, y1, b); return k >= 1; })); }
    for (const p of all) U(p).mood = g.rng.chance(0.5) ? 'dance' : 'cheer'; for (const u of [reginald, dot, ...hall.extras]) u.mood = 'cheer'; w.bits.confetti(0, 11, 3, 18, 200);
    await g.wait(1.3); w.bits.confetti(0, 11, 3, 18, 120); dot.mood = 'dance'; reginald.mood = 'dance'; await g.wait(1.8);
  } finally {
    over = true; frozen = false; w.slow = 1; g.onInput = null; g.botPlay = null; g.hud.layer.replaceChildren(); g.hud.prompt(null); g.sound.dip(1, 0.3); if (!sent) { const url = photo ?? ''; photo = undefined; deliver(); post(url); } else if (photo === undefined) post(''); // an empty one: nobody waits for a photo that was never taken
    if (g.hud.shut) quiet(g.hud.open());
  }
}
