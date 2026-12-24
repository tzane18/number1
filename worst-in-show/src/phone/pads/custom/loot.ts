import type { CustomPad } from '../../../shared/proto';
import { BUTLER, DISHES } from '../../../stage/rounds/_loot_food';
import { h } from '../../dom';
import { still } from '../../mini';
import { frames, type Make } from '../types';

/**
 * One fat slider, and next to it your own trousers, which show what the thumb is doing. The whole glass is the slider.
 * When the light is on the same movement only makes the trousers wobble, here and on the stage.
 */
export interface LootPad extends CustomPad {
  /** which dish */ i: number; max: number; /** TV time when the light comes back */ end: number;
  /** dark: help yourself. lit: look innocent. safe, caught: what became of you */ st: 'dark' | 'lit' | 'safe' | 'caught' | 'end';
  /** barrel instead of trousers */ barrel?: boolean; word?: string; sub?: string; foot?: string; /** return visit: what somebody else is doing */ peek?: string;
}
const CREAM = '#fff4dc', INK = '#1d1a26';

export default ((raw, ctx) => {
  const pad = raw as LootPad, dish = DISHES[pad.i] ?? DISHES[0]!, max = pad.max, c1 = ctx.me.c;
  const big = h('div.big', { style: 'font-size:min(9vw,10vh,46px);white-space:nowrap' }), sub = h('div.mid', { style: 'font-size:min(5.4vw,6.4vh,27px)' }), foot = h('div.mid', { style: 'position:absolute;left:8px;right:8px;bottom:calc(8px + var(--sb));font-size:min(5vw,6vh,24px);pointer-events:none' });
  const cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%';
  const top = h('div', { style: 'position:relative;pointer-events:none;text-align:center;width:100%' }, big, sub);
  const el = h('div.pad.lootpad', { style: 'touch-action:none;justify-content:flex-start;transition:background .35s,color .35s' }, cv, top, foot);
  const g = cv.getContext('2d')!, food = still(dish.d, 170, true), butler = still(BUTLER, 220, true), me = still(ctx.me.d, 300);
  let v = 0, n = 1, sent = -1, last = 0, over = false, touched = false, down = -1, y0 = 0, wob = 0, wobV = 0, shown = 0, wig = 0, t = 0, rail = { x: 0, y: 1, w: 1, h: 1 };
  const words = () => {
    const dark = pad.st === 'dark'; el.style.background = dark ? '#17132f' : pad.st === 'caught' ? '#d8392f' : ''; el.style.color = dark || pad.st === 'caught' ? '#fff' : '';
    big.textContent = dark ? (over ? 'Hands off!' : `${n} ${n === 1 ? dish.one : dish.many}`) : pad.word || 'Look innocent!';
    sub.textContent = dark ? (over ? 'The light is coming' : touched ? `${n * dish.kilo} kilos. ${['Very innocent.', 'A bit snug.', 'Rather tight!', 'Creaking!', 'The butler sniffs!'][Math.min(4, Math.floor(((n - 1) / max) * 5))]}` : 'Slide up. How much do you take?') : pad.sub ?? '';
    foot.textContent = (dark ? pad.peek ?? pad.foot : pad.foot) ?? '';
  };
  const send = () => { sent = n; last = performance.now(); ctx.send({ n, t: Math.min(ctx.now(), pad.end) }); };
  const put = (y: number) => { v = Math.max(0, Math.min(1, (rail.y + rail.h - y) / rail.h)); const m = 1 + Math.round(v * (max - 1)); if (m !== n) { wobV += (m > n ? 1 : -1) * 2.2; n = m; ctx.buzz(8); } touched = true; words(); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); if (down >= 0 && e.pointerId !== down) return; down = e.pointerId; try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } const y = e.clientY - el.getBoundingClientRect().top; y0 = y; if (pad.st === 'dark' && !over) { put(y); ctx.play('tick'); if (n !== sent) send(); } else jiggle(1); });
  el.addEventListener('pointermove', e => { if (e.pointerId !== down) return; const y = e.clientY - el.getBoundingClientRect().top; if (pad.st === 'dark' && !over) put(y); else if (Math.abs(y - y0) > 26) { jiggle(y < y0 ? 1 : -1); y0 = y; } });
  const up = (e: PointerEvent) => { if (e.pointerId !== down) return; down = -1; if (pad.st === 'dark' && !over && n !== sent) send(); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  const jiggle = (d: number) => { wobV += d * 5; const now = performance.now(); if (now - wig < 240) return; wig = now; ctx.buzz(10); ctx.send({ w: 'wig', d2: d, t: ctx.now() }); };
  words();

  frames(el, dt => {
    const q = Math.min(2, devicePixelRatio || 1), W = el.clientWidth, H = el.clientHeight; if (!W) return; t += dt;
    if (cv.width !== Math.round(W * q) || cv.height !== Math.round(H * q)) { cv.width = Math.round(W * q); cv.height = Math.round(H * q); }
    g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, W, H);
    const dark = pad.st === 'dark', left = pad.end - ctx.now();
    if (dark && !over) { if (n !== sent && touched && performance.now() - last > 140) send(); if (left <= 0) { over = true; if (touched && n !== sent) send(); ctx.play('thud'); ctx.buzz(60); words(); } }
    wobV += (-wob * 170 - wobV * 9) * dt; wob += wobV * dt; const a = pad.st === 'safe' || pad.st === 'end' ? 0.12 : pad.st === 'caught' ? 0 : (n - 1) / Math.max(1, max - 1); shown += (a - shown) * Math.min(1, dt * 14);
    const head = top.offsetHeight + 8, bottom = H - (foot.textContent ? foot.offsetHeight + 14 : 12), room = bottom - head, wide = W > H * 1.25;
    // the slider
    const rw = Math.min(96, W * 0.25), rx = W - rw - Math.max(14, W * 0.05); rail = { x: rx, y: head + 30, w: rw, h: Math.max(60, room - 60) };
    if (dark) {
      // more is also more danger: the butler leans out from behind the rail
      { const k = Math.max(0, Math.min(1, (shown - 0.35) / 0.55)), bh = Math.min(rail.h * 0.62, 190), bw = (bh * butler.width) / butler.height; if (k > 0) { g.save(); g.translate(rx + rw * 0.4 - k * bw * 0.72, rail.y + bh * 0.42); g.rotate(-k * 0.16 + Math.sin(t * 3) * 0.02); g.scale(-1, 1); g.drawImage(butler, -bw / 2, -bh / 2, bw, bh); g.restore(); } }
      g.globalAlpha = over ? 0.35 : 1; g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.roundRect(rx, rail.y - 26, rw, rail.h + 52, 26); g.fill();
      const ky = rail.y + rail.h * (1 - v), hot = g.createLinearGradient(0, rail.y + rail.h, 0, rail.y); hot.addColorStop(0, '#ffd23e'); hot.addColorStop(0.45, '#ffb52e'); hot.addColorStop(1, '#ff4a3d'); g.fillStyle = hot; g.beginPath(); g.roundRect(rx, ky, rw, rail.y + rail.h + 26 - ky, 24); g.fill();
      // from one little thing to a mountain
      for (let i = 0; i < 6; i++) { const s = 15 + i * 4.5, y = rail.y + rail.h * (1 - i / 5) - (i === 5 ? 6 : 0); g.globalAlpha = over ? 0.2 : 0.55; g.drawImage(food, rx + rw / 2 - s / 2, y - s / 2, s, (s * food.height) / food.width); }
      g.globalAlpha = over ? 0.35 : 1; g.fillStyle = '#fffdf6'; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.roundRect(rx - 9, ky - 27, rw + 18, 54, 20); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(29,26,38,.4)'; g.lineWidth = 5; g.lineCap = 'round'; for (const o of [-8, 0, 8]) { g.beginPath(); g.moveTo(rx + rw * 0.28, ky + o); g.lineTo(rx + rw * 0.72, ky + o); g.stroke(); }
      if (!touched) { const k = (t * 0.7) % 1, y = ky - 44 - k * rail.h * 0.5; g.globalAlpha = 1 - k; g.fillStyle = '#ffd23e'; g.beginPath(); g.moveTo(rx + rw / 2, y - 24); g.lineTo(rx + rw * 0.85, y + 8); g.lineTo(rx + rw * 0.15, y + 8); g.fill(); }
      g.globalAlpha = 1;
    }
    // you, in your trousers
    const area = dark ? rx - 12 : W, cx = area / 2, S = Math.min(room, wide ? 420 : 460), by = bottom - (room - S) / 2 - 6, waist = by - S * 0.42, H0 = S * 0.14, big2 = Math.min(area * 0.47, S * 0.75), hw = H0 + (big2 - H0) * shown;
    const mh = S * 0.62, mw = Math.min(area * 0.55, (mh * me.width) / Math.max(1, me.height)), mh2 = (mw * me.height) / Math.max(1, me.width); g.save(); g.translate(cx, waist + mh2 * 0.3); g.rotate(wob * 0.05); g.drawImage(me, -mw / 2, -mh2, mw, mh2); g.restore();
    const caught = pad.st === 'caught', P = (k: number) => { const s = 1 - Math.abs(2 * k - 1) ** 4; return lerp(k < 0.5 ? H0 * 0.95 : H0 * (1 + shown * 0.5), hw, s) + wob * 5 * Math.sin(k * 7) * (0.4 + shown) + (dark && !over && shown > 0.6 ? Math.sin(t * 46 + k * 5) * (shown - 0.6) * 7 : 0); };
    if (dark || pad.st === 'lit') { const m = Math.round(shown * 7); for (let i = 0; i < m; i++) { const k = m === 1 ? 0 : i / (m - 1) - 0.5, s = S * 0.17; g.save(); g.translate(cx + k * H0 * 2.6 * (1 + shown * 0.4), waist - s * 0.25 + Math.sin(t * 5 + i * 2) * 2); g.rotate(k * 0.9 + Math.sin(t * 6 + i) * 0.1); g.drawImage(food, -s / 2, -s * 0.6, s, (s * food.height) / food.width); g.restore(); } }
    const y = (k: number) => by - (by - waist) * k; g.beginPath(); for (let i = 0; i <= 14; i++) g.lineTo(cx - P(i / 14), y(i / 14)); for (let i = 14; i >= 0; i--) g.lineTo(cx + P(i / 14), y(i / 14));
    if (!pad.barrel || caught) { g.lineTo(cx + hw * 0.16, by); g.lineTo(cx, y(0.4)); g.lineTo(cx - hw * 0.16, by); } g.closePath(); g.save(); g.clip();
    if (caught) { g.fillStyle = '#fff'; g.fillRect(0, waist - 5, W, S); g.fillStyle = c1; for (let i = 0; i < 24; i++) { g.beginPath(); g.arc(cx + ((i % 6) - 2.5) * hw * 0.42 + (i > 5 && i < 12 ? 5 : 0), waist + 12 + Math.floor(i / 6) * S * 0.11, S * 0.022, 0, 7); g.fill(); } }
    else { const m = pad.barrel ? 8 : 9; for (let i = 0; i < m; i++) { g.fillStyle = pad.barrel ? (i % 2 ? '#a8662f' : '#c0803f') : i % 2 ? CREAM : c1; g.fillRect(cx - hw + (i * hw * 2) / m, waist - 5, (hw * 2) / m + 1, S); } if (pad.barrel) { g.fillStyle = '#8b94a3'; for (const k of [0.22, 0.74]) g.fillRect(0, y(k) - 7, W, 14); } }
    g.restore(); g.strokeStyle = INK; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke(); g.fillStyle = INK; const top2 = P(1); g.beginPath(); g.roundRect(cx - top2 - 4, waist - 9, top2 * 2 + 8, 18, 7); g.fill(); g.fillStyle = '#ffd23e'; for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * H0 * 0.55, waist, 5.5, 0, 7); g.fill(); }
    if (dark && !over) { const k = Math.max(0, Math.min(1, left / 7000)); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, W, 6); g.fillStyle = left < 2500 ? '#ff5a4d' : '#ffd23e'; g.fillRect(0, 0, W * k, 6); }
  });
  return { el, update(u) { const was = pad.st; Object.assign(pad, u); if (pad.st !== 'dark') over = true; if (pad.st !== was) { wobV += pad.st === 'caught' ? 14 : 4; if (pad.st === 'caught') { ctx.play('hurt'); ctx.buzz([160, 50, 160]); } else if (pad.st === 'safe') { ctx.play('chime'); ctx.buzz([30, 40, 30]); } } words(); }, close() { if (pad.st === 'dark' && touched && n !== sent) send(); } };
}) as Make;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
