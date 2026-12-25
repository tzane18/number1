// Random scenes in the style of the game: they wait, take turns, start helpers, change what the helpers look at and jump out of the middle.
// Every little function writes down what it sees, so two versions of the same scene can be compared. Used by twice.test.mjs and tools/engine.mjs
export function scenes(seed, short = false) {
  let a = seed >>> 0; const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = l => l[Math.floor(rnd() * l.length)], int = (x, y) => x + Math.floor(rnd() * (y - x + 1)), chance = p => rnd() < p; let id = 0, left = int(16, 40);
  const long = () => { const n = chance(0.45) ? int(1, 25) : chance(0.7) ? int(60, 160) : int(250, 500); return short ? Math.ceil(n / 14) : n; };
  const reads = c => { const l = [...new Set(c.vars.filter(() => chance(0.6)).slice(-6).map(v => v.n))]; if (c.me) l.push('this.name'); if (c.fns.length && chance(0.4)) l.push(pick(c.fns) + '(1)'); return (l.length ? l : ['0']).join(', '); };
  const lets = c => c.vars.filter((v, i) => v.k === 'let' && c.vars.findLastIndex(w => w.n === v.n) === i), all = (q, l) => q.map(b => b.join('\n')).join(l), inside = (c, n, more) => block({ ...c, depth: c.depth + 1, own: false, ...more }, n);
  const jump = c => `if (mk(${id}) % ${int(2, 5)} === 0) ${chance(0.5) ? `{ see(${id}, 3); ` : '{ '}${c.loop ? pick(['continue', 'break']) + (c.label && chance(0.5) ? ' ' + c.label : '') : 'return' + (chance(0.5) ? ` mk(${id})` : '')}; }`;
  /** a new variable; now and then it takes the name of another one, which is only fair at the very beginning of a block (and never in the body of a function: there are its arguments) */
  const name = (c, k, first) => { const old = first && !c.own && c.vars.length && chance(0.4) ? pick(c.vars).n : null, n = old && /^[clkp]\d+$/.test(old) ? old : k[0] + id; c.vars = [...c.vars, { n, k }]; return n; };

  function block(c0, n) {
    const c = { ...c0, vars: [...c0.vars], fns: [...c0.fns], calls: [...c0.calls] }, out = [];
    for (let i = 0; i < n && left > 0; i++) {
      left--; const w = rnd(), me = ++id, deep = c.depth < 4;
      if (w < 0.10) out.push(`const ${name(c, 'const', !i)} = mk(${me});`);
      else if (w < 0.21) {
        const q = rnd(); if (q < 0.5) out.push(`let ${name(c, 'let', !i)} = mk(${me});`); else if (q < 0.65) out.push(`let ${name(c, 'let', !i)};`); else if (q < 0.8) { c.vars.push({ n: 'l' + me, k: 'let' }, { n: 'm' + me, k: 'let' }); out.push(chance(0.5) ? `let { l${me}, x: m${me} = 5 } = { l${me}: mk(${me}) };` : `let [l${me}, m${me} = mk(7)] = [mk(${me})];`); }
        else { c.vars.push({ n: 'l' + me, k: 'let' }, { n: 'm' + me, k: 'let' }); out.push(`let l${me} = mk(${me}), m${me} = l${me} + 1;`); }
      }
      else if (w < 0.29) { const l = lets(c); if (l.length) { const v = pick(l).n, q = rnd(); out.push(q < 0.6 ? `${v} = mk(${me});` : q < 0.7 ? `${v}++;` : q < 0.8 ? `[${v}] = [mk(${me})];` : q < 0.9 && c.calls.length ? `${v} = await ${pick(c.calls)}(mk(${me}));` : `${v} += mk(${me});`); } }
      else if (w < 0.38) { const l = lets(c), wr = l.length && chance(0.4) ? ` if (n === ${int(2, 40)}) ${pick(l).n} = mk(${me});` : ''; out.push(`{ let n = 0; during(() => { n++; see(${me}, ${reads(c)});${wr} return n > ${long() * int(1, 4)}; }); }`); }
      else if (w < 0.55) { const l = lets(c), wr = l.length && chance(0.35) ? ` if (t${me} === ${int(2, 40)}) ${pick(l).n} = mk(${me});` : ''; out.push(`let t${me} = 0; await loop(() => { t${me}++; see(${me}, ${reads(c)});${wr} return t${me} > ${long()}; });`); }
      else if (w < 0.60) out.push(`await steps(${long()});`);
      else if (w < 0.65) { if (chance(0.35)) out.push(jump(c)); }
      else if (w < 0.68) { out.push(`function f${me}(n) { see(${me}, ${reads({ ...c, me: false })}); return n + 1; }`); c.fns.push('f' + me); }
      else if (w < 0.80 && deep) {
        const q = rnd(), v = 'k' + me, label = chance(0.3) ? 'o' + me : null, in1 = { loop: true, label: label ?? c.label, vars: [...c.vars, { n: v, k: 'const' }] }, tag = label ? label + ': ' : '';
        if (q < 0.3) out.push(`${tag}for (let ${v} = 0${chance(0.3) ? `, z${me} = 3` : ''}; ${v} < ${int(2, 4)}; ${v}++) {\n${inside(c, int(2, 6), in1).join('\n')}\n}`);
        else if (q < 0.5) out.push(`${tag}for (const ${v} of [mk(1), mk(2), mk(3)]) {\n${inside(c, int(2, 6), in1).join('\n')}\n}`);
        else if (q < 0.62) out.push(`${tag}for (const [${v}, { y: y${me} }] of [[mk(1), { y: 2 }], [mk(3), { y: 4 }]]) {\nsee(${me}, y${me});\n${inside(c, int(2, 5), { ...in1, vars: [...in1.vars, { n: 'y' + me, k: 'const' }] }).join('\n')}\n}`);
        else if (q < 0.72) out.push(`for (const ${v} of [mk(1), mk(2)]) await loop(() => { see(${me}, ${v}); return mk(${me}) % 7 === 0; });`);
        else if (q < 0.86) out.push(`let w${me} = 3; ${tag}while (w${me}-- > 0) {\n${inside(c, int(2, 6), { ...in1, vars: c.vars }).join('\n')}\n}`);
        else out.push(`let w${me} = 2; ${tag}do {\n${inside(c, int(2, 5), { ...in1, vars: c.vars }).join('\n')}\n} while (w${me}-- > 0);`);
      }
      else if (w < 0.85 && deep) out.push(`if (mk(${me}) % ${int(2, 3)}) {\n${all([inside(c, int(2, 5))], '')}\n}${chance(0.4) ? ` else {\n${inside(c, int(1, 4)).join('\n')}\n}` : ''}`);
      else if (w < 0.90 && deep) out.push(`${chance(0.6) ? 'void' : 'await'} (async ${chance(0.4) ? `p${me}` : '()'} => {\n${inside(c, int(2, 5), { loop: false, label: null, own: true }).join('\n')}\n})(mk(${me}));`);
      else if (w < 0.93 && deep) { out.push(`const h${me} = async p${me} => {\n${inside(c, int(2, 5), { loop: false, label: null, own: true, vars: [...c.vars, { n: 'p' + me, k: 'let' }] }).join('\n')}\nreturn mk(p${me});\n};`); c.calls.push('h' + me); }
      else if (w < 0.96 && c.calls.length) out.push(`${chance(0.4) ? `${chance(0.5) ? 'const' : 'let'} ${name(c, 'const', false)} = await` : chance(0.7) ? 'await' : 'void'} ${pick(c.calls)}(mk(${me}));`);
      else if (w < 0.98 && deep) out.push(`try {\n${inside(c, int(1, 4)).join('\n')}\n} ${chance(0.5) ? 'catch { see(1, 1); }' : `finally { see(${me}, 1); }`}`);
      else if (deep) out.push(`switch (mk(${me}) % 3) { case 0: {\n${inside(c, 3, { loop: false, label: null, stop: true }).filter(q => !/\breturn( mk\(\d+\))?; }$/.test(q)).join('\n')}\nbreak; } case 1: {\n${inside(c, 2, { loop: false, label: null }).join('\n')}\n} default: see(${me}, 2); }`);
    }
    return out;
  }
  const fns = [], calls = [], base = { vars: [], fns: [], calls: [], depth: 1, me: false, loop: false, label: null, own: true };
  for (let i = 0, n = int(1, 3); i < n; i++) { const keep = left; left = int(6, 14); fns.push(`async function scene${i}(p${i}) {\n${block({ ...base, vars: [{ n: 'p' + i, k: 'let' }], calls: [...calls] }, 9).join('\n')}\n}`); calls.push('scene' + i); left = keep; }
  if (chance(0.6)) { const keep = left; left = int(6, 14); fns.push(`class Act { constructor(n) { this.name = n; } async go(q) {\n${block({ ...base, vars: [{ n: 'q', k: 'let' }], calls: [...calls], me: true }, 9).join('\n')}\n} }\nconst act = v => new Act(v).go(v + 1);`); left = keep; calls.push('act'); }
  return `'use strict';\n${fns.join('\n')}\nasync function main() {\n${block({ ...base, calls: [...calls] }, 14).join('\n')}\n}\nasync function again() { ${calls.map(q => `for (const v of [mk(1), mk(2), mk(3)]) await ${q}(v);`).join(' ')} }\nstart(async () => { await main(); await again(); });`;
}
