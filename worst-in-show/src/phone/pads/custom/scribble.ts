import { INKS, inkBox, paintInk, thin, type Doodle, type Stroke } from '../../../shared/doodle';
import type { CustomPad } from '../../../shared/proto';
import { h, press, SVG } from '../../dom';
import { still } from '../../mini';
import { frames, type Make } from '../types';

/** The gallery wall on a phone: every work on offer fits on the screen at once, whatever the phone. One tap for the museum, and when the TV says so one for the toilet. */
interface Wall extends CustomPad { opts: { t: string; d: Doodle }[]; /** 0 the museum, 1 the toilet */ step: 0 | 1 }
const GOLD = '#ffc61a', PINK = '#f56fae';
/** for people who cannot read yet: a gold frame and a toilet */
const svg = (s: string) => `<svg viewBox="0 0 48 48" width="100%" height="100%" fill="none" stroke="#1d1a26" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${s}</svg>`;
const FRAME = svg('<rect x="4" y="6" width="40" height="36" rx="3" fill="#e0a52e"/><rect x="11" y="13" width="26" height="22" fill="#fffdf6"/><path d="M12 33l8-10 6 7 4-4 6 7" fill="#4f8a4c"/><circle cx="30" cy="19" r="2.5" fill="#e5342b"/>');
const TOILET = svg('<rect x="8" y="4" width="13" height="20" rx="3" fill="#fffdf6"/><path d="M12 9h4"/><path d="M15 32l-2 12h18l-2-9" fill="#fffdf6"/><path d="M9 24h33c0 8-7 13-15 13S11 33 9 24z" fill="#fffdf6"/><path d="M19 24h22" stroke="#4aa8d8" stroke-width="4"/>');

const wall: Make<Wall> = (pad, ctx) => {
  const n = pad.opts.length, cols = n <= 2 ? 1 : 2; let mus = -1, loo = -1, step = pad.step ?? 0, turned = 0;
  const ask = h('div.mid', { style: 'min-height:2.3em;display:flex;align-items:center;justify-content:center;gap:10px;border-radius:16px;padding:6px 12px;color:#1d1a26;font-size:clamp(22px,6.4vw,34px);line-height:1.1;text-align:center;transition:background .15s' }), icon = h('i', { style: 'flex:none;width:1.75em;height:1.75em' }), words = h('span'); ask.append(icon, words);
  const cards = pad.opts.map((o, i) => {
    const c = still(o.d, 340); c.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain';
    const stamp = h('b', { style: 'position:absolute;left:50%;top:50%;padding:3px 12px 5px;border-radius:10px;border:4px solid #1d1a26;color:#1d1a26;font-size:clamp(18px,5.6vw,30px);transform:translate(-50%,-50%) rotate(-9deg);display:none;white-space:nowrap' });
    const b = h<HTMLButtonElement>('button.card.opt', { style: 'min-height:0;height:100%;padding:8px 8px 7px;gap:3px;border:5px solid #e0a52e;justify-content:stretch;flex-direction:column' }, h('div', { style: 'position:relative;flex:1;min-height:0;width:100%' }, c, stamp), h('span', { style: 'flex:none;font-size:clamp(15px,4.2vw,24px);line-height:1.05;text-wrap:balance' }, o.t));
    press(b, () => {
      // the question has only just changed: that finger was still answering the last one
      if (performance.now() - turned < 400) return; if (step && i === mus) { ctx.play('no'); return; }
      // tap a stamped one to take the stamp off again, or another one to move it
      if (step) loo = i === loo ? -1 : i; else mus = i === mus ? -1 : i;
      ctx.play('pop'); ctx.buzz(15); show(); ctx.send(step ? { ...(mus < 0 ? {} : { i: mus }), x: loo, t: ctx.now() } : { i: mus, t: ctx.now() }); // both together, because a phone that comes back repeats its last answer
    });
    return { b, stamp };
  });
  const show = () => {
    words.textContent = step ? (loo < 0 ? 'Now one for above the TOILET' : 'Thank you. Look up!') : mus < 0 ? 'Tap the one for the MUSEUM' : 'Museum: chosen!';
    icon.innerHTML = step ? TOILET : FRAME; ask.style.background = step ? PINK : GOLD;
    cards.forEach(({ b, stamp }, k) => { const m = k === mus, l = k === loo; stamp.style.display = m || l ? '' : 'none'; stamp.textContent = m ? 'MUSEUM' : 'TOILET'; stamp.style.background = m ? GOLD : PINK; b.style.borderColor = m ? GOLD : l ? PINK : '#e0a52e'; b.classList.toggle('on', m || l); });
  };
  const grid = h('div.grid', { style: `flex:1;min-height:0;grid-template-columns:repeat(${cols},minmax(0,1fr));grid-auto-rows:minmax(0,1fr);gap:9px` }, ...cards.map(c => c.b));
  const fit = () => { if (!el.isConnected) return; const wide = el.clientWidth > el.clientHeight * 0.8; for (const q of cards) (q.b.lastElementChild as HTMLElement).style.display = el.clientHeight < 400 ? 'none' : ''; grid.style.gridTemplateColumns = `repeat(${wide ? Math.ceil(n / (n > 3 ? 2 : 1)) : cols},minmax(0,1fr))`; };
  const el = h('div.pad.pick', { style: 'overflow:hidden;gap:9px;justify-content:stretch' }, ask, grid);
  show(); requestAnimationFrame(fit); addEventListener('resize', fit);
  return { el, update(u) { if (u.step === 1 && !step) { step = 1; turned = performance.now(); ctx.play('chime'); ctx.buzz([40, 40, 40]); show(); } }, close() { removeEventListener('resize', fit); } };
};

/** The return visits: the same pen and the same scribble, with one thing gone wrong. */
interface Sketch extends CustomPad { rule: 'shut' | 'one' | 'turn'; ask: string; sub: string; end: number; under: Doodle; /** faint lines to draw along */ guide?: Doodle; /** only these inks */ inks?: number[]; /** how fast the paper turns, 1 as usual */ pace?: number; /** the usual number of seconds, when this time there are more or fewer: the paper then speeds up in step with them */ full?: number }
const PENS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const AGAIN = { shut: 'Shut them again', one: 'Another line', turn: 'Fiddle with it' }, DONE = { shut: 'So that is what you did.', one: 'That was your line!', turn: 'Is it still moving?' };

const sketch: Make<Sketch> = (pad, ctx) => {
  const rule = pad.rule, d: Doodle = { s: [], e: [] }; let ink = 0, cur: Stroke | null = null, sent = false, over = false, dirty = false, paint = true, lastSend = 0, far = 0, n = 0, px = 0, py = 0, S = 0, angle = 0, sentView: HTMLElement | null = null;
  /** the finger that travels is the pen: a thumb may rest on the paper */
  let pen = -1; const downs = new Map<number, [number, number]>();
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!, tip = h('i', { style: 'position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:5px solid #1d1a26;background:#ffd34d;display:none;pointer-events:none' });
  const sheet = h('div.sheet', rule === 'turn' ? { style: 'border-radius:50%;overflow:hidden' } : null, canvas, tip), bar = h('i'), barBox = h('div.bar', null, bar), ask = h('div.ask', null, h('b', null, pad.ask), h('div.small', null, pad.sub));
  if (rule === 'turn') canvas.style.borderRadius = '50%';
  const inks = (pad.inks ?? PENS).map(i => press(h('button.ink' + (i ? '' : '.on'), { style: `background:${INKS[i]}`, 'aria-label': 'ink ' + i }), () => { ink = i; inks.forEach((b, k) => b.classList.toggle('on', k === i)); ctx.play('tick'); }));
  const undo = rule === 'turn' ? press(h('button.act', { html: SVG.undo, 'aria-label': 'undo' }), () => { if (d.s.pop()) { dirty = paint = true; ctx.play('tick'); } }) : null;
  const done = press(h('button.btn.go', null, 'Done!'), () => finish(true)), tools = h('div.tools', null, h('div.inks', null, ...inks), h('div.acts', null, undo, done));
  const el = h('div.pad.draw', null, ask, barBox, sheet, tools);
  const layout = () => {
    const r = el.getBoundingClientRect(); if (!r.width) return; const wide = matchMedia('(orientation: landscape) and (max-height: 560px)').matches, used = wide ? 24 : ask.offsetHeight + barBox.offsetHeight + tools.offsetHeight + 52;
    const s = Math.floor(Math.max(180, Math.min(wide ? r.width * 0.5 : r.width - 24, r.height - used, 640))); if (s === S) return; S = s; sheet.style.width = sheet.style.height = S + 'px'; canvas.width = canvas.height = Math.round(S * Math.min(2, devicePixelRatio || 1)); paint = true;
  };
  const repaint = () => {
    const k = canvas.width / 1000; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fffdf6'; c.fillRect(0, 0, canvas.width, canvas.width); c.setTransform(k, 0, 0, k, 0, 0);
    // notches round the rim, so that everybody can see it is the paper that moves and not their head
    if (rule === 'turn') { c.strokeStyle = '#e0a52e'; c.lineWidth = 16; c.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.beginPath(); c.moveTo(500 + Math.cos(a) * 455, 500 + Math.sin(a) * 455); c.lineTo(500 + Math.cos(a) * 484, 500 + Math.sin(a) * 484); c.stroke(); } }
    paintInk(c, pad.under); if (pad.guide) { c.save(); c.globalAlpha = 0.16; c.setLineDash([26, 26]); paintInk(c, pad.guide); c.restore(); } if (rule !== 'shut') paintInk(c, cur ? { s: [...d.s, cur], e: [] } : d);
  };
  const at = (): [number, number] => { const r = sheet.getBoundingClientRect(), x = ((px - r.left) / r.width) * 1000 - 500, y = ((py - r.top) / r.height) * 1000 - 500, a = -angle; return [500 + x * Math.cos(a) - y * Math.sin(a), 500 + x * Math.sin(a) + y * Math.cos(a)]; };
  const push = () => { if (!cur) return; const [x, y] = at(), p = cur.p, m = p.length, nx = p[m - 2]! + (x - p[m - 2]!) * 0.62, ny = p[m - 1]! + (y - p[m - 1]!) * 0.62, q = Math.hypot(nx - p[m - 2]!, ny - p[m - 1]!); if (q > 3) { p.push(Math.max(-20, Math.min(1020, nx)), Math.max(-20, Math.min(1020, ny))); far += q; paint = true; if (rule === 'one' && far > (n + 1) * 420) ctx.send({ n: ++n }); } };
  const point = (e: PointerEvent) => { px = e.clientX; py = e.clientY; if (rule === 'shut') { const r = sheet.getBoundingClientRect(); tip.style.display = ''; tip.style.left = px - r.left + 'px'; tip.style.top = py - r.top + 'px'; } };
  canvas.addEventListener('pointerdown', e => {
    if (over || sent) return; e.preventDefault(); try { canvas.setPointerCapture(e.pointerId); } catch { /* fine */ } if (e.isPrimary) downs.clear(); downs.set(e.pointerId, [e.clientX, e.clientY]);
    if (cur) { if (far > 40) { if (!e.isPrimary) return; up(); if (sent) return; } cur = null; } pen = e.pointerId; point(e); far = 0; if (rule === 'one') n = 0; const [x, y] = at(); cur = { c: ink, w: 28, p: [x, y] }; paint = true; });
  canvas.addEventListener('pointermove', e => {
    if (!cur) return; e.preventDefault();
    if (e.pointerId !== pen) { const s = downs.get(e.pointerId); if (!s || far > 40 || Math.hypot(e.clientX - s[0], e.clientY - s[1]) < 14) return; pen = e.pointerId; [px, py] = s; const [x, y] = at(); cur = { c: ink, w: 28, p: [x, y] }; far = 0; }
    const l = e.getCoalescedEvents?.(); for (const q of l && l.length ? l : [e]) { point(q); push(); } });
  const up = (e?: PointerEvent) => {
    if (e) { downs.delete(e.pointerId); if (e.pointerId !== pen) return; } if (!cur) return; tip.style.display = 'none'; const [x, y] = at(); cur.p.push(x, y); cur.p = thin(cur.p); const k = cur; cur = null; paint = true;
    // a slip of the finger is not a line
    if (rule === 'one' && far < 380 && !over) { ask.animate([{ transform: 'translateX(-9px)' }, { transform: 'translateX(9px)' }, { transform: 'none' }], { duration: 90, iterations: 3 }); return; }
    d.s.push(k); dirty = true; if (rule === 'one') finish(true); else ctx.send({ n: d.s.length });
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  function finish(byHand: boolean) {
    if (sent || over) return; if (byHand && !d.s.length) { ctx.play('no'); return; } if (cur) { over = !byHand; up(); over = false; if (sent) return; }
    sent = true; dirty = false; ctx.send({ d, done: 1 }); ctx.play(byHand ? 'chime' : 'thud'); ctx.buzz(30);
    const pic = still({ s: [...pad.under.s, ...d.s], e: [[500, 500, 1]] }, 420); pic.style.cssText = 'width:min(66vw,300px);height:auto;background:var(--paper);border-radius:12px;padding:10px';
    const again = pad.end - ctx.now() > 4500 ? press(h('button.btn.pale', null, AGAIN[rule]), () => { sent = false; sentView?.remove(); sentView = null; if (rule !== 'turn') d.s = []; n = d.s.length; paint = true; for (const q of [ask, barBox, sheet, tools]) q.style.display = ''; ctx.send({ n, w: 'again' }); }) : null;
    sentView = h('div.sent', null, h('div.big', null, inkBox(d) ? DONE[rule] : 'Pens down!'), pic, again); for (const q of [ask, sheet, tools]) q.style.display = 'none'; el.append(sentView);
  }
  const span = Math.max(1000, pad.end - ctx.now()), q = pad.full ? pad.full / (span / 1000) : 1;
  frames(el, () => {
    layout(); const left = pad.end - ctx.now(), gone = (span - left) / 1000; bar.style.transform = `scaleX(${Math.max(0, Math.min(1, left / span))})`; barBox.classList.toggle('hot', left < 6000);
    if (left <= 0 && !over) { if (!sent) finish(false); over = true; sentView?.querySelector('button')?.remove(); } if (sent) return;
    if (rule === 'turn') { angle = (turned(gone * q, (span / 1000) * q) / q) * (pad.pace ?? 1); canvas.style.transform = `rotate(${angle}rad)`; push(); }
    const t = performance.now(); if (dirty && !cur && t - lastSend > (left < 6000 ? 900 : 3000)) { lastSend = t; dirty = false; ctx.send({ d }); }
    if (paint) { paint = false; repaint(); }
  });
  return { el, close() { if (!sent && !over) { if (cur) up(); ctx.send({ d, done: 1 }); } } };
};
/** gently one way, and then, halfway, rather less gently the other */
const turned = (t: number, all: number) => { const h = all / 2, a = (s: number) => 0.35 * s + 0.03 * s * s; return t < h ? a(t) : a(h) - a((t - h) * 1.3); };

const make: Make<Wall | Sketch> = (pad, ctx) => ('rule' in pad ? sketch(pad as Sketch, ctx) : wall(pad as Wall, ctx));
export default make as unknown as Make;
