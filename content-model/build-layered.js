/**
 * 把 240 课次重新编译成「带来源标签」的内容模型。
 *
 * 与原 build-miniprogram.js 的区别：
 *   1. 每块正文带 layer + from，能回答「这句谁说的」。
 *   2. 修复 lessonCuratedContent[...] || [...] 的短路丢弃，被丢的小节进 restored，不删。
 *   3. 每块带页码锚点，教材层可回查。
 */
const fs = require('node:fs');
const path = require('node:path');
const { classify, LAYERS, MODES } = require('./layers');

const root = path.resolve(__dirname, '..');
const byPattern = (p) => fs.readdirSync(root).filter((f) => p.test(f)).sort();
const mergeModules = (files) => Object.assign({}, ...files.map((f) => require(path.join(root, f))));

const SRC = {
  'lesson-expansions': mergeModules(byPattern(/^lesson-expansions(?:-book-\d{2})?\.js$/)),
  'lesson-curated-content': mergeModules(byPattern(/^lesson-curated-content-book-\d{2}\.js$/)),
  'lesson-enrichments': mergeModules(byPattern(/^lesson-enrichments-book-\d{2}\.js$/)),
  'lesson-narratives': mergeModules(byPattern(/^lesson-narratives-book-\d{2}\.js$/)),
  'lesson-connections': require(path.join(root, 'lesson-connections.js')),
  'lesson-depth-notes': require(path.join(root, 'lesson-depth-notes.js')),
  'lesson-deep-reading': mergeModules([
    'lesson-deep-reading-completion.js',
    'lesson-deep-reading-revisions.js',
  ].filter((f) => fs.existsSync(path.join(root, f)))),
  'textbook-study-guide': require(path.join(root, 'textbook-study-guide.js')),
};
const sourceIndex = require(path.join(root, 'textbook-source-index.json'));
const book02Order = fs.existsSync(path.join(root, 'lesson-book-02-deep-reading.js'))
  ? require(path.join(root, 'lesson-book-02-deep-reading.js')).order || {}
  : {};

/** 展开源数组；稀疏空洞（源文件里就是空的）单独记下来，不当作 undefined 抛掉。 */
function phase(list, from) {
  const out = [];
  const holes = [];
  const src = list || [];
  for (let i = 0; i < src.length; i++) {
    if (!(i in src) || !src[i]) {
      holes.push({ from, index: i });
      continue;
    }
    out.push({ from, title: src[i].title, body: src[i].body });
  }
  out.holes = holes;
  return out;
}

/** 复刻当前编译管线，但保留来源；同时算出被短路丢掉的部分。 */
function assemble(lessonId) {
  const curated = SRC['lesson-curated-content'][lessonId];
  const exp = SRC['lesson-expansions'][lessonId] || [];
  const conn = SRC['lesson-connections'][lessonId] || [];
  const depth = SRC['lesson-depth-notes'][lessonId] || [];
  const enr = SRC['lesson-enrichments'][lessonId] || [];

  let core;
  let restored = [];
  let holes = [];
  const collect = (...lists) => {
    const acc = [];
    for (const l of lists) {
      acc.push(...l);
      holes.push(...(l.holes || []));
    }
    return acc;
  };
  if (curated) {
    // 原脚本这里直接丢掉了 expansions / connections / depthNotes
    core = phase(curated, 'lesson-curated-content');
    holes.push(...(core.holes || []));
    restored = collect(
      phase(exp, 'lesson-expansions'),
      phase(conn, 'lesson-connections'),
      phase(depth, 'lesson-depth-notes'),
    );
  } else {
    core = collect(
      phase(exp, 'lesson-expansions'),
      phase(conn, 'lesson-connections'),
      phase(depth, 'lesson-depth-notes'),
    );
  }

  const items = [...core, ...collect(phase(enr, 'lesson-enrichments'))];
  const order = book02Order[lessonId];
  const blocks = order ? order.map((i) => items[i]).filter(Boolean) : items;
  return { blocks, restored, holes };
}

function pageAnchor(id) {
  const p = sourceIndex[id] || {};
  if (!p.printStart) return '本课教材';
  return p.printEnd && p.printEnd !== p.printStart
    ? `课本 P${p.printStart}—P${p.printEnd}`
    : `课本 P${p.printStart}`;
}

function tag(block, anchor) {
  const c = classify(block);
  return {
    layer: c.layer,
    layerName: LAYERS[c.layer].name,
    from: c.from,
    title: block.title || '',
    body: block.body || '',
    anchor: ['textbook', 'exam'].includes(c.layer) ? anchor : null,
    tags: c.tags,
    review: c.review,
  };
}

const out = { generated: new Date().toISOString(), layers: LAYERS, modes: MODES, books: [], lessons: [] };
const stats = { lessons: 0, blocks: 0, byLayer: {}, restoredLessons: 0, restoredBlocks: 0, reviews: [], mismatch: [] };

for (let i = 1; i <= 11; i++) {
  const bookId = `book${String(i).padStart(2, '0')}`;
  const bookPath = path.join(root, 'miniprogram/packages', bookId, 'data/book.js');
  if (!fs.existsSync(bookPath)) continue;
  const book = require(bookPath);
  out.books.push({ id: bookId, title: book.title, level: book.level, grade: book.grade });

  for (const lesson of book.lessons) {
    const anchor = pageAnchor(lesson.id);
    const guide = SRC['textbook-study-guide'][lesson.id] || {};
    const { blocks, restored, holes } = assemble(lesson.id);

    // 校验：重建序列应当与已编译的 expanded 一致，否则说明有 revision 介入，需要人工看
    const builtTitles = ((lesson.study && lesson.study.expanded) || []).map((b) => b.title);
    const rebuiltTitles = blocks.map((b) => b.title);
    const same = builtTitles.length === rebuiltTitles.length && builtTitles.every((t, k) => t === rebuiltTitles[k]);
    if (!same) {
      stats.mismatch.push({ id: lesson.id, built: builtTitles.length, rebuilt: rebuiltTitles.length });
    }

    const taggedBlocks = blocks.map((b) => tag(b, anchor));
    const taggedRestored = restored.map((b) => tag(b, anchor));

    // 考点层：学习聚焦与自测
    const examBlocks = [];
    if (guide.summary) examBlocks.push(tag({ from: 'textbook-study-guide', title: '本课在讲什么', body: guide.summary }, anchor));
    for (const kp of guide.keyPoints || []) examBlocks.push(tag({ from: 'textbook-study-guide', title: '知识点', body: kp }, anchor));
    if (guide.selfCheck) examBlocks.push(tag({ from: 'textbook-study-guide', title: '自测', body: guide.selfCheck }, anchor));

    // 读法层：分阶段读法
    const deep = SRC['lesson-deep-reading'][lesson.id] || [];
    const methodBlocks = deep.map((s) => tag({ from: 'lesson-deep-reading', title: `${s.stage}·${s.title}`, body: s.body }, anchor));

    // 叙事（只在 expanded 少时才存在）
    const narrativeBlocks = (SRC['lesson-narratives'][lesson.id] || []).map((s) =>
      tag({ from: 'lesson-narratives', title: s.title, body: s.body }, anchor));

    const all = [...examBlocks, ...taggedBlocks, ...methodBlocks, ...narrativeBlocks];
    for (const b of all) stats.byLayer[b.layer] = (stats.byLayer[b.layer] || 0) + 1;
    stats.blocks += all.length;
    stats.lessons++;
    for (const b of all) if (b.review) stats.reviews.push({ id: lesson.id, ...b });
    if (taggedRestored.length) {
      stats.restoredLessons++;
      stats.restoredBlocks += taggedRestored.length;
    }
    if (holes.length) {
      stats.holes = stats.holes || [];
      stats.holes.push({ id: lesson.id, title: lesson.title, holes });
    }

    out.lessons.push({
      id: lesson.id,
      book: bookId,
      title: lesson.title,
      unit: lesson.unit,
      page: sourceIndex[lesson.id] || null,
      illustrations: (sourceIndex[lesson.id] || {}).illustrations || [],
      blocks: all,
      restored: taggedRestored,
      holes,
      counts: {
        exam: examBlocks.length,
        textbook: taggedBlocks.filter((b) => b.layer === 'textbook').length,
        method: [...taggedBlocks, ...methodBlocks].filter((b) => b.layer === 'method').length,
        context: taggedBlocks.filter((b) => b.layer === 'context').length,
      },
    });
  }
}

// 推演层：history-days 的情境复原，每一段自带 basis（依据边界）
const days = require(path.join(root, 'miniprogram/data/history-days.js'));
out.inferCases = (Array.isArray(days) ? days : Object.values(days)).map((d) => ({
  id: d.id,
  layer: 'infer',
  layerName: LAYERS.infer.name,
  region: d.region,
  question: d.question,
  summary: d.summary,
  readingNote: d.readingNote,
  explanation: d.explanation,
  phases: (d.phases || []).map((p) => ({ time: p.time, title: p.title, body: p.body, basis: p.basis })),
  evidence: d.evidence || [],
  sources: d.sources || [],
  eventIds: d.eventIds || [],
}));
stats.byLayer.infer = out.inferCases.reduce((n, c) => n + c.phases.length, 0);

fs.writeFileSync(path.join(__dirname, 'layered-content.json'), JSON.stringify(out, null, 1));

const pct = (n) => `${((n / stats.blocks) * 100).toFixed(0)}%`;
console.log('课次    ', stats.lessons);
console.log('内容块  ', stats.blocks);
console.log('分层    ', Object.entries(stats.byLayer).sort((a, b) => b[1] - a[1])
  .map(([k, v]) => `${LAYERS[k].name} ${v}(${pct(v)})`).join('  '));
console.log('恢复    ', `${stats.restoredBlocks} 节 / ${stats.restoredLessons} 课（原本被静默丢弃）`);
console.log('待复核  ', stats.reviews.length, '块分层存疑');
console.log('序列不符', stats.mismatch.length, '课（revision 改写过正文）');
if (stats.holes) {
  console.log('源文件空洞', stats.holes.length, '处:', stats.holes.map((h) => `${h.id}@${h.holes[0].index}`).join(', '));
}
fs.writeFileSync(path.join(__dirname, 'build-stats.json'), JSON.stringify(stats, null, 1));
