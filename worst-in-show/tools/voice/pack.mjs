// Puts the recordings where the game can find them.
//   node tools/voice/pack.mjs <pieces.json> <lines cache> <names cache>
// Everything goes into small packs, one per event and one per first two letters of a name, so that the web page
// fetches a handful of files instead of thousands. voice.json says where each recording starts.
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [pieces, lineDir, nameDir] = process.argv.slice(2), root = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), out = join(root, 'public/audio/voice');
await mkdir(out, { recursive: true });
const man = { lines: {}, names: {} }, packs = new Map(); let missing = 0;
/** adds one recording to a pack: [pack, offset, bytes, seconds] */
async function add(pack, dir, file) {
  const mp3 = join(dir, file + '.mp3'), len = join(dir, file + '.len'); if (!existsSync(mp3) || !existsSync(len)) return null;
  const list = packs.get(pack) ?? packs.set(pack, { at: 0, parts: [] }).get(pack), b = await readFile(mp3), at = list.at; list.parts.push(b); list.at += b.length;
  return [pack, at, b.length, Number(await readFile(len, 'utf8'))];
}
for (const [key, , , from] of JSON.parse(await readFile(pieces, 'utf8'))) { const e = await add('l-' + from, lineDir, key); if (e) man.lines[key] = e; else missing++; }
if (existsSync(nameDir)) for (const f of (await readdir(nameDir)).filter(f => f.endsWith('.mp3') && !f.endsWith('.tmp.mp3')).sort()) { const name = f.slice(0, -4), e = await add('n-' + name.slice(0, 2).replace('_', '-'), nameDir, name); if (e) man.names[name.replace(/_/g, ' ')] = e; }
const keep = new Set(['voice.json']); for (const [p, l] of packs) { keep.add(p + '.bin'); await writeFile(join(out, p + '.bin'), Buffer.concat(l.parts)); }
await writeFile(join(out, 'voice.json'), JSON.stringify(man));
for (const f of await readdir(out)) if (!keep.has(f)) await rm(join(out, f));
let bytes = 0; for (const f of await readdir(out)) bytes += (await stat(join(out, f))).size;
console.log(`${Object.keys(man.lines).length} lines (${missing} not recorded yet), ${Object.keys(man.names).length} names, ${packs.size} packs, ${(bytes / 1048576).toFixed(1)} MB`);
