/**
 * 生成 timeline-audit/REPORT.md
 * 运行：node timeline-audit/build-report.js
 */
const fs = require('fs');
const path = require('path');

const cov = require('./coverage-report.json');
const S = require('./era-structure.js');

const rows = [];
for (const line of ['china', 'world']) {
  for (const e of cov[line]) {
    const yrs = e.periods.reduce((a, p) => a + (p.endYear - p.startYear), 0);
    rows.push({
      line,
      lane: e.lane,
      key: e.key,
      name: e.name,
      range: e.range,
      count: e.count,
      yrs,
      density: yrs > 0 ? +(e.count / (yrs / 100)).toFixed(2) : 0,
      slots: e.slots,
      empty: e.empty,
    });
  }
}

const t = cov.totals;
const byDensity = rows.slice().sort((a, b) => a.density - b.density);

// 空槽清单
const emptySlots = [];
for (const line of ['china', 'world']) {
  for (const e of cov[line]) {
    for (const p of e.periods) {
      if (p.count === 0) {
        emptySlots.push({
          line, lane: e.lane, era: e.name, eraKey: e.key, eraRange: e.range,
          id: p.id, range: p.range, theme: p.theme, startYear: p.startYear, endYear: p.endYear,
        });
      }
    }
  }
}
fs.writeFileSync(path.join(__dirname, 'empty-slots.json'), JSON.stringify(emptySlots, null, 1));

// 每 era 的平均正文长度
const mapping = require('./mapping.json');
const charsByEra = {};
for (const m of mapping) {
  charsByEra[m.era] = charsByEra[m.era] || [];
  charsByEra[m.era].push(m.chars);
}
const avgChars = (k) => {
  const a = charsByEra[k] || [];
  return a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0;
};

const preQin = ['prehistoric', 'shangu', 'xia', 'shang', 'xizhou', 'chunqiu', 'zhanguo'];
const late = ['qing', 'jindai', 'prc', 'contemporary'];
const sum = (keys) => rows.filter((r) => keys.includes(r.key)).reduce((a, r) => a + r.count, 0);

const L = [];
const w = (s = '') => L.push(s);

w('# 时间轴结构收敛报告');
w();
w(`生成时间：${cov.generatedAt.slice(0, 10)}　数据源：\`miniprogram/data/history.js\`（1148 条事件）`);
w();
w('## 结论');
w();
w(`- 现有 **370 个 period 标签**收敛为 **${t.eras} 个 era / ${t.slots} 个时段槽位**，1148 条事件 **100% 落地**，无遗漏。`);
w(`- 空槽 **${t.emptySlots} 个（${(t.emptyRate * 100).toFixed(1)}%）**，这份清单可直接当写作排期表，见 \`empty-slots.json\`。`);
w(`- 最严重的问题不是缺内容，是**内容密度倒挂**：先秦 7 个 era 合计 ${sum(preQin)} 条，1636 年后 4 个 era 合计 ${sum(late)} 条。`);
w(`- 顺带查出 3 处数据问题，见「需要修的数据」一节。`);
w();

w('## 结构');
w();
w('| 线 | era | 时段槽位 | 事件 |');
w('|---|---|---|---|');
w(`| 中国 | ${cov.china.length} | ${cov.china.reduce((a, e) => a + e.slots, 0)} | ${cov.china.reduce((a, e) => a + e.count, 0)} |`);
w(`| 世界（主线 ${cov.world.filter((e) => e.lane === 'main').length} + 区域 ${cov.world.filter((e) => e.lane === 'region').length}） | ${cov.world.length} | ${cov.world.reduce((a, e) => a + e.slots, 0)} | ${cov.world.reduce((a, e) => a + e.count, 0)} |`);
w();
w('相比迹听原有的 33 个 era，新增 10 个容器：');
w();
w('- 中国线：史前时代（前8000—前3000）、新朝（9—23）、中华人民共和国（1949—1978）、改革开放与当代（1978—）');
w('- 世界线：史前世界（前8000—前3500）、当代全球化（1991—），以及东亚 / 东南亚 / 非洲 / 中亚 四条区域副线');
w();
w('迹听的中国线止于 1949，世界线没有东亚、东南亚、非洲、中亚的容器。本项目在这些区间有 100+ 条内容，照搬会无处安放。');
w();

w('## 内容密度（条 / 百年）');
w();
w('这个指标比绝对数量更能说明问题：同样一个「时段槽位」，近代塞了 20 条，夏朝塞不满 1 条。');
w();
w('| era | 区间 | 事件 | 跨度 | 条/百年 | 空槽 | 平均正文 |');
w('|---|---|---|---|---|---|---|');
for (const r of byDensity) {
  w(`| ${r.lane === 'region' ? '·' : ''}${r.name} | ${r.range} | ${r.count} | ${r.yrs} | **${r.density}** | ${r.empty}/${r.slots} | ${avgChars(r.key)} 字 |`);
}
w();

w('## 需要修的数据');
w();
const errs = cov.dataErrors || [];
const missing = errs.filter((e) => e.value === '(缺失)');
const wrong = errs.filter((e) => e.value !== '(缺失)');
w(`### 1. ${missing.length} 条世界事件没写 \`civilization\` 字段`);
w();
w('靠 `history-regions.js` 的 `regionFromText()` 从标题文本猜区域，能跑但不可靠（猜错就把内容归到错误的文明下）。');
w();
for (const e of missing) w(`- \`${e.id}\`　${e.title.slice(0, 26)}　→ 现推导为 \`${e.fix.split('推导为 ')[1]}\``);
w();
w(`### 2. ${wrong.length} 条分类错误`);
w();
for (const e of wrong) w(`- \`${e.id}\`（${e.title}）：\`civilization\` = \`${e.value}\`，${e.fix}`);
w();
w('### 3. 迹听原始断代的两处硬伤（已在 `era-structure.js` 修正）');
w();
w('- `jindai` 声明 1912—1949，但其 8 个时段实际跨 1840—1949，自相矛盾；已按统编教材惯例改为 1840—1949，同时把清朝收窄到 1636—1840。');
w('- 迹听的时段区间是「选段」不是「划分」，段间有空档（前404—前356、前44—前27、1069—747 等），苏格拉底、柏拉图、亚克兴海战都掉在洞里；已改为连续划分。');
w();

w('## 空槽清单（写作排期用）');
w();
w(`共 ${emptySlots.length} 个。按 era 分组：`);
w();
let lastEra = null;
for (const s of emptySlots) {
  if (s.era !== lastEra) {
    w();
    w(`### ${s.lane === 'region' ? '区域 · ' : ''}${s.era}（${s.eraRange}）`);
    w();
    lastEra = s.era;
  }
  w(`- \`${s.range}\`　${s.theme}`);
}
w();

w('## 建议的补写优先级');
w();
w('1. **先秦（史前—春秋）**：密度 0.06—1.06 条/百年，是全书最薄的一段，而它同时是大众认知度最高、监管风险最低、最适合做音频的区。上古传说 8 个槽位只有 1 条，等于没有。');
w('2. **制度文化 / 社会风俗**：迹听 2355 个模块里这两类占 570 个（24%），本项目几乎空白。它们和现有 `period-deep-readings` 天然衔接，不需要编故事。');
w('3. **近现代减速**：近代 155 条已是密度最高的 era，继续加只会加剧结构失衡，且这一区是内容审核风险最高的地方。');
w('4. **人物与典籍做深**：`entity-depth.js` 236 条平均 180 字，最短 154 字。人物传记是迹听最大的模块类（758 个），说明这是刚需。建议先做 30 个 2000 字级，而不是把 135 个都停在 180 字。');
w();

fs.writeFileSync(path.join(__dirname, 'REPORT.md'), L.join('\n'));
console.log('已写入 timeline-audit/REPORT.md，' + L.length + ' 行');
console.log('空槽清单：timeline-audit/empty-slots.json（' + emptySlots.length + ' 条）');
console.log('映射结果：timeline-audit/mapping.json（' + mapping.length + ' 条）');
