// Collects everything the commentators can say, cut into the pieces that are recorded separately.
//   node tools/voice/lines.mjs <out.json>        writes [[key, 'r' | 'd', text, pack], ...] and prints what looks wrong
import { build } from 'esbuild';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), out = process.argv[2] || 'pieces.json';
const { COLOURS } = await load(`export { COLOURS } from ${JSON.stringify(join(root, 'src/shared/proto.ts'))};`);
const rounds = (await readdir(join(root, 'src/stage/rounds'))).filter(f => f.endsWith('.ts') && !f.startsWith('_') && !f.startsWith('ceremonytest'));
// everything between the events: any export that is called somethingLines
const acts = (await readdir(join(root, 'src/stage/acts'))).filter(f => f.endsWith('.ts') && !f.startsWith('_'));
const { all, pieces, voiceKey } = await load(`
  import { LINES, pieces, voiceKey } from ${JSON.stringify(join(root, 'src/content/lines/index.ts'))};
  ${rounds.map((f, i) => `import r${i} from ${JSON.stringify(join(root, 'src/stage/rounds', f))};`).join('\n')}
  ${acts.map((f, i) => `import * as a${i} from ${JSON.stringify(join(root, 'src/stage/acts', f))};`).join('\n')}
  export const all = [['show', LINES], ${acts.map((_, i) => `...Object.entries(a${i}).filter(([k]) => /Lines$/.test(k)).map(([, v]) => ['show', v])`).join(', ')}, ${rounds.map((f, i) => `[r${i}.id, { ...(r${i}.lines ?? {}), [r${i}.id + '.how']: [{ w: 'D', t: r${i}.how }], ...Object.fromEntries((r${i}.editions ?? []).map(e => [r${i}.id + '.ed.' + e.id, [{ w: 'D', t: e.note }]])) }]`).join(', ')}];
  export { pieces, voiceKey };`);

const seen = new Map(), bad = []; let lines = 0, words = 0;
for (const [from, pack] of all) for (const [key, list] of Object.entries(pack)) for (const l of list) {
  lines++; words += l.t.split(/\s+/).length;
  const say = why => bad.push(`${from} ${key}: ${why}: ${l.t}`);
  if (l.w === 'D' && /\{[a-z]\}/.test(l.t)) say('Dot says a name');
  if (/[\u2010-\u2015\u2212]|--| - /.test(l.t)) say('dash used as punctuation');
  if (/\d/.test(l.t)) say('digits, write them as words');
  if (/[^\p{L}\p{N}\s.,;:!?'"’…{}()&-]/u.test(l.t)) say('odd characters');
  if (l.t.split(/\s+/).length > 15) say('long');
  if (/\{[a-z]\}/.test(l.t)) for (const m of l.t.matchAll(/\{[a-z]\}/g)) { const before = l.t.slice(0, m.index).trim(), after = l.t.slice(m.index + 3).trim(); if (before && !/[.!?,:;]$/.test(before) && after && !/^[.!?,:;]/.test(after)) say('a name in the middle of a sentence'); }
  for (const b of pieces(l)) if ('s' in b) { const k = voiceKey(l.w, b.s); if (!seen.has(k)) seen.set(k, [l.w.toLowerCase(), b.s, from]); }
}
for (const [cn] of COLOURS) seen.set('_' + cn.toLowerCase(), ['r', `the one in the ${cn.toLowerCase()} shoes!`, 'show']);
await writeFile(out, JSON.stringify([...seen].map(([k, v]) => [k, ...v])));
console.log(`${lines} lines, ${words} words, ${seen.size} pieces to record, from ${rounds.length} events`);
for (const b of bad) console.log('CHECK', b);
process.exit(0);

/** Bundles a few lines of TypeScript and runs them here, with a pretend browser for modules that touch the page. */
async function load(code) {
  const dir = join(root, 'node_modules/.cache/wis'); await mkdir(dir, { recursive: true });
  const file = join(dir, `m${process.pid}-${Math.random().toString(36).slice(2)}.mjs`);
  await build({ stdin: { contents: code, resolveDir: root, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', outfile: file, logLevel: 'error', loader: { '.woff2': 'empty', '.svg': 'text', '.png': 'empty', '.jpg': 'empty', '.css': 'empty' }, external: ['/fonts/*', '/audio/*'], define: { __DEV__: 'false' } });
  const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : k === Symbol.iterator ? function* () {} : any), apply: () => any, construct: () => any, set: () => true });
  for (const k of ['document', 'window', 'localStorage', 'location', 'matchMedia', 'Image', 'AudioContext', 'HTMLElement', 'self', 'Path2D', 'OffscreenCanvas', 'addEventListener', 'devicePixelRatio']) if (!(k in globalThis)) globalThis[k] = any;
  try { return await import(pathToFileURL(file).href); } finally { await rm(file, { force: true }); }
}
