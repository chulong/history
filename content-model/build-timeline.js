/**
 * 把时间轴 1148 条事件接入同一套分层模型。
 *
 * 定层依据（可查证，不靠猜）：
 *   能挂上课本课次的事件 → textbook，带页码锚点
 *   挂不上的（项目自己扩的） → context
 *
 * 输出与课次相同的 blocks 形态，所以详情页可以用同一个渲染器。
 */
const fs = require('node:fs');
const path = require('node:path');
const { LAYERS } = require('./layers');

const root = path.resolve(__dirname, '..');
const dataDir = path.join(root, 'miniprogram/data');
const { chinaEvents, worldEvents } = require(path.join(dataDir, 'history.js'));
const regions = require(path.join(dataDir, 'history-regions.js'));
const linksA = require(path.join(dataDir, 'history-textbook-links.js'));
const linksB = require(path.join(dataDir, 'curriculum-timeline-links.js'));
const sourceIndex = require(path.join(root, 'textbook-source-index.json'));

const TAGS = {
  boundary: /(不能|不宜|需谨慎|应区分|边界|推演|推断|局限|未必|争议|一说|尚不能)/,
  data: /(\d[\d,.]*\s*(万|亿|余|多)?\s*(人|户|石|顷|里|公里|件|座|处|种|倍|毫升|米|吨|枚|年))/,
  archaeology: /(出土|遗址|城址|墓葬|王陵|甲骨|简牍|铭文|化石|地层|祭祀坑|殷墟)/,
  quote: /(“[^”]{2,40}”|「[^」]{2,40}」|《[^》]{1,30}》)/,
};

/**
 * 取「最具体」的那个课次作为锚点：页码跨度最小者优先，跨度相同取册号靠前的。
 * 跨册取极值会得到 P2—P49 这种没意义的区间。
 */
function pageOf(lessonIds) {
  const cands = lessonIds
    .map((id) => ({ id, p: sourceIndex[id] }))
    .filter((x) => x.p && typeof x.p.printStart === 'number')
    .map((x) => ({
      ...x,
      span: (x.p.printEnd || x.p.printStart) - x.p.printStart,
      book: Number(String(x.id).slice(5, 7)) || 99,
    }))
    .sort((a, b) => a.span - b.span || a.book - b.book);
  if (!cands.length) return null;
  const { p } = cands[0];
  return p.printEnd && p.printEnd !== p.printStart ? `课本 P${p.printStart}—P${p.printEnd}` : `课本 P${p.printStart}`;
}

const events = [...chinaEvents, ...worldEvents];
const cases = [];
const stats = { total: events.length, textbook: 0, context: 0, noAnchor: 0, byLine: {} };

for (const e of events) {
  const lessonIds = [...new Set([
    ...(linksA[e.id] || []),
    ...(linksB[e.id] || []),
  ])].filter((id) => sourceIndex[id] || /^book-\d{2}-l\d{2}$/.test(id));

  const anchor = pageOf(lessonIds);
  const layer = lessonIds.length ? 'textbook' : 'context';
  const text = [e.title, e.summary, e.detail, e.context, e.takeaway].join('');
  const tags = Object.entries(TAGS).filter(([, re]) => re.test(text)).map(([k]) => k);

  const blocks = [];
  const push = (role, body) => {
    if (!body) return;
    blocks.push({ layer, layerName: LAYERS[layer].name, from: 'history.timeline', role, title: role, body, anchor, tags });
  };
  push('一句话', e.summary);
  push('经过', e.detail);
  push('背景', e.context);
  push('影响', e.takeaway);

  cases.push({
    kind: 'event',
    id: e.id,
    line: e.line,
    region: regions.regionForEvent(e),
    title: e.title,
    year: e.year,
    sortYear: e.sortYear,
    dates: e.dates,
    period: e.period,
    layer,
    layerName: LAYERS[layer].name,
    anchor,
    lessons: lessonIds,
    tags,
    blocks,
    keyTimeline: e.keyTimeline || [],
    source: e.source || '',
  });

  stats[layer]++;
  if (!anchor) stats.noAnchor++;
  stats.byLine[e.line] = stats.byLine[e.line] || { total: 0, textbook: 0 };
  stats.byLine[e.line].total++;
  if (layer === 'textbook') stats.byLine[e.line].textbook++;
}

// 与课次数据合并成一份运行时文件
const lessons = require('./layered-content.json');
const merged = {
  generated: new Date().toISOString(),
  counts: stats,
  lessons: lessons.lessons.map((l) => ({
    kind: 'lesson',
    id: l.id,
    book: l.book,
    title: l.title,
    unit: l.unit,
    anchor: l.page ? `课本 P${l.page.printStart}${l.page.printEnd !== l.page.printStart ? `—P${l.page.printEnd}` : ''}` : null,
    blocks: [
      ...l.blocks,
      ...l.restored.map((b) => ({ ...b, restored: true })),
    ],
    illustrations: l.illustrations,
    holes: l.holes,
  })),
  events: cases,
  inferCases: lessons.inferCases,
};

fs.writeFileSync(path.join(__dirname, 'timeline-layers.json'), JSON.stringify(cases, null, 1));
fs.writeFileSync(path.join(__dirname, 'content-all.json'), JSON.stringify(merged, null, 1));

const pct = (n) => `${((n / stats.total) * 100).toFixed(0)}%`;
console.log('事件总数      ', stats.total);
console.log('挂上课本(教材)', stats.textbook, `(${pct(stats.textbook)})`);
console.log('项目自扩(扩充)', stats.context, `(${pct(stats.context)})`);
console.log('无页码锚点    ', stats.noAnchor);
console.log('分线          ', Object.entries(stats.byLine).map(([k, v]) => `${k} ${v.textbook}/${v.total}`).join('  '));
const tagCount = {};
for (const c of cases) for (const t of c.tags) tagCount[t] = (tagCount[t] || 0) + 1;
console.log('标签          ', JSON.stringify(tagCount));
console.log('已写入        timeline-layers.json / content-all.json');
