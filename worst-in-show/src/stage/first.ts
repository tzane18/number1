import { NEAR } from '../shared/near';
import { countTheSame } from '../shared/same';
import type { First } from '../shared/steady';

/**
 * This runs in the TV page before anything else does, because nothing may keep a reference to the browser's own dice and sines.
 * tools/build.mjs writes it straight into the page. What it is good for is told in src/shared/steady.ts.
 */
const q = new URLSearchParams(location.search), STEADY = !!NEAR?.many || q.has('steady'), chance = Math.random.bind(Math);
let s = q.get('steady') ? Number(q.get('steady')) | 0 : Math.floor(chance() * 4294967295) | 0;
const roll = () => { let t = (s = (s + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const first: First = {
  STEADY, chance,
  dice: { get at() { return s; }, set at(v: number) { s = v | 0; }, aside<T>(fn: () => T): T { if (!STEADY) return fn(); const was = Math.random; Math.random = chance; try { return fn(); } finally { Math.random = was; } } },
};
(window as unknown as { wisFirst: First }).wisFirst = first;
if (STEADY) { countTheSame(); Math.random = roll; }
