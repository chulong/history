const history = require('../../data/history');
const entityDepth = require('../../data/entity-depth');
const historyTopics = require('../../data/history-topics');
const archaeologicalStories = require('../../data/history-archaeology');
const dailyLifeStories = require('../../data/history-days');
const guidedRoutes = require('../../data/history-routes');
const textbookIndex = require('../../data/textbook-index');

const QUESTION_WORDS = /请问|为什么|为何|如何|怎样|怎么|什么|谁|何时|什么时候|哪里|何地|哪一个|哪些|有何|有没有|是什么|吗|呢|的|能|可以|历史上/g;
const PUNCTUATION = /[\s，。！？?？、；;：:“”‘’（）()【】\[\]《》]/g;
const QUERY_TERMS = [
  '统一', '六国', '商鞅', '变法', '秦朝', '秦国', '秦始皇', '长城', '春秋', '战国', '郡县制', '中央集权',
  '张骞', '西域', '丝绸之路', '造纸术', '蔡伦', '汉朝', '汉武帝', '郑和', '远航', '殖民',
  '汉谟拉比', '法典', '雅典', '民主', '伯里克利', '印度河', '文字', '释读', '庞贝', '面包坊',
  '良渚', '水坝', '稻作', '吉萨', '金字塔', '大津巴布韦', '廷巴克图', '基尔瓦', '季风',
  '罗马帝国', '西罗马', '东罗马', '拜占庭', '476年', '考古年代', '考古学家', '放射性碳测年', '碳十四', '测年',
  '杰内杰诺', '诺克文化', '麦罗埃', '巽伽王朝', '古坟时代', '绳文', '训民正音', '直指', '马蓬古布韦', '口述传统',
  '文明', '考古', '遗址', '典籍', '史料', '正史', '野史', '贸易', '战争', '制度', '改革',
  '革命', '独立', '帝国', '王朝', '宗教', '文化', '城市', '古人一天', '日常生活', '罗马共和国', '罗马帝国', '共和国',
  '古罗马', '古希腊', '古埃及', '亚历山大', '蒙古帝国', '玛雅', '印加', '建立', '结束', '兴起', '灭亡',
  '秦', '汉', '唐', '宋', '元', '明', '清'
];
const TERM_ALIASES = {
  '统一': ['统一', '一统', '兼并六国', '灭六国'],
  '六国': ['六国', '韩赵魏楚燕齐', '东方六国'],
  '长城': ['长城', '万里长城', '边墙'],
  '丝绸之路': ['丝绸之路', '丝路', '陆上丝绸之路', '海上丝绸之路'],
  '罗马帝国': ['罗马帝国', '西罗马', '东罗马', '拜占庭'],
  '测年': ['测年', '年代测定', '定年', '放射性碳测年', '碳十四'],
  '没有文字': ['没有文字', '无文字', '口述传统', '考古材料'],
  '造纸术': ['造纸术', '造纸'],
  '远航': ['远航', '航海', '下西洋'],
  '面包坊': ['面包坊', '烤炉', '磨坊'],
  '生活复原': ['情境复原', '日常生活', '古人一天'],
  '古人一天': ['古人一天', '一天', '日常生活', '情境复原'],
  '结束': ['结束', '终结', '灭亡', '崩溃']
};
const SEARCH_FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'lesson', label: '教材课次' },
  { id: 'events', label: '事件' },
  { id: 'people', label: '人物' },
  { id: 'books', label: '典籍' },
  { id: 'topic', label: '问题专题' },
  { id: 'archaeology', label: '考古发现' },
  { id: 'day', label: '古人一天' },
  { id: 'routes', label: '专题路线' }
];

function compact(value) {
  return String(value || '').toLowerCase().replace(PUNCTUATION, '');
}

function queryTerms(query) {
  const original = compact(query);
  const core = original.replace(QUESTION_WORDS, '');
  const whitespaceTerms = String(query || '').trim().split(/\s+/).map(compact).filter(Boolean);
  const dictionary = Array.from(new Set(QUERY_TERMS.concat(
    history.people.map((item) => item.name),
    history.books.map((item) => item.name.replace(/[《》]/g, ''))
  ))).filter((term) => term && term.length >= 1).sort((a, b) => b.length - a.length);
  let labels = whitespaceTerms.length > 1
    ? whitespaceTerms.map((term) => term.replace(QUESTION_WORDS, '')).filter((term) => term.length > 1)
    : [];

  if (!labels.length) {
    let remaining = core;
    dictionary.forEach((term) => {
      if (!remaining.includes(term)) return;
      labels.push(term);
      remaining = remaining.replace(term, ' ');
    });
    const leftovers = remaining.match(/[a-z0-9]+|[\u4e00-\u9fff]{2,}/g) || [];
    labels = labels.concat(leftovers.filter((term) => term.length > 1));
  }

  if (!labels.length && core.length > 1) labels = [core];
  const seen = new Set();
  const terms = labels.filter((term) => {
    if (seen.has(term)) return false;
    seen.add(term);
    return true;
  }).map((label) => ({ label, variants: TERM_ALIASES[label] || [label] }));
  return { original, core, terms };
}

function scoreResult(item, parsed) {
  const title = compact(item.title);
  const searchable = compact(item.searchable);
  if (parsed.original.length > 1 && title.includes(parsed.original)) return 120;
  if (parsed.core.length > 1 && title.includes(parsed.core)) return 100;

  const matches = parsed.terms.map((term) => {
    const matchedVariant = term.variants.find((variant) => searchable.includes(compact(variant)));
    if (!matchedVariant) return null;
    return { term, variant: compact(matchedVariant), inTitle: title.includes(compact(matchedVariant)) };
  }).filter(Boolean);

  if (parsed.terms.length === 1) {
    const match = matches[0];
    return match && (match.inTitle || match.variant.length >= 3 || match.term.label.length >= 4) ? (match.inTitle ? 70 : 10) : 0;
  }

  const requiredMatches = Math.max(2, Math.ceil(parsed.terms.length * 0.6));
  const exactSpecificPhrase = matches.some((match) => match.inTitle && match.variant.length >= 4);
  if (matches.length < requiredMatches && !exactSpecificPhrase) return 0;
  return matches.reduce((score, match) => score + (match.inTitle ? 14 : 5) + Math.min(match.variant.length, 6), 0);
}

function buildSearchIndex() {
  const items = [];

  // 教材课次：原本搜不到，但这是学生最常找的东西（「鸦片战争在哪一课」）。
  // 不按学段过滤结果，只在条目上标出学段，避免「明明有却搜不到」。
  textbookIndex.forEach((book) => {
    book.lessons.forEach((lesson) => {
      items.push({
        id: lesson.id,
        type: 'lesson',
        typeLabel: book.level === '高中' ? '高中教材' : '初中教材',
        title: lesson.title,
        meta: `${book.title} · ${lesson.label}｜${lesson.pageLabel || ''}`,
        summary: lesson.unit ? `所属单元：${lesson.unit}` : '',
        searchable: [lesson.title, lesson.label, lesson.unit, book.title, book.level, book.grade, ...(lesson.topics || [])].join(' '),
        path: `/${book.packageRoot}/pages/lesson/lesson?id=${encodeURIComponent(lesson.id)}`
      });
    });
  });

  history.eventsForLine('china').concat(history.eventsForLine('world')).forEach((item) => {
    items.push({
      id: item.id,
      type: 'events',
      typeLabel: item.contentKind || '历史事件',
      title: item.title,
      meta: `${item.year || item.period} · ${item.period || ''}`,
      summary: item.summary || item.detail || '',
      searchable: [item.title, item.year, item.period, item.dates, item.summary, item.context, item.detail, item.takeaway, item.source, ...(item.keyTimeline || []).map((entry) => `${entry.year} ${entry.text}`)].join(' '),
      path: `/pages/detail/detail?id=${encodeURIComponent(item.id)}&type=events`
    });
  });

  history.people.forEach((item) => {
    const depth = entityDepth[item.id] || {};
    items.push({
      id: item.id,
      type: 'people',
      typeLabel: '历史人物',
      title: item.name,
      meta: item.period || '历史人物',
      summary: item.summary || item.detail || '',
      searchable: [item.name, item.period, item.summary, item.detail, item.context, item.takeaway, depth.detail, depth.context, depth.takeaway, item.source].join(' '),
      path: `/pages/detail/detail?id=${encodeURIComponent(item.id)}&type=people`
    });
  });

  history.books.forEach((item) => {
    const depth = entityDepth[item.id] || {};
    items.push({
      id: item.id,
      type: 'books',
      typeLabel: '历史典籍',
      title: item.name,
      meta: item.period || '历史典籍',
      summary: item.summary || item.detail || '',
      searchable: [item.name, item.period, item.summary, item.detail, depth.detail, depth.context, depth.takeaway, item.source].join(' '),
      path: `/pages/detail/detail?id=${encodeURIComponent(item.id)}&type=books`
    });
  });

  historyTopics.forEach((item) => {
    items.push({
      id: item.id,
      type: 'topic',
      typeLabel: '问题专题',
      title: item.question,
      meta: item.region,
      summary: item.summary,
      searchable: [item.question, item.region, item.summary, item.explanation, ...(item.searchKeywords || []), ...(item.evidence || []).map((entry) => `${entry.title} ${entry.body}`)].join(' '),
      path: `/pages/topics/topics?id=${encodeURIComponent(item.id)}`
    });
  });

  archaeologicalStories.forEach((item) => {
    items.push({
      id: item.id,
      type: 'archaeology',
      typeLabel: '考古发现',
      title: item.question,
      meta: item.region,
      summary: item.summary,
      searchable: [item.question, item.region, item.summary, item.explanation, ...(item.searchKeywords || []), ...(item.evidence || []).map((entry) => `${entry.title} ${entry.body}`)].join(' '),
      path: `/pages/topics/topics?collection=archaeology&id=${encodeURIComponent(item.id)}`
    });
  });

  dailyLifeStories.forEach((item) => {
    items.push({
      id: item.id,
      type: 'day',
      typeLabel: '古人一天 · 情景复原',
      title: item.question,
      meta: item.region,
      summary: item.summary,
      searchable: [item.question, item.region, item.summary, item.explanation, ...(item.phases || []).map((phase) => `${phase.time} ${phase.title} ${phase.body}`), ...(item.evidence || []).map((entry) => `${entry.title} ${entry.body}`)].join(' '),
      path: `/pages/topics/topics?collection=days&id=${encodeURIComponent(item.id)}`
    });
  });

  guidedRoutes.forEach((item) => {
    items.push({
      id: item.id,
      type: 'routes',
      typeLabel: '专题路线',
      title: item.title,
      meta: `${item.steps.length} 站 · 约 ${item.minutes} 分钟`,
      summary: item.subtitle,
      searchable: [item.title, item.subtitle, item.audience, item.takeaway, ...(item.steps || []).map((step) => `${step.title} ${step.note}`)].join(' '),
      path: `/pages/topics/topics?collection=routes&routeId=${encodeURIComponent(item.id)}`
    });
  });

  return items;
}

const searchIndex = buildSearchIndex();

Page({
  data: {
    query: '',
    focus: true,
    results: [],
    totalResults: 0,
    activeFilter: 'all',
    filters: SEARCH_FILTERS,
    suggestions: [
      { label: '秦为什么能统一六国？', query: '秦统一', hint: '事件 · 战国到秦朝' },
      { label: '张骞出使西域带来什么变化？', query: '张骞 西域', hint: '人物与事件 · 汉代' },
      { label: '古代人怎样记录历史？', query: '文字 甲骨文 楔形文字', hint: '典籍与文明 · 中国和西亚' },
      { label: '蔡伦是造纸术的发明者吗？', query: '蔡伦 造纸 发明', hint: '史料辨析 · 东汉' },
      { label: '雅典民主对所有居民开放吗？', query: '雅典民主对所有居民开放吗', hint: '制度与身份 · 古希腊' },
      { label: '郑和远航属于殖民扩张吗？', query: '郑和 远航 殖民', hint: '比较航海目的 · 明朝与大航海时代' },
      { label: '汉谟拉比法典是最早的法典吗？', query: '汉谟拉比 法典 最早', hint: '法律与年代 · 两河流域' },
      { label: '大津巴布韦是谁建造的？', query: '大津巴布韦 建造', hint: '考古证据 · 南部非洲' },
      { label: '印度河文字为什么还未释读？', query: '印度河 文字 释读', hint: '考古与未知 · 南亚' },
      { label: '怛罗斯之战让造纸术立刻西传了吗？', query: '怛罗斯 造纸', hint: '史料辨析 · 中亚' },
      { label: '庞贝遗址能代表所有罗马人的生活吗？', query: '庞贝 城市 生活', hint: '考古发现 · 罗马帝国' },
      { label: '古人一天的生活可以怎样复原？', query: '庞贝 面包坊', hint: '日常生活 · 情境复原' },
      { label: '丝绸之路是一条路吗？', query: '丝绸之路是一条路吗', hint: '跨区域交流 · 商路网络' },
      { label: '长城是秦始皇第一次修建的吗？', query: '长城是秦始皇第一次修建的吗', hint: '中国历史 · 多个时期的边防工程' },
      { label: '罗马帝国在476年就结束了吗？', query: '罗马帝国在476年就结束了吗', hint: '欧洲与地中海 · 西罗马和东罗马' },
      { label: '考古学家怎样判断遗址的年代？', query: '考古学家怎样判断遗址有多古老', hint: '考古方法 · 年代与证据' },
      { label: '没有文字记录的社会，怎么研究它的历史？', query: '没有文字记录的社会怎么研究它的历史', hint: '考古、环境与口述传统' }
    ]
  },

  onLoad(options) {
    if (options.query) this.runSearch(decodeURIComponent(options.query));
  },

  onInput(e) {
    this.runSearch(e.detail.value || '');
  },

  onConfirm(e) {
    this.runSearch(e.detail.value || '');
  },

  runSearch(value) {
    const query = String(value || '').trim();
    if (!query) {
      this.searchMatches = [];
      this.setData({ query: '', results: [], totalResults: 0, activeFilter: 'all', focus: true });
      return;
    }

    const parsed = queryTerms(query);
    if (!parsed.terms.length && parsed.core.length === 0) {
      this.searchMatches = [];
      this.setData({ query, results: [], totalResults: 0, activeFilter: 'all', focus: true });
      return;
    }

    this.searchMatches = searchIndex
      .map((item) => ({ ...item, score: scoreResult(item, parsed) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'zh-CN'));
    this.setData({ query, activeFilter: 'all', focus: false }, () => this.applyFilter());
  },

  chooseFilter(e) {
    this.setData({ activeFilter: e.currentTarget.dataset.filter }, () => this.applyFilter());
  },

  applyFilter() {
    const allResults = this.searchMatches || [];
    const activeFilter = this.data.activeFilter || 'all';
    const matchingResults = activeFilter === 'all' ? allResults : allResults.filter((item) => item.type === activeFilter);
    const filters = SEARCH_FILTERS.map((filter) => ({
      ...filter,
      count: filter.id === 'all' ? allResults.length : allResults.filter((item) => item.type === filter.id).length
    }));
    this.setData({ filters, results: matchingResults.slice(0, 40), totalResults: matchingResults.length });
  },

  chooseSuggestion(e) {
    const suggestion = this.data.suggestions.find((item) => item.query === e.currentTarget.dataset.query);
    if (suggestion) this.runSearch(suggestion.query);
  },

  clearQuery() {
    this.searchMatches = [];
    this.setData({ query: '', results: [], totalResults: 0, activeFilter: 'all', focus: true });
  },

  openResult(e) {
    const path = e.currentTarget.dataset.path;
    if (path) wx.navigateTo({ url: path });
  }
});
