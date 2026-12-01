const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const mini = path.join(root, 'miniprogram');
const history = require(path.join(mini, 'data/history.js'));
const historyRegions = require(path.join(mini, 'data/history-regions.js'));
// 这三个（及其递归依赖的 round2/3/4、source-curation、history-bridges）只在构建期用，
// 结果已编进 data/history.js。放在 miniprogram/ 外面，否则算进主包源码体积
// （上传校验的是源码大小，packOptions.ignore 只影响打包产物，挡不住）。
const buildData = path.join(root, 'build-data');
const catalogAdditions = require(path.join(buildData, 'catalog-additions.js'));
const timelineAdditions = require(path.join(buildData, 'timeline-additions.js'));
const timelineExpansion = require(path.join(buildData, 'timeline-expansion.js'));
const periodOverviews = require(path.join(mini, 'data/period-overviews.js'));
const extras = require(path.join(root, 'pc-extras.js'));
const textbookCatalog = require(path.join(root, 'textbook-catalog.js'));
const studyGuide = require(path.join(root, 'textbook-study-guide.js'));
const textbookSourceIndex = require(path.join(root, 'textbook-source-index.json'));

const byPattern = (pattern) => fs.readdirSync(root).filter((file) => pattern.test(file)).sort();
const mergeModules = (files) => Object.assign({}, ...files.map((file) => require(path.join(root, file))));
const lessonExpansions = mergeModules(byPattern(/^lesson-expansions(?:-book-\d{2})?\.js$/));
const lessonCuratedContent = mergeModules(byPattern(/^lesson-curated-content-book-\d{2}\.js$/));
const lessonEnrichments = mergeModules(byPattern(/^lesson-enrichments-book-\d{2}\.js$/));
const lessonConnections = require(path.join(root, 'lesson-connections.js'));
const lessonDepthNotes = require(path.join(root, 'lesson-depth-notes.js'));
const lessonContentRevisions = require(path.join(root, 'lesson-content-revisions.js'));
const lessonFocusedRevisions = require(path.join(root, 'lesson-focused-revisions.js'));
const lessonStudyGuideRevisions = require(path.join(root, 'lesson-study-guide-revisions.js'));
const lessonNarrativeRevisions = require(path.join(root, 'lesson-narrative-revisions.js'));
const lessonBook02Revisions = require(path.join(root, 'lesson-book-02-revisions.js'));
const lessonBook02DeepReading = require(path.join(root, 'lesson-book-02-deep-reading.js'));
const lessonDeepReadingRevisions = require(path.join(root, 'lesson-deep-reading-revisions.js'));
const lessonDeepReadingCompletion = require(path.join(root, 'lesson-deep-reading-completion.js'));
const lessonNarratives = mergeModules(byPattern(/^lesson-narratives-book-\d{2}\.js$/));

const eventYears = {
  'oracle-bones': -1250, 'qin-unification': -221, 'zhang-qian': -138, 'paper-making': 105, 'an-shi': 755,
  hammurabi: -1750, 'athens-reform': -508, alexander: -334, 'rome-republic': -509, 'western-rome': 476,
  'pc-liangzhu': -2800, 'pc-zhou': -1046, 'pc-eastern-zhou': -770, 'pc-han-foundation': -202,
  'pc-three-kingdoms': 220, 'pc-sui': 589, 'pc-tang-foundation': 618, 'pc-song': 960, 'pc-opium': 1840,
  'pc-xinhai': 1911, 'pc-prc': 1949, 'pc-shang-rise': -1600, 'pc-confucius': -551, 'pc-han-wudi': -141,
  'pc-wang-mang': 9, 'pc-han-restoration': 25, 'pc-grand-canal': 605, 'pc-zhenguan': 627,
  'pc-wuzetian': 690, 'pc-song-printing': 1041, 'pc-yuan': 1271, 'pc-ming': 1368, 'pc-qing-beijing': 1644,
  'pc-taiping': 1851, 'pc-may-fourth': 1919, 'pc-resistance': 1937, 'pc-reform-opening': 1978,
  'pc-southern-tour': 1992, 'pc-wto': 2001, 'pc-sumer-writing': -3200, 'pc-persia': -550,
  'pc-roman-empire': -27, 'pc-hijra': 622, 'pc-crusade': 1096, 'pc-black-death': 1347,
  'pc-constantinople': 1453, 'pc-reformation': 1517, 'pc-industrial': 1760, 'pc-french-rev': 1789,
  'pc-wwi': 1914, 'pc-wwii-end': 1945, 'pc-olympics': -776, 'pc-maurya': -321, 'pc-viking': 793,
  'pc-constantine': 313, 'pc-charlemagne': 800, 'pc-mongol': 1206, 'pc-gutenberg': 1450,
  'pc-columbus': 1492, 'pc-us-independence': 1776, 'pc-meiji': 1868, 'pc-russian-revolution': 1917,
  'pc-wwi-armistice': 1918
};
const eventOrder = {
  'pc-liangzhu': -2800, 'oracle-bones': -1250, 'pc-zhou': -1046, 'pc-eastern-zhou': -770,
  'qin-unification': -221, 'pc-han-foundation': -202, 'zhang-qian': -138, 'paper-making': 105,
  'pc-three-kingdoms': 220, 'pc-sui': 589, 'pc-tang-foundation': 618, 'an-shi': 755,
  'pc-song': 960, 'pc-opium': 1840, 'pc-xinhai': 1911, 'pc-prc': 1949,
  'pc-sumer-writing': -3200, hammurabi: -1750, 'pc-persia': -550, 'rome-republic': -509,
  'athens-reform': -508, alexander: -334, 'pc-roman-empire': -27, 'western-rome': 476,
  'pc-hijra': 622, 'pc-crusade': 1096, 'pc-black-death': 1347, 'pc-constantinople': 1453,
  'pc-reformation': 1517, 'pc-industrial': 1760, 'pc-french-rev': 1789, 'pc-wwi': 1914, 'pc-wwii-end': 1945
};

function lessonExpandedContent(lessonId) {
  const core = lessonCuratedContent[lessonId] || [
    ...(lessonExpansions[lessonId] || []),
    ...(lessonConnections[lessonId] || []),
    ...(lessonDepthNotes[lessonId] || [])
  ];
  const items = [...core, ...(lessonEnrichments[lessonId] || [])].map((item, index) => ({
    ...item,
    ...(lessonContentRevisions[lessonId]?.[index] || {}),
    ...(lessonFocusedRevisions[lessonId]?.[index] || {}),
    ...(lessonBook02Revisions.content[lessonId]?.[index] || {})
  }));
  const order = lessonBook02DeepReading.order[lessonId];
  return order ? order.map((index) => items[index]).filter(Boolean) : items;
}

function authoredNarrative(lessonId) {
  return lessonBook02DeepReading.narrative[lessonId] || lessonBook02Revisions.narrative[lessonId] ||
    lessonNarrativeRevisions[lessonId] || lessonNarratives[lessonId] || [];
}

function lessonDeepReading(lesson) {
  const reviewed = lessonDeepReadingRevisions[lesson.id];
  if (reviewed) return reviewed;

  const authored = lessonDeepReadingCompletion[lesson.id] || [];
  if (!authored.length) return [];

  const expanded = lessonExpandedContent(lesson.id);
  const first = expanded[0] || { title: lesson.title };
  const last = expanded[expanded.length - 1] || first;
  const pages = textbookSourceIndex[lesson.id] || {};
  const pageRange = pages.printStart
    ? (pages.printEnd && pages.printEnd !== pages.printStart
      ? pages.printStart + '—' + pages.printEnd
      : String(pages.printStart))
    : '';
  const pageReference = pageRange ? '原书第 ' + pageRange + ' 页' : '本课教材';

  return authored.concat([
    {
      stage: '材料与证据',
      title: '用原书材料检验这条解释',
      body: '回到' + pageReference + '，找出能支持“' + authored[0].title + '”的一条正文、图表或材料。再区分材料直接呈现的事实和据此作出的解释，说明这条证据能支持到哪一步。'
    },
    {
      stage: '变化与延续',
      title: '从本课起点和结果看变化',
      body: '对照“' + first.title + '”与“' + last.title + '”，分别找出时间、行动者和结果上的变化。写出一项延续和一项转折，再联系“' + (lesson.unit || '本单元') + '”说明变化如何形成，避免只复述结论。'
    }
  ]);
}

function cleanTopics(topics) {
  return (topics || []).filter((topic) =>
    !/联系方式|课后活动知识拓展|历史纵横历史纵横|唐戴帷帽|阿拉伯数字是阿拉伯人对|《农政全书》也是有关国计民生的科|随着交通设施的改善和人民生|故宫博物院为什么把养|中国古代的赋役制度学习聚焦/.test(topic));
}

function enrichBook(book) {
  return {
    ...book,
    lessons: book.lessons.map((lesson) => {
      const expanded = lessonExpandedContent(lesson.id);
      const authored = authoredNarrative(lesson.id);
      return {
        ...lesson,
        topics: cleanTopics(lesson.topics),
        sourcePages: textbookSourceIndex[lesson.id] || null,
        study: {
          ...(studyGuide[lesson.id] || {}),
          ...(lessonStudyGuideRevisions[lesson.id] || {}),
          ...(lessonBook02Revisions.guide[lesson.id] || {}),
          ...(lessonBook02DeepReading.guide[lesson.id] || {}),
          expanded,
          narrative: expanded.length >= 4 ? [] : authored,
          deepReading: lessonDeepReading(lesson)
        }
      };
    })
  };
}

const timelineCandidateDate = /(?:公元前\s*\d{1,5}|前\s*\d{1,4}世纪|公元\s*\d{1,4}年|\b\d{3,4}年|\b\d{1,2}世纪|距今约?\s*\d{3,6}年)/;
const timelineCandidateTitle = /(建立|成立|爆发|起义|战争|变法|改革|革命|统一|灭亡|迁都|入侵|击败|攻占|发现|发明|传播|兴起|结束|停战|独立|召开|签订|颁布|废除|改进|出现|抵达|开始|完成|转型|扩张|崩溃|迁徙|定都|起航|形成|统治|改朝|启用|通过|推翻|战役|会议|冲突|发动|加入|改制|动员|胜利|失败|运动|确立|宣告|扩展|创建|诞生|加冕|审判|开放|交往|往来)/;

function normalizedTimelineTitle(title) {
  return String(title || '').replace(/[“”《》：；，。！？、\s]/g, '');
}

function timelineTitleSimilarity(left, right) {
  const toBigrams = (title) => {
    const normalized = normalizedTimelineTitle(title);
    const bigrams = new Set();
    for (let index = 0; index < normalized.length - 1; index += 1) {
      bigrams.add(normalized.slice(index, index + 2));
    }
    return bigrams;
  };
  const leftBigrams = toBigrams(left);
  const rightBigrams = toBigrams(right);
  if (!leftBigrams.size || !rightBigrams.size) return 0;
  const shared = [...leftBigrams].filter((bigram) => rightBigrams.has(bigram)).length;
  return (2 * shared) / (leftBigrams.size + rightBigrams.size);
}

function sameTimelineEvent(left, right) {
  if (left.line !== right.line) return false;
  if (Math.abs(Number(left.sortYear ?? left.date?.sortYear) - Number(right.sortYear ?? right.date?.sortYear)) > 1) return false;
  return timelineTitleSimilarity(left.title, right.title) >= 0.42;
}

function firstTimelineDate(value) {
  const digits = '(\\d[\\d,]*(?:\\.\\d+)?)';
  const range = '(?:\\s*[—–\\-至到]\\s*' + digits + '\\s*(万)?)?';
  const patterns = [
    { kind: 'bp', regex: new RegExp('距今\\s*(?:约\\s*)?' + digits + '\\s*(万)?' + range + '年', 'g') },
    { kind: 'bp', regex: new RegExp('(?:约\\s*)?' + digits + '\\s*(万)?' + range + '年前', 'g') },
    { kind: 'bce-century', regex: /(?:公元前|前)\s*(\d{1,2})世纪/g },
    { kind: 'bce-year', regex: /(?:公元前|前)\s*(\d[\d,]*(?:\.\d+)?)\s*(万)?年/g },
    { kind: 'ce-century', regex: /(?:公元\s*)?(\d{1,2})世纪/g },
    { kind: 'ce-year', regex: /(?:公元\s*)?(\d{3,4})年/g }
  ];
  const hits = [];
  patterns.forEach(({ kind, regex }, priority) => {
    let match;
    while ((match = regex.exec(value))) {
      if (kind === 'ce-year') {
        const prefix = value.slice(Math.max(0, match.index - 10), match.index);
        const suffix = value.slice(match.index + match[0].length);
        if (/(?:超过|逾|距今(?:约)?|已有|历时|长达|至少|多)\s*$/.test(prefix) || /^多?年前/.test(suffix)) continue;
      }
      hits.push({ kind, match, index: match.index, priority });
    }
  });
  const hit = hits.sort((a, b) => a.index - b.index || a.priority - b.priority).find((candidate) => {
    if (candidate.kind === 'ce-year') return Number(candidate.match[1]) <= 2025;
    return true;
  });
  if (!hit) return null;
  const number = (raw, wan) => Number(String(raw).replace(/,/g, '')) * (wan ? 10000 : 1);
  const { match, kind } = hit;

  if (kind === 'bp') {
    const first = number(match[1], match[2]);
    const second = match[3] ? number(match[3], match[4]) : first;
    const age = (first + second) / 2;
    const firstLabel = match[1].replace(/,/g, '') + (match[2] || '');
    const secondLabel = match[3] ? match[3].replace(/,/g, '') + (match[4] || '') : '';
    return {
      sortYear: Math.round(1950 - age),
      year: '距今约' + firstLabel + (secondLabel ? '—' + secondLabel : '') + '年'
    };
  }
  if (kind === 'bce-century') {
    const century = Number(match[1]);
    return { sortYear: -(century * 100 - 50), year: '约公元前' + century + '世纪' };
  }
  if (kind === 'bce-year') {
    const value = number(match[1], match[2]);
    const label = match[1].replace(/,/g, '') + (match[2] || '');
    return { sortYear: -value, year: '公元前' + label + '年' };
  }
  if (kind === 'ce-century') {
    const century = Number(match[1]);
    return { sortYear: (century - 1) * 100 + 50, year: '约公元' + century + '世纪' };
  }
  const year = Number(match[1]);
  return { sortYear: year, year: '公元' + year + '年' };
}

function timelineLineForLesson(lessonId, title, body) {
  if (/^book-0[1-4]-|^book-07-/.test(lessonId)) return 'china';
  if (/陕甘宁边区|内蒙古自治区|民族区域自治|《共同纲领》/.test(title + body)) return 'china';
  if (lessonId === 'book-09-l03' || lessonId === 'book-11-l02') return 'china';
  return 'world';
}

function timelineRegionForLesson(lessonId, title, body) {
  const firstSentence = (String(body || '').match(/[^。！？]+/) || [''])[0];
  if (/格列高利历|格列高利改革|宗教改革|罗马教廷/.test(title)) return 'europe';
  if (/儒略历|罗马历/.test(title)) return 'rome';
  if (/柏林会议|世界大战|环球航行|哈里发扩张|非洲独立进程/.test(title)) return 'global';
  const inferred = [historyRegions.regionFromText(title), historyRegions.regionFromText(firstSentence)].find(Boolean);
  if (inferred) return inferred;
  const defaults = {
    'book-05-l01': 'egypt', 'book-05-l02': 'mesopotamia', 'book-05-l03': 'south-asia',
    'book-05-l04': 'greece', 'book-05-l05': 'rome', 'book-05-l06': 'greece',
    'book-05-l07': 'europe', 'book-05-l08': 'europe', 'book-05-l09': 'europe',
    'book-05-l10': 'europe', 'book-05-l11': 'east-asia', 'book-05-l12': 'islamic-world',
    'book-05-l13': 'europe', 'book-05-l14': 'europe', 'book-05-l15': 'europe',
    'book-05-l16': 'europe', 'book-05-l17': 'europe', 'book-05-l18': 'americas',
    'book-05-l19': 'europe', 'book-05-l20': 'europe', 'book-05-l21': 'europe',
    'book-06-l01': 'americas', 'book-06-l02': 'europe', 'book-06-l03': 'americas',
    'book-06-l04': 'east-asia', 'book-06-l05': 'europe', 'book-06-l06': 'europe',
    'book-06-l07': 'europe', 'book-06-l08': 'global', 'book-06-l09': 'europe',
    'book-06-l10': 'global', 'book-06-l11': 'europe', 'book-06-l12': 'global',
    'book-06-l13': 'americas', 'book-06-l14': 'global', 'book-06-l15': 'global',
    'book-06-l16': 'global', 'book-06-l17': 'global', 'book-06-l18': 'global',
    'book-06-l19': 'global', 'book-06-l20': 'global', 'book-06-l21': 'global',
    'book-06-l22': 'global', 'book-08-l01': 'global', 'book-08-l02': 'global',
    'book-08-l03': 'europe', 'book-08-l04': 'east-asia', 'book-08-l05': 'global',
    'book-08-l06': 'global', 'book-08-l07': 'global', 'book-08-l08': 'europe',
    'book-08-l09': 'global', 'book-08-l10': 'europe', 'book-08-l11': 'europe',
    'book-08-l12': 'global', 'book-08-l13': 'global', 'book-08-l14': 'global',
    'book-08-l15': 'europe', 'book-08-l16': 'global', 'book-08-l17': 'global',
    'book-08-l18': 'global', 'book-08-l19': 'global', 'book-08-l20': 'global',
    'book-08-l21': 'global', 'book-08-l22': 'global', 'book-11-l03': 'africa',
    'book-11-l06': 'global', 'book-11-l11': 'central-asia', 'book-11-l12': 'americas'
  };
  return defaults[lessonId.replace(/-\d{2}$/, (match) => match)] || defaults[lessonId] || 'global';
}

function timelinePeriodForLesson(lessonId, year, title, body, line) {
  if (line === 'china') {
    if (year < -2070) return '中华文明起源';
    if (year < -1600) return '夏朝';
    if (year < -1046) return '商朝';
    if (year < -770) return '西周';
    if (year < -221) return '春秋战国';
    if (year < -206) return '秦朝';
    if (year < 9) return '西汉';
    if (year < 25) return '新朝';
    if (year < 220) return '东汉';
    if (year < 280) return '三国';
    if (year < 420) return '魏晋南北朝';
    if (year < 581) return /北魏|孝文帝|鲜卑/.test(title + body) ? '北魏' : '南北朝';
    if (year < 618) return '隋朝';
    if (year < 690 || (year >= 705 && year < 907)) return '唐朝';
    if (year < 705) return '武周';
    if (year < 960) return '五代十国';
    if (year < 1127) return '北宋';
    if (year < 1271) return '宋元时期';
    if (year < 1368) return '元朝';
    if (year < 1644) return '明朝';
    if (year < 1840) return '清朝';
    if (year < 1912) return '晚清';
    if (year < 1949) return '近代';
    return '现代中国';
  }

  const chapter = Number((lessonId.match(/l(\d+)$/) || [])[1] || 0);
  const sourceBook = lessonId.slice(0, 7);
  const text = title + body.slice(0, 220);
  if (sourceBook === 'book-05' && chapter === 12) {
    if (year < 750) return '早期伊斯兰';
    if (year < 1258) return '阿拔斯王朝';
    return '中世纪伊斯兰世界';
  }
  if (sourceBook === 'book-10' && chapter === 12 && year < 0 && /轮车|马车|船只|运输/.test(text)) return '早期交通技术';
  if (sourceBook === 'book-05') {
    if (chapter === 1) return '古代埃及';
    if (chapter === 2) return '古代西亚';
    if (chapter === 3) return '古代印度';
    if (chapter === 4) return year < -323 ? '古希腊' : '希腊化时代';
    if (chapter === 5) return year < -27 ? '古罗马' : (year < 476 ? '罗马帝国' : '晚期古代');
    if (chapter === 6) return /罗马/.test(text) ? '古罗马' : '古希腊';
    if (chapter === 7) return year < 500 ? '晚期古代' : '中世纪欧洲';
    if ([8, 9, 13].includes(chapter)) return '中世纪欧洲';
    if (chapter === 10) return year >= 1453 ? '奥斯曼帝国' : (year < 600 ? '晚期古代' : '中世纪欧洲');
    if (chapter === 11) return '东亚';
    if (chapter === 12) return '早期伊斯兰';
    if (chapter === 14) return '欧洲文艺复兴';
    if (chapter === 15) return '大航海时代';
    if (chapter === 16) return '大西洋奴隶贸易';
    if (chapter === 17) return '英国君主立宪';
    if (chapter === 18) return '美国独立战争';
    if (chapter === 19) return '法国大革命';
    if (chapter >= 20) return '工业革命';
  }
  if (sourceBook === 'book-06') {
    if (chapter === 1 || chapter === 12) {
      if (/印度|甘地/.test(text)) return '南亚独立运动';
      if (/拉丁美洲|拉美|玻利瓦尔|圣马丁/.test(text)) return '拉丁美洲独立运动';
      return '非洲民族独立';
    }
    if (chapter === 2 || chapter === 7) return '近代欧洲';
    if (chapter === 3) return '美国内战时期';
    if (chapter === 4) return '明治维新';
    if (chapter === 5 || chapter === 6) return '工业革命';
    if ([8, 10].includes(chapter)) return '第一次世界大战';
    if ([9, 11].includes(chapter)) return '俄国革命';
    if (chapter === 13) return '美国经济危机';
    if (chapter === 14 || chapter === 15) return '第二次世界大战';
    if ([16, 17, 18, 21].includes(chapter)) return '冷战时期';
    if (chapter === 19) return /非洲|曼德拉|南非/.test(text) ? '非洲民族独立' : '战后亚非合作';
    return '现代世界';
  }
  if (sourceBook === 'book-08') {
    if (chapter === 1) {
      if (/埃及|尼罗河|金字塔/.test(text)) return '古代埃及';
      if (/印度|恒河|孔雀/.test(text)) return '古代印度';
      if (/希腊|雅典/.test(text)) return '古希腊';
      if (/两河|苏美尔|巴比伦/.test(text)) return '古代西亚';
      return '文明起源与早期发展';
    }
    if (chapter === 2) {
      if (/罗马|拜占庭/.test(text)) return '罗马帝国';
      if (/印度|孔雀|阿育王/.test(text)) return '古代印度';
      if (/伊斯兰|阿拉伯|哈里发/.test(text)) return '早期伊斯兰';
      return '古代西亚';
    }
    if (chapter === 3) return '中世纪欧洲';
    if (chapter === 4) return /伊斯兰|阿拉伯/.test(text) ? '早期伊斯兰' : '中古亚洲';
    if (chapter === 5) {
      if (/美洲|印加|玛雅|阿兹特克/.test(text)) return '古代美洲';
      if (/西非|马里|撒哈拉/.test(text)) return '西非王国';
      if (/南部非洲|津巴布韦/.test(text)) return '南部非洲';
      return '古代非洲与美洲';
    }
    if (chapter === 6) return '大航海时代';
    if (chapter === 7) return '大西洋奴隶贸易';
    if (chapter === 8) return /路德|教会改革/.test(text) ? '宗教改革' : '欧洲文艺复兴';
    if (chapter === 9) {
      if (/美国|北美/.test(text)) return '美国独立战争';
      if (/法国/.test(text)) return '法国大革命';
      return '英国君主立宪';
    }
    if (chapter === 10) return '工业革命';
    if (chapter === 11) return '工业革命';
    if (chapter === 12) return /奴隶|大西洋/.test(text) ? '大西洋奴隶贸易' : '非洲殖民瓜分';
    if (chapter === 13) {
      if (/印度|甘地|南亚/.test(text)) return '南亚独立运动';
      if (/拉美|拉丁美洲|海地/.test(text)) return '拉丁美洲独立运动';
      return '非洲民族独立';
    }
    if (chapter === 14) return '第一次世界大战';
    if (chapter === 15) return '俄国革命';
    if (chapter === 16) return /非洲|加纳|曼德拉|南非/.test(text) ? '非洲民族独立' : '南亚独立运动';
    if (chapter === 17) return '第二次世界大战';
    if (chapter === 18) return '冷战时期';
    if (chapter === 19) return '现代世界';
    if (chapter === 20) return '冷战时期';
    if (chapter === 21) return /印度|南亚/.test(text) ? '南亚独立运动' : '非洲民族独立';
    return '现代世界';
  }
  if (sourceBook === 'book-11') {
    if (chapter === 2 && line === 'china') return timelinePeriodForLesson(lessonId, year, title, body, 'china');
    if (chapter === 3) return '非洲民族独立';
    if (chapter === 6) return '蒙古帝国';
    if (chapter === 11) return /蒙古|欧亚/.test(text) ? '蒙古帝国' : '古代西亚';
    if (chapter === 12) return '美国独立战争';
  }
  return '现代世界';
}

function timelineTakeaway(body) {
  const sentences = String(body || '').match(/[^。！？]+[。！？]?/g) || [];
  return (sentences[sentences.length - 1] || '').trim() || String(body || '').slice(-90);
}

function timelineCandidateScore(item) {
  const title = String(item.title || '');
  const body = String(item.body || '');
  const firstSentence = (body.match(/[^。！？]+[。！？]?/) || [''])[0];
  let score = 0;
  if (/(建立|成立|爆发|起义|战争|变法|改革|革命|统一|灭亡|迁都|入侵|击败|攻占|结束|停战|独立|签订|颁布|抵达|推翻|战役|会议|发动|胜利|失败|确立|诞生|加冕|审判)/.test(title)) score += 4;
  else score += 1;
  if (timelineCandidateDate.test(title)) score += 3;
  if (timelineCandidateDate.test(firstSentence)) score += 2;
  if (body.length >= 70 && body.length <= 360) score += 2;
  if (body.length > 520) score -= 2;
  if (/(课后活动|读图|活动题|材料题|思考题|练习题|选择题)/.test(title)) score -= 5;
  if (/(体现|说明|解释|影响|意义|原因|特点|经验|评价|背景|关系|制度框架)/.test(title)) score -= 1;
  return score;
}

function textbookTimelineExpansion() {
  const lessons = new Map(textbookCatalog.flatMap((book) => book.lessons.map((lesson) => [lesson.id, { ...lesson, book }])));
  const sourceHistoryEvents = history.chinaEvents.concat(history.worldEvents, extras.chinaEvents, extras.worldEvents, timelineAdditions.chinaEvents, timelineAdditions.worldEvents, timelineExpansion.chinaEvents, timelineExpansion.worldEvents)
    .filter((event) => !event.id.startsWith('curriculum-') && !event.id.startsWith('exp-'))
    .concat(timelineExpansion.chinaEvents, timelineExpansion.worldEvents);
  const existingTitles = new Set(
    sourceHistoryEvents.concat(extras.chinaEvents, extras.worldEvents, timelineAdditions.chinaEvents, timelineAdditions.worldEvents, timelineExpansion.chinaEvents, timelineExpansion.worldEvents)
      .map((event) => normalizedTimelineTitle(event.title))
  );
  const unique = new Map();
  for (const book of textbookCatalog) {
    for (const lesson of book.lessons) {
      const items = lessonExpandedContent(lesson.id);
      items.forEach((item, itemIndex) => {
        if (!item || !item.title || !item.body || !timelineCandidateDate.test(item.body) || !timelineCandidateTitle.test(item.title)) return;
        const key = normalizedTimelineTitle(item.title);
        if (existingTitles.has(key)) return;
        const line = timelineLineForLesson(lesson.id, item.title, item.body);
        const record = unique.get(key);
        if (record) {
          if (!record.lessonIds.includes(lesson.id)) record.lessonIds.push(lesson.id);
          if (item.body.length > record.item.body.length) {
            record.item = item;
            record.lesson = lesson;
            record.book = book;
            record.itemIndex = itemIndex;
            record.line = line;
          }
          return;
        }
        unique.set(key, { item, lesson, book, itemIndex, line, lessonIds: [lesson.id] });
      });
    }
  }

  // Keep one entry per lesson per pass so the expansion spreads across eras and regions.
  const candidatesByLesson = new Map();
  for (const record of unique.values()) {
    if (normalizedTimelineTitle(record.item.title) === normalizedTimelineTitle('西晋短暂统一由制度失衡与社会矛盾共同解释')) continue;
    const title = record.item.title;
    const date = /大化改新/.test(title)
      ? { sortYear: 646, year: '公元646年' }
      : (firstTimelineDate(title) || firstTimelineDate(record.item.body));
    if (!date) continue;
    const candidate = { ...record, date, score: timelineCandidateScore(record.item), title: record.item.title };
    if (!candidatesByLesson.has(record.lesson.id)) candidatesByLesson.set(record.lesson.id, []);
    candidatesByLesson.get(record.lesson.id).push(candidate);
  }
  const candidateGroups = { china: [], world: [] };
  for (const group of candidatesByLesson.values()) {
    group.sort((a, b) => b.score - a.score || a.itemIndex - b.itemIndex);
    const line = group[0].line;
    candidateGroups[line].push(group);
  }
  const selected = [];
  const mergedSourceLinks = {};
  const quotas = { china: 250, world: 199 };
  for (const line of ['china', 'world']) {
    let selectedForLine = 0;
    for (let round = 0; selectedForLine < quotas[line]; round += 1) {
      let addedThisRound = 0;
      candidateGroups[line].forEach((group) => {
        if (!group[round] || selectedForLine >= quotas[line]) return;
        const candidate = group[round];
        const duplicateSource = sourceHistoryEvents.find((event) => sameTimelineEvent(event, candidate));
        if (duplicateSource) {
          mergedSourceLinks[duplicateSource.id] = [...new Set([
            ...(mergedSourceLinks[duplicateSource.id] || []),
            ...candidate.lessonIds
          ])];
          return;
        }
        const duplicateSelected = selected.find((record) => sameTimelineEvent(record, candidate));
        if (duplicateSelected) {
          duplicateSelected.linkIds = [...new Set([...duplicateSelected.linkIds, ...candidate.lessonIds])];
          return;
        }
        selected.push({ ...candidate, linkIds: [...candidate.lessonIds] });
        selectedForLine += 1;
        addedThisRound += 1;
      });
      if (!addedThisRound) break;
    }
  }
  const records = selected.map((record) => {
    const { item, lesson, book, itemIndex, line, date } = record;
    const period = timelinePeriodForLesson(lesson.id, date.sortYear, item.title, item.body, line);
    const summarySentence = (String(item.body).match(/[^。！？]+[。！？]?/) || [item.body])[0];
    const summary = summarySentence.length > 126 ? summarySentence.slice(0, 123) + '…' : summarySentence;
    const deepReading = lessonDeepReading(lesson);
    const context = periodOverviews[period] || `这条线索属于${period}阶段，可以和同一时期的政治、社会与文化变化放在一起理解。`;
    const id = `curriculum-${lesson.id}-${String(itemIndex + 1).padStart(2, '0')}`;
    const source = `教材参照：${book.title}《${lesson.title}》${lesson.page ? `，教材第 ${lesson.page} 页` : ''}；相关内容依据本课教材知识点整理。`;
    return {
      event: {
        id, line, ...(line === 'world' ? { civilization: timelineRegionForLesson(lesson.id, item.title, item.body) } : {}),
        period, year: date.year, sortYear: date.sortYear, dates: date.year,
        title: item.title, summary, detail: item.body, context,
        takeaway: timelineTakeaway(item.body) || (deepReading[deepReading.length - 1] || {}).body || '',
        source
      },
      linkIds: record.linkIds
    };
  });

  if (!records.length || records.length > 449) {
    const available = Object.fromEntries(Object.entries(candidateGroups).map(([line, groups]) => [line, groups.reduce((sum, group) => sum + group.length, 0)]));
    throw new Error(`Unexpected textbook timeline additions after deduplication: ${records.length} (available ${JSON.stringify(available)}).`);
  }
  const links = Object.fromEntries(records.map(({ event, linkIds }) => [event.id, linkIds]));
  Object.assign(links, mergedSourceLinks);
  return { events: records.map((record) => record.event), links };
}

const uniqueById = (items) => [...new Map(items.map((item) => [item.id, item])).values()];
const curriculumTimeline = textbookTimelineExpansion();
const chinaEvents = uniqueById([...history.chinaEvents.filter((event) => !event.id.startsWith('curriculum-') && !event.id.startsWith('exp-')), ...extras.chinaEvents, ...timelineAdditions.chinaEvents, ...timelineExpansion.chinaEvents, ...curriculumTimeline.events.filter((event) => event.line === 'china')])
  .map((event) => ({ ...event, sortYear: event.sortYear ?? eventYears[event.id] }))
  .map((event) => ({ ...event, contentKind: event.id.startsWith('curriculum-') ? '教材知识点' : '历史事件' }))
  .sort((a, b) => (a.sortYear ?? eventOrder[a.id] ?? 0) - (b.sortYear ?? eventOrder[b.id] ?? 0));
const worldEvents = uniqueById([...history.worldEvents.filter((event) => !event.id.startsWith('curriculum-') && !event.id.startsWith('exp-')), ...extras.worldEvents, ...timelineAdditions.worldEvents, ...timelineExpansion.worldEvents, ...curriculumTimeline.events.filter((event) => event.line === 'world')])
  .map((event) => ({ ...event, sortYear: event.sortYear ?? eventYears[event.id] }))
  .map((event) => ({ ...event, contentKind: event.id.startsWith('curriculum-') ? '教材知识点' : '历史事件' }))
  .sort((a, b) => (a.sortYear ?? eventOrder[a.id] ?? 0) - (b.sortYear ?? eventOrder[b.id] ?? 0));
const people = uniqueById([...history.people, ...extras.people, ...catalogAdditions.people]);
const booksByName = new Map();
uniqueById([...history.books, ...extras.books, ...catalogAdditions.books]).forEach((book) => {
  const current = booksByName.get(book.name);
  if (!current) {
    booksByName.set(book.name, book);
    return;
  }
  const sources = [...new Set([current.source, book.source].filter(Boolean))];
  booksByName.set(book.name, { ...current, source: sources.join('；') });
});
const books = [...booksByName.values()];
const outputHistory = `const chinaEvents = ${JSON.stringify(chinaEvents)};\nconst worldEvents = ${JSON.stringify(worldEvents)};\nconst people = ${JSON.stringify(people)};\nconst books = ${JSON.stringify(books)};\nfunction eventsForLine(line) { return line === 'world' ? worldEvents : chinaEvents; }\nfunction findEvent(id) { return chinaEvents.concat(worldEvents).find((item) => item.id === id); }\nfunction findCatalogItem(type, id) { return (type === 'people' ? people : books).find((item) => item.id === id); }\nmodule.exports = { chinaEvents, worldEvents, people, books, eventsForLine, findEvent, findCatalogItem };\n`;
fs.writeFileSync(path.join(mini, 'data/history.js'), outputHistory);
fs.writeFileSync(path.join(mini, 'data/curriculum-timeline-links.js'), `module.exports = ${JSON.stringify(curriculumTimeline.links)};\n`);

const smallBooks = textbookCatalog.map((book) => ({
  id: book.id,
  title: book.title,
  source: book.source,
  pageType: book.pageType,
  level: book.level,
  grade: book.grade,
  track: book.track,
  packageRoot: `packages/book${book.id.slice(-2)}`,
  units: book.units.map((unit) => unit.title),
  lessons: book.lessons.map(({ id, no, label, title, page, unit, kind, topics }) => ({
    id, no, label, title, page, pageLabel: page ? `教材第 ${page} 页` : '教材活动', unit, kind,
    topics: cleanTopics(topics)
  }))
}));
fs.writeFileSync(path.join(mini, 'data/textbook-index.js'), `module.exports = ${JSON.stringify(smallBooks)};\n`);

const templateRoot = path.join(__dirname, 'miniprogram-templates', 'lesson');
const packageConfigs = [];
const packageSizes = [];
for (const originalBook of textbookCatalog) {
  const book = enrichBook(originalBook);
  const packageRoot = `packages/book${book.id.slice(-2)}`;
  const packagePath = path.join(mini, packageRoot);
  const pagePath = path.join(packagePath, 'pages/lesson');
  fs.mkdirSync(path.join(packagePath, 'data'), { recursive: true });
  fs.mkdirSync(pagePath, { recursive: true });
  fs.writeFileSync(path.join(packagePath, 'data/book.js'), `module.exports = ${JSON.stringify(book)};\n`);
  for (const file of fs.readdirSync(templateRoot)) {
    fs.copyFileSync(path.join(templateRoot, file), path.join(pagePath, file));
  }
  packageConfigs.push({ root: packageRoot, pages: ['pages/lesson/lesson'] });
  packageSizes.push({ book: book.id, bytes: Buffer.byteLength(JSON.stringify(book)), lessons: book.lessons.length });
}

const appConfigPath = path.join(mini, 'app.json');
const appConfig = JSON.parse(fs.readFileSync(appConfigPath, 'utf8'));
appConfig.subPackages = packageConfigs;
fs.writeFileSync(appConfigPath, JSON.stringify(appConfig, null, 2) + '\n');
console.log(JSON.stringify({ historyBytes: Buffer.byteLength(outputHistory), catalogIndexBytes: Buffer.byteLength(JSON.stringify(smallBooks)), packages: packageSizes }, null, 2));
