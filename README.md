# 历史刻度 · 大众历史探索小程序

从事件、人物、典籍或历史问题进入，沿时间线梳理背景、变化与影响，并对照中国与世界历史。教材是权威知识线索和回查入口，服务于面向大众的历史探索。

## 微信小程序

- 微信开发者工具导入本目录；项目根配置为 `project.config.json`，小程序根目录是 `miniprogram/`。
- 底部入口：首页、时间轴、我的。首页可搜索事件、人物、典籍与历史问题，并进入 7 篇问题专题、9 篇考古发现和 4 篇“古人一天”情景复原。
- 当前时间轴有 1016 条内容：567 条独立历史事件、449 条教材知识点；人物 135 位、典籍 100 部。已按内容类型分别标注，教材知识点不计入独立事件数。
- 同时代对照覆盖 19 个区域；本轮新增 287 条独立历史事件，独立事件数比竞品视频展示的 544 条多 23 条。人物和典籍详情均已补齐。
- 教材内容覆盖 11 册、240 个课次与活动，逐课提供知识梳理、关键知识、深入理解和原书页码。
- 课程详情拆成 11 个分包，单册数据约 90–260 KB；首页不会预载全部课程正文。
- 更新教材源数据后，在项目根目录运行 `node scripts/build-miniprogram.js`，重新生成小程序历史数据、教材索引和分包。
- `touristappid` 仅用于本地开发预览；提交体验版或发布前，需要换成已注册的小程序 AppID。
- 音频暂未接入；收藏保存在本机，历史内容与教材资料可离线查看。

## PC 原型预览

运行 `node server.js` 后打开 <http://127.0.0.1:4188/>。PC 原型和微信小程序共用同一批教材源内容。

## 教材内容说明

240 个课次与活动均提供深入阅读内容，覆盖盘点见 textbook-depth-audit.json；新增内容由 lesson-deep-reading-completion.js 维护。

学习卡以项目自己的表述梳理教材内容，不转录整本教材。原书册次与印刷页码用于定位；复核记录见 `textbook-coverage-audit.json`。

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
