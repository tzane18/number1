/**
 * A doodle is a short list of finger strokes in a 1000 x 1000 square, plus where its eyes go.
 * It stays vector data all the way to the TV, so it can wobble, be cut out of paper and be measured.
 */
export interface Stroke { /** palette index */ c: number; /** width in units */ w: number; /** x0,y0,x1,y1,... */ p: number[]; /** a closed shape, coloured in with this ink. A point that is there twice makes a corner */ f?: number; /** something they wear: every piece with the same number is part of the same thing. Below zero it goes behind their back */ a?: number; /** dark enough to hide an eye that is behind it */ h?: 1 }
export interface Doodle { s: Stroke[]; /** eyes: x, y, radius */ e: [number, number, number][]; /** one of the ready made characters, see content/cast */ n?: string; /** the names of what they wear, see content/wardrobe. The first one has the number 1 in the strokes */ o?: string[] }

export const PAPER = 1000;

/** Marker colours. Index 0 is the ink. Chosen to stay distinct on white paper for the common kinds of colour blindness. */
export const INKS = ['#1d1a26', '#e8372c', '#ff8a1f', '#ffc91f', '#37a93c', '#1fa7c9', '#2f56d8', '#8a3fd1', '#f062a6', '#8b5a34', '#9aa3ad', '#ffffff', /* sticking plaster */ '#f3c79c', /* crown */ '#f5b52e',
  // coloured paper for the ready made characters: content/cast/paper.ts has their names
  '#3b3448', '#625a72', '#fbf1dd', '#e8d2ab', '#cf9355', '#a8662f', '#6a3f24', '#ffb780', '#ffd3df', '#cf4a24', '#b21f2d', '#ffe58c', '#23803a', '#93d36b', '#c8efc0', '#c3e8f7', '#6fc6ea', '#233f80', '#5b2b93', '#caa6f2', '#dfe4ea', '#6c7785', '#e56a12', '#d23f86', '#f7c9a3', '#b97a4c', '#7b4b2d', '#12808a', '#7fdccb',
  /* light and shadow */ 'rgba(255,255,255,.42)', 'rgba(38,16,48,.16)'] as const;

/** somebody will draw fur, hair by hair. The points are what costs, so they are what is limited */
const MAX_STROKES = 1200;
const MAX_POINTS = 5200;

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

/** so many things can be worn at once */
export const MOST = 8;

/** Never trust a phone: clamp everything into a drawing that is safe to render. Somebody who has been dressed may have more points. */
export function cleanDoodle(raw: unknown, most = MAX_POINTS): Doodle {
  const out: Doodle = { s: [], e: [] };
  const r = raw as Partial<Doodle> | null;
  if (!r || typeof r !== 'object') return out;
  let total = 0;
  if (Array.isArray(r.s)) for (const k of r.s.slice(0, MAX_STROKES)) {
    if (!k || !Array.isArray(k.p) || k.p.length < 2) continue;
    const p: number[] = [];
    for (let i = 0; i + 1 < k.p.length && total < most; i += 2, total++) p.push(Math.round(num(k.p[i], -40, 1040, 500)), Math.round(num(k.p[i + 1], -40, 1040, 500)));
    if (p.length >= 2) out.s.push({ c: Math.round(num(k.c, 0, INKS.length - 1, 0)), w: Math.round(num(k.w, 4, 140, 22)), p, ...(typeof k.f === 'number' && p.length >= 6 ? { f: Math.round(num(k.f, 0, INKS.length - 1, 0)) } : {}), ...(typeof k.a === 'number' && Math.round(num(k.a, -MOST, MOST, 0)) ? { a: Math.round(num(k.a, -MOST, MOST, 0)) } : {}), ...(k.h === 1 && typeof k.f === 'number' ? { h: 1 as const } : {}) });
  }
  if (typeof r.n === 'string' && /^[a-z]{2,14}$/.test(r.n)) out.n = r.n;
  if (Array.isArray(r.o) && out.s.some(s => s.a)) out.o = r.o.slice(0, MOST).map(q => (typeof q === 'string' && /^[a-z]{2,14}$/.test(q) ? q : 'thing'));
  if (Array.isArray(r.e)) for (const e of r.e.slice(0, 6)) if (Array.isArray(e)) out.e.push([Math.round(num(e[0], 0, 1000, 500)), Math.round(num(e[1], 0, 1000, 400)), Math.round(num(e[2], 24, 160, 64))]);
  return out;
}

export interface Box { x: number; y: number; w: number; h: number }

const loops = new WeakMap<number[], number[]>();
/** Where a stroke really goes: for a closed shape that is a smooth line around it, back to where it began. */
export function track(s: Stroke): number[] {
  if (s.f === undefined) return s.p;
  const hit = loops.get(s.p); if (hit) return hit;
  const p = s.p, n = p.length >> 1, out: number[] = []; let x = (p[n * 2 - 2]! + p[0]!) / 2, y = (p[n * 2 - 1]! + p[1]!) / 2; out.push(x, y);
  for (let i = 0; i < n; i++) {
    const cx = p[i * 2]!, cy = p[i * 2 + 1]!, j = (i + 1) % n, ex = (cx + p[j * 2]!) / 2, ey = (cy + p[j * 2 + 1]!) / 2;
    for (let q = 1; q <= 4; q++) { const t = q / 4, u = 1 - t; out.push(u * u * x + 2 * u * t * cx + t * t * ex, u * u * y + 2 * u * t * cy + t * t * ey); }
    x = ex; y = ey;
  }
  loops.set(p, out); return out;
}

/** The line really goes there and can be seen. White is a rubber, except where it is the colour of a cut out shape. */
export const inked = (s: Stroke) => s.c !== 11 || s.f !== undefined;
/** Somebody without anything they have put on. */
export const bare = (d: Doodle): Doodle => { if (!d.s.some(s => s.a)) return d; const { o: _, ...rest } = d; return { ...rest, s: d.s.filter(s => !s.a) }; };
/**
 * Somebody, and everything they have put on, in the right order: what is behind their back, themselves, what is in front of them.
 * Lines that belong to nothing were drawn by hand, and count as one more thing.
 */
export function dressUp(d: Doodle, more: readonly Stroke[], names: readonly string[] = []): Doodle {
  const own = bare(d), o = names.slice(0, MOST); let mine = 0;
  const s = more.map(q => { if (q.a) return q; if (!mine) { mine = Math.min(MOST, o.length + 1); o[mine - 1] = o[mine - 1] ?? 'drawn'; } return { ...q, a: mine }; });
  return { ...own, s: [...s.filter(q => q.a! < 0), ...own.s, ...s.filter(q => q.a! > 0)], ...(s.length ? { o } : {}) };
}
/** Is there something dark in front of this eye? */
export function shaded(d: Doodle, x: number, y: number): boolean {
  return d.s.some(s => { if (!s.h) return false; let on = false; const p = track(s); for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const ay = p[i + 1]!, by = p[j + 1]!; if (ay > y !== by > y && x < ((p[j]! - p[i]!) * (y - ay)) / (by - ay) + p[i]!) on = !on; } return on; });
}
/** The highest point of a drawing: where a hat belongs. */
export function summit(d: Doodle): { x: number; y: number } | null {
  let y = Infinity, x = 500; for (const s of d.s) if (inked(s)) for (let i = 0, p = track(s); i < p.length; i += 2) if (p[i + 1]! < y) { y = p[i + 1]!; x = p[i]!; }
  return y < Infinity ? { x, y } : null;
}

export function inkBox(d: Doodle): Box | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of d.s) {
    if (!inked(s)) continue;
    const h = s.w / 2, p = track(s);
    for (let i = 0; i < p.length; i += 2) {
      x0 = Math.min(x0, p[i]! - h); x1 = Math.max(x1, p[i]! + h);
      y0 = Math.min(y0, p[i + 1]! - h); y1 = Math.max(y1, p[i + 1]! + h);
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

/** Trace a closed shape. Its points move together with the paper rather than each for itself: scissors do not tremble. */
export function loopPath(ctx: Ctx, p: number[], jit = 0, seed = 0) {
  const n = p.length >> 1, dx = jit ? wob(1, seed) * jit * 0.5 : 0, dy = jit ? wob(2, seed) * jit * 0.5 : 0, a = jit ? wob(3, seed) * jit * 0.0016 : 0;
  const X = (i: number) => p[i * 2]! + dx - (p[i * 2 + 1]! - 500) * a, Y = (i: number) => p[i * 2 + 1]! + dy + (p[i * 2]! - 500) * a;
  ctx.beginPath(); ctx.moveTo((X(n - 1) + X(0)) / 2, (Y(n - 1) + Y(0)) / 2);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; ctx.quadraticCurveTo(X(i), Y(i), (X(i) + X(j)) / 2, (Y(i) + Y(j)) / 2); }
  ctx.closePath();
}

export function paintInk(ctx: Ctx, d: Doodle, jit = 0, seed = 0) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  d.s.forEach((s, k) => {
    // everything on a ready made character moves as one, or its nose would crawl about its face
    if (s.f !== undefined) { loopPath(ctx, s.p, jit, seed); ctx.fillStyle = INKS[s.f]!; ctx.fill(); if (s.c === s.f) return; }
    else strokePath(ctx, s.p, d.n || s.a ? jit * 0.3 : jit, seed + k * 17);
    ctx.strokeStyle = INKS[s.c]!;
    ctx.lineWidth = s.w;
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
  for (const s of d.s) if (inked(s)) for (let i = 0, p = track(s); i < p.length; i += 2) if (Math.abs(p[i + 1]! - ty) < b.h * 0.2) { sx += p[i]!; n++; }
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
