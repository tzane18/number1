// Look at the ready made characters:   node tools/stars.mjs [ids or files, "fox shark" or "one"] [--out=/tmp/stars.png] [--small]
// The big picture is what the stage shows: the real card, the real eyes, noodle limbs and shoes. The small one is the tile on a phone.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), root = resolve(fileURLToPath(import.meta.url), '../..'), argv = process.argv.slice(2), ids = argv.filter(a => !a.startsWith('--')).flatMap(a => a.split(/[ ,]+/)), opt = k => argv.find(a => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=');
const files = readdirSync(root + '/src/content/stars').filter(f => f.endsWith('.ts') && !['paper.ts', 'index.ts'].includes(f)).map(f => f.slice(0, -3)), mine = ids.filter(i => files.includes(i)), use = mine.length ? mine : files;
const code = `import { cut } from './src/content/stars/paper'; import { papercut } from './src/shared/papercut'; import { eye } from './src/phone/mini'; import { bodyOf } from './src/shared/body'; import { cleanDoodle } from './src/shared/doodle';
${use.map((f, i) => `import * as f${i} from './src/content/stars/${f}';`).join('\n')}
const all = [${use.map((_, i) => `...Object.values(f${i}).filter(Array.isArray).flat()`).join(', ')}], want = ${JSON.stringify(ids.filter(i => !files.includes(i)))}, list = want.length ? want.map(i => all.find(s => s.id === i) ?? { id: i + '?', missing: 1 }) : all, small = ${argv.includes('--small')};
const SHOES = ['#e5342b', '#2563d9', '#ffc61a', '#23994a', '#8a3fd1', '#ff7f1f', '#f56fae', '#0f9b9b'], notes = [];
document.body.style.cssText = 'margin:0;padding:14px;background:#fff6e2;font:600 17px sans-serif;display:grid;grid-template-columns:repeat(' + (small ? 8 : Math.min(4, Math.max(1, list.length))) + ',max-content);gap:12px';
list.forEach((s, n) => { const box = document.createElement('div'); box.style.cssText = 'text-align:center;background:' + ['#8fc46a', '#d8894e', '#6aa8c9', '#b98ad0'][n % 4] + ';border-radius:14px;padding:8px'; document.body.append(box);
  if (s.missing) { box.textContent = s.id; return; }
  try {
    const raw = cut(s), d = cleanDoodle(raw), k = papercut(d, small ? 160 : 512), pts = d.s.reduce((a, q) => a + q.p.length / 2, 0), b = bodyOf(d); notes.push([s.id, d.s.length + ' pieces', pts + ' points', JSON.stringify(d).length + ' letters', 'aspect ' + k.aspect.toFixed(2), 'heft ' + b.heft.toFixed(2), JSON.stringify(cleanDoodle(raw)) === JSON.stringify(raw) ? '' : 'CHANGED BY CLEANING']);
    if (small) { const c = k.still, g = c.getContext('2d'); for (const e of k.eyes) eye(g, e.x * c.width, (1 - e.y) * c.height, e.r * c.height, 0.1, 0.4); c.style.cssText = 'height:104px;max-width:112px;object-fit:contain'; box.append(c, document.createElement('br'), s.name); return; }
    const W = 330, H = 400, c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; c.style.cssText = 'width:' + W + 'px;height:' + H + 'px;display:block'; const g = c.getContext('2d'); g.scale(2, 2); g.lineCap = 'round';
    let h = Math.sqrt(1.75 / k.aspect), w = h * k.aspect; const q = Math.min(1, 2.05 / w, 1.95 / h); h *= q * 148; w *= q * 148; const leg = 0.62 * 148 * 0.86, fy = H - 26, by = fy - leg, bx = W / 2, shoe = SHOES[n % 8];
    for (const [i, l] of k.legs.entries()) { const x = bx + (l.x - 0.5) * w, y = by - l.y * h; g.strokeStyle = '#1d1a26'; g.lineWidth = 9; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (i ? 5 : -5), fy - 40, x, fy); g.stroke(); g.fillStyle = shoe; g.lineWidth = 3; g.beginPath(); g.ellipse(x + (i ? 7 : -7), fy + 4, 21, 12, 0, 0, 7); g.fill(); g.stroke(); }
    g.drawImage(k.still, bx - w / 2, by - h, w, h);
    for (const e of k.eyes) eye(g, bx + (e.x - 0.5) * w, by - e.y * h, e.r * h, 0.2, 0.35);
    for (const [i, a] of k.arms.entries()) { const o = i ? 1 : -1, x = bx + (a.x - 0.5) * w, y = by - a.y * h; g.strokeStyle = '#1d1a26'; g.lineWidth = 9; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + o * 34, y + 8, x + o * 32, y + 48); g.stroke(); g.fillStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(x + o * 32, y + 56, 13, 0, 7); g.fill(); g.stroke(); }
    box.append(c, s.name); const t = document.createElement('div'); t.style.cssText = 'font:italic 14px sans-serif'; t.textContent = s.says; box.append(t);
  } catch (e) { box.textContent = s.id + ': ' + e.message; notes.push([s.id, 'BROKEN', e.message]); }
}); window.notes = notes;`;
const js = (await build({ stdin: { contents: code, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'iife', logLevel: 'error' })).outputFiles[0].text;
const b = await chromium.launch(); try { const p = await b.newPage({ viewport: { width: 1480, height: 900 } }); p.on('pageerror', e => console.log('error', e.message)); await p.setContent('<!doctype html><body></body>'); await p.addScriptTag({ content: js }); await p.waitForTimeout(200);
  const box = await p.evaluate(() => { let r = 0, u = 0; for (const e of document.body.children) { const q = e.getBoundingClientRect(); if (e.tagName === 'DIV') { r = Math.max(r, q.right); u = Math.max(u, q.bottom); } } return { x: 0, y: 0, width: Math.ceil(r + 14), height: Math.ceil(u + 14) }; });
  await p.setViewportSize({ width: Math.max(300, box.width), height: Math.max(200, box.height) }); await p.screenshot({ path: resolve(opt('out') ?? '/tmp/stars.png'), clip: box }); for (const n of await p.evaluate(() => window.notes ?? [])) console.log(n.join('  ')); console.log('picture: ' + resolve(opt('out') ?? '/tmp/stars.png')); } finally { await b.close(); }
