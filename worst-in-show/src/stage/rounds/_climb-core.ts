import type * as THREE from 'three';
import type { Game } from '../game';
import type { Player } from '../players';
import type { Puppet } from '../world/puppet';

/** What The Climb, its drawer of blocks and the ghosts of tonight all need to know about each other. */
export type Trick = 'swing' | 'lift' | 'door' | 'puff' | 'hic' | 'saw' | 'slick' | 'bed' | 'crack' | 'bounce';
export interface Plat {
  lv: number; kind: string; w: number; wide: boolean; home: number; y0: number; x: number; y: number;
  /** how far it moved this frame */ dy: number; vx: number; amp: number; per: number; ph: number;
  o: THREE.Group; wob: THREE.Object3D | null; crack: number; gone: number; bump: number; fall: number;
  trick: Trick | ''; tilt: number; tiltV: number; /** carries people along, units per second */ belt: number; /** the trick's own clock */ t: number; /** nobody can stand on it now */ shut: boolean;
}
export interface Past { t: number; x: number; y: number; dir: number; on: Plat | null; run: boolean }
/** somebody is being carried: by a balloon, a rope, a cannon or the custard */
export interface Ride { t: number; secs: number; at: (k: number) => { x: number; y: number }; end: () => void; hide?: boolean; mood?: Puppet['mood']; spin?: number }
export interface Climber {
  p: Player; u: Puppet; st: 'run' | 'air' | 'tumble' | 'down' | 'under' | 'swim' | 'throne' | 'ride';
  x: number; y: number; vx: number; vy: number; dir: number; lane: number; z: number; on: Plat | null;
  /** level last stood on, and height it fell from */ lv: number; from: number; best: number;
  t: number; drop: number; skip: Plat | null; safe: number; slip: number; buf: number; past: Past[]; ox: number; oy: number;
  lives: number; dips: number; out: number; how: number; why: string; by: Climber | null; byAt: number; reload: number; paid: number; named: number; knocks: number; coat: number; falls: number; note: string; spin: number;
  /** time of the last tap that counted */ tapAt: number; /** ledges climbed on their own feet */ up: number; /** when they reached the last ledge by themselves, or 0 */ arr: number; /** in the air because of their own thumb */ own: boolean;
  ride: Ride | null; /** seconds of being enormous left */ big: number; /** seconds of striking a pose left */ pose: number; posed: number; chute: boolean; /** arrow over their head jumps when they tap */ ping: number;
  /** robots only */ think: number; err: number;
}
/** sizes and strengths for this many players and this place, set while the curtain is closed */
export const D = { STEP: 3.3, SC: 1, VIEW: 20, G: 36, VJ: 18, AIR: 0.76, /** how much of the running speed is kept in the air */ GLIDE: 1, FALL: 21, venue: 0 };
export const levelY = (lv: number) => 1.6 + lv * D.STEP;
export const top = (p: Plat, x: number) => p.y + p.tilt * (x - p.x);
export interface Knock { vx: number; vy: number; drop: number; by?: Climber; how: number; why: string; word: string; sub: string }
export interface Ctx {
  g: Game; fs: Climber[]; plats: Plat[]; of: Map<Player, Climber>;
  clock(): number; goo(): number; /** the race is on: after the start, before somebody sits down */ on(): boolean; leader(): Climber | null; /** half the width of the picture */ half(): number;
  knock(f: Climber, o: Knock): boolean;
  /** throw somebody straight up. 1 is an ordinary jump, 1.32 reaches two ledges, 1.5 three */ launch(f: Climber, power: number, word?: string, sub?: string): void;
  ride(f: Climber, r: Omit<Ride, 't'>): void;
  goose(o: { by?: Player; hunt?: boolean; label?: string }): void;
}
