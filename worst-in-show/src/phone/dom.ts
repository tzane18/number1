import { ROSE, TOMATO } from '../shared/art';
/** The smallest possible DOM helper. h('div.card', {onclick}, child, 'text') */
type Kid = Node | string | number | null | undefined | false;
export function h<T extends HTMLElement = HTMLElement>(sel: string, props?: Record<string, unknown> | null, ...kids: Kid[]): T {
  const [tag, ...cls] = sel.split('.');
  const el = document.createElement(tag || 'div') as T;
  if (cls.length) el.className = cls.join(' ');
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    if (k === 'style') el.style.cssText = String(v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'html') el.innerHTML = String(v);
    else if (k in el) (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, String(v));
  }
  for (const c of kids) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

// A tap is followed by a late "click" on whatever is under the finger by then, which may be something this very tap has just opened.
let tapped = -1e9;
addEventListener('click', e => { if (performance.now() - tapped > 450) return; tapped = -1e9; e.stopImmediatePropagation(); e.preventDefault(); }, true);

/** Fire on touch down like a real button, but survive a slide off. */
export function press(el: HTMLElement, fn: (e: PointerEvent) => void): HTMLElement {
  /** the finger that went down here. One that only comes up here has pressed something else, which is gone by now */ let id: number | null = null;
  el.addEventListener('pointerdown', e => { id = e.pointerId; el.classList.add('dn'); try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } });
  const up = () => el.classList.remove('dn');
  el.addEventListener('pointerup', e => {
    const mine = e.pointerId === id; id = null; up();
    if (!mine || (el as HTMLButtonElement).disabled) return;
    const r = el.getBoundingClientRect();
    if (e.clientX > r.left - 30 && e.clientX < r.right + 30 && e.clientY > r.top - 30 && e.clientY < r.bottom + 30) { tapped = performance.now(); fn(e); }
  });
  el.addEventListener('pointercancel', up);
  return el;
}

export const SVG = {
  dice: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"><rect x="4" y="4" width="24" height="24" rx="6"/><g fill="currentColor" stroke="none"><circle cx="10.5" cy="10.5" r="2.4"/><circle cx="21.5" cy="10.5" r="2.4"/><circle cx="16" cy="16" r="2.4"/><circle cx="10.5" cy="21.5" r="2.4"/><circle cx="21.5" cy="21.5" r="2.4"/></g></svg>',
  loud: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8h5l8 6V6l-8 6Z" fill="currentColor"/><path d="M21 12q3 4 0 8M25 8q6 8 0 16"/></svg>',
  quiet: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8h5l8 6V6l-8 6Z" fill="currentColor"/><path d="M22 12l7 8M29 12l-7 8"/></svg>',
  undo: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6 5 13l7 7"/><path d="M6 13h13a7 7 0 0 1 0 14h-6"/></svg>',
  bin: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9h22M12 9V5h8v4M8 9l2 18h12l2-18M14 14v8M18 14v8"/></svg>',
  eyes: '<svg viewBox="0 0 40 32"><g fill="#fff" stroke="#1d1a26" stroke-width="2.4"><circle cx="11" cy="16" r="9"/><circle cx="29" cy="16" r="9"/></g><circle cx="13" cy="19" r="4.4" fill="#1d1a26"/><circle cx="31" cy="13" r="4.4" fill="#1d1a26"/></svg>',
  fat: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="11" fill="currentColor"/></svg>',
  slim: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="5" fill="currentColor"/></svg>',
  up: '<svg viewBox="0 0 100 110" fill="none" stroke="currentColor" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"><path d="M50 98C48 70 53 44 50 14M17 45 50 12l33 35"/></svg>',
  rose: ROSE,
  tomato: TOMATO,
  cheer: '<svg viewBox="0 0 100 100"><path d="M8 44l22-6 40-24v62L30 58 8 54Z" fill="#ffc61a" stroke="#1d1a26" stroke-width="4" stroke-linejoin="round"/><path d="M28 58l8 28h12l-8-24" fill="#fff" stroke="#1d1a26" stroke-width="4" stroke-linejoin="round"/><path d="M80 30l12-8M82 46h14M80 62l12 8" stroke="#1d1a26" stroke-width="5" stroke-linecap="round"/></svg>',
  boo: '<svg viewBox="0 0 100 100"><path d="M34 92V52l-14-8c-6-4-2-14 6-12l22 6V16c0-10 14-10 14 0v52l6 24Z" transform="rotate(180 50 50)" fill="#ffd9b0" stroke="#1d1a26" stroke-width="4" stroke-linejoin="round"/></svg>',
};
