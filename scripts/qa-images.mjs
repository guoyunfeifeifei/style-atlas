import fs from 'node:fs';
import path from 'node:path';

const base = path.resolve(process.argv[2] ?? '.');
const styles = JSON.parse(fs.readFileSync(path.join(base, 'data', 'styles.final.json'), 'utf8'));
const STOP = new Set(['the','and','with','from','for','art','arts','style','styles','painting','paintings','artwork','artist','photo','photograph','photography','image','picture','portrait','museum','collection','century','early','late','modern','work','works','file','of','in','on','at','by','a','an','de','la','le','el','und','der','die','das','no','study','view','scene','series']);
const tokens = s => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w));
const BLACK = /(logo|icon|flag|coat[_ ]of[_ ]arms|diagram|chart|graph|signature|seal\b|coin\b|banknote|stamp\b|wikidata|commons|disambig|placeholder|question[_ ]mark|screenshot of|edit icon|symbol)/i;

const weak = [], suspect = [], tiny = [], dupPages = new Map();
for (const s of styles) {
  if (!s.image?.file) continue;
  const nameT = new Set([...tokens(s.en), ...tokens((s.aliases||[]).join(' '))]);
  const titleT = tokens((s.image.title || '') + ' ' + (s.image.query || ''));
  let overlap = 0;
  for (const t of titleT) if (nameT.has(t)) overlap++;
  if (overlap === 0) weak.push({ id: s.id, en: s.en, zh: s.zh, title: s.image.title, query: s.image.query, source: s.image.source });
  if (BLACK.test(s.image.title || '')) suspect.push({ id: s.id, en: s.en, title: s.image.title });
  try {
    const st = fs.statSync(path.join(base, s.image.file));
    if (st.size < 12000) tiny.push({ id: s.id, en: s.en, size: st.size, file: s.image.file });
  } catch { tiny.push({ id: s.id, en: s.en, size: 0, file: s.image.file }); }
  if (s.image.page) {
    const k = s.image.page;
    if (!dupPages.has(k)) dupPages.set(k, []);
    dupPages.get(k).push(s.en);
  }
}
const dups = [...dupPages.entries()].filter(([, v]) => v.length > 1).map(([page, names]) => ({ page, names }));

const report = {
  total: styles.length,
  with_image: styles.filter(s => s.image?.file).length,
  weak_count: weak.length,
  suspect_count: suspect.length,
  tiny_count: tiny.length,
  duplicate_pages: dups.length,
  weak, suspect, tiny, dups
};
fs.writeFileSync(path.join(base, 'data', 'image-qa.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({ total: report.total, with_image: report.with_image, weak: weak.length, suspect: suspect.length, tiny: tiny.length, duplicate_pages: dups.length }, null, 2));
console.log('\nWEAK SAMPLE:');
for (const w of weak.slice(0, 30)) console.log('-', w.en, '|', w.title, '|', w.query);