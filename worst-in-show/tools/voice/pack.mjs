// Puts the recordings where the game can find them.
//   node tools/voice/pack.mjs <pieces.json> <lines cache> <names cache> [<cache of more names> [<cache of clean names>]]
// Everything goes into small packs, one per event and one per first two letters of a name, so that the web page
// fetches a handful of files instead of thousands. voice.json says where each recording starts.
// The names in more.txt came later. They have a folder of their own and small packs, which are numbered, and spellings that
// sound the same (same.txt) share a recording.
// New ones go to the end of more.txt: then the packs that are already out stay as they are, and a page that was opened before the
// update still finds everything where it was. For the same reason a better recording of an old name goes to the end as well, with a
// star behind the name ("rob*", made by clean.py): the game takes the last one it finds.
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [pieces, lineDir, nameDir, moreDir, cleanDir] = process.argv.slice(2), root = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), out = join(root, 'public/audio/voice');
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
// ---- more names
const heard = new Set(Object.keys(man.names)), group = new Map(), shared = new Map(); let extra = 0, again = 0, spelt = heard.size;
for (const l of (await readFile(join(root, 'tools/voice/same.txt'), 'utf8').catch(() => '')).split('\n')) { const [first, ...rest] = l.trim().split(' '); if (first && rest.length) group.set(first, rest); }
if (moreDir) {
  const dir = join(root, 'public/audio/names'), list = [], bins = []; await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
  const all = (await readFile(join(root, 'tools/voice/more.txt'), 'utf8')).split('\n').map(l => l.split(' ')[0]).filter(Boolean).map(n => (n.endsWith('*') ? [n.slice(0, -1), cleanDir] : [n, moreDir])).filter(([n, d]) => d && existsSync(join(d, n + '.mp3')) && existsSync(join(d, n + '.len')));
  let text = [], parts = [], size = 0; const flush = () => { if (parts.length) { list.push(text.join('|')); bins.push(Buffer.concat(parts)); } text = []; parts = []; size = 0; };
  for (const [n, d] of all) {
    const b = await readFile(join(d, n + '.mp3')), secs = Number(await readFile(join(d, n + '.len'), 'utf8')), who = [n, ...(d === moreDir ? group.get(n) ?? [] : shared.get(n) ?? [])];
    if (size && size + b.length > 65536) flush(); text.push(`${who.join('=')} ${b.length} ${Math.round(secs * 100)}`); parts.push(b); size += b.length;
    if (d === cleanDir) again++; else { extra++; spelt += who.length; heard.add(n); shared.set(n, group.get(n) ?? []); group.delete(n); }
  }
  flush(); for (let i = 0; i < bins.length; i++) await writeFile(join(dir, `m-${i}.bin`), bins[i]); man.more = list;
}
man.same = [...group].filter(([n]) => heard.has(n.replace(/_/g, ' '))).map(([n, l]) => { spelt += l.length; return [n, ...l].join('='); }).join('|');
const keep = new Set(['voice.json']); for (const [p, l] of packs) { keep.add(p + '.bin'); await writeFile(join(out, p + '.bin'), Buffer.concat(l.parts)); }
await writeFile(join(out, 'voice.json'), JSON.stringify(man));
for (const f of await readdir(out)) if (!keep.has(f)) await rm(join(out, f));
let bytes = 0; for (const f of await readdir(out)) bytes += (await stat(join(out, f))).size;
console.log(`${Object.keys(man.lines).length} lines (${missing} not recorded yet), ${Object.keys(man.names).length} + ${extra} names in ${spelt} spellings, ${again} of them recorded once more, ${packs.size} packs, ${(bytes / 1048576).toFixed(1)} MB`);
