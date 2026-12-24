import './panel.css';
import { KNOBS, minutes, type Knob, type Rules } from './rules';

/** What the panel needs to know. The stage sends it to the host's phone, and uses it itself for the panel on the laptop. */
export interface PanelInfo { rules: Rules; who: [slot: number, name: string, colour: string, helped: boolean][]; /** a game is on, so changes count from the next one */ busy: boolean }
/** Makes something pressable: a phone has its own idea of a button, a laptop has a mouse. */
type Tap = (el: HTMLElement, fn: () => void) => HTMLElement;

const mk = (sel: string, ...kids: (Node | string | null | undefined)[]) => { const [tag, ...cls] = sel.split('.'), el = document.createElement(tag || 'div'); if (cls.length) el.className = cls.join(' '); for (const k of kids) if (k) el.append(k); return el; };

/** One line with a switch at the end, also used for things that only concern one phone. */
export function toggle(name: string, note: string | undefined, on: boolean, tap: Tap, fn: (on: boolean) => void): { el: HTMLElement; set(on: boolean): void } {
  let is = on; const el = mk('button.kn.flip', mk('span.kt', mk('b', name), note ? mk('small', note) : null), mk('i.sw', mk('u')));
  const set = (v: boolean) => { is = v; el.classList.toggle('on', v); el.setAttribute('aria-pressed', String(v)); };
  (el as HTMLButtonElement).type = 'button'; set(on); tap(el, () => { set(!is); fn(is); }); return { el, set };
}

/** Everything the host can choose, on one scrolling page. Sizes are in em, so it fits a phone as well as a television. */
export function settings(o: { info: PanelInfo; tap: Tap; tell(what: string): void; /** more groups at the end, for this device alone */ own?: Node[] }): { el: HTMLElement; take(info: PanelInfo): void } {
  let info = o.info; const redo: (() => void)[] = [], say = (k: Knob, v: number) => { info = { ...info, rules: { ...info.rules, [k.id]: v } }; for (const f of redo) f(); o.tell(`set:${k.id}:${v}`); };
  const knob = (k: Knob) => {
    if (k.opts.length === 2 && k.opts[0]![1] === 'On') { const t = toggle(k.name, k.note, !!info.rules[k.id], o.tap, on => say(k, Number(on))); redo.push(() => t.set(!!info.rules[k.id])); return t.el; }
    const note = mk('small', k.note), bs = k.opts.map(([v, t]) => { const b = mk('button', t) as HTMLButtonElement; b.type = 'button'; return { v, b: o.tap(b, () => say(k, v)) }; });
    const draw = () => { for (const { v, b } of bs) { const on = info.rules[k.id] === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } if (k.id === 'n') note.textContent = `and the grand final: about ${minutes(info.rules)} minutes`; };
    redo.push(draw); draw(); return mk('div.kn', mk('span.kt', mk('b', k.name), note), mk('div.seg', ...bs.map(q => q.b)));
  };
  const el = mk('div.panel'), later = mk('div.later', 'A game is on, so this counts from the next one.'), chips = mk('div.chips'), hand = mk('div.kn', mk('span.kt', mk('b', 'A helping hand'), mk('small', 'Kinder rules for somebody small, and nobody is told')), chips);
  const people = () => { hand.hidden = !info.who.length; chips.replaceChildren(...info.who.map(([slot, name, colour, on]) => { const b = mk('button' + (on ? '.on' : ''), name) as HTMLButtonElement; b.type = 'button'; b.style.setProperty('--c', colour); b.setAttribute('aria-pressed', String(on)); return o.tap(b, () => { info = { ...info, who: info.who.map(q => (q[0] === slot ? [q[0], q[1], q[2], !on] : q)) }; people(); o.tell('help:' + slot); }); })); later.hidden = !info.busy; };
  el.append(later, ...KNOBS.map(g => mk('section', mk('h4', g.name), ...g.all.map(knob), g.name === 'The players' ? hand : null)), ...(o.own ?? []));
  const usual = mk('button.usual', 'Everything back to normal') as HTMLButtonElement; usual.type = 'button'; el.append(o.tap(usual, () => o.tell('usual')));
  people(); return { el, take(i) { info = i; for (const f of redo) f(); people(); } };
}
