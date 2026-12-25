import type { BeatPad, CutPad, SlingPad } from '../../shared/proto';
import { h } from '../dom';
import { still } from '../mini';
import { frames, type Make } from './types';

/** A canvas that fills the pad and stays sharp. */
function stage(el: HTMLElement): { c: CanvasRenderingContext2D; size(): [number, number] } {
  const cv = document.createElement('canvas'); el.prepend(cv);
  const c = cv.getContext('2d')!;
  return { c, size() { const q = Math.min(2, devicePixelRatio || 1), w = el.clientWidth, H = el.clientHeight; if (cv.width !== Math.round(w * q) || cv.height !== Math.round(H * q)) { cv.width = Math.round(w * q); cv.height = Math.round(H * q); } c.setTransform(q, 0, 0, q, 0, 0); c.clearRect(0, 0, w, H); return [w, H]; } };
}

/** What people in the custard have to throw instead of themselves. It fills a circle of radius `r`. */
function cabbage(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.save(); c.translate(x, y); c.scale(r, r); c.lineJoin = c.lineCap = 'round'; c.strokeStyle = '#1d1a26';
  // outside leaves with wavy edges, then a paler heart with veins
  for (const [q, bumps, amp, fill, turn] of [[1, 9, 0.07, '#5d9a3f', 0], [0.76, 7, 0.06, '#8cc765', 0.5], [0.5, 5, 0.05, '#c6e89a', 1.1]] as const) { c.beginPath(); for (let i = 0; i <= 72; i++) { const a = (i / 72) * Math.PI * 2, d = q * (1 - amp + amp * Math.abs(Math.sin((a * bumps) / 2 + turn)) * 2); c.lineTo(Math.cos(a) * d, Math.sin(a) * d); } c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = q === 1 ? 0.09 : 0.05; c.stroke(); }
  c.strokeStyle = '#f1fbdc'; c.lineWidth = 0.05; for (let i = 0; i < 7; i++) { const a = i * 0.898 + 0.3, u = Math.cos(a), v = Math.sin(a); c.beginPath(); c.moveTo(u * 0.56, v * 0.56); c.quadraticCurveTo(u * 0.72 - v * 0.05, v * 0.72 + u * 0.05, u * 0.9, v * 0.9); c.stroke(); }
  c.strokeStyle = '#5d9a3f'; c.lineWidth = 0.055; c.beginPath(); c.arc(0.02, 0.04, 0.24, 0.4, 4.4); c.stroke(); c.beginPath(); c.arc(-0.02, 0, 0.1, 3.4, 7.4); c.stroke();
  c.restore();
}

/** Pull back like a slingshot. It stays loaded and can be changed until everyone launches at once. */
export const sling: Make<SlingPad> = (pad, ctx) => {
  const label = h('div.big', null, pad.label), sub = h('div.mid', null, pad.sub ?? 'Pull back, aim, wait for the bell');
  const el = h('div.pad.sling', null, h('div.txt', null, label, sub));
  const { c, size } = stage(el);
  const face = still(ctx.me.d, 220), veg = !!pad.veg;
  let a = Math.PI / 2, p = 0, dragging = false, id = -1, real = false, ox = 0, oy = 0, last = 0, dirty = false, over = false, wob = 0;
  const pull = (e: PointerEvent) => {
    const r = el.getBoundingClientRect(), R = Math.min(r.width, r.height) * 0.36;
    let dx = e.clientX - ox, dy = e.clientY - oy; const m = Math.hypot(dx, dy);
    if (m > 24) real = true;
    if (m < 8) { p = 0; return; }
    if (pad.back === false) { dx = -dx; dy = -dy; }
    a = Math.atan2(dy, -dx); p = Math.min(1, m / R); dirty = true;
  };
  el.addEventListener('pointerdown', e => { e.preventDefault(); if (over || (dragging && real && !e.isPrimary)) return; /* a thumb that brushes the screen does not steal the shot */ try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } dragging = true; real = false; id = e.pointerId; ox = e.clientX; oy = e.clientY; ctx.play('tick'); });
  el.addEventListener('pointermove', e => { if (dragging && !over && e.pointerId === id) { const was = p; pull(e); if (Math.floor(was * 10) !== Math.floor(p * 10)) { ctx.play('tick'); ctx.buzz(5); } } });
  const up = (e: PointerEvent) => { if (!dragging || e.pointerId !== id) return; dragging = false; if (!over) { ctx.send({ a, p, t: ctx.now() }); dirty = false; ctx.play(p > 0.05 ? 'pop' : 'no'); } };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  frames(el, dt => {
    const [w, H] = size(), x = w / 2, y = H * 0.56, R = Math.min(w, H) * 0.3, left = pad.end - ctx.now();
    if (dirty && !over && performance.now() - last > 110) { last = performance.now(); dirty = false; ctx.send({ a, p, t: ctx.now() }); }
    if (left <= 0 && !over) { over = true; ctx.send({ a, p, t: ctx.now(), done: 1 }); ctx.play('up'); ctx.buzz(60); label.textContent = p > 0.05 ? 'Off you go!' : 'You forgot to aim!'; sub.textContent = ''; wob = 1; }
    wob = Math.max(0, wob - dt * 2.4);
    const ux = Math.cos(a), uy = -Math.sin(a), px = x - ux * p * R * 0.9, py = y - uy * p * R * 0.9;
    c.lineCap = 'round';
    // countdown ring
    const k = Math.max(0, Math.min(1, left / 6000)); c.lineWidth = 10; c.strokeStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.arc(x, y, R * 1.28, 0, 7); c.stroke(); c.strokeStyle = left < 2500 ? '#ffd23e' : 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(x, y, R * 1.28, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); c.stroke();
    if (p > 0.03 && !over) {
      // rubber band, then a fat arrow the way you will fly
      c.strokeStyle = 'rgba(29,26,38,.55)'; c.lineWidth = 12 - p * 5; c.beginPath(); c.moveTo(x - uy * R * 0.62, y + ux * R * 0.62); c.lineTo(px, py); c.lineTo(x + uy * R * 0.62, y - ux * R * 0.62); c.stroke();
      const L = R * (0.4 + p * 1.05), hx = x + ux * L, hy = y + uy * L; c.strokeStyle = c.fillStyle = '#fff'; c.lineWidth = 20; c.beginPath(); c.moveTo(x, y); c.lineTo(hx, hy); c.stroke();
      c.beginPath(); c.moveTo(hx + ux * 34, hy + uy * 34); c.lineTo(hx - uy * 30, hy + ux * 30); c.lineTo(hx + uy * 30, hy - ux * 30); c.fill();
    }
    const fy = over ? y - (1 - wob) * H * 1.3 * (p > 0.05 ? 1 : 0) : py, fx = over ? x + ux * (1 - wob) * w * (p > 0.05 ? 1 : 0) : px;
    if (veg) { cabbage(c, fx, fy, R * 0.56); return; }
    c.fillStyle = '#fffdf6'; c.strokeStyle = '#1d1a26'; c.lineWidth = 6; c.beginPath(); c.arc(fx, fy, R * 0.5, 0, 7); c.fill(); c.stroke();
    if (face.width > 10) { const s = Math.min((R * 0.86) / face.width, (R * 0.86) / face.height); c.drawImage(face, fx - (face.width * s) / 2, fy - (face.height * s) / 2, face.width * s, face.height * s); }
  });
  return { el, update(u) { if ('end' in u) { pad.end = Number(u.end); over = false; p = 0; label.textContent = pad.label; } }, close() { if (!over && p > 0) ctx.send({ a, p, t: ctx.now() }); } };
};

/** Rings close in on a drum. Hit it when they meet. Entirely judged here, on this phone's clock. */
export const beat: Make<BeatPad> = (pad, ctx) => {
  const head = h('div.big', { style: 'position:relative;pointer-events:none' }, pad.label), el = h('div.pad.beat', { style: 'justify-content:flex-start' }, head);
  // beats before the start are for practice: nobody marks them, so nobody is told off
  const lesson = () => pad.beats[0]! < 0 && ctx.now() < pad.t0 - pad.gap / 2;
  const { c, size } = stage(el);
  const times = pad.beats.map(b => pad.t0 + b * pad.gap), res: (number | null)[] = times.map(() => null), hits: { t: number; e: number | null }[] = [];
  let hit = 0, word = '', wordT = 0, sentN = -1;
  const report = () => { const n = times.filter(t => ctx.now() > t + 320).length; if (n !== sentN) { sentN = n; ctx.send({ e: res.slice(0, n), n }); } };
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); const t = ctx.now(); hit = 1;
    let best = -1, be = 1e9;
    times.forEach((b, i) => { const d = t - b; if (res[i] === null && Math.abs(d) < Math.abs(be) && Math.abs(d) < 320) { be = d; best = i; } });
    if (best >= 0) { res[best] = Math.round(be); const l = be - (pad.lean ?? 0), g = Math.abs(l), near = pad.near ?? 150; word = g < near * 0.47 ? 'PERFECT!' : g < near ? 'Good!' : lesson() ? '' : l < 0 ? 'Early!' : 'Late!'; ctx.play(g < near || lesson() ? 'down' : 'no'); ctx.buzz(g < near * 0.47 ? 25 : 10); } else if (lesson() || !times.some(b => Math.abs(t - b) < pad.gap)) { word = ''; ctx.play('down'); } else { word = 'Oops!'; ctx.play('no'); }
    wordT = 1; hits.push({ t, e: best >= 0 ? be : null }); ctx.send({ w: 'hit', x: best >= 0 ? Math.round(be) : 999, t });
  });
  frames(el, dt => {
    const say = lesson() ? 'Practice: tap when the rings meet!' : pad.label; if (head.textContent !== say) head.textContent = say;
    const [w, H] = size(), x = w / 2, y = H * 0.56, R = Math.min(w, H) * 0.24, t = ctx.now(); hit = Math.max(0, hit - dt * 6); wordT = Math.max(0, wordT - dt * 1.6);
    times.forEach((b, i) => { const d = b - t; if (d < -250 || d > pad.gap * 2.2 || (res[i] !== null && d < 60)) return; const k = Math.max(0, d / (pad.gap * 2.2)); c.strokeStyle = `rgba(255,255,255,${1 - k * 0.8})`; c.lineWidth = 8 + (1 - k) * 8; c.beginPath(); c.arc(x, y, R * (1 + k * 2.1), 0, 7); c.stroke(); });
    c.fillStyle = '#fffdf6'; c.strokeStyle = '#1d1a26'; c.lineWidth = 9; c.beginPath(); c.arc(x, y, R * (0.94 - hit * 0.1), 0, 7); c.fill(); c.stroke();
    if (wordT > 0) { c.globalAlpha = Math.min(1, wordT * 2); c.fillStyle = '#1d1a26'; c.font = `800 ${Math.round(R * 0.42)}px Shantell`; const fit = Math.min(1, (R * 1.6) / c.measureText(word).width); if (fit < 1) c.font = `800 ${Math.floor(R * 0.42 * fit)}px Shantell`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(word, x, y); c.globalAlpha = 1; }
    report();
  });
  return { el, close() { ctx.send({ e: res, n: times.length, done: 1 }); } };
};

/** One straight cut through a shape. The shape is a closed polygon in a 1000 square. */
export const cut: Make<CutPad> = (pad, ctx) => {
  const ask = h('div.big', { style: 'position:relative;pointer-events:none' }, pad.ask);
  const el = h('div.pad', { style: 'touch-action:none;justify-content:flex-start' }, ask);
  const { c, size } = stage(el);
  let l: [number, number, number, number] | null = null, on = false, id = -1, over = false, box = [0, 0, 1] as [number, number, number], dirty = false, last = 0;
  const at = (e: PointerEvent): [number, number] => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left - box[0]) / box[2], (e.clientY - r.top - box[1]) / box[2]]; };
  el.addEventListener('pointerdown', e => { e.preventDefault(); if (over || (on && !e.isPrimary)) return; id = e.pointerId; try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } const [x, y] = at(e); l = [x, y, x, y]; on = true; ctx.play('tick'); });
  el.addEventListener('pointermove', e => { if (on && l && !over && e.pointerId === id) { const [x, y] = at(e); l[2] = x; l[3] = y; dirty = true; } });
  const up = (e: PointerEvent) => { if (!on || e.pointerId !== id) return; on = false; if (l && !over && Math.hypot(l[2] - l[0], l[3] - l[1]) > 60) { ctx.send({ c: l.map(Math.round), t: ctx.now() }); dirty = false; ctx.play('up'); ctx.buzz(20); } };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  frames(el, () => {
    const [w, H] = size(), s = Math.min(w * 0.94, H * 0.74) / 1000; box = [(w - 1000 * s) / 2, H * 0.6 - 500 * s, s];
    const left = pad.end - ctx.now();
    if (left <= 0 && !over) { over = true; if (l) ctx.send({ c: l.map(Math.round), t: ctx.now(), done: 1 }); ask.textContent = 'Chop!'; ctx.play('thud'); }
    else if (dirty && performance.now() - last > 140) { last = performance.now(); dirty = false; ctx.send({ c: l!.map(Math.round), t: ctx.now() }); }
    c.save(); c.translate(box[0], box[1]); c.scale(s, s); c.lineJoin = c.lineCap = 'round';
    c.beginPath(); for (let i = 0; i < pad.shape.length; i += 2) c.lineTo(pad.shape[i]!, pad.shape[i + 1]!); c.closePath(); c.fillStyle = pad.fill; c.fill(); c.lineWidth = 16; c.strokeStyle = '#1d1a26'; c.stroke();
    if (l) { const dx = l[2] - l[0], dy = l[3] - l[1], m = Math.hypot(dx, dy) || 1, q = 2200; if (m > 20) { c.setLineDash([34, 30]); c.lineWidth = 15; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(l[0] - (dx / m) * q, l[1] - (dy / m) * q); c.lineTo(l[0] + (dx / m) * q, l[1] + (dy / m) * q); c.stroke(); c.lineWidth = 6; c.strokeStyle = '#1d1a26'; c.stroke(); } }
    c.restore();
    const k = Math.max(0, Math.min(1, left / 10000)); c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(w * 0.1, H - 22, w * 0.8, 10); c.fillStyle = '#fff'; c.fillRect(w * 0.1, H - 22, w * 0.8 * k, 10);
  });
  return { el, close() { if (l && !over) ctx.send({ c: l.map(Math.round), t: ctx.now(), done: 1 }); } };
};
