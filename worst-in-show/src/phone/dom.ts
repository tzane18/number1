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
  el.addEventListener('pointerdown', e => { el.classList.add('dn'); try { el.setPointerCapture(e.pointerId); } catch { /* fine */ } });
  const up = () => el.classList.remove('dn');
  el.addEventListener('pointerup', e => {
    up();
    if ((el as HTMLButtonElement).disabled) return;
    const r = el.getBoundingClientRect();
    if (e.clientX > r.left - 30 && e.clientX < r.right + 30 && e.clientY > r.top - 30 && e.clientY < r.bottom + 30) { tapped = performance.now(); fn(e); }
  });
  el.addEventListener('pointercancel', up);
  return el;
}

export const SVG = {
  undo: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6 5 13l7 7"/><path d="M6 13h13a7 7 0 0 1 0 14h-6"/></svg>',
  bin: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9h22M12 9V5h8v4M8 9l2 18h12l2-18M14 14v8M18 14v8"/></svg>',
  eyes: '<svg viewBox="0 0 40 32"><g fill="#fff" stroke="#1d1a26" stroke-width="2.4"><circle cx="11" cy="16" r="9"/><circle cx="29" cy="16" r="9"/></g><circle cx="13" cy="19" r="4.4" fill="#1d1a26"/><circle cx="31" cy="13" r="4.4" fill="#1d1a26"/></svg>',
  fat: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="11" fill="currentColor"/></svg>',
  slim: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="5" fill="currentColor"/></svg>',
  up: '<svg viewBox="0 0 100 110" fill="none" stroke="currentColor" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"><path d="M50 98C48 70 53 44 50 14M17 45 50 12l33 35"/></svg>',
  rose: '<svg viewBox="0 0 100 110"><path d="M50 60C52 80 48 95 50 108" stroke="#23994a" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M50 86c14-14 24-10 27-8-6 12-16 14-27 8Z" fill="#2fb55c" stroke="#1d1a26" stroke-width="3"/><path d="M50 64C26 64 16 46 20 26c8 2 12 4 14 6 2-10 8-18 16-24 8 6 14 14 16 24 2-2 6-4 14-6 4 20-6 38-30 38Z" fill="#e5342b" stroke="#1d1a26" stroke-width="4" stroke-linejoin="round"/><path d="M38 36c0 12 6 18 12 18s12-6 12-18M50 20c-6 8-6 18 0 26 6-8 6-18 0-26Z" fill="none" stroke="#1d1a26" stroke-width="3" stroke-linecap="round"/></svg>',
  tomato: '<svg viewBox="0 0 100 100"><path d="M50 26c30-14 46 6 44 30S74 94 50 94 8 80 6 56s14-44 44-30Z" fill="#ff4a34" stroke="#1d1a26" stroke-width="4"/><path d="M50 28c-10-4-18-2-24 4 8 2 12 6 14 12 4-6 8-8 12-8s8 4 10 10c4-6 8-8 16-10-8-8-16-12-28-8Zm0 0c0-8 2-14 8-20" fill="#2fb55c" stroke="#1d1a26" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><path d="M20 58c0 10 6 20 14 24" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/></svg>',
  cheer: '<svg viewBox="0 0 100 100"><path d="M8 44l22-6 40-24v62L30 58 8 54Z" fill="#ffc61a" stroke="#1d1a26" stroke-width="4" stroke-linejoin="round"/><path d="M28 58l8 28h12l-8-24" fill="#fff" stroke="#1d1a26" stroke-width="4" stroke-linejoin="round"/><path d="M80 30l12-8M82 46h14M80 62l12 8" stroke="#1d1a26" stroke-width="5" stroke-linecap="round"/></svg>',
  boo: '<svg viewBox="0 0 100 100"><path d="M34 92V52l-14-8c-6-4-2-14 6-12l22 6V16c0-10 14-10 14 0v52l6 24Z" transform="rotate(180 50 50)" fill="#ffd9b0" stroke="#1d1a26" stroke-width="4" stroke-linejoin="round"/></svg>',
};
