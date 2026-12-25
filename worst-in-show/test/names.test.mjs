// What people type and what the announcer makes of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const js = (await build({ stdin: { contents: `export { Names, rough } from './src/shared/names';`, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'error' })).outputFiles[0].text;
const { Names, rough } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const list = l => new Names(Object.fromEntries(l.split(' ').map(n => [n.replace(/_/g, ' '), 1])));
const few = list('tristan katie jackson jaxon sarah john ann mary maryann uncle aunt rob missus smith the_dog mom jayden philip karen karl farmer joe theo b junior silly');

test('a name is found the way people type it', () => {
  for (const [typed, want] of [['Tristan', 'tristan'], ['TRISTAN!!', 'tristan'], ['Tristan 2', 'tristan'], ['tristan ❤️', 'tristan'], ['Tristán', 'tristan'], ['Tristan Kowalski', 'tristan'], ['Mary Ann', 'maryann'], ['Mary Ann Smith', 'maryann'], ['The Dog', 'the dog'], ['Mom 🎄', 'mom']]) assert.deepEqual(few.keys(typed), [want], typed);
});
test('spellings nobody recorded find the name that sounds like them', () => {
  for (const [typed, want] of [['Tristannnnn', 'tristan'], ['Trystyn', 'tristan'], ['Tristen', 'tristan'], ['Kaytee', null], ['Katey', 'katie'], ['Kati', 'katie'], ['Jhon', 'john'], ['Jakson', 'jackson'], ['Jaxxon', 'jaxon'], ['Jaidyn', 'jayden'], ['Phillip', 'philip'], ['Carren', 'karen'], ['Saraah', 'sarah'], ['Silly', 'silly'], ['Cylie', null]]) assert.equal(few.keys(typed)[0] ?? null, want, typed);
});
test('a title and a name are two recordings', () => {
  assert.deepEqual(few.keys('Uncle Rob'), ['uncle', 'rob']); assert.deepEqual(few.keys('aunt Mary Ann'), ['aunt', 'maryann']); assert.deepEqual(few.keys('Mrs. Smith'), ['missus', 'smith']); assert.deepEqual(few.keys('Uncle Zzyx'), ['uncle']); assert.deepEqual(few.keys('Uncle'), ['uncle']);
  for (const [typed, ...want] of [['Farmer Joe', 'farmer', 'joe'], ['Theo B.', 'theo', 'b'], ['John Jr', 'john', 'junior'], ['Tristan Smith', 'tristan', 'smith'], ['Theo and Rob', 'theo'], ['John John', 'john']]) assert.deepEqual(few.keys(typed), want, typed);
});
test('what is no name stays unknown', () => { for (const s of ['', '???', 'Xqzt', 'Zo', 'constructor', 'toString', '🎅']) assert.deepEqual(few.keys(s), [], s); });
test('different names do not sound the same', () => { for (const [a, b] of [['karen', 'karl'], ['anna', 'ann'], ['john', 'joan'], ['mark', 'marie'], ['tristan', 'christian'], ['sara', 'sam'], ['john', 'jen'], ['christine', 'kristen'], ['dan', 'don'], ['ben', 'bean'], ['megan', 'maggie'], ['quan', 'kane'], ['queenie', 'kennie'], ['yana', 'iyanna']]) assert.notEqual(rough(a), rough(b), a + ' ' + b); });
test('every recording in the list lies inside its file', () => {
  const man = JSON.parse(readFileSync(root + 'public/audio/voice/voice.json', 'utf8')); let n = 0;
  (man.more ?? []).forEach((t, i) => { const f = `${root}public/audio/names/m-${i}.bin`; assert.ok(existsSync(f), f); let at = 0; for (const e of t.split('|')) { const [who, bytes, secs] = e.split(' '); assert.ok(who && Number(bytes) > 400 && Number(secs) > 5 && Number(secs) < 400, e); at += Number(bytes); n += who.split('=').length; } assert.equal(at, statSync(f).size, f); });
  const known = new Set(Object.keys(man.names)); for (const t of man.more ?? []) for (const e of t.split('|')) for (const w of e.split(' ')[0].split('=')) known.add(w.replace(/_/g, ' ')); for (const g of (man.same ?? '').split('|')) for (const w of g.split('=')) known.add(w.replace(/_/g, ' '));
  if (n) for (const w of 'tristan liam aidan tanner kaleb breanna caitlin josue brayden hudson harper mateo'.split(' ')) assert.ok(known.has(w), w);
});
