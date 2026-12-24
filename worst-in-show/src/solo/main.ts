import '../shared/old';
import './style.css';
import { Room, type Port, type RoomState } from '../server/room';
import type { Near } from '../shared/near';
import type { Role } from '../shared/wire';

/**
 * The whole show on one phone. The TV page sits on top and the phone page underneath, both exactly as they are in the
 * big game, and between them runs the same relay as on the server, only that here it lives inside this page.
 * So nothing is sent anywhere: no waiting for the internet in the middle of a jump, and no daily allowance.
 */
const by = (id: string) => document.getElementById(id)!;
const phone = by('phone'), top = by('top'), bottom = by('bottom'), cover = by('cover'), go = by('go') as HTMLButtonElement, who = by('who'), hint = by('hint');

// ---------------------------------------------------------------- what is still here from last time
/** as long as the server remembers a room */
const KEEP = 14 * 24 * 60 * 60 * 1000, KEY = 'wis.solo';
const old = (() => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null') as RoomState | null; return s && s.hostKey && s.slots && Date.now() - s.touched < KEEP ? s : null; } catch { return null; } })();
const last = (() => { try { const s = JSON.parse(old?.save || 'null') as { at: number; players: { name: string; bot: boolean }[] } | null, me = s?.players.find(p => !p.bot); return s && me?.name ? { name: me.name, on: s.at > 0 } : null; } catch { return null; } })();
const room = new Room(old ?? { ...Room.blank('SOLO'), hostKey: 'solo', touched: Date.now() }, { save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window, or full */ } } });

// ---------------------------------------------------------------- the line between the two halves
/** Like the real thing, nothing arrives while the sender is still talking, and everything arrives in order. */
const post: (() => void)[] = [], bell = new MessageChannel();
bell.port1.onmessage = () => { const f = post.shift(); try { f?.(); } catch (e) { console.error(e); } };
const later = (f: () => void) => { post.push(f); bell.port2.postMessage(0); };

function line(url: string): WebSocket {
  const q = new URL(url).searchParams;
  const s = {
    readyState: 0, onopen: null as ((e: unknown) => void) | null, onmessage: null as ((e: { data: string }) => void) | null, onclose: null as ((e: { code: number }) => void) | null, onerror: null,
    send(text: string) { later(() => { if (s.readyState === 1) room.message(port, text); }); },
    close() { if (s.readyState > 1) return; s.readyState = 3; later(() => room.leave(port)); },
  };
  const port: Port = {
    meta: { role: 'phone', slot: -1, pid: '' },
    send(text) { later(() => { if (s.readyState === 1) s.onmessage?.({ data: text }); }); },
    close(code) { later(() => { if (s.readyState > 1) return; s.readyState = 3; s.onclose?.({ code }); }); },
  };
  later(() => { if (s.readyState) return; s.readyState = 1; s.onopen?.({}); room.join(port, { role: (q.get('role') === 'stage' ? 'stage' : 'phone') as Role, key: q.get('key') || '', pid: q.get('pid') || '' }); });
  return s as unknown as WebSocket;
}

// ---------------------------------------------------------------- who gets how much of the screen
let full = true;
/**
 * Upright, the stage is a little squarer than a television, which makes everything written on it a third bigger, and the buttons get the rest.
 * Sideways they share the width. While somebody types or draws, the buttons have it all: there is nothing to see on the stage then.
 */
function size() {
  const v = window.visualViewport, W = innerWidth, H = Math.round(v ? Math.min(innerHeight, v.height * v.scale) : innerHeight), css = getComputedStyle(document.documentElement), inset = (s: string) => parseFloat(css.getPropertyValue('--' + s)) || 0;
  phone.style.height = H + 'px'; phone.style.transform = v && v.offsetTop > 1 ? `translateY(${v.offsetTop}px)` : '';
  const t = inset('t'), r = inset('r'), b = inset('b'), l = inset('l'), w = W - l - r, h = H - t - (v && innerHeight - v.height * v.scale > 120 ? 0 : b), wide = w > h * 1.05;
  const put = (el: HTMLElement, x: number, y: number, ww: number, hh: number) => { el.style.cssText = `left:${Math.round(x)}px;top:${Math.round(y)}px;width:${Math.round(ww)}px;height:${Math.round(hh)}px`; };
  document.documentElement.classList.toggle('beside', wide);
  let pad: [number, number, number, number];
  if (wide) { const pw = Math.max(290, Math.min(w * 0.36, 460)), sw = w - pw, sh = Math.min(h, sw * 0.75); put(top, l, t + (h - sh) / 2, sw, sh); pad = [l + sw, t, pw, h]; }
  else { const sh = Math.min(w * 0.75, Math.max(w * 0.5625, h * 0.44)); put(top, l, t, w, sh); pad = [l, t + sh, w, h - sh]; }
  if (full) pad = [l, t, w, h];
  put(bottom, ...pad); bottom.classList.toggle('full', full); near.covered = full;
  buttons.contentDocument?.documentElement?.classList.toggle('beside', wide); // the element is missing for a moment while the page is still arriving
}

// ---------------------------------------------------------------- the two halves
let show: { unlock(): void; begin(): void } | null = null, pressed = false;
const near: Near = {
  line, covered: true,
  // it may come back a second time, when the phone took its graphics away and the stage had to start again
  enter(s) { show = s; if (pressed) s.begin(); else ready(); },
  broken() { clearTimeout(slow); go.hidden = true; who.textContent = 'This browser cannot draw the show.'; hint.textContent = 'Try Chrome or Safari, or another phone.'; },
  full(on) { if (on === full) return; full = on; size(); },
  touched() { show?.unlock(); },
};
(window as unknown as { wisNear: Near }).wisNear = near;
const frame = (box: HTMLElement, title: string, src: string) => { const f = document.createElement('iframe'); f.title = title; f.allow = 'autoplay; screen-wake-lock; fullscreen'; f.src = src; box.append(f); return f; };
/** the tests ask for one event, a certain seed and so on, just like on the TV page */
const extra = location.search.length > 1 ? '&' + location.search.slice(1) : '';
const buttons = frame(bottom, 'Your buttons', '/?solo'), stage = frame(top, 'The show', '/tv?solo' + extra);
buttons.addEventListener('load', size); stage.addEventListener('load', size);
for (const e of ['resize', 'orientationchange']) addEventListener(e, size);
window.visualViewport?.addEventListener('resize', size); window.visualViewport?.addEventListener('scroll', size);
size();

// ---------------------------------------------------------------- the cover
/** the button works when the stage behind it does: a press that comes too early could not wake the sound */
const welcome = go.textContent!; go.textContent = 'One moment…'; go.disabled = true;
function ready() { clearTimeout(slow); go.textContent = !last ? welcome : last.on ? 'Carry on!' : 'Back again!'; go.disabled = false; }
const slow = window.setTimeout(() => { hint.textContent = 'Still unpacking the stage. If nothing happens, this phone may be too old: iPhones need iOS 15.4, others a Chrome from 2022.'; }, 15000);
if (last) {
  who.textContent = last.on ? `Your show is still waiting for you, ${last.name}.` : `The judges remember you, ${last.name}.`;
  const fresh = document.createElement('button'); fresh.className = 'plain'; fresh.type = 'button'; fresh.textContent = 'Start again from nothing'; fresh.onclick = () => { try { localStorage.removeItem(KEY); } catch { /* private window */ } location.reload(); }; hint.after(fresh);
}
go.addEventListener('click', () => {
  if (pressed) return; pressed = true;
  // inside this very press, or the phone stays silent
  show?.unlock(); show?.begin();
  cover.classList.add('up'); setTimeout(() => cover.remove(), 600);
  // a stray back swipe should not throw anyone out of the game
  history.pushState({ in: 1 }, ''); addEventListener('popstate', () => { history.pushState({ in: 1 }, ''); });
});
for (const e of ['gesturestart', 'contextmenu', 'dblclick', 'dragstart']) document.addEventListener(e, x => x.preventDefault());
