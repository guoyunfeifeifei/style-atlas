import fs from 'node:fs';
import path from 'node:path';

const base = path.resolve(process.argv[2] ?? '.');
const file = path.join(base, 'data', 'styles.merged.json');
const styles = JSON.parse(fs.readFileSync(file, 'utf8'));
const ZH_MERGE = new Set([
  '柏柏尔地毯','孟加拉画派','独立小志','伊兹尼克陶','波斯地毯','针孔摄影','琳派','孔版印刷',
  '塔拉韦拉陶','青橙色调','浮世绘','变形宽银幕','转描','浅景深','手绘贴图','基于物理的渲染',
  '工艺美术运动','隶书','楷书','篆书','斯宾塞体','粗野主义'
]);
const uniq = a => [...new Set(a.filter(Boolean))];
const longer = (a,b) => (b||'').length > (a||'').length ? b : a;

const groups = new Map();
for (const s of styles) {
  if (!ZH_MERGE.has(s.zh)) continue;
  if (!groups.has(s.zh)) groups.set(s.zh, []);
  groups.get(s.zh).push(s);
}
const removed = new Map();
const merged = [];
for (const [zh, arr] of groups) {
  if (arr.length < 2) continue;
  const keep = arr[0];
  for (const s of arr.slice(1)) {
    keep.aliases = uniq([...(keep.aliases||[]), s.en, ...(s.aliases||[])]);
    keep.domains = uniq([...(keep.domains||[keep.domain]), ...(s.domains||[s.domain])]);
    keep.categories = uniq([...(keep.categories||[keep.category]), ...(s.categories||[s.category])]);
    keep.cues = uniq([...(keep.cues||[]), ...(s.cues||[])]).slice(0,8);
    keep.refs = uniq([...(keep.refs||[]), ...(s.refs||[])]).slice(0,8);
    keep.tags = uniq([...(keep.tags||[]), ...(s.tags||[])]).slice(0,10);
    keep.related = uniq([...(keep.related||[]), ...(s.related||[]), s.id]);
    keep.def_zh = longer(keep.def_zh, s.def_zh);
    keep.def_en = longer(keep.def_en, s.def_en);
    keep.prompt = longer(keep.prompt, s.prompt);
    keep.era = longer(keep.era, s.era);
    keep.origin = longer(keep.origin, s.origin);
    removed.set(s.id, keep.id);
  }
  merged.push([zh, arr.map(x=>x.en), keep.en]);
}
const out = styles.filter(s => !removed.has(s.id));
for (const s of out) {
  s.related = uniq((s.related||[]).map(r => removed.get(r) || r)).filter(r => r !== s.id);
}
fs.writeFileSync(file, JSON.stringify(out, null, 2), 'utf8');
fs.writeFileSync(path.join(base,'data','dedupe-report.json'), JSON.stringify({ removed: removed.size, groups: merged }, null, 2), 'utf8');
console.log(JSON.stringify({ before: styles.length, after: out.length, removed: removed.size, groups: merged.length }, null, 2));