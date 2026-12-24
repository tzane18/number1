import { stageWords } from '../../../shared/near';
import type { CustomPad } from '../../../shared/proto';
import { decorate, outline, pose, slice, type Jig, type Top } from '../../../stage/rounds/_cake';
import { h } from '../../dom';
import { frames, type Make } from '../types';

/**
 * One straight cut through a cake. Swipe right across it, swipe again to change your mind until time is up.
 * Afterwards the cake falls apart here with the real numbers on it, and the same swipe flings cream at the TV.
 */
interface Verdict { c: number[] | null; a: number; err: number; word: string; note: string }
interface CakePad extends CustomPad { id: string; ask: string; sub: string; want: number; end: number; jig: Jig; tops: Top[]; jelly: boolean; r?: Verdict }

export default ((raw, ctx) => {
  const pad = raw as CakePad, poly = outline(pad.id);
  const big = h('div.big', null, pad.ask), sub = h('div.mid', null, pad.sub);
  const cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%';
  const el = h('div.pad.cakepad', { style: 'touch-action:none;justify-content:flex-start' }, cv, h('div', { style: 'position:relative;pointer-events:none;text-align:center' }, big, sub));
  const c = cv.getContext('2d')!;
  // the cake, painted once
  const art = document.createElement('canvas'); art.width = art.height = 700; const ag = art.getContext('2d')!;
  ag.scale(0.7, 0.7); const trace = (g: CanvasRenderingContext2D, p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); };
  ag.save(); trace(ag, poly); ag.clip(); decorate(ag, pad.id, { jelly: pad.jelly, tops: pad.tops }); ag.restore();

  /** the line, in cake units, once let go. While dragging it is kept in screen units, because the cake may be on the move */
  let cut: number[] | null = null, drag: [number, number, number, number] | null = null, over = false, late = false, box: number[] = [1, 0, 0, 1, 0, 0], last = 0, moved = false, sent = false;
  let res: Verdict | null = null, halves: [number[][], number[][]] = [[], []], open = 0, flung = 0; const whole = Math.max(1500, pad.end - ctx.now()), blobs: { x: number; y: number; vx: number; vy: number; t: number }[] = [];
  /** back from the glass to the cake, wherever the cake has got to */
  const toCake = (l: number[]) => { const [a, b, q, d, e, f] = box as [number, number, number, number, number, number], n = a * d - b * q || 1; return [0, 2].flatMap(i => { const x = l[i]! - e, y = l[i + 1]! - f; return [(d * x - q * y) / n, (a * y - b * x) / n]; }).map(v => Math.round(v * 10) / 10); };
  const long = (l: number[]) => Math.hypot(l[2]! - l[0]!, l[3]! - l[1]!) > 36;
  const xy = (e: PointerEvent): [number, number] => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  /** the finger that cuts; a thumb resting on the glass is not a knife */
  let id = -1;
  el.addEventListener('pointerdown', e => { e.preventDefault(); if ((over && !res) || (drag && !e.isPrimary && e.pointerId !== id && long(drag))) return; id = e.pointerId; try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } const [x, y] = xy(e); drag = [x, y, x, y]; ctx.play('tick'); });
  el.addEventListener('pointermove', e => { if (!drag || e.pointerId !== id) return; const [x, y] = xy(e); drag[2] = x; drag[3] = y; moved = true; });
  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return; id = -1;
    const l = drag; drag = null; if (!l || !long(l)) { if (l && !over) { ctx.play('no'); if (!cut) sub.textContent = 'Swipe right across the cake!'; } return; }
    if (res) {
      if (performance.now() - flung < 260) return; flung = performance.now();
      const m = Math.hypot(l[2] - l[0], l[3] - l[1]); blobs.push({ x: l[2], y: l[3], vx: ((l[2] - l[0]) / m) * 900, vy: ((l[3] - l[1]) / m) * 900 - 200, t: 0 }); ctx.send({ w: 'fling', t: ctx.now() }); ctx.play('squeak'); ctx.buzz(14); return;
    }
    if (over) return;
    cut = toCake(l); sent = true; ctx.send({ c: cut, t: ctx.now(), done: 1 }); ctx.play('up'); ctx.buzz([18, 30, 30]); sub.textContent = late ? stageWords('Look at the TV!') : 'Not happy? Cut again.'; if (late) big.textContent = 'Just in time!';
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);

  const show = (r: Verdict) => {
    if (res) return; res = r; over = late = true; /* everybody was quick: the clock must not write over the verdict later */ drag = null; cut = r.c; halves = r.c ? slice(poly, r.c) : [[poly], []]; open = 0;
    big.textContent = r.word; sub.textContent = r.note; ctx.play(r.err < 3 ? 'win' : r.err < 12 ? 'chime' : 'hurt'); ctx.buzz(r.err < 3 ? [40, 40, 120] : r.err < 12 ? 30 : [200]);
  };
  if (pad.r) show(pad.r);

  frames(el, dt => {
    const q = Math.min(2, devicePixelRatio || 1), w = el.clientWidth, H = el.clientHeight; if (!w) return;
    if (cv.width !== Math.round(w * q) || cv.height !== Math.round(H * q)) { cv.width = Math.round(w * q); cv.height = Math.round(H * q); }
    c.setTransform(q, 0, 0, q, 0, 0); c.clearRect(0, 0, w, H);
    const now = ctx.now(), left = pad.end - now, top = Math.max(H * 0.2, big.parentElement!.offsetHeight + 14), s = Math.min(w * 0.96, H - top - 74) / 1000;
    const mid = top + (H - 74 - top) / 2, m0 = res ? [1, 0, 0, 1, 0, 0] : pose(pad.jig ?? {}, now), ox = w / 2 - 500 * s, oy = mid - 500 * s;
    box = [m0[0]! * s, m0[1]! * s, m0[2]! * s, m0[3]! * s, m0[4]! * s + ox, m0[5]! * s + oy];
    // the TV decides when time is up, and a slow TV runs behind: the knife works until the result comes in
    if (left <= 0 && !late) {
      late = true; if (drag && long(drag)) { cut = toCake(drag); sent = true; ctx.send({ c: cut, t: now, done: 1 }); } drag = null;
      big.textContent = sent ? 'Knives down!' : 'Quick, cut it now!'; sub.textContent = 'Look at the TV!'; ctx.play('thud'); ctx.buzz(60);
    } else if (!over && drag && moved && long(drag) && performance.now() - last > 160) { last = performance.now(); moved = false; ctx.send({ c: toCake(drag), t: now }); }

    // the plate
    c.fillStyle = 'rgba(255,253,246,.96)'; c.strokeStyle = 'rgba(29,26,38,.25)'; c.lineWidth = 4; c.beginPath(); c.arc(w / 2, mid, 520 * s, 0, 7); c.fill(); c.stroke();
    c.save(); c.transform(box[0]!, box[1]!, box[2]!, box[3]!, box[4]!, box[5]!); c.lineJoin = c.lineCap = 'round';
    if (!res) {
      c.drawImage(art, 0, 0, 1000, 1000); trace(c, poly); c.lineWidth = 15; c.strokeStyle = '#1d1a26'; c.stroke();
      const l = drag && long(drag) ? toCake(drag) : cut;
      if (l) { const dx = l[2]! - l[0]!, dy = l[3]! - l[1]!, m = Math.hypot(dx, dy) || 1, X = dx / m, Y = dy / m; c.lineWidth = 20; c.strokeStyle = '#1d1a26'; c.beginPath(); c.moveTo(l[0]! - X * 2000, l[1]! - Y * 2000); c.lineTo(l[0]! + X * 2000, l[1]! + Y * 2000); c.stroke(); c.lineWidth = 9; c.strokeStyle = '#fff'; if (drag) c.setLineDash([34, 26]); c.stroke(); c.setLineDash([]); }
    } else {
      // it falls apart along the cut
      open = Math.min(1, open + dt * 2.6); const k = 1 - (1 - open) ** 3, l = res.c, m = l ? Math.hypot(l[2]! - l[0]!, l[3]! - l[1]!) || 1 : 1, nx = l ? -(l[3]! - l[1]!) / m : 0, ny = l ? (l[2]! - l[0]!) / m : 0;
      halves.forEach((bits, i) => {
        if (!bits.length) return; const o = (i ? -1 : 1) * 58 * k; c.save(); c.translate(nx * o, ny * o);
        let bx = 0, by = 0, bn = 0; for (const b of bits) { c.save(); trace(c, b); c.clip(); c.drawImage(art, 0, 0, 1000, 1000); c.restore(); trace(c, b); c.lineWidth = 15; c.strokeStyle = '#1d1a26'; c.stroke(); for (let j = 0; j < b.length; j += 2) { bx += b[j]!; by += b[j + 1]!; bn++; } }
        const pc = Math.round((i ? 1 - res!.a : res!.a) * 100); c.font = '800 118px Shantell, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 30; c.strokeStyle = '#fffdf6'; c.fillStyle = '#1d1a26';
        const X = Math.min(860, Math.max(140, bx / bn + nx * o * 1.4)), Y = Math.min(880, Math.max(120, by / bn + ny * o * 1.4)); if (l) { c.strokeText(String(pc), X, Y); c.fillText(String(pc), X, Y); }
        c.restore();
      });
    }
    c.restore();
    for (const b of [...blobs]) { b.t += dt; b.vy += 1200 * dt; b.x += b.vx * dt; b.y += b.vy * dt; c.fillStyle = '#fffdf6'; c.strokeStyle = '#1d1a26'; c.lineWidth = 3; c.beginPath(); c.arc(b.x, b.y, 22, 0, 7); c.fill(); c.stroke(); if (b.t > 0.7) blobs.splice(blobs.indexOf(b), 1); }

    // bottom: how the cake must be shared, or what the thumb does now
    const by = H - 58, bw = w * 0.86, bx = (w - bw) / 2;
    c.font = `800 ${Math.round(Math.min(27, w * 0.066))}px Shantell, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (res) { c.fillStyle = '#fffdf6'; c.beginPath(); c.roundRect(bx, by, bw, 46, 20); c.fill(); c.fillStyle = '#1d1a26'; c.fillText('Swipe to throw cream!', w / 2, by + 24); }
    else {
      const k = Math.max(0, Math.min(1, left / whole)); c.fillStyle = 'rgba(0,0,0,.24)'; c.beginPath(); c.roundRect(bx, by + 16, bw, 18, 9); c.fill(); c.fillStyle = left < 2500 ? '#ffd23e' : '#fffdf6'; c.beginPath(); c.roundRect(bx, by + 16, Math.max(18, bw * k), 18, 9); c.fill();
    }
  });
  return { el, update(u) { if (u.r) show(u.r as Verdict); if ('end' in u) pad.end = Number(u.end); if (typeof u.note === 'string') sub.textContent = u.note; }, close() { /* everything was sent when the finger came up */ } };
}) as Make;
