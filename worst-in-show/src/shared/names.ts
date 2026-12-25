/**
 * Which recording belongs to what somebody typed.
 * People write their name the way they like: with a heart behind it, in capitals, with seven n, or in a spelling their parents made up.
 */

/** only the letters, without accents, hearts and capitals */
const plain = (name: string) => name.toLowerCase().normalize('NFD').replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ł/g, 'l').replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();

/** Roughly how a name sounds. Two spellings with the same rough sound are the same name to an announcer. */
export function rough(name: string): string {
  return name
    .replace(/(.)\1{2,}/g, '$1$1') // "tristannnn"
    .replace(/ph/g, 'f').replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/^y/, 'Y')
    .replace(/(eigh|ighe|ie|ey|ee|ea|y|i)$/, 'i') // Kati, Katie, Katey, Kateigh
    .replace(/([aeiouy])h(?![aeiouy])/g, '$1') // Sarah and Sara, John and Jon
    .replace(/([^aeiouycstgp])h/g, '$1') // Jhon, Rhian
    .replace(/c?ks|xs|cs|x/g, 'x') // Jaxon, Jackson, Jakson, Jaxson
    .replace(/ck|que?$|q(?!u)/g, 'k').replace(/qu/g, 'kw').replace(/c(?![eiyh])/g, 'k').replace(/c(?=[eiy])/g, 's')
    .replace(/a[iey]|e[iy]/g, 'A') // Jaiden, Jayden, Jaeden
    .replace(/y/g, 'i')
    .replace(/(.)\1+/g, '$1')
    .replace(/^(.*[aeiouA].*[^aeiouA])[aeiou]n$/, '$1@n') // Tristan, Tristen, Tristin, Tristyn, Triston, but not John and Jen
    .replace(/([^aeiouA])e$/, '$1'); // Ann and Anne
}

/** how many letters have to change to get from one word to the other */
function far(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))); row = next; }
  return row[b.length]!;
}

/** what people put in front of a name, and how the announcer says it */
const TITLES: Record<string, string> = { mr: 'mister', mister: 'mister', mrs: 'missus', missus: 'missus', ms: 'miss', miss: 'miss', dr: 'doctor', doctor: 'doctor', sir: 'sir', lady: 'lady', lord: 'lord', king: 'king', queen: 'queen', prince: 'prince', princess: 'princess', captain: 'captain', coach: 'coach', chief: 'chief',
  uncle: 'uncle', aunt: 'aunt', auntie: 'auntie', aunty: 'aunty', cousin: 'cousin', grandma: 'grandma', grandpa: 'grandpa', granny: 'granny', nana: 'nana', papa: 'papa', mama: 'mama', tia: 'tia', tio: 'tio', big: 'big', little: 'little', lil: 'lil', old: 'old', young: 'young', baby: 'baby', crazy: 'crazy', super: 'super', lucky: 'lucky', great: 'great', saint: 'saint', st: 'saint' };

/** and what they put behind it */
const AFTER: Record<string, string> = { jr: 'junior', jnr: 'junior', sr: 'senior', snr: 'senior' };

/** Nicknames that are only for somebody who typed exactly that: Cylie must never be called Silly. */
const EXACT = new Set('silly cheesy lemon tris ram dog goat ogre troll stinky tubby bald baldy beard beardy lazy weird weirdo nerd geek noob loud mess hotmess disaster chaos trouble menace savage beast sass pooh nuts nutty cuckoo loopy bonkers wacky zany quirky hungry hangry tired undies slowpoke'.split(' '));

/** Finds names in what has been recorded: first exactly, then by their rough sound. */
export class Names {
  private sounds: Map<string, string[]> | null = null;
  constructor(private known: Record<string, unknown>) {}
  private has(n: string) { return Object.prototype.hasOwnProperty.call(this.known, n); }
  /** Which recordings to play for this, one after the other: "Uncle Rob" is two of them. Empty if there is nothing. */
  keys(name: string): string[] {
    const k = plain(name), i = k.indexOf(' ');
    if (i > 0 && !this.has(k) && !this.has(k.replace(/ /g, ''))) {
      const t = TITLES[k.slice(0, i)], rest = t && this.has(t) ? this.key(k.slice(i + 1)) : null; if (t && rest && rest !== t) return [t, rest];
      // "Farmer Joe", "Billy Bob", "Theo B" and "John Jr" are two recordings as well
      const [a, b] = k.split(' ') as [string, string], c = AFTER[b] ?? b, as = [a + ' ' + b, a + b].find(w => this.has(w)); if (as) return [as]; if (a !== c && this.has(a) && this.has(c)) return [a, c];
    }
    const one = this.key(k); return one ? [one] : [];
  }
  /** the name under which there is a recording for this, or null */
  key(name: string): string | null {
    const k = plain(name); if (!k) return null;
    const words = k.split(' '), tries = [k, words.join(''), words.slice(0, 2).join(' '), words[0]!, ...(words.length > 1 ? [words[words.length - 1]!] : [])];
    for (const t of tries) if (this.has(t)) return t;
    for (const t of tries) { const s = this.like(t); if (s) return s; }
    return null;
  }
  /** Short ones have to be exact: too many of them sound alike. */
  private like(t: string): string | null {
    if (t.length < 4 || t.includes(' ')) return null;
    if (!this.sounds) { this.sounds = new Map(); for (const n of Object.keys(this.known)) if (n.length > 2 && !n.includes(' ') && !EXACT.has(n)) { const s = rough(n), l = this.sounds.get(s); if (l) l.push(n); else this.sounds.set(s, [n]); } }
    let best: string | null = null, d = 99; for (const n of this.sounds.get(rough(t)) ?? []) { const q = far(t, n) + (n[0] === t[0] ? 0 : 0.5); if (q < d) { d = q; best = n; } }
    return best;
  }
}
