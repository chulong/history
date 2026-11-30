# 分层模型落地报告（小程序端）

生成时间：随 `node content-model/build-all.js` 一起更新。

## 一、做了什么

时间轴 1148 条事件和 240 课教材内容，现在走**同一套分层**，并且在小程序里真的渲染出来了。

改了三处：

| 位置 | 改动 |
|---|---|
| `content-model/build-timeline.js` | 1148 条事件接入分层，能挂上课次就有页码锚点 |
| `content-model/build-runtime.js` | 生成 `miniprogram/data/content-layers.js`（117KB：层代码 + 875 个图名，仍不存正文/图片） |
| `miniprogram/packages/bookNN/pages/lesson/` | 课时页按层分组渲染 + 学生/通识切换（11 册同源，改一次分发） |
| `miniprogram/pages/detail/` | 事件详情页显示「教材/扩充」标签与课本页码 |

## 二、事件层：571 条能回到课本

| 指标 | 数量 |
|---|---|
| 事件总数 | 1148 |
| 挂上课本（教材层，带页码） | 571（50%） |
| 项目自扩（扩充层，无页码） | 577（50%） |
| china 线 | 297 / 449 |
| world 线 | 274 / 699 |

判定规则不是猜的：`history-textbook-links` 与 `curriculum-timeline-links` 两张表里能查到课次 id 的，就是教材层；查不到的，就是项目自己扩的。每一条都留下 `lessons` 数组，可以点回去。

页码取「最具体」的那本课次——跨度最小者优先。早期版本跨册取极值，`qin-unification` 被算成 `P2—P49`，是错的；现在是 `P44—P49`。

自动打上的标签：`data` 497 / `quote` 261 / `boundary` 189 / `archaeology` 112。

## 三、课时页：同一份数据，两种读法

- 学生模式：教材 → 扩充（默认折叠）→ 读法；考点在前，推演不出现。
- 通识模式：教材 → 扩充 → 读法 → 推演；考点不出现。

两种模式读的是同一个 `layered-content.json`，只是层的顺序、折叠、隐藏不同。**改一处，两边同时生效。**

全库 240 课 × 2 种读法，合计渲染 6340 块，0 失败、0 空分组。

## 四、修掉的一个线上问题

`book-03-l19`（七七事变与全民族抗战）的 `expanded` 数组第 9 项是空对象 `{}`——编译脚本用展开语义保留了源文件的稀疏空洞。结果这一课在详情页会渲染出**一张没有标题也没有正文的空卡片**。全库就这一处。

现在渲染时跳过空块，并在页面上明确说明：「本课源文件中有一处空位，对应内容尚未撰写——这不是被删掉的，是原本就没写。」

另有 6 课（`book-01-l05`~`l10`）的 36 块扩充内容此前被编译脚本短路丢弃，现在补回，并在课时页单独列出「补回内容」，每块仍标注它属于哪一层。

## 五、包体积：从 2368KB 压到 1947KB

主包原来 2368KB，超过微信 2MB 上限，**上传会失败**。

做了一次可达性分析：从 `app.js` 和各页面入口顺着 `require` 图走，25 个数据文件里只有 17 个在运行时会加载，另外 8 个是构建期输入（已被合并进 `history.js`），纯属打包时多带的。

这 8 个共 421KB，写进 `project.config.json` 的 `packOptions.ignore` 排除掉：

```
timeline-expansion-round2.js 125KB   timeline-additions.js     73KB
timeline-expansion.js         61KB   catalog-additions.js      60KB
timeline-expansion-round4.js  42KB   history-bridges.js        37KB
timeline-expansion-round3.js  15KB   timeline-source-curation.js 8KB
```

结果：2368KB → **1947KB**，进限。新增的分层索引只占 117KB（层代码 + 图名），远小于腾出来的空间。

**当前实测：主包 1841KB / 2048KB（余 207KB），分包合计 2495KB。**

## 五之二、构建闸门（本轮新增两道）

`build-runtime.js` 现在会在写文件之前先过两道检查，任一不过 `exit 1`、**不产出半成品**：

1. **分区页与模板一致**——11 册 `packages/bookXX/pages/lesson/` 必须与 `scripts/miniprogram-templates/lesson/` 逐文件 md5 相同。因为模板目录才是唯一源文件，构建时整目录覆盖；只在 `packages/*` 改 UI，下次构建全丢（本轮真丢过一次）。
2. **编译后块数 ≥ 源块数（R1）**——逐课比较「源文件应渲染块数」与「book.js 实际块数」，少了就报 `book-07-l01 源 9 → 线上 8` 这类具体差异。这条闸门拦住的是「编译阶段静默丢块」这一类事故，不再靠事后抽查。

## 六、还没做的

- 577 条扩充事件没有页码锚点。它们本来就来自项目自扩，不该硬编一个页码——要么补写课本依据，要么就明确标成「扩充」。
- 推演层只有 16 块，集中在 `history-days` 的 4 个场景。全库最好的边界标注模板（`basis` 字段）用得还很省。
- 一手史料原文引用仍是 0 处。这是与竞品差距最大的一项，也是唯一没法靠已有数据推导、必须新增的。
