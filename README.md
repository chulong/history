# 历史刻度 · 读懂教材与史料原文的小程序

教材为骨、史料为肉、页码为证。面向中学生（高中优先）梳理统编版历史教材，每条内容锚到原书印刷页码，每课配一手史料原文并注明出处。

也可从事件、人物、典籍或历史问题进入，沿时间线梳理背景、变化与影响，并对照中国与世界历史。学生模式与通识模式是同一份数据的两种读法，一键切换。

> 定位、内容规则与红线以 `content-model/RULES.md` 为准；对外话术走「学习梳理 + 页码定位」，不做题库、解析、AI 问答与音频。

## 微信小程序

- 微信开发者工具导入本目录；项目根配置为 `project.config.json`，小程序根目录是 `miniprogram/`。
- 底部入口：首页、时间轴、我的。首页可搜索事件、人物、典籍与历史问题，并进入 7 篇问题专题、9 篇考古发现和 4 篇“古人一天”情景复原。
- 当前时间轴有 1148 条事件：中国线 448 条、世界线 700 条；人物 135 位、典籍 100 部。已按内容类型分别标注。
- 同时代对照覆盖 19 个区域；本轮新增 287 条独立历史事件，独立事件数比竞品视频展示的 544 条多 23 条。人物和典籍详情均已补齐。
- 教材内容覆盖 11 册、240 个课次与活动，逐课提供知识梳理、关键知识、深入理解和原书页码。
- 课程详情拆成 11 个分包，单册约 158–348 KB；首页不会预载全部课程正文。主包约 1853 KB / 2048 KB（`project.config.json` 的 `packOptions.ignore` 已排除 8 个仅构建期使用的源数据文件，合计约 420 KB，它们已编译进 `data/content-layers.js`，无运行时引用）。
- 更新教材源数据或分区页 UI 后，按固定顺序重建：`node scripts/build-miniprogram.js` → `node content-model/build-all.js`。分区页的唯一源文件是 `scripts/miniprogram-templates/lesson/`，只在 `packages/*` 里改下次构建会被整目录覆盖。
- AppID 已是正式的 `wx1cd306bbdc7a40be`（备案中，可先发体验版），不要改回 `touristappid`。
- 按既定规则不做音频；收藏保存在本机，历史内容与教材资料可离线查看。

## PC 原型预览

运行 `node server.js` 后打开 <http://127.0.0.1:4188/>。PC 原型和微信小程序共用同一批教材源内容。

## 教材内容说明

240 个课次与活动均提供深入阅读内容，覆盖盘点见 textbook-depth-audit.json；新增内容由 lesson-deep-reading-completion.js 维护。

学习卡以项目自己的表述梳理教材内容，不转录整本教材。原书册次与印刷页码用于定位；复核记录见 `textbook-coverage-audit.json`。

教材 PDF 只作内部校核，不进仓库、不随项目分发；插图只挂图注名称（207 课 970 个），不转载图片。

## 史料出处标注

每条史料卡都分两种标注，不把我们补的当成教材引的：

| 标注 | 判据 | 数量 |
|---|---|---|
| 教材本课引文 | 引文在本课教材页范围内可逐字找到 | 188 条 |
| 课外补充 · 教材本课没引这段 | 来自公版底本 / 报刊 / 跨册补充 | 50 条 |

判定不靠人工印象：跑 `python3 content-model/check-quote-origin.py` 把本课 PDF 抽成文字逐字比对；`content-model/build-quotes.js` 在 `origin` 缺失时直接构建失败。初判为「教材引」的 71 条里有 28 条复核后改成了补充。

覆盖现状：240 课中 220 课已上线史料（9 课是活动课、11 课无一手文献底本，均如实写明原因，不出假引文）。教材内容 11 册 240 课 100% 有页码。

## 命名与搜索优化

- 小程序名：`历史刻度`（含"历史"词根，可进入微信搜一搜"历史"的候选池）。简称：`历史刻度`。
- 标语（用于简介、首页副标题、海报落款）：`用一把刻度，量两千年`。
- `sitemap.json` 已允许全部页面被微信索引；页面标题按"历史刻度｜具体内容"结构动态设置，240 个课次与每条历史事件各是一个长尾索引入口。
- 头像源文件 `design/avatar/avatar.html`，上传用 `design/avatar/avatar-144.png`。重新生成：

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu \
  --hide-scrollbars --window-size=576,576 --screenshot=design/avatar/avatar-576.png \
  "file://$PWD/design/avatar/avatar.html"
sips -z 144 144 design/avatar/avatar-576.png --out design/avatar/avatar-144.png
```
