// Textbook pages are cross-reference routes. Exact event-to-lesson links in
// history-textbook-links.js and curriculum-timeline-links.js always take
// precedence over these period and region-level context links.
const chinaByPeriod = {
  '新石器时代': ['book-01-l02', 'book-07-l01'], '古蜀文明': ['book-07-l01'], '二里头文化': ['book-01-l04', 'book-07-l01'],
  '西周': ['book-01-l04', 'book-07-l01'], '春秋': ['book-01-l06', 'book-07-l02'], '春秋战国': ['book-01-l07', 'book-07-l02'],
  '战国': ['book-01-l07', 'book-07-l02'], '秦朝': ['book-01-l09', 'book-07-l03'], '秦末': ['book-01-l10', 'book-07-l03'],
  '楚汉战争': ['book-01-l10', 'book-01-l11'], '西汉': ['book-01-l12', 'book-07-l04'], '新朝': ['book-01-l13', 'book-07-l04'],
  '东汉': ['book-01-l13', 'book-07-l04'], '东汉末年': ['book-01-l13', 'book-01-l16'], '三国': ['book-01-l16', 'book-07-l05'],
  '西晋': ['book-01-l17', 'book-07-l05'], '东晋': ['book-01-l18', 'book-07-l05'], '十六国': ['book-01-l17', 'book-07-l05'],
  '南北朝': ['book-01-l19', 'book-07-l05'], '魏晋南北朝': ['book-01-l19', 'book-01-l20'], '北魏': ['book-01-l19', 'book-07-l05'],
  '北魏至唐': ['book-01-l20', 'book-07-l08'], '隋朝': ['book-02-l01', 'book-07-l06'], '隋末': ['book-02-l01', 'book-07-l06'],
  '唐朝': ['book-02-l02', 'book-07-l06'], '唐末': ['book-02-l05', 'book-07-l06'], '辽朝': ['book-02-l07', 'book-07-l10'],
  '北宋': ['book-02-l06', 'book-07-l09'], '宋朝': ['book-02-l09', 'book-07-l11'], '南宋': ['book-02-l08', 'book-07-l10'],
  '金朝': ['book-02-l08', 'book-07-l10'], '辽宋金时期': ['book-02-l07', 'book-07-l10'], '西夏': ['book-02-l07', 'book-07-l10'],
  '大理国': ['book-02-l10', 'book-07-l10'], '蒙古帝国': ['book-02-l10', 'book-07-l10'], '元朝': ['book-02-l11', 'book-07-l10'],
  '元末': ['book-02-l17', 'book-07-l13'], '明朝': ['book-02-l14', 'book-07-l13'], '明清之际': ['book-02-l17', 'book-07-l13'],
  '后金': ['book-02-l17', 'book-07-l13'], '清朝': ['book-02-l18', 'book-07-l14'], '晚清': ['book-07-l16', 'book-07-l18'],
  '清末新政': ['book-03-l06', 'book-07-l18'], '中华民国初年': ['book-03-l10', 'book-07-l20'], '民国': ['book-03-l12', 'book-07-l20'],
  '民国时期': ['book-03-l17', 'book-07-l22'], '全面抗战': ['book-03-l21', 'book-07-l24'], '第二次世界大战': ['book-03-l22', 'book-07-l24'],
  '第二次世界大战后': ['book-04-l01', 'book-07-l26'], '中华人民共和国': ['book-04-l01', 'book-07-l26'],
  '改革开放': ['book-04-l08', 'book-07-l28'], '当代中国': ['book-04-l11', 'book-07-l29'], '现代中国': ['book-04-l11', 'book-07-l29']
};

const worldByCivilization = {
  mesopotamia: ['book-05-l02', 'book-08-l01'], egypt: ['book-05-l01', 'book-08-l01'],
  'south-asia': ['book-05-l03', 'book-11-l05'], 'west-asia': ['book-08-l02', 'book-11-l03'],
  'islamic-world': ['book-05-l12', 'book-08-l04'], 'central-asia': ['book-08-l04', 'book-11-l09'],
  greece: ['book-05-l04', 'book-05-l06'], rome: ['book-05-l05', 'book-05-l06'], europe: ['book-08-l03', 'book-11-l04'],
  americas: ['book-08-l05', 'book-11-l05'], africa: ['book-08-l05', 'book-11-l03'],
  'west-africa': ['book-08-l05', 'book-11-l03'], 'east-africa': ['book-08-l05', 'book-11-l03'],
  'southern-africa': ['book-08-l05', 'book-11-l03'], 'north-africa': ['book-08-l05', 'book-11-l03'], 'east-asia': ['book-05-l11', 'book-11-l05'],
  'southeast-asia': ['book-08-l04', 'book-11-l05'], global: ['book-08-l07', 'book-11-l10']
};

function lessonIdsForEvent(event) {
  if (!event || !/^exp-r[2345]-/.test(event.id || '')) return [];
  if (event.line === 'china') {
    const exactPeriod = chinaByPeriod[event.period];
    if (exactPeriod) return exactPeriod;

    const year = Number(event.sortYear);
    if (year < -1200) return ['book-01-l02', 'book-07-l01'];
    if (year < -770) return ['book-01-l04', 'book-07-l01'];
    if (year < -221) return ['book-01-l07', 'book-07-l02'];
    if (year < -202) return ['book-01-l10', 'book-07-l03'];
    if (year < 220) return ['book-01-l12', 'book-07-l04'];
    if (year < 589) return ['book-01-l19', 'book-07-l05'];
    if (year < 907) return ['book-02-l02', 'book-07-l06'];
    if (year < 1271) return ['book-02-l06', 'book-07-l09'];
    if (year < 1644) return ['book-02-l14', 'book-07-l13'];
    if (year < 1840) return ['book-02-l18', 'book-07-l14'];
    if (year < 1912) return ['book-03-l05', 'book-07-l18'];
    if (year < 1949) return ['book-03-l12', 'book-07-l20'];
    if (year < 1978) return ['book-04-l06', 'book-07-l27'];
    return ['book-04-l11', 'book-07-l29'];
  }

  const title = event.title || '';
  if (event.civilization === 'north-africa') {
    if (/罗马/.test(title)) return ['book-05-l05', 'book-08-l02'];
    if (/哈里发|伊斯兰|穆斯林|穆拉比特|穆瓦希德/.test(title)) return ['book-05-l12', 'book-11-l03'];
    if (/独立|去殖民/.test(title)) return ['book-06-l19', 'book-08-l21'];
    if (/殖民|入侵|占领/.test(title)) return ['book-08-l12', 'book-08-l13'];
  }
  if (/美国独立|北美独立/.test(title)) return ['book-05-l18', 'book-08-l09'];
  if (/法国革命|拿破仑|人权与公民权/.test(title)) return ['book-05-l19', 'book-08-l09'];
  if (/工业革命|铁路|工厂制度/.test(title)) return ['book-05-l20', 'book-08-l10'];
  if (/第一次世界大战|凡尔赛|国际联盟/.test(title)) return ['book-06-l08', 'book-08-l14'];
  if (/第二次世界大战|纳粹|广岛|长崎/.test(title)) return ['book-06-l15', 'book-08-l17'];
  if (/冷战|北约|华沙条约|古巴导弹|柏林墙/.test(title)) return ['book-06-l16', 'book-08-l18'];
  if (/独立|去殖民|废除奴隶制|奴隶贸易/.test(title)) return ['book-06-l12', 'book-08-l13'];
  if (/全球化|世界贸易组织|经济危机|金融危机|石油/.test(title)) return ['book-06-l20', 'book-08-l22'];
  return worldByCivilization[event.civilization] || [];
}

module.exports = { lessonIdsForEvent };
