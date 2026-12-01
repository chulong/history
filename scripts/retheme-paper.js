/**
 * 【一次性迁移脚本，已执行完毕，正常情况不要再跑】
 * 现在所有样式已经是令牌（全库裸色号只剩 app.wxss 里的 17 条令牌定义），
 * 重跑不会出错但也没有意义。保留它是为了记录迁移是怎么做的，
 * 以及万一以后要做第二套主题时可以改映射表复用。
 *
 * 把深色主题的裸色号批量映射成纸感令牌。
 *   node scripts/retheme-paper.js [--dry]
 *
 * 不是无脑替换：先把色号转成 HSL，按「明度 + 色相」判断它在原设计里
 * 扮演什么角色（背景 / 正文 / 次要文字 / 描边 / 强调），再映射到对应令牌。
 * 深色主题的明暗关系在纸感下要反过来：原来的深背景 → 浅纸面，原来的亮文字 → 深墨色。
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const dry = process.argv.includes('--dry');

const files = [
  'miniprogram/app.wxss',
  ...fs.readdirSync(path.join(root, 'miniprogram/pages'))
    .map((d) => `miniprogram/pages/${d}/${d}.wxss`)
    .filter((p) => fs.existsSync(path.join(root, p))),
];

function toHsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return { h, s, l };
}

/** 判断色号在原深色设计里的角色，返回目标令牌。
 *
 *  顺序要紧：先按明度卡掉两端（极深=背景、极浅=正文），再论色相。
 *  否则 #edf3f5（近白正文，带一点青）会被误判成「青色强调」→ 朱砂，
 *  结果整页正文变红。这个 bug 已在单测中暴露过。
 */
function mapColor(hex) {
  const { h, s, l } = toHsl(hex);

  // --- 1. 先按明度卡两端，不论色相 ---

  // 极浅（近白）：在深色主题里就是正文/标题 → 纸感下的正文墨色
  if (l >= 0.86) return 'var(--ink)';

  // 极深：在深色主题里是页面/卡片背景 → 纸面
  if (l <= 0.16) return 'var(--paper)';

  // --- 2. 中间明度，按色相分语义 ---

  // 近中性灰：按明度划分背景/文字层级
  if (s < 0.18) {
    if (l < 0.30) return 'var(--paper-sunken)';
    if (l < 0.50) return 'var(--ink-faint)';
    return 'var(--ink-soft)';
  }

  // 金/赭（色相 28–58）：原本就是「教材/史料/页码」强调，语义直接对应
  if (h >= 28 && h < 58) {
    if (l < 0.28) return 'var(--source-wash)';
    return 'var(--source)';
  }

  // 绿（色相 80–150）：扩充/补充语义
  if (h >= 80 && h < 150) {
    if (l < 0.30) return 'var(--supplement-wash)';
    return 'var(--supplement)';
  }

  // 青/蓝绿（150–215）：原主强调色 → 朱砂；暗的当背景
  if (h >= 150 && h < 215) {
    if (l < 0.30) return 'var(--paper-sunken)';
    return 'var(--accent)';
  }

  // 蓝紫（215–290）：暗的是背景，亮的是次要文字
  if (h >= 215 && h < 290) {
    if (l < 0.30) return 'var(--paper-sunken)';
    return 'var(--ink-soft)';
  }

  // 红/紫红：朱砂系
  if (l < 0.30) return 'var(--accent-wash)';
  return 'var(--accent)';
}

module.exports = { mapColor, toHsl };

function run() {
  let totalHex = 0;
  let totalShadow = 0;
  const report = [];

  for (const rel of files) {
    const file = path.join(root, rel);
    let css = fs.readFileSync(file, 'utf8');
    const before = css;
    let hexCount = 0;

    css = css.replace(/#[0-9a-fA-F]{6}\b/g, (m) => {
      hexCount += 1;
      return mapColor(m.toLowerCase());
    });

    // 深色主题的黑色投影在纸面上会显脏，统一降透明度
    const shadowBefore = css;
    css = css.replace(/rgba\(0,\s*0,\s*0,\s*\.(\d+)\)/g, (m, d) => {
      const a = parseFloat('0.' + d);
      return `rgba(60, 50, 38, ${Math.min(a, 0.08).toFixed(2)})`;
    });
    const shadowCount = (shadowBefore.match(/rgba\(0,\s*0,\s*0,\s*\.\d+\)/g) || []).length;

    // 亮色光晕（青/金 rgba）在纸面上无意义，去掉
    css = css.replace(/box-shadow:[^;]*rgba\((?:81|111|82|208|224|214|198)[^;]*;/g, 'box-shadow: none;');

    totalHex += hexCount;
    totalShadow += shadowCount;
    report.push({ rel, hexCount, shadowCount, changed: before !== css });

    if (!dry) fs.writeFileSync(file, css);
  }

  console.log(dry ? '【试运行，未写入】' : '【已写入】');
  for (const r of report) {
    console.log(`  ${r.rel.padEnd(44)} 色号 ${String(r.hexCount).padStart(3)}  投影 ${String(r.shadowCount).padStart(2)}`);
  }
  console.log(`\n合计：色号 ${totalHex} 处，投影 ${totalShadow} 处`);
}

// 被 require 时只导出函数，不改文件（否则单测会误写全库）
if (require.main === module) run();
