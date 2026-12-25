/**
 * Every family has a ten year old tablet in a drawer. These few stand-ins let the page run on it (iPhones and iPads from iOS 12,
 * Android phones from about 2018). Nothing happens here on a phone that can already do all of this. Import it first.
 */
type Any = Record<string, unknown>;
const w = window as unknown as Any, E = Element.prototype as unknown as Any, C = CanvasRenderingContext2D.prototype as unknown as Any;

w['AudioContext'] ??= w['webkitAudioContext'];
w['queueMicrotask'] ??= (f: () => void) => { void Promise.resolve().then(f); };

E['replaceChildren'] ??= function (this: Element, ...kids: (Node | string)[]) { while (this.lastChild) this.removeChild(this.lastChild); this.append(...kids); };
// no moving pictures, but whatever waits for the end of one still gets its turn
E['animate'] ??= function (_: unknown, o: number | { duration?: number; iterations?: number }) {
  const a: { onfinish: null | (() => void); cancel(): void } = { onfinish: null, cancel() { this.onfinish = null; } };
  setTimeout(() => a.onfinish?.(), typeof o === 'number' ? o : (o?.duration ?? 0) * (o?.iterations ?? 1)); return a;
};
C['roundRect'] ??= function (this: CanvasRenderingContext2D, x: number, y: number, wd: number, ht: number, r: number | number[] = 0) {
  const q = Math.min(Math.max(0, typeof r === 'number' ? r : r[0] ?? 0), Math.abs(wd) / 2, Math.abs(ht) / 2);
  this.moveTo(x + q, y); this.arcTo(x + wd, y, x + wd, y + ht, q); this.arcTo(x + wd, y + ht, x, y + ht, q); this.arcTo(x, y + ht, x, y, q); this.arcTo(x, y, x + wd, y, q); this.closePath();
};

// Before iOS 13 a finger is only ever a touch. Turn it into the pointer events everything else listens to.
if (!w['PointerEvent']) {
  const say = (name: string, e: TouchEvent) => {
    for (const t of Array.from(e.changedTouches)) {
      const p = new MouseEvent(name, { bubbles: true, cancelable: true, clientX: t.clientX, clientY: t.clientY, button: 0, buttons: name === 'pointerup' ? 0 : 1 });
      Object.defineProperties(p, { pointerId: { value: t.identifier + 2 }, pointerType: { value: 'touch' }, isPrimary: { value: e.touches.length < 2 }, pressure: { value: 0.5 } });
      t.target.dispatchEvent(p);
    }
  };
  // on newer phones a scroll cancels the touch. Here the list would press whatever ends up under the finger
  let rolled = false; addEventListener('scroll', () => { rolled = true; }, true); addEventListener('touchstart', e => { if (e.touches.length === 1) rolled = false; }, { capture: true, passive: true });
  for (const [a, b] of [['touchstart', 'pointerdown'], ['touchmove', 'pointermove'], ['touchend', 'pointerup'], ['touchcancel', 'pointercancel']] as const) addEventListener(a, e => say(b === 'pointerup' && rolled ? 'pointercancel' : b, e), { capture: true, passive: true });
  // a touch belongs to whatever it started on, which is all that capturing is for
  E['setPointerCapture'] ??= () => {}; E['releasePointerCapture'] ??= () => {}; E['hasPointerCapture'] ??= () => true;
}

// The space between things in a row, for browsers that only know it in grids.
{
  const d = document.createElement('div'); d.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden'; d.append(document.createElement('i'), document.createElement('i'));
  document.documentElement.append(d); if (d.scrollHeight !== 1 && d.offsetHeight !== 1) document.documentElement.classList.add('nogap'); d.remove();
}
export {};
