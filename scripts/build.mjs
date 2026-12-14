import fs from 'node:fs';
import path from 'node:path';

const base = path.resolve(process.argv[2] ?? '.');
const dataDir = path.join(base, 'data');
const src = path.join(dataDir, 'styles.final.json');
const styles = JSON.parse(fs.readFileSync(fs.existsSync(src) ? src : path.join(dataDir, 'styles.merged.json'), 'utf8'));
const ORDER = ['image','video','animation','game','design','architecture','craft','digital','aesthetic','lexicon'];
const LABEL = {image:'图像 Image',video:'影像 Video',animation:'动画 Animation',game:'游戏 Game',design:'平面 Graphic',architecture:'建筑 Architecture',craft:'工艺 Craft',digital:'数字 Digital',aesthetic:'网络美学 Internet Aesthetic',lexicon:'生成词法 Lexicon'};
styles.sort((a,b)=>(ORDER.indexOf(a.domain)-ORDER.indexOf(b.domain))||a.en.localeCompare(b.en));
styles.forEach((s,i)=>s._n=i+1);

const withImg = styles.filter(s=>s.image?.file);
const categories = [...new Set(styles.map(s=>s.category))];
const domainCounts = ORDER.map(d=>[d, styles.filter(s=>s.domain===d).length]).filter(x=>x[1]);
const sourceCounts = {};
for (const s of withImg) sourceCounts[s.image.source]=(sourceCounts[s.image.source]||0)+1;
const noImg = styles.filter(s=>!s.image?.file);
const defZhMissing = styles.filter(s=>!s.def_zh || s.def_zh.length<10);
const date = new Date().toISOString().slice(0,10);

// ---------- index.html ----------
let tpl = fs.readFileSync(path.join(base,'site','template.html'),'utf8');
const jsonForHtml = JSON.stringify(styles).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
tpl = tpl.replace('__DATA__', jsonForHtml).replace(/__DATE__/g, date);
fs.writeFileSync(path.join(base,'index.html'),tpl,'utf8');

// ---------- styles.json / csv ----------
fs.writeFileSync(path.join(base,'styles.json'), JSON.stringify(styles,null,2),'utf8');
const q = v => '"' + String(v==null?'':v).replace(/"/g,'""').replace(/\r?\n/g,' ') + '"';
const cols = ['id','en','zh','aliases','domain','domains','kind','category','era','origin','def_zh','def_en','cues','refs','prompt','wiki','image_file','image_source','image_page','image_license','image_artist','tags'];
const csv = [cols.join(',')].concat(styles.map(s=>[
  s.id,s.en,s.zh,(s.aliases||[]).join(' | '),s.domain,(s.domains||[]).join(' | '),s.kind,s.category,s.era,s.origin,
  s.def_zh,s.def_en,(s.cues||[]).join(' | '),(s.refs||[]).join(' | '),s.prompt,s.wiki,
  s.image?.file||'',s.image?.source||'',s.image?.page||'',s.image?.license||'',s.image?.artist||'',(s.tags||[]).join(' | ')
].map(q).join(','))).join('\r\n');
fs.writeFileSync(path.join(base,'styles.csv'),'\ufeff'+csv,'utf8');

// ---------- docs ----------
const docs = path.join(base,'docs');
fs.mkdirSync(path.join(docs,'by-domain'),{recursive:true});
const table = (arr)=>['| # | 参考图 | 词条 | 年代 / 地域 | 定义 | 视觉特征 | 提示词 |','|---|---|---|---|---|---|---|']
  .concat(arr.map(s=>{
    const img = s.image?.file ? '![](../'+s.image.file.replace(/\\/g,'/')+')' : '—';
    const cell = v => String(v==null?'':v).replace(/\|/g,'\\|').replace(/\r?\n/g,' ');
    return '| '+s._n+' | '+img+' | **'+cell(s.en)+'**<br>'+cell(s.zh)+' | '+cell(s.era)+'<br>'+cell(s.origin)+' | '+cell(s.def_zh)+' | '+cell((s.cues||[]).join('；'))+' | `'+cell(s.prompt)+'` |';
  })).join('\n');

for (const [d,n] of domainCounts) {
  const arr = styles.filter(s=>s.domain===d);
  const head = '# '+LABEL[d]+'\n\n共 **'+n+'** 个词条。参考图来自 Wikimedia Commons / Wikipedia / 博物馆开放数据，授权见各图源页面。\n\n';
  fs.writeFileSync(path.join(docs,'by-domain',d+'.md'), head+table(arr),'utf8');
}

const domainTable = ['| 领域 | 词条数 | 有参考图 |','|---|---:|---:|']
  .concat(domainCounts.map(([d,n])=>'| ['+LABEL[d]+'](by-domain/'+d+'.md) | '+n+' | '+styles.filter(s=>s.domain===d&&s.image?.file).length+' |')).join('\n');
const sourceTable = ['| 图片来源 | 数量 |','|---|---:|'].concat(Object.entries(sourceCounts).sort((a,b)=>b[1]-a[1]).map(([k,v])=>'| '+k+' | '+v+' |')).join('\n');
const catTable = ['| 类别 | 词条数 |','|---|---:|'].concat(Object.entries(categories.reduce((a,c)=>{a[c]=(a[c]||0)+1;return a;},{})).sort((a,b)=>b[1]-a[1]).map(([k,v])=>'| '+k+' | '+v+' |')).join('\n');

const readme = `# 世界风格图鉴 · Style Atlas

一部可检索的双语视觉风格词典，覆盖**图像 / 影像 / 动画 / 游戏 / 平面 / 建筑 / 工艺 / 数字艺术 / 网络美学**，并为词条配备参考图、可辨认的视觉特征、代表作品与生成提示词。

- **词条总数**：${styles.length}
- **有参考图**：${withImg.length}（${(withImg.length/styles.length*100).toFixed(1)}%）
- **领域**：${domainCounts.length} · **类别**：${categories.length}
- **语言**：中文 / English
- **生成日期**：${date}

打开 [index.html](../index.html) 浏览交互版；[styles.csv](../styles.csv) 可直接导入表格；[styles.json](../styles.json) 是完整结构化数据。

## 覆盖范围

${domainTable}

各类别计数见 [coverage.md](coverage.md)。

## 词条结构

| 字段 | 说明 |
|---|---|
| \`en\` / \`zh\` | 规范英文名 / 中文名 |
| \`aliases\` | 别名、原文名、运动分支 |
| \`domain\` / \`domains\` | 主领域；同一术语跨领域时记录全部领域 |
| \`kind\` | movement / style / technique / genre / tradition / aesthetic / format / school / render |
| \`category\` | 所属大类 |
| \`era\` / \`origin\` | 年代与地域 |
| \`def_zh\` / \`def_en\` | 双语定义 |
| \`cues\` | 5–7 个可操作的视觉特征 |
| \`refs\` | 代表艺术家、作品、工作室或影片 |
| \`prompt\` | 可直接用于文生图/文生视频的英文提示词片段 |
| \`img_q\` / \`wiki\` | 配图检索词 / 对应维基条目 |
| \`image\` | 参考图文件、来源页、作者、授权 |

## 配图方法

1. 以词条的 \`img_q\` 在 Wikimedia Commons 检索，按标题关键词匹配、分辨率、长宽比与来源元数据打分。
2. 若检索结果弱，使用对应 Wikipedia 条目的首图，并回查 Commons 确认其为自由授权文件。
3. 仍无结果时回退到 The Metropolitan Museum of Art 开放数据。
4. 下载 640px 缩略图到 \`images/\`，保留原始文件页、作者与授权信息；无法获得自由版权图像的词条提供 Google 图片、Wikimedia、ArtStation、Pinterest 检索入口。

参考图是**风格锚点**，不是该风格唯一或最佳实例；跨媒介风格（尤其游戏、动画、当代商业视觉）受版权限制，自由图像覆盖率会低于艺术史词条。

## 使用

- 搜索支持英文名、中文名、别名、视觉特征、提示词与定义。
- 领域与类别可叠加筛选；排序支持年代、名称与「有图优先」。
- 详情页可一键复制提示词，并跳转相邻词条。
- \`docs/by-domain/*.md\` 是分领域表格版，适合打印或做资料库。

## 数据与授权

- 本项目生成的词条文本（定义、特征、提示词）可自由用于研究与创作。
- 每张参考图的版权与授权归原作者/机构所有，具体以 \`image.page\` 链接页面为准；使用时请保留署名与许可要求。
- 若某词条暂无自由版权配图，请使用详情页提供的外部检索入口，并自行确认授权。

## 已知边界

- 「所有风格」在实践上是一个开放集合：新运动、地区性工艺与商业微风格仍在不断产生。本版以**历史运动 + 全球区域传统 + 媒介技术 + 类型惯例 + 网络微美学 + 生成词法**六个维度组织，目标是覆盖主流创作与研究所需要的绝大多数可命名风格。
- 游戏、动画、广告等商业视觉的参考图受版权限制，优先使用开放许可素材；这不影响词条本身的定义与提示词。
- 年代为近似值；跨地域风格的起点常有争议，以主流艺术史断代为准。

## 文件

- \`index.html\` — 交互式图鉴
- \`styles.csv\` / \`styles.json\` — 数据
- \`docs/by-domain/*.md\` — 分领域表格
- \`docs/coverage.md\` — 覆盖与配图审计
- \`data/merge-report.json\` — 合并、去重、质量审计
- \`data/image-report.json\` — 配图统计
- \`scripts/\` — 合并、配图、构建脚本
`;
fs.writeFileSync(path.join(docs,'README.md'),readme,'utf8');

const coverage = `# 覆盖与配图审计

- 词条：${styles.length}
- 有参考图：${withImg.length}
- 无自由版权参考图：${noImg.length}
- 定义过短（<10字）：${defZhMissing.length}
- 类别：${categories.length}

## 领域

${domainTable}

## 类别

${catTable}

## 图片来源

${sourceTable}

## 无参考图词条（${noImg.length}）

${noImg.length?noImg.map(s=>'- '+s.en+' / '+s.zh+'（'+s.domain+'）').join('\n'):'无。'}

## 定义过短词条

${defZhMissing.length?defZhMissing.map(s=>'- '+s.en+' / '+s.zh).join('\n'):'无。'}
`;
fs.writeFileSync(path.join(docs,'coverage.md'),coverage,'utf8');

const rootReadme = `# 世界风格图鉴 · Style Atlas

**${styles.length} 个双语视觉风格词条，${withImg.length} 张参考图，覆盖图像、影像、动画、游戏、平面、建筑、工艺、数字艺术与网络美学。**

打开 **[index.html](index.html)** 即可检索、筛选、查看参考图并复制生成提示词。

## 一览

| 指标 | 数值 |
|---|---:|
| 词条 | ${styles.length} |
| 有参考图 | ${withImg.length} |
| 领域 | ${domainCounts.length} |
| 类别 | ${categories.length} |
| 语言 | 中文 / English |

| 领域 | 词条数 |
|---|---:|
${domainCounts.map(([d,n])=>'| '+LABEL[d]+' | '+n+' |').join('\n')}

## 快速开始

- 直接双击 **index.html**（离线可用，图片在 images/ 内）。
- 搜索框支持英文名、中文名、别名、视觉特征与提示词；按 / 聚焦。
- 领域与类别可叠加筛选；详情页可复制 prompt、跳转相邻词条。
- 数据：**styles.csv**（Excel 可直接打开）、**styles.json**（完整字段）。
- 分领域表格：**docs/by-domain/**；方法与配图审计：**docs/README.md**、**docs/coverage.md**。

## 收录标准

一个词条被收录，需满足至少一项：

1. 有可命名的**视觉后果**（线条、色彩、构图、材质、光照、渲染方式），而不只是叙事题材。
2. 是艺术史/设计史中的**运动、流派、时期或国家/地区传统**。
3. 是摄影、电影、动画、游戏中的**技术、格式、类型惯例或美术方向**。
4. 是可被识别的**网络美学、亚文化视觉或生成词法修饰项**。

纯文学类型、单个艺术家、单件作品、品牌名不作为独立词条；跨领域术语合并为一条并记录全部领域。

## 配图与授权

参考图优先来自 Wikimedia Commons / Wikipedia 的公有领域或 CC 素材，并保留文件页、作者与授权；无自由版权图像时提供 Google 图片、Wikimedia、ArtStation、Pinterest 检索入口。图片版权归原作者/机构，使用前请核对来源页许可。

## 重新生成

    node scripts/merge.mjs .
    node scripts/dedupe-zh.mjs .
    node scripts/images.mjs .
    node scripts/fill-images.mjs .
    node scripts/build.mjs .

配图脚本需要能访问 Wikimedia Commons；本机通过系统代理访问。构建脚本会生成 index.html、styles.csv、styles.json 与 docs/。
`;
fs.writeFileSync(path.join(base,'README.md'),rootReadme,'utf8');

console.log(JSON.stringify({total:styles.length,with_image:withImg.length,no_image:noImg.length,domains:domainCounts,categories:categories.length,sources:sourceCounts,short_defs:defZhMissing.length},null,2));