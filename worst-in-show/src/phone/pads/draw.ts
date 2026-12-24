import { autoEyes, INKS, inkBox, paintInk, strokePath, thin, type Doodle, type Stroke } from '../../shared/doodle';
import type { DrawPad } from '../../shared/proto';
import { h, press, SVG } from '../dom';
import { eye, Mini } from '../mini';
import { frames, type Make } from './types';

const ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Fat friendly marker, a row of inks, undo, and a pair of googly eyes you can drag about. */
export const draw: Make<DrawPad> = (pad, ctx) => {
  const inks = pad.inks?.length ? pad.inks : ALL;
  let ink = inks[0]!, slim = false, sent = false, over = false, dirty = false, lastSend = 0, lastN = 0;
  const d: Doodle = { s: (pad.start?.s ?? []).map(s => ({ ...s, p: [...s.p] })), e: [] };
  let eyes: { x: number; y: number; r: number; px: number; py: number; vx: number; vy: number }[] = (pad.start?.e ?? []).map(e => mk(e));
  function mk(e: [number, number, number]) { return { x: e[0], y: e[1], r: e[2], px: 0, py: 0.4, vx: 0, vy: 0 }; }
  /** eyes that watch the pen, until somebody takes hold of them */
  let loose = !!pad.look && !eyes.length, aim: [number, number, number][] = [];
  if (loose) { eyes = [[415, 400, 74], [585, 400, 74]].map(e => mk(e as [number, number, number])); aim = eyes.map(e => [e.x, e.y, e.r]); }

  const base = document.createElement('canvas'), top = document.createElement('canvas');
  const sheet = h('div.sheet', null, base, top);
  const bar = h('i'), barBox = h('div.bar', null, bar);
  const ask = h('div.ask', null, h('b', null, pad.ask), pad.sub ? h('div.small', null, pad.sub) : null);
  const inkBtns = inks.map(i => press(h('button.ink' + (i === ink ? '.on' : ''), { style: `background:${INKS[i]}`, 'aria-label': 'ink ' + i }), () => { ink = i; inkBtns.forEach((b, k) => b.classList.toggle('on', inks[k] === i)); ctx.play('tick'); }));
  const fat = press(h('button.act', { html: SVG.fat, 'aria-label': 'pen size' }), () => { slim = !slim; fat.innerHTML = slim ? SVG.slim : SVG.fat; ctx.play('tick'); });
  const undo = press(h('button.act', { html: SVG.undo, 'aria-label': 'undo' }), () => { if (d.s.length) { d.s.pop(); repaint(); dirty = true; ctx.play('tick'); } });
  let armed = 0;
  const bin = press(h('button.act', { html: SVG.bin, 'aria-label': 'start again' }), () => {
    if (!d.s.length) return;
    if (performance.now() - armed < 2500) { d.s = []; if (loose) aim = [[415, 400, 74], [585, 400, 74]]; else eyes = []; repaint(); dirty = true; armed = 0; bin.classList.remove('on'); ctx.play('no'); }
    else { armed = performance.now(); bin.classList.add('on'); setTimeout(() => bin.classList.remove('on'), 2500); }
  });
  const eyeBtn = press(h('button.act', { html: SVG.eyes, 'aria-label': 'googly eyes' }), () => {
    loose = false; if (eyes.length) { eyes = []; } else { eyes = autoEyes(d).map(mk); ctx.play('pop'); }
    dirty = true;
  });
  const done = press(h('button.btn.go', null, pad.done || 'Done!'), () => finish(true));
  const tools = h('div.tools', null, h('div.inks', null, ...inkBtns), h('div.acts', null, undo, bin, fat, pad.eyes === false ? null : eyeBtn, done));
  const el = h('div.pad.draw', null, ask, barBox, sheet, tools);

  let S = 0;
  const b = base.getContext('2d')!, t = top.getContext('2d')!;
  function layout() {
    const wide = matchMedia('(orientation: landscape) and (max-height: 560px)').matches;
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const used = wide ? 24 : ask.offsetHeight + barBox.offsetHeight + tools.offsetHeight + 24 + 28;
    const side = Math.floor(Math.max(180, Math.min(wide ? r.width * 0.5 : r.width - 24, r.height - used, 640)));
    if (side === S) return;
    S = side;
    sheet.style.width = sheet.style.height = S + 'px';
    const q = Math.min(2, devicePixelRatio || 1);
    base.width = base.height = top.width = top.height = Math.round(S * q);
    repaint();
  }
  const scale = (c: CanvasRenderingContext2D) => { const k = base.width / 1000; c.setTransform(k, 0, 0, k, 0, 0); };
  function repaint() {
    // the paper is painted too: a browser that forces dark mode turns the page black, but never a picture
    b.setTransform(1, 0, 0, 1, 0, 0); b.fillStyle = '#fffdf6'; b.fillRect(0, 0, base.width, base.height); scale(b);
    if (pad.guide) { b.save(); b.globalAlpha = 0.16; b.setLineDash([26, 26]); paintInk(b, pad.guide); b.restore(); }
    if (pad.under) paintInk(b, pad.under);
    paintInk(b, d);
  }

  let cur: Stroke | null = null, grab: (typeof eyes)[number] | null = null, moved = 0, lx = 500, ly = 900;
  /** the finger that travels is the pen: the thumb that holds the phone may rest on the paper */
  let pen = -1, far = 0; const downs = new Map<number, readonly [number, number]>(), born = performance.now();
  const at = (e: { clientX: number; clientY: number }) => { const r = top.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 1000, ((e.clientY - r.top) / r.height) * 1000] as const; };
  top.addEventListener('pointerdown', e => {
    if (over || sent) return;
    e.preventDefault();
    try { top.setPointerCapture(e.pointerId); } catch { /* fine */ }
    const [x, y] = at(e); if (e.isPrimary) downs.clear(); downs.set(e.pointerId, [x, y]);
    if (cur || grab) { if (far > 40) { if (!e.isPrimary) return; up(); } cur = null; grab = null; } // one that has only rested gives way
    pen = e.pointerId; far = 0;
    grab = eyes.find(k => Math.hypot(k.x - x, k.y - y) < k.r * 1.25) ?? null;
    moved = 0; lx = x; ly = y;
    if (grab) { loose = false; ctx.play('tick'); return; }
    cur = { c: ink, w: slim ? 13 : 30, p: [x, y] };
  });
  const move = (e: PointerEvent) => {
    if (!cur && !grab) return;
    e.preventDefault();
    if (e.pointerId !== pen) { // the other finger is the one that moves, so the line was its line all along
      const s = downs.get(e.pointerId), [x, y] = at(e); if (!s || far > 40 || Math.hypot(x - s[0], y - s[1]) < 40) return;
      pen = e.pointerId; grab = null; moved = 0; lx = s[0]; ly = s[1]; cur = { c: ink, w: slim ? 13 : 30, p: [s[0], s[1]] };
    }
    const from = downs.get(pen) ?? [lx, ly];
    const list = e.getCoalescedEvents?.();
    for (const q of list && list.length ? list : [e]) {
      const [x, y] = at(q);
      moved += Math.hypot(x - lx, y - ly); far = Math.max(far, Math.hypot(x - from[0]!, y - from[1]!));
      if (grab) { grab.vx -= (x - lx) * 0.35; grab.vy -= (y - ly) * 0.35; grab.x = Math.max(20, Math.min(980, grab.x + x - lx)); grab.y = Math.max(20, Math.min(980, grab.y + y - ly)); lx = x; ly = y; dirty = true; continue; }
      const p = cur!.p, n = p.length;
      // a little drag on the pen smooths a nervous finger without feeling slow
      const nx = p[n - 2]! + (x - p[n - 2]!) * 0.62, ny = p[n - 1]! + (y - p[n - 1]!) * 0.62;
      if (Math.hypot(nx - p[n - 2]!, ny - p[n - 1]!) > 3) p.push(Math.max(-20, Math.min(1020, nx)), Math.max(-20, Math.min(1020, ny)));
      lx = x; ly = y;
    }
  };
  top.addEventListener('pointermove', move);
  const up = (e?: PointerEvent) => {
    if (e) { downs.delete(e.pointerId); if (e.pointerId !== pen) return; }
    if (pad.keep && moved < 12 && performance.now() - born < 450) { cur = null; grab = null; return; } // the second tap on the button that led here. A line counts from the first moment
    if (grab) { if (moved < 12) { grab.r = grab.r < 56 ? 74 : grab.r < 90 ? 108 : 40; ctx.play('pop'); } grab = null; dirty = true; return; }
    if (!cur) return;
    cur.p.push(lx, ly); cur.p = thin(cur.p);
    d.s.push(cur); scale(b); paintInk(b, { s: [cur], e: [] });
    cur = null; dirty = true; if (loose) aim = autoEyes(d);
  };
  top.addEventListener('pointerup', up); top.addEventListener('pointercancel', up);

  const out = (): Doodle => ({ s: d.s, e: eyes.map(e => [Math.round(e.x), Math.round(e.y), Math.round(e.r)] as [number, number, number]) });
  let sentView: HTMLElement | null = null;
  function finish(byHand: boolean) {
    if (sent || over) return;
    if (byHand && !d.s.length) { ctx.play('no'); ask.animate([{ transform: 'translateX(-9px)' }, { transform: 'translateX(9px)' }, { transform: 'none' }], { duration: 90, iterations: 3 }); return; }
    if (cur || grab) up();
    if (loose) { loose = false; eyes = aim.map(mk); }
    sent = true; dirty = false;
    ctx.send({ d: out(), done: 1 });
    ctx.play(byHand ? 'chime' : 'thud'); ctx.buzz(30);
    const mini = new Mini(inkBox(d) || pad.under ? { s: [...(pad.under?.s ?? []), ...d.s], e: [...(pad.under?.e ?? []), ...out().e], n: pad.under?.n } : null, ctx.me.c, 420);
    const again = pad.end - ctx.now() > 4000 ? press(h('button.btn.pale', null, 'Fiddle with it'), () => { sent = false; sentView?.remove(); sentView = null; for (const c of [ask, barBox, sheet, tools]) c.style.display = ''; ctx.send({ n: d.s.length, w: 'again' }); }) : null;
    sentView = h('div.sent', null, h('div.big', null, byHand ? PRAISE[Math.floor(Math.random() * PRAISE.length)]! : 'Pens down!'), h('div.hop', null, mini.el), again);
    for (const c of [ask, sheet, tools]) c.style.display = 'none';
    el.append(sentView); mini.hop();
  }
  frames(el, dt => {
    layout();
    const left = pad.end - ctx.now(), span = (el as unknown as { span?: number }).span ??= Math.max(1000, left);
    bar.style.transform = `scaleX(${Math.max(0, Math.min(1, left / span))})`;
    barBox.classList.toggle('hot', left < 6000);
    if (left <= 0 && !over) { if (!sent) finish(false); over = true; sentView?.querySelector('button')?.remove(); }
    if (sent) return;
    // drafts, so a lost connection never loses the drawing
    const n = performance.now();
    if (dirty && !cur && n - lastSend > (pad.keep ? 300 : left < 6000 ? 900 : 3500)) { lastSend = n; dirty = false; ctx.send({ d: out() }); }
    if (d.s.length !== lastN) { lastN = d.s.length; ctx.send({ n: lastN }); }
    if (loose) eyes.forEach((e, i) => { const a = aim[i]; if (!a) return; const k = Math.min(1, dt * 7), dx = (a[0] - e.x) * k, dy = (a[1] - e.y) * k; e.x += dx; e.y += dy; e.r += (a[2] - e.r) * k; e.vx -= dx * 0.3; e.vy -= dy * 0.3; });
    t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, top.width, top.height); scale(t);
    if (cur) { t.lineCap = t.lineJoin = 'round'; t.strokeStyle = INKS[cur.c]!; t.lineWidth = cur.w; strokePath(t, cur.p); t.stroke(); }
    // whoever is on the paper already watches the pen
    for (const [x, y, r] of pad.under?.e ?? []) { const dx = lx - x, dy = ly - y, m = Math.max(60, Math.hypot(dx, dy)); eye(t, x, y, r, (dx / m) * 0.8, (dy / m) * 0.8); }
    for (const e of eyes) {
      e.vy += 30 * dt; e.vx *= 1 - 3 * dt; e.vy *= 1 - 3 * dt; e.px += e.vx * dt * 4; e.py += e.vy * dt * 4;
      const m = Math.hypot(e.px, e.py); if (m > 1) { e.px /= m; e.py /= m; e.vx *= -0.4; e.vy *= -0.4; }
      eye(t, e.x, e.y, e.r, e.px, e.py);
    }
  });
  return { el, close() { if (!sent && !over) { if (cur) up(); ctx.send({ d: out(), done: 1 }); } } };
};

const PRAISE = ['Magnificent.', 'Oh dear. Perfect.', 'A masterpiece!', 'The judges wept.', 'Truly something.', 'Hang it in a museum!', 'Bold. Very bold.', 'We are speechless.', 'Exquisite!', 'What a creature!', 'It has your eyes.', 'Art!'];
