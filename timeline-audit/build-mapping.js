/**
 * 把现有 1148 条事件映射进收敛后的 era/period 结构，输出覆盖报告。
 * 运行：node timeline-audit/build-mapping.js
 */
const fs = require('fs');
const path = require('path');
const S = require('./era-structure.js');

const ROOT = path.join(__dirname, '..');
const { chinaEvents, worldEvents, people, books } = require(path.join(ROOT, 'miniprogram/data/history.js'));
const regions = require(path.join(ROOT, 'miniprogram/data/history-regions.js'));

const { china, world } = S.build();

/** 区域 → 优先匹配的 era 顺序（命中第一个年份区间包含该事件的） */
const REGION_PREF = {
  mesopotamia: ['mesopotamia', 'islam', 'industrial', 'modern', 'globalization'],
  egypt: ['egypt', 'africa', 'islam', 'industrial', 'modern', 'globalization'],
  'west-asia': ['mesopotamia', 'islam', 'mongol', 'industrial', 'modern', 'globalization'],
  'south-asia': ['india', 'industrial', 'modern', 'globalization'],
  greece: ['greece', 'rome', 'byzantium', 'medieval', 'industrial', 'modern', 'globalization'],
  rome: ['rome', 'byzantium', 'medieval', 'renaissance', 'industrial', 'modern', 'globalization'],
  'islamic-world': ['islam', 'industrial', 'modern', 'globalization'],
  europe: ['greece', 'rome', 'medieval', 'renaissance', 'discovery', 'industrial', 'modern', 'globalization'],
  africa: ['africa', 'egypt', 'islam', 'industrial', 'modern', 'globalization'],
  'north-africa': ['egypt', 'africa', 'islam', 'industrial', 'modern', 'globalization'],
  'east-africa': ['africa', 'islam', 'industrial', 'modern', 'globalization'],
  'central-asia': ['central-asia', 'islam', 'mongol', 'industrial', 'modern', 'globalization'],
  'east-asia': ['east-asia'],
  'southeast-asia': ['southeast-asia'],
  'west-africa': ['africa', 'islam', 'industrial', 'modern', 'globalization'],
  'southern-africa': ['africa', 'industrial', 'modern', 'globalization'],
  americas: ['americas', 'industrial', 'modern', 'globalization'],
  global: ['rome', 'medieval', 'renaissance', 'discovery', 'industrial', 'modern', 'globalization'],
};

/** 区域别名：这些是源数据里的错值，不是合法区域 */
const REGION_ALIAS = {};

const KNOWN_REGIONS = new Set([
  'china', 'mesopotamia', 'egypt', 'west-asia', 'south-asia', 'greece', 'rome',
  'islamic-world', 'europe', 'africa', 'north-africa', 'east-africa', 'central-asia',
  'east-asia', 'southeast-asia', 'west-africa', 'southern-africa', 'americas', 'global',
]);
const dataErrors = [];

const mapping = [];
const misses = [];

for (const e of chinaEvents) {
  const hit = S.locate(china, e.sortYear);
  if (!hit || !hit.period) {
    misses.push({ id: e.id, title: e.title, year: e.sortYear, oldPeriod: e.period, line: 'china' });
    continue;
  }
  mapping.push({
    id: e.id, line: 'china', title: e.title, year: e.sortYear, oldPeriod: e.period,
    era: hit.era.key, eraName: hit.era.name, period: hit.period.id, periodTheme: hit.period.theme,
    periodRange: hit.period.range, chars: (e.detail || '').length,
  });
}

for (const e of worldEvents) {
  // 29 条世界事件没写 civilization，靠项目自己的 regionForEvent 从文本推导
  if (!e.civilization) {
    dataErrors.push({
      id: e.id, title: e.title, field: 'civilization', value: '(缺失)',
      fix: `补上区域字段；现由 regionFromText 推导为 ${regions.regionForEvent(e)}`,
    });
  } else if (e.line === 'china') {
    dataErrors.push({
      id: e.id, title: e.title, field: 'line', value: e.line,
      fix: `放在 worldEvents 里但 line=china、period=「${e.period}」，应移入 chinaEvents 否则世界时间轴上会多出一条中国朝代事件`,
    });
  } else if (!KNOWN_REGIONS.has(e.civilization)) {
    dataErrors.push({
      id: e.id, title: e.title, field: 'civilization', value: e.civilization,
      fix: `不是合法区域 id；该条 line=「${e.line}」、period=「${e.period}」，应移入 chinaEvents`,
    });
  }
  const region = REGION_ALIAS[e.civilization] || regions.regionForEvent(e);
  const pref = REGION_PREF[region] || null;
  const hit = S.locate(world, e.sortYear, pref);
  if (!hit || !hit.period) {
    misses.push({ id: e.id, title: e.title, year: e.sortYear, oldPeriod: e.period, line: 'world', region: e.civilization });
    continue;
  }
  mapping.push({
    id: e.id, line: 'world', title: e.title, year: e.sortYear, oldPeriod: e.period,
    region, era: hit.era.key, eraName: hit.era.name,
    period: hit.period.id, periodTheme: hit.period.theme, periodRange: hit.period.range,
    chars: (e.detail || '').length,
  });
}

// ── 统计 ─────────────────────────────────────────────────────
function coverage(eras, line) {
  return eras.map((era) => {
    const items = mapping.filter((m) => m.line === line && m.era === era.key);
    const periods = era.periods.map((p) => ({
      ...p,
      count: items.filter((m) => m.period === p.id).length,
    }));
    return { ...era, count: items.length, periods, emptyPeriods: periods.filter((p) => p.count === 0).length };
  });
}

const chinaCov = coverage(china, 'china');
const worldCov = coverage(world, 'world');

const totalSlots = [...chinaCov, ...worldCov].reduce((a, e) => a + e.periods.length, 0);
const emptySlots = [...chinaCov, ...worldCov].reduce((a, e) => a + e.emptyPeriods, 0);

const report = {
  generatedAt: new Date().toISOString(),
  totals: {
    events: chinaEvents.length + worldEvents.length,
    mapped: mapping.length,
    unmapped: misses.length,
    eras: china.length + world.length,
    slots: totalSlots,
    emptySlots,
    emptyRate: +(emptySlots / totalSlots).toFixed(3),
    oldPeriodLabels: new Set([...chinaEvents, ...worldEvents].map((e) => e.period)).size,
  },
  china: chinaCov.map((e) => ({
    key: e.key, name: e.name, range: e.range, lane: e.lane, count: e.count,
    slots: e.periods.length, empty: e.emptyPeriods,
    periods: e.periods.map((p) => ({ id: p.id, range: p.range, theme: p.theme, count: p.count, startYear: p.startYear, endYear: p.endYear })),
  })),
  world: worldCov.map((e) => ({
    key: e.key, name: e.name, range: e.range, lane: e.lane, count: e.count,
    slots: e.periods.length, empty: e.emptyPeriods,
    periods: e.periods.map((p) => ({ id: p.id, range: p.range, theme: p.theme, count: p.count, startYear: p.startYear, endYear: p.endYear })),
  })),
  misses,
  dataErrors,
};

fs.writeFileSync(path.join(__dirname, 'mapping.json'), JSON.stringify(mapping, null, 1));
fs.writeFileSync(path.join(__dirname, 'coverage-report.json'), JSON.stringify(report, null, 1));

// ── 控制台摘要 ───────────────────────────────────────────────
const t = report.totals;
console.log(`事件 ${t.events} 条 → 映射成功 ${t.mapped}，失败 ${t.unmapped}`);
console.log(`旧 period 标签 ${t.oldPeriodLabels} 个 → 收敛为 ${t.eras} 个 era / ${t.slots} 个槽位`);
console.log(`空槽 ${t.emptySlots} 个（${(t.emptyRate * 100).toFixed(1)}%）\n`);

const bar = (n) => '█'.repeat(Math.min(60, Math.ceil(n / 3))) + (n ? ` ${n}` : '');
console.log('=== 中国线 ===');
for (const e of report.china) console.log(`${e.name.padEnd(10)} ${String(e.count).padStart(4)} 条  空 ${e.empty}/${e.slots}  ${bar(e.count)}`);
console.log('\n=== 世界线 ===');
for (const e of report.world) console.log(`${(e.lane === 'region' ? '·' : '') + e.name.padEnd(11)} ${String(e.count).padStart(4)} 条  空 ${e.empty}/${e.slots}  ${bar(e.count)}`);

if (misses.length) {
  console.log('\n=== 未能归属 ===');
  misses.slice(0, 20).forEach((m) => console.log(`  ${m.year}  ${m.title.slice(0, 30)}  (${m.oldPeriod})`));
}
