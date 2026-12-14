import fs from 'node:fs';
import path from 'node:path';

const base = path.resolve(process.argv[2] ?? '.');
const dataDir = path.join(base, 'data');
const imgDir = path.join(base, 'images');
const UA = 'StyleAtlas/1.0 (bilingual visual-style reference catalogue; local research project)';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const STOP = new Set(['the','and','with','from','for','art','arts','style','styles','painting','paintings','artwork','artist','photo','photograph','photography','image','picture','portrait','museum','collection','century','early','late','modern','work','works','file','of','in','on','at','by','a','an','de','la','le','el','und','der','die','das','no']);
const tokens = s => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w));

async function jget(url, tries = 4) {
  for (let t = 0; t < tries; t++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'application/json' } });
      if (res.status === 429 || res.status >= 500) { await sleep(1000 * (t + 1)); continue; }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) { if (t === tries - 1) throw e; await sleep(600 * (t + 1)); }
  }
}

async function download(url, id, extHint = '.jpg') {
  url = String(url || '').replace('https://thumb.wikimedia.org/', 'https://upload.wikimedia.org/');
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 4000) throw new Error('too small ' + buf.length);
  let ext = extHint;
  const ct = res.headers.get('content-type') || '';
  if (/png/i.test(ct) || (buf[0] === 0x89 && buf[1] === 0x50)) ext = '.png';
  else if (/webp/i.test(ct) || (buf.slice(0,4).toString() === 'RIFF' && buf.slice(8,12).toString() === 'WEBP')) ext = '.webp';
  const rel = path.join('images', id + ext).replace(/\\/g, '/');
  fs.writeFileSync(path.join(base, rel), buf);
  return rel;
}

async function aic(s) {
  try {
    const j = await jget('https://api.artic.edu/api/v1/artworks/search?fields=id,title,image_id,artist_display,date_display,is_public_domain,thumbnail&limit=6&q=' + encodeURIComponent(s.en));
    for (const o of j.data || []) {
      if (!o.is_public_domain || !o.image_id) continue;
      const url = 'https://www.artic.edu/iiif/2/' + o.image_id + '/full/640,/0/default.jpg';
      return { url, source: 'Art Institute of Chicago', page: 'https://www.artic.edu/artworks/' + o.id, title: o.title, artist: o.artist_display || '', license: 'Public domain', credit: '', query: 'AIC: ' + s.en, score: 3 };
    }
  } catch {}
  return null;
}

async function openverse(s) {
  const q = s.img_q || s.en;
  try {
    const j = await jget('https://api.openverse.org/v1/images/?page_size=10&mature=false&license_type=all-cc&q=' + encodeURIComponent(q));
    const want = new Set([...tokens(s.en), ...tokens(q)]);
    let best = null;
    for (const r of j.results || []) {
      if (!r.url || r.mature) continue;
      const w = r.width || 0, h = r.height || 0;
      if (w && w < 500) continue;
      if (h && w && (w / h < 0.4 || w / h > 2.4)) continue;
      let match = 0;
      for (const t of new Set([...tokens(r.title || ''), ...(r.tags || []).flatMap(x => tokens(x.name))])) if (want.has(t)) match++;
      const score = match * 2 + (w >= 1000 ? 1 : 0) + (/^(cc0|pdm)$/i.test(r.license) ? 0.5 : 0);
      if (!best || score > best.score) best = { score, r };
    }
    if (!best) return null;
    const r = best.r;
    return {
      url: r.thumbnail || r.url,
      page: r.foreign_landing_url || r.detail_url || '',
      title: r.title || s.en,
      artist: r.creator || '',
      license: ('CC ' + String(r.license || '').toUpperCase() + ' ' + (r.license_version || '')).trim(),
      credit: r.attribution || '',
      query: 'Openverse: ' + q,
      score: best.score,
      source: 'Openverse (' + (r.provider || r.source || 'CC') + ')'
    };
  } catch { return null; }
}

const stylesPath = path.join(dataDir, 'styles.final.json');
const styles = JSON.parse(fs.readFileSync(stylesPath, 'utf8'));
const resultsPath = path.join(dataDir, 'styles.images.json');
let results = {};
try { results = JSON.parse(fs.readFileSync(resultsPath, 'utf8')); } catch {}

const overridesPath = path.join(dataDir, 'image-overrides.json');
let overrides = {};
try { overrides = JSON.parse(fs.readFileSync(overridesPath, 'utf8')); } catch {}

const missing = styles.filter(s => s.domain !== 'lexicon' && !(s.image && s.image.file));
console.log('missing at start:', missing.length);
let filled = 0, failed = 0;

for (let i = 0; i < missing.length; i++) {
  const s = missing[i];
  let pick = null;
  if (overrides[s.id]) {
    const o = overrides[s.id];
    pick = { url: o.url, source: o.source || 'Curated reference', page: o.page || o.url, title: o.title || s.en, artist: o.artist || '', license: o.license || 'See source', credit: o.credit || '', query: 'curated override', score: 9 };
  }
  if (!pick && ['image','design','craft','architecture','digital'].includes(s.domain)) pick = await aic(s);
  if (!pick) pick = await openverse(s);
  if (!pick) { failed++; await sleep(120); continue; }
  try {
    const file = await download(pick.url, s.id);
    const image = { file, source: pick.source, page: pick.page, title: pick.title, artist: pick.artist, license: pick.license, credit: pick.credit, width: 0, height: 0, thumb: pick.url, query: pick.query, score: pick.score };
    s.image = image; s.image_status = 'ok-filled';
    results[s.id] = { ...(results[s.id] || {}), image, status: 'ok-filled' };
    filled++;
    if (filled % 25 === 0) {
      fs.writeFileSync(stylesPath, JSON.stringify(styles, null, 2), 'utf8');
      fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2), 'utf8');
      console.log('filled', filled, 'failed', failed, 'at', i + 1, '/', missing.length);
    }
  } catch (e) { failed++; }
  await sleep(140);
}

fs.writeFileSync(stylesPath, JSON.stringify(styles, null, 2), 'utf8');
fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2), 'utf8');
const remaining = styles.filter(s => !(s.image && s.image.file)).length;
console.log(JSON.stringify({ filled, failed, remaining, total: styles.length, with_image: styles.length - remaining }, null, 2));