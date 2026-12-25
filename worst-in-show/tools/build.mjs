// Builds everything into dist/: the web app, the local server and the Cloudflare worker.
//   node tools/build.mjs [--dev] [--only=web|server|worker]
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, rename, rm, writeFile, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { twiceIn } from './twice.mjs';
import { doubts } from './doubts.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv.includes('--dev');
const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
const out = process.env.WIS_OUT || join(root, 'dist');
const want = k => !only || only === k;
await mkdir(join(out, 'web'), { recursive: true });

// Every file in src/stage/rounds and src/phone/pads/custom registers itself: no list to keep up to date.
// WIS_ROUNDS=derby,sumo builds with only those, so one half finished event can never break another one's build.
const some = (process.env.WIS_ROUNDS || '').split(',').filter(Boolean);
const scan = {
  name: 'scan', setup(b) {
    b.onResolve({ filter: /^virtual:(rounds|pads)$/ }, a => ({ path: a.path.slice(8), namespace: 'scan' }));
    b.onLoad({ filter: /.*/, namespace: 'scan' }, async a => {
      const dir = join(root, a.path === 'rounds' ? 'src/stage/rounds' : 'src/phone/pads/custom');
      const files = (existsSync(dir) ? await readdir(dir) : []).filter(f => f.endsWith('.ts') && !f.startsWith('_') && !f.endsWith('.d.ts')).map(f => f.slice(0, -3)).sort()
        .filter(f => !some.length || some.includes(f) || (a.path === 'pads' && some.some(r => f.startsWith(r))) || (a.path === 'rounds' && f === 'climb'));
      const js = files.map((f, i) => `import r${i} from ${JSON.stringify('./' + f + '.ts')};`).join('\n') + (a.path === 'rounds' ? `\nexport default [${files.map((_, i) => 'r' + i)}];` : `\nexport default {${files.map((f, i) => JSON.stringify(f) + ':r' + i)}};`);
      return { contents: js, resolveDir: dir, loader: 'ts' };
    });
  },
};

// changes whenever any recording does, so browsers never mix old sound with new
async function audioStamp() {
  const h = createHash('sha1'); await (async function walk(d) { if (!existsSync(d)) return; for (const e of (await readdir(d, { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) { const p = join(d, e.name); if (e.isDirectory()) await walk(p); else { h.update(e.name + (await stat(p)).size); if (e.name.endsWith('.json')) h.update(await readFile(p)); } } })(join(root, 'public/audio'));
  return h.digest('hex').slice(0, 8);
}

if (want('web')) {
  const web = join(out, 'web');
  await rm(web, { recursive: true, force: true });
  await mkdir(join(web, 'a'), { recursive: true });
  // clamp() is younger than min() and max(), so write it with those
  const css2 = { name: 'css', setup(b) { b.onLoad({ filter: /\.css$/ }, async f => ({ contents: (await readFile(f.path, 'utf8')).replace(/clamp\(([^,()]+),\s*([^,()]+),\s*([^,()]+)\)/g, 'max($1, min($2, $3))'), loader: 'css' })); } };
  // three.js throws four dice for the name of every object it makes. On several phones that share their dice it uses its own instead
  const three = { name: 'three', setup(b) { b.onLoad({ filter: /three\/build\/three\.core\.js$/ }, async f => { const js = await readFile(f.path, 'utf8'), own = js.replaceAll('Math.random() * 0xffffffff | 0', '__ownDice() * 0xffffffff | 0'); if (own === js) throw new Error('three.js makes its names in another way now'); return { contents: "const __ownDice = ( typeof window !== 'undefined' && window.wisFirst ) ? window.wisFirst.chance : Math.random;\n" + own, loader: 'js' }; }); } };
  // what a waiting scene shares with its little helpers is written twice, because of a flaw in the engine of Safari: see twice.mjs
  const rules = await readFile(join(root, 'tsconfig.json'), 'utf8');
  // phones: whatever the family still has in a drawer. The TV page: a laptop with a reasonably new browser. Solo: both of them in one page, on one phone
  const page = (name, target) => build({
    entryPoints: { [name]: join(root, `src/${name}/main.ts`) },
    bundle: true, format: 'esm', splitting: true, minify: !dev, sourcemap: dev ? 'inline' : false, target,
    outdir: join(web, 'a'), entryNames: '[name]-[hash]', chunkNames: 'c-[hash]', assetNames: '[name]-[hash]', metafile: true,
    loader: { '.woff2': 'file', '.svg': 'text', '.png': 'file', '.jpg': 'file' }, define: { __DEV__: String(dev), __BUILD__: JSON.stringify(stamp) }, logLevel: 'warning', legalComments: 'none',
    supported: { destructuring: true, /* it works everywhere we go; the tool frets about one rare corner of it */ 'exponent-operator': false /* the same powers on every phone */ },
    plugins: [scan, css2, three, twiceIn(join(root, 'src'), rules, dev)], external: ['/fonts/*', '/audio/*'], // served from public/ as they are
  });
  const old = ['es2019', 'safari12', 'chrome70', 'firefox68'], stamp = await audioStamp(), all = await Promise.all([page('phone', old), page('stage', ['es2022', 'safari15.4', 'chrome100']), page('solo', old), page('phones', old)]);
  const res = { metafile: { outputs: Object.assign({}, ...all.map(r => r.metafile.outputs)) } };
  const files = Object.entries(res.metafile.outputs);
  for (const f of await readdir(join(web, 'a'))) if (f.endsWith('.js')) { const left = doubts(await readFile(join(web, 'a', f), 'utf8')); if (left.length) { left.slice(0, 9).forEach(q => console.error('  ' + q.slice(0, 200))); throw new Error(`${f} has ${left.length} places that the engine of Safari could be wrong about, see tools/twice.mjs. (With --dev the names are still in there.)`); } }
  const find = (name, ext) => { const f = files.find(([p, o]) => o.entryPoint?.endsWith(name) || (p.endsWith(ext) && p.includes('/' + name.split('/').at(-2) + '-') && ext === '.css')); return f && '/a/' + f[0].split('/').at(-1); };
  const js = { phone: find('src/phone/main.ts', '.js'), stage: find('src/stage/main.ts', '.js'), solo: find('src/solo/main.ts', '.js'), phones: find('src/phones/main.ts', '.js') };
  // on the TV page the shared dice have to be on the table before anything else reaches for them, so this goes straight into the page
  const first = (await build({ entryPoints: [join(root, 'src/stage/first.ts')], bundle: true, format: 'iife', minify: true, write: false, target: ['es2022', 'safari15.4', 'chrome100'], logLevel: 'warning' })).outputFiles[0].text.trim();
  const css = {};
  for (const [p, o] of files) if (o.entryPoint && o.cssBundle) css[/src\/(\w+)\//.exec(o.entryPoint)[1]] = '/a/' + o.cssBundle.split('/').at(-1);
  if (existsSync(join(root, 'public'))) await cp(join(root, 'public'), web, { recursive: true, filter: f => !f.endsWith('/audio/sfx') });
  // all the little sound effects travel as one file
  const fx = join(root, 'public/audio/sfx'), bank = join(web, 'audio/bank.json');
  if (existsSync(fx) && existsSync(bank)) {
    const at = {}, parts = []; let n = 0; for (const f of (await readdir(fx)).sort()) { const b = await readFile(join(fx, f)); at[f] = [n, b.length]; parts.push(b); n += b.length; }
    const all = Buffer.concat(parts), f = `sfx-${createHash('sha1').update(all).digest('hex').slice(0, 8)}.bin`; await writeFile(join(web, 'audio', f), all);
    await writeFile(bank, JSON.stringify({ ...JSON.parse(await readFile(bank, 'utf8')), pack: { f, at } }));
  }
  // packs of spoken lines are named after what is in them: a page that is still open from an earlier version must never read the old places in a new pack
  const talk = join(web, 'audio/voice'), book = join(talk, 'voice.json');
  if (existsSync(book)) {
    const man = JSON.parse(await readFile(book, 'utf8')), as = {};
    for (const f of await readdir(talk)) if (/^l-.+\.bin$/.test(f)) { const n = f.slice(0, -4), to = `${n}.${createHash('sha1').update(await readFile(join(talk, f))).digest('hex').slice(0, 6)}`; await rename(join(talk, f), join(talk, to + '.bin')); as[n] = to; }
    for (const c of Object.values(man.lines)) c[0] = as[c[0]] ?? c[0];
    await writeFile(book, JSON.stringify(man));
  }
  for (const [page, file] of [['phone', 'index.html'], ['stage', 'tv.html'], ['solo', 'solo.html'], ['phones', 'phones.html']]) {
    let html = await readFile(join(root, 'src', page, 'index.html'), 'utf8');
    html = html.replace('<!--css-->', css[page] ? `<link rel="stylesheet" href="${css[page]}">` : '').replace('<!--js-->', () => (page === 'stage' ? `<script>${first}</script>\n` : '') + `<script type="module" src="${js[page]}" onerror="boot()"></script>`);
    await writeFile(join(web, file), html);
  }
  await writeFile(join(web, '_headers'), '/a/*\n  Cache-Control: public, max-age=31536000, immutable\n/audio/*\n  Cache-Control: public, max-age=604800\n/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n');
  if (!dev) for (const [p, o] of files) if (o.bytes > 60000) console.log(p.split('/').at(-1), Math.round(o.bytes / 1024) + ' KB');
}
if (want('server')) await build({ entryPoints: [join(root, 'src/server/node.ts')], bundle: true, platform: 'node', format: 'esm', target: 'node20', outfile: join(out, 'server.mjs'), logLevel: 'warning', banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" } });
if (want('worker')) await build({ entryPoints: { worker: join(root, 'src/server/worker.ts'), front: join(root, 'src/server/front.ts') }, bundle: true, format: 'esm', target: 'es2022', outdir: out, minify: true, logLevel: 'warning', external: ['cloudflare:*'] });

async function size(d) { let n = 0; for (const f of await readdir(d)) { const s = await stat(join(d, f)); n += s.isDirectory() ? await size(join(d, f)) : s.size; } return n; }
console.log('built', only || 'all', Math.round(await size(out) / 1024) + ' KB total', createHash('sha1').update(String(Date.now())).digest('hex').slice(0, 6));
