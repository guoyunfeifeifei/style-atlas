import fs from 'node:fs';
import path from 'node:path';
const base = path.resolve(process.argv[2] ?? '.');
const dataDir = path.join(base, 'data');
const styles = JSON.parse(fs.readFileSync(path.join(dataDir, 'styles.merged.json'), 'utf8'));
let results = {};
try { results = JSON.parse(fs.readFileSync(path.join(dataDir, 'styles.images.json'), 'utf8')); } catch {}
const final = styles.map(s => {
  const r = results[s.id];
  return { ...s, image: r?.image || null, image_status: r?.status || 'pending' };
});
fs.writeFileSync(path.join(dataDir, 'styles.final.json'), JSON.stringify(final, null, 2), 'utf8');
console.log(JSON.stringify({ entries: final.length, with_image: final.filter(s => s.image?.file).length }, null, 2));