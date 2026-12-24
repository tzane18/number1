import { autoEyes, bare, inkBox, loopPath, paintInk, shaded, strokePath, track, type Doodle } from './doodle';
import { STEADY } from './steady';

/**
 * Turns finger strokes into something that looks cut out of white card with scissors:
 * a rounded paper border, closed shapes filled in, and three slightly different tracings
 * that are cycled to give the drawing a hand animated shimmer.
 */
export const FRAMES = 3;

export interface Papercut {
  /** the tracings side by side, each padded by 2 pixels */
  sheet: HTMLCanvasElement;
  /** first frame as a plain canvas, for menus and score tables */
  still: HTMLCanvasElement;
  /** width / height of the cut out shape */
  aspect: number;
  /** eyes in cut-out space: x and y in 0..1 (y up), radius as a fraction of the height */
  eyes: { x: number; y: number; r: number }[];
  /** where legs and arms attach, same space */
  legs: { x: number; y: number }[];
  arms: { x: number; y: number }[];
  /** outline polygon, counter clockwise, 0..1 with y up. Used for physics. */
  hull: { x: number; y: number }[];
  /** the piece of the drawing that is in the picture: x, y, width, height, in the units of the drawing */
  box: [number, number, number, number];
  /** how much more room somebody takes up with all they have put on. 1 is nothing */
  grow: number;
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

const FALLBACK: Doodle = { s: [{ c: 0, w: 30, p: [300, 300, 700, 300, 720, 700, 280, 700, 300, 300] }], e: [] };

/** `frames`: 1 is enough for a picture that never moves. `blind`: a thing, which has no eyes at all */
export function papercut(src: Doodle, res = 256, frames = FRAMES, blind = false): Papercut {
  const d = inkBox(src) ? src : FALLBACK, plain = bare(d), own = plain === d || !inkBox(plain) ? null : plain;
  // an eye behind dark glasses is not there
  const eyes = blind ? [] : (d.e.length ? d.e : autoEyes(own ?? d)).filter(e => !own || !shaded(d, e[0], e[1]));
  const ink = inkBox(d)!;
  // include the eyes in the frame
  let x0 = ink.x, y0 = ink.y, x1 = ink.x + ink.w, y1 = ink.y + ink.h;
  for (const [x, y, r] of eyes) { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); }
  const big = Math.max(x1 - x0, y1 - y0, 120);
  const rim = big * 0.055 + 8; // paper border, in drawing units
  x0 -= rim + 6; y0 -= rim + 6; x1 += rim + 6; y1 += rim + 6;
  const W = x1 - x0, H = y1 - y0;
  const k = res / Math.max(W, H);
  const w = Math.max(24, Math.round(W * k)), h = Math.max(24, Math.round(H * k));

  const setup = (ctx: CanvasRenderingContext2D, ox = 0, s = k) => { ctx.setTransform(s, 0, 0, s, ox - x0 * s, -y0 * s); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; };

  // 1. the card: every stroke, much fatter, in one colour
  const [card, cc] = canvas(w, h);
  setup(cc);
  cc.strokeStyle = cc.fillStyle = '#fffdf6';
  for (const s of d.s) { if (s.c === 11 && s.f === undefined) continue; cc.lineWidth = s.w + rim * 2; if (s.f !== undefined) { loopPath(cc, s.p); cc.fill(); } else strokePath(cc, s.p); cc.stroke(); }
  for (const [x, y, r] of eyes) { cc.beginPath(); cc.arc(x, y, r + rim * 0.55, 0, 7); cc.fill(); }

  // 2. fill anything the outside cannot reach, so an outline drawing becomes a solid shape
  const q = Math.min(1, 112 / Math.max(w, h));
  const mw = Math.max(8, Math.round(w * q)), mh = Math.max(8, Math.round(h * q));
  const [, mc] = canvas(mw, mh);
  mc.drawImage(card, 0, 0, mw, mh);
  const img = mc.getImageData(0, 0, mw, mh);
  let solid: Uint8Array = new Uint8Array(mw * mh);
  for (let i = 0; i < solid.length; i++) solid[i] = img.data[i * 4 + 3]! > 110 ? 1 : 0;
  const out = outside(solid, mw, mh);
  const [hole, hc] = canvas(mw, mh);
  const hi = hc.createImageData(mw, mh);
  for (let i = 0; i < solid.length; i++) if (!solid[i] && !out[i]) { solid[i] = 1; hi.data[i * 4] = 255; hi.data[i * 4 + 1] = 253; hi.data[i * 4 + 2] = 246; hi.data[i * 4 + 3] = 255; }
  hc.putImageData(hi, 0, 0);
  cc.setTransform(1, 0, 0, 1, 0, 0);
  cc.globalCompositeOperation = 'destination-over';
  cc.imageSmoothingEnabled = true;
  for (const [ox, oy] of [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]] as const) cc.drawImage(hole, ox / q, oy / q, w, h);
  cc.globalCompositeOperation = 'source-over';

  // 3. three tracings side by side
  const pad = 2;
  const fw = w + pad * 2;
  const [sheet, sc] = canvas(fw * frames, h + pad * 2);
  const [layer, lc] = canvas(w, h);
  for (let f = 0; f < frames; f++) {
    sc.setTransform(1, 0, 0, 1, 0, 0);
    // a thin darker rim so white card still reads on a pale floor
    sc.filter = 'none';
    lc.setTransform(1, 0, 0, 1, 0, 0);
    lc.clearRect(0, 0, w, h);
    lc.drawImage(card, 0, 0);
    lc.globalCompositeOperation = 'source-atop';
    setup(lc);
    paintInk(lc, d, f === 0 ? 0 : 3.4, f * 13 + 5);
    lc.globalCompositeOperation = 'source-over';
    lc.setTransform(1, 0, 0, 1, 0, 0);
    sc.save();
    sc.shadowColor = 'rgba(70,50,30,.55)';
    sc.shadowBlur = 2.2 * (res / 256);
    sc.drawImage(layer, f * fw + pad, pad);
    sc.restore();
    sc.drawImage(layer, f * fw + pad, pad);
  }
  const [still, st] = canvas(w, h);
  st.drawImage(sheet, pad, pad, w, h, 0, 0, w, h);

  // 4. where limbs go: scan the silhouette
  if (STEADY) { solid = trace(d, eyes, rim, x0, y0, w / mw / k, h / mh / k, mw, mh); const free = outside(solid, mw, mh); for (let i = 0; i < solid.length; i++) if (!free[i]) solid[i] = 1; }
  // arms and legs grow out of the body, never out of a pair of wings
  let body = solid, low = 0, high = 1;
  if (own) {
    body = trace(own, eyes, rim, x0, y0, w / mw / k, h / mh / k, mw, mh); const free = outside(body, mw, mh); for (let i = 0; i < body.length; i++) if (!free[i]) body[i] = 1;
    const a = body.indexOf(1), z = body.lastIndexOf(1); if (a >= 0) { high = 1 - Math.floor(a / mw) / mh; low = 1 - (Math.floor(z / mw) + 1) / mh; }
  }
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < mw && y < mh && body[y * mw + x] === 1;
  const colBottom = (fx: number) => { const x = Math.round(fx * (mw - 1)); for (let y = mh - 1; y >= 0; y--) if (at(x, y)) return 1 - y / mh; return -1; };
  const rowEdge = (fy: number, dir: 1 | -1) => { const y = Math.round((1 - fy) * (mh - 1)); for (let i = 0; i < mw; i++) { const x = dir > 0 ? i : mw - 1 - i; if (at(x, y)) return x / mw; } return -1; };
  // widest run of ink in the lowest part of the body decides the stance
  let lo = 1, hiX = 0;
  for (let i = 0; i <= 20; i++) { const b = colBottom(i / 20); if (b >= 0 && b < low + (high - low) * 0.34) { lo = Math.min(lo, i / 20); hiX = Math.max(hiX, i / 20); } }
  if (hiX <= lo) { lo = 0.3; hiX = 0.7; }
  const mid = (lo + hiX) / 2, span = Math.max(0.16, Math.min(0.62, (hiX - lo) * 0.56));
  const legs = [mid - span / 2, mid + span / 2].map(x => ({ x, y: Math.max(0, colBottom(x)) + 0.03 }));
  const armY = low + (high - low) * 0.46;
  const la = rowEdge(armY, 1), ra = rowEdge(armY, -1);
  const arms = [{ x: la < 0 ? 0.1 : la + 0.03, y: armY }, { x: ra < 0 ? 0.9 : ra - 0.03, y: armY }];

  // 5. convex outline for physics
  const pts: { x: number; y: number }[] = [];
  for (let y = 0; y < mh; y += 2) { let a = -1, b = -1; for (let x = 0; x < mw; x++) if (solid[y * mw + x] === 1) { if (a < 0) a = x; b = x; } if (a >= 0) pts.push({ x: a / mw, y: 1 - y / mh }, { x: b / mw, y: 1 - y / mh }); }
  return {
    sheet, still, aspect: w / h,
    eyes: eyes.map(([x, y, r]) => ({ x: (x - x0) / W, y: 1 - (y - y0) / H, r: r / H })),
    legs, arms, hull: convex(pts), box: [x0, y0, W, H], grow: own ? growth(own, eyes, W, H) : 1,
  };
}

/** The body alone against everything together. A top hat should make somebody taller, not everything below it smaller. */
function growth(own: Doodle, eyes: Doodle['e'], W: number, H: number): number {
  const b = inkBox(own)!; let x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h;
  for (const [x, y, r] of eyes) { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); }
  const m = Math.max(x1 - x0, y1 - y0, 120) * 0.11 + 28; return Math.max(1, Math.min(1.4, (W * H) / ((x1 - x0 + m) * (y1 - y0 + m))));
}

/** Everything that can be reached from the edge of the picture without crossing the card. */
function outside(solid: Uint8Array, mw: number, mh: number): Uint8Array {
  const out = new Uint8Array(mw * mh);
  const stack: number[] = [];
  const visit = (i: number) => { if (!solid[i] && !out[i]) { out[i] = 1; stack.push(i); } };
  for (let x = 0; x < mw; x++) { visit(x); visit((mh - 1) * mw + x); }
  for (let y = 0; y < mh; y++) { visit(y * mw); visit(y * mw + mw - 1); }
  while (stack.length) {
    const i = stack.pop()!, x = i % mw;
    if (x > 0) visit(i - 1);
    if (x < mw - 1) visit(i + 1);
    if (i >= mw) visit(i - mw);
    if (i < mw * (mh - 1)) visit(i + mw);
  }
  return out;
}

/**
 * The card once more, worked out by hand. Every browser draws a line a little differently, which nobody can see. But where several
 * phones work out the same show, a creature must not be a pixel wider on one of them.
 */
function trace(d: Doodle, eyes: [number, number, number][], rim: number, x0: number, y0: number, sx: number, sy: number, mw: number, mh: number): Uint8Array {
  const m = new Uint8Array(mw * mh);
  const dab = (ax: number, ay: number, bx: number, by: number, r: number) => {
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, r2 = r * r;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - x0) / sx)), i1 = Math.min(mw - 1, Math.ceil((Math.max(ax, bx) + r - x0) / sx)), j0 = Math.max(0, Math.floor((Math.min(ay, by) - r - y0) / sy)), j1 = Math.min(mh - 1, Math.ceil((Math.max(ay, by) + r - y0) / sy));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (m[j * mw + i]) continue; const px = x0 + (i + 0.5) * sx - ax, py = y0 + (j + 0.5) * sy - ay; let t = l ? (px * dx + py * dy) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = px - dx * t, ey = py - dy * t; if (ex * ex + ey * ey <= r2) m[j * mw + i] = 1;
    }
  };
  for (const s of d.s) {
    if ((s.c === 11 && s.f === undefined) || s.p.length < 2) continue; const p = s.p, n = p.length >> 1, r = s.w / 2 + rim; let x = p[0]!, y = p[1]!; if (n === 1) { dab(x, y, x, y, r); continue; }
    if (s.f !== undefined) { const q = track(s); for (let i = 0; i + 3 < q.length; i += 2) dab(q[i]!, q[i + 1]!, q[i + 2]!, q[i + 3]!, r); continue; } // what is inside gets filled afterwards, together with every other hole
    // the same curve as strokePath draws, in four short pieces for every bend
    for (let i = 1; i < n - 1; i++) {
      const cx = p[i * 2]!, cy = p[i * 2 + 1]!, ex = (cx + p[i * 2 + 2]!) / 2, ey = (cy + p[i * 2 + 3]!) / 2, ax = x, ay = y;
      for (let q = 1; q <= 4; q++) { const t = q / 4, u = 1 - t, nx = u * u * ax + 2 * u * t * cx + t * t * ex, ny = u * u * ay + 2 * u * t * cy + t * t * ey; dab(x, y, nx, ny, r); x = nx; y = ny; }
    }
    dab(x, y, p[n * 2 - 2]!, p[n * 2 - 1]!, r);
  }
  for (const [x, y, r] of eyes) dab(x, y, x, y, r + rim * 0.55);
  return m;
}

function convex(p: { x: number; y: number }[]): { x: number; y: number }[] {
  if (p.length < 3) return [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
  const s = [...p].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (src: typeof s) => { const h: typeof s = []; for (const q of src) { while (h.length > 1 && cross(h[h.length - 2]!, h[h.length - 1]!, q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(s), ...half(s.reverse())];
}
