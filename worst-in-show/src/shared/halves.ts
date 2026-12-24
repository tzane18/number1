/** The show above and the buttons below, on one screen: src/solo for one person, src/phones for several. */
export interface Halves {
  /** measure again, because something has changed */ size(): void;
  /** the buttons get the whole screen, or give the upper half back */ full(on: boolean): void;
  /** this phone cannot draw the show, so there is nothing to share the screen with */ alone(): void;
  readonly covered: boolean;
}

/**
 * Upright, the stage is a little squarer than a television, which makes everything written on it a third bigger, and the buttons get the rest.
 * Sideways they share the width. While somebody types or draws, the buttons have it all: there is nothing to see on the stage then.
 */
export function halves(phone: HTMLElement, top: HTMLElement, bottom: HTMLElement, after: (wide: boolean, full: boolean) => void): Halves {
  let wants = true, single = false;
  const put = (el: HTMLElement, x: number, y: number, w: number, h: number) => { el.style.cssText = `left:${Math.round(x)}px;top:${Math.round(y)}px;width:${Math.round(w)}px;height:${Math.round(h)}px`; };
  function size() {
    const v = window.visualViewport, W = innerWidth, H = Math.round(v ? Math.min(innerHeight, v.height * v.scale) : innerHeight), css = getComputedStyle(document.documentElement), inset = (s: string) => parseFloat(css.getPropertyValue('--' + s)) || 0;
    phone.style.height = H + 'px'; phone.style.transform = v && v.offsetTop > 1 ? `translateY(${v.offsetTop}px)` : '';
    const t = inset('t'), r = inset('r'), b = inset('b'), l = inset('l'), w = W - l - r, h = H - t - (v && innerHeight - v.height * v.scale > 120 ? 0 : b), wide = w > h * 1.05, full = wants || single;
    document.documentElement.classList.toggle('beside', wide);
    let pad: [number, number, number, number];
    if (wide) { const pw = Math.max(290, Math.min(w * 0.36, 460)), sw = w - pw, sh = Math.min(h, sw * 0.75); put(top, l, t + (h - sh) / 2, sw, sh); pad = [l + sw, t, pw, h]; }
    else { const sh = Math.min(w * 0.75, Math.max(w * 0.5625, h * 0.44)); put(top, l, t, w, sh); pad = [l, t + sh, w, h - sh]; }
    if (full) pad = [l, t, w, h];
    put(bottom, ...pad); bottom.classList.toggle('full', full); after(wide, full);
  }
  for (const e of ['resize', 'orientationchange']) addEventListener(e, size);
  window.visualViewport?.addEventListener('resize', size); window.visualViewport?.addEventListener('scroll', size);
  return { size, full(on) { if (on === wants) return; wants = on; size(); }, alone() { single = true; size(); }, get covered() { return wants || single; } };
}
