# 世界风格图鉴 · Style Atlas

一部可检索的双语视觉风格词典，覆盖**图像 / 影像 / 动画 / 游戏 / 平面 / 建筑 / 工艺 / 数字艺术 / 网络美学**，并为词条配备参考图、可辨认的视觉特征、代表作品与生成提示词。

- **词条总数**：1827
- **有参考图**：1741（95.3%）
- **领域**：10 · **类别**：133
- **语言**：中文 / English
- **生成日期**：2026-12-14

打开 [index.html](../index.html) 浏览交互版；[styles.csv](../styles.csv) 可直接导入表格；[styles.json](../styles.json) 是完整结构化数据。

## 覆盖范围

| 领域 | 词条数 | 有参考图 |
|---|---:|---:|
| [图像 Image](by-domain/image.md) | 580 | 554 |
| [影像 Video](by-domain/video.md) | 146 | 133 |
| [动画 Animation](by-domain/animation.md) | 125 | 121 |
| [游戏 Game](by-domain/game.md) | 153 | 145 |
| [平面 Graphic](by-domain/design.md) | 107 | 98 |
| [建筑 Architecture](by-domain/architecture.md) | 127 | 125 |
| [工艺 Craft](by-domain/craft.md) | 140 | 138 |
| [数字 Digital](by-domain/digital.md) | 109 | 104 |
| [网络美学 Internet Aesthetic](by-domain/aesthetic.md) | 161 | 150 |
| [生成词法 Lexicon](by-domain/lexicon.md) | 179 | 173 |

各类别计数见 [coverage.md](coverage.md)。

## 词条结构

| 字段 | 说明 |
|---|---|
| `en` / `zh` | 规范英文名 / 中文名 |
| `aliases` | 别名、原文名、运动分支 |
| `domain` / `domains` | 主领域；同一术语跨领域时记录全部领域 |
| `kind` | movement / style / technique / genre / tradition / aesthetic / format / school / render |
| `category` | 所属大类 |
| `era` / `origin` | 年代与地域 |
| `def_zh` / `def_en` | 双语定义 |
| `cues` | 5–7 个可操作的视觉特征 |
| `refs` | 代表艺术家、作品、工作室或影片 |
| `prompt` | 可直接用于文生图/文生视频的英文提示词片段 |
| `img_q` / `wiki` | 配图检索词 / 对应维基条目 |
| `image` | 参考图文件、来源页、作者、授权 |

## 配图方法

1. 以词条的 `img_q` 在 Wikimedia Commons 检索，按标题关键词匹配、分辨率、长宽比与来源元数据打分。
2. 若检索结果弱，使用对应 Wikipedia 条目的首图，并回查 Commons 确认其为自由授权文件。
3. 仍无结果时回退到 The Metropolitan Museum of Art 开放数据。
4. 下载 640px 缩略图到 `images/`，保留原始文件页、作者与授权信息；无法获得自由版权图像的词条提供 Google 图片、Wikimedia、ArtStation、Pinterest 检索入口。

参考图是**风格锚点**，不是该风格唯一或最佳实例；跨媒介风格（尤其游戏、动画、当代商业视觉）受版权限制，自由图像覆盖率会低于艺术史词条。

## 使用

- 搜索支持英文名、中文名、别名、视觉特征、提示词与定义。
- 领域与类别可叠加筛选；排序支持年代、名称与「有图优先」。
- 详情页可一键复制提示词，并跳转相邻词条。
- `docs/by-domain/*.md` 是分领域表格版，适合打印或做资料库。

## 数据与授权

- 本项目生成的词条文本（定义、特征、提示词）可自由用于研究与创作。
- 每张参考图的版权与授权归原作者/机构所有，具体以 `image.page` 链接页面为准；使用时请保留署名与许可要求。
- 若某词条暂无自由版权配图，请使用详情页提供的外部检索入口，并自行确认授权。

## 已知边界

- 「所有风格」在实践上是一个开放集合：新运动、地区性工艺与商业微风格仍在不断产生。本版以**历史运动 + 全球区域传统 + 媒介技术 + 类型惯例 + 网络微美学 + 生成词法**六个维度组织，目标是覆盖主流创作与研究所需要的绝大多数可命名风格。
- 游戏、动画、广告等商业视觉的参考图受版权限制，优先使用开放许可素材；这不影响词条本身的定义与提示词。
- 年代为近似值；跨地域风格的起点常有争议，以主流艺术史断代为准。

## 文件

- `index.html` — 交互式图鉴
- `styles.csv` / `styles.json` — 数据
- `docs/by-domain/*.md` — 分领域表格
- `docs/coverage.md` — 覆盖与配图审计
- `data/merge-report.json` — 合并、去重、质量审计
- `data/image-report.json` — 配图统计
- `scripts/` — 合并、配图、构建脚本
