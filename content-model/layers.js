/**
 * 内容分层模型
 *
 * 设计原则（来自产品要求）：
 *   1. 教材内容是底线，任何情况下不得删减。
 *   2. 每一块正文必须能回答「这句是教材说的，还是我们加的」。
 *   3. 学生和普通人是同一套内容、两种读法，不是两套内容。
 *
 * 所以分层不是给内容分等级，而是给内容贴「来源标签」，
 * 再由「读法」决定显示哪些层、按什么顺序显示。
 */

/** 五层：前三层是产品骨架，后两层是可收起的加深。 */
const LAYERS = {
  exam: {
    id: 'exam',
    name: '考点',
    desc: '本课必须掌握的知识点与自测问题，来自教材的学习聚焦与课后活动。',
    audience: ['student'],
    collapsible: false,
    tone: '#e0b050',
  },
  textbook: {
    id: 'textbook',
    name: '教材',
    desc: '对课本正文、图示、注释与「相关史事」栏目的逐段梳理，可回查印刷页码。',
    audience: ['student', 'general'],
    collapsible: false,
    tone: '#4a90d9',
  },
  method: {
    id: 'method',
    name: '读法',
    desc: '证据能支持到哪一步、材料有什么局限、哪里属于推断。教材不写，但不写就会读错。',
    audience: ['student', 'general'],
    collapsible: false,
    tone: '#7f8fa6',
  },
  context: {
    id: 'context',
    name: '扩充',
    desc: '教材之外补充的史实背景、量化数据、出土材料与跨学科知识。',
    audience: ['general'],
    collapsible: true,
    tone: '#4caf7d',
  },
  infer: {
    id: 'infer',
    name: '推演',
    desc: '情境复原：把遗存拼成一天、一个场景。每一段都必须标注依据边界。',
    audience: ['general'],
    collapsible: true,
    tone: '#b06fc9',
  },
};

/**
 * 源文件 → 层。这是第一性依据，不靠猜语义：
 *   内容写在哪个文件里，就决定了它是教材梳理还是教材之外的补充。
 *   每块同时保留 from 字段，任何一条都能回溯到源文件。
 *
 * 为什么不把「读法」混进扩充：扩充是史实，读法是判断方法，
 * 两者对学生和普通人的价值不同，所以分开；而某一块是否含判断边界，
 * 用独立的 tags 标记，不占用层。
 */
const ORIGIN_LAYER = {
  'lesson-expansions': 'textbook',        // 逐段梳理课本正文
  'lesson-curated-content': 'textbook',   // 教材内容深挖（带页码对应）
  'lesson-narratives': 'textbook',        // 把教材各段串成逻辑链
  'textbook-study-guide': 'exam',         // summary / keyPoints / selfCheck
  'lesson-enrichments': 'context',        // 教材未写而项目补充的史实与背景
  'lesson-connections': 'context',        // 跨学科：碳-14 半衰期 5730 年
  'lesson-depth-notes': 'method',         // 材料局限：王室记录不代表普通人
  'lesson-deep-reading': 'method',        // 分阶段读法引导
  'history-days': 'infer',                // 情境复原，逐段带 basis
};

/** 文本信号：只用于「提示人工复核」，不自动改层，避免静默误标。 */
const SIGNALS = {
  textbookAnchor: /教材|课本|课文|本课|原书|第\s*\d+\s*页|相关史事|学习聚焦/,
  externalFact: /(考古发现|出土|研究表明|学界|半衰期|测定|实验|化学|物理|地理|统计)/,
  boundary: /(不能|不宜|需谨慎|应区分|边界|推演|推断|局限|不宜简单|未必)/,
};

/** 正交标签：不改变层，只标出这块内容具备什么性质，供界面加小标记。 */
const TAG_RULES = {
  boundary: { name: '含判断边界', re: SIGNALS.boundary },
  data: { name: '含量化数据', re: /(距今约?\s*\d|\d+\s*(万|千)?\s*(平方米|座|个|件|人|年|米|吨|枚|片|毫升))/ },
  archaeology: { name: '含考古材料', re: /(出土|遗址|城址|墓葬|王陵|甲骨|简牍|铭文|化石|地层|祭祀坑)/ },
  textbookAnchor: { name: '点明教材出处', re: SIGNALS.textbookAnchor },
};

/**
 * 给一块内容定层 + 打标签。
 * 层由来源文件决定，标签由文本信号决定，两者互不干扰。
 */
function classify(block) {
  const from = block.from || '';
  const layer = ORIGIN_LAYER[from] || 'textbook';
  const text = `${block.title || ''}${block.body || ''}`;
  const tags = Object.entries(TAG_RULES).filter(([, r]) => r.re.test(text)).map(([k]) => k);

  // 只提示、不改层：扩充层点明教材出处 → 可能是教材层内容放错了文件
  let review = null;
  if (layer === 'context' && tags.includes('textbookAnchor')) review = '扩充层内容点明教材出处，可能应归教材层';
  else if (layer === 'textbook' && !tags.includes('textbookAnchor') && tags.includes('archaeology')) {
    review = '教材层内容含考古材料但未点明教材出处';
  }
  return { layer, from, tags, review };
}

/** 两种读法：同一套内容，不同的层与顺序。 */
const MODES = {
  student: {
    id: 'student',
    name: '学生',
    desc: '先考点，再教材，再读法。扩充层折叠为「拓展」，不干扰记忆主线。',
    order: ['exam', 'textbook', 'method', 'context'],
    visible: ['exam', 'textbook', 'method'],
    collapsed: ['context'],
    hidden: ['infer'],
  },
  general: {
    id: 'general',
    name: '通识',
    desc: '按时间与因果串成一篇长文，教材层是骨架，扩充与推演补血肉。',
    order: ['textbook', 'context', 'method', 'infer'],
    visible: ['textbook', 'context', 'method', 'infer'],
    collapsed: [],
    hidden: ['exam'],
  },
};

module.exports = { LAYERS, ORIGIN_LAYER, SIGNALS, classify, MODES };
