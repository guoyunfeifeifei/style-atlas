import fs from 'node:fs';
import path from 'node:path';

const base = path.resolve(process.argv[2] ?? '.');
const UA = 'StyleAtlas/1.0 (curated image override)';
const dataDir = path.join(base, 'data');
const overrides = JSON.parse(fs.readFileSync(path.join(dataDir, 'image-overrides.json'), 'utf8'));
const finalPath = path.join(dataDir, 'styles.final.json');
const resultsPath = path.join(dataDir, 'styles.images.json');
const styles = JSON.parse(fs.readFileSync(finalPath, 'utf8'));
let results = {};
try { results = JSON.parse(fs.readFileSync(resultsPath, 'utf8')); } catch {}

const fix = u => { let s = String(u||'').replace('https://thumb.wikimedia.org/','https://upload.wikimedia.org/'); if (s.includes('/thumb/')) s = s.replace(/\/\d+px-/, '/500px-'); return s; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function commonsFile(title) {
  const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=500&titles=' + encodeURIComponent(title);
  const r = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
  const j = await r.json();
  const p = j?.query?.pages?.[0];
  const ii = p?.imageinfo?.[0];
  if (!ii) throw new Error('file not found: ' + title);
  const md = ii.extmetadata || {};
  const clean = s => String(s||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&#0?39;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
  return { url: fix(ii.thumburl || ii.url), page: ii.descriptionurl, title: p.title, artist: clean(md.Artist?.value), license: clean(md.LicenseShortName?.value) || 'See source', credit: clean(md.Credit?.value), source: 'Wikimedia Commons' };
}

async function download(url, id, oldFile) {
  const res = await fetch(fix(url), { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(45000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 4000) throw new Error('too small');
  let ext = '.jpg';
  if (/png/i.test(res.headers.get('content-type')||'')) ext = '.png';
  else if (/webp/i.test(res.headers.get('content-type')||'')) ext = '.webp';
  const rel = 'images/' + id + ext;
  if (oldFile && oldFile !== rel && fs.existsSync(path.join(base, oldFile))) fs.unlinkSync(path.join(base, oldFile));
  fs.writeFileSync(path.join(base, rel), buf);
  return rel;
}

let n = 0;
for (const [id, o] of Object.entries(overrides)) {
  const s = styles.find(x => x.id === id);
  if (!s) { console.log('no style', id); continue; }
  try {
    let meta;
    if (o.commons) meta = await commonsFile(o.commons.startsWith('File:') ? o.commons : 'File:' + o.commons);
    else meta = { url: o.url, page: o.page || o.url, title: o.title || s.en, artist: o.artist || '', license: o.license || 'See source', credit: o.credit || '', source: o.source || 'Curated reference' };
    const old = s.image?.file;
    const file = await download(meta.url, id, old);
    const image = { file, source: meta.source, page: meta.page, title: meta.title, artist: meta.artist, license: meta.license, credit: meta.credit, width: 0, height: 0, thumb: meta.url, query: 'curated override', score: 9 };
    s.image = image; s.image_status = 'ok-override';
    results[id] = { ...(results[id]||{}), image, status: 'ok-override' };
    n++;
    console.log('fixed', id, file);
  } catch (e) { console.log('FAIL', id, e.message); }
  await sleep(150);
}
fs.writeFileSync(finalPath, JSON.stringify(styles,null,2),'utf8');
fs.writeFileSync(resultsPath, JSON.stringify(results,null,2),'utf8');
console.log(JSON.stringify({ fixed: n, overrides: Object.keys(overrides).length }, null, 2));