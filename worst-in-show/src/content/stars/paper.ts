import { INKS, thin, type Doodle, type Stroke } from '../../shared/doodle';

/**
 * Scissors and coloured paper for the ready made characters. Whatever is cut out here is an ordinary drawing afterwards, the same
 * thing that comes off a finger: it wobbles, gets sticking plasters, wears a crown and can be given a hat at half time.
 *
 * One line of a pattern is one piece of paper, from the back to the front:
 *
 *   orange/ink:16 M500 120 C620 120 …Z    a closed shape, orange, with an ink line of 16 around it
 *   cream E500 640 150 180                an ellipse without a line: centre, radii and perhaps a turn in degrees
 *   -/ink:12 M430 620 Q500 680 570 620    only a line, open
 *   2 …                                   the piece twice: once more as in a mirror, on the other side of x = 500
 *
 * Paths are written like those of an SVG: M L H V C S Q T Z, capital letters only.
 */
export interface Star { id: string; name: string; /** what the programme says about them */ says: string; eyes: [number, number, number][]; art: string }

const NAMES = 'ink red orange yellow green cyan blue purple pink brown grey white plaster gold coal slate cream sand tan fur cocoa peach blush rust wine lemon forest lime mint ice sky navy plum lilac silver steel amber rose skin skin2 skin3 sea aqua shine shade'.split(' ');
if (NAMES.length !== INKS.length) throw new Error('every ink needs a name');
const ink = (n: string) => { const i = NAMES.indexOf(n); if (i < 0) throw new Error('no such paper: ' + n); return i; };

/** Which way a curve sets off: towards the first of its points that is somewhere else. */
const way = (from: [number, number], ...to: [number, number][]): [number, number] => { for (const [x, y] of to) if (Math.hypot(x - from[0], y - from[1]) > 0.01) return [x - from[0], y - from[1]]; return [0, 0]; };

/** The line of a path as points. Where it turns sharply the point is there twice, so that the corner survives. */
function flat(path: string): number[] {
  const t = path.match(/[A-Z]|-?\d*\.?\d+/g) ?? [], runs: number[][] = []; let i = 0, cmd = '', x = 0, y = 0, x0 = 0, y0 = 0, cx = 0, cy = 0, run: number[] = [], dir: [number, number] | null = null, first: [number, number] | null = null;
  const num = () => Number(t[i++]), turn = (dx: number, dy: number) => { const l = Math.hypot(dx, dy); if (l < 0.01) return; const d: [number, number] = [dx / l, dy / l]; first ??= d; if (dir && dir[0] * d[0] + dir[1] * d[1] < 0.88) { runs.push(run); run = [x, y]; } dir = d; };
  const bez = (ax: number, ay: number, bx: number, by: number, ex: number, ey: number) => {
    const n = Math.max(3, Math.ceil((Math.hypot(ax - x, ay - y) + Math.hypot(bx - ax, by - ay) + Math.hypot(ex - bx, ey - by)) / 11)), sx = x, sy = y; turn(...way([x, y], [ax, ay], [bx, by], [ex, ey]));
    for (let q = 1; q <= n; q++) { const k = q / n, u = 1 - k; run.push(u * u * u * sx + 3 * u * u * k * ax + 3 * u * k * k * bx + k * k * k * ex, u * u * u * sy + 3 * u * u * k * ay + 3 * u * k * k * by + k * k * k * ey); }
    x = ex; y = ey; const [dx, dy] = way([ex, ey], [bx, by], [ax, ay], [sx, sy]), l = Math.hypot(dx, dy); if (l > 0.01) dir = [-dx / l, -dy / l]; cx = bx; cy = by;
  };
  const line = (ex: number, ey: number) => { if (Math.hypot(ex - x, ey - y) < 0.01) return; turn(ex - x, ey - y); run.push(ex, ey); x = cx = ex; y = cy = ey; };
  while (i < t.length) {
    if (/[A-Z]/.test(t[i]!)) cmd = t[i++]!; if (cmd === 'Z') break;
    if (cmd === 'M') { x = x0 = cx = num(); y = y0 = cy = num(); run = [x, y]; cmd = 'L'; }
    else if (cmd === 'L') line(num(), num()); else if (cmd === 'H') line(num(), y); else if (cmd === 'V') line(x, num());
    else if (cmd === 'C') { const a = num(), b = num(), c = num(), d = num(); bez(a, b, c, d, num(), num()); }
    else if (cmd === 'S') { const a = 2 * x - cx, b = 2 * y - cy, c = num(), d = num(); bez(a, b, c, d, num(), num()); }
    else if (cmd === 'Q' || cmd === 'T') { const a = cmd === 'Q' ? num() : 2 * x - cx, b = cmd === 'Q' ? num() : 2 * y - cy, ex = num(), ey = num(); bez(x + (a - x) * 2 / 3, y + (b - y) * 2 / 3, ex + (a - ex) * 2 / 3, ey + (b - ey) * 2 / 3, ex, ey); cx = a; cy = b; }
    else throw new Error('what is ' + cmd + '?');
  }
  const shut = cmd === 'Z'; if (shut) line(x0, y0); runs.push(run);
  const d = dir as [number, number] | null, f = first as [number, number] | null, soft = shut && d && f && d[0] * f[0] + d[1] * f[1] >= 0.88, out: number[] = [];
  runs.forEach((r, k) => { const p = thin(r, 1.1); if (k) out.push(p[0]!, p[1]!); out.push(...(shut && k === runs.length - 1 ? p.slice(0, -2) : p)); });
  if (shut && !soft) out.push(out[0]!, out[1]!); return out;
}
/** Four curves that nobody can tell from an ellipse. */
function oval(x: number, y: number, rx: number, ry: number, turn = 0): string {
  const a = (turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), k = 0.5523, at = (u: number, v: number) => `${(x + u * rx * c - v * ry * s).toFixed(1)} ${(y + u * rx * s + v * ry * c).toFixed(1)}`;
  return `M${at(1, 0)}C${at(1, k)} ${at(k, 1)} ${at(0, 1)} ${at(-k, 1)} ${at(-1, k)} ${at(-1, 0)} ${at(-1, -k)} ${at(-k, -1)} ${at(0, -1)} ${at(k, -1)} ${at(1, -k)} ${at(1, 0)}Z`;
}

/** One line of a pattern after the other, from the back to the front. For things to wear a line may begin with `<`: this piece goes behind their back, and with `!`: this one is so dark that it hides an eye. */
export function pieces(id: string, art: string): Stroke[] {
  const s: Stroke[] = [];
  for (const raw of art.split('\n')) {
    const l = raw.trim(); if (!l || l[0] === '#') continue;
    const m = /^([<!]{0,2})\s*(2 )?\s*([\w-]+)(?:\/(\w+))?(?::(\d+))?\s+([ME].*)$/.exec(l); if (!m) throw new Error(`${id}: cannot read "${l}"`);
    const [, how, twice, fill, line, wide, path] = m, open = fill === '-', c = ink(line ?? (open ? 'ink' : fill!)), w = Number(wide ?? (line || open ? 14 : 4)), n = (path!.match(/-?\d*\.?\d+/g) ?? []).map(Number), more = { ...(how!.includes('<') ? { a: -1 } : {}), ...(how!.includes('!') && !open ? { h: 1 as const } : {}) };
    const p = flat(path![0] === 'E' ? oval(n[0]!, n[1]!, n[2]!, n[3]!, n[4]) : path!);
    for (const q of twice ? [p, p.map((v, i) => (i % 2 ? v : 1000 - v))] : [p]) s.push(open ? { c, w, p: q, ...more } : { c, w, p: q, f: ink(fill!), ...more });
  }
  return s;
}
/** Cut it out. */
export const cut = (star: Star): Doodle => ({ s: pieces(star.id, star.art), e: star.eyes.map(e => [...e] as [number, number, number]), n: star.id });
