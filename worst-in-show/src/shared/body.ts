import { STARS } from '../content/stars';
import { bare, inkBox, inked, track, wob, type Doodle, type Stroke } from './doodle';

/**
 * What a drawing is like to compete as. The shape somebody drew nudges how their contestant behaves in
 * every event: enough to notice and argue about, never enough to decide who wins. All multipliers sit
 * between 0.82 and 1.2 with 1 being ordinary.
 */
export interface Body {
  /** more card means harder to shove, slower off the mark */ heft: number;
  /** tall and thin takes longer strides */ stride: number;
  /** a broad bottom is hard to knock over */ grip: number;
  /** a wide top (hats!) catches the air on the way down */ drag: number;
  /** 0..1, how round the outline is. Round things roll */ round: number;
  /** what the form guide says: "Built like a wardrobe" */ title: string;
}
const GRID = 44, N = GRID;
const near = (v: number, mid: number, span: number) => Math.max(0.82, Math.min(1.2, 1 + ((v - mid) / span) * 0.2));

/** Filled silhouette of a drawing on a small grid, 1 inside. */
export function silhouette(d: Doodle, N = GRID): { g: Uint8Array; n: number; w: number; h: number } {
  const g = new Uint8Array(N * N), b = inkBox(d); if (!b) return { g, n: N, w: 1, h: 1 };
  const k = (N - 4) / Math.max(b.w, b.h);
  const mark = (x: number, y: number, r: number) => { const cx = (x - b.x) * k + 2, cy = (y - b.y) * k + 2, q = Math.max(0.6, r * k); for (let j = Math.max(0, Math.floor(cy - q)); j <= Math.min(N - 1, Math.ceil(cy + q)); j++) for (let i = Math.max(0, Math.floor(cx - q)); i <= Math.min(N - 1, Math.ceil(cx + q)); i++) if ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2 <= (q + 0.4) ** 2) g[j * N + i] = 1; };
  for (const s of d.s) if (inked(s)) for (let i = 0, p = track(s); i < p.length; i += 2) {
    const x = p[i]!, y = p[i + 1]!; mark(x, y, s.w / 2);
    if (i + 3 < p.length) { const dx = p[i + 2]! - x, dy = p[i + 3]! - y, m = Math.ceil(Math.hypot(dx, dy) * k * 1.5); for (let q = 1; q < m; q++) mark(x + (dx * q) / m, y + (dy * q) / m, s.w / 2); }
  }
  // flood from the outside: whatever the flood cannot reach is inside the outline
  const out = new Uint8Array(N * N), st = [0]; out[0] = 1;
  while (st.length) { const c = st.pop()!, x = c % N, y = (c / N) | 0; for (const [i, j] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) if (i >= 0 && j >= 0 && i < N && j < N) { const q = j * N + i; if (!out[q] && !g[q]) { out[q] = 1; st.push(q); } } }
  for (let i = 0; i < g.length; i++) if (!out[i]) g[i] = 1;
  return { g, n: N, w: b.w * k, h: b.h * k };
}

const memo = new WeakMap<Doodle, Body>();
export function bodyOf(d: Doodle | null | undefined): Body {
  if (!d) return { heft: 1, stride: 1, grip: 1, drag: 1, round: 0.5, title: 'A mystery' };
  const hit = memo.get(d); if (hit) return hit;
  const { g, w, h } = silhouette(d), a = w / h;
  let area = 0; const rows = new Float64Array(N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (g[j * N + i]) { area++; rows[j]!++; }
  const fill = area / (w * h), y0 = 2, H = Math.max(4, Math.round(h));
  const band = (f0: number, f1: number) => { let m = 0; for (let j = Math.floor(y0 + H * f0); j < y0 + H * f1; j++) m = Math.max(m, rows[j] ?? 0); return m / Math.sqrt(w * h); };
  const base = band(0.72, 1), top = band(0, 0.4);
  let pr = 0; for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) if (g[j * N + i] && (!g[j * N + i - 1] || !g[j * N + i + 1] || !g[(j - 1) * N + i] || !g[(j + 1) * N + i])) pr++;
  const round = Math.max(0, Math.min(1, ((4 * Math.PI * area) / (pr * pr) - 0.35) / 0.75));
  const cols = new Set(d.s.map(s => s.c)).size, strokes = d.s.length;
  const T: [boolean, string[]][] = [
    [d.e.length >= 4, ['Sees everything', 'All eyes, no plan']], [d.e.length === 1, ['Keeps an eye on you']],
    [a > 2.1, ['Built like a bus', 'Wider than the door', 'Shaped like a draught excluder']], [a < 0.42, ['Built like a lamp post', 'Bangs its head a lot', 'Tall for no reason']],
    [round > 0.8, ['Round in all the right places', 'Basically a ball', 'Aerodynamic, like a bun']], [fill > 0.85, ['Built like a wardrobe', 'Built like a fridge', 'Solid as a pudding']], [fill < 0.4, ['Mostly air', 'Built like a coat hanger', 'All elbows']],
    [cols >= 5, ['Dressed by committee', 'Can be seen from space']], [strokes <= 2, ['A minimalist', 'Refuses to elaborate']], [strokes > 26, ['Overqualified', 'Has a lot going on']],
    [base > 1.05, ['Low centre of gravity', 'Big in the bottom half']], [top > 1.08, ['Top heavy and proud', 'Mostly hat']], [base < 0.35, ['Unsteady on the feet', 'Balances on a point']],
  ];
  const i = Math.abs(Math.round(wob(area, strokes) * 97)), fit = T.filter(t => t[0]).map(t => t[1]);
  const pool = fit.length ? fit[i % Math.min(2, fit.length)]! : ['Suspiciously normal', 'Has its mother\'s knees', 'Promising', 'Smells faintly of soup', 'Never been outdoors', 'Told to come', 'In it for the biscuits', 'Undefeated, untested'];
  const b: Body = { heft: near(fill, 0.62, 0.32), stride: near(-Math.log(a), 0, 0.9), grip: near(base, 0.72, 0.42), drag: near(top, 0.78, 0.42), round, title: STARS.find(q => q.id === d.n)?.says ?? pool[i % pool.length]! };
  memo.set(d, b); return b;
}

// ------------------------------------------------------------ what the evening does to them
const PLASTER = 12, GOLD = 13;
/** Where a crown sits on a ready made character: on top of the head above the nose, between the ears, whatever stands up beside it. */
export function crownAt(d: Doodle): { x: number; y: number } {
  const b = inkBox(d) ?? { x: 0, y: 0, w: 1000, h: 1000 }, { g, w, h } = silhouette(d), k = Math.max(b.w, b.h) / Math.max(w, h), x = d.e.length ? d.e.reduce((a, e) => a + e[0], 0) / d.e.length : b.x + b.w / 2;
  const i = Math.max(0, Math.min(N - 1, Math.round((x - b.x) / k + 1.5))); let j = 0; while (j < N - 1 && !g[j * N + i]) j++;
  return { x, y: b.y + (j - 2) * k };
}
/**
 * Whoever fills their paper up to the edge has no room for a hat. So they move down and get smaller. On the stage nobody can tell,
 * because a contestant is always cut out along its own outline and shown as big as everybody else. What they wear comes along.
 */
export function roomy(d: Doodle, wide = 720, tall = 700): Doodle {
  // a dot is a line of one unit. If both of its ends are rounded to the same place, nothing is painted at all
  const dot = (p: number[]) => { if (p.length > 2 && p.every((v, i) => v === p[i % 2])) p[p.length - 2]!++; return p; };
  const b = inkBox(bare(d)); if (!b) return d; const k = Math.min(1, tall / b.h, wide / b.w), cx = b.x + b.w / 2, low = b.y + b.h, X = (v: number) => Math.round(500 + (v - cx) * k), Y = (v: number) => Math.round(960 + (v - low) * k);
  if (k === 1 && Math.abs(cx - 500) < 2 && Math.abs(low - 960) < 2) return d;
  return { ...d, s: d.s.map(s => ({ ...s, w: Math.max(4, Math.round(s.w * k)), p: dot(s.p.map((v, i) => (i % 2 ? Y(v) : X(v)))) })), e: d.e.map(([x, y, r]) => [X(x), Y(y), Math.round(r * k)] as [number, number, number]) };
}
/** A sticking plaster for every disaster and a crown for whoever is in front. */
export function dressed(d: Doodle, wear: { plasters: number; crown: boolean }): Doodle {
  if (!wear.plasters && !wear.crown) return d;
  // plasters go on the body, not on a pair of wings, below whatever is worn, and they stay where they are when somebody puts on a hat
  const plain = bare(d), b = inkBox(plain); if (!b) return d;
  const s: Stroke[] = [], { g, w, h } = silhouette(plain), k = Math.max(b.w, b.h) / Math.max(w, h), size = Math.max(b.w, b.h), first = d.s.findIndex(q => (q.a ?? 0) > 0), cloth = first < 0 ? d.s.length : first;
  // on a ready made character: below the mouth, which is about a quarter of the height below the eyes, and not one on top of the other
  const chin = Math.min(b.y + b.h * 0.84, Math.max(b.y + b.h * 0.55, ...d.e.map(e => e[1] + e[2] + b.h * 0.27))), had: [number, number][] = [];
  for (let i = 0; i < Math.min(7, wear.plasters); i++) {
    // somewhere on the body, but never over the eyes
    let x = b.x + b.w / 2, y = b.y + b.h * 0.7;
    for (let t = 0, T = d.n ? 160 : 40; t < T; t++) { const cx = Math.floor((wob(i * 41 + t, 5.1) * 0.5 + 0.5) * N), cy = Math.floor((wob(i * 41 + t, 8.7) * 0.5 + 0.5) * N); if (!g[cy * N + cx]) continue; const X = b.x + (cx - 2) * k, Y = b.y + (cy - 2) * k; if (d.n && t < 150 && Y < chin) continue; /* the face stays as it is */ if (d.n && t < 120 && had.some(q => Math.hypot(q[0] - X, q[1] - Y) < size * 0.2)) continue; if (d.e.some(e => Math.hypot(e[0] - X, e[1] - Y) < e[2] + size * 0.09)) continue; x = X; y = Y; break; }
    had.push([x, y]);
    const an = wob(i, 3.7) * 1.2 + 0.5, L = size * 0.1, W = size * 0.075;
    for (const q of [0, Math.PI / 2]) { const cx = Math.cos(an + q) * L, cy = Math.sin(an + q) * L; s.push({ c: 0, w: Math.min(140, W + 12), p: [x - cx, y - cy, x + cx, y + cy].map(Math.round) }, { c: PLASTER, w: Math.min(140, W), p: [x - cx, y - cy, x + cx, y + cy].map(Math.round) }); }
    s.push({ c: 0, w: 7, p: [x - 6, y - 5, x - 5, y - 4].map(Math.round) }, { c: 0, w: 7, p: [x + 7, y + 6, x + 8, y + 7].map(Math.round) });
  }
  s.unshift(...d.s.slice(0, cloth)); s.push(...d.s.slice(cloth));
  if (wear.crown) {
    // find the highest ink and sit the crown on it
    let ty = 0; while (ty < N && !g.subarray(ty * N, ty * N + N).some(v => v)) ty++;
    let l = N, r = 0; for (let j = ty; j < Math.min(N, ty + 3); j++) for (let i = 0; i < N; i++) if (g[j * N + i]) { l = Math.min(l, i); r = Math.max(r, i); }
    const at = d.n || plain !== d ? crownAt(d) : null, cx = at ? at.x : b.x + ((l + r) / 2 - 2) * k, cy = (at ? at.y : b.y + (ty - 2) * k) + size * 0.03, q = size * 0.13;
    const p = [-q, 0, -q * 1.15, -q * 1.15, -q * 0.45, -q * 0.55, 0, -q * 1.4, q * 0.45, -q * 0.55, q * 1.15, -q * 1.15, q, 0, -q, 0].map((v, i) => Math.round(v + (i % 2 ? cy : cx)));
    const f = [-q * 0.8, -q * 0.18, q * 0.8, -q * 0.18, q * 0.75, -q * 0.4, -q * 0.75, -q * 0.4].map((v, i) => Math.round(v + (i % 2 ? cy : cx)));
    s.push({ c: GOLD, w: Math.round(q * 0.62), p: f }, { c: GOLD, w: Math.round(q * 0.42), p }, { c: 0, w: Math.max(9, Math.round(size * 0.014)), p });
  }
  return { ...d, s };
}
