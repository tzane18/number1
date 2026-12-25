import { haul, type ParcelPad } from '../../../stage/rounds/_parcel';
import type { Doodle } from '../../../shared/doodle';
import { inkOn } from '../../../shared/proto';
import { h } from '../../dom';
import { still } from '../../mini';
import { frames, type Make } from '../types';

const CSS = `
.parcel{touch-action:none}
.parcel .box{position:relative;flex:none;width:min(46vw,24vh);aspect-ratio:1.3;margin:6px 0 2px;border-radius:12px;background:#d2a066;border:5px solid #1d1a26;display:grid;place-items:center;color:#1d1a26;box-shadow:0 8px 0 rgba(0,0,0,.28)}
.parcel .box::before,.parcel .box::after{content:'';position:absolute;background:#e5342b}
.parcel .box::before{left:0;right:0;top:43%;height:14%}.parcel .box::after{top:0;bottom:0;left:44%;width:12%}
.parcel .box.gold{background:#ffc61a}
.parcel .box b{position:relative;z-index:1;background:#fffdf6;border:4px solid #1d1a26;border-radius:10px;padding:2px 12px 5px;font-size:clamp(28px,9vw,54px);line-height:1;font-weight:800;font-variant-numeric:tabular-nums}
.parcel .names{flex:1 1 0;min-height:0;display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:minmax(0,1fr);gap:12px;width:100%;max-width:640px;margin-top:10px}
.parcel .names.few{grid-template-columns:1fr}
.parcel .opt{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:0;min-width:0;overflow:hidden;padding:8px;font-size:clamp(22px,7vw,42px);line-height:1;font-weight:800;border:5px solid rgba(0,0,0,.25);transition:transform .06s}
.parcel .opt canvas{flex:0 1 auto;min-height:0;max-width:78%;max-height:62%;object-fit:contain;pointer-events:none;background:#fffdf6;border-radius:16px;padding:4px;margin-bottom:6px}
.parcel .opt.dn{transform:scale(.93)}
@media (max-height:450px){.near .parcel .opt{flex-direction:row;gap:6px;padding:4px 6px;font-size:clamp(16px,4.7vw,26px)}.near .parcel .opt canvas{margin:0;max-height:100%;max-width:34%}}
.parcel .names.gone .opt:not(.dn){opacity:.25}
.parcel .knob b{display:block}
.parcel .mine{display:none;margin:0 auto 4px;height:min(26vw,18vh);pointer-events:none}.parcel .mine canvas{height:100%;max-width:min(46vw,32vh);object-fit:contain}.parcel.idle .mine{display:block}.parcel.idle .knob{transition:transform .06s,box-shadow .06s}.parcel.idle .knob b{font-size:clamp(32px,10.5vw,68px)}
.parcel.dim .knob b,.parcel.dim .knob small{color:#d6d3da}
.parcel.live .knob{animation:parcelgo .34s infinite alternate ease-in-out}@keyframes parcelgo{to{transform:scale(1.05) rotate(1.4deg)}}
`;

/** a colour with a lot of paper in it */
const soft = (hex: string) => { const n = parseInt(hex.slice(1), 16); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v * 0.34 + [255, 253, 246][i]! * 0.66).toString(16).padStart(2, '0')).join(''); };

/**
 * One pad for the whole event. Without a parcel it is one enormous GRAB button; with one it is a ticking box and four people to throw it at.
 * It changes by itself under the thumb, so for a third of a second after each change it ignores taps meant for the screen before.
 */
const parcel: Make = (raw, ctx) => {
  const pad = raw as unknown as ParcelPad;
  if (!document.getElementById('parcel-css')) document.head.append(h('style', { id: 'parcel-css' }, CSS));
  const el = h('div.pad.press.parcel');
  // grabbing
  const label = h('b', null, ''), sub = h('small', null, ''), lvl = h('div.lvl'), pet = still(ctx.me.d, 220), rest = soft(ctx.me.c);
  const knob = h('div.knob', null, lvl, h('div', { style: 'position:relative' }, h('div.mine', null, pet), label, sub)), purse = h('div.mid.note', null, '');
  // holding
  const sum = h('b', null, '+0'), box = h('div.box', null, sum), ask = h('div.mid', null, ''), names = h('div.names');
  let mode = '', shown = '', since = 0, thrown = -1, thrownAt = 0, hue = '', text = '', small = '';
  const say = (l: HTMLElement, s: string) => { if (l.textContent !== s) l.textContent = s; };
  const paint = (c: string) => { if (c !== hue) { hue = c; knob.style.setProperty('--k', c); knob.style.setProperty('--kon', inkOn(c)); } };

  const build = () => {
    const now = performance.now();
    if (pad.mode !== mode) {
      mode = pad.mode; since = now; shown = '';
      el.className = 'pad parcel ' + (mode === 'hold' ? 'pick' : 'press');
      el.replaceChildren(...(mode === 'hold' ? [ask, box, names] : [knob, purse]));
    }
    if (mode !== 'hold' || !pad.box) return;
    const key = pad.box.id + ':' + pad.to.join();
    if (key === shown) return; if (shown) since = now; shown = key; thrown = -1;
    names.classList.remove('gone'); names.classList.toggle('few', pad.to.length < 3); box.classList.toggle('gold', pad.box.mult > 1);
    names.replaceChildren(...pad.to.map(s => {
      const w = pad.who[s], b = h('button.card.opt', { style: w ? `background:${w.c};color:${inkOn(w.c)}` : '' }, w?.d ? still(w.d as Doodle, 220) : null, h('span', null, w?.n ?? '?'));
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!pad.box || performance.now() - since < 300) return;
        if (thrown === pad.box.id && performance.now() - thrownAt < 900) return;
        thrown = pad.box.id; thrownAt = performance.now(); b.classList.add('dn'); names.classList.add('gone');
        ctx.send({ to: s, b: pad.box.id, t: ctx.now() }); ctx.play('up'); ctx.buzz(25);
      });
      return b;
    }));
  };

  el.addEventListener('pointerdown', e => {
    if (mode === 'hold') return; e.preventDefault(); el.classList.add('dn');
    if (performance.now() - since < 250) return;
    const ready = mode === 'grab' && ctx.now() >= pad.cool && !!pad.from;
    ctx.send(mode === 'sky' ? { f: 1, t: ctx.now() } : { g: ready ? pad.from!.s : -1, t: ctx.now() });
    if (el.classList.contains('idle')) pet.animate([{ transform: 'none' }, { transform: 'translateY(-34%) rotate(7deg)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
    ctx.play(ready ? 'down' : 'squeak'); ctx.buzz(ready ? 30 : 8);
  });
  for (const k of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(k, () => el.classList.remove('dn'));

  let tick = 0;
  const face = (dt: number) => {
    const now = ctx.now();
    if (mode === 'hold' && pad.box) {
      const b = pad.box, t = Math.min(30, Math.max(0, (now - b.at) / 1000)), sw = Math.min(1, b.s0 + b.s1 * t);
      say(sum, '+' + haul(t, b.mult)); say(ask, names.classList.contains('gone') ? 'Off it goes!' : b.n > 1 ? `You have ${b.n}! Pass one!` : 'Pass it to...');
      if (names.classList.contains('gone') && performance.now() - thrownAt > 900) { names.classList.remove('gone'); for (const o of names.children) o.classList.remove('dn'); }
      const j = 1 + sw * 7; box.style.transform = `translate(${Math.sin(now / 21) * j * 0.7}px,${Math.cos(now / 17) * j * 0.5}px) rotate(${Math.sin(now / 43) * j * 0.5}deg) scale(${0.82 + sw * 0.24})`;
      box.style.backgroundColor = sw > 0.5 ? `color-mix(in srgb, #e5342b ${Math.round((sw - 0.5) * 150)}%, ${b.mult > 1 ? '#ffc61a' : '#d2a066'})` : '';
      tick -= dt; if (tick <= 0) { tick = 0.75 - sw * 0.6; ctx.play('tick'); ctx.buzz(8 + Math.round(sw * 26)); }
      return;
    }
    const cool = pad.cool - now; let c = '#1d1a26', live = false, idle = false; small = '';
    if (mode === 'sky') { text = 'BOOM!'; small = pad.lost > 0 ? `You lost ${pad.lost}. Tap to flap!` : 'Tap to flap!'; }
    else if (cool > 0) { text = 'Oof!'; small = 'Getting up'; }
    else if (pad.from) { text = 'GRAB IT!'; small = `from ${pad.from.n}`; c = pad.from.c; live = true; }
    else { text = 'Wait for it'; small = 'Tap to hop. Get ready!'; c = rest; idle = true; }
    say(label, text); say(sub, small); say(purse, `${pad.pocket} coins in your pocket`); paint(c);
    lvl.style.height = mode === 'grab' && cool > 0 ? Math.max(0, 100 - cool / 30) + '%' : '0';
    if (live !== el.classList.contains('live')) { el.classList.toggle('live', live); if (live) ctx.buzz(20); }
    el.classList.toggle('idle', idle); el.classList.toggle('dim', !live && !idle && mode === 'grab');
  };
  frames(el, face); build(); face(0);
  return { el, update(u) { Object.assign(pad, u.who ? { ...u, who: { ...pad.who, ...(u.who as object) } } : u); build(); face(0); } };
};
export default parcel;
