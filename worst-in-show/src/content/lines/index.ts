import { CORE } from './core';

/**
 * Everything the commentary box can say.
 *
 * w: who speaks. R is Sir Reginald, the chief judge: grand, British, deadly serious, easily moved.
 *    D is Dot, his co-host: American, warm, sees the best in everyone, cannot keep a secret.
 * t: the words. {p} and {q} are players' names. Only R ever says a name, because only he has them recorded.
 *    Lines are recorded in pieces around the names, so keep a name at the start or the end of a sentence.
 */
export interface Line { w: 'R' | 'D'; t: string }
export type Lines = Record<string, Line[]>;

const PACKS: Lines[] = [CORE];
export const LINES: Lines = Object.assign({}, ...PACKS);
/** rounds add their own */
export function addLines(l: Lines) { Object.assign(LINES, l); }

/** Splits a line into the pieces that are recorded separately. */
export function pieces(l: Line): ({ s: string } | { v: string })[] {
  const out: ({ s: string } | { v: string })[] = [];
  for (const b of l.t.split(/(\{[a-z]\})/)) { const m = /^\{([a-z])\}$/.exec(b); if (m) out.push({ v: m[1]! }); else if (/[\p{L}\p{N}]/u.test(b)) out.push({ s: b.replace(/^[\s,.;:!?]+/, '').trim() }); }
  return out;
}
/** Stable file key for one recorded piece. Must match tools/voice. */
export function voiceKey(w: string, s: string): string { let a = 0x811c9dc5, b = 5381; const k = w + '|' + s.toLowerCase().replace(/\s+/g, ' ').trim(); for (let i = 0; i < k.length; i++) { a = Math.imul(a ^ k.charCodeAt(i), 0x01000193) >>> 0; b = (Math.imul(b, 33) + k.charCodeAt(i)) >>> 0; } return w.toLowerCase() + a.toString(36) + b.toString(36).slice(-4); }
