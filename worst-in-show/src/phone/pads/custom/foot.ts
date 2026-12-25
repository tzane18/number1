import { h } from '../../dom';
import type { CustomPad } from '../../../shared/proto';
import type { Make } from '../types';

/** The carpets of The Giant's Foot, as fat bars. Everything can change while it is in use. */
interface FootPad extends CustomPad {
  /** colours */ cols: string[]; /** the one you are on */ lane: number;
  /** heads on each */ n: number[]; /** where the shadow lies */ sh: number[]; /** carpets that are gone or blocked */ off: number[];
  /** jellies: carpet, and the side to which the foot will slip */ je: [number, number][];
  /** the last seconds are running */ hot: boolean; /** flat as a letter */ flat: boolean; /** the dark: only one carpet has light, and that is where you want to be */ lit: number;
  /** the light has stopped running away */ fix?: boolean; /** the final sprint */ run: boolean; place: string; word: string;
}
const TOES = [[21, 9, 11, 14], [42, 7, 8, 11], [58, 9, 7.5, 10], [73, 13, 7, 9], [86, 19, 6, 8]];
const FOOT = `<svg viewBox="0 0 100 190" preserveAspectRatio="xMidYMid meet" style="position:absolute;left:4%;right:4%;top:3%;width:92%;height:94%"><g fill="#140a24">${TOES.map(([x, y, a, b]) => `<ellipse cx="${x}" cy="${y! + 8}" rx="${a}" ry="${b}"/>`).join('')}<path d="M8 40C22 24 74 26 92 46C99 74 82 96 82 130C82 172 70 184 44 184C18 184 24 146 20 116C16 88 2 62 8 40Z"/></g></svg>`;
const shoes = (c: string) => `<svg viewBox="0 0 120 60" style="width:100%;height:100%"><g stroke="#1d1a26" stroke-width="5" stroke-linejoin="round">${[4, 62].map(x => `<path fill="${c}" d="M${x} 42C${x} 12 ${x + 26} 6 ${x + 32} 20C${x + 48} 22 ${x + 53} 32 ${x + 52} 42Z"/><path fill="#fff" d="M${x} 42H${x + 52}V52H${x}Z"/>`).join('')}</g></svg>`;

const foot: Make<FootPad> = (pad, ctx) => {
  const s = { ...pad }, words = h('div.big', { style: 'height:1.1em;font-size:min(8.2vw,9vh,44px);white-space:nowrap;pointer-events:none;flex:none' }), row = h('div', { style: 'display:flex;gap:7px;width:100%;flex:1;min-height:0;margin-top:6px' });
  const el = h('div.pad', { style: 'touch-action:none;padding:4px calc(8px + var(--sr)) calc(8px + var(--sb)) calc(8px + var(--sl));transition:background .15s' }, words, row);
  const bars = s.cols.map((c, i) => {
    const shade = h('div', { html: FOOT, style: 'position:absolute;inset:0;opacity:0;transition:opacity .13s;pointer-events:none;background:rgba(20,10,36,.36)' }), num = h('div', { style: 'position:absolute;left:0;right:0;top:4%;font-weight:800;font-size:min(15vw,17vh,84px);line-height:1;color:#fff;-webkit-text-stroke:min(2.4vw,9px) #1d1a26;paint-order:stroke fill;pointer-events:none' }), mine = h('div', { html: shoes(ctx.me.c), style: 'position:absolute;left:4%;right:4%;bottom:5%;height:34%;transition:transform .12s;pointer-events:none' }), jelly = h('div', { style: 'position:absolute;left:0;right:0;top:44%;font-weight:800;font-size:min(11vw,12vh,60px);line-height:1;color:#ff5f86;-webkit-text-stroke:7px #fff;paint-order:stroke fill;pointer-events:none' });
    const b = h('div', { style: `position:relative;flex:1;min-width:0;border-radius:16px;overflow:hidden;background:repeating-linear-gradient(0deg,${c} 0 26px,color-mix(in srgb,${c} 84%,#000) 26px 34px);box-shadow:inset 0 0 0 5px rgba(255,255,255,.5);transition:opacity .2s,filter .15s` }, shade, jelly, num, mine);
    b.addEventListener('pointerdown', e => { e.preventDefault(); const t = ctx.now(); if (s.run) { ctx.send({ i: s.lane, t }); ctx.buzz(12); return; } if (s.off.includes(i)) { ctx.play('no'); return; } if (i !== s.lane) { ctx.play('down'); ctx.buzz(16); own = performance.now(); s.lane = i; paint(); } ctx.send({ i, t }); });
    row.append(b); return { b, shade, num, mine, jelly };
  });
  /** when this thumb chose last: news that was on its way then is old */ let own = -1e9, was = false;
  const paint = () => {
    const dark = s.lit >= 0, bad = dark ? s.lane !== s.lit : s.sh.includes(s.lane), slip = s.je.some(([l, d]) => s.sh.includes(l) && l + d === s.lane), saved = s.je.some(([l]) => l === s.lane) && s.sh.includes(s.lane);
    bars.forEach((q, i) => { const off = s.off.includes(i); q.b.style.opacity = off ? '0.16' : '1'; q.b.style.filter = dark && i !== s.lit ? 'brightness(.42)' : dark ? 'brightness(1.25)' : ''; q.b.style.boxShadow = i === s.lane ? 'inset 0 0 0 9px #fff' : dark && i === s.lit ? 'inset 0 0 0 9px #ffe27a' : 'inset 0 0 0 5px rgba(255,255,255,.35)'; q.shade.style.opacity = !off && s.sh.includes(i) && !dark ? '.86' : '0'; q.num.textContent = off || s.run ? '' : String(s.n[i] ?? 0); q.mine.style.visibility = i === s.lane && !off ? 'visible' : 'hidden'; q.mine.style.transform = s.flat ? 'scaleY(.28) translateY(110%)' : ''; const j = s.je.find(([l]) => l === i); q.jelly.textContent = j && !off ? (j[1] > 0 ? 'jelly \u25b6' : '\u25c0 jelly') : ''; q.jelly.style.fontSize = 'min(6.4vw,8vh,32px)'; });
    words.textContent = s.word || (s.run ? (s.flat ? 'PEEL! TAP TAP!' : 'RUN! TAP TAP!') : dark ? (bad ? (s.fix ? 'NOW! JUMP!' : 'INTO THE LIGHT!') : s.fix ? 'STAY!' : (s.n[s.lit] ?? 0) > 1 ? 'TOO MANY HERE!' : 'YOUR LIGHT! STAY!') : slip ? 'IT SLIPS TO YOU!' : bad && !saved ? (s.flat ? 'FLAT! SLIDE AWAY!' : 'SHADOW! MOVE!') : s.flat ? 'You are a pancake' : `Safe! ${s.place}`);
    const red = !s.run && !s.word && ((bad && !saved) || slip); el.style.background = red ? '#d8232f' : dark && !s.run ? '#1b1838' : ''; el.style.color = red || (dark && !s.run) ? '#fff' : ''; if (red && !was) { ctx.buzz(dark ? 20 : [30, 30, 30]); } was = red;
  };
  paint();
  return { el, update(u) { const mine = performance.now() - own < 420 && !u.push; for (const k of Object.keys(u)) if (!(k === 'lane' && mine)) (s as Record<string, unknown>)[k] = u[k]; paint(); } };
};
export default foot;
