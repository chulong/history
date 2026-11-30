/**
 * 一键重建全部产物。顺序有依赖，不要调换。
 *   node content-model/build-all.js
 */
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const steps = [
  ['build-layered.js', '分层编译 240 课'],
  ['build-timeline.js', '时间轴 1148 条接入分层'],
  ['build-runtime.js', '生成小程序运行时索引'],
  ['build-quotes.js', '校验史料原文并生成索引'],
  ['build-report-md.js', '生成分层报告'],
  ['render-sample.js', '渲染两种读法样张'],
];

for (const [script, label] of steps) {
  process.stdout.write(`\n▶ ${label}  (${script})\n`);
  execFileSync(process.execPath, [path.join(__dirname, script)], { stdio: 'inherit', cwd: path.join(__dirname, '..') });
}
console.log('\n✓ 全部完成');
