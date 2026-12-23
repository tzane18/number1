import { Rng } from '../../shared/rng';

/**
 * The cakes, as flat outlines in a 1000 square with y pointing down, and the sums that divide them.
 * The TV and the phones both use this file, so everybody cuts exactly the cake they can see.
 */
export interface Recipe { id: string; what: string; pts: number[]; soft: boolean; icing: string; side: string; dots: string[]; face?: (g: CanvasRenderingContext2D) => void }

const TAU = Math.PI * 2, INK = '#1d1a26';
const ring = (n: number, f: (a: number) => [number, number]) => { const p: number[] = []; for (let i = 0; i < n; i++) p.push(...f((i / n) * TAU)); return p; };
const eye = (g: CanvasRenderingContext2D, x: number, y: number, r: number, dx = 0.2, dy = 0.25) => { g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = Math.max(7, r * 0.2); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(x + r * dx, y + r * dy, r * 0.48, 0, 7); g.fill(); };
const line = (g: CanvasRenderingContext2D, c: string, w: number, ...p: number[]) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i]!, p[i + 1]!, (p[i]! + p[i + 2]!) / 2, (p[i + 1]! + p[i + 3]!) / 2); g.lineTo(p[p.length - 2]!, p[p.length - 1]!); g.stroke(); };
const blob = (g: CanvasRenderingContext2D, c: string, x: number, y: number, rx: number, ry = rx, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); };
const berry = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => { blob(g, '#c3202c', x, y, r); blob(g, '#ef4a4a', x - r * 0.12, y - r * 0.12, r * 0.78); blob(g, '#ffd0c8', x - r * 0.35, y - r * 0.4, r * 0.2); };

export const CAKES: Record<string, Recipe> = {
  bitten: { id: 'bitten', what: 'a birthday cake with a bite missing', soft: false, icing: '#f79ab8', side: '#e8779b', dots: ['#fff', '#ffd34d', '#5cb8d6'], pts: (() => { const p: number[] = []; for (let i = 0; i <= 54; i++) { const a = -0.36 + (i / 54) * (TAU - 0.62); p.push(500 + Math.cos(a) * 400, 500 + Math.sin(a) * 400); } for (const [x, y] of [[735, 270], [690, 330], [640, 335], [655, 400], [735, 420], [800, 370]] as const) p.push(x, y); return p; })(), face: g => { eye(g, 380, 420, 52); eye(g, 540, 430, 46); line(g, INK, 18, 340, 590, 440, 690, 600, 600); berry(g, 500, 180, 46); berry(g, 220, 640, 46); berry(g, 690, 740, 46); } },
  heart: { id: 'heart', what: 'a heart', soft: false, icing: '#ef5a6a', side: '#cf3d50', dots: ['#fff', '#ffc9d4', '#ffd34d'], pts: ring(70, a => [500 + 26.5 * 16 * Math.sin(a) ** 3, 470 - 26.5 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]), face: g => { line(g, '#fff', 26, 250, 330, 300, 250, 380, 250); berry(g, 500, 420, 50); berry(g, 500, 740, 38); } },
  swan: { id: 'swan', what: 'a swan', soft: true, icing: '#fff3dd', side: '#ead2a8', dots: ['#f79ab8', '#ffd34d', '#a9dfc4'], pts: [90, 262, 180, 190, 280, 130, 372, 200, 350, 360, 400, 490, 540, 480, 700, 500, 880, 360, 930, 420, 880, 640, 760, 800, 520, 850, 300, 780, 210, 620, 236, 440, 250, 320, 180, 300], face: g => { g.fillStyle = '#ff9a3d'; g.beginPath(); g.moveTo(60, 270); g.lineTo(195, 150); g.lineTo(215, 330); g.fill(); eye(g, 282, 218, 34); line(g, '#eab27c', 20, 480, 610, 640, 720, 800, 560); line(g, '#eab27c', 20, 440, 690, 600, 790, 740, 690); } },
  boot: { id: 'boot', what: 'a boot', soft: true, icing: '#7a4a32', side: '#5d3524', dots: ['#ffd34d', '#fff', '#f79ab8'], pts: [310, 110, 620, 110, 640, 290, 620, 500, 760, 590, 900, 690, 900, 850, 640, 870, 330, 860, 290, 700, 330, 450], face: g => { g.fillStyle = '#fff3dd'; g.fillRect(200, 60, 560, 130); for (let i = 0; i < 4; i++) { line(g, '#ffd34d', 18, 470, 300 + i * 90, 640, 270 + i * 90); } berry(g, 780, 740, 40); } },
  teapot: { id: 'teapot', what: 'a teapot', soft: true, icing: '#7cc4dc', side: '#559fba', dots: ['#fff', '#f79ab8', '#ffd34d'], pts: [500, 130, 560, 190, 570, 250, 690, 310, 760, 370, 880, 350, 950, 470, 890, 620, 760, 660, 700, 790, 600, 840, 400, 840, 300, 780, 240, 660, 150, 540, 60, 390, 140, 340, 240, 440, 300, 350, 330, 300, 430, 250, 440, 190], face: g => { line(g, '#fff', 20, 330, 330, 500, 370, 690, 330); eye(g, 420, 520, 52); eye(g, 580, 520, 46); line(g, INK, 16, 420, 650, 500, 710, 590, 645); blob(g, '#e3f4fa', 860, 490, 38, 56); berry(g, 500, 180, 40); } },
  nowhere: { id: 'nowhere', what: 'a map of nowhere', soft: false, icing: '#8fce7c', side: '#5fa552', dots: ['#fff', '#ffd34d', '#ef5a6a'], pts: [170, 250, 330, 140, 460, 260, 610, 110, 830, 160, 770, 350, 930, 500, 740, 590, 800, 830, 570, 740, 430, 900, 330, 690, 110, 720, 250, 480], face: g => { line(g, '#5cb8d6', 34, 330, 140, 420, 420, 610, 480, 570, 740); for (const [x, y] of [[650, 270], [720, 330], [680, 390]] as const) { g.fillStyle = '#8b5a34'; g.beginPath(); g.moveTo(x - 50, y + 40); g.lineTo(x, y - 50); g.lineTo(x + 50, y + 40); g.fill(); } line(g, '#d8392f', 26, 240, 560, 310, 640); line(g, '#d8392f', 26, 310, 560, 240, 640); } },
  star: { id: 'star', what: 'a star', soft: false, icing: '#ffcf45', side: '#e0a21f', dots: ['#fff', '#ef5a6a', '#2f56d8'], pts: (() => { const p: number[] = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * TAU, r = i % 2 ? 215 : 450; p.push(500 + Math.cos(a) * r, 530 + Math.sin(a) * r); } return p; })(), face: g => { eye(g, 430, 480, 50); eye(g, 575, 480, 56); line(g, INK, 18, 430, 610, 500, 670, 580, 600); } },
  fish: { id: 'fish', what: 'a fish', soft: true, icing: '#ff9a5a', side: '#dd7434', dots: ['#fff', '#ffd34d', '#1fa7c9'], pts: [90, 500, 220, 330, 430, 240, 620, 340, 740, 430, 900, 250, 940, 330, 880, 510, 940, 700, 890, 770, 730, 600, 600, 700, 420, 770, 220, 680], face: g => { eye(g, 270, 440, 56); line(g, INK, 16, 110, 560, 190, 600, 240, 560); for (const x of [420, 540]) line(g, '#fff', 18, x, 350, x + 70, 500, x, 650); } },
  banana: { id: 'banana', what: 'a banana', soft: true, icing: '#ffe05a', side: '#d9b02c', dots: ['#fff', '#8b5a34', '#ef5a6a'], pts: [120, 180, 200, 170, 270, 380, 440, 560, 660, 610, 860, 540, 920, 610, 840, 760, 620, 850, 380, 800, 190, 640, 100, 400], face: g => { line(g, '#c9971e', 16, 170, 300, 300, 620, 560, 740, 850, 650); blob(g, '#8b5a34', 150, 175, 50, 30); blob(g, '#8b5a34', 905, 590, 30, 50); eye(g, 420, 660, 40); eye(g, 520, 690, 36); } },
  rabbit: { id: 'rabbit', what: 'a jelly that will not stand still', soft: true, icing: '#ff6f91', side: '#d9486e', dots: ['#ffb3c6', '#ffd1dc'], pts: [330, 420, 260, 250, 290, 90, 380, 90, 440, 240, 460, 350, 540, 350, 560, 240, 620, 90, 710, 90, 740, 250, 670, 420, 750, 540, 820, 690, 870, 890, 500, 920, 130, 890, 180, 690, 250, 540], face: g => { eye(g, 410, 520, 66, 0.1, 0.3); eye(g, 590, 520, 58, -0.1, 0.3); blob(g, '#fff', 500, 620, 34, 24); line(g, INK, 15, 420, 680, 500, 740, 580, 680); line(g, '#ffc2d0', 26, 230, 820, 270, 660, 330, 580); } },
  ghost: { id: 'ghost', what: 'a pudding that is trying to leave', soft: true, icing: '#b89af0', side: '#8f6fd0', dots: ['#e3d5ff', '#fff'], pts: [500, 90, 700, 160, 810, 370, 840, 640, 880, 890, 750, 830, 630, 920, 500, 840, 370, 920, 250, 830, 120, 890, 160, 640, 190, 370, 300, 160], face: g => { eye(g, 400, 380, 68, 0.1, -0.2); eye(g, 590, 380, 60, 0.1, -0.2); blob(g, INK, 500, 570, 60, 84); blob(g, '#ef5a6a', 500, 615, 40, 34); line(g, '#e3d5ff', 26, 270, 300, 330, 220, 420, 180); } },
};

const outlines = new Map<string, number[]>();
/** The exact edge of a cake: corners rounded off, points close together. */
export function outline(id: string): number[] {
  const had = outlines.get(id); if (had) return had;
  const r = CAKES[id] ?? CAKES.heart!, p = r.pts, n = p.length / 2, out: number[] = [], X = (i: number) => p[((i + n) % n) * 2]!, Y = (i: number) => p[((i + n) % n) * 2 + 1]!;
  if (r.soft) for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) { const t = k / 6, f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); out.push(f(X(i - 1), X(i), X(i + 1), X(i + 2)), f(Y(i - 1), Y(i), Y(i + 1), Y(i + 2))); }
  else if (n > 40) out.push(...p);
  // straight edges, corners nibbled round
  else for (let i = 0; i < n; i++) for (const k of [0.14, 0.05, -0.05, -0.14]) { const q = k > 0 ? i - 1 : i + 1, m = Math.abs(k), c = m < 0.1 ? 0.82 : 1; out.push(X(i) + (X(q) - X(i)) * m * c, Y(i) + (Y(q) - Y(i)) * m * c); }
  outlines.set(id, out); return out;
}

export function area(p: number[]): number { let a = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; a += p[i]! * p[j + 1]! - p[j]! * p[i + 1]!; } return a / 2; }

/** Which side of the line through (x0,y0) and (x1,y1) a point is on. Positive is the first piece. */
export const sideOf = (c: number[], x: number, y: number) => (c[2]! - c[0]!) * (y - c[1]!) - (c[3]! - c[1]!) * (x - c[0]!);

/** Cut an outline along an endless straight line. Awkward shapes can fall into several bits on each side. */
export function slice(p: number[], c: number[]): [number[][], number[][]] {
  const n = p.length / 2, L = Math.hypot(c[2]! - c[0]!, c[3]! - c[1]!) || 1, ux = (c[2]! - c[0]!) / L, uy = (c[3]! - c[1]!) / L;
  const d: number[] = []; for (let i = 0; i < n; i++) { const v = sideOf(c, p[i * 2]!, p[i * 2 + 1]!) / L; d.push(Math.abs(v) < 1e-5 ? 1e-5 : v); }
  const cross: { x: number; y: number; at: number; k: number }[] = [], ringPts: { x: number; y: number; s: number; c?: number }[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x = p[i * 2]!, y = p[i * 2 + 1]!; ringPts.push({ x, y, s: d[i]! > 0 ? 1 : -1 });
    if (d[i]! > 0 !== d[j]! > 0) { const t = d[i]! / (d[i]! - d[j]!), qx = x + (p[j * 2]! - x) * t, qy = y + (p[j * 2 + 1]! - y) * t; ringPts.push({ x: qx, y: qy, s: 0, c: cross.length }); cross.push({ x: qx, y: qy, at: (qx - c[0]!) * ux + (qy - c[1]!) * uy, k: ringPts.length - 1 }); }
  }
  if (!cross.length) return d[0]! > 0 ? [[p], []] : [[], [p]];
  const by = cross.map((_, i) => i).sort((a, b) => cross[a]!.at - cross[b]!.at), mate: number[] = []; by.forEach((q, i) => { mate[q] = by[i ^ 1]!; });
  const res: [number[][], number[][]] = [[], []], N = ringPts.length;
  for (const s of [1, -1]) {
    const used = new Set<number>();
    for (let q = 0; q < cross.length; q++) {
      if (used.has(q) || ringPts[(cross[q]!.k + 1) % N]!.s !== s) continue;
      const out: number[] = []; let at = q;
      for (let guard = 0; guard < cross.length + 1 && !used.has(at); guard++) {
        used.add(at); out.push(cross[at]!.x, cross[at]!.y);
        let i = (cross[at]!.k + 1) % N; while (ringPts[i]!.c === undefined) { out.push(ringPts[i]!.x, ringPts[i]!.y); i = (i + 1) % N; }
        out.push(ringPts[i]!.x, ringPts[i]!.y); at = mate[ringPts[i]!.c!]!;
      }
      if (out.length >= 6 && Math.abs(area(out)) > 4) res[s > 0 ? 0 : 1].push(out);
    }
  }
  return res;
}
/** How much of the cake lies on the first side of the cut, 0 to 1. */
export function share(p: number[], c: number[]): number { const [a] = slice(p, c); return Math.min(1, Math.max(0, a.reduce((s, q) => s + Math.abs(area(q)), 0) / Math.abs(area(p)))); }
/** Find the cut in one direction that gives exactly this share. Robots and the perfect answer use it. */
export function perfect(p: number[], ang: number, want: number): number[] {
  const ux = Math.cos(ang), uy = Math.sin(ang), at = (o: number) => [500 - uy * o - ux * 700, 500 + ux * o - uy * 700, 500 - uy * o + ux * 700, 500 + ux * o + uy * 700];
  let lo = -720, hi = 720; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (share(p, at(m)) > want) lo = m; else hi = m; } return at((lo + hi) / 2);
}

/** Icing, sprinkles and a face, painted over the whole square. The caller clips it to the shape. */
export function decorate(g: CanvasRenderingContext2D, id: string) {
  const r = CAKES[id] ?? CAKES.heart!, p = outline(id), q = new Rng(9);
  g.fillStyle = r.icing; g.fillRect(-60, -60, 1120, 1120);
  g.lineJoin = g.lineCap = 'round';
  const path = () => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); };
  path(); g.lineWidth = 96; g.strokeStyle = r.side; g.globalAlpha = 0.28; g.stroke(); g.globalAlpha = 1;
  for (let i = 0; i < 95; i++) { const x = q.range(60, 940), y = q.range(60, 940), a = q.range(0, 3.1); g.strokeStyle = q.pick(r.dots); g.lineWidth = 11; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 20, y + Math.sin(a) * 20); g.stroke(); }
  r.face?.(g);
}

/** What the phone and the TV agree to call each task. */
export interface Order { id: string; want: number; ask: string; sub: string; secs: number; jig: number }
