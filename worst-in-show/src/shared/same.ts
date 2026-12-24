/**
 * The same numbers on every phone. Adding, multiplying and square roots are exact everywhere, but every browser has its own
 * idea of the last digit of a sine, and after a minute of bouncing that digit decides who falls off the cheese. So when a show
 * runs on several phones at once, these take the place of the browser's own. They are the classic fdlibm formulas.
 */
const PIO2_1 = 1.57079632673412561417, PIO2_1T = 6.07710050650619224932e-11, INV = 6.36619772367581382433e-1;
const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);

let y0 = 0, y1 = 0;
/** x minus the nearest quarter turn, in two pieces. Returns which quarter it was. */
function quarter(x: number): number {
  if (x > 8e5 || x < -8e5) x -= 6.283185307179586 * Math.floor(x / 6.283185307179586);
  const n = Math.round(x * INV), r = x - n * PIO2_1, w = n * PIO2_1T; y0 = r - w; y1 = r - y0 - w; return n & 3;
}
function ksin(x: number, y: number) { const z = x * x, v = z * x, r = 8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10))); return x - (z * (0.5 * y - v * r) - y - v * -1.66666666666666324348e-1); }
function kcos(x: number, y: number) { const z = x * x, r = z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11))))), h = 0.5 * z, w = 1 - h; return w + (1 - w - h + (z * r - x * y)); }
function sin(x: number) { if (!(x - x === 0)) return NaN; if (x === 0) return x; const q = quarter(x); return q === 0 ? ksin(y0, y1) : q === 1 ? kcos(y0, y1) : q === 2 ? -ksin(y0, y1) : -kcos(y0, y1); }
function cos(x: number) { if (!(x - x === 0)) return NaN; const q = quarter(x); return q === 0 ? kcos(y0, y1) : q === 1 ? -ksin(y0, y1) : q === 2 ? -kcos(y0, y1) : ksin(y0, y1); }
function tan(x: number) { if (!(x - x === 0)) return NaN; if (x === 0) return x; const q = quarter(x), s = ksin(y0, y1), c = kcos(y0, y1); return q & 1 ? -c / s : s / c; }

const AH = [4.63647609000806093515e-1, 7.85398163397448278999e-1, 9.82793723247329054082e-1, 1.57079632679489655800], AL = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
function atan(x: number): number {
  if (x !== x) return x; const a = x < 0 ? -x : x; if (a > 1e19) return x > 0 ? AH[3]! : -AH[3]!; let k = -1, t = a;
  if (a < 0.4375) { if (a < 1e-9) return x; } else if (a < 0.6875) { k = 0; t = (2 * a - 1) / (2 + a); } else if (a < 1.1875) { k = 1; t = (a - 1) / (a + 1); } else if (a < 2.4375) { k = 2; t = (a - 1.5) / (1 + 1.5 * a); } else { k = 3; t = -1 / a; }
  const z = t * t, w = z * z;
  const s1 = z * (3.33333333333329318027e-1 + w * (1.42857142725034663711e-1 + w * (9.09088713343650656196e-2 + w * (6.66107313738753120669e-2 + w * (4.97687799461593236017e-2 + w * 1.62858201153657823623e-2)))));
  const s2 = w * (-1.99999999998764832476e-1 + w * (-1.11111104054623557880e-1 + w * (-7.69187620504482999495e-2 + w * (-5.83357013379057348645e-2 + w * -3.65315727442169155270e-2))));
  const r = k < 0 ? t - t * (s1 + s2) : AH[k]! - (t * (s1 + s2) - AL[k]! - t); return x < 0 ? -r : r;
}
const PI = 3.141592653589793, neg = (x: number) => x < 0 || Object.is(x, -0);
function atan2(y: number, x: number): number {
  if (x !== x || y !== y) return NaN; if (y === 0) return neg(x) ? (neg(y) ? -PI : PI) : y; if (x === 0) return y > 0 ? PI / 2 : -PI / 2;
  const inf = 1 / 0; if (x === inf) return y === inf ? PI / 4 : y === -inf ? -PI / 4 : y > 0 ? 0 : -0; if (x === -inf) return y === inf ? 3 * PI / 4 : y === -inf ? -3 * PI / 4 : y > 0 ? PI : -PI; if (y === inf || y === -inf) return y > 0 ? PI / 2 : -PI / 2;
  const a = atan(Math.abs(y / x)), r = x > 0 ? a : PI - (a - 1.2246467991473531772e-16); return y > 0 ? r : -r;
}
const acos = (x: number) => (x > 1 || x < -1 || x !== x ? NaN : 2 * atan2(Math.sqrt(1 - x), Math.sqrt(1 + x)));
const asin = (x: number) => (x === 0 ? x : x > 1 || x < -1 || x !== x ? NaN : atan2(x, Math.sqrt((1 - x) * (1 + x))));

const LN2HI = 6.93147180369123816490e-1, LN2LO = 1.90821492927058770002e-10;
/** v times 2 to the power of k */
function scale(v: number, k: number) { while (k > 1023) { v *= 8.98846567431158e307; k -= 1023; } while (k < -1022) { v *= 2.2250738585072014e-308; k += 1022; } u32[0] = 0; u32[1] = (k + 1023) << 20; return v * f64[0]!; }
function exp(x: number) {
  if (x !== x) return x; if (x > 709.782712893384) return 1 / 0; if (x < -745.1332191019411) return 0; if (x === 0) return 1;
  const k = Math.round(x * 1.44269504088896338700), hi = x - k * LN2HI, lo = k * LN2LO, r = hi - lo, t = r * r, c = r - t * (1.66666666666666019037e-1 + t * (-2.77777777770155933842e-3 + t * (6.61375632143793436117e-5 + t * (-1.65339022054652515390e-6 + t * 4.13813679705723846039e-8))));
  return scale(1 - (lo - (r * c) / (2 - c) - hi), k);
}
let lk = 0, lf = 0;
/** the natural logarithm without the part that comes from the exponent, which is left in lk */
function mantissa(x: number) {
  let k = 0; if (x < 2.2250738585072014e-308) { x *= 18014398509481984; k = -54; } f64[0] = x; let hx = u32[1]!; k += (hx >>> 20) - 1023; hx &= 0xfffff; if (hx >= 0x6a09e) { k++; u32[1] = hx | 0x3fe00000; } else u32[1] = hx | 0x3ff00000;
  lk = k; const f = (lf = f64[0]! - 1); if (f === 0) return 0; const s = f / (2 + f), z = s * s, w = z * z, h = 0.5 * f * f;
  return s * (h + (w * (3.999999999940941908e-1 + w * (2.222219843214978396e-1 + w * 1.531383769920937332e-1)) + z * (6.666666666666735130e-1 + w * (2.857142874366239149e-1 + w * (1.818357216161805012e-1 + w * 1.479819860511658591e-1)))));
}
function log(x: number) { if (x !== x || x < 0) return NaN; if (x === 0) return -1 / 0; if (x === 1 / 0) return x; const s = mantissa(x), h = 0.5 * lf * lf; return lk * LN2HI - (h - (s + lk * LN2LO) - lf); }
function log2(x: number) { if (!(x > 0) || x === 1 / 0) return log(x); const s = mantissa(x), h = 0.5 * lf * lf; return lk + (lf - (h - s)) * 1.4426950408889634; }
function pow(x: number, y: number): number {
  if (y === 0) return 1; if (x !== x || y !== y) return NaN; if (y === 0.5) return Math.sqrt(x); if (y === 1 / 0 || y === -1 / 0) { const a = Math.abs(x); return a === 1 ? NaN : a > 1 === y > 0 ? 1 / 0 : 0; }
  const n = Math.abs(y); if (n === Math.floor(n) && n <= 1024) { let r = 1, b = x, k = n; while (k) { if (k & 1) r *= b; k >>>= 1; if (k) b *= b; } return y < 0 ? 1 / r : r; }
  if (x === 0) return y > 0 ? 0 : 1 / 0; if (x < 0) return y === Math.floor(y) ? (Math.floor(y / 2) * 2 === y ? 1 : -1) * exp(y * log(-x)) : NaN; return exp(y * log(x));
}
const hypot = (...a: number[]) => { let s = 0; for (const v of a) s += v * v; return Math.sqrt(s); };
const tanh = (x: number) => { if (x > 20) return 1; if (x < -20) return -1; const e = exp(2 * x); return (e - 1) / (e + 1); };
const cbrt = (x: number) => (x === 0 || x !== x ? x : x < 0 ? -exp(log(-x) / 3) : exp(log(x) / 3));

export const SAME = { sin, cos, tan, atan, atan2, acos, asin, exp, log, log2, log10: (x: number) => log(x) * 0.4342944819032518, log1p: (x: number) => log(1 + x), expm1: (x: number) => exp(x) - 1, pow, hypot, tanh, cbrt, sinh: (x: number) => (exp(x) - exp(-x)) / 2, cosh: (x: number) => (exp(x) + exp(-x)) / 2 };
/** From now on everything in this page counts like everybody else's. Has to run before anything keeps a reference to the old functions. */
export function countTheSame() { Object.assign(Math, SAME); }
