import { autoEyes, bare, inkBox, type Doodle, type Stroke } from './doodle';
import { silhouette } from './body';

/**
 * Where things belong on somebody. Everything to wear is drawn once, on a dummy that stands in the middle of the paper. This finds the
 * same places on whoever wants to wear it: the top of the head, the eyes, the upper lip, the neck, the back, the waist. A potato that
 * somebody drew in ten seconds has all of them too, only not always where one would expect them.
 */
export type Spot = 'hat' | 'eyes' | 'lip' | 'tie' | 'neck' | 'back' | 'waist' | 'ears' | 'side';
/** for a ready made character whose own places are known better than any rule finds them: x, y, and how wide it is there */
export interface Fit { hat?: [number, number, number]; lip?: [number, number]; neck?: [number, number, number] }
/** two points that are held on to, and how much bigger everything gets around them */
interface Grip { lx: number; ly: number; rx: number; ry: number; s: number }

/** What the tailor sees: an ordinary contestant, standing where everybody stands at half time. */
export const DUMMY: Doodle = { s: [{ c: 10, w: 14, f: 34, p: loop() }], e: [[430, 470, 66], [570, 470, 66]] };
function loop(): number[] { const p: number[] = []; const seg = (x0: number, y0: number, a: number, b: number, c: number, d: number, x1: number, y1: number) => { for (let i = 0; i < 9; i++) { const t = i / 9, u = 1 - t; p.push(Math.round(u * u * u * x0 + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * x1), Math.round(u * u * u * y0 + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * y1)); } }; seg(500, 300, 640, 300, 740, 400, 752, 540); seg(752, 540, 764, 680, 768, 800, 740, 870); seg(740, 870, 700, 922, 600, 930, 500, 930); seg(500, 930, 400, 930, 300, 922, 260, 870); seg(260, 870, 232, 800, 236, 680, 248, 540); seg(248, 540, 260, 400, 360, 300, 500, 300); return p; }

const FINE = 88, clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v)), mix = (a: number, b: number, k: number) => a + (b - a) * k;
const seen = new WeakMap<Doodle, Record<Spot, Grip>>();

function grips(d: Doodle, fit?: Fit): Record<Spot, Grip> {
  const hit = seen.get(d); if (hit) return hit;
  const own = bare(d), b = inkBox(own) ?? { x: 250, y: 300, w: 500, h: 630 }, { g, w, h } = silhouette(own, FINE), k = Math.max(b.w, b.h) / Math.max(w, h), low = b.y + b.h;
  const all = d.e.length ? d.e : autoEyes(own), two = [...all].sort((a, c) => c[2] - a[2] || Math.abs(a[0] - b.x - b.w / 2) - Math.abs(c[0] - b.x - b.w / 2)).slice(0, 2).sort((a, c) => a[0] - c[0]);
  // somebody with one eye gets glasses for two, with the eye in the middle of them
  const [x0, y0, r0] = two[0]!, L = two.length > 1 ? two[0]! : [x0 - r0 * 1.06, y0, r0], R = two.length > 1 ? two[1]! : [x0 + r0 * 1.06, y0, r0];
  const cx = (L[0]! + R[0]!) / 2, cy = (L[1]! + R[1]!) / 2, r = (L[2]! + R[2]!) / 2, span = Math.max(r * 2.4, R[0]! + R[2]! - L[0]! + L[2]!), body = Math.sqrt(b.w * b.h);
  const cell = (x: number, y: number) => { const i = Math.round((x - b.x) / k + 1.5), j = Math.round((y - b.y) / k + 1.5); return i >= 0 && j >= 0 && i < FINE && j < FINE && g[j * FINE + i] === 1; };
  /** how wide they are at this height, around the middle of the face or as near to it as possible */
  const run = (y: number): [number, number] => {
    let m = NaN; for (let q = 0; q < b.w; q += k) { if (cell(cx + q, y)) { m = cx + q; break; } if (cell(cx - q, y)) { m = cx - q; break; } } if (Number.isNaN(m)) return [cx - span / 2, cx + span / 2];
    let l = m, e = m; while (l > b.x && cell(l - k, y)) l -= k; while (e < b.x + b.w && cell(e + k, y)) e += k; return [l, e];
  };
  const roof = (x: number) => { let y = b.y; while (y < low && !cell(x, y)) y += k; return y; };
  // a hat sits where the head has become wide enough for it, yet always above the eyes
  const face = span * 1.3, crown = roof(cx), brow = Math.max(crown + k, Math.min(L[1]! - L[2]!, R[1]! - R[2]!) - r * 0.4); let hy = crown; const wide = (y: number) => { const [l, e] = run(y); return e - l; };
  while (hy < brow && wide(hy) < face * 0.92) hy += k; if (hy - crown > b.h * 0.26) hy = crown + b.h * 0.1;
  let hx = cx, hw = clamp(wide(hy), face * 0.62, face * 1.35); if (fit?.hat) [hx, hy, hw] = fit.hat;
  const sb = body, sf = Math.sqrt(span) * Math.sqrt(Math.sqrt(span * body * 0.48)); // only what every browser works out the same way
  const lip = fit?.lip ?? [cx, Math.min(cy + r * 1.95, mix(cy, low, 0.6))], ny = fit?.neck?.[1] ?? mix(cy, low, 0.62), n = fit?.neck ? [fit.neck[0] - fit.neck[2] / 2, fit.neck[0] + fit.neck[2] / 2] : run(ny), by = mix(cy, low, 0.3), back = run(by), wy = mix(cy, low, 0.84), waist = run(wy), ey = cy + r * 0.25, ears = run(ey), sy = cy - r, sh = run(sy), sx = mix(sh[0], sh[1], 0.8);
  const one = (x: number, y: number, s: number): Grip => ({ lx: x - s, ly: y, rx: x + s, ry: y, s }), pair = (q: number[], y: number, s: number): Grip => ({ lx: q[0]!, ly: y, rx: q[1]!, ry: y, s });
  const out: Record<Spot, Grip> = { hat: one(hx, hy, hw), eyes: { lx: L[0]!, ly: L[1]!, rx: R[0]!, ry: R[1]!, s: Math.max(L[2]!, R[2]!) }, lip: one(lip[0]!, lip[1]!, sf), tie: one((n[0]! + n[1]!) / 2, mix(ny, low, 0.07), sf * 0.84), neck: pair(n, ny, sb), back: pair(back, by, sb), waist: pair(waist, wy, sb), ears: pair(ears, ey, sf), side: one(sx, roof(sx), sb) };
  seen.set(d, out); return out;
}

/** Put something on: the strokes of a thing, drawn on the dummy, moved to where they belong on this one. */
export function wear(s: readonly Stroke[], on: Spot, d: Doodle, fit?: Fit): Stroke[] {
  const A = grips(DUMMY)[on], B = grips(d, fit)[on], k = B.s / A.s, uni = A.rx - A.lx < 3 * A.s && (on === 'hat' || on === 'lip' || on === 'tie' || on === 'side'), ax = (A.lx + A.rx) / 2, bx = (B.lx + B.rx) / 2;
  const X = (x: number, y: number): [number, number] => {
    if (uni) return [bx + (x - ax) * k, B.ly + (y - A.ly) * k];
    // outside the two points everything only grows. Between them it also stretches, so that both ends sit where they should
    const t = clamp((x - A.lx) / (A.rx - A.lx), 0, 1), ox = mix(B.lx - A.lx * k, B.rx - A.rx * k, t), oy = mix(B.ly - A.ly * k, B.ry - A.ry * k, t); return [ox + x * k, oy + y * k];
  };
  const raw = s.map(q => { const p: number[] = []; for (let i = 0; i < q.p.length; i += 2) p.push(...X(q.p[i]!, q.p[i + 1]!)); return p; });
  // whatever would stick out of the paper gets smaller, towards the place where it is held
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of raw) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]!); x1 = Math.max(x1, p[i]!); y0 = Math.min(y0, p[i + 1]!); y1 = Math.max(y1, p[i + 1]!); }
  const LO = -30, HI = 1030, hx = clamp(bx, 0, 1000), hy = clamp((B.ly + B.ry) / 2, 0, 1000), room = (from: number, to: number, end: number) => (Math.abs(to - from) < 1 ? 1 : (end - from) / (to - from)), f = clamp(Math.min(1, x0 < LO ? room(hx, x0, LO) : 1, x1 > HI ? room(hx, x1, HI) : 1, y0 < LO ? room(hy, y0, LO) : 1, y1 > HI ? room(hy, y1, HI) : 1), 0.4, 1);
  return s.map((q, i) => ({ ...q, w: clamp(Math.round(q.w * k * f), 4, 140), p: raw[i]!.map((v, j) => Math.round(j % 2 ? hy + (v - hy) * f : hx + (v - hx) * f)) }));
}
