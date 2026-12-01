#!/usr/bin/env node
/**
 * UI 自检：连微信开发者工具的自动化端口，在真实渲染层里跑检查。
 *
 * 为什么要有这个：
 * 改样式很容易出「浅色字压在浅色底上」这种肉眼在模拟器里也容易放过的问题。
 * 这个脚本直接读「计算后样式」算对比度，并回归几个关键交互，
 * 比人工点一遍可靠，也能在改完主题后一条命令跑完。
 *
 * 用法：
 *   1) 先开自动化端口（IDE 需已打开本项目）：
 *      /Applications/wechatwebdevtools.app/Contents/MacOS/cli auto --project "$PWD" --auto-port 9420
 *   2) node scripts/ui-check.js
 *
 * 退出码非 0 表示有问题，可接进 CI 或发版前检查。
 */

const path = require('path');

let automator;
try {
  automator = require('miniprogram-automator');
} catch (err) {
  console.error('缺少 miniprogram-automator，先装：npm i miniprogram-automator --no-save');
  process.exit(2);
}

const WS = process.env.WS_ENDPOINT || 'ws://127.0.0.1:9420';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 纸面基色，用于合成半透明背景
const PAPER = { r: 247, g: 243, b: 234 };

// 自身背景透明、但实际压在父级有色块上的元素。
// 不登记的话会按纸面算，产生假告警。
const INHERITED_BG = {
  '.line-option-meta': 'rgb(158, 59, 46)',   // 选中态压在朱砂上
  '.line-option-title': 'rgb(158, 59, 46)',
  '.focus-goto__arrow': 'rgb(158, 59, 46)'   // 箭头在朱砂按钮里
};

const parseColor = (c) => {
  const m = (String(c).match(/[\d.]+/g) || []).map(Number);
  return m.length >= 3 ? { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 } : null;
};
const luminance = ({ r, g, b }) => {
  const s = [r, g, b].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
};
const composite = (fg, bg) => ({
  r: fg.r * fg.a + bg.r * (1 - fg.a),
  g: fg.g * fg.a + bg.g * (1 - fg.a),
  b: fg.b * fg.a + bg.b * (1 - fg.a)
});
const contrast = (f, b) => {
  const l1 = luminance(f);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};

// 每页要检查的元素。只列「承载文字」的类，装饰性空元素不列（会误报）。
const PAGES = [
  ['/pages/home/home', [
    '.page-title', '.page-subtitle', '.eyebrow', '.section-title', '.section-note',
    '.event-title', '.event-summary', '.event-date', '.hero-title', '.hero-copy',
    '.hero-action', '.segment', '.matrix-desc', '.history-search-entry__label',
    '.topic-home-card__title', '.topic-home-card__shortcut'
  ]],
  ['/pages/catalog/catalog', [
    '.page-title', '.page-subtitle', '.catalog-stat', '.catalog-level',
    '.book-intro__title', '.book-intro__source', '.lesson-card__title',
    '.lesson-card__page', '.lesson-card__number', '.catalog-footer', '.unit-chip'
  ]],
  ['/pages/search/search', [
    '.page-title', '.page-subtitle', '.search-result__type', '.search-result__title',
    '.search-result__meta', '.search-result__summary', '.search-result__action'
  ]],
  ['/pages/matrix/matrix', [
    '.page-title', '.page-subtitle', '.line-option-meta', '.era-title',
    '.focus-goto', '.focus-goto__arrow',
    '.event-title', '.event-summary', '.category-chip',
    '.civilization-node__title', '.civilization-node__date'
  ]],
  ['/pages/profile/profile', [
    '.page-title', '.page-subtitle', '.progress-meta', '.progress-book__name',
    '.progress-book__count', '.progress-next__label', '.progress-next__title',
    '.progress-next__meta', '.review-intro', '.review-item__days',
    '.review-item__title', '.review-item__meta',
    '.matrix-card--feedback .matrix-title', '.matrix-card--feedback .matrix-desc'
  ]],
  ['/pages/topics/topics', ['.page-title', '.page-subtitle']],
  ['/packages/book03/pages/lesson/lesson?id=book-03-l19', [
    '.lh__title', '.lh__page', '.lh__crumb', '.lh__fact', '.modesw__opt',
    '.modesw__desc', '.sec__title', '.sec__count', '.q__text', '.q__book',
    '.q__origin', '.q__gloss-text', '.q__note-text', '.keys__text', '.keys__no',
    '.blk__title', '.blk__body', '.check__q', '.check__done', '.dock__btn',
    '.pager__name', '.pager__dir'
  ]]
];

async function checkContrast(mp) {
  let checked = 0;
  const problems = [];

  for (const [url, selectors] of PAGES) {
    await mp.reLaunch(url);
    await sleep(2200);
    const page = await mp.currentPage();

    for (const sel of selectors) {
      let el = null;
      try { el = await page.$(sel); } catch (e) { /* 页面结构可能随状态变化 */ }
      if (!el) continue;

      let fgRaw, bgRaw, fsRaw, fwRaw, text;
      try {
        fgRaw = await el.style('color');
        bgRaw = await el.style('background-color');
        fsRaw = await el.style('font-size');
        fwRaw = await el.style('font-weight');
        text = ((await el.text()) || '').trim();
      } catch (e) { continue; }

      const fg = parseColor(fgRaw);
      if (!fg || !text) continue;
      checked++;

      // 元素自身背景透明时要往上找祖先，否则会把「反白字压在朱砂底上」
      // 误判成「反白字压在纸面上」。沿 DOM 找不现实，这里用约定：
      // 选择器里显式带 ancestorBg 的走指定底色。
      let bg = parseColor(bgRaw);
      if (!bg || bg.a === 0) {
        const inherited = INHERITED_BG[sel];
        bg = inherited ? parseColor(inherited) : PAPER;
      } else {
        bg = composite(bg, PAPER);
      }

      const fs = parseFloat(fsRaw) || 14;
      const bold = parseInt(fwRaw, 10) >= 700;
      // WCAG AA：大字(≥24px，或≥18.66px且粗体)3.0，其余 4.5
      const need = fs >= 24 || (fs >= 18.66 && bold) ? 3 : 4.5;
      const ratio = contrast(fg, bg);

      if (ratio < need) {
        problems.push(
          `${url.split('/').pop().split('?')[0]}  ${sel}  "${text.slice(0, 14)}"  ` +
          `${fgRaw} on ${bgRaw} = ${ratio.toFixed(2)} (需 ${need}) @${fs}px`
        );
      }
    }
  }
  return { checked, problems };
}

// 关键交互回归：这些都出过真实 bug，值得每次跑
async function checkInteractions(mp) {
  const results = [];

  // 时间尺：游标必须跟手，且与滑块换算一致
  await mp.reLaunch('/pages/matrix/matrix');
  await sleep(2500);
  let page = await mp.currentPage();
  const slider = await page.$('.chronology-slider');
  if (!slider) {
    results.push(['时间尺', false, '未找到滑块']);
  } else {
    let ok = true;
    let detail = '';
    for (const v of [100, 450, 800, 980]) {
      await slider.trigger('changing', { value: v });
      await sleep(400);
      const d = await page.data();
      const expect = (v / 1000) * 100;
      if (Math.abs(d.focusPercent - expect) > 0.6) {
        ok = false;
        detail = `slider=${v} focusPercent=${d.focusPercent} 期望 ${expect}`;
        break;
      }
    }
    results.push(['时间尺游标跟手', ok, detail]);
  }

  // 学段选择必须持久化
  await mp.callWxMethod('removeStorageSync', 'historyStage').catch(() => {});
  await mp.reLaunch('/pages/catalog/catalog');
  await sleep(2200);
  page = await mp.currentPage();
  const levels = await page.$$('.catalog-level');
  if (levels.length < 3) {
    results.push(['学段持久化', false, '未找到学段选项']);
  } else {
    await levels[2].tap();
    await sleep(1000);
    await mp.reLaunch('/pages/home/home');
    await sleep(900);
    await mp.reLaunch('/pages/catalog/catalog');
    await sleep(2200);
    page = await mp.currentPage();
    const d = await page.data();
    results.push(['学段持久化', d.level === '高中', `重进后 level=${d.level}`]);
  }

  // 「学完了」状态必须与存储一致（曾经写反）
  await mp.callWxMethod('setStorageSync', 'historyLessonCompletions', []);
  await mp.callWxMethod('setStorageSync', 'historyLessonCompletedAt', {});
  await mp.reLaunch('/packages/book07/pages/lesson/lesson?id=book-07-l05');
  await sleep(2600);
  page = await mp.currentPage();
  const doneBtn = await page.$('.check__done');
  if (!doneBtn) {
    results.push(['学完标记', false, '未找到按钮']);
  } else {
    await doneBtn.tap();
    await sleep(1000);
    const d = await page.data();
    const ids = await mp.callWxMethod('getStorageSync', 'historyLessonCompletions');
    const at = await mp.callWxMethod('getStorageSync', 'historyLessonCompletedAt');
    const ok = d.isCompleted === true && ids.includes('book-07-l05') && !!at['book-07-l05'];
    results.push(['学完标记状态一致', ok, `isCompleted=${d.isCompleted} 存储=${ids.length} 条`]);
    await doneBtn.tap();
    await sleep(800);
  }

  // 搜索必须能搜到教材课次，且路径可跳转
  await mp.reLaunch('/pages/search/search');
  await sleep(2000);
  page = await mp.currentPage();
  const input = await page.$('input');
  if (input) {
    await input.trigger('input', { value: '鸦片战争' });
    await sleep(1100);
    const d = await page.data();
    const lessons = (d.results || []).filter((r) => r.type === 'lesson');
    const pathOk = lessons.length > 0 &&
      /^\/packages\/book\d\d\/pages\/lesson\/lesson\?/.test(lessons[0].path);
    results.push(['搜索含教材课次', lessons.length > 0 && pathOk, `命中 ${lessons.length} 条`]);
  }

  return results;
}

(async () => {
  let mp;
  try {
    mp = await automator.connect({ wsEndpoint: WS });
  } catch (err) {
    console.error(`连不上 ${WS}。先开自动化端口：`);
    console.error('  /Applications/wechatwebdevtools.app/Contents/MacOS/cli auto --project "$PWD" --auto-port 9420');
    process.exit(2);
  }

  console.log('— 对比度检查（WCAG AA）—');
  const { checked, problems } = await checkContrast(mp);
  if (problems.length) {
    problems.forEach((p) => console.log('  ⚠ ' + p));
  }
  console.log(`  检查 ${checked} 个文字元素，问题 ${problems.length} 处`);

  console.log('\n— 关键交互回归 —');
  const inter = await checkInteractions(mp);
  inter.forEach(([name, ok, detail]) => {
    console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? '  (' + detail + ')' : ''}`);
  });

  await mp.disconnect();

  const failed = problems.length + inter.filter(([, ok]) => !ok).length;
  console.log(`\n${failed ? '✗ 有 ' + failed + ' 项需要处理' : '✓ 全部通过'}`);
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error('ERR', err.message);
  process.exit(2);
});
