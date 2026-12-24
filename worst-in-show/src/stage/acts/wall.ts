import type { Doodle } from '../../shared/doodle';
import { NEAR } from '../../shared/near';
import type { GameCard } from '../../shared/rules';
import type { Sound } from '../audio/audio';
import type { Clock } from '../clock';
import type { Player } from '../players';
import { h, pic, type Hud } from '../ui/hud';

const COLOURS = ['#c93328', '#2459c4', '#1f8542', '#7c37bd', '#b8480c', '#0b7285'];

interface Cell { el: HTMLElement; ring: HTMLElement; who: HTMLElement; fans: HTMLElement; card: GameCard }
export interface WallOpts {
  title: string; sub(played: number, all: number): string;
  /** what somebody looks like, if they are still here */ face(name: string): Doodle | null | undefined;
  /** somebody at the laptop has clicked on one */ pick(id: string): void;
  keys: [says: string, tone: string, does: () => void][];
}

/**
 * Every game there is on one board, with the face of whoever won it last. An empty ring is a game this family has not seen yet,
 * so one look says what is missing. The host picks on the phone, or somebody clicks at the laptop, and everybody else shouts.
 */
export class Wall {
  private cells = new Map<string, Cell>(); private head = h('small'); readonly el: HTMLElement; private grid = h('div.album'); /** the grand finals stand on a shelf of their own */ private gold = h('div.album'); private shelf = h('div.golden', null, h('h4.show', null, 'Grand finals'), this.gold); /** the lamp is running */ busy = false;
  constructor(private hud: Hud, private sound: Sound, private clock: Clock, private o: WallOpts) {
    this.el = h('div.board.wall', null, h('h3.show', null, o.title, this.head), h('div.shelves', null, this.grid, this.shelf), o.keys.length ? h('div.keys', null, ...o.keys.map(([t, tone, fn]) => h('button.go.small.on' + (tone ? '.' + tone : ''), { onclick: () => { if (!this.busy) fn(); } }, t))) : null);
    hud.root.append(this.el); hud.root.classList.add('walled');
  }
  draw(cards: GameCard[], hold?: string) {
    this.head.textContent = this.o.sub(cards.filter(c => c.n).length, cards.length);
    const many = cards.filter(c => c.last).length > 1; this.el.classList.toggle('many', many); this.shelf.hidden = !many; this.grid.style.setProperty('--rows', String(Math.ceil(cards.filter(c => !many || !c.last).length / 4)));
    const fresh: HTMLElement[] = [];
    cards.forEach((card, i) => {
      let c = this.cells.get(card.id);
      if (!c) {
        const ring = h('span.ring'), who = h('i'), fans = h('span.fans'), el = h('button.stub.on', { style: `--c:${COLOURS[(i + Math.floor(i / 4)) % COLOURS.length]};--i:${i}`, 'aria-label': card.name, onclick: () => { if (!this.busy) this.o.pick(card.id); } }, h('span.sign', null, card.sign), h('span.words', null, h('b.show', null, card.name), who), ring, fans);
        c = { el, ring, who, fans, card }; this.cells.set(card.id, c); (many && card.last ? this.gold : this.grid).append(el); fresh.push(el);
      }
      c.card = card; if (card.id !== hold) this.stamp(c);
    });
    if (!NEAR) this.fit(fresh, many ? 36 : 43);
  }
  /** Every name is as big as it fits next to the face, so nobody has to think of this board when a game gets its name. */
  private fit(els: HTMLElement[], most: number) {
    let l = els.map(e => e.querySelector('b')!);
    for (let s = most; l.length && s > 20; s -= 2) { for (const b of l) b.style.fontSize = `calc(${s}*var(--u))`; l = l.filter(b => b.scrollWidth > b.clientWidth + 1 || b.parentElement!.offsetHeight > b.parentElement!.parentElement!.clientHeight - 2); }
  }
  private stamp(c: Cell) {
    const { card } = c, name = card.by?.[0].replace(/ and \d+ others?$/, ''), d = name ? this.o.face(name) : null; c.el.classList.toggle('played', card.n > 0); c.el.classList.toggle('due', !!card.due);
    c.who.textContent = card.due ? 'The ending' : card.by ? card.by[0] : card.n ? 'Played' : 'Not yet'; c.ring.replaceChildren(d ? pic(d, 150) : card.n ? '✓' : '');
    if (card.by) c.ring.style.setProperty('--k', card.by[1]);
  }
  /** The face of whoever has just won this one lands on it. */
  async land(id: string) {
    const c = this.cells.get(id); if (!c) return; await this.clock.wait(0.55); this.stamp(c); c.el.classList.add('fresh'); c.ring.classList.remove('land'); void c.ring.offsetWidth; c.ring.classList.add('land'); this.sound.play('stamp', { delay: 0.12 });
  }
  /** Who would like which one. */
  wants(of: Map<Player, string>) { for (const [id, c] of this.cells) { const l = [...of].filter(([, k]) => k === id).map(([p]) => p); c.fans.replaceChildren(...l.slice(0, 5).map(p => { const f = h('span', { style: `--k:${p.c}` }); if (p.look) f.append(pic(p.look, 90)); return f; })); } }
  /** Nobody can decide, so the lamp does: it runs across the board, slows down and stops. */
  async spin(id: string) {
    const all = [...this.cells.values()], end = this.cells.get(id); if (!end || this.busy) return; this.busy = true; let was: Cell | null = null;
    for (let i = 0, n = 13; i <= n; i++) { let c: Cell = end; if (i < n) do c = all[Math.floor(Math.random() * all.length)]!; while (all.length > 2 && (c === was || (i === n - 1 && c === end))); was?.el.classList.remove('lit'); c.el.classList.add('lit'); was = c; this.sound.play(i < n ? 'tick' : 'stamp', { rate: 0.9 + i * 0.03, vol: 0.8 }); if (i < n) await this.clock.wait(0.06 + 0.012 * i + (i > n - 4 ? 0.08 * (i - n + 4) : 0)); }
    this.el.classList.add('chosen'); this.sound.play('ooh', { delay: 0.05 }); await this.clock.wait(NEAR ? 0.7 : 1);
  }
  close() { this.el.remove(); this.hud.root.classList.remove('walled'); }
}
