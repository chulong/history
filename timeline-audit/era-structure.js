/**
 * 收敛后的时间轴结构：era（时代）→ period（时段）→ 内容槽位
 *
 * 设计原则
 * 1. 迹听已有的 33 个 era 直接复用，它的断代是按史实切的（唐 8 段、宋 8 段），
 *    比本项目现有的 370 个 period 标签准确得多。
 * 2. 补齐迹听缺失的容器：
 *    - 中国线：史前时代（前 8000—前 3000）、中华人民共和国（1949—1978）、
 *      改革开放与当代（1978— ）。迹听中国线止于 1949，本项目有 100 条 1949 后内容无处安放。
 *    - 世界线：当代全球化（1991— ），以及东亚 / 东南亚 / 非洲 / 中亚四条区域副线。
 *      迹听世界线以欧洲—近东为中心，完全没有这四区的容器，而本项目在这些区域有 100+ 条。
 * 3. lane 字段区分主线与区域副线：主线用于一级时间轴，区域副线用于「同时代对照」矩阵。
 */

const jiting = require('./jiting-eras.json');

/** 把「公元前3500—前2334」「618—649」「公元1914—1918」解析成数字年份 */
function parseYear(side) {
  const t = side.trim().replace(/^约/, '');
  const bc = /^(公元前|前)/.test(t);
  const n = parseInt(t.replace(/^(公元前|公元|前)/, ''), 10);
  if (Number.isNaN(n)) return null;
  return bc ? -n : n;
}

function parseRange(str) {
  const parts = str.split(/[—–\-－]/).map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const start = parseYear(parts[0]);
  const end = parseYear(parts[parts.length - 1]);
  if (start === null || end === null) return null;
  // 「公元前3500—前2334」左侧已带纪元，右侧不带时沿用左侧
  return { start, end: end > start && start < 0 && !/公元/.test(str.split(/[—–\-]/)[1] || '') ? end : end };
}

function yearLabel(y) {
  return y < 0 ? `前${-y}` : `${y}`;
}

/**
 * 迹听的 period 区间不是划分，是「选段」——段与段之间有空档
 * （例：古希腊前404—前356 缺一段，苏格拉底前399 就掉在洞里）。
 * 收敛成时间轴必须改成连续划分：后一段的起点即前一段的终点。
 */
function makeContiguous(era) {
  const ps = era.periods.slice().sort((a, b) => a.startYear - b.startYear);
  ps.forEach((p, i) => {
    p.startYear = i === 0 ? era.startYear : ps[i - 1].endYear;
    p.endYear = i === ps.length - 1 ? era.endYear : ps[i + 1].startYear;
  });
  return { ...era, periods: ps };
}

/** 个别 era 的区间需要手工修正（迹听按文明切，不按时间，会漏掉前身） */
const ERA_OVERRIDES = {
  // 爱琴文明属古希腊前身，迹听从「古风时代前800」起算，前3000—前800 整个空了
  greece: { startYear: -3000, range: '约前3000—前146' },
  // 迹听 jindai 声明 1912—1949，但它的 8 个 period 实际跨 1840—1949，自相矛盾。
  // 按统编教材惯例：中国古代史止于 1840，近代史 1840—1949。
  qing: { endYear: 1840, range: '公元1636年—1840年' },
  jindai: { startYear: 1840, range: '公元1840年—1949年' },
};

function normEra(e, line) {
  const r = parseRange(e.range) || { start: 0, end: 0 };
  const ov = ERA_OVERRIDES[e.key] || {};
  const era = {
    key: e.key,
    name: e.name,
    line,
    lane: 'main',
    range: ov.range || e.range,
    startYear: ov.startYear !== undefined ? ov.startYear : r.start,
    endYear: ov.endYear !== undefined ? ov.endYear : r.end,
    periods: e.periods.map((p) => {
      const pr = parseRange(p.range) || { start: 0, end: 0 };
      return {
        id: p.id,
        range: p.range,
        theme: p.theme,
        startYear: pr.start,
        endYear: pr.end,
      };
    }),
  };
  // 爱琴文明补一段，否则前3000—前800 无主题
  if (e.key === 'greece') {
    era.periods.unshift({
      id: 'greece_p0',
      range: '约前3000—前800',
      theme: '爱琴文明：克里特宫殿与迈锡尼的黄金面具',
      startYear: -3000,
      endYear: -800,
    });
  }
  return makeContiguous(era);
}

/** 手工补齐的 era。periods 用 [起始年, 结束年, 主题] 定义 */
function customEra(key, name, line, lane, range, startYear, endYear, periods) {
  return {
    key,
    name,
    line,
    lane,
    range,
    startYear,
    endYear,
    periods: periods.map(([s, e, theme], i) => ({
      id: `${key}_p${i + 1}`,
      range: `${yearLabel(s)}—${yearLabel(e)}`,
      theme,
      startYear: s,
      endYear: e,
    })),
  };
}

// ── 中国线补齐 ────────────────────────────────────────────────
const CHINA_EXTRA = [
  customEra('prehistoric', '史前时代', 'china', 'main', '约前8000—前3000', -8000, -3000, [
    [-8000, -5000, '农业起源：从采集狩猎到定居'],
    [-5000, -3500, '稻作与彩陶：南北并进的聚落时代'],
    [-3500, -3000, '古城、玉器与阶层分化'],
  ]),
  // 迹听西汉止于公元8年、东汉起于25年，中间17年是个洞，而本项目有4条新朝内容
  customEra('xin', '新朝', 'china', 'main', '9—23', 9, 23, [[9, 23, '王莽改制与短命新朝']]),
  customEra('prc', '中华人民共和国', 'china', 'main', '1949—1978', 1949, 1978, [
    [1949, 1956, '建政与社会主义改造'],
    [1956, 1966, '十年探索：跃进、调整与曲折'],
    [1966, 1976, '文化大革命十年'],
    [1976, 1978, '转折前夜：从徘徊到改革'],
  ]),
  customEra('contemporary', '改革开放与当代', 'china', 'main', '1978—今', 1978, 2026, [
    [1978, 1992, '改革开放启动：农村、特区与思想解放'],
    [1992, 2001, '市场经济体制的确立与国企改革'],
    [2001, 2012, '入世、城镇化与高速增长'],
    [2012, 2026, '新时代：结构调整与全球角色'],
  ]),
];

// ── 世界线补齐 ────────────────────────────────────────────────
const WORLD_EXTRA = [
  // 迹听世界线起于前3500，本项目有10条前4000—前3500的史前内容
  customEra('prehistoric', '史前世界', 'world', 'main', '约前8000—前3500', -8000, -3500, [
    [-8000, -5000, '农业起源：新月沃地、长江黄河流域与美洲'],
    [-5000, -3500, '早期城市、冶铜与文字前夜'],
  ]),
  customEra('globalization', '当代全球化', 'world', 'main', '1991—今', 1991, 2026, [
    [1991, 2001, '单极时刻与全球化扩张'],
    [2001, 2008, '反恐战争与新兴市场崛起'],
    [2008, 2026, '多极转向与区域化重组'],
  ]),
  // 区域副线：不进入一级时间轴，供「同时代对照」矩阵使用
  customEra('east-asia', '东亚', 'world', 'region', '约前1000—今', -1000, 2026, [
    [-1000, -221, '先秦东亚：青铜、文字与诸国'],
    [-221, 589, '中华帝国的辐射与册封秩序'],
    [589, 960, '律令制传播：遣唐使与新罗、日本'],
    [960, 1368, '宋元海域：贸易、蒙古与朝贡'],
    [1368, 1840, '明清与锁国：朝鲜、日本、琉球'],
    [1840, 1945, '近代化冲击与帝国扩张'],
    [1945, 2026, '战后东亚：复兴、分裂与奇迹'],
  ]),
  customEra('southeast-asia', '东南亚', 'world', 'region', '约前1000—今', -1000, 2026, [
    [-1000, 500, '早期国家与水稻社会'],
    [500, 1400, '印度化王国：扶南、真腊、室利佛逝'],
    [1400, 1800, '海贸时代：马六甲与伊斯兰化'],
    [1800, 1945, '殖民体系与种植园经济'],
    [1945, 2026, '独立、冷战与东盟'],
  ]),
  customEra('africa', '非洲', 'world', 'region', '约前3500—今', -3500, 2026, [
    [-3500, 500, '尼罗河之外：班图扩散与诺克文化'],
    [500, 1500, '王国与商路：加纳、马里、桑海、大津巴布韦'],
    [1500, 1880, '大西洋奴隶贸易与内陆王国重组'],
    [1880, 1960, '瓜分非洲与殖民统治'],
    [1960, 2026, '独立、发展与区域冲突'],
  ]),
  customEra('central-asia', '中亚', 'world', 'region', '约前2000—今', -2000, 2026, [
    [-2000, -550, '草原与绿洲：游牧、灌溉与早期城市'],
    [-550, 750, '波斯、希腊与突厥的交替'],
    [750, 1220, '伊斯兰化与丝绸之路的黄金期'],
    [1220, 1500, '蒙古征服与帖木儿的文艺复兴'],
    [1500, 2026, '俄清之间：汗国、帝国与苏联遗产'],
  ]),
];

function build() {
  const china = [...jiting.china.map((e) => normEra(e, 'china')), ...CHINA_EXTRA].sort(
    (a, b) => a.startYear - b.startYear
  );
  const world = [...jiting.world.map((e) => normEra(e, 'world')), ...WORLD_EXTRA].sort((a, b) => {
    if (a.key === 'prehistoric') return -1;
    if (b.key === 'prehistoric') return 1;
    if (a.lane !== b.lane) return a.lane === 'main' ? -1 : 1;
    return a.startYear - b.startYear;
  });
  return { china, world };
}

/** 把年份落进 era+period */
function locate(eras, year, preferKeys) {
  const candidates = eras.filter((e) => year >= e.startYear && year <= e.endYear);
  if (!candidates.length) return null;
  let era = null;
  if (preferKeys) {
    era = candidates.find((e) => preferKeys.includes(e.key));
  }
  if (!era) {
    // 默认取跨度最窄的那个（越具体越优先），主线优先于区域副线
    const main = candidates.filter((e) => e.lane === 'main');
    const pool = main.length ? main : candidates;
    era = pool.slice().sort((a, b) => a.endYear - a.startYear - (b.endYear - b.startYear))[0];
  }
  const period = pickPeriod(era, year);
  return { era, period };
}

/** 连续划分后每一年都有归属；仍取不到时（era 边界与 period 边界不一致）吸附最近一段 */
function pickPeriod(era, year) {
  const exact = era.periods.find((p) => year >= p.startYear && year <= p.endYear);
  if (exact) return exact;
  let best = era.periods[0];
  let bestDist = Infinity;
  for (const p of era.periods) {
    const d = year < p.startYear ? p.startYear - year : year - p.endYear;
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

module.exports = { build, locate, parseRange, CHINA_EXTRA, WORLD_EXTRA };
