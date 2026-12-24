import { stageWords } from '../../../shared/near';
import type { CustomPad } from '../../../shared/proto';
import { even, gap } from '../../../stage/rounds/_skate_match';
import { h } from '../../dom';
import { still } from '../../mini';
import { frames, type Make } from '../types';

/**
 * A sheet of ice and one line. The first long line counts and hands itself in a moment after the finger is lifted.
 * Whoever slips touches the ice where the line stopped and simply carries on, for longer when the ends have not met yet,
 * and whoever does not like the line draws a new one over it while there is time: the last long line counts. Afterwards the same sheet shows
 * your own creature skating that line, a tap is a twirl, and in the end the golden shape is laid over it with the number.
 */
type Go = 'draw' | 'skate' | 'mark' | 'star' | 'crowd';
interface SkatePad extends CustomPad {
  go: Go; ask: string; sub: string; /** the shape, 64 points on 1000 by 1000 */ shape: number[]; /** the lanterns go out at this time */ hide?: number; /** a helping hand: they never quite go out on the ice */ faint?: boolean;
  end: number; /** the ice is a mirror */ flip?: boolean; /** pairs: which half is yours */ half?: 1 | -1;
  /** what was handed in, for a phone that comes back */ mine?: number[] | null; /** seconds for the whole line */ secs?: number; r?: { pc: number; gold: number[]; word: string } | null; note?: string;
}
const LONG = 520, SLIP = 800, OPEN = 1500, GOLD = '#ffc531', INK = '#1d1a26';

export default ((raw, ctx) => {
  const pad = raw as SkatePad, big = h('div.big', null, pad.ask), sub = h('div.mid', null, pad.sub), words = h('div', { style: 'position:absolute;' }, big, sub), cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%'; const el = h('div.pad.skatepad', { style: 'touch-action:none;overflow:hidden' }, cv, words), c = cv.getContext('2d')!, me = ctx.me.d ? still(ctx.me.d, 240) : null;
  let line: number[] | null = pad.mine?.length ? pad.mine : null, old: number[] | null = null, had = false, rest = SLIP, sent = !!line, over = false, cur: number[] | null = null, far = 0, lift = 0, S = 300, X = 0, Y = 0, lx = 0, ly = 0, touched = sent, shook = 0, run = 0, twirl = 0, puff = 0, lastTap = 0, lastDraft = 0; const born = ctx.now(), span = Math.max(1000, pad.end - born);
  let where = ''; const place = (s: string) => { if (s !== where) { where = s; words.style.cssText = 'position:absolute;margin:0;pointer-events:none;text-align:center;display:flex;flex-direction:column;justify-content:center;gap:2px;' + s; } };
  const chips: { x: number; y: number; vx: number; vy: number; t: number }[] = [];
  /** the finger that travels is the pen: the thumb that holds the phone may rest on the ice */
  let pen = -1, /** the line is handed in and a finger has come back: is that a tap or a second try? */ redo: [number, number] | null = null; const downs = new Map<number, [number, number]>();
  const at = (e: { clientX: number; clientY: number }): [number, number] => { const r = el.getBoundingClientRect(), x = ((e.clientX - r.left - X) / S) * 1000, y = ((e.clientY - r.top - Y) / S) * 1000; return [Math.max(-300, Math.min(1300, pad.flip ? 1000 - x : x)), Math.max(-300, Math.min(1300, y))]; };
  const long = (p: number[]) => { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!); return l; };
  const flat = (p: number[]) => even(p, 120).map(Math.round);
  const say = () => {
    const g = pad.go, r = pad.r; let a = pad.ask, b = pad.sub;
    if (g === 'draw' && sent) { a = 'Lovely line!'; b = 'Not happy? Draw it again!'; } else if (g === 'skate') { a = 'Tap to twirl!'; b = stageWords('Look at the TV!'); }
    else if (g === 'mark') { a = r ? r.pc + ' percent' : 'Tap to twirl!'; b = r ? r.word : ''; } else if (g === 'star') { a = 'You are in the final!'; b = 'Tap to twirl!'; } else if (g === 'crowd') { a = 'Tap: throw a snowball!'; b = 'Aim is not required.'; }
    big.textContent = a; sub.textContent = pad.note && g !== 'draw' ? pad.note : b;
  };
  const hand = (byHand: boolean) => { if (sent || !line) return; sent = had = true; cur = old = null; run = 0; ctx.send({ l: flat(line), done: 1, t: ctx.now() }); ctx.play(byHand ? 'chime' : 'thud'); ctx.buzz(30); say(); };
  /** near the end of the line it is the same line, anywhere else a new one. The one before is kept until the new one is long enough */
  const start = (x: number, y: number) => {
    const l = line; if (l && !sent && Math.hypot(x - l[l.length - 2]!, y - l[l.length - 1]!) < 260) { cur = l; cur.push(x, y); far = 999; } else { if (l) old = l; cur = [x, y]; far = 0; if (!touched) ctx.send({ n: 1 }); }
    line = null; lift = 0; touched = true; sent = false; lx = x; ly = y; say();
  };
  /** the new line, or the one before it when the new one is only a dot, an eye or a slip */
  const better = (p: number[], least: number) => { const l = long(p); if (old && l < Math.max(least, long(old) * 0.5)) { line = old; old = null; sent = had; if (had) ctx.send({ l: flat(line), done: 1, t: ctx.now() }); return false; } if (l < least) return false; line = p; return true; };
  const up = (e?: PointerEvent) => {
    redo = null;
    if (e) { downs.delete(e.pointerId); if (e.pointerId !== pen) return; } pen = -1; if (!cur) return; const p = cur; cur = null;
    if (!better(p, LONG)) { if (line) { lift = ctx.now(); say(); return; } shook = 0.4; ctx.play('no'); sub.textContent = 'One long line!'; return; } lift = ctx.now(); ctx.play('tick'); rest = gap(p) > 0.16 ? OPEN : SLIP; if (rest > SLIP) sub.textContent = 'Carry on, or start again!';
  };
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } const [x, y] = at(e);
    if (pad.go !== 'draw') { const n = performance.now(); twirl = 1; puff = 1; ctx.play(pad.go === 'crowd' ? 'pop' : 'squeak'); ctx.buzz(14); if (pad.go === 'crowd') chips.push({ x: e.clientX - el.getBoundingClientRect().left, y: e.clientY - el.getBoundingClientRect().top, vx: 0, vy: -900, t: 0 }); if (n - lastTap > 330) { lastTap = n; ctx.send({ w: 'tw', t: ctx.now() }); } return; }
    if (over) { twirl = 1; return; } if (sent) { twirl = 1; if (e.isPrimary) { pen = e.pointerId; redo = [x, y]; } return; } if (e.isPrimary) downs.clear(); downs.set(e.pointerId, [x, y]);
    if (cur) { if (far > 60) { if (!e.isPrimary) return; up(); } cur = null; } pen = e.pointerId; start(x, y); ctx.play('tick');
  });
  el.addEventListener('pointermove', e => {
    if (redo && sent && !over && e.pointerId === pen) { const [x, y] = at(e); if (Math.hypot(x - redo[0], y - redo[1]) < 70) return; const [a, b] = redo; redo = null; start(a, b); ctx.send({ n: 2 }); /* wait for me */ }
    if (!cur || sent || over) return; e.preventDefault();
    if (e.pointerId !== pen) { const s = downs.get(e.pointerId), [x, y] = at(e); if (!s || far > 60 || Math.hypot(x - s[0], y - s[1]) < 45) return; pen = e.pointerId; cur = [s[0], s[1]]; far = 0; lx = s[0]; ly = s[1]; }
    const l = e.getCoalescedEvents?.(); for (const q of l && l.length ? l : [e]) { const [x, y] = at(q), n = cur.length, x0 = cur[n - 2]!, y0 = cur[n - 1]!, nx = x0 + (x - x0) * 0.62, ny = y0 + (y - y0) * 0.62, d = Math.hypot(nx - x0, ny - y0); if (d > 4 && n < 1600) { cur.push(nx, ny); far += d; } lx = x; ly = y; }
  });
  el.addEventListener('pointerup', e => { if (cur && e.pointerId === pen && Math.hypot(lx - cur[cur.length - 2]!, ly - cur[cur.length - 1]!) > 4) cur.push(lx, ly); up(e); }); el.addEventListener('pointercancel', up);

  const trace = (p: readonly number[], shut: boolean) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!); if (shut) c.closePath(); };
  const lamps = (p: number[], r: number, a: number, lit = 1) => { c.save(); c.globalAlpha = a; c.strokeStyle = INK; c.lineWidth = r * 0.5; trace(p, true); c.stroke(); for (let i = 0; i < p.length; i += 2) { const on = i / p.length <= lit; c.beginPath(); c.arc(p[i]!, p[i + 1]!, r, 0, 7); c.fillStyle = on ? GOLD : '#7a6a8c'; c.fill(); c.lineWidth = r * 0.34; c.stroke(); } c.restore(); };
  const spot = (p: number[], k: number): [number, number] => { const n = (p.length >> 1) - 1, f = Math.max(0, Math.min(1, k)) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i; return [p[i * 2]! + (p[i * 2 + 2]! - p[i * 2]!) * t, p[i * 2 + 1]! + (p[i * 2 + 3]! - p[i * 2 + 1]!) * t]; };
  const few = even(pad.shape, 34, true); let nice: number[] | null = null, of: number[] | null = null; say();

  frames(el, dt => {
    const q = Math.min(2, devicePixelRatio || 1), w = el.clientWidth, H = el.clientHeight; if (!w) return; if (cv.width !== Math.round(w * q) || cv.height !== Math.round(H * q)) { cv.width = Math.round(w * q); cv.height = Math.round(H * q); }
    const now = ctx.now(), left = pad.end - now, wide = w > H * 1.15, icon = pad.go !== 'draw' ? 0 : wide ? Math.min(130, H * 0.36) : Math.min(92, H * 0.15);
    if (wide) { S = Math.min(H - 20, w * 0.56); X = w - S - 14; Y = (H - S) / 2; place(`left:12px;width:${X - 24}px;top:${icon ? icon + 26 : 10}px;bottom:10px`); } else { const top = Math.max(icon + 8, words.offsetHeight + 4, 60); S = Math.min(w - 20, H - top - 16); X = (w - S) / 2; Y = top + (H - 10 - top - S) / 2; place(`left:${icon ? icon + 22 : 12}px;right:12px;top:4px;min-height:${icon}px`); }
    if (pad.go === 'draw' && !sent) { if (line && !cur && now - lift > rest) hand(true); else if (left <= 0 && !over) { { const p = cur; cur = null; if (p) better(p, 160); else if (!line && old) { line = old; sent = had; } } if (line) hand(false); else { big.textContent = 'Time is up!'; sub.textContent = stageWords('Look at the TV!'); } over = true; } else if (!old && !had && (cur && far > LONG || line) && now - lastDraft > 1500) { lastDraft = now; ctx.send({ l: flat(cur ?? line!) }); } }
    shook = Math.max(0, shook - dt); twirl = Math.max(0, twirl - dt * 1.7); puff = Math.max(0, puff - dt * 3);
    c.setTransform(q, 0, 0, q, 0, 0); c.clearRect(0, 0, w, H); c.lineJoin = c.lineCap = 'round';
    // the ice
    c.save(); c.translate(X + Math.sin(shook * 70) * shook * 30, Y); const R = S * 0.09, gr = c.createLinearGradient(0, 0, S, S); gr.addColorStop(0, '#e6f7ff'); gr.addColorStop(0.55, '#c9e6fa'); gr.addColorStop(1, '#f7d9ea');
    c.fillStyle = '#7fa9cf'; c.beginPath(); c.roundRect(0, 6, S, S, R); c.fill(); c.fillStyle = gr; c.beginPath(); c.roundRect(0, 0, S, S, R); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 7; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2.5; for (let i = 0; i < 7; i++) { const x = S * (0.12 + ((i * 0.618) % 1) * 0.66), y = S * (0.1 + ((i * 0.377) % 1) * 0.76); c.beginPath(); c.moveTo(x, y); c.lineTo(x + S * 0.12, y - S * 0.05); c.stroke(); }
    c.scale(S / 1000, S / 1000); const shown = !pad.hide || now < pad.hide;
    if (pad.half && pad.go === 'draw') { c.save(); c.fillStyle = 'rgba(60,70,120,.2)'; c.fillRect(pad.half < 0 ? 500 : 0, 30, 500, 940); c.setLineDash([30, 30]); c.strokeStyle = INK; c.lineWidth = 8; c.beginPath(); c.moveTo(500, 40); c.lineTo(500, 960); c.stroke(); c.restore(); }
    if (pad.go === 'draw' && !sent) {
      // until the first touch the ice shows what to do: somebody skates the shape, round and round
      if (!touched && shown) { const k = ((now - born) / 2600) % 1; c.save(); c.globalAlpha = 0.55; lamps(few, 17, 0.55, 1); c.restore(); const [x, y] = spot([...pad.shape, pad.shape[0]!, pad.shape[1]!], k); c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 12; c.beginPath(); c.arc(x, y, 44, 0, 7); c.fill(); c.stroke(); c.fillStyle = INK; c.beginPath(); c.arc(x - 13, y - 6, 8, 0, 7); c.arc(x + 13, y - 6, 8, 0, 7); c.fill(); }
      else if (pad.faint) lamps(few, 13, 0.32);
    }
    const p = cur ?? line;
    if (p && pad.go !== 'crowd') {
      const pts = cur ? (Math.hypot(lx - cur[cur.length - 2]!, ly - cur[cur.length - 1]!) > 4 ? [...cur, lx, ly] : cur) : p; c.strokeStyle = '#fff'; c.lineWidth = 52; trace(pts, false); c.stroke(); c.strokeStyle = INK; c.lineWidth = 34; c.stroke(); c.strokeStyle = ctx.me.c; c.lineWidth = 21; c.stroke();
      if (pad.go === 'mark' && pad.r) { c.strokeStyle = INK; c.lineWidth = 20; trace(pad.r.gold, true); c.stroke(); c.strokeStyle = GOLD; c.lineWidth = 11; c.stroke(); }
      else if (sent && !cur) { if (of !== line) { of = line; nice = even(line!, 90); } run += dt / (pad.secs ?? 2.8); const k = run % 1.25, [x, y] = spot(nice!, k); c.save(); c.translate(x, y); c.scale(Math.cos(twirl * 12.57) || 0.05, 1); c.translate(0, -Math.sin(twirl * 3.14) * 90); if (me) c.drawImage(me, -105, -190, 210, 210 * (me.height / me.width)); else { c.fillStyle = ctx.me.c; c.beginPath(); c.arc(0, -40, 60, 0, 7); c.fill(); } c.restore(); }
    }
    if (pad.go === 'crowd') { const r = 300 * (1 - puff * 0.12), g2 = c.createRadialGradient(400, 380, 30, 500, 500, 330); g2.addColorStop(0, '#fff'); g2.addColorStop(1, '#b9d5ee'); c.fillStyle = g2; c.strokeStyle = INK; c.lineWidth = 16; c.beginPath(); c.arc(500, 500, r, 0, 7); c.fill(); c.stroke(); }
    c.restore();
    // the wanted shape, small, and the clock
    if (icon) { const iy = 6, ix = 12; c.save(); c.fillStyle = '#3a3566'; c.beginPath(); c.roundRect(ix - 4, iy - 2, icon + 8, icon + 8, 16); c.fill(); if (shown || sent) { c.translate(ix + icon * 0.04, iy + icon * 0.04); c.scale(icon * 0.00092, icon * 0.00092); lamps(few, 24, 1); } else { c.fillStyle = GOLD; c.font = `800 ${icon * 0.72}px Shantell, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', ix + icon / 2, iy + icon * 0.55); } c.restore(); }
    if (pad.go === 'draw' && !sent) { const k = Math.max(0, Math.min(1, left / span)); c.fillStyle = 'rgba(29,26,38,.3)'; c.beginPath(); c.roundRect(X + S * 0.08, Y + S - 20, S * 0.84, 11, 6); c.fill(); c.fillStyle = left < 2200 ? '#e5342b' : INK; c.beginPath(); c.roundRect(X + S * 0.08, Y + S - 20, Math.max(11, S * 0.84 * k), 11, 6); c.fill(); }
    for (const b of [...chips]) { b.t += dt; b.y += b.vy * dt; c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.arc(b.x, b.y, 24 * (1 - b.t), 0, 7); c.fill(); c.stroke(); if (b.t > 0.7) chips.splice(chips.indexOf(b), 1); }
  });
  return {
    el, update(u) { Object.assign(pad, u); if (u.go === 'draw') return; if (u.go === 'skate') run = 0; if (u.go === 'skate' && pad.mine?.length) line = pad.mine; else if (!line) line = pad.mine?.length ? pad.mine : old; old = null; if (u.go) { sent = over = true; cur = null; touched = true; } if ('r' in u && pad.r) { ctx.play(pad.r.pc > 70 ? 'win' : 'chime'); ctx.buzz(pad.r.pc > 80 ? [40, 40, 120] : 30); } say(); },
    close() { if (pad.go === 'draw' && !sent) { const p = cur; cur = null; if (p) better(p, 160); if (line) hand(false); } },
  };
}) as Make;
