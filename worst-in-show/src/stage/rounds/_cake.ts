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
  bitten: { id: 'bitten', what: 'Somebody has already had a bite.', soft: false, icing: '#f79ab8', side: '#e8779b', dots: ['#fff', '#ffd34d', '#5cb8d6'], pts: (() => { const p: number[] = []; for (let i = 0; i <= 54; i++) { const a = -0.36 + (i / 54) * (TAU - 0.62); p.push(500 + Math.cos(a) * 400, 500 + Math.sin(a) * 400); } for (const [x, y] of [[735, 270], [690, 330], [640, 335], [655, 400], [735, 420], [800, 370]] as const) p.push(x, y); return p; })(), face: g => { eye(g, 380, 420, 52); eye(g, 540, 430, 46); line(g, INK, 18, 340, 590, 440, 690, 600, 600); berry(g, 500, 180, 46); berry(g, 220, 640, 46); berry(g, 690, 740, 46); } },
  heart: { id: 'heart', what: 'A heart. Break it nicely.', soft: false, icing: '#ef5a6a', side: '#cf3d50', dots: ['#fff', '#ffc9d4', '#ffd34d'], pts: ring(70, a => [500 + 26.5 * 16 * Math.sin(a) ** 3, 470 - 26.5 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]), face: g => { line(g, '#fff', 26, 250, 330, 300, 250, 380, 250); berry(g, 500, 420, 50); berry(g, 500, 740, 38); } },
  swan: { id: 'swan', what: 'A swan. It looks nervous.', soft: true, icing: '#ffc2d6', side: '#e58aa8', dots: ['#fff', '#ffd34d', '#7fd0a8'], pts: [90, 262, 180, 190, 280, 130, 372, 200, 350, 360, 400, 490, 540, 480, 700, 500, 880, 360, 930, 420, 880, 640, 760, 800, 520, 850, 300, 780, 210, 620, 236, 440, 250, 320, 180, 300], face: g => { g.fillStyle = '#ff9a3d'; g.beginPath(); g.moveTo(60, 270); g.lineTo(195, 150); g.lineTo(215, 330); g.fill(); eye(g, 282, 218, 34); line(g, '#fff', 22, 480, 610, 640, 720, 800, 560); line(g, '#fff', 22, 440, 690, 600, 790, 740, 690); } },
  boot: { id: 'boot', what: 'A boot. Size forty two.', soft: true, icing: '#7a4a32', side: '#5d3524', dots: ['#ffd34d', '#fff', '#f79ab8'], pts: [310, 110, 620, 110, 640, 290, 620, 500, 760, 590, 900, 690, 900, 850, 640, 870, 330, 860, 290, 700, 330, 450], face: g => { g.fillStyle = '#fff3dd'; g.fillRect(200, 60, 560, 130); for (let i = 0; i < 4; i++) { line(g, '#ffd34d', 18, 470, 300 + i * 90, 640, 270 + i * 90); } berry(g, 780, 740, 40); } },
  teapot: { id: 'teapot', what: 'A teapot. Do not pour it.', soft: true, icing: '#7cc4dc', side: '#559fba', dots: ['#fff', '#f79ab8', '#ffd34d'], pts: [500, 130, 560, 190, 570, 250, 690, 310, 760, 370, 880, 350, 950, 470, 890, 620, 760, 660, 700, 790, 600, 840, 400, 840, 300, 780, 240, 660, 150, 540, 60, 390, 140, 340, 240, 440, 300, 350, 330, 300, 430, 250, 440, 190], face: g => { line(g, '#fff', 20, 330, 330, 500, 370, 690, 330); eye(g, 420, 520, 52); eye(g, 580, 520, 46); line(g, INK, 16, 420, 650, 500, 710, 590, 645); blob(g, '#e3f4fa', 860, 490, 38, 56); berry(g, 500, 180, 40); } },
  nowhere: { id: 'nowhere', what: 'A map. Nobody knows of where.', soft: false, icing: '#8fce7c', side: '#5fa552', dots: ['#fff', '#ffd34d', '#ef5a6a'], pts: [170, 250, 330, 140, 460, 260, 610, 110, 830, 160, 770, 350, 930, 500, 740, 590, 800, 830, 570, 740, 430, 900, 330, 690, 110, 720, 250, 480], face: g => { line(g, '#5cb8d6', 34, 330, 140, 420, 420, 610, 480, 570, 740); for (const [x, y] of [[650, 270], [720, 330], [680, 390]] as const) { g.fillStyle = '#8b5a34'; g.beginPath(); g.moveTo(x - 50, y + 40); g.lineTo(x, y - 50); g.lineTo(x + 50, y + 40); g.fill(); } line(g, '#d8392f', 26, 240, 560, 310, 640); line(g, '#d8392f', 26, 310, 560, 240, 640); } },
  star: { id: 'star', what: 'A star. It wants more light.', soft: false, icing: '#ffcf45', side: '#e0a21f', dots: ['#fff', '#ef5a6a', '#2f56d8'], pts: (() => { const p: number[] = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * TAU, r = i % 2 ? 215 : 450; p.push(500 + Math.cos(a) * r, 530 + Math.sin(a) * r); } return p; })(), face: g => { eye(g, 430, 480, 50); eye(g, 575, 480, 56); line(g, INK, 18, 430, 610, 500, 670, 580, 600); } },
  fish: { id: 'fish', what: 'A fish. It is not fish flavoured.', soft: true, icing: '#ff9a5a', side: '#dd7434', dots: ['#fff', '#ffd34d', '#1fa7c9'], pts: [90, 500, 220, 330, 430, 240, 620, 340, 740, 430, 900, 250, 940, 330, 880, 510, 940, 700, 890, 770, 730, 600, 600, 700, 420, 770, 220, 680], face: g => { eye(g, 270, 440, 56); line(g, INK, 16, 110, 560, 190, 600, 240, 560); for (const x of [420, 540]) line(g, '#fff', 18, x, 350, x + 70, 500, x, 650); } },
  banana: { id: 'banana', what: 'A banana. It counts as fruit.', soft: true, icing: '#ffe05a', side: '#d9b02c', dots: ['#fff', '#8b5a34', '#ef5a6a'], pts: [120, 180, 200, 170, 270, 380, 440, 560, 660, 610, 860, 540, 920, 610, 840, 760, 620, 850, 380, 800, 190, 640, 100, 400], face: g => { line(g, '#c9971e', 16, 170, 300, 300, 620, 560, 740, 850, 650); blob(g, '#8b5a34', 150, 175, 50, 30); blob(g, '#8b5a34', 905, 590, 30, 50); eye(g, 420, 660, 40); eye(g, 520, 690, 36); } },
  pants: { id: 'pants', what: 'A pair of pants. Clean ones.', soft: false, icing: '#a9d8f2', side: '#7fb4d6', dots: ['#fff', '#ffe05a'], pts: [130, 220, 500, 235, 870, 220, 910, 460, 880, 780, 590, 800, 500, 590, 410, 800, 120, 780, 90, 460], face: g => { g.fillStyle = '#ef5a6a'; g.fillRect(0, 150, 1000, 130); line(g, '#fff', 14, 60, 280, 940, 280); for (const [x, y] of [[250, 420], [420, 520], [620, 420], [770, 540], [230, 660], [720, 690]] as const) { blob(g, '#ef5a6a', x - 20, y, 27); blob(g, '#ef5a6a', x + 20, y, 27); g.beginPath(); g.moveTo(x - 45, y + 10); g.lineTo(x, y + 62); g.lineTo(x + 45, y + 10); g.fill(); } line(g, INK, 14, 500, 290, 512, 420, 500, 560); } },
  moustache: { id: 'moustache', what: 'A moustache. It was attached this morning.', soft: true, icing: '#7a4a32', side: '#4d2a1c', dots: ['#a8714f', '#ffd34d'], pts: [500, 400, 590, 310, 710, 300, 810, 390, 870, 430, 910, 380, 900, 310, 965, 380, 950, 530, 840, 640, 690, 660, 570, 610, 500, 540, 430, 610, 310, 660, 160, 640, 50, 530, 35, 380, 100, 310, 90, 380, 130, 430, 190, 390, 290, 300, 410, 310], face: g => { for (const s of [-1, 1]) for (const [a, b] of [[360, 420], [430, 500], [500, 570]] as const) line(g, '#4d2a1c', 16, 500 + s * 60, a, 500 + s * 220, b - 30, 500 + s * 370, b); berry(g, 500, 440, 46); } },
  dachs: { id: 'dachs', what: 'A dog. The dogs have not noticed yet.', soft: true, icing: '#c98a4b', side: '#9a6230', dots: ['#fff', '#ef5a6a', '#ffd34d'], pts: [70, 480, 90, 380, 200, 330, 290, 390, 360, 470, 560, 460, 780, 460, 870, 400, 920, 260, 965, 290, 950, 470, 900, 580, 900, 760, 810, 770, 780, 650, 580, 665, 400, 660, 390, 770, 300, 780, 270, 650, 220, 570, 120, 560], face: g => { eye(g, 170, 410, 34); blob(g, INK, 85, 480, 34, 28); blob(g, '#8b5a34', 285, 470, 40, 90, 0.2); line(g, INK, 13, 110, 530, 160, 525, 200, 495); line(g, '#ef5a6a', 34, 330, 480, 350, 560, 320, 640); line(g, '#9a6230', 14, 480, 520, 600, 540, 740, 515); } },
  snail: { id: 'snail', what: 'A snail. It took all week to arrive.', soft: true, icing: '#ffc35c', side: '#d98f2e', dots: ['#fff', '#ef5a6a', '#8a3fd1'], pts: [70, 420, 90, 270, 140, 270, 150, 400, 200, 400, 210, 280, 262, 285, 262, 440, 300, 560, 350, 400, 470, 250, 650, 220, 800, 310, 870, 480, 830, 660, 950, 770, 900, 820, 500, 815, 230, 815, 110, 700, 65, 540], face: g => { const p: number[] = []; for (let i = 0; i < 40; i++) { const a = i * 0.42, r = 30 + i * 5.2; p.push(610 + Math.cos(a) * r, 490 + Math.sin(a) * r); } line(g, '#b4552b', 26, ...p); eye(g, 118, 330, 34); eye(g, 236, 340, 32); line(g, INK, 14, 110, 560, 160, 600, 220, 560); } },
  toilet: { id: 'toilet', what: 'A toilet. The chef misheard.', soft: false, icing: '#a9def3', side: '#3f8fb5', dots: ['#fff', '#ffd34d', '#f79ab8'], pts: [610, 110, 880, 110, 890, 470, 820, 590, 770, 700, 800, 880, 350, 880, 390, 740, 220, 660, 110, 530, 110, 430, 610, 430], face: g => { line(g, '#fff', 34, 60, 500, 640, 500); line(g, INK, 13, 610, 120, 620, 300, 612, 430); blob(g, '#ffc61a', 690, 210, 52, 26); line(g, '#9dbccd', 20, 430, 760, 580, 730, 740, 760); eye(g, 330, 590, 44); eye(g, 470, 600, 40); blob(g, INK, 400, 690, 26, 32); } },
  cactus: { id: 'cactus', what: 'A cactus. Mind the prickly bits.', soft: true, icing: '#58b368', side: '#3a8a4b', dots: ['#fff', '#d6f0c0', '#ffe05a'], pts: [410, 130, 500, 80, 590, 130, 605, 420, 690, 420, 700, 280, 760, 220, 830, 280, 830, 500, 750, 590, 605, 600, 620, 900, 380, 900, 395, 700, 270, 690, 170, 610, 165, 420, 230, 350, 300, 410, 305, 540, 395, 560], face: g => { line(g, '#3a8a4b', 14, 460, 180, 450, 600, 460, 860); line(g, '#3a8a4b', 14, 545, 180, 555, 600, 545, 860); eye(g, 445, 330, 42); eye(g, 550, 330, 38); line(g, INK, 14, 440, 450, 500, 420, 560, 455); blob(g, '#f56fae', 500, 110, 46, 34); berry(g, 765, 265, 32); } },
  octopus: { id: 'octopus', what: 'An octopus. It has eight views on this.', soft: true, icing: '#5fc9b0', side: '#36998a', dots: ['#c8f5ea', '#fff', '#ffe05a'], pts: [500, 80, 690, 130, 790, 280, 770, 440, 860, 560, 950, 700, 890, 780, 780, 660, 750, 850, 660, 920, 600, 740, 500, 910, 400, 740, 340, 920, 250, 850, 220, 660, 110, 780, 50, 700, 140, 560, 230, 440, 210, 280, 310, 130], face: g => { eye(g, 400, 330, 74, 0.2, 0.2); eye(g, 600, 330, 64, -0.2, 0.2); line(g, INK, 18, 420, 500, 500, 470, 580, 505); for (const [x, y] of [[200, 620], [290, 740], [390, 640], [610, 650], [710, 740], [800, 620]] as const) blob(g, '#c8f5ea', x, y, 24); } },
  judge: { id: 'judge', what: 'Sir Reginald. He did not approve this.', soft: false, icing: '#9aa3ad', side: '#6d7782', dots: ['#c3cbd3', '#fff'], pts: [340, 70, 660, 70, 670, 270, 790, 275, 790, 350, 700, 370, 770, 500, 780, 660, 700, 810, 590, 920, 410, 920, 300, 810, 220, 660, 230, 500, 300, 370, 210, 350, 210, 275, 330, 270], face: g => { g.fillStyle = INK; g.fillRect(150, 0, 700, 352); g.fillStyle = '#d8392f'; g.fillRect(150, 205, 700, 62); eye(g, 405, 470, 60, 0.2, 0.3); eye(g, 600, 470, 62, -0.2, 0.3); g.strokeStyle = '#ffc61a'; g.lineWidth = 20; g.beginPath(); g.arc(600, 470, 88, 0, 7); g.stroke(); line(g, '#fff', 44, 500, 610, 400, 660, 310, 620); line(g, '#fff', 44, 500, 610, 600, 660, 690, 620); line(g, '#fff', 34, 445, 700, 445, 800); line(g, '#fff', 34, 555, 700, 555, 800); blob(g, INK, 500, 590, 40, 28); } },
  rabbit: { id: 'rabbit', what: 'A rabbit that would rather not.', soft: true, icing: '#ff6f91', side: '#d9486e', dots: ['#ffb3c6', '#ffd1dc'], pts: [330, 420, 260, 250, 290, 90, 380, 90, 440, 240, 460, 350, 540, 350, 560, 240, 620, 90, 710, 90, 740, 250, 670, 420, 750, 540, 820, 690, 870, 890, 500, 920, 130, 890, 180, 690, 250, 540], face: g => { eye(g, 410, 520, 66, 0.1, 0.3); eye(g, 590, 520, 58, -0.1, 0.3); blob(g, '#fff', 500, 620, 34, 24); line(g, INK, 15, 420, 680, 500, 740, 580, 680); line(g, '#ffc2d0', 26, 230, 820, 270, 660, 330, 580); } },
  ghost: { id: 'ghost', what: 'A ghost. It has seen the knife.', soft: true, icing: '#b89af0', side: '#8f6fd0', dots: ['#e3d5ff', '#fff'], pts: [500, 90, 700, 160, 810, 370, 840, 640, 880, 890, 750, 830, 630, 920, 500, 840, 370, 920, 250, 830, 120, 890, 160, 640, 190, 370, 300, 160], face: g => { eye(g, 400, 380, 68, 0.1, -0.2); eye(g, 590, 380, 60, 0.1, -0.2); blob(g, INK, 500, 570, 60, 84); blob(g, '#ef5a6a', 500, 615, 40, 34); line(g, '#e3d5ff', 26, 270, 300, 330, 220, 420, 180); } },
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

// ------------------------------------------------------------ things that stand on a cake
/** Something on top of the cake that a cut may ruin. `r` leans it over. */
export interface Top { k: 'candle' | 'bride' | 'groom'; x: number; y: number; r: number }
/** how much bigger than drawn */
const BIG = 1.36;
const ends = (t: Top) => { const s = Math.sin(t.r), c = Math.cos(t.r); return [t.x - s * 84, t.y + c * 84, t.x + s * 84, t.y - c * 84] as const; };
/** Which candles the cut goes through, or both halves of the couple when it parts them. */
export function ruined(tops: Top[], c: number[]): number[] {
  const L = Math.hypot(c[2]! - c[0]!, c[3]! - c[1]!) || 1, out: number[] = [];
  tops.forEach((t, i) => { if (t.k !== 'candle') return; const [ax, ay, bx, by] = ends(t), a = sideOf(c, ax, ay) / L, b = sideOf(c, bx, by) / L; if (a > 0 !== b > 0 || Math.min(Math.abs(a), Math.abs(b)) < 9) out.push(i); });
  const g = tops.findIndex(t => t.k === 'groom'), b = tops.findIndex(t => t.k === 'bride'); if (g >= 0 && b >= 0 && sideOf(c, tops[g]!.x, tops[g]!.y) > 0 !== sideOf(c, tops[b]!.x, tops[b]!.y) > 0) out.push(g, b);
  return out;
}
export const CANDLE = 5, DIVORCE = 10;
/** What that adds to somebody's score. */
export const fine = (tops: Top[], c: number[]) => { const l = ruined(tops, c); return !l.length ? 0 : tops[l[0]!]!.k === 'candle' ? l.length * CANDLE : DIVORCE; };
const within = (p: number[], x: number, y: number) => { let q = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1]! > y !== p[j + 1]! > y && x < ((p[j]! - p[i]!) * (y - p[i + 1]!)) / (p[j + 1]! - p[i + 1]!) + p[i]!) q = !q; return q; };
const room = (p: number[], x: number, y: number) => { if (!within(p, x, y)) return -1; let m = Infinity; for (let i = 0; i < p.length; i += 2) m = Math.min(m, Math.hypot(p[i]! - x, p[i + 1]! - y)); return m; };
/** Put candles or a couple on a cake so that a perfect cut still exists, but not the lazy one. */
export function dress(kind: 'candles' | 'couple', p: number[], want: number, rng: Rng, n = 4): Top[] {
  const angles = Array.from({ length: 18 }, (_, i) => (i / 18) * Math.PI), ideal = angles.flatMap(a => (want === 0.5 ? [want] : [want, 1 - want]).map(w => perfect(p, a, w))), easy = [0, 9].map(i => perfect(p, angles[i]!, want));
  let best: Top[] = [], top = -Infinity;
  for (let go = 0; go < 60; go++) {
    const l: Top[] = [], gap = kind === 'candles' ? 185 : 240, need = Math.max(38, (kind === 'candles' ? 92 : 105) - go * 0.8), m = kind === 'candles' ? n : 2;
    for (let i = 0; i < 260 && l.length < m; i++) { const x = rng.range(90, 910), y = rng.range(120, 880); if (room(p, x, y) < need || l.some(t => Math.hypot(t.x - x, t.y - y) < gap)) continue; const r = kind === 'candles' ? Math.round(rng.range(-0.9, 0.9) * 100) / 100 : 0, up = kind === 'candles' ? 190 : 150, dn = kind === 'candles' ? 90 : 120; if (go < 34 && (!within(p, x + Math.sin(r) * up, y - Math.cos(r) * up) || !within(p, x - Math.sin(r) * dn, y + Math.cos(r) * dn))) continue; l.push({ k: kind === 'candles' ? 'candle' : l.length ? 'bride' : 'groom', x: Math.round(x), y: Math.round(y), r }); }
    if (l.length < Math.min(m, 2)) continue;
    const clean = ideal.filter(c => !fine(l, c)).length / ideal.length, lazy = easy.filter(c => fine(l, c)).length, v = (clean >= 0.16 ? 3 : clean * 6) + lazy + l.length * 0.3 - (clean > 0.6 ? 1 : 0); if (v > top) { top = v; best = l; }
    if (top >= 5 + m * 0.3) break;
  }
  return best;
}
export function drawTop(g: CanvasRenderingContext2D, t: Top) {
  g.save(); g.translate(t.x, t.y); g.rotate(t.r); g.scale(BIG, BIG); g.lineJoin = g.lineCap = 'round'; const body = (c: string, w = 11) => { g.fillStyle = c; g.fill(); g.strokeStyle = INK; g.lineWidth = w; g.stroke(); };
  if (t.k === 'candle') {
    g.beginPath(); g.roundRect(-23, -62, 46, 124, 10); g.save(); g.clip(); g.fillStyle = '#fffdf6'; g.fillRect(-30, -70, 60, 140); g.strokeStyle = ['#e5342b', '#2563d9', '#8a3fd1', '#23994a'][Math.abs(t.x) % 4]!; g.lineWidth = 18; for (let y = -90; y < 90; y += 42) { g.beginPath(); g.moveTo(-34, y + 30); g.lineTo(34, y); g.stroke(); } g.restore();
    g.beginPath(); g.roundRect(-23, -62, 46, 124, 10); g.strokeStyle = INK; g.lineWidth = 11; g.stroke();
    g.beginPath(); g.moveTo(0, -150); g.quadraticCurveTo(44, -92, 0, -66); g.quadraticCurveTo(-44, -92, 0, -150); body('#ffb01f', 9); g.fillStyle = '#fff3b0'; g.beginPath(); g.ellipse(0, -88, 9, 15, 0, 0, 7); g.fill();
  } else {
    const he = t.k === 'groom'; g.beginPath(); if (he) { g.moveTo(-44, 92); g.lineTo(-40, -14); g.lineTo(40, -14); g.lineTo(44, 92); } else { g.moveTo(-80, 92); g.quadraticCurveTo(-30, 40, -26, -14); g.lineTo(26, -14); g.quadraticCurveTo(30, 40, 80, 92); } g.closePath(); body(he ? '#2b2a44' : '#ffffff');
    if (he) { g.beginPath(); g.moveTo(-18, -14); g.lineTo(0, 40); g.lineTo(18, -14); g.fillStyle = '#fff'; g.fill(); g.fillStyle = '#e5342b'; g.beginPath(); g.moveTo(-22, -6); g.lineTo(22, 10); g.lineTo(22, -6); g.lineTo(-22, 10); g.fill(); }
    else { g.beginPath(); g.moveTo(-58, 60); g.quadraticCurveTo(-74, -110, 0, -118); g.quadraticCurveTo(74, -110, 58, 60); g.fillStyle = 'rgba(255,255,255,.75)'; g.fill(); g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); for (const [x, y] of [[-16, 30], [14, 26], [0, 44]] as const) blob(g, '#f56fae', x, y, 17); }
    g.beginPath(); g.arc(0, -56, 44, 0, 7); body(he ? '#ffd9b0' : '#ffe3c8'); eye(g, -16, -60, 16, 0.2, 0.2); eye(g, 17, -60, 15, -0.2, 0.2); g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.arc(0, -42, 15, 0.4, 2.7); g.stroke();
    if (he) { g.beginPath(); g.rect(-32, -160, 64, 62); body(INK, 6); g.beginPath(); g.rect(-54, -104, 108, 12); body(INK, 8); }
  }
  g.restore();
}

// ------------------------------------------------------------ cakes that will not hold still
/** How much of each kind of misbehaviour, and how fast it all goes. All of them keep the pieces in proportion, so nobody is cheated. */
export interface Jig { hop?: number; swing?: number; puff?: number; wob?: number; fast?: number }
/** The same misbehaviour, only more or less of it. */
export const calmer = (j: Jig, k: number): Jig => { const o = { ...j }; for (const q of ['hop', 'swing', 'puff', 'wob'] as const) if (o[q]) o[q]! *= k; return o; };
/** Where the cake is at this moment, as a canvas matrix in cake units. The phone and the TV both ask here. */
export function pose(j: Jig, t: number, k = 1): [number, number, number, number, number, number] {
  let x = 0, y = 0, turn = 0, sx = 1, sy = 1, lean = 0; t *= j.fast ?? 1;
  if (j.hop) { x += Math.sin(t / 520) * 105 * j.hop * k; y -= Math.abs(Math.sin(t / 260)) * 46 * j.hop * k; turn += Math.sin(t / 520 + 0.8) * -0.1 * j.hop * k; }
  if (j.swing) turn += Math.sin(t / 950) * 1.05 * j.swing * k;
  if (j.puff) { const s = 1 - (0.5 - 0.5 * Math.cos(t / 430)) * 0.42 * j.puff * k; sx *= s; sy *= s; }
  if (j.wob) { lean += Math.sin(t / 165) * 0.17 * j.wob * k; const s = 1 + Math.sin(t / 118) * 0.055 * j.wob * k; sy *= s; sx /= s; }
  const c = Math.cos(turn), s = Math.sin(turn), py = j.wob ? 860 : 500, a = c * sx, b = s * sx, cc = c * lean * sy * -1 - s * sy, d = s * lean * sy * -1 + c * sy;
  return [a, b, cc, d, 500 + x - a * 500 - cc * py, py + y - b * 500 - d * py];
}

/** Icing, sprinkles and a face, painted over the whole square. The caller clips it to the shape. */
export function decorate(g: CanvasRenderingContext2D, id: string, o: { jelly?: boolean; tops?: Top[] } = {}) {
  const r = CAKES[id] ?? CAKES.heart!, p = outline(id), q = new Rng(9);
  g.fillStyle = r.icing; g.fillRect(-60, -60, 1120, 1120);
  g.lineJoin = g.lineCap = 'round';
  const path = () => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); };
  if (o.jelly) {
    // light comes in at the top and gets lost at the bottom
    const l = g.createLinearGradient(0, 80, 0, 920); l.addColorStop(0, 'rgba(255,255,255,.5)'); l.addColorStop(0.45, 'rgba(255,255,255,.05)'); l.addColorStop(1, 'rgba(30,0,60,.28)'); g.fillStyle = l; g.fillRect(-60, -60, 1120, 1120);
    path(); g.lineWidth = 70; g.strokeStyle = r.side; g.globalAlpha = 0.35; g.stroke(); g.globalAlpha = 1;
    for (let i = 0; i < 46; i++) { const x = q.range(70, 930), y = q.range(70, 930), s = q.range(6, 24); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, s, 0, 7); g.stroke(); }
    r.face?.(g); g.save(); path(); g.clip(); path(); g.translate(26, 30); g.lineWidth = 34; g.strokeStyle = 'rgba(255,255,255,.55)'; path(); g.stroke(); g.restore();
  } else {
    path(); g.lineWidth = 96; g.strokeStyle = r.side; g.globalAlpha = 0.28; g.stroke(); g.globalAlpha = 1;
    for (let i = 0; i < (o.tops?.length ? 45 : 95); i++) { const x = q.range(60, 940), y = q.range(60, 940), a = q.range(0, 3.1); g.strokeStyle = q.pick(r.dots); g.lineWidth = 11; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 20, y + Math.sin(a) * 20); g.stroke(); }
    // a face steps back when there are guests on top of it
    r.face?.(g); if (o.tops?.length) { g.globalAlpha = 0.62; g.fillStyle = r.icing; g.fillRect(-60, -60, 1120, 1120); g.globalAlpha = 1; }
  }
  for (const t of o.tops ?? []) drawTop(g, t);
}

/** What the phone and the TV agree to call each task. */
export interface Order { id: string; want: number; ask: string; sub: string; secs: number; jig: Jig; tops: Top[]; jelly: boolean }
