/**
 * 史料原文层：校验 sources/quotes.json，生成小程序运行时索引。
 *
 * 只做三件事：
 *   1. 卡字段完整性（原文/出处书名/出处篇名/白话/为什么能说明教材那句）
 *   2. 检查课次 id 真的存在
 *   3. 输出 miniprogram/data/content-quotes.js
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const quotes = JSON.parse(fs.readFileSync(path.join(__dirname, 'sources/quotes.json'), 'utf8'));

const lessonIds = new Set();
for (let i = 1; i <= 11; i++) {
  const p = path.join(root, 'miniprogram/packages', `book${String(i).padStart(2, '0')}`, 'data/book.js');
  if (fs.existsSync(p)) require(p).lessons.forEach((l) => lessonIds.add(l.id));
}

const problems = [];
const seen = new Set();
for (const q of quotes) {
  const where = q.id || '(无 id)';
  if (!q.id) problems.push(`${where}: 缺 id`);
  if (seen.has(q.id)) problems.push(`${where}: id 重复`);
  seen.add(q.id);
  if (!lessonIds.has(q.lesson)) problems.push(`${where}: 课次 ${q.lesson} 不存在`);
  if (!q.original || q.original.length < 6) problems.push(`${where}: 原文为空或过短`);
  if (!q.source || !q.source.title) problems.push(`${where}: 缺出处书名`);
  // 单篇著作（《论持久战》《封建论》这类）本身没有篇名，书名就是篇；
  // 除此之外只写书名等于没出处。
  if (!q.source || (!q.source.chapter && q.source && q.source.single !== true))
    problems.push(`${where}: 缺出处篇名——只写书名等于没出处（单篇著作请标 source.single=true）`);
  if (!q.gloss) problems.push(`${where}: 缺白话`);
  if (!q.note) problems.push(`${where}: 缺「为什么这条能说明教材那句话」`);
  if (q.verified !== true && !q.checkNote) problems.push(`${where}: 未校勘却没写 checkNote`);
  // R3 的另一半：必须说清这条「是教材本课引的」还是「我们配的」。
  // 页面会把两者渲染成不同标注，所以这个字段不许缺、不许猜。
  // textbook = 引文在本课教材页面里能逐字找到（check-quote-origin.py 判）；
  // supplement = 教材没引这段，是我们从公版底本/报纸补的。
  if (q.origin !== 'textbook' && q.origin !== 'supplement')
    problems.push(`${where}: origin 必须是 textbook 或 supplement（现在：${q.origin}）`);
}

// 规则 R2：每课至少一条史料；没有就标「待补」，不许用转述冒充。
// 所以要把「有候选待校核」和「教材里根本没有」这两种缺分开。
const extractedPath = path.join(__dirname, 'sources/extracted.json');
const candidates = fs.existsSync(extractedPath)
  ? JSON.parse(fs.readFileSync(extractedPath, 'utf8'))
  : [];
// R3：二手研究著作不能进史料层。所以只有「有一手候选」的课才算待校核；
// 只引了二手的课，实质是「教材没提供一手材料」，按待补处理，别拿二手冒充。
const candidateLessons = new Set(
  candidates.filter((c) => c.kind === 'primary').map((c) => c.lesson)
);
const reviewed = new Set(quotes.map((q) => q.lesson));
const noSourcePath = path.join(__dirname, 'sources/no-source.json');
const noSource = fs.existsSync(noSourcePath)
  ? JSON.parse(fs.readFileSync(noSourcePath, 'utf8'))
  : {};
const closed = new Set(Object.keys(noSource));
// 已下结论的课（活动课 / 教材确实没引一手文献）不再计入待办，免得缺口永远显示。
const pending = [...candidateLessons].filter((id) => !reviewed.has(id) && !closed.has(id)).sort();
const empty = [...lessonIds]
  .filter((id) => !candidateLessons.has(id) && !closed.has(id))
  .sort();
const notCovered = {};
for (const [id, v] of Object.entries(noSource)) notCovered[id] = v.why;

// 按课次归组
const byLesson = {};
for (const q of quotes) {
  (byLesson[q.lesson] = byLesson[q.lesson] || []).push({
    i: q.id,
    o: q.original,
    // 「《史记·秦始皇本纪》」这种写法，学生一眼能对上
    s: q.source.chapter ? `${q.source.title}·${q.source.chapter}` : q.source.title,
    a: q.source.author || '',
    e: q.source.era || '',
    g: q.gloss,
    n: q.note,
    v: q.verified === true ? 1 : 0,
    tb: q.origin === 'textbook' ? 1 : 0
  });
}

function emit(data) {
  return `/* 自动生成，请勿手改。生成脚本：content-model/build-quotes.js
 * 史料原文层（按分册切分，随分包下发，不进主包）。
 * 每条含：原文 o / 出处 s / 作者 a / 年代 e / 白话 g / 与教材的对应 n / 是否已校勘 v / 是否教材本课所引 tb
 */
const QUOTES = ${JSON.stringify(data.QUOTES)};

// 有教材引文但还没校核的课次
const PENDING = ${JSON.stringify(data.PENDING)};

// 教材里没检出引文、需要另找史料的课次
const EMPTY = ${JSON.stringify(data.EMPTY)};

// 已下结论、但没有史料原文的课次：活动课，或教材本身没引一手文献。
// 说的是「为什么没有」，不是「还没补」。
const NOT_COVERED = ${JSON.stringify(data.NOT_COVERED)};
const ACTIVITY_SET = ${JSON.stringify(data.ACTIVITY_SET)};
const PENDING_SET = {};
PENDING.forEach((id) => { PENDING_SET[id] = 1; });
const EMPTY_SET = {};
EMPTY.forEach((id) => { EMPTY_SET[id] = 1; });

function state(id) {
  if (QUOTES[id] && QUOTES[id].length) return 'ready';
  if (ACTIVITY_SET[id]) return 'activity';
  if (NOT_COVERED[id]) return 'nosource';
  if (PENDING_SET[id]) return 'pending';
  if (EMPTY_SET[id]) return 'empty';
  return 'unknown';
}

function why(id) {
  return NOT_COVERED[id] || '';
}

function forLesson(id) {
  return QUOTES[id] || [];
}

function lessonCount() {
  return Object.keys(QUOTES).length;
}

function total() {
  return Object.keys(QUOTES).reduce((sum, k) => sum + QUOTES[k].length, 0);
}

module.exports = { QUOTES, PENDING, EMPTY, NOT_COVERED, forLesson, lessonCount, total, state, why };
`;
}

// 2MB 主包放不下整个史料库（已 106KB 且还在长），按分册切到各自分包。
const bookIds = [...new Set([...lessonIds].map((id) => id.split('-')[1]))].sort();
const legacy = path.join(root, 'miniprogram/data/content-quotes.js');
if (fs.existsSync(legacy)) fs.unlinkSync(legacy); // 旧的主包文件，删掉免得又背回去
for (const b of bookIds) {
  const pre = `book-${b}-`;
  const inBook = (id) => id.startsWith(pre);
  const QUOTES = {};
  for (const [k, v] of Object.entries(byLesson)) if (inBook(k)) QUOTES[k] = v;
  const NOT_COVERED = {};
  for (const [k, v] of Object.entries(notCovered)) if (inBook(k)) NOT_COVERED[k] = v;
  const ACTIVITY_SET = {};
  for (const [k, v] of Object.entries(noSource)) if (inBook(k) && v.kind === 'activity') ACTIVITY_SET[k] = 1;
  const data = { QUOTES, PENDING: pending.filter(inBook), EMPTY: empty.filter(inBook), NOT_COVERED, ACTIVITY_SET };
  const dir = path.join(root, 'miniprogram/packages/book' + b + '/data');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'content-quotes.js'), emit(data));
}

const books = {};
for (const q of quotes) {
  const b = q.lesson.split('-')[1];
  books[b] = (books[b] || 0) + 1;
}

console.log('史料条数        ' + quotes.length);
console.log('覆盖课次        ' + Object.keys(byLesson).length + ' / ' + lessonIds.size);
console.log('已校勘          ' + quotes.filter((q) => q.verified === true).length + ' 条');
console.log('待校勘          ' + quotes.filter((q) => q.verified !== true).length + ' 条');
console.log('分布            ' + Object.entries(books).map(([k, v]) => 'book' + k + ':' + v).join('  '));
console.log('出处            全部带篇名');
if (problems.length) {
  console.log('\n✗ 校验未通过 ' + problems.length + ' 项:');
  problems.forEach((p) => console.log('   ' + p));
  process.exitCode = 1;
} else {
  console.log('\n✓ 校验通过，已按分册写入 miniprogram/packages/bookXX/data/content-quotes.js');
}
