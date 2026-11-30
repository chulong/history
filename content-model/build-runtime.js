/**
 * 生成小程序运行时用的极小分层索引：miniprogram/data/content-layers.js
 *
 * 关键：不复制正文。正文已经在 packages/*​/data/book.js 的 expanded 里，
 * 这里只存「与 expanded 下标一一对应的层代码」，所以文件只有几十 KB。
 */
const fs = require('node:fs');
const path = require('node:path');
const { LAYERS, MODES, ORIGIN_LAYER } = require('./layers');

const root = path.resolve(__dirname, '..');
const byPattern = (p) => fs.readdirSync(root).filter((f) => p.test(f)).sort();
const mergeModules = (files) => Object.assign({}, ...files.map((f) => require(path.join(root, f))));

const SRC = {
  'lesson-expansions': mergeModules(byPattern(/^lesson-expansions(?:-book-\d{2})?\.js$/)),
  'lesson-curated-content': mergeModules(byPattern(/^lesson-curated-content-book-\d{2}\.js$/)),
  'lesson-enrichments': mergeModules(byPattern(/^lesson-enrichments-book-\d{2}\.js$/)),
  'lesson-connections': require(path.join(root, 'lesson-connections.js')),
  'lesson-depth-notes': require(path.join(root, 'lesson-depth-notes.js')),
};
const book02Order = require(path.join(root, 'lesson-book-02-deep-reading.js')).order || {};
const sourceIndex = require(path.join(root, 'textbook-source-index.json'));
const layerCites = require('./layer-cites.json');   // 课 → 引了教材原句的块下标（与 expanded 对齐）
const faviconCode = { exam: 'e', textbook: 't', context: 'c', method: 'm', infer: 'i' };

/** 复刻 build-miniprogram 的 assembled 顺序，让下标与线上 expanded 严格对齐。 */
function assembledSources(lessonId) {
  const curated = SRC['lesson-curated-content'][lessonId];
  let list;
  let dropped = [];
  if (curated) {
    list = (curated || []).map((b) => ({ from: 'lesson-curated-content', b }));
    dropped = [
      ...(SRC['lesson-expansions'][lessonId] || []).map((b) => ({ from: 'lesson-expansions', b })),
      ...(SRC['lesson-connections'][lessonId] || []).map((b) => ({ from: 'lesson-connections', b })),
      ...(SRC['lesson-depth-notes'][lessonId] || []).map((b) => ({ from: 'lesson-depth-notes', b })),
    ];
  } else {
    list = [
      ...(SRC['lesson-expansions'][lessonId] || []).map((b) => ({ from: 'lesson-expansions', b })),
      ...(SRC['lesson-connections'][lessonId] || []).map((b) => ({ from: 'lesson-connections', b })),
      ...(SRC['lesson-depth-notes'][lessonId] || []).map((b) => ({ from: 'lesson-depth-notes', b })),
    ];
  }
  // 与编译脚本一致：用展开语义保留稀疏空洞，保证下标与 expanded 相同
  const items = [...list, ...(SRC['lesson-enrichments'][lessonId] || []).map((b) => ({ from: 'lesson-enrichments', b }))];
  const order = book02Order[lessonId];
  return { items: order ? order.map((i) => items[i]) : items, dropped };
}

const lessons = {};
const shipped = {};   // 构建后每课实际渲染块数
const sourced = {};   // 源文件应渲染块数
let overrides = 0;
let emptySlots = 0;

for (let i = 1; i <= 11; i++) {
  const bookPath = path.join(root, 'miniprogram/packages', `book${String(i).padStart(2, '0')}`, 'data/book.js');
  if (!fs.existsSync(bookPath)) continue;
  const book = require(bookPath);
  for (const lesson of book.lessons) {
    const expanded = (lesson.study && lesson.study.expanded) || [];
    const { items, dropped } = assembledSources(lesson.id);
    let codes = '';
    for (let k = 0; k < expanded.length; k++) {
      const it = items[k];
      if (!it || !it.b || !it.b.title) { codes += 'x'; emptySlots++; continue; }
      codes += faviconCode[ORIGIN_LAYER[it.from]] || 't';
    }
    if (codes.length !== expanded.length) overrides++;
    shipped[lesson.id] = expanded.filter((b) => b && b.title).length;
    sourced[lesson.id] = items.filter((it) => it && it.b && it.b.title).length;

    const p = sourceIndex[lesson.id] || {};
    const anchor = p.printStart
      ? `P${p.printStart}${p.printEnd && p.printEnd !== p.printStart ? `—P${p.printEnd}` : ''}`
      : null;

    const entry = { a: anchor, m: codes };
    // 教材插图：只存图名，不存图片。页码取本课印刷页起止。
    if (p.illustrations && p.illustrations.length) entry.f = p.illustrations;
    // 扩块里引了教材原句的：标出来，读者才知道哪半句是教材的话
    const cites = (layerCites[lesson.id] || []).filter((i) => i < expanded.length && expanded[i] && expanded[i].title);
    if (cites.length) entry.k = cites;
    if (dropped.length) {
      entry.r = dropped.map(({ from, b }) => ({
        l: faviconCode[ORIGIN_LAYER[from]] || 't',
        t: b.title,
        b: b.body,
      }));
    }
    if (codes.includes('x')) entry.h = true;
    lessons[lesson.id] = entry;
  }
}

// 事件层：直接读已算好的 timeline-layers.json
const timeline = require('./timeline-layers.json');
const events = {};
const tagCode = { data: 'd', archaeology: 'a', boundary: 'b', quote: 'q' };
for (const e of timeline) {
  const k = (e.tags || []).map((t) => tagCode[t]).filter(Boolean).join('');
  events[e.id] = { l: e.layer === 'textbook' ? 't' : 'c', a: e.anchor ? e.anchor.replace('课本 ', '') : null, k };
}


/* ---- 校验：分区页必须与模板一致（模板才是唯一源文件） ---- */
const tmplDir = path.join(root, 'scripts/miniprogram-templates/lesson');
const crypto = require('node:crypto');
const md5 = (f) => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
const drift = [];
for (let i = 1; i <= 11; i++) {
  const dir = path.join(root, 'miniprogram/packages', `book${String(i).padStart(2, '0')}`, 'pages/lesson');
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(tmplDir)) {
    const a = path.join(tmplDir, f);
    const b = path.join(dir, f);
    if (!fs.existsSync(b) || md5(a) !== md5(b)) drift.push(`book${String(i).padStart(2, '0')}/${f}`);
  }
}
if (drift.length) {
  console.error(`\n✗ 分区页与模板不一致（${drift.length} 个文件）：改 UI 请改 scripts/miniprogram-templates/lesson/ 后重跑构建`);
  console.error('  ' + drift.slice(0, 6).join('\n  '));
  process.exit(1);
}

/* ---- 校验：编译后块数不得少于源块数（R1） ---- */
const codeOf = (id) => faviconCode[id];
const out = `/* 自动生成，请勿手改。生成脚本：content-model/build-runtime.js
 *
 * 内容分层索引：只存层代码，不存正文。
 * 课次的 m 字段与各册 data/book.js 里 study.expanded 的下标一一对应。
 * 层代码：e 考点 / t 教材 / c 扩充 / m 读法 / i 推演 / x 空块
 */
const LAYERS = {
${Object.entries(LAYERS).map(([id, v]) => `  ${codeOf(id)}: { name: '${v.name}', desc: '${v.desc}', collapsible: ${v.collapsible} },`).join('\n')}
};

const MODES = {
${Object.entries(MODES).map(([id, m]) => `  ${id}: { name: '${m.name}', desc: '${m.desc}', order: ${JSON.stringify(m.order.map(codeOf))}, fold: ${JSON.stringify(m.collapsed.map(codeOf))}, hide: ${JSON.stringify(m.hidden.map(codeOf))} },`).join('\n')}
};

const LESSONS = ${JSON.stringify(lessons)};

const EVENTS = ${JSON.stringify(events)};

function layersForLesson(id) {
  const entry = LESSONS[id];
  return entry ? entry.m : '';
}

/** 把 expanded 数组按层分组，返回按读法排好的分组。 */
function group(expanded, id, modeId) {
  const entry = LESSONS[id] || {};
  const codes = entry.m || '';
  const mode = MODES[modeId] || MODES.student;
  const buckets = {};
  (expanded || []).forEach((block, index) => {
    // x = 源文件空位，跳过，避免渲染空卡片
    if (!block || !block.title) return;
    const code = codes[index] || 't';
    if (!buckets[code]) buckets[code] = [];
    buckets[code].push(block);
  });
  return mode.order
    .filter((code) => !mode.hide.includes(code))
    .filter((code) => buckets[code] && buckets[code].length)
    .map((code) => ({
      code,
      name: LAYERS[code].name,
      desc: LAYERS[code].desc,
      folded: mode.fold.includes(code),
      anchor: entry.a,
      blocks: buckets[code],
    }));
}

module.exports = { LAYERS, MODES, LESSONS, EVENTS, layersForLesson, group };
`;

const lost = Object.keys(sourced).filter((id) => shipped[id] < sourced[id]);
if (lost.length) {
  console.error(`\n✗ ${lost.length} 课编译后丢块（违 R1）：`);
  console.error('  ' + lost.slice(0, 8).map((id) => `${id} 源 ${sourced[id]} → 线上 ${shipped[id]}`).join('\n  '));
  process.exit(1);
}

fs.writeFileSync(path.join(root, 'miniprogram/data/content-layers.js'), out);

const kb = (out.length / 1024).toFixed(1);
console.log('已写入 miniprogram/data/content-layers.js  ' + kb + ' KB');
console.log('课次索引', Object.keys(lessons).length, '| 事件索引', Object.keys(events).length);
console.log('空块', emptySlots, '| 下标对不齐', overrides, '| 带恢复内容的课', Object.values(lessons).filter((l) => l.r).length);
