import fs from 'node:fs';
import path from 'node:path';
const base = path.resolve(process.argv[2] ?? '.');
const finalPath = base + '/data/styles.final.json';
const resultsPath = base + '/data/styles.images.json';
const styles = JSON.parse(fs.readFileSync(finalPath, 'utf8'));
let results = {};
try { results = JSON.parse(fs.readFileSync(resultsPath, 'utf8')); } catch {}

const exts = ['.jpg', '.jpeg', '.png', '.webp'];
let fixed = 0, dropped = 0;
for (const s of styles) {
  const f = s.image?.file;
  if (!f) continue;
  if (fs.existsSync(path.join(base, f))) continue;
  const stem = f.replace(/\.[^.]+$/, '');
  const alt = exts.map(e => stem + e).find(p => fs.existsSync(path.join(base, p)));
  if (alt) {
    s.image.file = alt;
    s.image.thumb = alt;
    if (results[s.id]?.image) { results[s.id].image.file = alt; results[s.id].image.thumb = alt; }
    fixed++;
  } else {
    s.image = null;
    s.image_status = 'missing-file';
    if (results[s.id]) { results[s.id].image = null; results[s.id].status = 'missing-file'; }
    dropped++;
  }
}
fs.writeFileSync(finalPath, JSON.stringify(styles, null, 2), 'utf8');
fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2), 'utf8');
console.log(JSON.stringify({ fixed, dropped, with_image: styles.filter(s => s.image?.file).length, total: styles.length }, null, 2));