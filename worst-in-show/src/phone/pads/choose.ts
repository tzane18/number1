import { NEAR } from '../../shared/near';
import { inkOn, type PickPad, type SlidePad, type TextPad, type ThrowPad, type WaitPad } from '../../shared/proto';
import { h, press, SVG } from '../dom';
import { Mini, still } from '../mini';
import { frames, type Make, type PadCtx } from './types';

export const pick: Make<PickPad> = (pad, ctx) => {
  const chosen = new Set<number>(), max = pad.max ?? 1;
  const btns = pad.opts.map((o, i) => {
    const b = h<HTMLButtonElement>('button.card.opt', { disabled: !!o.off, style: o.c ? `background:${o.c};color:${inkOn(o.c)}` : '' }, o.d ? still(o.d, 260) : null, o.e ? h('span.em', null, o.e) : null, o.t ? h('span', null, o.t) : null);
    return press(b, () => {
      if (o.off) return;
      if (max === 1) { if (chosen.size && !pad.change && pad.change !== undefined) return; if (chosen.has(i)) return; chosen.clear(); chosen.add(i); }
      else if (chosen.has(i)) chosen.delete(i);
      else if (chosen.size < max) chosen.add(i);
      else { ctx.play('no'); return; }
      ctx.play('pop'); ctx.buzz(15);
      btns.forEach((x, k) => x.classList.toggle('on', chosen.has(k)));
      grid.classList.toggle('set', max === 1 && chosen.size > 0);
      ctx.send(max === 1 ? { i, t: ctx.now() } : { m: [...chosen], t: ctx.now() });
    });
  });
  const n = pad.opts.length, cols = pad.cols ?? (n <= 3 ? (pad.opts.some(o => o.d) && n === 2 ? 1 : 1) : n > 12 ? 3 : 2);
  // pictures share the screen between them, so nobody has to scroll to find theirs
  const grid = h('div.grid' + (pad.opts.some(o => o.d) && Math.ceil(n / cols) <= 5 ? '.pics' : ''), { style: `grid-template-columns:repeat(${cols},minmax(0,1fr))` }, ...btns);
  const el = h('div.pad.pick', null, h('div.mid', null, pad.ask), grid);
  if (pad.pics) {
    for (const b of btns) b.style.fontSize = 'clamp(21px, 6vw, 32px)'; // for the first moment the name is all there is
    const late = [...grid.querySelectorAll('canvas')]; let on = false; for (const c of late) c.style.cssText = 'opacity:0;transition:opacity .2s';
    frames(el, () => { if (!on && ctx.now() >= pad.pics!) { on = true; for (const c of late) c.style.opacity = '1'; } });
  }
  return { el };
};

/** Flick or tap to throw. The flick picks the direction. */
export const toss: Make<ThrowPad> = (pad, ctx) => {
  const names = { rose: 'Rose', tomato: 'Tomato', cheer: 'Cheer', boo: 'Boo' } as const;
  let last = 0, told = -1e9;
  const el = h('div.pad.throw', null, h('div.mid', null, pad.ask));
  const note = h('div.small', null, pad.note ?? 'Flick up to throw');
  const row = h('div.ammo', null, ...pad.things.map(w => {
    const b = h('button.card', { html: SVG[w] + `<span>${names[w]}</span>` });
    let sx = 0, sy = 0, on = false;
    b.addEventListener('pointerdown', e => { e.preventDefault(); on = true; sx = e.clientX; sy = e.clientY; b.style.transform = 'scale(.94)'; try { b.setPointerCapture(e.pointerId); } catch { /* fine */ } });
    b.addEventListener('pointercancel', () => { on = false; b.style.transform = ''; });
    b.addEventListener('pointerup', e => {
      b.style.transform = ''; if (!on) return; on = false;
      const n = performance.now(); if (n - last < 210) return; last = n;
      const dx = e.clientX - sx, dy = sy - e.clientY, up = Math.max(0.35, Math.min(1, dy / 170));
      if (n - told >= (pad.gap ?? 0)) { told = n; ctx.send({ w, x: Math.max(-1, Math.min(1, dx / Math.max(60, Math.abs(dy) * 1.2))), y: up, t: ctx.now() }); }
      ctx.play('up'); ctx.buzz(18);
      const f = h('div.fly', { html: SVG[w], style: `left:${e.clientX - 55}px;top:${e.clientY - 55}px` }); el.append(f);
      f.animate([{ transform: 'none' }, { transform: `translate(${dx * 1.6}px, -90vh) rotate(${dx * 2 + 300}deg) scale(.4)` }], { duration: 460, easing: 'cubic-bezier(.2,.6,.6,1)' }).onfinish = () => f.remove();
    });
    return b;
  }));
  el.append(row, note);
  return { el, update(u) { if ('note' in u) note.textContent = String(u.note); if ('ask' in u) el.firstElementChild!.textContent = String(u.ask); } };
};

export const slide: Make<SlidePad> = (pad, ctx) => {
  let v = pad.v ?? 0.5, sentV = -1, last = 0;
  const fill = h('i'), knob = h('b'), rail = h('div.rail', null, fill, knob);
  const paint = () => { fill.style.height = v * 100 + '%'; knob.style.bottom = v * 100 + '%'; };
  const set = (e: PointerEvent) => { const r = rail.getBoundingClientRect(); v = Math.max(0, Math.min(1, (r.bottom - e.clientY) / r.height)); paint(); };
  const el = h('div.pad', { style: 'touch-action:none;gap:16px' }, h('div.mid', null, pad.ask), h('div.mid', null, pad.hi), rail, h('div.mid', null, pad.lo));
  el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } set(e); ctx.play('tick'); });
  el.addEventListener('pointermove', e => { if (e.buttons) set(e); });
  paint();
  frames(el, () => { const n = performance.now(); if (Math.abs(v - sentV) > 0.008 && n - last > 150) { last = n; sentV = v; ctx.send({ v, t: ctx.now() }); } });
  return { el, close() { if (v !== sentV) ctx.send({ v, t: ctx.now() }); } };
};

export const text: Make<TextPad> = (pad, ctx) => {
  const box = h<HTMLInputElement>('input.field', { type: 'text', maxLength: pad.max, placeholder: pad.hint ?? '', autocomplete: 'off', autocapitalize: 'sentences', enterKeyHint: 'send', style: 'font-size:26px' });
  let sent = false;
  const go = () => { const s = box.value.trim(); if (!s) { ctx.play('no'); return; } sent = true; box.blur(); scrollTo(0, 0); ctx.send({ s, done: 1 }); ctx.play('chime'); el.replaceChildren(h('div.big', null, 'Sent!'), h('div.mid', null, '“' + s + '”')); };
  box.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  const el = h('div.pad', { style: 'justify-content:flex-start;gap:12px' }, pad.d ? (() => { const c = still(pad.d, 420); c.style.cssText = 'max-width:86vw;max-height:36vh;object-fit:contain'; return c; })() : null, h('div.mid', null, pad.ask), box,
    pad.ideas?.length ? h('div.ideas', null, ...pad.ideas.map(s => press(h('button.card', null, s), () => { box.value = s; go(); }))) : null, press(h('button.btn.go', null, 'Send it'), go));
  let last = '';
  frames(el, () => { if (!sent && box.value !== last) { last = box.value; ctx.send({ s: last }); } });
  return { el, close() { box.blur(); scrollTo(0, 0); if (!sent && box.value.trim()) ctx.send({ s: box.value.trim(), done: 1 }); } };
};

/** Whoever plays with their own drawing may not know yet that there are characters. */
export const swapped = (ctx: PadCtx) => ((ctx.me.raw ?? ctx.me.d)?.n ? 'Be somebody else' : 'Pick a character');
export const wait: Make<WaitPad> = (pad, ctx) => {
  const mini = new Mini(ctx.me.d, ctx.me.c, 420);
  const hop = h('div.hop', null, mini.el);
  hop.addEventListener('pointerdown', e => { e.preventDefault(); mini.hop(); ctx.play('squeak'); ctx.buzz(10); if (pad.boop !== false) ctx.boop(); });
  const msg = h('div.big', null, pad.msg ?? ''), sub = h('div.mid', null, pad.sub ?? '');
  // the creature cannot jump in front of the words: it butts them with its head, and they come down again by themselves
  const words = h('div.words', null, pad.up ? h('div.arrow', { html: SVG.up }) : null, msg), el = h('div.pad.wait', null, words, hop, sub, pad.boop && ctx.swap ? press(h('button.link.swap', null, swapped(ctx)), () => ctx.swap!()) : null);
  let lift = 0, v = 0, was = 0, tilt = 0; const beside = matchMedia('(orientation: landscape) and (max-height: 560px)');
  if (!NEAR) frames(el, dt => { // on one phone, and on one that is held sideways, the words stand beside the creature, out of its reach
    if (beside.matches) { if (lift) words.style.transform = ''; lift = v = 0; return; }
    if (!dt) return; const push = Math.max(0, mini.over * mini.el.clientWidth - 4), up = (push - was) / dt; was = push; if (!push && !lift) return;
    v -= 2400 * dt; lift += v * dt;
    if (lift < push) { if (up > 300 && v < 40) { ctx.play('tick'); tilt = (Math.random() - 0.5) * 5; } v = Math.max(0, Math.min(700, up * 0.8)); lift = push; }
    if (lift <= 0) { lift = 0; v = v < -240 ? -v * 0.3 : 0; if (!v) tilt = 0; }
    lift = Math.min(lift, 120); words.style.transform = lift ? `translateY(${-lift.toFixed(1)}px) rotate(${(tilt * Math.min(1, lift / 40)).toFixed(2)}deg)` : '';
  });
  return { el, update(u) { if ('msg' in u) msg.textContent = String(u.msg ?? ''); if ('sub' in u) sub.textContent = String(u.sub ?? ''); } };
};
