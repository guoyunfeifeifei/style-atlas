import fs from 'node:fs';
import path from 'node:path';

const base = path.resolve(process.argv[2] ?? '.');
const rawDir = path.join(base, 'data', 'raw');
const files = fs.existsSync(rawDir) ? fs.readdirSync(rawDir).filter(f => /\.json$/i.test(f)).sort() : [];

const norm = (s) => String(s ?? '')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/&/g, ' and ')
  .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const arr = (v) => Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()) : [];
const str = (v) => typeof v === 'string' ? v.trim() : '';
const uniq = (a) => [...new Set(a.map(x => x.trim()).filter(Boolean))];
const slug = (s) => norm(s).replace(/\s+/g, '_').slice(0, 60) || 'entry';

const raw = [];
const invalid = [];
for (const f of files) {
  let data;
  try { data = JSON.parse(fs.readFileSync(path.join(rawDir, f), 'utf8')); }
  catch (e) { invalid.push({ file: f, reason: 'JSON parse: ' + e.message }); continue; }
  if (!Array.isArray(data)) { invalid.push({ file: f, reason: 'not an array' }); continue; }
  const POS = ['id','en','zh','aliases','domain','kind','category','era','origin','def_zh','def_en','cues','refs','prompt','img_q','wiki','related','tags'];
  const fromPos = (row) => {
    const o = {};
    POS.forEach((k, idx) => {
      let v = row[idx];
      if (['aliases','cues','refs','related','tags'].includes(k) && typeof v === 'string') v = v.split('|').map(x => x.trim()).filter(Boolean);
      o[k] = v;
    });
    o.sub = '';
    return o;
  };
  data = data.map(e => Array.isArray(e) ? fromPos(e) : e);
  data.forEach((e, i) => {
    if (!e || typeof e !== 'object') { invalid.push({ file: f, index: i, reason: 'not object' }); return; }
    const en = str(e.en), zh = str(e.zh);
    if (!en) { invalid.push({ file: f, index: i, reason: 'missing en', zh }); return; }
    raw.push({ ...e, en, zh: zh || en, __file: f, __index: i });
  });
}

const byKey = new Map();
const duplicates = [];
for (const e of raw) {
  const key = norm(e.en);
  if (!byKey.has(key)) {
    byKey.set(key, {
      ...e,
      id: str(e.id) || slug(e.en),
      aliases: arr(e.aliases),
      cues: arr(e.cues),
      refs: arr(e.refs),
      related: arr(e.related),
      tags: arr(e.tags),
      domains: uniq([str(e.domain) || 'image']),
      categories: uniq([str(e.category) || 'Uncategorised']),
    });
    continue;
  }
  const t = byKey.get(key);
  duplicates.push({ en: e.en, kept_id: t.id, merged_from: e.__file });
  const longer = (a, b) => (b || '').length > (a || '').length ? b : a;
  t.zh = longer(t.zh, e.zh);
  t.def_zh = longer(t.def_zh, e.def_zh);
  t.def_en = longer(t.def_en, e.def_en);
  t.era = longer(t.era, e.era);
  t.origin = longer(t.origin, e.origin);
  t.prompt = longer(t.prompt, e.prompt);
  t.img_q = longer(t.img_q, e.img_q);
  t.wiki = t.wiki || str(e.wiki);
  t.aliases = uniq([...t.aliases, ...arr(e.aliases), ...(e.en !== t.en ? [e.en] : []), ...(e.zh !== t.zh ? [e.zh] : [])]);
  t.cues = uniq([...t.cues, ...arr(e.cues)]).slice(0, 8);
  t.refs = uniq([...t.refs, ...arr(e.refs)]).slice(0, 6);
  t.related = uniq([...t.related, ...arr(e.related)]).slice(0, 10);
  t.tags = uniq([...t.tags, ...arr(e.tags)]).slice(0, 10);
  t.domains = uniq([...t.domains, str(e.domain) || 'image']);
  t.categories = uniq([...t.categories, str(e.category) || 'Uncategorised']);
  if (!t.def_en || (e.def_en || '').length > (t.def_en || '').length) t.def_en = e.def_en || t.def_en;
}

const seenIds = new Map();
const styles = [...byKey.values()].map(e => {
  let id = slug(e.id.replace(/^[a-z]\d+_/, ''));
  if (seenIds.has(id)) { seenIds.set(id, seenIds.get(id) + 1); id = id + '_' + seenIds.get(id); }
  else seenIds.set(id, 1);
  return {
    id,
    en: e.en,
    zh: e.zh,
    aliases: e.aliases.filter(a => a !== e.en && a !== e.zh),
    domain: e.domains[0],
    domains: e.domains,
    kind: str(e.kind) || 'style',
    category: e.categories[0],
    categories: e.categories,
    sub: str(e.sub),
    era: str(e.era),
    origin: str(e.origin),
    def_zh: str(e.def_zh),
    def_en: str(e.def_en),
    cues: e.cues,
    refs: e.refs,
    prompt: str(e.prompt),
    img_q: str(e.img_q) || e.en,
    wiki: str(e.wiki),
    related: uniq(e.related.map(x => x.replace(/^[a-z]\d+_/, ''))).filter(x => x !== e.en),
    tags: e.tags,
    quality: {
      zh_len: str(e.def_zh).length,
      cues: e.cues.length,
      refs: e.refs.length,
      has_prompt: str(e.prompt).length > 10,
    }
  };
});

const order = ['image', 'video', 'animation', 'game', 'design', 'architecture', 'craft', 'digital', 'aesthetic', 'lexicon'];
styles.sort((a, b) => (order.indexOf(a.domain) - order.indexOf(b.domain)) || a.en.localeCompare(b.en));

const perDomain = {};
for (const s of styles) perDomain[s.domain] = (perDomain[s.domain] || 0) + 1;

const report = {
  generated_at: new Date().toISOString(),
  raw_files: files,
  raw_entries: raw.length,
  invalid_count: invalid.length,
  invalid,
  duplicates_merged: duplicates.length,
  duplicates,
  unique_entries: styles.length,
  per_domain: perDomain,
  low_quality: styles.filter(s => s.quality.zh_len < 15 || s.quality.cues < 3 || !s.quality.has_prompt).map(s => ({ id: s.id, en: s.en, ...s.quality })),
};

fs.writeFileSync(path.join(base, 'data', 'styles.merged.json'), JSON.stringify(styles, null, 2), 'utf8');
fs.writeFileSync(path.join(base, 'data', 'merge-report.json'), JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify({ raw_entries: raw.length, invalid: invalid.length, duplicates: duplicates.length, unique: styles.length, per_domain: perDomain, low_quality: report.low_quality.length }, null, 2));
