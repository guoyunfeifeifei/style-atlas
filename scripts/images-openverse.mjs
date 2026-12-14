import fs from 'node:fs';
import path from 'node:path';

const base = path.resolve(process.argv[2] ?? '.');
const dataDir = path.join(base, 'data');
const imgDir = path.join(base, 'images');
const UA = 'StyleAtlas/1.0 (bilingual visual-style reference catalogue; local research)';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const STOP = new Set(['the','and','with','from','for','art','arts','style','styles','painting','paintings','artwork','artist','photo','photograph','photography','image','picture','portrait','museum','collection','century','early','late','modern','work','works','file','of','in','on','at','by','a','an','de','la','le','el','und','der','die','das','no','study','view','scene','series']);
const tokens = s => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w));
const BLACK = /(logo|icon|flag|coat[_ ]of[_ ]arms|diagram|chart|graph|signature|seal\b|coin\b|banknote|stamp\b|wikidata|commons|disambig|placeholder|question[_ ]mark|screenshot of|edit icon|symbol)/i;
const MAP = /(\bmap\b|\bmaps\b|cartograph)/i;

let remaining = 1000;
let requests = 0;
async function jget(url, tries = 3) {
  for (let t = 0; t < tries; t++) {
    try {
      requests++;
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(25000) });
      const avail = res.headers.get('x-ratelimit-available-anon_sustained');
      if (avail) remaining = Math.min(remaining, +avail);
      if (res.status === 429) {
        const ra = +(res.headers.get('retry-after') || 10);
        console.log('429, wait', ra);
        await sleep(Math.min(ra, 60) * 1000);
        continue;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) {
      if (t === tries - 1) throw e;
      await sleep(1000 * (t + 1));
    }
  }
}

function score(r, s) {
  if (!r || r.mature) return -99;
  const w = r.width || 0, h = r.height || 0;
  if (w && w < 450) return -99;
  if (w && h && (w / h < 0.35 || w / h > 2.6)) return -99;
  const title = r.title || '';
  if (BLACK.test(title) && !/logo/i.test(s.en)) return -99;
  if (MAP.test(title) && !/map/i.test(s.en)) return -99;
  const want = new Set([...tokens(s.en), ...tokens(s.img_q || '')]);
  const got = new Set([...tokens(title), ...(r.tags || []).flatMap(t => tokens(t.name))]);
  let match = 0;
  for (const w2 of want) if (got.has(w2)) match++;
  let sc = match * 2;
  const provider = String(r.provider || r.source || '').toLowerCase();
  if (provider.includes('wikimedia')) sc += 3;
  else if (/met|smithsonian|cleveland|brooklyn|nypl|flickr/.test(provider)) sc += 1.5;
  if (r.width >= 1000) sc += 0.8;
  if (r.license && /^(cc0|pdm)$/i.test(r.license)) sc += 0.5;
  if (/stock|clipart|vector|icon|logo/i.test(title)) sc -= 2;
  return sc;
}

const styles = JSON.parse(fs.readFileSync(path.join(dataDir, 'styles.merged.json'), 'utf8'));
const resultsPath = path.join(dataDir, 'styles.images.json');
let results = {};
try { results = JSON.parse(fs.readFileSync(resultsPath, 'utf8')); } catch {}
const overridesPath = path.join(dataDir, 'image-overrides.json');
let overrides = {};
try { overrides = JSON.parse(fs.readFileSync(overridesPath, 'utf8')); } catch {}

const PRIORITY = ['game','animation','digital','aesthetic','video','design','architecture','craft','image'];
const todo = styles
  .filter(s => s.domain !== 'lexicon' && !(results[s.id]?.image?.file))
  .sort((a,b) => PRIORITY.indexOf(a.domain) - PRIORITY.indexOf(b.domain) || a.en.localeCompare(b.en));
console.log('todo', todo.length, 'openverse remaining', remaining);

async function download(url, id) {
  url = String(url || '').replace('https://thumb.wikimedia.org/', 'https://upload.wikimedia.org/');
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(40000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 4000) throw new Error('too small');
  let ext = '.jpg';
  const ct = res.headers.get('content-type') || '';
  if (/png/i.test(ct)) ext = '.png';
  else if (/webp/i.test(ct)) ext = '.webp';
  const rel = 'images/' + id + ext;
  fs.writeFileSync(path.join(base, rel), buf);
  return rel;
}

let filled = 0, weak = 0, failed = 0;
for (let i = 0; i < todo.length; i++) {
  const s = todo[i];
  if (remaining < 25) { console.log('quota low, stop at', i); break; }
  let pick = null, usedQuery = '';

  // Reuse an already-fetched strong Commons candidate without another API call
  const cached = results[s.id]?.commons;
  if (cached && cached.score >= 3 && cached.ii?.thumburl) {
    pick = { url: cached.ii.thumburl, page: cached.page, title: cached.title, artist: '', license: 'See source', credit: '', source: 'Wikimedia Commons', query: cached.query || s.img_q, score: cached.score };
  }

  const queries = [s.img_q || s.en];
  if (!pick && s.img_q && s.img_q !== s.en) queries.push(s.en);
  for (const q of queries) {
    if (pick) break;
    if (remaining < 25) break;
    usedQuery = q;
    try {
      const j = await jget('https://api.openverse.org/v1/images/?page_size=10&mature=false&license_type=all-cc&q=' + encodeURIComponent(q));
      let best = null;
      for (const r of j.results || []) {
        const sc = score(r, s);
        if (sc < 2) continue;
        if (!best || sc > best.sc) best = { sc, r };
      }
      if (best) {
        const r = best.r;
        pick = {
          url: r.thumbnail || r.url,
          page: r.foreign_landing_url || r.detail_url || '',
          title: r.title || s.en,
          artist: r.creator || '',
          license: ('CC ' + String(r.license || '').toUpperCase() + ' ' + (r.license_version || '')).trim(),
          credit: r.attribution || '',
          source: 'Openverse (' + (r.provider || r.source || 'CC') + ')',
          query: q,
          score: best.sc
        };
      }
    } catch (e) { /* try next query */ }
  }

  if (!pick) { weak++; await sleep(300); if (i % 20 === 0) fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2), 'utf8'); continue; }
  try {
    const file = await download(pick.url, s.id);
    const image = { file, source: pick.source, page: pick.page, title: pick.title, artist: pick.artist, license: pick.license, credit: pick.credit, width: 0, height: 0, thumb: pick.url, query: pick.query, score: pick.score };
    results[s.id] = { ...(results[s.id] || {}), image, status: 'ok-openverse' };
    filled++;
  } catch (e) {
    failed++;
    results[s.id] = { ...(results[s.id] || {}), status: 'download-failed', error: String(e.message || e) };
  }
  if (i % 20 === 0) {
    fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2), 'utf8');
    fs.appendFileSync(path.join(dataDir, 'openverse-progress.log'), new Date().toISOString() + ' i=' + i + ' filled=' + filled + ' weak=' + weak + ' failed=' + failed + ' remaining=' + remaining + '\n');
    console.log('i', i, 'filled', filled, 'weak', weak, 'failed', failed, 'quota', remaining);
  }
  await sleep(620);
}

fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2), 'utf8');
const final = styles.map(s => ({ ...s, image: results[s.id]?.image || null, image_status: results[s.id]?.status || 'pending' }));
fs.writeFileSync(path.join(dataDir, 'styles.final.json'), JSON.stringify(final, null, 2), 'utf8');
const stats = { total: final.length, with_image: final.filter(s => s.image?.file).length, openverse_filled: filled, weak, failed, quota_remaining: remaining, requests };
fs.writeFileSync(path.join(dataDir, 'openverse-report.json'), JSON.stringify(stats, null, 2), 'utf8');
console.log(JSON.stringify(stats, null, 2));