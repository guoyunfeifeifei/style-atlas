import fs from 'node:fs';
import path from 'node:path';

const base = path.resolve(process.argv[2] ?? '.');
const UA = 'StyleAtlas/1.0 (coverage audit)';
const pages = [
  'List of art movements',
  'List of architectural styles',
  'List of film genres',
  'List of video game genres',
  'List of photographic techniques',
  'List of art media',
  'Outline of film',
  'Outline of photography',
  'Outline of animation',
  'Outline of video games',
  'Outline of design',
  'Outline of architecture'
];

async function jget(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return await res.json();
}

async function pageLinks(title) {
  const out = new Set();
  let cont = '';
  for (let i = 0; i < 5; i++) {
    const u = 'https://en.wikipedia.org/w/api.php?action=parse&format=json&formatversion=2&redirects=1&prop=links&page=' + encodeURIComponent(title) + cont;
    const j = await jget(u);
    for (const l of j?.parse?.links || []) if (l.ns === 0) out.add(l.title);
    const next = j?.continue?.plcontinue;
    if (!next) break;
    cont = '&plcontinue=' + encodeURIComponent(next);
  }
  return [...out];
}

const styles = JSON.parse(fs.readFileSync(path.join(base, 'data', 'styles.merged.json'), 'utf8'));
const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const have = new Set();
for (const s of styles) {
  have.add(norm(s.en));
  for (const a of s.aliases || []) have.add(norm(a));
  if (s.wiki) have.add(norm(s.wiki));
}

const generic = new Set(['art','arts','painting','sculpture','architecture','photography','film','animation','video game','video games','design','visual arts','contemporary art','modern art','fine art','work of art','artist','aesthetics','style','drawing','printmaking','graphic design','industrial design','fashion design','interior design','landscape architecture','comics','manga','anime','illustration','pottery','textile','jewellery','jewelry','theatre','dance','music','literature','culture','museum','gallery','exhibition','list of art movements','history of art','history of painting']);

const report = { generated_at: new Date().toISOString(), lists: {} };
for (const p of pages) {
  try {
    const links = await pageLinks(p);
    const missing = links.filter(t => {
      const n = norm(t);
      if (!n || generic.has(n)) return false;
      if (/^(category|file|portal|template|wikipedia|help|list of|outline of|timeline of):/i.test(t)) return false;
      if (/^\d{3,4}$/.test(t)) return false;
      if (have.has(n)) return false;
      return true;
    });
    report.lists[p] = { total_links: links.length, missing_count: missing.length, missing };
    console.log(p, 'links', links.length, 'missing', missing.length);
  } catch (e) {
    report.lists[p] = { error: String(e.message || e) };
    console.log(p, 'ERR', e.message);
  }
}
fs.writeFileSync(path.join(base, 'data', 'coverage-audit.json'), JSON.stringify(report, null, 2), 'utf8');
console.log('written');