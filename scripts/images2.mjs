import fs from 'node:fs';
import path from 'node:path';

const base = path.resolve(process.argv[2] ?? '.');
const dataDir = path.join(base, 'data');
const UA = 'StyleAtlas/1.0 (bilingual visual-style reference catalogue; https://example.org/style-atlas)';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const STOP = new Set(['the','and','with','from','for','art','arts','style','styles','painting','paintings','artwork','artist','photo','photograph','photography','image','picture','portrait','museum','collection','century','early','late','modern','work','works','file','of','in','on','at','by','a','an','de','la','le','el','und','der','die','das','no','study','view','scene','series','minimal','abstract','design','graphic','game','video','film','architecture','type']);
const tokens = s => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w));
const BLACK = /(logo|icon|flag|coat[_ ]of[_ ]arms|diagram|chart|graph|signature|seal\b|coin\b|banknote|stamp\b|wikidata|commons|disambig|placeholder|question[_ ]mark|edit icon|symbol|map of|locator)/i;

function normalizeUrl(u) {
  let s = String(u || '').trim().replace(/\?.*$/, '');
  s = s.replace('https://thumb.wikimedia.org/', 'https://upload.wikimedia.org/');
  s = s.replace(/\/\d+px-/, '/500px-');
  return s;
}

let reqCount = 0;
async function jget(url, tries = 4) {
  for (let t = 0; t < tries; t++) {
    try {
      reqCount++;
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
      if (res.status === 429) {
        const ra = Math.min(+(res.headers.get('retry-after') || 20), 90);
        console.log('  429 wait', ra, 's');
        await sleep(ra * 1000);
        continue;
      }
      if (res.status >= 500) { await sleep(1500 * (t + 1)); continue; }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) {
      if (t === tries - 1) throw e;
      await sleep(900 * (t + 1));
    }
  }
}

const clean = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\s+/g, ' ').trim();

async function batchPageImages(titles) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const batch = titles.slice(i, i + 50);
    const url = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=pageimages&piprop=thumbnail|name&pithumbsize=500&titles=' + encodeURIComponent(batch.join('|'));
    try {
      const j = await jget(url);
      const pages = j?.query?.pages || [];
      const norm = j?.query?.normalized || [];
      const redir = j?.query?.redirects || [];
      const map = new Map(batch.map(t => [t, t]));
      for (const n of norm) if (map.has(n.from)) map.set(n.to, map.get(n.from));
      for (const r of redir) if (map.has(r.from)) map.set(r.to, map.get(r.from));
      for (const p of pages) {
        if (!p.thumbnail?.source || !p.pageimage) continue;
        const orig = map.get(p.title);
        if (!orig) continue;
        out.set(orig, { thumb: p.thumbnail.source, file: 'File:' + p.pageimage });
      }
    } catch (e) { console.log('  pageimages batch failed', e.message); }
    console.log('  pageimages', Math.min(i + 50, titles.length), '/', titles.length);
    fs.appendFileSync(path.join(dataDir, 'img2.log'), new Date().toISOString() + ' pageimages ' + Math.min(i + 50, titles.length) + '/' + titles.length + '\n');
    await sleep(400);
  }
  return out;
}

const normTitle = t => String(t || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();

async function batchFileMeta(fileTitles) {
  const out = new Map();
  for (let i = 0; i < fileTitles.length; i += 50) {
    const batch = fileTitles.slice(i, i + 50);
    const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=500&titles=' + encodeURIComponent(batch.join('|'));
    try {
      const j = await jget(url);
      for (const p of j?.query?.pages || []) {
        const ii = p.imageinfo?.[0];
        if (!ii) continue;
        const md = ii.extmetadata || {};
        out.set(normTitle(p.title), {
          thumb: normalizeUrl(ii.thumburl || ii.url),
          page: ii.descriptionurl,
          width: ii.width, height: ii.height, mime: ii.mime || '',
          artist: clean(md.Artist?.value),
          license: clean(md.LicenseShortName?.value) || 'See source',
          credit: clean(md.Credit?.value)
        });
      }
    } catch (e) { console.log('  filemeta batch failed', e.message); }
    console.log('  filemeta', Math.min(i + 50, fileTitles.length), '/', fileTitles.length);
    await sleep(400);
  }
  return out;
}

async function commonsSearch(q, s, index = 0) {
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2'
    + '&generator=search&gsrsearch=' + encodeURIComponent(q + ' filetype:bitmap')
    + '&gsrnamespace=6&gsrlimit=10&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=500';
  const j = await jget(url);
  const pages = j?.query?.pages;
  if (!Array.isArray(pages)) return null;
  const want = [...new Set([...tokens(s.en), ...tokens(s.img_q || '')])];
  let best = null;
  for (const p of pages) {
    const ii = p.imageinfo?.[0];
    if (!ii) continue;
    const title = p.title || '';
    if (!/^image\/(jpeg|png|webp)$/i.test(ii.mime || '')) continue;
    if ((ii.width || 0) < 600 || (ii.height || 0) < 320) continue;
    const ar = (ii.width || 1) / (ii.height || 1);
    if (ar < 0.35 || ar > 2.8) continue;
    if (BLACK.test(title) && !/logo|map/i.test(q)) continue;
    const got = new Set(tokens(title));
    let match = 0;
    for (const w of want) if (got.has(w)) match++;
    if (match === 0) continue;
    let sc = match * 2 + (ar >= 0.6 && ar <= 1.8 ? 1 : 0) + ((ii.width || 0) >= 1200 ? 0.8 : 0) - (p.index || 0) * 0.1;
    if (BLACK.test(title)) sc -= 6;
    if (!best || sc > best.sc) best = { sc, title, ii };
  }
  if (!best) return null;
  const md = best.ii.extmetadata || {};
  return {
    thumb: normalizeUrl(best.ii.thumburl || best.ii.url),
    page: best.ii.descriptionurl, title: best.title,
    artist: clean(md.Artist?.value), license: clean(md.LicenseShortName?.value) || 'See source',
    credit: clean(md.Credit?.value), width: best.ii.width, height: best.ii.height, score: best.sc, query: q
  };
}

function relevance(en, aliases, imgQ, title) {
  const want = new Set([...tokens(en), ...tokens((aliases || []).join(' ')), ...tokens(imgQ || '')]);
  const got = new Set(tokens(title));
  let n = 0;
  for (const w of want) if (got.has(w)) n++;
  return n;
}

const errors = {};
const noteError = e => { const k = String(e && e.message || e).slice(0, 60); errors[k] = (errors[k] || 0) + 1; };

function fileNameFromUrl(u) {
  try {
    const p = decodeURIComponent(new URL(u).pathname);
    const parts = p.split('/');
    if (p.includes('/thumb/')) {
      const raw = parts[parts.length - 2];
      return raw.replace(/^\d+px-/, '');
    }
    return parts[parts.length - 1];
  } catch { return ''; }
}

function filePathUrl(fileTitle, width = 640) {
  const name = String(fileTitle || '').replace(/^File:/i, '');
  return 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(name) + '?width=' + width;
}

async function fetchBytes(u, tries = 3) {
  for (let t = 0; t < tries; t++) {
    const res = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(35000) });
    if (res.status === 429) {
      const ra = Math.min(+(res.headers.get('retry-after') || 5), 30);
      await sleep(ra * 1000);
      continue;
    }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    return { buf, type: res.headers.get('content-type') || '' };
  }
  throw new Error('HTTP 429 (exhausted)');
}

async function download(url, id, fileTitle) {
  let out = null;
  const candidates = [];
  if (fileTitle) candidates.push(filePathUrl(fileTitle, 640));
  candidates.push(normalizeUrl(url));
  const name = fileTitle || fileNameFromUrl(url);
  if (name) candidates.push(filePathUrl(name, 640));

  let lastErr = null;
  for (const c of candidates) {
    try { out = await fetchBytes(c); if (out.buf.length >= 3500) break; } catch (e) { lastErr = e; out = null; }
  }
  if (!out) throw lastErr || new Error('all candidates failed');
  const buf = out.buf;
  if (buf.length < 3500) throw new Error('too small ' + buf.length);
  const isPng = buf[0] === 0x89 && buf[1] === 0x50;
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8;
  const isWebp = buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP';
  if (!isPng && !isJpg && !isWebp) throw new Error('not raster');
  const ext = isPng ? '.png' : isWebp ? '.webp' : '.jpg';
  const rel = 'images/' + id + ext;
  fs.writeFileSync(path.join(base, rel), buf);
  return rel;
}

const styles = JSON.parse(fs.readFileSync(path.join(dataDir, 'styles.merged.json'), 'utf8'));
const resultsPath = path.join(dataDir, 'styles.images.json');
let results = {};
try { results = JSON.parse(fs.readFileSync(resultsPath, 'utf8')); } catch {}

const KEEP = new Map();
const NEED = [];
for (const s of styles) {
  const im = results[s.id]?.image;
  const st = results[s.id]?.status || '';
  if (im?.file && fs.existsSync(path.join(base, im.file))) {
    const rel = relevance(s.en, s.aliases, s.img_q, im.title || '');
    if (rel > 0 || st === 'ok-wikipedia' || st === 'ok-override') KEEP.set(s.id, im);
    else NEED.push(s);
  } else NEED.push(s);
}
console.log('total', styles.length, 'keep', KEEP.size, 'need', NEED.length);

// ---------- Stage A: Wikipedia page images for entries with a wiki title ----------
const LIMIT_A = process.env.LIMIT_A ? +process.env.LIMIT_A : Infinity;
const withWiki = NEED.filter(s => s.wiki).slice(0, LIMIT_A);
console.log('wiki titles', withWiki.length);
const pageImages = await batchPageImages([...new Set(withWiki.map(s => s.wiki))]);
console.log('pageimages found', pageImages.size);

// ---------- Stage B: Commons metadata for those files ----------
const fileTitles = [...new Set([...pageImages.values()].map(v => v.file))];
console.log('unique files', fileTitles.length);
const fileMeta = await batchFileMeta(fileTitles);
console.log('file meta', fileMeta.size);

let filled = 0, failed = 0;
const needAfterA = [];
const reasons = {};
const why = k => { reasons[k] = (reasons[k] || 0) + 1; };

async function stageAOne(s) {
  const pi = pageImages.get(s.wiki);
  if (!pi) { why('no-pageimage'); return false; }
  const meta = fileMeta.get(normTitle(pi.file));
  if (!meta) { why('no-filemeta'); return false; }
  if (!meta.thumb) { why('no-thumb'); return false; }
  if (!/^image\/(jpeg|png|webp|gif|svg\+xml|tiff)$/i.test(meta.mime)) { why('mime:' + (meta.mime || 'empty')); return false; }
  if ((meta.width || 0) < 320 || (meta.height || 0) < 200) { why('small:' + meta.width + 'x' + meta.height); return false; }
  try {
    const file = await download(meta.thumb, s.id, pi.file);
    results[s.id] = {
      ...(results[s.id] || {}),
      status: 'ok-wikipedia',
      image: {
        file, source: 'Wikipedia / Wikimedia Commons', page: meta.page, title: pi.file,
        artist: meta.artist, license: meta.license, credit: meta.credit,
        width: meta.width, height: meta.height, thumb: meta.thumb,
        query: 'Wikipedia lead image: ' + s.wiki, score: 9
      }
    };
    filled++;
    return true;
  } catch (e) { failed++; noteError(e); why('dl:' + String(e.message || e).slice(0, 30)); return false; }
}
const POOL = 6;
let cursor = 0;
async function workerA() {
  while (cursor < withWiki.length) {
    const idx = cursor++;
    const s = withWiki[idx];
    let ok = false;
    try { ok = await stageAOne(s); } catch (e) { noteError(e); ok = false; }
    if (!ok) needAfterA.push(s);
    if (idx % 120 === 0) {
      fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2), 'utf8');
      console.log('  A', idx, '/', withWiki.length, 'filled', filled, 'failed', failed);
    }
  }
}
await Promise.all(Array.from({ length: POOL }, () => workerA()));
console.log('stage A errors', JSON.stringify(errors).slice(0, 800));
console.log('stage A reasons', JSON.stringify(reasons).slice(0, 1200));
console.log('stage A filled', filled, 'failed', failed, 'remaining', needAfterA.length);
fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2), 'utf8');

// ---------- Stage C: Commons search for the rest ----------
const SKIP_C = process.env.SKIP_C === '1';
const still = SKIP_C ? [] : NEED.filter(s => !results[s.id]?.image?.file);
console.log('stage C targets', still.length);
let cFilled = 0, cMiss = 0;
for (let i = 0; i < still.length; i++) {
  const s = still[i];
  const queries = [s.img_q || s.en];
  if (s.img_q && s.img_q !== s.en) queries.push(s.en);
  let pick = null;
  for (const q of queries) {
    try { const r = await commonsSearch(q, s); if (r) { pick = r; break; } } catch (e) { /* next */ }
    await sleep(1100);
  }
  if (!pick) { cMiss++; }
  else {
    try {
      const file = await download(pick.thumb, s.id, pick.title);
      results[s.id] = {
        ...(results[s.id] || {}),
        status: 'ok-commons',
        image: { file, source: 'Wikimedia Commons', page: pick.page, title: pick.title, artist: pick.artist, license: pick.license, credit: pick.credit, width: pick.width, height: pick.height, thumb: pick.thumb, query: pick.query, score: pick.score }
      };
      cFilled++;
    } catch (e) { cMiss++; }
  }
  if (i % 15 === 0) {
    fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2), 'utf8');
    console.log('  C', i, '/', still.length, 'filled', cFilled, 'miss', cMiss, 'req', reqCount);
  }
  await sleep(700);
}
fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2), 'utf8');

const final = styles.map(s => ({ ...s, image: results[s.id]?.image || null, image_status: results[s.id]?.status || 'pending' }));
fs.writeFileSync(path.join(dataDir, 'styles.final.json'), JSON.stringify(final, null, 2), 'utf8');
const stats = {
  total: final.length,
  with_image: final.filter(s => s.image?.file).length,
  stageA: filled, stageC: cFilled, stageC_miss: cMiss,
  without: final.filter(s => !s.image?.file).length,
  requests: reqCount
};
fs.writeFileSync(path.join(dataDir, 'image-report.json'), JSON.stringify(stats, null, 2), 'utf8');
console.log(JSON.stringify(stats, null, 2));