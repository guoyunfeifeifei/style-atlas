import fs from 'node:fs';
import path from 'node:path';

const base = path.resolve(process.argv[2] ?? '.');
const styles = JSON.parse(fs.readFileSync(path.join(base, 'data', 'styles.final.json'), 'utf8'));
const problems = [];
const missingFiles = [];
const smallFiles = [];
let totalBytes = 0;

for (const s of styles) {
  if (!s.en || !s.zh) problems.push(['missing name', s.id]);
  if (!s.def_zh || s.def_zh.length < 10) problems.push(['short def_zh', s.id]);
  if (!s.def_en || s.def_en.length < 20) problems.push(['short def_en', s.id]);
  if (!s.cues || s.cues.length < 3) problems.push(['few cues', s.id]);
  if (!s.refs || !s.refs.length) problems.push(['no refs', s.id]);
  if (!s.prompt || s.prompt.split(/\s+/).length < 8) problems.push(['short prompt', s.id]);
  if (s.image?.file) {
    const p = path.join(base, s.image.file);
    if (!fs.existsSync(p)) missingFiles.push([s.id, s.image.file]);
    else {
      const st = fs.statSync(p);
      totalBytes += st.size;
      if (st.size < 6000) smallFiles.push([s.id, st.size]);
    }
  }
}

const byEn = new Map(), byZh = new Map();
for (const s of styles) {
  const k = s.en.toLowerCase().trim();
  byEn.set(k, (byEn.get(k) || 0) + 1);
  byZh.set(s.zh.trim(), (byZh.get(s.zh) || 0) + 1);
}
const dupEn = [...byEn].filter(([, n]) => n > 1);
const dupZh = [...byZh].filter(([, n]) => n > 1);

const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
const htmlChecks = {
  has_placeholder: html.includes('__DATA__'),
  has_data: html.includes('atlas-data'),
  script_tags: (html.match(/<script/g) || []).length
};
const csv = fs.readFileSync(path.join(base, 'styles.csv'), 'utf8').replace(/^\ufeff/, '');
const csvRows = csv.split(/\r?\n/).filter(Boolean).length - 1;

const report = {
  entries: styles.length,
  with_image: styles.filter(s => s.image?.file).length,
  image_coverage: +(styles.filter(s => s.image?.file).length / styles.length * 100).toFixed(1),
  images_missing_on_disk: missingFiles.length,
  images_under_6kb: smallFiles.length,
  total_image_mb: +(totalBytes / 1048576).toFixed(1),
  duplicate_en: dupEn.length,
  duplicate_zh: dupZh.length,
  content_problems: problems.length,
  csv_rows: csvRows,
  csv_matches: csvRows === styles.length,
  htmlChecks,
  domains: [...new Set(styles.map(s => s.domain))],
  no_image_by_domain: styles.filter(s => !s.image?.file).reduce((a, s) => { a[s.domain] = (a[s.domain] || 0) + 1; return a; }, {})
};
fs.writeFileSync(path.join(base, 'data', 'verify-report.json'), JSON.stringify({ ...report, problems: problems.slice(0, 200), missingFiles: missingFiles.slice(0, 80), smallFiles: smallFiles.slice(0, 80), dupZh: dupZh.slice(0, 40) }, null, 2), 'utf8');
console.log(JSON.stringify(report, null, 2));