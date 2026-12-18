import fs from 'node:fs';
import path from 'node:path';
const base = path.resolve(process.argv[2] ?? '.');
// Convert positional arrays in raw files to objects (in place), so future merges don't depend on merge.mjs's converter
const dir = base + '/data/raw';
const POS = ['id','en','zh','aliases','domain','kind','category','era','origin','def_zh','def_en','cues','refs','prompt','img_q','wiki','related','tags'];
let converted = 0;
for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.json'))) {
  const p = dir + '/' + f;
  const data = JSON.parse(fs.readFileSync(p, 'utf8'));
  if (!Array.isArray(data) || !data.length || !Array.isArray(data[0])) continue;
  const out = data.map(row => {
    const o = {};
    POS.forEach((k, i) => {
      let v = row[i];
      if (['aliases','cues','refs','related','tags'].includes(k) && typeof v === 'string') v = v.split('|').map(x => x.trim()).filter(Boolean);
      o[k] = v;
    });
    o.sub = '';
    return o;
  });
  fs.writeFileSync(p, JSON.stringify(out, null, 1), 'utf8');
  converted++;
  console.log('converted', f, out.length);
}
console.log('files converted', converted);