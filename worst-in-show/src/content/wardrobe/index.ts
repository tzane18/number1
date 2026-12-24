import { pieces } from '../stars/paper';
import { starOf } from '../stars';
import { FITS } from '../stars/fits';
import { inkBox, type Box, type Doodle, type Stroke } from '../../shared/doodle';
import { wear, type Fit, type Spot } from '../../shared/fit';
import { BACK } from './back';
import { EXTRAS } from './extras';
import { EYES } from './eyes';
import { FACE } from './face';
import { FUN } from './fun';
import { HAIR } from './hair';
import { HATS } from './hats';
import { NECK } from './neck';

/** Something to put on. It is drawn on the dummy of shared/fit, and `on` says where it holds on to. */
export interface Thing { id: string; name: string; on: Spot; art: string }
/** One drawer of the wardrobe. */
export interface Drawer { id: string; name: string; /** the thing that stands for the whole drawer */ sign: string; things: Thing[] }

/** In the order of the tabs on the phone. */
export const DRAWERS: Drawer[] = [HATS, FUN, HAIR, EYES, FACE, NECK, BACK, EXTRAS];
export const THINGS: Thing[] = DRAWERS.flatMap(d => d.things);
const whose = new Map(DRAWERS.flatMap(d => d.things.map(t => [t.id, d.id] as const))), known = new Map(THINGS.map(t => [t.id, t]));
export const thingOf = (id: string) => known.get(id);
export const drawerOf = (id: string) => whose.get(id) ?? '';

/** What comes over what, if somebody takes everything: hair under the beard, the beard under the tie, a hat over all of it. */
const LEVEL = ['hair', 'face', 'neck', 'back', 'extras', 'eyes', 'hats', 'fun'];
export const levelOf = (id: string) => { const k = LEVEL.indexOf(drawerOf(id)); return k < 0 ? LEVEL.length : k; };
const MOUTH: Record<string, string> = { moustache: 'lip', walrus: 'lip', beard: 'lip', clown: 'nose', carrot: 'nose', whiskers: 'cheeks' };
/** Nobody wears two hats. Whatever has the same place takes turns, but a clown nose goes with a beard. */
export const slotOf = (t: Thing) => { const d = drawerOf(t.id); return d + '|' + (d === 'face' ? MOUTH[t.id] ?? 'mouth' : t.on); };

const cuts = new Map<string, Stroke[]>();
/** The pieces of a thing, as they were drawn on the dummy. */
export function sheet(t: Thing): Stroke[] { let s = cuts.get(t.id); if (!s) { s = pieces(t.id, t.art).map(q => ({ ...q, a: q.a ?? 1 })); cuts.set(t.id, s); } return s; }
/** The known places of a ready made character, wherever on the paper it stands by now and however big it is. The eyes tell. */
function fitOf(d: Doodle): Fit | undefined {
  const f = d.n ? FITS[d.n] : undefined, was = f && starOf(d.n!)?.e, now = d.e; if (!f || !was || was.length < 2 || now.length < 2) return undefined;
  const k = (now[1]![0] - now[0]![0]) / (was[1]![0] - was[0]![0]), X = (x: number) => now[0]![0] + (x - was[0]![0]) * k, Y = (y: number) => now[0]![1] + (y - was[0]![1]) * k;
  return { ...(f.hat ? { hat: [X(f.hat[0]), Y(f.hat[1]), f.hat[2] * k] } : {}), ...(f.lip ? { lip: [X(f.lip[0]), Y(f.lip[1])] } : {}), ...(f.neck ? { neck: [X(f.neck[0]), Y(f.neck[1]), f.neck[2] * k] } : {}) };
}
/** The same pieces where they belong on somebody, as thing number `i` that they wear. */
export const put = (t: Thing, d: Doodle, i: number): Stroke[] => wear(sheet(t), t.on, d, fitOf(d)).map(q => ({ ...q, a: (q.a ?? 1) < 0 ? -i : i }));
/** Pieces that have been moved, turned and made bigger or smaller around their middle, as thing number `i`. */
export function shift(s: readonly Stroke[], ox: number, oy: number, x: number, y: number, k: number, r: number, i: number): Stroke[] {
  const c = (r ? Math.cos(r) : 1) * k, q = (r ? Math.sin(r) : 0) * k;
  return s.map(z => { const p: number[] = []; for (let j = 0; j + 1 < z.p.length; j += 2) { const a = z.p[j]! - ox, b = z.p[j + 1]! - oy; p.push(Math.round(x + a * c - b * q), Math.round(y + a * q + b * c)); } return { ...z, p, w: Math.max(4, Math.min(140, Math.round(z.w * k))), a: (z.a ?? 1) < 0 ? -i : i }; });
}
/** A duck on the head of somebody with a hat sits on the hat: where the middle of it goes, and how small it has to be, because the paper ends up there. */
export function perch(b: Box, hat: Box): { y: number; k: number } { const foot = hat.y + hat.h * 0.26, k = Math.max(0.45, Math.min(1, (foot + 24) / b.h)); return { y: foot - (b.h * k) / 2, k }; }

/** Something from several drawers, for robots and for everybody who presses the dice. `int(n)` is a number from 0 to n - 1. */
export function outfit(n: number, int: (n: number) => number): Thing[] {
  // the ones that change the most come up more often
  const bag = [HATS, HATS, FUN, FUN, HAIR, EYES, EYES, FACE, FACE, NECK, BACK, BACK, EXTRAS], out: Thing[] = [], used = new Set<Drawer>();
  while (out.length < n && used.size < DRAWERS.length) { const d = bag[int(bag.length)]!; if (used.has(d) || (d === FUN && used.has(HATS) && int(3) > 0) || (d === HATS && used.has(FUN) && int(3) > 0)) { if (used.has(d)) continue; } used.add(d); out.push(d.things[int(d.things.length)]!); }
  return out;
}
/** All of it on somebody at once. */
export function wearAll(d: Doodle, things: readonly Thing[]): { s: Stroke[]; o: string[] } {
  const l = [...things].sort((a, b) => levelOf(a.id) - levelOf(b.id)), s: Stroke[] = []; let hat: Box | null = null;
  l.forEach((t, i) => {
    let q = put(t, d, i + 1); const b = inkBox({ s: q, e: [] });
    if (b && hat && drawerOf(t.id) === 'fun') { const c = perch(b, hat); q = shift(q, b.x + b.w / 2, b.y + b.h / 2, b.x + b.w / 2, c.y, c.k, 0, i + 1); }
    if (b && drawerOf(t.id) === 'hats') hat = b; s.push(...q);
  });
  return { s, o: l.map(t => t.id) };
}
