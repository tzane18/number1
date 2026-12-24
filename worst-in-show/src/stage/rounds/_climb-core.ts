import * as THREE from 'three';
import { damp } from '../../shared/rng';
import type { Game } from '../game';
import type { Player } from '../players';
import type { Puppet } from '../world/puppet';
import type { World } from '../world/world';

/** What The Climb, its drawer of blocks and the ghosts of tonight all need to know about each other. */
export type Trick = 'swing' | 'lift' | 'door' | 'puff' | 'hic' | 'saw' | 'slick' | 'bed' | 'crack' | 'bounce';
export interface Plat {
  lv: number; kind: string; w: number; wide: boolean; home: number; y0: number; x: number; y: number;
  /** how far it moved this frame */ dy: number; vx: number; amp: number; per: number; ph: number;
  o: THREE.Group; wob: THREE.Object3D | null; crack: number; gone: number; bump: number; fall: number;
  trick: Trick | ''; tilt: number; tiltV: number; /** carries people along, units per second */ belt: number; /** the trick's own clock */ t: number; /** nobody can stand on it now */ shut: boolean;
}
export interface Past { t: number; x: number; y: number; dir: number; on: Plat | null; run: boolean }
/** Taps arrive late. One that is older than the mishap undoes it, as long as it came before `by`, because a jump would have helped */
export interface Before { at: number; by: number; lives: number; dips: number; knocks: number; how: number; why: string; from: Climber | null; fromAt: number; perk: string | undefined }
/** somebody is being carried: by a balloon, a rope, a cannon or the custard */
export interface Ride { t: number; secs: number; at: (k: number) => { x: number; y: number }; end: () => void; hide?: boolean; mood?: Puppet['mood']; spin?: number }
export interface Climber {
  p: Player; u: Puppet; st: 'run' | 'air' | 'tumble' | 'down' | 'under' | 'swim' | 'throne' | 'ride';
  x: number; y: number; vx: number; vy: number; dir: number; lane: number; z: number; on: Plat | null;
  /** level last stood on, and height it fell from */ lv: number; from: number; best: number;
  t: number; drop: number; skip: Plat | null; safe: number; slip: number; buf: number; past: Past[]; ox: number; oy: number;
  lives: number; dips: number; out: number; how: number; why: string; by: Climber | null; byAt: number; reload: number; paid: number; named: number; knocks: number; coat: number; falls: number; note: string; spin: number;
  /** time of the last tap that counted */ tapAt: number; /** ledges climbed on their own feet */ up: number; /** when they reached the last ledge by themselves, or 0 */ arr: number; /** in the air because of their own thumb */ own: boolean;
  /** how far beside a ledge the feet still find it */ grip: number; /** how things stood before the last mishap */ was: Before | null;
  ride: Ride | null; /** seconds of being enormous left */ big: number; /** seconds of striking a pose left */ pose: number; posed: number; chute: boolean; /** arrow over their head jumps when they tap */ ping: number;
  /** robots only */ think: number; err: number;
}
/** sizes and strengths for this many players and this place, set while the curtain is closed */
export const D = { STEP: 3.3, SC: 1, VIEW: 20, G: 36, VJ: 18, AIR: 0.76, /** how much of the running speed is kept in the air */ GLIDE: 1, FALL: 21, venue: 0, /** level of the last ledge */ LAST: 20, /** which title the next pile of books wears */ books: { n: 0 } };
export const levelY = (lv: number) => 1.6 + lv * D.STEP;
export const top = (p: Plat, x: number) => p.y + p.tilt * (x - p.x);
export interface Knock { vx: number; vy: number; drop: number; by?: Climber; how: number; why: string; word: string; sub: string; /** whoever jumped this many milliseconds before it is out of its way */ dodge?: number }
export interface Ctx {
  g: Game; fs: Climber[]; plats: Plat[]; of: Map<Player, Climber>;
  clock(): number; goo(): number; /** the race is on: after the start, before somebody sits down */ on(): boolean; leader(): Climber | null; /** half the width of the picture */ half(): number;
  knock(f: Climber, o: Knock): boolean;
  /** throw somebody straight up. 1 is an ordinary jump, 1.32 reaches two ledges, 1.5 three */ launch(f: Climber, power: number, word?: string, sub?: string): void;
  ride(f: Climber, r: Omit<Ride, 't'>): void;
  goose(o: { by?: Player; hunt?: boolean; label?: string }): void;
}

/** A sign that is not a name: plain paper without anybody's colour, a little smaller than the names and always behind them. */
export function card(w: World, u: Puppet, text: string, secs?: number) {
  w.tag(u, text, { c: '#efe6cf', secs, size: 0.92 }); const s = w.scene.children[w.scene.children.length - 1];
  if (s instanceof THREE.Sprite) { s.renderOrder = 48; s.userData.card = true; }
}
const eye = new THREE.Vector3();
/** Names that would cover each other step up above one another. Only the hook of the picture moves, so whoever hangs them up need not know. */
export function stack(w: World, dt: number) {
  const l: { s: THREE.Sprite; x: number; y: number; hw: number; h: number; up: number }[] = [];
  for (const o of w.scene.children) { const s = o as THREE.Sprite; if (!s.isSprite || !s.visible || !s.userData.a || s.userData.card || s.scale.y <= 0) continue; eye.copy(s.position).applyMatrix4(w.cam.matrixWorldInverse); if (eye.z > -0.5) continue; l.push({ s, x: eye.x / -eye.z, y: eye.y / -eye.z, hw: s.scale.x / 2, h: s.scale.y, up: 0.5 - s.center.y }); }
  // the lower ones stay where they are. Counting from where they hang now keeps two of them from swapping all the time
  l.sort((a, b) => a.y + a.up * a.h - b.y - b.up * b.h);
  l.forEach((q, i) => {
    let y = q.y; for (let k = 0; k < i; k++) { const o = l[k]!, oy = o.y + o.up * o.h, need = (o.h + q.h) * 0.47; if (Math.abs(o.x - q.x) < (o.hw + q.hw) * 0.94 && Math.abs(oy - y) < need) y = oy + need; }
    q.up = Math.min(5, (y - q.y) / q.h); q.s.center.y = damp(q.s.center.y, 0.5 - q.up, 9, dt);
  });
}
