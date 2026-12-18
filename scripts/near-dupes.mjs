import fs from 'node:fs';
import path from 'node:path';
const base = path.resolve(process.argv[2] ?? '.');
const a = JSON.parse(fs.readFileSync(base + '/data/styles.merged.json', 'utf8'));
const norm = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const stop = new Set(['the','of','and','a','an','in']);
const toks = s => new Set(norm(s).split(' ').filter(w => w && !stop.has(w)));
const rows = a.map(x => ({ id: x.id, en: x.en, zh: x.zh, t: toks(x.en) }));
const pairs = [];
for (let i = 0; i < rows.length; i++) {
  for (let j = i + 1; j < rows.length; j++) {
    const A = rows[i].t, B = rows[j].t;
    let inter = 0;
    for (const w of A) if (B.has(w)) inter++;
    if (inter === 0) continue;
    const uni = A.size + B.size - inter;
    const jac = inter / uni;
    const contains = inter === Math.min(A.size, B.size);
    if (jac >= 0.6 || (contains && Math.min(A.size, B.size) >= 2)) pairs.push({ a: rows[i].en, b: rows[j].en, jac: +jac.toFixed(2), aZh: rows[i].zh, bZh: rows[j].zh });
  }
}
pairs.sort((x, y) => y.jac - x.jac);
fs.writeFileSync(base + '/data/near-duplicates.json', JSON.stringify(pairs, null, 2), 'utf8');
console.log('pairs', pairs.length);
console.log(pairs.slice(0, 70).map(p => p.jac + '  ' + p.a + ' [' + p.aZh + ']  <->  ' + p.b + ' [' + p.bZh + ']').join('\n'));