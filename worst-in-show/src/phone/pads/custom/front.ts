import { h } from '../../dom';
import type { CustomPad } from '../../../shared/proto';
import { rideAt, shutAt, type Ride } from '../../../stage/rounds/_front_path';
import { frames, type Make } from '../types';

interface FrontPad extends CustomPad {
  /** what to do, three words */ label: string; sub?: string;
  /** half the width of the pavement in units */ half: number;
  /** where the thumb is, -half to half */ x: number;
  ride?: Ride | null;
  /** feet nailed down */ lock?: boolean;
  /** up on the roof with a flowerpot */ roof?: boolean;
  bricks?: number;
  /** tonight there is only one lamp: windows are shown near it */ dark?: boolean;
  /** the pavement moves this many units a second */ belt?: number;
}
const INK = '#1d1a26';

/** A pavement for one thumb. The windows slide over it exactly as they do on the television, and your shoes stand where your thumb is. */
const front: Make<FrontPad> = (pad, ctx) => {
  const label = h('div.big', { style: 'position:relative;pointer-events:none;color:#fff6df' }, pad.label), sub = h('div.mid', { style: 'position:relative;pointer-events:none;color:#ecd9b4;min-height:1.3em' }, pad.sub ?? '');
  const cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%';
  const el = h('div.pad', { style: 'touch-action:none;justify-content:flex-start;background:#4b3a2b;overflow:hidden' }, cv, h('div', { style: 'position:relative;pointer-events:none;width:100%;text-align:center' }, label, sub));
  const c = cv.getContext('2d')!;
  let x = Number(pad.x) || 0, on = false, id = -1, last = 0, dirty = false, moved = false, hop = 0, walk = 0, nail = pad.lock ? 1 : 0, shown = x, flash = 0, step = 0;
  const M = 30, at = (e: PointerEvent) => { const r = el.getBoundingClientRect(), k = (e.clientX - r.left - M) / Math.max(1, r.width - M * 2); return (Math.min(1, Math.max(0, k)) * 2 - 1) * pad.half; };
  const send = () => { last = performance.now(); dirty = false; ctx.send({ x: Math.round(x * 100) / 100, t: ctx.now() }); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); if (on && !e.isPrimary) return; try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } id = e.pointerId; hop = 1; if (pad.lock) { ctx.play('no'); return; } on = moved = true; x = at(e); ctx.play('tick'); ctx.buzz(8); send(); });
  el.addEventListener('pointermove', e => { if (!on || e.pointerId !== id || pad.lock) return; const n = at(e); if (Math.abs(n - x) > 0.02) { x = n; dirty = true; } });
  const up = (e: PointerEvent) => { if (!on || e.pointerId !== id) return; on = false; if (!pad.lock && dirty) send(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

  const shoes = (X: number, Y: number, s: number, lift: number) => {
    for (const d of [-1, 1]) {
      const y = Y - Math.max(0, d * lift) * s * 0.35; c.save(); c.translate(X + d * s * 0.42, y); c.lineWidth = Math.max(3, s * 0.09); c.strokeStyle = INK; c.lineJoin = 'round';
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-s * 0.38, 0, s * 0.76, s * 0.24, s * 0.1); c.fill(); c.stroke();
      c.fillStyle = ctx.me.c; c.beginPath(); c.moveTo(-s * 0.36, 0); c.quadraticCurveTo(-s * 0.4, -s * 0.6, 0, -s * 0.62); c.quadraticCurveTo(s * 0.4, -s * 0.6, s * 0.36, 0); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.lineWidth = Math.max(3, s * 0.12); c.moveTo(0, -s * 0.6); c.lineTo(-d * s * 0.06, -s * 1.05); c.stroke(); c.restore();
    }
  };
  frames(el, dt => {
    const q = Math.min(2, devicePixelRatio || 1), w = el.clientWidth, H = el.clientHeight; if (!w || !H) return;
    if (cv.width !== Math.round(w * q) || cv.height !== Math.round(H * q)) { cv.width = Math.round(w * q); cv.height = Math.round(H * q); }
    c.setTransform(q, 0, 0, q, 0, 0); c.clearRect(0, 0, w, H);
    if (dirty && !pad.lock && performance.now() - last > 255) send();
    hop = Math.max(0, hop - dt * 4); flash = Math.max(0, flash - dt * 2); nail += ((pad.lock ? 1 : 0) - nail) * Math.min(1, dt * 12);
    const px = (u: number) => M + ((u / pad.half + 1) / 2) * (w - M * 2), unit = (w - M * 2) / (pad.half * 2), top = Math.max(64, H * 0.3), Y = H * 0.76, hi = H - top - 10;
    // the pavement: big stones, seen from above
    c.fillStyle = '#d9c7a2'; c.fillRect(0, top, w, H - top); c.fillStyle = '#b39c74'; c.fillRect(0, H - 14, w, 14); walk += (pad.belt ?? 0) * unit * dt;
    c.strokeStyle = 'rgba(80,58,34,.35)'; c.lineWidth = 2; const gap = Math.max(34, unit * 2.4); for (let i = -1; i < w / gap + 1; i++) { const X = i * gap + (((walk % gap) + gap) % gap); c.beginPath(); c.moveTo(X, top); c.lineTo(X, H - 14); c.stroke(); } c.beginPath(); c.moveTo(0, top + (H - top) / 2); c.lineTo(w, top + (H - top) / 2); c.stroke();
    if (pad.belt) { c.fillStyle = 'rgba(80,58,34,.4)'; const d = Math.sign(pad.belt), g2 = 64; for (let i = -1; i < w / g2 + 1; i++) { const X = i * g2 + (((walk % g2) + g2) % g2); c.beginPath(); c.moveTo(X - d * 8, H - 40); c.lineTo(X + d * 10, H - 28); c.lineTo(X - d * 8, H - 16); c.fill(); } }
    // the windows, as patches of light
    const r = pad.ride, s = r ? (ctx.now() - r.t0) / 1000 : 0;
    if (r) {
      const m = rideAt(r, s), lamp = Math.sin(s * 1.5) * pad.half * 0.9;
      r.xs.forEach((d, i) => {
        const X = px(m + d), W = r.w * unit, k = shutAt(r, i, s), a = pad.dark ? Math.max(0, 1 - Math.abs(m + d - lamp) / (pad.half * 0.42)) : 1; if (X < -W * 2 || X > w + W * 2 || a <= 0) return;
        c.save(); c.globalAlpha = a; c.translate(X, top + hi / 2 + 2); c.lineWidth = 6; c.strokeStyle = '#7a5a34'; c.fillStyle = '#fff3b8';
        if (r.round) { const R = Math.max(18, Math.min(hi * 0.46, W * 1.25)); c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill(); c.stroke(); c.setLineDash([5, 7]); c.lineWidth = 3; c.beginPath(); c.moveTo(0, -R); c.lineTo(0, R); c.stroke(); }
        else {
          c.beginPath(); c.roundRect(-W, -hi / 2 + 3, W * 2, hi - 10, 8); c.fill(); c.stroke();
          if (k > 0) { c.fillStyle = '#6b4a30'; c.fillRect(-W + 3, -hi / 2 + 6, (W - 3) * k, hi - 16); c.fillRect(W - 3 - (W - 3) * k, -hi / 2 + 6, (W - 3) * k, hi - 16); if (k >= 1) { c.strokeStyle = '#e9d3a4'; c.lineWidth = 5; const z = Math.min(W * 0.6, 22); c.beginPath(); c.moveTo(-z, -z); c.lineTo(z, z); c.moveTo(z, -z); c.lineTo(-z, z); c.stroke(); } }
        }
        c.restore();
      });
    }
    // your own shoes, and a flowerpot if you are up on the roof
    const v = x - shown; shown += v * Math.min(1, dt * 18); step += Math.abs(v) * dt * 60; const X = px(shown), S = Math.max(26, Math.min(48, w * 0.105));
    if (!moved && !pad.lock) { const k = (Math.sin(performance.now() / 260) + 1) / 2; c.fillStyle = `rgba(75,58,43,${0.35 + k * 0.45})`; for (const d of [-1, 1]) { c.beginPath(); c.moveTo(X + d * (S * 1.7 + k * 8), Y - S * 0.7); c.lineTo(X + d * (S * 2.3 + k * 8), Y - S * 0.2); c.lineTo(X + d * (S * 1.7 + k * 8), Y + S * 0.3); c.fill(); } }
    if (on) { c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(X - 3, top, 6, H - top); }
    shoes(X, Y - hop * 10, S, Math.abs(v) > 0.05 ? Math.sin(step * 0.9) : 0);
    if (pad.roof) { const y = Y - S * 1.5 - hop * 14, z = S * 0.62; c.lineWidth = 4; c.strokeStyle = INK; c.fillStyle = '#c4693f'; c.beginPath(); c.moveTo(X - z, y - z * 0.6); c.lineTo(X + z, y - z * 0.6); c.lineTo(X + z * 0.66, y + z * 0.7); c.lineTo(X - z * 0.66, y + z * 0.7); c.closePath(); c.fill(); c.stroke(); c.strokeStyle = '#4d7a3a'; c.beginPath(); c.moveTo(X, y - z * 0.6); c.lineTo(X, y - z * 1.5); c.stroke(); c.fillStyle = '#f56fae'; c.strokeStyle = INK; c.beginPath(); c.arc(X, y - z * 1.6, z * 0.42, 0, 7); c.fill(); c.stroke(); }
    if (nail > 0.05) { c.fillStyle = '#8d929a'; c.strokeStyle = INK; c.lineWidth = 2; for (const d of [-1, 1]) { const y = Y - S * 0.35 - (1 - nail) * 60; c.fillRect(X + d * S * 0.42 - 2, y - 8, 4, 16); c.beginPath(); c.roundRect(X + d * S * 0.42 - 8, y - 13, 16, 6, 3); c.fill(); c.stroke(); } }
    // bricks you have earned, in a pile in the corner
    for (let i = 0; i < Math.min(6, pad.bricks ?? 0); i++) { c.fillStyle = '#c9502f'; c.strokeStyle = INK; c.lineWidth = 3; const bx = 12 + (i % 2) * 6, by = H - 26 - i * 15; c.beginPath(); c.roundRect(bx, by - flash * 14, 36, 15, 3); c.fill(); c.stroke(); }
    // time left, along the edge of the pavement
    if (r && !pad.lock) { const k = Math.max(0, Math.min(1, 1 - s / r.T)); c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, top - 9, w, 9); c.fillStyle = k * r.T < 2.5 ? '#ffb13d' : '#ffe9a8'; c.fillRect(0, top - 9, w * k, 9); }
  });
  return {
    el,
    update(u) {
      if ('label' in u) label.textContent = String(u.label); if ('sub' in u) sub.textContent = String(u.sub ?? '');
      if ('lock' in u) { if (u.lock && !pad.lock) { if (dirty) send(); ctx.buzz([40, 60, 40]); on = false; dirty = false; } if (!u.lock) moved = false; }
      if (Number(u.bricks) > Number(pad.bricks ?? 0)) flash = 1; Object.assign(pad, u); if ('x' in u && !on) { x = Number(u.x) || 0; }
    },
    close() { if (dirty && !pad.lock) send(); },
  };
};
export default front;
