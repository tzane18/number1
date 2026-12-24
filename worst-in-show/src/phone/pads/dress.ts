import { DRAWERS, drawerOf, levelOf, outfit, perch, put, sheet as cloth, shift, slotOf, thingOf, wearAll, type Drawer, type Thing } from '../../content/wardrobe';
import { bare, dressUp, INKS, inkBox, MOST, paintInk, shaded, strokePath, thin, track, type Box, type Doodle, type Stroke } from '../../shared/doodle';
import { papercut } from '../../shared/papercut';
import type { DrawPad } from '../../shared/proto';
import { h, press, SVG } from '../dom';
import { eye, Mini } from '../mini';
import { frames, type Make } from './types';

/** Something on the paper. Its lines are as they were when it was put on. Since then it has been moved, turned and made bigger around its middle. */
interface Worn { readonly id: string; readonly s: readonly Stroke[]; readonly ox: number; readonly oy: number; readonly w: number; readonly h: number; readonly x: number; readonly y: number; readonly k: number; readonly r: number; /** somebody has moved it by hand */ readonly own?: boolean }
/** what somebody has drawn themselves is one more thing to wear */
const MINE = 'drawn', LO = -36, HI = 1036;

/** Everything that is really on the paper there, white lines too. */
function extent(s: readonly Stroke[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of s) for (let i = 0, p = track(q), w = q.w / 2; i < p.length; i += 2) { x0 = Math.min(x0, p[i]! - w); x1 = Math.max(x1, p[i]! + w); y0 = Math.min(y0, p[i + 1]! - w); y1 = Math.max(y1, p[i + 1]! + w); }
  return x1 > x0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 450, y: 450, w: 100, h: 100 };
}
function wornOf(id: string, s: readonly Stroke[]): Worn { const b = extent(s), x = b.x + b.w / 2, y = b.y + b.h / 2; return { id, s, ox: x, oy: y, w: b.w, h: b.h, x, y, k: 1, r: 0 }; }
const made = new WeakMap<Worn, Stroke[]>();
/** Its lines, where they are now. Pieces that go behind the back have a number below zero. */
function lines(w: Worn): Stroke[] { let s = made.get(w); if (!s) { s = shift(w.s, w.ox, w.oy, w.x, w.y, w.k, w.r, 1); made.set(w, s); } return s; }
/** Nothing leaves the paper: what is too big gets smaller, and what is too far out comes back. */
function tame(w: Worn): Worn {
  for (let i = 0; i < 4; i++) {
    const b = extent(lines(w)), f = (HI - LO) / Math.max(b.w, b.h); if (f < 1) { w = { ...w, k: w.k * f * 0.99 }; continue; }
    const dx = b.x < LO ? LO - b.x : b.x + b.w > HI ? HI - b.x - b.w : 0, dy = b.y < LO ? LO - b.y : b.y + b.h > HI ? HI - b.y - b.h : 0; return dx || dy ? { ...w, x: w.x + dx, y: w.y + dy } : w;
  }
  return w;
}
/** How far a finger is from this line or shape. 0 is on it. */
function away(q: Stroke, x: number, y: number): number {
  const p = track(q); let m = Infinity, on = false;
  if (q.f !== undefined) { for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const ay = p[i + 1]!, by = p[j + 1]!; if (ay > y !== by > y && x < ((p[j]! - p[i]!) * (y - ay)) / (by - ay) + p[i]!) on = !on; } if (on) return 0; }
  for (let i = 0; i < p.length; i += 2) { const n = i + 3 < p.length ? i + 2 : i, dx = p[n]! - p[i]!, dy = p[n + 1]! - p[i + 1]!, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - p[i]!) * dx + (y - p[i + 1]!) * dy) / l)) : 0; m = Math.min(m, Math.hypot(x - p[i]! - dx * t, y - p[i + 1]! - dy * t)); }
  return Math.max(0, m - q.w / 2);
}

const PEN = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 27l2-8L21 5l6 6-14 14Z"/><path d="M17 9l6 6"/></svg>';
const PRAISE = ['Magnificent.', 'Very this season.', 'The judges wept.', 'Paris is on the phone.', 'Bold. Very bold.', 'Exquisite!', 'Dressed to win!', 'We are speechless.', 'It fits. Somehow.', 'What a look!'];

/** The changing room: a wardrobe to scroll through, everything on the paper can be moved, turned and made bigger, and there is still a pen. */
export const dress: Make<DrawPad> = (pad, ctx) => {
  const under = pad.under ?? { s: [], e: [] }, naked = bare(under);
  let on: Worn[] = [], ink: Stroke[] = [], pen = false, sel = -1, since = 0;
  const past: { on: Worn[]; ink: Stroke[] }[] = [];
  let colour = 1, slim = false, sent = false, over = false, dirty = false, stale = true, lastSend = 0, changes = 0, sure = false;

  // ------------------------------------------------------------ what they are wearing
  const group = (s: readonly Stroke[], o: readonly string[] = []) => { const l: Worn[] = []; for (let i = 1; i <= MOST; i++) { const q = s.filter(z => Math.abs(z.a ?? 0) === i); if (q.length) l.push(wornOf(o[i - 1] ?? 'thing', q)); } const rest = s.filter(z => !z.a); return rest.length ? [...l, wornOf(MINE, rest)] : l; };
  const level = (w: Worn) => (w.id === MINE ? 99 : levelOf(w.id)), slot = (w: Worn) => { const t = thingOf(w.id); return t ? slotOf(t) : w.id; };
  const keep = () => { past.push({ on, ink }); if (past.length > 60) past.shift(); };
  const changed = () => { dirty = stale = true; sure = false; ctx.send({ n: ++changes }); marks(); };
  /** the drawing becomes one thing that can be moved, or lines again that can be taken back one by one */
  const fold = () => { if (ink.length) { on = [...on, wornOf(MINE, ink)]; ink = []; } };
  const unfold = () => { const w = on.filter(q => q.id === MINE); if (w.length) { ink = w.flatMap(q => (q.k === 1 && !q.r && q.x === q.ox && q.y === q.oy ? q.s : lines(q)).map(({ a: _, ...z }) => z)); on = on.filter(q => q.id !== MINE); } };
  /** everything as it goes to the stage */
  const out = (): Doodle => { const l = ink.length ? [...on, wornOf(MINE, ink)] : on; return { s: l.flatMap((w, i) => lines(w).map(q => ({ ...q, a: (q.a ?? 1) < 0 ? -i - 1 : i + 1 }))), e: [], o: l.map(w => w.id) }; };
  const all = (): Doodle => { const d = out(); return dressUp(under, d.s, d.o); };
  on = group(pad.start?.s ?? [], pad.start?.o);

  /** What sits on top of the head sits on top of the hat, as long as nobody has decided otherwise. */
  function settle() {
    const hat = on.find(w => drawerOf(w.id) === 'hats'), top = hat && extent(lines(hat));
    on = on.map(w => { const t = thingOf(w.id); if (!t || w.own || drawerOf(w.id) !== 'fun') return w; const q = wornOf(w.id, put(t, under, 1)); if (!top) return q; const c = perch(extent(q.s), top); return tame({ ...q, x: q.x + hat.x - hat.ox, y: c.y, k: c.k }); });
  }
  function wearIt(t: Thing) {
    const had = on.some(w => w.id === t.id), rest = on.filter(w => w.id !== t.id && slot(w) !== slotOf(t));
    if (!had && rest.filter(w => w.id !== MINE).length >= MOST - 1) { nope('Take something off first!'); return; }
    keep(); on = rest;
    if (!had) { const w = wornOf(t.id, put(t, under, 1)), i = on.findIndex(q => level(q) > levelOf(t.id)); on = i < 0 ? [...on, w] : [...on.slice(0, i), w, ...on.slice(i)]; }
    settle(); sel = had ? -1 : on.findIndex(w => w.id === t.id); since = performance.now(); if (!had) { fresh = { id: t.id, t: 0 }; if (hints >= 0) hints = since + 1100; }
    say(had ? 'Off it goes!' : t.name + '!'); ctx.play(had ? 'tick' : 'pop'); ctx.buzz(12); changed();
  }
  function dice() {
    const a = wearAll(under, outfit(2 + Math.floor(Math.random() * 3), n => Math.floor(Math.random() * n))), mine = on.filter(w => w.id === MINE);
    keep(); on = [...group(a.s, a.o), ...mine]; sel = -1; say('What a surprise!'); ctx.play('pop'); ctx.buzz(20); changed(); fresh = { id: '', t: 0 };
  }
  function back() {
    const p = past.pop(); if (!p) return; on = p.on; ink = p.ink; if (pen) unfold(); else fold(); sel = -1; ctx.play('tick'); changed();
  }
  function clear() {
    if (pen ? !ink.length : !on.length) return; keep(); if (pen) ink = []; else on = []; sel = -1; say('Back to nothing!'); ctx.play('no'); changed();
  }

  // ------------------------------------------------------------ the page
  const base = document.createElement('canvas'), top = document.createElement('canvas');
  const sheet = h('div.sheet', null, base, top), bar = h('i'), barBox = h('div.bar', null, bar), words = h('b', null, pad.ask), ask = h('div.ask', null, words);
  const say = (t: string) => { words.textContent = t; };
  const nope = (t: string) => { say(t); ctx.play('no'); ask.animate?.([{ transform: 'translateX(-9px)' }, { transform: 'translateX(9px)' }, { transform: 'none' }], { duration: 90, iterations: 3 }); };
  const tiles = new Map<string, HTMLElement>(), bays = new Map<Drawer, HTMLElement>(), tabs = new Map<Drawer, HTMLElement>(), todo: { t: Thing; c: HTMLCanvasElement }[] = [];
  const picture = (t: Thing) => { const c = document.createElement('canvas'); c.width = c.height = 8; todo.push({ t, c }); return c; };
  for (const d of DRAWERS) { const tab = h('button.tab', { 'aria-label': d.name }, picture(thingOf(d.sign) ?? d.things[0]!)); tabs.set(d, press(tab, () => { mode(false); glide(d); ctx.play('tick'); })); }
  for (const d of DRAWERS) bays.set(d, h('div.bay', null, ...d.things.map(t => { const b = press(h('button.tile', { 'aria-label': t.name }, picture(t)), () => wearIt(t)); tiles.set(t.id, b); return b; })));
  const draws = press(h('button.tab.pen', { 'aria-label': 'draw something yourself' }, h('span', { html: PEN }), h('span', null, 'Draw')), () => { mode(!pen); ctx.play('tick'); });
  const rack = h('div.rack.scroll', null, ...bays.values());
  const inkBtns = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11].map(i => press(h('button.ink' + (i === colour ? '.on' : ''), { style: `background:${INKS[i]}`, 'aria-label': 'ink ' + i, 'data-i': i }), () => { colour = i; inkBtns.forEach(b => b.classList.toggle('on', b.getAttribute('data-i') === String(i))); ctx.play('tick'); }));
  const inks = h('div.inks.many', null, ...inkBtns), shelf = h('div.shelf', null, rack, inks);
  const undo = press(h('button.act', { html: SVG.undo, 'aria-label': 'undo' }), back), bin = press(h('button.act', { html: SVG.bin, 'aria-label': 'take everything off' }), clear);
  const lucky = press(h('button.act', { html: SVG.dice, 'aria-label': 'surprise me' }), dice), size = press(h('button.act', { html: SVG.fat, 'aria-label': 'pen size' }), () => { slim = !slim; size.innerHTML = slim ? SVG.slim : SVG.fat; ctx.play('tick'); });
  const done = press(h('button.btn.go', null, pad.done || 'Done!'), () => finish(true)), row = h('div.tabrow', null, ...tabs.values(), draws), acts = h('div.acts', null, undo, bin, lucky, size, done);
  const tools = h('div.tools', null, row, shelf, acts), el = h('div.pad.draw.dress', null, ask, barBox, sheet, tools);
  function mode(p: boolean) { if (p === pen) return; pen = p; sel = -1; if (pen) unfold(); else fold(); el.classList.toggle('inky', pen); say(pen ? 'Draw anything!' : pad.ask); stale = true; marks(); }
  function marks() { const l = new Set(on.map(w => w.id)); for (const [id, b] of tiles) b.classList.toggle('on', l.has(id)); undo.classList.toggle('idle', !past.length); bin.classList.toggle('idle', pen ? !ink.length : !on.length); }

  // ------------------------------------------------------------ the rack
  let to = -1, chosen: Drawer | null = null, lit: Drawer | null = null;
  const start = (d: Drawer) => bays.get(d)!.offsetLeft - 6;
  function glide(d: Drawer) { chosen = d; to = Math.max(0, Math.min(rack.scrollWidth - rack.clientWidth, start(d))); const l = todo.filter(q => d.things.indexOf(q.t) >= 0); for (const q of l) { todo.splice(todo.indexOf(q), 1); todo.unshift(q); } }
  rack.addEventListener('pointerdown', () => { to = -1; chosen = null; });
  rack.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { to = -1; chosen = null; rack.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  function turnRack(dt: number) {
    if (to >= 0) { const d = to - rack.scrollLeft; if (Math.abs(d) < 2) { rack.scrollLeft = to; to = -1; } else { const s = d * Math.min(1, dt * 11); rack.scrollLeft += Math.abs(s) < 1 ? Math.sign(d) : s; } }
    // which drawer is that? At the far end the last one, although it cannot be scrolled all the way to the left
    const most = Math.max(1, rack.scrollWidth - rack.clientWidth), x = rack.scrollLeft + (rack.scrollLeft / most) * rack.clientWidth * 0.98; let d = chosen; if (!d) for (const q of DRAWERS) if (start(q) <= x + 12) d = q;
    const now = pen ? null : d; if (now !== lit) { lit = now; for (const [q, b] of tabs) b.classList.toggle('on', q === now); draws.classList.toggle('on', pen); }
    if (pen !== draws.classList.contains('on')) draws.classList.toggle('on', pen);
    for (const t = performance.now(); todo.length && performance.now() - t < 5; ) { const { t: thing, c } = todo.shift()!; paintTile(thing, c); }
  }
  function paintTile(t: Thing, c: HTMLCanvasElement) {
    const s = cloth(t), b = extent(s), n = Math.max(b.w, b.h) * 1.06, q = 148; c.width = c.height = q; const g = c.getContext('2d')!, k = q / n;
    g.setTransform(k, 0, 0, k, q / 2 - (b.x + b.w / 2) * k, q / 2 - (b.y + b.h / 2) * k); paintInk(g, { s: [...s.filter(z => (z.a ?? 1) < 0), ...s.filter(z => (z.a ?? 1) > 0)], e: [] });
  }

  // ------------------------------------------------------------ how much of everything there is room for
  let S = 0, seen = '';
  function layout() {
    const r = el.getBoundingClientRect(), was = `${Math.round(r.width)} ${Math.round(r.height)}`; if (!r.width || was === seen) return; seen = was;
    const wide = matchMedia('(orientation: landscape) and (max-height: 560px)').matches, css = getComputedStyle(el), px = (v: string) => parseFloat(v) || 0, W = r.width - px(css.paddingLeft) - px(css.paddingRight), H = r.height - px(css.paddingTop) - px(css.paddingBottom), GAP = 8;
    el.classList.remove('tight'); let tile = 74, rows = 1, side = 0; const high = (n: number) => n * (tile + 7) + 8, rest = () => ask.offsetHeight + (ask.offsetHeight ? GAP : 0) + barBox.offsetHeight + row.offsetHeight + acts.offsetHeight + GAP * 3;
    if (wide) {
      side = Math.floor(Math.max(150, Math.min(W * 0.48, H, 640))); if (H < 300) { el.classList.add('tight'); tile = 58; } const free = H - rest(); rows = Math.max(1, Math.min(3, Math.floor((free - 8) / (tile + 7)))); tile = Math.max(44, Math.min(96, Math.floor((free - 8) / rows - 7)));
    } else {
      const want = Math.min(W, 640); let free = H - rest() - GAP; if (free - high(1) < want * 0.72) { el.classList.add('tight'); tile = 62; free = H - rest() - GAP; }
      for (rows = 3; rows > 1 && free - high(rows) < want * 0.9; ) rows--; side = Math.floor(Math.max(150, Math.min(want, free - high(rows)))); tile = Math.max(52, Math.min(112, Math.floor((free - side - 8) / rows - 7)));
    }
    shelf.style.height = high(rows) + 'px'; el.style.setProperty('--t', tile + 'px'); el.style.setProperty('--rows', String(rows)); inks.classList.toggle('one', rows < 2 && !wide);
    S = side; sheet.style.width = sheet.style.height = S + 'px'; const q = Math.min(2, devicePixelRatio || 1); base.width = base.height = top.width = top.height = Math.round(S * q); body = null; stale = true; if (chosen) glide(chosen);
  }

  // ------------------------------------------------------------ painting
  const b = base.getContext('2d')!, t = top.getContext('2d')!; let body: { c: HTMLCanvasElement; at: readonly number[] } | null = null, eyes = under.e, fresh: { id: string; t: number } | null = null; /** when to say that things can be moved. Below zero: they have found out */ let hints = 0;
  const scale = (c: CanvasRenderingContext2D) => { const k = base.width / 1000; c.setTransform(k, 0, 0, k, 0, 0); };
  function repaint() {
    // cut out of card, so that a pair of wings stays behind somebody who is only an outline
    if (!body && naked.s.length) { const k = papercut({ ...naked, o: undefined }, Math.max(200, base.width * 0.8), 1); body = { c: k.still, at: k.box }; }
    // the paper is painted too: a browser that forces dark mode turns the page black, but never a picture
    b.setTransform(1, 0, 0, 1, 0, 0); b.fillStyle = '#fffdf6'; b.fillRect(0, 0, base.width, base.height); scale(b);
    const swell = fresh ? 1 + Math.sin(Math.min(1, fresh.t / 0.24) * Math.PI) * 0.16 - Math.max(0, 1 - fresh.t / 0.09) * 0.3 : 1, l = on.map(w => (fresh && (fresh.id === w.id || !fresh.id) ? lines({ ...w, k: w.k * swell }) : lines(w)));
    paintInk(b, { s: l.flatMap(s => s.filter(q => (q.a ?? 1) < 0)), e: [] }); if (body) b.drawImage(body.c, body.at[0]!, body.at[1]!, body.at[2]!, body.at[3]!); const front = l.flatMap(s => s.filter(q => (q.a ?? 1) > 0)); paintInk(b, { s: front, e: [] }); paintInk(b, { s: ink, e: [] });
    eyes = under.e.filter(e => !shaded({ s: front, e: [] }, e[0], e[1]));
  }
  /** the corners of the frame around something: where it is thrown away, and where it is turned and made bigger */
  function knobs(w: Worn): { box: number[][]; x: number[]; turn: number[]; R: number } {
    const R = (Math.max(12.5, Math.min(17, S * 0.062)) / S) * 1000, c = Math.cos(w.r), s = Math.sin(w.r), a = Math.max(R * 1.6, (w.w * w.k) / 2 + 16), e = Math.max(R * 1.6, (w.h * w.k) / 2 + 16), P = (x: number, y: number) => [w.x + x * c - y * s, w.y + x * s + y * c], box = [P(-a, -e), P(a, -e), P(a, e), P(-a, e)], inside = (p: number[]) => p.map(v => Math.max(R + 6, Math.min(994 - R, v))); let x = inside(box[1]!); const turn = inside(box[2]!);
    if (Math.hypot(x[0]! - turn[0]!, x[1]! - turn[1]!) < R * 2.3) x = inside(box[0]!); return { box, x, turn, R };
  }
  function paintFrame(w: Worn) {
    const { box, x, turn, R } = knobs(w), round = (p: number[], c: string) => { t.beginPath(); t.arc(p[0]!, p[1]!, R, 0, 7); t.fillStyle = c; t.fill(); t.lineWidth = R * 0.16; t.strokeStyle = '#1d1a26'; t.stroke(); };
    t.lineJoin = t.lineCap = 'round'; t.beginPath(); box.forEach((p, i) => (i ? t.lineTo(p[0]!, p[1]!) : t.moveTo(p[0]!, p[1]!))); t.closePath(); t.lineWidth = R * 0.42; t.strokeStyle = 'rgba(255,255,255,.85)'; t.stroke(); t.setLineDash([R * 0.75, R * 0.62]); t.lineWidth = R * 0.17; t.strokeStyle = '#1d1a26'; t.stroke(); t.setLineDash([]);
    round(x, '#e5342b'); t.strokeStyle = '#fff'; t.lineWidth = R * 0.24; const q = R * 0.36; t.beginPath(); t.moveTo(x[0]! - q, x[1]! - q); t.lineTo(x[0]! + q, x[1]! + q); t.moveTo(x[0]! + q, x[1]! - q); t.lineTo(x[0]! - q, x[1]! + q); t.stroke();
    round(turn, '#ffc61a'); t.strokeStyle = '#1d1a26'; t.lineWidth = R * 0.2; const [X, Y] = turn as [number, number], g = R * 0.46, a = R * 0.34; t.beginPath(); t.moveTo(X - g, Y - g); t.lineTo(X + g, Y + g); t.moveTo(X - g + a, Y - g); t.lineTo(X - g, Y - g); t.lineTo(X - g, Y - g + a); t.moveTo(X + g - a, Y + g); t.lineTo(X + g, Y + g); t.lineTo(X + g, Y + g - a); t.stroke();
  }

  // ------------------------------------------------------------ fingers
  let cur: Stroke | null = null, lead = -1, far = 0, lx = 500, ly = 900, hold: 'move' | 'turn' | 'x' | 'none' | null = null, from: Worn | null = null, moved = false, next: Worn | null = null;
  const downs = new Map<number, [number, number]>(), first = new Map<number, [number, number]>(); let born: { x: number; y: number; d: number; a: number } = { x: 0, y: 0, d: 1, a: 0 };
  const at = (e: { clientX: number; clientY: number }): [number, number] => { const r = top.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 1000, ((e.clientY - r.top) / r.height) * 1000]; };
  const two = () => { const [p, q] = [...downs.values()] as [[number, number], [number, number]]; return { x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2, d: Math.max(20, Math.hypot(q[0] - p[0], q[1] - p[1])), a: Math.atan2(q[1] - p[1], q[0] - p[0]) }; };
  /** what is under the finger: what is in front first, then whatever is close enough for a big thumb */
  function find(x: number, y: number): number {
    const own = naked.s.some(q => (q.f !== undefined || q.c !== 11) && away(q, x, y) === 0), d = on.map(w => { let m = Infinity; for (const q of lines(w)) if ((q.a ?? 1) > 0 || !own) m = Math.min(m, away(q, x, y) + ((q.a ?? 1) < 0 ? 0.5 : 0)); return m; });
    for (let i = on.length - 1; i >= 0; i--) if (d[i] === 0) return i; let k = -1; d.forEach((v, i) => { if (v < 42 && (k < 0 || v < d[k]!)) k = i; }); return k;
  }
  const change = (w: Worn) => { on = on.map((q, i) => (i === sel ? w : q)); stale = true; };
  /** hold on where the fingers are now: somebody has put one more down, or taken one away */
  function regrip() { from = sel >= 0 ? on[sel]! : null; if (!from) return; if (downs.size >= 2) { hold = 'move'; born = two(); } else { const p = [...downs.values()][0]; if (p) born = { x: p[0], y: p[1], d: Math.max(20, Math.hypot(p[0] - from.x, p[1] - from.y)), a: Math.atan2(p[1] - from.y, p[0] - from.x) }; } }
  top.addEventListener('pointerdown', e => {
    if (over || sent) return; e.preventDefault(); try { top.setPointerCapture(e.pointerId); } catch { /* fine */ }
    const p = at(e); if (e.isPrimary) { downs.clear(); first.clear(); hold = null; } downs.set(e.pointerId, p); first.set(e.pointerId, p);
    if (pen) { if (cur) { if (far > 40) { if (!e.isPrimary) return; line(); } cur = null; } lead = e.pointerId; far = 0; [lx, ly] = p; cur = { c: colour, w: slim ? 13 : 30, p: [...p] }; return; }
    [lx, ly] = p; since = performance.now(); if (downs.size > 1) { if (hold && hold !== 'none') regrip(); return; }
    moved = false; next = null; const w = on[sel]; if (w) { const k = knobs(w), near = (q: number[]) => Math.hypot(q[0]! - p[0], q[1]! - p[1]), dx = near(k.x), dt = near(k.turn); if (Math.min(dx, dt) < k.R * 1.5) { hold = dx < dt ? 'x' : 'turn'; regrip(); return; } }
    let i = find(p[0], p[1]); if (i < 0 && w) { const c = Math.cos(-w.r), s = Math.sin(-w.r), X = p[0] - w.x, Y = p[1] - w.y; if (Math.abs(X * c - Y * s) < (w.w * w.k) / 2 + 20 && Math.abs(X * s + Y * c) < (w.h * w.k) / 2 + 20) i = sel; }
    if (i >= 0) { if (i !== sel) ctx.play('tick'); sel = i; hold = 'move'; regrip(); } else { hold = 'none'; sel = -1; }
  });
  top.addEventListener('pointermove', e => {
    if (!downs.has(e.pointerId)) { if (e.pointerType === 'mouse') [lx, ly] = at(e); return; } e.preventDefault(); const p = at(e); downs.set(e.pointerId, p);
    if (pen) {
      if (!cur) return; if (e.pointerId !== lead) { const s = first.get(e.pointerId); if (!s || far > 40 || Math.hypot(p[0] - s[0], p[1] - s[1]) < 40) return; lead = e.pointerId; [lx, ly] = s; cur = { c: colour, w: slim ? 13 : 30, p: [...s] }; } // the other finger is the one that moves, so the line was its line all along
      const s = first.get(lead)!, l = e.getCoalescedEvents?.(); for (const q of l && l.length ? l : [e]) { const [x, y] = at(q), c = cur.p, n = c.length, nx = c[n - 2]! + (x - c[n - 2]!) * 0.62, ny = c[n - 1]! + (y - c[n - 1]!) * 0.62; far = Math.max(far, Math.hypot(x - s[0], y - s[1])); if (Math.hypot(nx - c[n - 2]!, ny - c[n - 1]!) > 3) c.push(Math.max(-20, Math.min(1020, nx)), Math.max(-20, Math.min(1020, ny))); lx = x; ly = y; } return;
    }
    [lx, ly] = p; since = performance.now(); if (!from || sel < 0 || !hold || hold === 'none' || hold === 'x') return; const f0 = first.get(e.pointerId)!;
    if (!moved) { if (Math.hypot(p[0] - f0[0], p[1] - f0[1]) < 11) return; moved = true; keep(); regrip(); hints = -1; }
    const g = downs.size >= 2 ? two() : null; let { x, y, k, r } = from; const q = g ?? { x: p[0], y: p[1], d: Math.max(20, Math.hypot(p[0] - from.x, p[1] - from.y)), a: Math.atan2(p[1] - from.y, p[0] - from.x) };
    if (hold === 'move') { x += q.x - born.x; y += q.y - born.y; } if (g || hold === 'turn') { const big = Math.max(from.w, from.h); k = Math.max(Math.min(k, 70 / big), Math.min(1060 / big, (k * q.d) / born.d)); r += q.a - born.a; const h4 = Math.PI / 2, up = Math.round(r / h4) * h4; if (Math.abs(r - up) < 0.08) r = up; }
    next = { ...from, x: Math.max(0, Math.min(1000, x)), y: Math.max(0, Math.min(1000, y)), k, r, own: true };
  });
  const line = () => { if (!cur) return; const c = cur; cur = null; c.p.push(lx, ly); c.p = thin(c.p); keep(); ink = [...ink, c]; scale(b); paintInk(b, { s: [c], e: [] }); dirty = true; sure = false; ctx.send({ n: ++changes }); marks(); };
  const settled = () => { if (next && sel >= 0) change(tame(next)); next = null; };
  const up = (e: PointerEvent) => {
    const had = downs.delete(e.pointerId); if (!had) return; if (pen) { if (e.pointerId === lead) line(); return; }
    settled(); since = performance.now(); if (downs.size) { if (hold && hold !== 'none') regrip(); return; }
    if (hold === 'x' && sel >= 0) { const w = on[sel]!, q = knobs(w); if (e.type === 'pointerup' && Math.hypot(q.x[0]! - lx, q.x[1]! - ly) < q.R * 2.2) { keep(); on = on.filter(z => z !== w); sel = -1; settle(); say('Off it goes!'); ctx.play('tick'); changed(); } }
    else if (moved) { settle(); changed(); } hold = null; from = null; moved = false;
  };
  top.addEventListener('pointerup', up); top.addEventListener('pointercancel', up);

  // ------------------------------------------------------------ handing it in
  let sentView: HTMLElement | null = null;
  function finish(byHand: boolean) {
    if (sent || over) return; if (cur) line(); settled();
    if (byHand && !on.length && !ink.length && !sure) { nope('Nothing at all?'); sure = true; return; }
    sent = true; dirty = false; sel = -1; hold = null; downs.clear(); ctx.send({ d: out(), done: 1 }); ctx.play(byHand ? 'chime' : 'thud'); ctx.buzz(30);
    const mini = new Mini(all(), ctx.me.c, 420), again = pad.end - ctx.now() > 4000 ? press(h('button.btn.pale', null, 'Change it'), () => { sent = false; sure = false; sentView?.remove(); sentView = null; for (const c of [ask, barBox, sheet, tools]) c.style.display = ''; seen = ''; say(pad.ask); ctx.send({ n: changes, w: 'again' }); }) : null;
    sentView = h('div.sent.shown', null, h('div.hop', null, mini.el), h('div.said', null, h('div.big', null, byHand ? PRAISE[Math.floor(Math.random() * PRAISE.length)]! : 'Hands off the hat!'), again)); for (const c of [ask, sheet, tools]) c.style.display = 'none'; el.append(sentView); mini.hop();
  }
  marks();
  frames(el, dt => {
    const left = pad.end - ctx.now(), span = (el as unknown as { span?: number }).span ??= Math.max(1000, left);
    bar.style.transform = `scaleX(${Math.max(0, Math.min(1, left / span))})`; barBox.classList.toggle('hot', left < 6000);
    if (left <= 0 && !over) { if (!sent) finish(false); over = true; sentView?.querySelector('button')?.remove(); } if (sent) return;
    layout(); turnRack(dt); if (next && sel >= 0) { const w = tame(next); if (on[sel] !== w) change(w); }
    if (fresh) { fresh.t += dt; if (fresh.t > 0.26) fresh = null; stale = true; } if (stale) { stale = false; repaint(); }
    const now = performance.now(); if (sel >= 0 && !hold && now - since > 2600) sel = -1; // the frame would be in the way of the picture
    if (hints > 0 && now > hints && sel >= 0 && !pen) { hints = 0; say('Drag it, turn it!'); }
    // drafts, so that a lost connection never loses the hat
    if (dirty && !cur && !hold && now - lastSend > (left < 6000 ? 900 : 2500)) { lastSend = now; dirty = false; ctx.send({ d: out() }); }
    t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, top.width, top.height); scale(t);
    if (cur) { t.lineCap = t.lineJoin = 'round'; t.strokeStyle = INKS[cur.c]!; t.lineWidth = cur.w; strokePath(t, cur.p); t.stroke(); }
    for (const [x, y, r] of eyes) { const dx = lx - x, dy = ly - y, m = Math.max(60, Math.hypot(dx, dy)); eye(t, x, y, r, (dx / m) * 0.8, (dy / m) * 0.8); }
    if (sel >= 0 && on[sel]) paintFrame(on[sel]!);
  });
  return { el, close() { if (!sent && !over) { if (cur) line(); settled(); ctx.send({ d: out(), done: 1 }); } } };
};
