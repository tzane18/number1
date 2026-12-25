/**
 * How much does a line look like a shape? Pure arithmetic, the same on every phone, tested with scribbles in node.
 * A line and a shape are both 64 points. Size and place never matter, a turn of up to 20 degrees is forgiven,
 * and so are the direction and the place where the finger began. A blob covers everything and is found out by its length.
 */
export const N = 64;
export interface Fit {
  /** 3 to 99 */ pc: number;
  /** the shape, laid over the line in the units of the line, closed */ gold: number[];
  /** mean distance, measured in sizes of the shape */ d: number;
  /** length of the line against the length of the shape */ long: number;
}
const TAU = Math.PI * 2, TURN = Math.PI / 9;

/** n points at equal steps along a line. `shut` goes back to the beginning. */
export function even(p: readonly number[], n = N, shut = false): number[] {
  const q = shut ? [...p, p[0]!, p[1]!] : p, m = q.length >> 1, at = [0]; for (let i = 1; i < m; i++) at.push(at[i - 1]! + Math.hypot(q[i * 2]! - q[i * 2 - 2]!, q[i * 2 + 1]! - q[i * 2 - 1]!));
  const all = at[m - 1]!, out: number[] = []; let k = 0;
  for (let i = 0; i < n; i++) { const s = (all * i) / (shut ? n : n - 1); while (k < m - 2 && at[k + 1]! < s) k++; const a = at[k]!, b = at[k + 1] ?? a, t = b > a ? Math.min(1, (s - a) / (b - a)) : 0; const x1 = q[k * 2 + 2] ?? q[k * 2]!, y1 = q[k * 2 + 3] ?? q[k * 2 + 1]!; out.push(q[k * 2]! + (x1 - q[k * 2]!) * t, q[k * 2 + 1]! + (y1 - q[k * 2 + 1]!) * t); }
  return out;
}
export function length(p: readonly number[], shut = false): number { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!); return shut ? l + Math.hypot(p[0]! - p[p.length - 2]!, p[1]! - p[p.length - 1]!) : l; }
export function box(p: readonly number[]) { let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]!); x1 = Math.max(x1, p[i]!); y0 = Math.min(y0, p[i + 1]!); y1 = Math.max(y1, p[i + 1]!); } return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 }; }
/** How far apart the two ends are, 0 when they meet, against the size of the whole. Whoever overshoots has closed it too. */
export function gap(p: readonly number[]): number { const q = even(p), b = box(q), k = 8; let g = Infinity; for (let i = 0; i < k; i++) for (let j = N - k; j < N; j++) g = Math.min(g, Math.hypot(q[i * 2]! - q[j * 2]!, q[i * 2 + 1]! - q[j * 2 + 1]!)); return g / Math.max(1, Math.max(b.w, b.h)); }
/** centre and size: middle on zero, mean square distance one */
function norm(p: readonly number[]): { q: number[]; x: number; y: number; r: number } { const n = p.length >> 1; let x = 0, y = 0; for (let i = 0; i < n; i++) { x += p[i * 2]!; y += p[i * 2 + 1]!; } x /= n; y /= n; let r = 0; for (let i = 0; i < n; i++) r += (p[i * 2]! - x) ** 2 + (p[i * 2 + 1]! - y) ** 2; r = Math.sqrt(r / n) || 1; return { q: p.map((v, i) => (v - (i % 2 ? y : x)) / r), x, y, r }; }
const wrap = (a: number) => a - TAU * Math.round(a / TAU);

/** the nearest place on a line to one point, looking only at pieces from `a` to `b` */
const HIT = { x: 0, y: 0, d: 0 };
function near(px: number, py: number, l: readonly number[], a: number, b: number, shut: boolean) {
  const n = l.length >> 1; HIT.d = Infinity;
  for (let i = a; i <= b; i++) { let j = i, k = i + 1; if (shut) { j = ((i % n) + n) % n; k = (j + 1) % n; } else if (i < 0 || k >= n) continue; const x0 = l[j * 2]!, y0 = l[j * 2 + 1]!, dx = l[k * 2]! - x0, dy = l[k * 2 + 1]! - y0, m = dx * dx + dy * dy, t = m > 0 ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / m)) : 0, x = x0 + dx * t, y = y0 + dy * t, d = (px - x) ** 2 + (py - y) ** 2; if (d < HIT.d) { HIT.d = d; HIT.x = x; HIT.y = y; } }
}
/** where the line is missing rather than wrong, the shape has to stretch to one of its ends. That is a smaller sin */
const near2 = (x: number, y: number, a: readonly number[]) => ((x === a[0] && y === a[1]) || (x === a[a.length - 2] && y === a[a.length - 1]) ? 0.45 : 1);
/** turn, size and place that bring the points A onto the points B */
function solve(A: readonly number[], B: readonly number[], turn: number) {
  const n = A.length >> 1; let ax = 0, ay = 0, bx = 0, by = 0; for (let i = 0; i < n; i++) { ax += A[i * 2]!; ay += A[i * 2 + 1]!; bx += B[i * 2]!; by += B[i * 2 + 1]!; } ax /= n; ay /= n; bx /= n; by /= n;
  let dot = 0, cr = 0, sq = 0; for (let i = 0; i < n; i++) { const x = A[i * 2]! - ax, y = A[i * 2 + 1]! - ay, u = B[i * 2]! - bx, v = B[i * 2 + 1]! - by; dot += x * u + y * v; cr += x * v - y * u; sq += x * x + y * y; }
  const a = Math.max(-turn, Math.min(turn, wrap(Math.atan2(cr, dot)))), s = Math.max(0.5, Math.min(2, (dot * Math.cos(a) + cr * Math.sin(a)) / (sq || 1))), c = Math.cos(a) * s, k = Math.sin(a) * s;
  return { a, s, c, k, x: bx - (c * ax - k * ay), y: by - (k * ax + c * ay) };
}
type Way = ReturnType<typeof solve>;
const put = (m: Way, p: readonly number[]) => { const o: number[] = []; for (let i = 0; i < p.length; i += 2) o.push(m.c * p[i]! - m.k * p[i + 1]! + m.x, m.k * p[i]! + m.c * p[i + 1]! + m.y); return o; };

/** One line against one closed shape. `turn` is how far it may lean, `ease` how much more may be wrong with a difficult one. */
export function fit(line: readonly number[], shape: readonly number[], turn = TURN, ease = 1, quick = false): Fit {
  const L = norm(even(line)), S = norm(even(shape, N, true)), a = L.q, tries: { e: number; m: Way; t: number[] }[] = [];
  for (const dir of [1, -1]) for (let o = 0; o < N; o += quick ? 4 : 2) {
    const t: number[] = []; for (let i = 0; i < N; i++) { const j = (((o + dir * i) % N) + N) % N; t.push(S.q[j * 2]!, S.q[j * 2 + 1]!); }
    const m = solve(t, a, turn), q = put(m, t); let e = 0; for (let i = 0; i < N * 2; i++) e += (q[i]! - a[i]!) ** 2; tries.push({ e, m, t });
  }
  tries.sort((x, y) => x.e - y.e); let best = Infinity, gold: number[] = [], size = 1; const W = 9;
  for (const { m: m0, t } of tries.slice(0, quick ? 1 : 5)) {
    let m = m0, q = put(m, t);
    for (let pass = 0; pass < (quick ? 2 : 4); pass++) {
      const A: number[] = [], B: number[] = [], ic = m.c / (m.s * m.s), ik = m.k / (m.s * m.s); let e1 = 0, e2 = 0;
      for (let i = 0; i < N; i++) {
        near(a[i * 2]!, a[i * 2 + 1]!, q, i - W, i + W, true); e1 += HIT.d; { const x = HIT.x - m.x, y = HIT.y - m.y; A.push(ic * x + ik * y, -ik * x + ic * y); B.push(a[i * 2]!, a[i * 2 + 1]!); }
        near(q[i * 2]!, q[i * 2 + 1]!, a, i < W ? 0 : i - W, i >= N - W ? N : i + W, false); { const d1 = HIT.d, x1 = HIT.x, y1 = HIT.y; if (i < W) near(q[i * 2]!, q[i * 2 + 1]!, a, N - W, N, false); else if (i >= N - W) near(q[i * 2]!, q[i * 2 + 1]!, a, 0, W, false); if (HIT.d > d1) { HIT.d = d1; HIT.x = x1; HIT.y = y1; } } { const f = near2(HIT.x, HIT.y, a); e2 += HIT.d * f; } A.push(t[i * 2]!, t[i * 2 + 1]!); B.push(HIT.x, HIT.y);
      }
      const d = Math.sqrt((e1 + e2) / (2 * N)) / m.s; if (d < best) { best = d; gold = q; size = m.s; }
      m = solve(A, B, turn); q = put(m, t);
    }
  }
  const hole = gap(line), b = box(line); // counted with every tremble in it, and as if the ends had met: a hole has its own price
  const long = (length(line) + (hole < 0.7 ? hole * Math.max(b.w, b.h) : 0)) / (L.r * length(S.q, true) * size), over = Math.max(0, Math.abs(Math.log(Math.max(0.05, long))) - 0.05), open = Math.max(0, hole - 0.04);
  const sum = best * 1.0 + over * 0.25 + open * 0.05;
  // a careful grown up is out by 0.03, a child by 0.08, a potato by 0.15
  const pc = Math.max(3, Math.min(99, 100 * Math.exp(-((sum / (0.172 * ease)) ** 1.35))));
  return { pc, d: best, long, gold: gold.map((v, i) => v * L.r + (i % 2 ? L.y : L.x)) };
}
/** Somebody whose time ran out has drawn a good piece of the shape. Which piece, how well, and how much of the whole is it? */
export function piece(line: readonly number[], shape: readonly number[], ease = 1): Fit {
  const L = norm(even(line)), S = norm(even(shape, 128, true)).q, a = L.q; let best = Infinity, at = 0, m0: Way | null = null, share = 0;
  for (let f = 0.3; f < 0.96; f += 0.05) for (const dir of [1, -1]) for (let o = 0; o < 128; o += 4) {
    const t: number[] = []; for (let i = 0; i < N; i++) { const j = (((o + dir * Math.round((i * f * 128) / (N - 1))) % 128) + 128) % 128; t.push(S[j * 2]!, S[j * 2 + 1]!); }
    const m = solve(t, a, TURN), q = put(m, t); let e = 0; for (let i = 0; i < N * 2; i++) e += (q[i]! - a[i]!) ** 2; const d = Math.sqrt(e / N) / m.s; if (d < best) { best = d; at = f; m0 = m; share = f; }
  }
  const pc = Math.max(3, 100 * Math.exp(-((best / (0.172 * ease)) ** 1.35)) * (0.85 * at)); return { pc, d: best, long: share, gold: put(m0!, even(S, N)).map((v, i) => v * L.r + (i % 2 ? L.y : L.x)) };
}
/** Several ways to draw the same thing: the one that suits the line best counts. */
export const match = (line: readonly number[], shapes: readonly (readonly number[])[], ease = 1): Fit => [...shapes.map(s => fit(line, s, TURN, ease)), ...(gap(line) > 0.22 ? shapes.map(s => piece(line, s, ease)) : [])].reduce((a, b) => (b.pc > a.pc ? b : a));

/** Where a line first runs across itself, as a share of its length, or 1. Meeting your own beginning at the very end is an arrival and not a crossing, and neither is a little hook where the finger landed. */
export function crossing(p: readonly number[]): number {
  for (let j = 7; j < N - 1; j++) for (let i = 0; i < j - 6; i++) {
    if (i < 9 && j > N - 12) continue; const x = p[i * 2]!, y = p[i * 2 + 1]!, u = p[j * 2]!, v = p[j * 2 + 1]!, ax = p[i * 2 + 2]! - x, ay = p[i * 2 + 3]! - y, bx = p[j * 2 + 2]! - u, by = p[j * 2 + 3]! - v, n = ax * by - ay * bx; if (Math.abs(n) < 1e-9) continue;
    const s = ((u - x) * by - (v - y) * bx) / n, t = ((u - x) * ay - (v - y) * ax) / n; if (s >= 0 && s <= 1 && t >= 0 && t <= 1) return (j + t) / (N - 1);
  }
  return 1;
}

// ---------------------------------------------------------------- the shapes
/** A smooth line round some points. A point that is there twice is a corner. */
function round(...p: number[]): number[] {
  const n = p.length >> 1, out: number[] = [], at = (i: number) => { const j = ((i % n) + n) % n; return [p[j * 2]!, p[j * 2 + 1]!] as const; };
  for (let i = 0; i < n; i++) { const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); if (b[0] === c[0] && b[1] === c[1]) continue; for (let k = 0; k < 6; k++) { const t = k / 6, f = (w: 0 | 1) => 0.5 * (2 * b[w] + (c[w] - a[w]) * t + (2 * a[w] - 5 * b[w] + 4 * c[w] - d[w]) * t * t + (3 * b[w] - a[w] - 3 * c[w] + d[w]) * t * t * t); out.push(f(0), f(1)); } }
  return out;
}
const ring = (rx: number, ry: number, f: (a: number) => number = () => 1) => Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * TAU, r = f(a); return [500 + Math.sin(a) * rx * r, 500 - Math.cos(a) * ry * r]; }).flat();
const burst = (n: number, inner: number, r = 420) => Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * TAU, q = i % 2 ? r * inner : r; return [500 + Math.sin(a) * q, 520 - Math.cos(a) * q]; }).flat();
const mirror = (half: number[]) => { const o = [...half]; for (let i = half.length - 2; i >= 0; i -= 2) o.push(1000 - half[i]!, half[i + 1]!); return o; };

export interface Shape { id: string; /** as in "a perfect swan" */ name: string; /** what goes on the phone */ ask: string; ways: number[][]; /** seconds, against a circle */ slow: number }
export const judge = (line: readonly number[], s: Shape): Fit => match(line, s.ways, 1 + (s.slow - 1) * 0.6);
const S = (id: string, name: string, ask: string, slow: number, ...ways: number[][]): Shape => ({ id, name, ask, slow, ways });
export const CIRCLE = S('circle', 'circle', 'Draw a circle!', 1, ring(400, 400));
export const PLAIN: Shape[] = [
  // with or without the lines through the middle: everybody learnt the other one
  S('star', 'star', 'Draw the star!', 1.15, burst(5, 0.42), burst(5, 0.52), Array.from({ length: 5 }, (_, i) => { const a = (i * 2 / 5) * TAU; return [500 + Math.sin(a) * 420, 520 - Math.cos(a) * 420]; }).flat()),
  S('heart', 'heart', 'Draw the heart!', 1.1, Array.from({ length: 72 }, (_, i) => { const t = (i / 72) * TAU; return [500 + 25.5 * 16 * Math.sin(t) ** 3, 470 - 25.5 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; }).flat()),
  S('fish', 'fish', 'Draw the fish!', 1.15, round(920, 260, 920, 260, 700, 480, 480, 670, 280, 680, 90, 500, 90, 500, 280, 320, 480, 330, 700, 520, 920, 740, 920, 740, 870, 500)),
  S('house', 'house', 'Draw the house!', 1.15, [500, 90, 900, 440, 790, 440, 790, 890, 210, 890, 210, 440, 100, 440], [500, 90, 840, 440, 840, 890, 160, 890, 160, 440]),
];
export const SILLY: Shape[] = [
  S('swan', 'swan', 'Draw the swan!', 1.5, round(900, 370, 900, 370, 740, 500, 580, 510, 460, 490, 420, 380, 450, 260, 410, 160, 320, 120, 240, 160, 110, 250, 110, 250, 260, 260, 330, 260, 340, 340, 280, 450, 230, 580, 280, 730, 420, 810, 620, 810, 800, 720, 880, 560)),
  S('teapot', 'teapot', 'Draw the teapot!', 1.5, round(500, 150, 560, 200, 530, 270, 680, 330, 740, 400, 860, 360, 940, 460, 880, 600, 740, 640, 660, 790, 660, 790, 330, 790, 330, 790, 240, 640, 150, 520, 50, 330, 50, 330, 170, 330, 170, 330, 260, 440, 320, 330, 470, 270, 440, 200)),
  S('moose', 'moose', 'Draw the moose!', 1.5, round(...mirror([500, 400, 430, 390, 360, 330, 350, 150, 350, 150, 280, 270, 210, 110, 210, 110, 170, 270, 60, 170, 60, 170, 90, 360, 220, 470, 380, 480, 400, 600, 370, 760, 400, 890, 500, 930]))),
  S('reggie', 'Sir Reginald', 'Draw Sir Reginald!', 1.5, round(350, 80, 350, 80, 690, 80, 690, 80, 690, 330, 690, 330, 810, 330, 810, 330, 810, 400, 810, 400, 710, 400, 740, 600, 690, 800, 560, 920, 420, 890, 390, 790, 250, 860, 110, 740, 110, 740, 260, 700, 200, 620, 230, 530, 320, 490, 330, 400, 230, 400, 230, 400, 230, 330, 230, 330, 350, 330, 350, 330)),
  S('camel', 'camel', 'Draw the camel!', 1.5, round(90, 300, 180, 220, 290, 260, 320, 420, 390, 450, 460, 270, 530, 440, 590, 440, 670, 270, 750, 450, 850, 540, 840, 860, 840, 860, 730, 860, 730, 860, 710, 670, 450, 680, 430, 860, 430, 860, 320, 860, 320, 860, 310, 660, 220, 540, 190, 390, 110, 380)),
];
/** What it might have been instead. Sir Reginald consults his papers. */
export const ELSE: { name: string; p: number[] }[] = [
  { name: 'egg', p: ring(310, 430, a => 1 - 0.1 * Math.cos(a)) }, { name: 'potato', p: ring(420, 300, a => 1 + 0.1 * Math.sin(2 * a + 1) + 0.07 * Math.sin(3 * a + 2)) },
  { name: 'pear', p: round(500, 90, 610, 170, 630, 350, 760, 560, 730, 800, 500, 900, 270, 800, 240, 560, 370, 350, 390, 170) },
  { name: 'boot', p: round(300, 80, 300, 80, 580, 80, 580, 80, 590, 500, 860, 640, 900, 860, 900, 860, 280, 860, 280, 860, 320, 480) },
  { name: 'banana', p: round(180, 180, 270, 170, 330, 420, 500, 600, 800, 660, 850, 740, 700, 830, 420, 780, 220, 560) }, { name: 'sausage', p: ring(450, 130) },
  { name: 'cloud', p: round(180, 700, 90, 580, 200, 460, 260, 320, 440, 340, 560, 220, 720, 330, 740, 440, 900, 500, 910, 660, 800, 720, 500, 700) }, { name: 'mitten', p: round(330, 880, 330, 880, 330, 600, 150, 500, 170, 390, 330, 430, 360, 170, 520, 100, 680, 180, 700, 500, 680, 880, 680, 880) },
  { name: 'bean', p: round(300, 160, 480, 200, 520, 380, 510, 560, 640, 700, 600, 860, 420, 890, 260, 720, 200, 480, 200, 260) }, { name: 'slice of toast', p: round(170, 230, 330, 140, 670, 140, 830, 230, 780, 400, 780, 860, 780, 860, 220, 860, 220, 860, 220, 400) },
  { name: 'carrot', p: round(330, 100, 500, 60, 670, 100, 680, 240, 500, 940, 500, 940, 320, 240) }, { name: 'pair of trousers', p: [280, 100, 720, 100, 800, 900, 590, 900, 500, 380, 410, 900, 200, 900] },
  { name: 'splendid hat', p: round(120, 720, 120, 640, 320, 640, 320, 640, 330, 260, 500, 200, 670, 260, 680, 640, 680, 640, 880, 640, 880, 720, 500, 780) }, { name: 'tent', p: [500, 120, 900, 820, 100, 820] },
];
/** the silly thing that a line looks most like, turned any way up */
export function lookalike(line: readonly number[], not: readonly string[] = []): string { if (gap(line) > 0.75 && length(line) < 2.4 * Math.max(box(line).w, box(line).h)) return 'worm'; let b = 0, n = 'potato'; for (const e of ELSE) if (!not.includes(e.name)) { const f = fit(line, e.p, 0.7, 1, true).pc; if (f > b) { b = f; n = e.name; } } return n; }
