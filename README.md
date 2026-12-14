# 世界风格图鉴 · Style Atlas

**1827 个双语视觉风格词条，1741 张参考图，覆盖图像、影像、动画、游戏、平面、建筑、工艺、数字艺术与网络美学。**

打开 **[index.html](index.html)** 即可检索、筛选、查看参考图并复制生成提示词。

## 一览

| 指标 | 数值 |
|---|---:|
| 词条 | 1827 |
| 有参考图 | 1741 |
| 领域 | 10 |
| 类别 | 133 |
| 语言 | 中文 / English |

| 领域 | 词条数 |
|---|---:|
| 图像 Image | 580 |
| 影像 Video | 146 |
| 动画 Animation | 125 |
| 游戏 Game | 153 |
| 平面 Graphic | 107 |
| 建筑 Architecture | 127 |
| 工艺 Craft | 140 |
| 数字 Digital | 109 |
| 网络美学 Internet Aesthetic | 161 |
| 生成词法 Lexicon | 179 |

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
