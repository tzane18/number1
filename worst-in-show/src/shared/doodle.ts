/**
 * A doodle is a short list of finger strokes in a 1000 x 1000 square, plus where its eyes go.
 * It stays vector data all the way to the TV, so it can wobble, be cut out of paper and be measured.
 */
export interface Stroke { /** palette index */ c: number; /** width in units */ w: number; /** x0,y0,x1,y1,... */ p: number[] }
export interface Doodle { s: Stroke[]; /** eyes: x, y, radius */ e: [number, number, number][] }

export const PAPER = 1000;

/** Marker colours. Index 0 is the ink. Chosen to stay distinct on white paper for the common kinds of colour blindness. */
export const INKS = ['#1d1a26', '#e8372c', '#ff8a1f', '#ffc91f', '#37a93c', '#1fa7c9', '#2f56d8', '#8a3fd1', '#f062a6', '#8b5a34', '#9aa3ad', '#ffffff', /* sticking plaster */ '#f3c79c', /* crown */ '#f5b52e'] as const;

/** somebody will draw fur, hair by hair. The points are what costs, so they are what is limited */
const MAX_STROKES = 1200;
const MAX_POINTS = 5200;

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

/** Never trust a phone: clamp everything into a drawing that is safe to render. */
export function cleanDoodle(raw: unknown): Doodle {
  const out: Doodle = { s: [], e: [] };
  const r = raw as Partial<Doodle> | null;
  if (!r || typeof r !== 'object') return out;
  let total = 0;
  if (Array.isArray(r.s)) for (const k of r.s.slice(0, MAX_STROKES)) {
    if (!k || !Array.isArray(k.p) || k.p.length < 2) continue;
    const p: number[] = [];
    for (let i = 0; i + 1 < k.p.length && total < MAX_POINTS; i += 2, total++) p.push(Math.round(num(k.p[i], -40, 1040, 500)), Math.round(num(k.p[i + 1], -40, 1040, 500)));
    if (p.length >= 2) out.s.push({ c: Math.round(num(k.c, 0, INKS.length - 1, 0)), w: Math.round(num(k.w, 4, 140, 22)), p });
  }
  if (Array.isArray(r.e)) for (const e of r.e.slice(0, 6)) if (Array.isArray(e)) out.e.push([Math.round(num(e[0], 0, 1000, 500)), Math.round(num(e[1], 0, 1000, 400)), Math.round(num(e[2], 24, 160, 64))]);
  return out;
}

export interface Box { x: number; y: number; w: number; h: number }

export function inkBox(d: Doodle): Box | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of d.s) {
    if (s.c === 11) continue; // white is a rubber
    const h = s.w / 2;
    for (let i = 0; i < s.p.length; i += 2) {
      x0 = Math.min(x0, s.p[i]! - h); x1 = Math.max(x1, s.p[i]! + h);
      y0 = Math.min(y0, s.p[i + 1]! - h); y1 = Math.max(y1, s.p[i + 1]! + h);
    }
  }
  return x1 > x0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** Cheap repeatable noise in -1..1, used for the hand drawn wobble. */
export function wob(i: number, seed: number): number {
  const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Trace one stroke as a smooth path. `jit` moves points a little so repeated frames look hand animated. */
export function strokePath(ctx: Ctx, p: number[], jit = 0, seed = 0) {
  const n = p.length / 2;
  const X = (i: number) => p[i * 2]! + (jit ? wob(i, seed) * jit : 0);
  const Y = (i: number) => p[i * 2 + 1]! + (jit ? wob(i + 991, seed) * jit : 0);
  ctx.beginPath();
  ctx.moveTo(X(0), Y(0));
  if (n === 1) { ctx.lineTo(X(0) + 0.1, Y(0)); return; }
  for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2);
  ctx.lineTo(X(n - 1), Y(n - 1));
}

export function paintInk(ctx: Ctx, d: Doodle, jit = 0, seed = 0) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  d.s.forEach((s, k) => {
    ctx.strokeStyle = INKS[s.c]!;
    ctx.lineWidth = s.w;
    strokePath(ctx, s.p, jit, seed + k * 17);
    ctx.stroke();
  });
}

/** Where to put a pair of eyes when nobody chose: upper middle of the drawing, sized to fit it. */
export function autoEyes(d: Doodle): [number, number, number][] {
  const b = inkBox(d);
  if (!b) return [[430, 420, 70], [570, 420, 70]];
  const r = Math.max(34, Math.min(92, Math.min(b.w, b.h) * 0.15));
  // find the ink nearest the top quarter so the eyes sit on the body, not beside it
  const ty = b.y + b.h * 0.3;
  let sx = 0, n = 0;
  for (const s of d.s) for (let i = 0; i < s.p.length; i += 2) if (s.c !== 11 && Math.abs(s.p[i + 1]! - ty) < b.h * 0.2) { sx += s.p[i]!; n++; }
  const cx = n ? sx / n : b.x + b.w / 2;
  return [[cx - r * 1.05, ty, r], [cx + r * 1.05, ty, r]];
}

/** Drop points that add nothing, so a drawing is a few kilobytes at most. */
export function thin(p: number[], eps = 2.2): number[] {
  const n = p.length / 2;
  if (n <= 2) return p.map(Math.round);
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = p[a * 2]!, ay = p[a * 2 + 1]!, bx = p[b * 2]! - ax, by = p[b * 2 + 1]! - ay;
    const len = Math.hypot(bx, by) || 1e-6;
    let best = 0, at = -1;
    for (let i = a + 1; i < b; i++) {
      const dx = p[i * 2]! - ax, dy = p[i * 2 + 1]! - ay;
      const t = Math.max(0, Math.min(1, (dx * bx + dy * by) / (len * len)));
      const e = Math.hypot(dx - bx * t, dy - by * t);
      if (e > best) { best = e; at = i; }
    }
    if (best > eps && at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(Math.round(p[i * 2]!), Math.round(p[i * 2 + 1]!));
  return out;
}

export interface Vitals { ink: number; strokes: number; colours: number; wide: number; fill: number; wild: number }

/** Honest measurements the commentators can be rude about. */
export function measure(d: Doodle): Vitals {
  const b = inkBox(d) || { x: 0, y: 0, w: 1, h: 1 };
  let ink = 0, turn = 0, segs = 0;
  const cols = new Set<number>();
  for (const s of d.s) {
    if (s.c !== 11) cols.add(s.c);
    let pa: number | null = null;
    for (let i = 2; i < s.p.length; i += 2) {
      const dx = s.p[i]! - s.p[i - 2]!, dy = s.p[i + 1]! - s.p[i - 1]!;
      ink += Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      if (pa !== null) { let q = Math.abs(a - pa); if (q > Math.PI) q = 2 * Math.PI - q; turn += q; segs++; }
      pa = a;
    }
  }
  return { ink: Math.round(ink), strokes: d.s.length, colours: cols.size, wide: b.w / Math.max(1, b.h), fill: (b.w * b.h) / (PAPER * PAPER), wild: segs ? turn / segs : 0 };
}
