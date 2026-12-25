import type { Doodle } from '../../../shared/doodle';
import { inkOn } from '../../../shared/proto';
import { h, press } from '../../dom';
import { still } from '../../mini';
import { swapped } from '../choose';
import type { Make } from '../types';

/**
 * What everybody takes home: a certificate that is theirs alone, drawn here on the phone, and the family photo.
 * The pictures stay reachable when the TV moves on: they float over "Look at the TV!" and fold away
 * into a button in the top bar as soon as there is something to play.
 */
interface Keepsake { k: 'custom'; kind: 'keepsake'; name: string; c: string; d: Doodle | null; place: string; title: string; why: string; date: string; top?: string; photo?: string }

const CSS = `
.keep{gap:10px;justify-content:flex-start;padding-top:4px}
.keep .tabs{display:flex;gap:8px;width:100%;max-width:560px;flex:none}
.keep .tabs button{flex:1;min-height:46px;border-radius:15px 18px 14px 19px;background:rgba(0,0,0,.2);color:inherit;font-size:min(19px,5vw);white-space:nowrap;font-weight:800;padding:4px 6px 7px}
.keep .tabs button.on{background:var(--paper);color:var(--ink)}
.keep .strip{flex:1;min-height:0;width:100%;display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;touch-action:pan-x;scrollbar-width:none;overscroll-behavior:contain}
.keep .strip::-webkit-scrollbar{display:none}
.keep .page{flex:0 0 100%;min-width:0;height:100%;scroll-snap-align:center;scroll-snap-stop:always;display:grid;place-items:center;padding:6px}
.keep .page img{max-width:100%;max-height:100%;min-height:0;object-fit:contain;border-radius:4px;box-shadow:0 3px 0 rgba(0,0,0,.25),0 12px 28px rgba(0,0,0,.32);-webkit-touch-callout:default;-webkit-user-select:auto;user-select:auto;transform:rotate(-.6deg)}
.keep .page:nth-child(2) img{transform:rotate(.6deg)}
.keep .dev{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;width:88%;aspect-ratio:4/3;border-radius:6px;background:#2a2433;color:#fff;animation:keepdev 1s infinite alternate}@keyframes keepdev{to{background:#5b4a68}}
.keep .save{width:100%;max-width:560px;flex:none;min-height:60px;font-size:min(26px,6.6vw)}
.keep .hint{flex:none}
.keepsheet{position:absolute;left:0;right:0;bottom:0;z-index:30;display:flex;flex-direction:column;background:var(--me);animation:in .28s cubic-bezier(.05,.7,.1,1)}
.keepsheet .back{flex:none;margin:0 16px calc(12px + var(--sb));min-height:52px;font-size:21px}
.keepsheet .pad{padding-bottom:10px;animation:none}
.keepbtn{width:48px;height:44px;border-radius:14px;background:var(--paper);display:grid;place-items:center;flex:none;order:9}.keepbtn svg{width:30px;height:30px}`;
const FRAME = '<svg viewBox="0 0 32 32"><rect x="3" y="5" width="26" height="22" rx="3" fill="#fff" stroke="#1d1a26" stroke-width="3"/><circle cx="11" cy="12" r="3" fill="#ffc61a"/><path d="M5 24l8-8 5 5 4-4 6 6" fill="none" stroke="#23994a" stroke-width="3" stroke-linejoin="round"/></svg>';

const INK = '#1d1a26', SHOW = 'Abril, Georgia, serif', HAND = 'Shantell, "Comic Sans MS", sans-serif';
type C2 = CanvasRenderingContext2D;
/** Centre text in as many lines as allowed, shrinking until it fits. Returns the height used. */
function words(c: C2, t: string, x: number, y: number, maxW: number, size: number, rows: number, font: string, colour = INK, weight = 800, lead = 1.06): number {
  let s = size, out: string[] = [];
  for (;; s *= 0.94) { c.font = `${weight} ${s}px ${font}`; out = ['']; for (const w of t.split(' ')) { const l = out[out.length - 1]!; if (l && c.measureText(l + ' ' + w).width > maxW) out.push(w); else out[out.length - 1] = l ? l + ' ' + w : w; } if (out.length === 2) { const ws = t.split(' '); let b = 1e9; for (let i = 1; i < ws.length; i++) { const l = [ws.slice(0, i).join(' '), ws.slice(i).join(' ')], m = Math.max(...l.map(v => c.measureText(v).width)); if (m < b) { b = m; out = l; } } } if ((out.length <= rows && out.every(l => c.measureText(l).width <= maxW)) || s < 14) break; }
  c.fillStyle = colour; c.textAlign = 'center'; c.textBaseline = 'middle'; out.forEach((l, i) => c.fillText(l, x, y + (i - (out.length - 1) / 2) * s * lead)); return out.length * s * lead;
}
function frill(c: C2, x: number, y: number, r: number, col: string, t: string) {
  for (const s of [-1, 1]) { c.save(); c.translate(x, y); c.rotate(s * 0.24); c.fillStyle = col; c.beginPath(); c.moveTo(-r * 0.24, r * 0.4); c.lineTo(r * 0.24, r * 0.4); c.lineTo(r * 0.32, r * 1.95); c.lineTo(0, r * 1.62); c.lineTo(-r * 0.32, r * 1.95); c.fill(); c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(-r * 0.04, r * 0.5, r * 0.08, r * 1.1); c.restore(); }
  for (const [R, f] of [[r, col], [r * 0.79, '#fffaf0'], [r * 0.6, col]] as const) { c.fillStyle = f; c.beginPath(); for (let i = 0; i < 44; i++) { const q = i % 2 ? R : R * 0.89, a = (i / 44) * Math.PI * 2; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill(); }
  words(c, t, x, y + r * 0.03, r * 0.95, r * 0.5, 2, HAND, '#fff');
}
/** A line drawn by somebody in a hurry. */
function wavy(c: C2, x0: number, y0: number, x1: number, y1: number, a = 2.4) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 34); c.beginPath(); for (let i = 0; i <= n; i++) { const t = i / n; c.lineTo(x0 + (x1 - x0) * t + Math.sin(i * 2.7 + y0) * a, y0 + (y1 - y0) * t + Math.cos(i * 1.9 + x0) * a); } c.stroke(); }

function certificate(p: Keepsake): HTMLCanvasElement {
  const el = document.createElement('canvas'), W = (el.width = 1080), H = (el.height = 1510), c = el.getContext('2d')!, col = p.top?.startsWith('Worst') ? '#8a3fd1' : p.top ? '#c98a10' : '#b3262e';
  c.fillStyle = '#fff8e6'; c.fillRect(0, 0, W, H); c.lineJoin = c.lineCap = 'round';
  for (let i = 0; i < 260; i++) { c.fillStyle = i % 2 ? 'rgba(150,110,60,.05)' : 'rgba(255,255,255,.5)'; c.fillRect((i * 397) % W, (i * 733) % H, 3 + (i % 9) * 5, 2); }
  // border, with a scalloped edge inside
  c.strokeStyle = col; c.lineWidth = 16; for (const [a, b, d, e] of [[36, 36, W - 36, 36], [W - 36, 36, W - 36, H - 36], [W - 36, H - 36, 36, H - 36], [36, H - 36, 36, 36]] as const) wavy(c, a, b, d, e);
  c.lineWidth = 4; for (const [a, b, d, e] of [[62, 62, W - 62, 62], [W - 62, 62, W - 62, H - 62], [W - 62, H - 62, 62, H - 62], [62, H - 62, 62, 62]] as const) wavy(c, a, b, d, e, 1.6);
  c.fillStyle = col; for (const x of [64, W - 64]) for (const y of [64, H - 64]) { c.beginPath(); c.arc(x, y, 23, 0, 7); c.fill(); c.fillStyle = '#fff8e6'; c.beginPath(); c.arc(x, y, 10, 0, 7); c.fill(); c.fillStyle = col; }

  words(c, 'Worst in Show', W / 2, 142, 800, 122, 1, SHOW, INK, 400);
  words(c, 'An official certificate of achievement', W / 2, 228, 800, 38, 1, HAND, '#7a6650', 700);
  // sunrise in their own colour, and the contestant in front of it
  const cy = 500; c.save(); c.beginPath(); c.arc(W / 2, cy, 232, 0, 7); c.clip(); c.fillStyle = p.c; c.globalAlpha = 0.22; c.fillRect(0, 0, W, H); c.globalAlpha = 0.34; for (let i = 0; i < 14; i++) { c.beginPath(); c.moveTo(W / 2, cy); c.arc(W / 2, cy, 260, (i / 14) * Math.PI * 2, ((i + 0.5) / 14) * Math.PI * 2); c.fill(); } c.restore();
  c.strokeStyle = p.c; c.lineWidth = 9; c.beginPath(); c.arc(W / 2, cy, 232, 0, 7); c.stroke();
  if (p.d) { const s = still(p.d, 560), k = Math.min(470 / s.width, 410 / s.height); c.save(); c.shadowColor = 'rgba(60,30,10,.35)'; c.shadowBlur = 18; c.shadowOffsetY = 9; c.drawImage(s, W / 2 - (s.width * k) / 2, cy - (s.height * k) / 2, s.width * k, s.height * k); c.restore(); }

  words(c, p.name, W / 2, 808, 860, 132, 1, HAND);
  words(c, p.place, W / 2, 898, 820, 44, 1, HAND, '#7a6650', 700);
  // the prize on a ribbon
  c.fillStyle = col; c.beginPath(); c.moveTo(92, 948); c.lineTo(W - 92, 948); c.lineTo(W - 136, 1038); c.lineTo(W - 92, 1128); c.lineTo(92, 1128); c.lineTo(136, 1038); c.closePath(); c.fill(); c.fillStyle = 'rgba(0,0,0,.13)'; c.fillRect(110, 1116, W - 220, 12);
  words(c, p.title, W / 2, 1036, 730, 82, 2, SHOW, '#fff', 400, 0.98);
  words(c, p.why, W / 2, 1186, 830, 46, 2, HAND, INK, 700, 1.12);
  words(c, p.date, W / 2, 1272, 820, 34, 1, HAND, '#7a6650', 700);
  // signed by both judges
  c.save(); c.translate(0, 66);
  c.strokeStyle = '#24305e'; c.lineWidth = 5; c.beginPath(); c.moveTo(130, 1322); c.bezierCurveTo(140, 1240, 185, 1250, 168, 1300); c.bezierCurveTo(160, 1330, 150, 1290, 200, 1312); for (let i = 0; i < 7; i++) c.quadraticCurveTo(210 + i * 24, 1278 + (i % 2) * 14, 222 + i * 24, 1312 - (i % 3) * 6); c.bezierCurveTo(420, 1290, 380, 1345, 160, 1334); c.stroke();
  words(c, 'Sir Reginald, chief judge', 265, 1360, 330, 28, 1, HAND, '#7a6650', 700);
  c.save(); c.translate(W - 265, 1300); c.rotate(-0.06); words(c, 'Dot', -22, 0, 200, 76, 1, HAND, '#d31b8f'); c.fillStyle = '#d31b8f'; c.translate(62, -4); c.beginPath(); c.moveTo(0, 20); c.bezierCurveTo(-38, -6, -16, -30, 0, -10); c.bezierCurveTo(16, -30, 38, -6, 0, 20); c.fill(); c.restore();
  words(c, 'Dot, who loved all of it', W - 265, 1360, 330, 28, 1, HAND, '#7a6650', 700);
  c.restore();
  if (p.top) { c.save(); c.translate(880, 372); c.rotate(0.12); frill(c, 0, 0, 104, col, p.top); c.restore(); }
  return el;
}

/** Turn a picture into a file without waiting, because phones only allow sharing in the instant of the tap. */
function toFile(url: string, name: string): File { const b = atob(url.slice(url.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new File([a], name, { type: 'image/jpeg' }); }
function keep(url: string, name: string, say: (t: string) => void) {
  const link = () => { const a = h<HTMLAnchorElement>('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); say('Saved! If not, press and hold the picture.'); };
  try {
    const f = toFile(url, name), nav = navigator as Navigator & { canShare?(d: unknown): boolean };
    if (typeof nav.share === 'function' && nav.canShare?.({ files: [f] })) { nav.share({ files: [f] }).then(() => say('Lovely. It is yours for ever.'), (e: Error) => { if (e?.name !== 'AbortError') link(); }); return; }
  } catch { /* an old phone: fall through to the plain download */ }
  link();
}

/** forgets the previous show's pictures when new ones arrive */
let forget: (() => void) | null = null;

const keepsake: Make = (raw, ctx) => {
  const p = raw as unknown as Keepsake; forget?.(); forget = null; if (!document.getElementById('keepcss')) document.head.append(h('style', { id: 'keepcss', html: CSS })); let at = 0, photo = p.photo, cert = '';
  const file = p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'contestant';
  const hint = h('div.small.hint', null, 'Or press and hold the picture'), say = (t: string) => { hint.textContent = t; };
  const picture = (alt: string) => { const i = h<HTMLImageElement>('img', { alt, draggable: false }); for (const e of ['contextmenu', 'dragstart']) i.addEventListener(e, x => x.stopPropagation()); return i; };
  const one = picture('Your certificate'), two = picture('The family photo'), dev = h('div.dev', null, h('div.mid', null, 'Developing the photo'), h('div.small', null, 'Shake your phone. It does not help.'));
  const second = h('div.page', null, dev), strip = h('div.strip.scroll', null, h('div.page', null, one), second);
  const tabs = ['Certificate', 'Family photo'].map((t, i) => h('button', { onclick: () => { ctx.play('pop'); go(i); } }, t));
  const save = h<HTMLButtonElement>('button.btn.go.save', { onclick: () => { const url = at ? photo : cert; if (!url) { ctx.play('no'); return; } ctx.play('chime'); ctx.buzz(20); keep(url, at ? 'worst-in-show-family-photo.jpg' : `worst-in-show-${file}.jpg`, say); } }, 'Save');
  const el = h('div.pad.keep', null, h('div.tabs', null, ...tabs), strip, save, hint, ctx.swap ? press(h('button.link.swap', null, swapped(ctx)), () => ctx.swap!()) : null);
  const paint = () => { tabs.forEach((b, i) => b.classList.toggle('on', i === at)); save.textContent = at ? 'Save the photo' : 'Save certificate'; save.disabled = !!at && !photo; say('Or press and hold the picture'); };
  const go = (i: number) => { at = i; strip.scrollTo({ left: strip.clientWidth * i, behavior: 'smooth' }); paint(); };
  strip.addEventListener('scroll', () => { const i = Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth)); if (i !== at && Math.abs(strip.scrollLeft - i * strip.clientWidth) < strip.clientWidth * 0.3) { at = i; paint(); } }, { passive: true });
  const show = (url: string) => { photo = url; two.src = url; second.replaceChildren(two); paint(); };
  const draw = () => { cert = certificate(p).toDataURL('image/jpeg', 0.9); one.src = cert; };
  draw(); void Promise.all([document.fonts.load('400 40px Abril'), document.fonts.load('800 40px Shantell')]).then(draw).catch(() => {});
  /** the show was cut short, and nobody has taken a photo */ const none = () => { tabs[1]!.remove(); second.remove(); at = 0; paint(); };
  if (photo) show(photo); else if (photo === '') none(); else paint();

  /** The TV has moved on. Stay on top of the waiting screen, get out of the way of a game. */
  const close = () => {
    const app = document.getElementById('app'), body = el.parentElement, bar = app?.querySelector<HTMLElement>('.top'); if (!app || !body || !bar || body.closest('.keepsheet')) return;
    let dead = false; const page = at, sheet = h('div.keepsheet', { style: `top:${bar.offsetHeight}px;--on:${inkOn(p.c)};background:${p.c}` });
    const open = () => { app.append(sheet); strip.scrollTo({ left: strip.clientWidth * at }); btn.remove(); }, tuck = () => { sheet.remove(); place(); };
    const btn = h('button.keepbtn', { 'aria-label': 'your pictures', html: FRAME, onclick: () => { ctx.play('pop'); open(); } });
    const place = () => { if (!sheet.isConnected && !btn.isConnected) { const m = bar.querySelector('.menu'); if (m) m.before(btn); else bar.append(btn); } };
    const topbar = new MutationObserver(place), pads = new MutationObserver(() => { const now = body.querySelector('.pad'); if (now && !now.classList.contains('wait')) { if (sheet.isConnected) tuck(); } });
    queueMicrotask(() => { if (dead) return; sheet.append(el, h('button.btn.pale.back', { onclick: () => { ctx.play('pop'); tuck(); } }, 'Back to the show')); open(); at = page; strip.scrollTo({ left: strip.clientWidth * page }); paint(); const now = body.querySelector('.pad'); if (now && !now.classList.contains('wait')) tuck(); topbar.observe(bar, { childList: true }); pads.observe(body, { childList: true }); });
    forget = () => { dead = true; topbar.disconnect(); pads.disconnect(); sheet.remove(); btn.remove(); };
  };
  return { el, close, update(u) { if (u.photo === '') { if (!photo) none(); } else if (typeof u.photo === 'string') { show(u.photo); if (!at) { tabs[1]!.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 420, iterations: 3 }); ctx.play('chime'); } } } };
};
export default keepsake;
