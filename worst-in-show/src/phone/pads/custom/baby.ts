import type { CustomPad } from '../../../shared/proto';
import { h } from '../../dom';
import { frames, type Make } from '../types';

/**
 * One big wooden spoon. Any swipe upwards flicks it, and so does a plain tap, always with the same arc.
 * It bends for as long as a thumb pulls it, and what the TV thinks of the flick comes back as `r`:
 * that is known at once, because the mouth keeps to its timetable, and it is shown at the moment it happens.
 */
type Dish = 'porridge' | 'spinach' | 'fish' | 'peas';
interface Verdict { k: 'gulp' | 'slap' | 'back'; /** TV ms */ at: number; n: number; seq: number; note?: string }
interface SpoonPad extends CustomPad { food: Dish; tone: string; note: string; /** TV ms: loaded from here on */ ready: number; big?: boolean; once?: boolean; hold?: string; r?: Verdict; load: number }
const MESS: Record<Dish, [string, string]> = { porridge: ['#f3dca6', '#d9b56c'], spinach: ['#3f9a3a', '#2c7430'], fish: ['#7fb6dd', '#4d86b5'], peas: ['#8ccf3f', '#5f9e25'] };
const INK = '#1d1a26';

export default ((raw, ctx) => {
  const pad = raw as SpoonPad, label = h('div.big', null, ''), note = h('div.mid', null, pad.note ?? '');
  const cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%';
  const el = h('div.pad.spoonpad', { style: 'touch-action:none;justify-content:flex-start;overflow:hidden' }, cv, h('div', { style: 'position:relative;pointer-events:none;text-align:center' }, label, note)), c = cv.getContext('2d')!;
  let id = -1, low = 0, downAt = 0, fired = false, pull = 0, y0 = 0, mine = 0, swing = 0, swingV = 0, bend = 0, flew = 9, plop = 1, shown = 0, mess = 0, drips: number[] = [], word = '', wordT = 0, spent = false, nudge = 0, was = false;
  const ready = () => Math.max(pad.ready ?? 0, mine), loaded = () => ctx.now() >= ready() && !spent && !pad.hold;
  const flick = (t: number) => {
    if (fired) return; fired = true;
    if (!loaded()) { if (performance.now() - nudge > 260) { nudge = performance.now(); ctx.send({ n: 1, t }); } swingV += 5; ctx.play('tick'); return; }
    mine = Math.max(t, ctx.now() - 300) + (pad.load ?? 1200); if (pad.once) spent = true; ctx.send({ v: 1, t }); flew = 0; swingV = -34; ctx.play('up'); ctx.buzz([14, 20, 40]);
  };
  const Y = (e: PointerEvent) => e.clientY;
  el.addEventListener('pointerdown', e => { e.preventDefault(); if (id >= 0 && !e.isPrimary) return; id = e.pointerId; try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } fired = false; y0 = low = Y(e); downAt = ctx.now(); pull = 0; ctx.play('tick'); });
  el.addEventListener('pointermove', e => { if (e.pointerId !== id || fired) return; const y = Y(e); low = Math.max(low, y); pull = Math.max(0, Math.min(1, (y - y0) / 130)); if (low - y > 26) flick(ctx.now()); });
  // a short tap meant the moment it touched the glass
  const up = (e: PointerEvent) => { if (e.pointerId !== id) return; const t = ctx.now(); flick(t - downAt < 260 && low - y0 < 20 ? downAt : t); id = -1; pull = 0; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', e => { if (e.pointerId === id) { id = -1; pull = 0; } });

  const heap = (x: number, y: number, s: number, a: number) => {
    const [m, d] = MESS[pad.food] ?? MESS.porridge; c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s); c.lineWidth = 5; c.strokeStyle = INK; c.lineJoin = 'round'; c.fillStyle = m;
    if (pad.food === 'fish') { c.beginPath(); c.moveTo(0, -58); c.bezierCurveTo(36, -36, 34, 10, 8, 32); c.lineTo(32, 62); c.lineTo(0, 50); c.lineTo(-32, 62); c.lineTo(-8, 32); c.bezierCurveTo(-34, 10, -36, -36, 0, -58); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -30, 11, 0, 7); c.fill(); c.lineWidth = 3; c.stroke(); c.fillStyle = INK; c.beginPath(); c.arc(2, -28, 5, 0, 7); c.fill(); }
    else if (pad.food === 'peas') for (const [px, py] of [[-28, 10], [28, 10], [0, 14], [-15, -12], [16, -12], [0, -34]] as const) { c.fillStyle = (px + py) % 3 ? m : '#a5e055'; c.beginPath(); c.arc(px, py, 18, 0, 7); c.fill(); c.stroke(); }
    else { c.beginPath(); c.moveTo(-50, 12); c.bezierCurveTo(-60, -14, -34, -20, -28, -24); c.bezierCurveTo(-24, -48, 6, -52, 14, -34); c.bezierCurveTo(38, -40, 48, -14, 46, -6); c.bezierCurveTo(62, 6, 48, 22, 34, 20); c.lineTo(-34, 22); c.closePath(); c.fill(); c.stroke(); c.fillStyle = d; for (const [px, py] of [[-20, -4], [10, -16], [26, 6]] as const) { c.beginPath(); c.arc(px, py, 6, 0, 7); c.fill(); } if (pad.food === 'spinach') { c.strokeStyle = d; c.lineWidth = 4; c.beginPath(); c.moveTo(-34, 8); c.quadraticCurveTo(-10, -26, 6, 4); c.quadraticCurveTo(20, -20, 36, 2); c.stroke(); } }
    c.restore();
  };

  frames(el, dt => {
    const q = Math.min(2, devicePixelRatio || 1), w = el.clientWidth, H = el.clientHeight; if (!w) return;
    if (cv.width !== Math.round(w * q) || cv.height !== Math.round(H * q)) { cv.width = Math.round(w * q); cv.height = Math.round(H * q); }
    c.setTransform(q, 0, 0, q, 0, 0); c.clearRect(0, 0, w, H);
    const now = ctx.now(), on = loaded(), r = pad.r;
    if (r && r.seq !== shown && now >= r.at) {
      shown = r.seq; wordT = 1.25; if (r.note) note.textContent = r.note;
      if (r.k === 'gulp') { word = r.n > 1 ? `GULP! +${r.n}` : 'GULP!'; ctx.play('chime'); ctx.buzz([30, 30, 60]); }
      else { word = r.k === 'back' ? 'ACHOO!' : 'SPLAT!'; mess = 1; drips = Array.from({ length: 9 }, () => 0.5 + Math.random() * 0.7); ctx.play('hurt'); ctx.buzz([160, 40, 60]); }
    }
    wordT = Math.max(0, wordT - dt); const wiping = mess > 0; if (mess > 0) { const left = (ready() - now) / 1000; mess = Math.max(0, pad.once ? mess - dt * 0.4 : left > 0.05 ? Math.min(1, left / 1.7) : 0); if (!mess) ctx.play('squeak'); }
    if (on !== was) { was = on; if (on) { plop = 0; ctx.play('pop'); ctx.buzz(12); } }
    label.textContent = pad.hold ? pad.hold : wiping ? 'Wipe, wipe!' : spent ? 'Done!' : on ? (id >= 0 && !fired ? 'Let go!' : pad.big ? 'Double portion!' : 'Flick!') : ' ';
    // the spoon: bent by the thumb, straight when it lets go, and a good deal of wobble after that
    const want = id >= 0 && !fired ? 0.35 + pull * 0.65 : on ? 0.12 : 0; swingV += ((want - swing) * 420 - swingV * 9) * dt; swing += swingV * dt; swing = Math.max(-1.1, Math.min(1.3, swing)); bend = swing;
    plop = Math.min(1, plop + dt * 5); flew += dt;
    const top = Math.max(H * 0.18, label.parentElement!.offsetHeight + 8), L = Math.min(H - top - 6, w * 1.35), foot = H + L * 0.1, x = w / 2, len = foot - top - L * 0.16, dx = bend * len * 0.13, tx = x + dx, ty = top + L * 0.16 + Math.max(0, bend) * len * 0.3, b = Math.min(w * 0.2, L * 0.2);
    c.lineCap = 'round'; c.lineJoin = 'round';
    const stem = (lw: number, col: string) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(x, foot); c.quadraticCurveTo(x, (foot + ty) / 2, tx, ty + b * 0.8); c.stroke(); }; stem(b * 0.52 + 9, INK); stem(b * 0.52, '#e2a75e'); stem(b * 0.12, '#f2c27f');
    c.save(); c.translate(tx, ty); c.rotate(bend * 0.12); c.fillStyle = '#e2a75e'; c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.ellipse(0, 0, b, b * 1.14, 0, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#c98a45'; c.beginPath(); c.ellipse(0, 2, b * 0.76, b * 0.88, 0, 0, 7); c.fill(); c.restore();
    const s = (b / 50) * (pad.big ? 1.45 : 1);
    if (on) heap(tx, ty - b * 0.1 - (1 - plop) * H * 0.3, s * (0.9 + 0.1 * Math.sin(plop * Math.PI)), bend * 0.15);
    // off it goes, over the edge of the glass
    if (flew < 0.55) { const k = flew / 0.42; c.globalAlpha = Math.max(0, 1 - k * 0.6); for (let i = 0; i < 3; i++) { c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 7; c.beginPath(); c.moveTo(x + (i - 1) * b * 0.7, ty - H * k * 0.9 + b); c.lineTo(x + (i - 1) * b * 0.7, ty - H * k * 0.9 + b * 2.6); c.stroke(); } c.globalAlpha = 1; heap(x, ty - H * 1.15 * k, s * (1 - k * 0.35), k * 5); }
    // which way is up
    if (on && id < 0) { const t = (performance.now() / 850) % 1, ax = x + Math.min(w * 0.34, b * 2.5); c.globalAlpha = Math.sin(t * Math.PI); for (const [lw, col] of [[17, INK], [9, '#fff']] as const) { c.strokeStyle = col; c.lineWidth = lw; const y = lerp(H * 0.8, H * 0.5, t), a = b * 0.5; c.beginPath(); c.moveTo(ax, y + a * 2); c.lineTo(ax, y); c.moveTo(ax - a, y + a); c.lineTo(ax, y); c.lineTo(ax + a, y + a); c.stroke(); } c.globalAlpha = 1; }
    // it came back
    if (mess > 0) { const m = MESS[pad.food]?.[0] ?? '#3f9a3a', f = H * (1.05 - mess * 0.72); c.fillStyle = m; c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.moveTo(-10, H + 20); c.lineTo(-10, f); const nn = drips.length; for (let i = 0; i < nn; i++) { const a = (i / nn) * w, d = (w / nn), k = f - drips[i]! * 26; c.bezierCurveTo(a + d * 0.2, k - 22, a + d * 0.8, k - 22, a + d, f + (i % 2 ? 14 : 2)); } c.lineTo(w + 10, H + 20); c.closePath(); c.fill(); c.stroke(); }
    if (wordT > 0) { const k = 1.25 - wordT, z = Math.min(1, k * 7), fs = Math.min(w * 0.2, H * 0.24) * (0.6 + 0.4 * z + Math.sin(z * Math.PI) * 0.25); c.save(); c.translate(w / 2, H * 0.55); c.rotate(-0.07); c.globalAlpha = Math.min(1, wordT * 5); c.font = `800 ${Math.round(fs)}px Shantell, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = fs * 0.24; c.strokeStyle = INK; c.strokeText(word, 0, 0); c.fillStyle = word.startsWith('GULP') ? '#ffe05a' : '#fff'; c.fillText(word, 0, 0); c.restore(); }
  });
  return { el, update(u) { for (const k of ['food', 'ready', 'big', 'once', 'hold', 'r', 'load'] as const) if (k in u) (pad as Record<string, unknown>)[k] = u[k]; if ('fresh' in u) { spent = false; mine = 0; mess = 0; } if (typeof u.note === 'string') note.textContent = u.note; } };
}) as Make;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
