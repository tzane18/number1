import '../shared/old';
import '../solo/style.css';
import './style.css';
import { halves } from '../shared/halves';
import type { Mirror, Near, Pass } from '../shared/near';
import { qrSvg } from '../shared/qr';
import { cleanCode, type PhoneWelcome } from '../shared/wire';

/**
 * Several people play without a television: every phone has the show in its upper half and its buttons underneath. Whoever opens
 * this page without a code runs the show, like the TV in the big game, and sends the others a link. No picture travels to them:
 * they hear what happens and work out the very same show by themselves (src/stage/tape.ts).
 */
const by = (id: string) => document.getElementById(id)!;
const phone = by('phone'), top = by('top'), bottom = by('bottom'), cover = by('cover'), go = by('go') as HTMLButtonElement, far = by('far') as HTMLButtonElement, who = by('who'), hint = by('hint'), more = by('more');
const recall = (k: string) => { try { return localStorage.getItem(k); } catch { return null; /* private window */ } }, keep = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private window */ } };

// ---------------------------------------------------------------- whose show is it?
/** The address with the letters is the one people send each other, and it stays the same for whoever runs the show: that phone knows its own room. */
const asked = cleanCode(/^\?([a-z]{4})(?=&|$)/i.exec(location.search)?.[1] ?? ''), rest = location.search.replace(/^\?[a-z]{4}(?=&|$)/i, '').replace(/^[?&]/, '');
const mine = (() => { try { return (JSON.parse(recall('wis.phones') || 'null') as { code?: string } | null)?.code ?? ''; } catch { return ''; } })();
const state = history.state as { lead?: string; heir?: 1 } | null, lead = !asked || asked === mine || state?.lead === asked;
/** this phone has only just taken the show over from one that is gone */ const heir = lead && !!state?.heir;
/** the page starts again as somebody else */ const again = (code: string, as: typeof state) => { history.replaceState(as, '', '/phones?' + code + (rest ? '&' + rest : '') + location.hash); location.reload(); };

// ---------------------------------------------------------------- the line of the buttons, which also brings the news for the picture
let wire: WebSocket | null = null, mirror: Mirror | null = null, seat = 0;
/** with this a guest can run the show, if the phone that does it now should disappear for good */ let pass: Pass | null = null;
try { const p = JSON.parse(recall('wis.pass') || 'null') as Pass | null; if (p?.code === asked) pass = p; } catch { /* unreadable */ }
/** the buttons look after their own line, and this makes them do it at once (Link.nudge) */ const nudge = () => { buttons?.contentWindow?.dispatchEvent(new Event('online')); };
let opened = 0, tag = '';
function line(url: string): WebSocket {
  const ws = new WebSocket(url); tag = /role=phone.*[?&]pid=([a-z0-9]+)/.exec(url)?.[1] ?? tag;
  // on the phone that leads, the show notices first when the line is dead, and then the one of the buttons most likely is too
  if (lead) { if (url.includes('role=stage')) ws.addEventListener('open', () => { if (opened++) nudge(); }); return ws; }
  wire = ws;
  ws.addEventListener('open', () => mirror?.back());
  // the show has come back from somewhere, and does not know that there are pictures out here
  ws.addEventListener('message', e => { const s = e.data as string; if (s[0] === 'W') seat = (JSON.parse(s.slice(1)) as PhoneWelcome).slot; if (s[0] === '~') mirror?.take(s); else if (s === 'H1') mirror?.back(); });
  return ws;
}

// The picture hears from the leader at least every other second. If it does not, this phone's own line may have died without a word: have it looked after
let poked = 0;
if (!lead) setInterval(() => { if (!mirror || mirror.silent() < 4 || Date.now() - poked < 9000) return; poked = Date.now(); nudge(); }, 1000);

// ---------------------------------------------------------------- the two halves
let show: { unlock(): void; begin(): void; noise(on: boolean): void } | null = null, pressed = false, buttons: HTMLIFrameElement | null = null;
const near: Near = {
  many: lead ? 'lead' : 'follow', code: lead ? undefined : asked, loud: lead || recall('wis.where') !== asked + '0', covered: true, line, invite,
  // it may come back a second time, when the phone took its graphics away and the stage had to start again
  enter(s) { show = s; if (pressed) s.begin(); else ready(); },
  broken() {
    clearTimeout(slow);
    if (lead) { go.hidden = true; who.textContent = 'This phone cannot draw the show.'; hint.textContent = 'Let somebody else start it, and join with their link. Or try Chrome or Safari.'; return; }
    // the buttons still work, and there are other phones in the room to look at
    screen.alone(); hint.textContent = 'This phone cannot draw the show, but you can still play: look at somebody else\u2019s.';
  },
  full(on) { screen.full(on); }, me: () => tag,
  touched() { show?.unlock(); },
  room(code, people) {
    const first = !buttons; near.code = code; history.replaceState({ lead: code }, '', '/phones?' + code + (rest ? '&' + rest : '') + location.hash);
    if (first) { bring(); if (people.length) welcome(people); else fresh = true; ready(); }
  },
  mirror(m) { mirror = m; if (wire && wire.readyState === 1) m.back(); },
  ask(k, i) { if (wire && wire.readyState === 1) wire.send(JSON.stringify({ t: 'look', k, i })); },
  time: () => (mirror ? mirror.time() : null),
  noise(on) { near.loud = on; note(on); show?.noise(on); },
  trust(p) { pass = p; keep('wis.pass', JSON.stringify(p)); },
  // two people may press this at the same time, so no two of them get the same number
  heir: () => (pass && wire && wire.readyState === 1 ? () => { const p = pass!; keep('wis.phones', JSON.stringify({ ...p, at: Date.now(), gen: Math.floor(p.gen) + 1 + seat / 100 })); again(p.code, { lead: p.code, heir: 1 }); } : null),
  // once for every version, or it would never end if the new page did not arrive
  renew(to) { try { if (sessionStorage.getItem('wis.renewed') === to) return; sessionStorage.setItem('wis.renewed', to); } catch { return; } location.reload(); },
  resign(code) {
    keep('wis.phones', null); // whoever has opened this page without a code wants to run a show of their own
    if (!asked && !near.code) { location.reload(); return; } keep('wis.where', code + 2); again(code, null);
  },
};
(window as unknown as { wisNear: Near }).wisNear = near;
const screen = halves(phone, top, bottom, (wide, full) => { near.covered = full; buttons?.contentDocument?.documentElement?.classList.toggle('beside', wide); /* the element is missing for a moment while the page is still arriving */ });
const frame = (box: HTMLElement, title: string, src: string) => { const f = document.createElement('iframe'); f.title = title; f.allow = 'autoplay; screen-wake-lock; fullscreen'; f.src = src; box.append(f); f.addEventListener('load', screen.size); return f; };
/** the buttons have to know the room, and whoever opens a new one hears about it from the stage */
const bring = () => { buttons = frame(bottom, 'Your buttons', '/?phones' + location.hash); };
/** the tests ask for one event, a certain seed and so on, just like on the TV page */
frame(top, 'The show', '/tv?phones' + (rest ? '&' + rest : '')); if (!lead) bring(); screen.size();

// ---------------------------------------------------------------- the cover
/** a guest who comes back is not asked again where they are */ const note = (loud: boolean) => { if (!lead) keep('wis.where', asked + (loud ? 1 : 0)); }, were = lead ? '' : recall('wis.where') ?? '';
/** the room has only just been opened, so nobody knows about it yet */ let fresh = false;
const slow = window.setTimeout(() => { if (!pressed) hint.textContent = 'Still unpacking the stage. If nothing happens, this phone may be too old: iPhones need iOS 15.4, others a Chrome from 2022.'; }, 15000);
const doors = go.textContent!;
function ready() {
  clearTimeout(slow); if (!lead) return;
  // without a room there would be nobody to play with
  if (!near.code) { setTimeout(() => { if (!near.code) hint.textContent = 'There is no line to the others yet. Is this phone online?'; }, 6000); return; }
  go.textContent = fresh ? doors : heir ? 'Carry on!' : 'Welcome back!'; go.disabled = false;
}
/** the same people as last time, or a new crowd? */
function welcome(people: string[]) {
  if (heir) { who.textContent = 'The show runs on your phone now.'; hint.textContent = 'All the others come along by themselves. Keep this page open!'; more.hidden = true; return; }
  who.textContent = `${people.slice(0, 5).join(', ')}${people.length > 5 ? ` and ${people.length - 5} more` : ''} ${people.length > 1 ? 'are' : 'is'} still in the show from last time.`; hint.textContent = 'Everybody comes back with the same link.';
  const other = document.createElement('button'); other.className = 'plain'; other.type = 'button'; other.textContent = 'Start afresh with new people'; other.onclick = () => { keep('wis.phones', null); history.replaceState(null, ''); location.href = '/phones' + (rest ? '?' + rest : ''); }; hint.after(other);
}
if (lead) { go.classList.add('where'); go.textContent = 'One moment…'; go.disabled = true; }
else {
  // Guests need not wait for the stage: they have a name to type and a portrait to draw. Two phones with sound next to each other are one too many
  who.textContent = 'You are invited to a very serious competition. Where are you?'; hint.textContent = /iPhone/.test(navigator.userAgent) ? 'No TV, no app. If this iPhone makes the noise, it must not be set to silent.' : 'No TV and no app needed: the show is on your phone, and so are your buttons.'; more.hidden = true; far.hidden = false;
  const say = (b: HTMLElement, t: string, s: string) => { b.classList.add('where'); b.textContent = t; const l = document.createElement('small'); l.textContent = s; b.append(l); };
  if (were === asked + 2) who.textContent = 'Somebody else runs the show now. Where are you?';
  if (were.slice(0, 4) === asked && were[4] !== '2') { who.textContent = 'Your seat is still warm.'; go.classList.add('where'); go.textContent = 'Back to the show!'; far.hidden = true; }
  else { say(go, 'In the same room', 'their phone makes the noise'); say(far, 'Somewhere else', 'my phone makes the noise'); }
}
function enter(loud: boolean) {
  if (pressed) return; pressed = true; near.loud = loud; note(loud);
  // inside this very press, or the phone stays silent
  show?.unlock(); show?.begin();
  cover.classList.add('up'); setTimeout(() => cover.remove(), 600);
  if (lead && fresh) invite();
  // a stray back swipe should not throw anyone out of the game
  const here = { in: 1, lead: lead ? near.code : undefined }; history.pushState(here, ''); addEventListener('popstate', () => { history.pushState(here, ''); });
}
go.addEventListener('click', () => enter(lead || were === asked + '1')); far.addEventListener('click', () => enter(true));

// ---------------------------------------------------------------- bringing the others in
let sheet: HTMLElement | null = null;
function invite() {
  if (sheet || !near.code) return; const el = document.createElement('div'), url = `${location.origin}/phones?${near.code}`, first = fresh; el.id = 'invite'; fresh = false;
  const add = <T extends HTMLElement>(tag: string, text: string, cls = '') => { const e = document.createElement(tag) as T; e.textContent = text; e.className = cls; paper.append(e); return e; }, paper = document.createElement('div'); paper.className = 'paper'; el.append(paper);
  add('h2', 'Bring the others in!'); const code = add('div', '', 'qr'); code.innerHTML = qrSvg(url);
  add('p', 'Next to you: point their camera at this. Far away: send them the link.'); const send = typeof navigator.share === 'function', copy = async (b: HTMLElement) => { b.textContent = (await copied(url)) ? 'Copied! Now paste it into a message' : url; };
  if (send) { const b = add<HTMLButtonElement>('button', 'Send the link'); b.onclick = () => { navigator.share({ title: 'Worst in Show', text: 'Play Worst in Show with me! Pick a character or draw your own, and it will compete.', url }).catch((e: Error) => { if (e.name !== 'AbortError') void copy(b); }); }; }
  else { const b = add<HTMLButtonElement>('button', 'Copy the link'); b.onclick = () => void copy(b); }
  const type = add('p', 'Or they go to '); const site = document.createElement('b'); site.textContent = location.host; const room = document.createElement('b'); room.className = 'room'; room.textContent = near.code; type.append(site, ' and type', room);
  const done = add<HTMLButtonElement>('button', first ? 'Now it is my turn' : 'Done', 'pale');
  const close = () => { el.remove(); sheet = null; }; done.onclick = close; el.onclick = e => { if (e.target === el) close(); };
  phone.append(el); sheet = el;
}
async function copied(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* only allowed on a secure page */ }
  const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* then they have to read it out */ } t.remove(); return ok;
}
for (const e of ['gesturestart', 'contextmenu', 'dblclick', 'dragstart']) document.addEventListener(e, x => x.preventDefault());
