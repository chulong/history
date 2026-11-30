# 模拟器自动化验收报告

日期：2025-11（微信开发者工具 3.18.1，基础库 3.18.1，macOS）
被测包：`/Users/dongdeliu/work/workme/history`（commit 见 git log，tag `v0.9.0-content-complete` 之后）
AppID：`wx1cd306bbdc7a40be`

## 一、方法

不用自建 Page 桩，也不手点。用开发者工具官方 skill CLI 驱动**真实模拟器**：

```bash
wechatide -c pi open_project_window --project /Users/dongdeliu/work/workme/history
wechatide -c pi automation_navigate  --project <p> --action reLaunch --url <path>
wechatide -c pi automation_evaluate  --project <p> --fn-source "function(){...}"
wechatide -c pi automation_element_action --project <p> --action tap|text|size --selector <css>
wechatide -c pi automation_page_action    --project <p> --action callMethod|querySelectorAll|getData
wechatide -c pi get_simulator_console     --project <p> --command "grep -i error"
wechatide -c pi simulator_screenshot      --project <p> --path <jpg>
```

即：**页面是模拟器真渲染出来的**，断言读的是真 DOM 和真 `data`，不是桩。截图在 `/tmp/wxaccept/01-home.jpg` … `08-doc-privacy.jpg`。

## 二、结果：23 / 23 通过

| # | 检查 | 实测 |
|---|---|---|
| 1 | 首页加载 | 中国历史线 · 1148 节点 · 首条「河姆渡遗址保存早期稻作与干栏建筑」 |
| 2 | 目录选册并列课 | 中国历史·七年级上册 · 4 组 / 21 课 · 全库 240 课 |
| 3 | 课时页（分包） | `book-04-l05`《三大改造》 |
| 4 | 教材页码 | 「原书第 23—26 页」 |
| 5 | 五态 ready | `state=ready`、史料 1 条 |
| 6 | 出处是报纸版次 | 《人民日报·1956年1月11日第1版，北京市资本主义工商业全部实行公私合营》 |
| 7 | 已校勘 | `verified=1` |
| 8 | 史料卡片真渲染 | 1 个节点，书名号无嵌套 |
| 9 | 长串不溢出 | 宽 256px / 屏宽 375px，折 2 行 |
| 10 | 三层分组 | 教材 4 · 扩充 8 · 读法 1（插图 0 幅，本课无图注） |
| 11 | 两种读法顺序不同 | 学生 `教材 > 读法 > 扩充`；通识 `教材 > 扩充 > 读法` |
| 12 | 学生模式多出考点块 | 「关键知识」入口 1 · 自检块 1（通识模式无） |
| 13 | 「含教材原句」标记 | `book-01-l01` 2 处 · 「含教材原句 · 见教材 P2—P7」 |
| 14 | 标记带页码 | 是 |
| 15 | 无底本课如实标注 | `book-05-l01` `state=nosource`、史料 0 条，写清「教材没引文献，公版底本里也没有古埃及文献」 |
| 16 | 时间轴 | 共 448 节点 · 首屏 40 · 17 组时代 · 中国历史线 · 可加载更多 |
| 17 | 我的页使用说明区 | 6 张入口卡 + 意见反馈按钮 1 |
| 18 | 意见反馈按钮 | `open-type="feedback"` 存在 |
| 19-22 | 三份文档 | 关于 5 节 / 隐私 5 节（8 段正文真渲染）/ 协议 5 节 · 更新日期 2025年1月 |
| 23 | 搜索页 | `query`/`results`/`filters` 等 data 齐全 |

## 三、真点击链路（不是 reLaunch，是点出来的）

| 操作 | 结果 |
|---|---|
| 首页「拖动时间轴 ›」 | → `pages/matrix/matrix` |
| 首页搜索入口 | → `pages/search/search` |
| 目录「初中/高中」切换 | 高中 → 5 册（纲要上、纲要下、选必 1/2/3） |
| 目录切册 | `book-01` → `book-02`（七下 · 22 课） |
| 目录点课卡 | → `packages/book01/pages/lesson/lesson`《北京人》· 2 组 · 史料 1 · 插图 9 |
| 课时页返回 | 回目录，册与课保持 |
| 课时页「下一课」 | 正常翻页 |
| 目录搜索输入「三大改造」 | 1 条命中，点结果 → `packages/book04/...`《三大改造》 |
| 收藏切换 | False → True，写入 `historyFavorites` 本地存储 |
| 课时页分享 | `onShareAppMessage` 返回 `/packages/book01/pages/lesson/lesson?id=book-01-l01` |
| 我的页点「隐私保护指引」 | → `pages/doc/doc`，标题正确、5 节 |

## 四、这轮验收抓到并修掉的真问题

**每个页面 `invalid page.json ["enableShareAppMessage"]`** —— 17 个 json（5 主包页 + 11 分包 lesson + 1 模板）都写了这个字段，它不是小程序页面配置的合法键，开发者工具每页一条警告，上传时也是噪声。

已从 17 个文件删除并重跑 `build-miniprogram.js`，11 份 `lesson.json` md5 仍完全一致。刷新模拟器后 `grep -i error` / `grep -i warn` **均为空**。

> 之前 `[Page route 错误] routeDone with a webviewId 15 is not found` 只在自动化连续 `reLaunch` 打桩式跳转时出现一次，正常点击链路无复现，判为自动化操作过快，不是产品缺陷。

## 五、没覆盖到的（诚实清单）

| 项 | 为什么没覆盖 | 怎么办 |
|---|---|---|
| 真机（iOS / Android） | 模拟器不等于真机：字体、行高、`scroll-view` 惯性、分包下载、存储配额都不同 | 上传体验版后自己用手机走一遍（RELEASE-CHECKLIST 12 条） |
| 弱网 / 首屏分包下载 | 模拟器本地包无下载耗时 | 真机切 3G 或飞行模式边界各测一次 |
| 长列表滚动性能 | 时间轴 448 节点、首屏 40，未做帧率测量 | 真机上下快滑，看是否掉帧 |
| 低版本基础库 | 只测了 3.18.1 | 后台把最低基础库设为 2.x 前先确认 API 用量（当前无新 API） |
| tabBar 图标 | 纯文字，无 iconPath | 观感问题，非阻断；出了 3 个 81×81 图标再换 |
| 分享卡片封面 | 未设 `imageUrl` | 分享出去是灰底文字卡，可接受 |

## 六、复现

```bash
# 需要开发者工具已登录（wechatide -c pi check_wechatide_status 看 loginExpired）
python3 /tmp/mcp-accept.py     # 23 项，输出 /tmp/wxaccept/report.json + 8 张截图
python3 /tmp/flow5.py          # 真点击链路
```

脚本刻意不进仓库（依赖本机开发者工具与绝对路径）。要固化就把 `自动化验收` 做成 npm script，前置条件是登录态。
