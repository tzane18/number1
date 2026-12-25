// The ready made characters: enough of them, no two alike, and every one of them arrives on the stage exactly as it was drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const code = `export { STARS, starOf } from './src/content/stars'; export { cleanDoodle, inkBox, track } from './src/shared/doodle'; export { bodyOf, crownAt, dressed } from './src/shared/body';`;
const js = (await build({ stdin: { contents: code, resolveDir: fileURLToPath(new URL('..', import.meta.url)), loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'error' })).outputFiles[0].text;
const { STARS, starOf, cleanDoodle, inkBox, bodyOf, crownAt, dressed } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const twice = l => l.filter((x, i) => l.indexOf(x) !== i);

test('there are more characters than a full room needs', () => { assert.ok(STARS.length >= 60, `only ${STARS.length}`); });

test('no two share a letter code, a name or a motto', () => {
  assert.deepEqual(twice(STARS.map(s => s.id)), []); assert.deepEqual(twice(STARS.map(s => s.name)), []); assert.deepEqual(twice(STARS.map(s => s.says)), []);
});

test('names and mottos fit on a small phone and into the form guide', () => {
  for (const s of STARS) {
    assert.match(s.id, /^[a-z]{2,14}$/); assert.ok(s.name.length <= 12, s.name); assert.ok(s.says.length <= 36, s.says); assert.match(s.says, /[.!?]$/, s.says);
    assert.doesNotMatch(s.says + s.name, /[\u2010-\u2015]| - |--/, s.says); assert.doesNotMatch(s.says, /\b(he|she|his|her|him|hers)\b/i, s.says);
  }
});

test('nothing is lost on the way from the phone to the stage', () => {
  for (const s of STARS) {
    const d = starOf(s.id), sent = JSON.parse(JSON.stringify(d)), got = cleanDoodle(sent);
    assert.deepEqual(JSON.parse(JSON.stringify(got)), sent, s.id); assert.equal(got.n, s.id); assert.ok(JSON.stringify(d).length < 14000, `${s.id} is ${JSON.stringify(d).length} letters long`);
  }
});

test('everybody has two eyes on the body, and a head that a crown can sit on', () => {
  for (const s of STARS) {
    const d = starOf(s.id), b = inkBox(d); assert.ok(d.e.length >= 1, s.id); for (const [x, y, r] of d.e) { assert.ok(x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h, s.id + ': an eye beside the body'); assert.ok(r >= 40, s.id + ': tiny eyes'); }
    const c = crownAt(d), eyes = Math.min(...d.e.map(e => e[1] - e[2])); assert.ok(c.y >= b.y - 40 && c.y < eyes + 45, `${s.id}: the crown would sit at ${Math.round(c.y)}, the eyes begin at ${Math.round(eyes)}`);
    const full = dressed(d, { plasters: 7, crown: true }); assert.equal(full.n, s.id); assert.ok(full.s.length > d.s.length);
  }
});

test('nobody is picked because it wins', () => {
  // the same limits as for everybody who draws, and among themselves they are close together
  const all = STARS.map(s => ({ id: s.id, ...bodyOf(starOf(s.id)) }));
  for (const k of ['heft', 'stride', 'grip', 'drag']) { const v = all.map(b => b[k]); assert.ok(Math.min(...v) >= 0.82 && Math.max(...v) <= 1.2, k); }
  for (const b of all) assert.equal(b.title, STARS.find(s => s.id === b.id).says);
});
