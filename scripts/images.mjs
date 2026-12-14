import fs from 'node:fs';
import path from 'node:path';

const base = path.resolve(process.argv[2] ?? '.');
const limitArg = process.argv.indexOf('--limit');
const LIMIT = limitArg > -1 ? parseInt(process.argv[limitArg + 1], 10) : Infinity;
const SLOW = process.argv.includes('--slow');
const STEP = SLOW ? 1 : 8;
const DELAY = SLOW ? 1600 : 100;
const UA = 'StyleAtlas/1.0 (bilingual visual-style reference catalogue; local research project)';
const dataDir = path.join(base, 'data');
const imgDir = path.join(base, 'images');
fs.mkdirSync(imgDir, { recursive: true });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const decode = (s) => String(s ?? '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/\s+/g, ' ').trim();

let requestCount = 0;
async function jget(url, tries = 4) {
  for (let t = 0; t < tries; t++) {
    try {
      requestCount++;
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'application/json' }, signal: AbortSignal.timeout(20000) });
      if (res.status === 429) { const ra = +(res.headers.get('retry-after') || 10); await sleep(Math.min(ra, 60) * 1000); continue; }
      if (res.status >= 500) { await sleep(1200 * (t + 1)); continue; }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) {
      if (t === tries - 1) throw e;
      await sleep(700 * (t + 1));
    }
  }
}

const STOP = new Set(['the','and','with','from','for','art','arts','style','styles','painting','paintings','artwork','artist','photo','photograph','photography','image','picture','portrait','museum','collection','century','early','late','modern','work','works','file','jpg','png','jpeg','of','in','on','at','by','a','an','de','la','le','el','und','der','die','das','no','untitled','study','view','scene','series']);
const tokens = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w));

const BLACK = /(logo|icon|flag|coat[_ ]of[_ ]arms|diagram|chart|graph|signature|seal\b|coin\b|banknote|stamp\b|wikidata|commons|disambig|placeholder|question[_ ]mark|screenshot of|edit icon|symbol)/i;
const MAP = /(\bmap\b|\bmaps\b|cartograph|atlas)/i;

function licenceOf(md) {
  return decode(md?.LicenseShortName?.value || '') || 'See source page';
}
function artistOf(md) {
  return decode(md?.Artist?.value || '') || '';
}

function validImage(ii, title, q) {
  if (!ii) return false;
  const mime = ii.mime || '';
  if (!/^image\/(jpeg|png|webp)$/i.test(mime)) return false;
  const w = ii.width || 0, h = ii.height || 0;
  if (w < 650 || h < 280) return false;
  const ar = w / h;
  if (ar < 0.3 || ar > 2.8) return false;
  const t = title || '';
  if (BLACK.test(t) && !/logo/i.test(q)) return false;
  if (MAP.test(t) && !/map/i.test(q)) return false;
  return true;
}

function scoreCandidate(ii, title, q, en, index) {
  const tt = new Set(tokens(title));
  const qt = [...new Set([...tokens(q), ...tokens(en)])];
  let match = 0;
  for (const w of qt) if (tt.has(w)) match++;
  let score = match * 2;
  if (match === 0) score -= 2.5;
  const w = ii.width || 0, h = ii.height || 0;
  const ar = h ? w / h : 1;
  if (w >= 1200) score += 1;
  if (ar >= 0.55 && ar <= 1.8) score += 1;
  if (artistOf(ii.extmetadata)) score += 0.6;
  score -= index * 0.12;
  if (BLACK.test(title) && !/logo/i.test(q)) score -= 8;
  if (MAP.test(title) && !/map/i.test(q)) score -= 8;
  return score;
}

async function commonsSearch(q, en) {
  if (!q) return null;
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2'
    + '&generator=search&gsrsearch=' + encodeURIComponent(q + ' filetype:bitmap')
    + '&gsrnamespace=6&gsrlimit=12&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=500';
  const j = await jget(url);
  const pages = j?.query?.pages;
  if (!Array.isArray(pages)) return null;
  let best = null;
  for (const p of pages) {
    const ii = p.imageinfo?.[0];
    const title = p.title || '';
    if (!validImage(ii, title, q)) continue;
    const score = scoreCandidate(ii, title, q, en, p.index ?? 99);
    if (!best || score > best.score) best = { score, ii, title, page: ii.descriptionurl, query: q };
  }
  return best;
}

function makeImage(chosen, sourceLabel) {
  const ii = chosen.ii;
  return {
    file: null,
    source: sourceLabel,
    page: chosen.page || '',
    title: chosen.title || '',
    artist: artistOf(ii.extmetadata),
    license: licenceOf(ii.extmetadata),
    credit: decode(ii.extmetadata?.Credit?.value || ''),
    width: ii.width || 0,
    height: ii.height || 0,
    thumb: fixUrl(ii.thumburl || ii.url || ''),
    query: chosen.query || '',
    score: typeof chosen.score === 'number' ? Number(chosen.score.toFixed(2)) : null,
  };
}

async function wikiPageImages(entries) {
  const map = new Map();
  const withWiki = entries.filter(e => e.wiki);
  for (let i = 0; i < withWiki.length; i += 30) {
    const batch = withWiki.slice(i, i + 30);
    const url = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1'
      + '&prop=pageimages&piprop=thumbnail|name&pithumbsize=500&titles=' + encodeURIComponent(batch.map(e => e.wiki).join('|'));
    try {
      const j = await jget(url);
      const pages = j?.query?.pages || [];
      const normalized = j?.query?.normalized || [];
      const redirects = j?.query?.redirects || [];
      const normMap = new Map();
      for (const e of batch) normMap.set(e.wiki, e);
      for (const n of normalized) { const e = normMap.get(n.from); if (e) normMap.set(n.to, e); }
      for (const r of redirects) { const e = normMap.get(r.from); if (e) normMap.set(r.to, e); }
      for (const p of pages) {
        if (!p.thumbnail?.source || !p.pageimage) continue;
        const e = normMap.get(p.title);
        if (!e) continue;
        map.set(e.id, { thumb: p.thumbnail.source, fileTitle: 'File:' + p.pageimage, width: p.thumbnail.width, height: p.thumbnail.height });
      }
    } catch (e) { /* ignore batch */ }
    await sleep(120);
  }
  return map;
}

async function commonsFileMeta(fileTitles) {
  const map = new Map();
  for (let i = 0; i < fileTitles.length; i += 30) {
    const batch = fileTitles.slice(i, i + 30);
    const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2'
      + '&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=500&titles=' + encodeURIComponent(batch.join('|'));
    try {
      const j = await jget(url);
      for (const p of j?.query?.pages || []) {
        if (!p.imageinfo?.[0]) continue;
        map.set(p.title, p.imageinfo[0]);
      }
    } catch (e) { /* ignore */ }
    await sleep(120);
  }
  return map;
}

async function metFallback(en) {
  try {
    const s = await jget('https://collectionapi.metmuseum.org/public/collection/v1/search?hasImages=true&q=' + encodeURIComponent(en));
    const ids = (s.objectIDs || []).slice(0, 6);
    for (const id of ids) {
      const o = await jget('https://collectionapi.metmuseum.org/public/collection/v1/objects/' + id);
      if (o?.primaryImageSmall && o.isPublicDomain) {
        return { ii: { thumburl: o.primaryImageSmall, url: o.primaryImage, width: 0, height: 0, mime: 'image/jpeg', extmetadata: { LicenseShortName: { value: 'Public domain' }, Artist: { value: o.artistDisplayName || '' }, Credit: { value: o.creditLine || '' } } }, title: o.title, page: o.objectURL, query: 'Met Museum: ' + en, score: 2 };
      }
      await sleep(80);
    }
  } catch (e) { /* ignore */ }
  return null;
}

function fixUrl(u) {
  let s = String(u || '').replace('https://thumb.wikimedia.org/', 'https://upload.wikimedia.org/');
  if (s.includes('/thumb/')) s = s.replace(/\/\d+px-/, '/500px-');
  return s;
}

async function download(url, id) {
  url = fixUrl(url);
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(45000) });
  if (!res.ok) throw new Error('download HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 4000) throw new Error('too small ' + buf.length);
  let ext = '.jpg';
  const ct = res.headers.get('content-type') || '';
  if (/png/i.test(ct) || (buf[0] === 0x89 && buf[1] === 0x50)) ext = '.png';
  else if (/webp/i.test(ct) || (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP')) ext = '.webp';
  else if (!(buf[0] === 0xff && buf[1] === 0xd8)) throw new Error('not a raster image');
  const rel = path.join('images', id + ext).replace(/\\/g, '/');
  fs.writeFileSync(path.join(base, rel), buf);
  return rel;
}

const styles = JSON.parse(fs.readFileSync(path.join(dataDir, 'styles.merged.json'), 'utf8'));
const resultsPath = path.join(dataDir, 'styles.images.json');
let results = {};
if (fs.existsSync(resultsPath)) {
  try { results = JSON.parse(fs.readFileSync(resultsPath, 'utf8')); } catch { results = {}; }
}
const todo = styles.filter(s => s.domain !== 'lexicon' && !(results[s.id]?.image?.file && fs.existsSync(path.join(base, results[s.id].image.file)))).slice(0, LIMIT);
console.log('total styles:', styles.length, '| todo:', todo.length);

// Stage 1: Commons search
for (let i = 0; i < todo.length; i += STEP) {
  const batch = todo.slice(i, i + STEP);
  await Promise.all(batch.map(async (s) => {
    const q = s.img_q || s.en;
    try { results[s.id] = { ...(results[s.id] || {}), commons: await commonsSearch(q, s.en) }; }
    catch { results[s.id] = { ...(results[s.id] || {}), commons: null }; }
  }));
  if (i % 25 === 0) {
    console.log('search', i, '/', todo.length, 'requests', requestCount);
    fs.appendFileSync(path.join(dataDir, 'image-progress.log'), new Date().toISOString() + ' search ' + i + '/' + todo.length + ' requests=' + requestCount + '\n');
    fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2), 'utf8');
  }
  await sleep(DELAY);
}

// Stage 2: Wikipedia page images (batched via proxy), verified against Commons metadata
const wiki = SLOW ? new Map() : await wikiPageImages(todo);
const fileTitles = [...new Set([...wiki.values()].map(w => w.fileTitle))];
const fileMeta = SLOW ? new Map() : await commonsFileMeta(fileTitles);
console.log('wiki pageimages:', wiki.size, 'commons-verified files:', fileMeta.size);

function choose(s) {
  const c = results[s.id]?.commons;
  const w = wiki.get(s.id);
  const wMeta = w ? fileMeta.get(w.fileTitle) : null;
  const cGood = c && c.score >= 3;
  if (cGood) return makeImage(c, 'Wikimedia Commons');
  if (w && wMeta && validImage(wMeta, w.fileTitle, s.img_q || s.en) && !BLACK.test(w.fileTitle)) {
    const chosen = { ii: { ...wMeta, thumburl: wMeta.thumburl || w.thumb }, title: w.fileTitle, page: wMeta.descriptionurl, query: 'Wikipedia page image' };
    return makeImage(chosen, 'Wikimedia Commons (via Wikipedia)');
  }
  if (c) return makeImage(c, 'Wikimedia Commons');
  return null;
}

for (const s of todo) {
  let image = choose(s);
  if (!image) {
    const m = await metFallback(s.en);
    if (m) image = makeImage(m, 'The Metropolitan Museum of Art');
  }
  if (!image) {
    results[s.id] = { ...(results[s.id] || {}), image: null, status: 'no-image' };
    continue;
  }
  try {
    image.file = await download(image.thumb, s.id);
    results[s.id] = { ...(results[s.id] || {}), image, status: 'ok' };
  } catch (e) {
    // try the other candidate (wiki or commons) once
    let alt = null;
    if (image.source.startsWith('Wikimedia Commons') && results[s.id]?.commons) alt = makeImage(results[s.id].commons, 'Wikimedia Commons');
    if (alt && alt.thumb && alt.thumb !== image.thumb) {
      try { alt.file = await download(alt.thumb, s.id); results[s.id] = { ...(results[s.id] || {}), image: alt, status: 'ok-alt' }; }
      catch { results[s.id] = { ...(results[s.id] || {}), image: null, status: 'download-failed', error: String(e.message || e) }; }
    } else {
      results[s.id] = { ...(results[s.id] || {}), image: null, status: 'download-failed', error: String(e.message || e) };
    }
  }
  if (Math.random() < 0.05) fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2), 'utf8');
  await sleep(90);
}

fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2), 'utf8');

// Build final catalogue
const final = styles.map(s => ({ ...s, image: results[s.id]?.image || null, image_status: results[s.id]?.status || 'pending' }));
fs.writeFileSync(path.join(dataDir, 'styles.final.json'), JSON.stringify(final, null, 2), 'utf8');
const stats = {
  total: final.length,
  with_image: final.filter(s => s.image?.file).length,
  no_image: final.filter(s => !s.image?.file).length,
  by_source: final.reduce((a, s) => { if (s.image?.source) a[s.image.source] = (a[s.image.source] || 0) + 1; return a; }, {}),
  requests: requestCount,
};
fs.writeFileSync(path.join(dataDir, 'image-report.json'), JSON.stringify(stats, null, 2), 'utf8');
console.log(JSON.stringify(stats, null, 2));
