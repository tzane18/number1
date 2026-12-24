// Sends the built game to Cloudflare Pages without needing the wrangler command line to be logged in.
//   node tools/deploy/pages.mjs list                 prints a compact description of every file (see docs/DEPLOY.md)
//   node tools/deploy/pages.mjs upload <token file>  uploads whatever Cloudflare does not have yet
//   node tools/deploy/pages.mjs folder <dir>         puts the whole site into one folder, ready for wrangler pages deploy
//   node tools/deploy/pages.mjs keep <old build>     adds the files of the last version that are gone, so that a page that is still open finds them (before list)
//
// Pages asks for a list of path -> hash, then for the files. The hash is only a name for the content, so instead of
// hashing every file we use sha256(group stamp + path), where the stamp is a digest of the whole group. That way the
// list can be rebuilt from a few hundred characters, and a group that has not changed is never sent twice.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), web = join(process.env.WIS_OUT || join(root, 'dist'), 'web'), [cmd, tokenFile] = process.argv.slice(2);
const sha = s => createHash('sha256').update(s).digest('hex'), SKIP = new Set(['/_headers', '/_routes.json', '/_worker.js']);
const files = []; (function walk(d, at) { for (const f of readdirSync(d).sort()) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p, at + f + '/'); else if (!SKIP.has(at + f)) files.push(at + f); } })(web, '/');
const groups = {}; for (const f of files) { const dir = f.slice(0, f.lastIndexOf('/') + 1); (groups[dir] ??= []).push(f.slice(dir.length)); }
const stamp = {}; for (const [d, l] of Object.entries(groups)) { const h = createHash('sha256'); for (const f of l) h.update(f).update(readFileSync(join(web, d, f))); stamp[d] = h.digest('hex').slice(0, 10); }
const hashOf = f => { const d = f.slice(0, f.lastIndexOf('/') + 1); return sha(stamp[d] + f).slice(0, 32); };
const TYPE = { html: 'text/html; charset=utf-8', js: 'application/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2', mp3: 'audio/mpeg', bin: 'application/octet-stream', webmanifest: 'application/manifest+json', txt: 'text/plain; charset=utf-8', ico: 'image/x-icon' };

/** only these reach the code; everything else is a plain file, which is free */
const ROUTES = '{"version":1,"include":["/ws/*","/health"],"exclude":[]}';

if (cmd === 'folder') {
  if (!tokenFile || existsSync(tokenFile)) { console.error('Name a folder that does not exist yet.'); process.exit(1); }
  cpSync(web, tokenFile, { recursive: true }); cpSync(join(web, '..', 'front.js'), join(tokenFile, '_worker.js')); writeFileSync(join(tokenFile, '_routes.json'), ROUTES); console.log(`${files.length} files in ${tokenFile}`);
} else if (cmd === 'keep') {
  const old = join(tokenFile, 'web'), note = d => join(d, 'kept.json'), older = new Set(existsSync(note(tokenFile)) ? JSON.parse(readFileSync(note(tokenFile), 'utf8')) : []), kept = [];
  const walk = d => { for (const f of readdirSync(join(old, d))) { const p = d + '/' + f; if (statSync(join(old, p)).isDirectory()) walk(p); else if (!older.has(p) && !existsSync(join(web, p))) { mkdirSync(join(web, d), { recursive: true }); cpSync(join(old, p), join(web, p)); kept.push(p); } } }; for (const d of ['a', 'audio']) walk(d);
  writeFileSync(note(join(web, '..')), JSON.stringify(kept)); console.log(`${kept.length} files of the last version stay for one more update`);
} else if (cmd === 'list') {
  // "n-aa.bin n-ab.bin" becomes "n-*.bin:aa ab", and "m-0.bin m-1.bin … m-99.bin" becomes "m-*.bin:0..99"
  const short = l => { const fam = new Map(); for (const f of l) { const m = /^(\w)-(.+)\.bin$/.exec(f), k = m ? `${m[1]}-*.bin` : ''; (fam.get(k) ?? fam.set(k, []).get(k)).push(m ? m[2] : f); } const run = v => { const n = v.map(Number); return v.length > 9 && Math.max(...n) === v.length - 1 && new Set(n).size === v.length ? '0..' + (v.length - 1) : v.join(' '); }; return [...fam].map(([k, v]) => k + ':' + run(v)).join('|'); };
  console.log(JSON.stringify(Object.fromEntries(Object.entries(groups).map(([d, l]) => [d, [stamp[d], short(l)]]))));
  console.log('check', files.length, sha(files.map(f => f + hashOf(f)).sort().join('\n')).slice(0, 16));
} else if (cmd === 'upload') {
  const jwt = readFileSync(tokenFile, 'utf8').trim(), tmp = mkdtempSync(join(tmpdir(), 'wis-up-'));
  const api = (path, body) => { const f = join(tmp, 'body.json'); writeFileSync(f, JSON.stringify(body)); const cfg = join(tmp, 'curl.cfg'); writeFileSync(cfg, `header = "Authorization: Bearer ${jwt}"\nheader = "Content-Type: application/json"\n`, { mode: 0o600 }); for (let t = 0; ; t++) { try { const r = JSON.parse(execFileSync('curl', ['-sS', '-m', '180', '-K', cfg, '--data-binary', '@' + f, 'https://api.cloudflare.com/client/v4' + path], { maxBuffer: 1 << 26 }).toString()); if (!r.success) throw new Error(JSON.stringify(r.errors)); return r.result; } catch (e) { if (t >= 3) throw e; console.log('retrying', String(e.message).slice(0, 200)); execFileSync('sleep', [String(2 ** t)]); } } };
  try {
    const all = files.map(f => ({ f, hash: hashOf(f), bytes: statSync(join(web, f)).size })), missing = new Set(api('/pages/assets/check-missing', { hashes: all.map(x => x.hash) })), todo = all.filter(x => missing.has(x.hash));
    console.log(`${all.length} files, ${todo.length} to send, ${(todo.reduce((s, x) => s + x.bytes, 0) / 1048576).toFixed(1)} MB`);
    for (let i = 0; i < todo.length;) { const batch = []; let n = 0; while (i < todo.length && (batch.length === 0 || (n + todo[i].bytes < 12e6 && batch.length < 400))) { n += todo[i].bytes; batch.push(todo[i++]); } api('/pages/assets/upload', batch.map(x => ({ key: x.hash, value: readFileSync(join(web, x.f)).toString('base64'), metadata: { contentType: TYPE[x.f.split('.').pop()] ?? 'application/octet-stream' }, base64: true }))); console.log(`sent ${i} of ${todo.length}`); }
    api('/pages/assets/upsert-hashes', { hashes: all.map(x => x.hash) }); console.log('uploaded');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
