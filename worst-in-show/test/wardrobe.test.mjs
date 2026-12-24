// The wardrobe: enough of everything, nothing gets lost on the way to the stage, and everybody can wear all of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const code = `export { STARS, starOf } from './src/content/stars'; export { DRAWERS, THINGS, thingOf, levelOf, slotOf, sheet, put, outfit, wearAll } from './src/content/wardrobe'; export { bare, cleanDoodle, dressUp } from './src/shared/doodle'; export { roomy } from './src/shared/body'; export { bodyOf } from './src/shared/body';`;
const js = (await build({ stdin: { contents: code, resolveDir: fileURLToPath(new URL('..', import.meta.url)), loader: 'ts' }, bundle: true, write: false, format: 'esm', logLevel: 'error' })).outputFiles[0].text;
const { STARS, starOf, DRAWERS, THINGS, thingOf, slotOf, levelOf, put, outfit, wearAll, bare, cleanDoodle, dressUp, roomy, bodyOf } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const twice = l => l.filter((x, i) => l.indexOf(x) !== i), plain = x => JSON.parse(JSON.stringify(x));
/** the same dice every time */
const dice = seed => n => { seed = (seed * 48271) % 2147483647; return seed % n; };

test('eight full drawers', () => {
  assert.equal(DRAWERS.length, 8); assert.ok(THINGS.length >= 70, `only ${THINGS.length}`); for (const d of DRAWERS) assert.ok(d.things.length >= 6, d.id);
  assert.deepEqual(twice(THINGS.map(t => t.id)), []); assert.deepEqual(twice(THINGS.map(t => t.name)), []); for (const t of THINGS) assert.equal(thingOf(t.id), t);
});

test('names fit under a tile and on the cover of a magazine', () => {
  for (const t of THINGS) { assert.match(t.id, /^[a-z]{2,14}$/); assert.ok(t.name.length <= 18, t.name); assert.doesNotMatch(t.name, /[\u2010-\u2015]| - |--/, t.name); }
});

test('everybody can wear everything, and nothing is lost on the way', () => {
  for (const s of STARS) for (const t of THINGS) {
    const d = bare(roomy(starOf(s.id), 600, 640)), worn = put(t, d, 1); assert.ok(worn.length > 0, `${t.id} on ${s.id}`);
    for (const q of worn) for (const v of q.p) assert.ok(v >= -40 && v <= 1040, `${t.id} on ${s.id} leaves the paper: ${v}`);
    const full = cleanDoodle(dressUp(d, worn, [t.id]), 7600); assert.ok(full, `${t.id} on ${s.id}`); assert.deepEqual(plain(full.o), [t.id]); assert.equal(full.s.length, d.s.length + worn.length, `${t.id} on ${s.id} loses strokes`); assert.equal(full.n, s.id);
  }
});

test('one thing in every place, and clothes come off without a trace', () => {
  const roll = dice(7);
  for (let i = 0; i < 300; i++) {
    const s = STARS[i % STARS.length], d = bare(starOf(s.id)), l = outfit(1 + (i % 3), roll); assert.ok(l.length >= 1 && l.length <= 3); assert.deepEqual(twice(l.map(slotOf)), []);
    const w = wearAll(d, l), full = dressUp(d, w.s, w.o); assert.equal(w.o.length, l.length); assert.deepEqual(plain(bare(full)), plain(d), s.id);
    for (let k = 1; k < l.length; k++) assert.ok(levelOf(thingOf(w.o[k])) >= levelOf(thingOf(w.o[k - 1])), 'glasses go over the beard');
  }
});

test('the smallest drawing in the world can wear a hat too', () => {
  for (const d of [{ s: [{ c: 0, w: 12, p: [500, 500, 506, 500] }], e: [] }, { s: [{ c: 0, w: 40, p: [0, 0, 1000, 1000] }], e: [[20, 20, 90], [980, 980, 90]] }, { s: [{ c: 2, w: 60, p: [100, 900, 900, 900] }], e: [[500, 860, 50]] }]) for (const t of THINGS) {
    const worn = put(t, d, 1); assert.ok(worn.length > 0, t.id); for (const q of worn) for (const v of q.p) assert.ok(Number.isFinite(v), t.id); assert.ok(cleanDoodle(dressUp(d, worn, [t.id]), 7600));
  }
});

test('clothes do not win anything', () => {
  const roll = dice(11);
  for (let i = 0; i < 120; i++) { const d = bare(starOf(STARS[i % STARS.length].id)), w = wearAll(d, outfit(3, roll)), b = bodyOf(cleanDoodle(dressUp(d, w.s, w.o), 7600)); for (const k of ['heft', 'stride', 'grip', 'drag']) assert.ok(b[k] >= 0.82 && b[k] <= 1.2, k + ' ' + b[k]); }
});
