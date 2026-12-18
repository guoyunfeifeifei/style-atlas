import fs from 'node:fs';
import path from 'node:path';
const base = path.resolve(process.argv[2] ?? '.');
const file = base + '/data/styles.merged.json';
const styles = JSON.parse(fs.readFileSync(file, 'utf8'));
const PAIRS = [
  ['Aboriginal Dot Painting', 'Aboriginal Australian Dot Painting'],
  ['X-Ray Style', 'Aboriginal X-Ray Style'],
  ['Sepik Art', 'Sepik River Art'],
  ['Tapa Cloth', 'Tapa Cloth (Ngatu)'],
  ['Perpendicular Gothic', 'English Perpendicular Gothic'],
  ['AI-generated Photography', 'AI photography'],
  ['Y2K Chrome', 'Chrome Y2K']
];
const uniq = a => [...new Set(a.filter(Boolean))];
const longer = (a, b) => (b || '').length > (a || '').length ? b : a;
const byEn = new Map(styles.map(s => [s.en, s]));
const removed = new Map();
const log = [];
for (const [keepEn, dropEn] of PAIRS) {
  const keep = byEn.get(keepEn);
  const drop = byEn.get(dropEn);
  if (!keep || !drop) { log.push({ keepEn, dropEn, status: 'missing', keep: !!keep, drop: !!drop }); continue; }
  keep.aliases = uniq([...(keep.aliases || []), drop.en, ...(drop.aliases || [])]).filter(x => x !== keep.en);
  keep.domains = uniq([...(keep.domains || [keep.domain]), ...(drop.domains || [drop.domain])]);
  keep.categories = uniq([...(keep.categories || [keep.category]), ...(drop.categories || [drop.category])]);
  keep.cues = uniq([...(keep.cues || []), ...(drop.cues || [])]).slice(0, 8);
  keep.refs = uniq([...(keep.refs || []), ...(drop.refs || [])]).slice(0, 8);
  keep.tags = uniq([...(keep.tags || []), ...(drop.tags || [])]).slice(0, 10);
  keep.related = uniq([...(keep.related || []), ...(drop.related || []), drop.id]).filter(x => x !== keep.id);
  keep.def_zh = longer(keep.def_zh, drop.def_zh);
  keep.def_en = longer(keep.def_en, drop.def_en);
  keep.prompt = longer(keep.prompt, drop.prompt);
  keep.era = longer(keep.era, drop.era);
  keep.origin = longer(keep.origin, drop.origin);
  keep.wiki = keep.wiki || drop.wiki;
  keep.img_q = longer(keep.img_q, drop.img_q);
  removed.set(drop.id, keep.id);
  log.push({ keepEn, dropEn, status: 'merged' });
}
let out = styles.filter(s => !removed.has(s.id));
for (const s of out) {
  s.related = uniq((s.related || []).map(r => removed.get(r) || r)).filter(r => r !== s.id);
  if (/^[a-z]/.test(s.en)) s.en = s.en[0].toUpperCase() + s.en.slice(1);
}
fs.writeFileSync(file, JSON.stringify(out, null, 2), 'utf8');
fs.writeFileSync(base + '/data/pair-merge-report.json', JSON.stringify({ before: styles.length, after: out.length, log }, null, 2), 'utf8');
console.log(JSON.stringify({ before: styles.length, after: out.length, removed: removed.size, log }, null, 2));