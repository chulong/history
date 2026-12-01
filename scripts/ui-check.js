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
const fs = require('fs');

let automator;
try {
  automator = require('miniprogram-automator');
} catch (err) {
  console.error('缺少 miniprogram-automator，先装：npm i miniprogram-automator --no-save');
  process.exit(2);
}

const appJson = require(path.join(__dirname, '..', 'miniprogram', 'app.json'));
const WS = process.env.WS_ENDPOINT || 'ws://127.0.0.1:9420';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 纸面基色，用于合成半透明背景
const PAPER = { r: 247, g: 243, b: 234 };

// 自身背景透明、但实际压在父级有色块上的元素。
// 不登记的话会按纸面算，产生假告警。
const INHERITED_BG = {
  '.line-option-meta': 'rgb(158, 59, 46)',   // 选中态压在朱砂上
  '.line-option-title': 'rgb(158, 59, 46)'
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
    '.strip__year', '.strip__tick-label',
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

  // 时间条：滑动要改年份，且两端要能到底
  // （两端可达性是真出过 bug 的：游标在中线时首尾各有半屏转不到，
  //   当时 1033 年以后全选不中，所以这条断言必须留着）
  await mp.reLaunch('/pages/matrix/matrix');
  await sleep(2800);
  let page = await mp.currentPage();
  const stripView = await page.$('.strip__view');
  const stripAxis = await page.$('.strip__axis');
  if (!stripView || !stripAxis) {
    results.push(['时间条', false, '未找到时间条']);
  } else {
    const vw = (await stripView.size()).width;
    const aw = (await stripAxis.size()).width;
    const pad = (await page.data()).stripPad || 0;
    const maxScroll = aw + 2 * pad - vw;

    await stripView.trigger('scroll', { scrollLeft: 0, scrollTop: 0 });
    await sleep(350);
    const head = (await page.data()).focusYearLabel;

    await stripView.trigger('scroll', { scrollLeft: maxScroll, scrollTop: 0 });
    await sleep(350);
    const tail = (await page.data()).focusYearLabel;

    const headOk = /500000/.test(head);
    const tailOk = /2025/.test(tail);
    results.push([
      '时间条两端可达',
      headOk && tailOk,
      headOk && tailOk ? `${head} ~ ${tail}` : `头=${head} 尾=${tail}`
    ]);

    // 分辨率：轴要明显宽于屏，否则又退回「挤在一屏里」的手感
    results.push([
      '时间条有滑动余地',
      aw >= vw * 3,
      `轴 ${aw.toFixed(0)}px / 屏 ${vw.toFixed(0)}px = ${(aw / vw).toFixed(1)} 屏`
    ]);

    // 气泡不得压住年代文字：
    // 截图里发现整屏只看得见一个年代，原因是当前年份气泡和刻度
    // 文字只差 10rpx，横向把旁边的年代全遮了。纯数值用例查不出来。
    const bubble = await page.$('.strip__year');
    const anyLabel = await page.$('.strip__tick-label');
    if (bubble && anyLabel) {
      const bo = await bubble.offset();
      const bs = await bubble.size();
      const lo = await anyLabel.offset();
      const ls = await anyLabel.size();
      const clear = bo.top >= lo.top + ls.height;
      results.push([
        '年份气泡不遮年代',
        clear,
        clear ? `文字底 ${(lo.top + ls.height).toFixed(0)} < 气泡顶 ${bo.top.toFixed(0)}` : '气泡和年代文字同行'
      ]);
    }

    // 每屏至少看得见一个年代：
    // 轴宽 4240px、一屏 340px，相邻刻度间隔超过一屏就会出现「滑半天没年份」。
    // 旧的 20 条最大间隔 1025px，差不多三屏空白。
    const gapLabels = [];
    for (const l of await page.$$('.strip__tick-label')) {
      const t = ((await l.text()) || '').trim();
      if (!t) continue;
      gapLabels.push((await l.offset()).left);
    }
    gapLabels.sort((a, b) => a - b);
    let maxGap = 0;
    for (let i = 1; i < gapLabels.length; i += 1) {
      maxGap = Math.max(maxGap, gapLabels[i] - gapLabels[i - 1]);
    }
    results.push([
      '每屏至少一个年代',
      maxGap <= 340,
      `最大间隔 ${maxGap.toFixed(0)}px（屏宽 340px）`
    ]);

    // 年代文字不得重叠（图 1 里用户看到的就是这个）
    const tickLabels = await page.$$('.strip__tick-label');
    const tickBoxes = [];
    for (const l of tickLabels) {
      const o = await l.offset();
      const z = await l.size();
      tickBoxes.push({ t: ((await l.text()) || '').trim(), L: o.left, R: o.left + z.width });
    }
    tickBoxes.sort((a, b) => a.L - b.L);
    const clashes = [];
    for (let i = 1; i < tickBoxes.length; i += 1) {
      if (tickBoxes[i].L < tickBoxes[i - 1].R) {
        clashes.push(`${tickBoxes[i - 1].t}/${tickBoxes[i].t}`);
      }
    }
    results.push([
      '年代文字无重叠',
      clashes.length === 0,
      clashes.length ? clashes.join(' ') : `${tickBoxes.length} 条全部错开`
    ]);

    // 松手不得把用户甲到别的年份（事件最大空档 1400 年，原来最多甲出 700 年）
    await stripView.trigger('scroll', { scrollLeft: 2600, scrollTop: 0 });
    await sleep(320);
    const beforeRelease = (await page.data()).focusYearLabel;
    await stripView.trigger('touchend', {});
    await sleep(900);
    const afterRelease = (await page.data()).focusYearLabel;
    results.push([
      '松手不跳年份',
      beforeRelease === afterRelease,
      beforeRelease === afterRelease ? `停在 ${afterRelease}` : `${beforeRelease} -> ${afterRelease}`
    ]);

    // 游标必须明显粗于刻度线，否则混在刻度里认不出是「当前位置」；
    // 且竖线要接住年份气泡，中间留空白就会被读成「两个游标」。
    const cursorEl = await page.$('.strip__cursor');
    const dotEl = await page.$('.strip__cursor-line');
    const tickLines = await page.$$('.strip__tick-line');
    const yearBubble = await page.$('.strip__year');
    if (cursorEl && dotEl && tickLines.length > 1 && yearBubble) {
      const cz = await cursorEl.size();
      const co = await cursorEl.offset();
      const dz = await dotEl.size();
      const tz = await tickLines[1].size();
      const yo = await yearBubble.offset();
      const thicker = cz.width >= tz.width * 1.5;
      const dotCap = dz.width >= cz.width * 1.8;
      const joined = yo.top - (co.top + cz.height) <= 2;
      results.push([
        '游标看得出是游标',
        thicker && dotCap && joined,
        `刻度${tz.width.toFixed(0)}px / 竖线${cz.width.toFixed(0)}px / 圆点${dz.width.toFixed(0)}px，`
        + `与气泡间隙${(yo.top - (co.top + cz.height)).toFixed(0)}px`
        + `${thicker ? '' : '（竖线不够粗）'}${dotCap ? '' : '（圆点不够大）'}${joined ? '' : '（气泡脱离）'}`
      ]);
    }

    // 松手不再自动跳页后，卡片上必须有进详情的入口
    const enterHint = await page.$('.focus-enter__hint');
    results.push(['焦点卡有进入入口', !!enterHint, enterHint ? '读这一条' : '缺失']);

    // 气泡年份和卡片必须指同一年。
    // 曾经 onPageScroll 只改年份不改卡片，点「公元前后」屏上是
    // 「前207年」配「王莽建新朝（公元9年）」，差 216 年。
    // 这类错位纯看截图容易漏，必须每次跑。
    const shortcuts = await page.$$('.time-shortcut');
    const yearOf = (s) => {
      const m = String(s || '').match(/(\d[\d,]*)/);
      if (!m) return null;
      const n = Number(m[1].replace(/,/g, ''));
      return /前/.test(String(s)) ? -n : n;
    };
    let worstGap = 0;
    let worstDesc = '';
    for (let i = 0; i < shortcuts.length; i += 1) {
      const label = ((await shortcuts[i].text()) || '').trim();
      await shortcuts[i].tap();
      await sleep(1200);
      const d = await page.data();
      const bubbleYear = yearOf(d.focusYearLabel);
      const cardYear = Number(d.focusEventSortYear);
      const cardShown = Number.isFinite(cardYear)
        ? cardYear
        : yearOf((d.focusEventYearLabel) || '');
      if (bubbleYear === null || cardShown === null || !Number.isFinite(cardShown)) continue;
      const gap = Math.abs(bubbleYear - cardShown);
      if (gap > worstGap) {
        worstGap = gap;
        worstDesc = `${label}: 气泡 ${d.focusYearLabel} vs 卡片 ${cardShown}`;
      }
    }
    // 容差不能是 0：不少事件写的是区间（「约公元前3300—前2300年」），
    // 气泡显示区间起点 3300，sortYear 存的是中点 2800，
    // 差 500 年是数据形状导致的正常现象，不是错位。
    // 真正要拦的是 onPageScroll 那类「气泡跟着滚动走、卡片原地不动」的跨朝代偏差
    // （当时实测前207 vs 公元9，差 216 年；1900 vs 383，差 1517 年）。
    const TOLERANCE = 600;
    results.push([
      '年份气泡与卡片同年',
      worstGap <= TOLERANCE,
      worstGap <= TOLERANCE
        ? `4 个快捷年代对得上（最大偏差 ${worstGap} 年，在区间事件容差内）`
        : `最大偏差 ${worstGap} 年（${worstDesc}）`
    ]);
  }

  // 课本目录必须有入口：曾经 240 课根本进不去（全库零处跳转）
  const tabTexts = (appJson.tabBar && appJson.tabBar.list || []).map((t) => t.text);
  results.push([
    '课本目录在 tabBar',
    tabTexts.includes('课本'),
    tabTexts.join(' | ')
  ]);

  await mp.reLaunch('/pages/catalog/catalog');
  await sleep(3000);
  page = await mp.currentPage();
  const bookTabs = await page.$$('.book-tab');
  const bookCount = await page.$('.book-intro__count');
  results.push([
    '课本目录能渲染',
    bookTabs.length > 0,
    `${bookTabs.length} 册，${bookCount ? ((await bookCount.text()) || '').trim() : '?'}`
  ]);

  // 首页「接着读」：新用户和有进度用户文案要不同，
  // 否则一上来就说「接着读」很莫名其妙。
  await mp.evaluate(() => {
    wx.removeStorageSync('historyLessonCompletions');
    wx.removeStorageSync('historyLessonCompletedAt');
  });
  await mp.reLaunch('/pages/home/home');
  await sleep(2600);
  page = await mp.currentPage();
  const freshLabel = await page.$('.resume-card__label');
  const freshText = freshLabel ? ((await freshLabel.text()) || '').trim() : '';
  const freshProgress = await page.$('.resume-card__progress');
  results.push([
    '新用户文案不说「接着读」',
    freshText === '从这里开始' && !freshProgress,
    `标签「${freshText}」，进度行${freshProgress ? '显示（不应该）' : '隐藏'}`
  ]);

  await mp.evaluate(() => {
    wx.setStorageSync('historyLessonCompletions', ['book-07-l01', 'book-07-l02', 'book-07-l03']);
    const now = Date.now();
    const DAY = 86400000;
    wx.setStorageSync('historyLessonCompletedAt', {
      'book-07-l01': now - 9 * DAY,
      'book-07-l02': now - 5 * DAY,
      'book-07-l03': now - 4 * DAY
    });
  });
  await mp.reLaunch('/pages/home/home');
  await sleep(2600);
  page = await mp.currentPage();
  const resumeLabel = await page.$('.resume-card__label');
  const resumeText = resumeLabel ? ((await resumeLabel.text()) || '').trim() : '';
  const reviewRows = await page.$$('.review-row');
  results.push([
    '首页接着读与重温',
    resumeText === '接着读' && reviewRows.length > 0,
    `标签「${resumeText}」，重温 ${reviewRows.length} 条`
  ]);

  // 卡片内边距：.card 基类没有 padding，新卡片忘了补就会贴边。
  // 这个肘子肘过一次（每日一问/接着读只有 4px），靠眼看容易漏。
  const padPairs = [
    ['每日一问', '.daily-card', '.daily-card__question'],
    ['接着读', '.resume-card', '.resume-card__title'],
    ['重温行', '.review-row', '.review-row__title']
  ];
  const tooTight = [];
  for (const [name, cardSel, textSel] of padPairs) {
    const card = await page.$(cardSel);
    const text = await page.$(textSel);
    if (!card || !text) continue;
    const co = await card.offset();
    const to = await text.offset();
    const left = to.left - co.left;
    if (left < 13) tooTight.push(`${name} ${left.toFixed(0)}px`);
  }
  results.push([
    '卡片文字不贴边',
    tooTight.length === 0,
    tooTight.length ? tooTight.join('，') : '左内边距均 ≥ 13px'
  ]);

  // .card 兜底 padding 必须真的生效：
  // 光看现有卡片证明不了，因为它们都有自己的 padding 把兜底值盖掉了。
  // 这里直接从 app.wxss 里读，确认规则还在——否则下次有人删了它，
  // 新加的裸 .card 会静悄悄变成 0 内边距，而现有用例全部照过。
  const appWxss = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'app.wxss'), 'utf8');
  const cardRule = appWxss.match(/\.card\s*\{[^}]*\}/);
  const hasBasePad = !!(cardRule && /padding\s*:/.test(cardRule[0]));
  results.push([
    '.card 有兜底内边距',
    hasBasePad,
    hasBasePad ? (cardRule[0].match(/padding\s*:\s*([^;]+)/)[1].trim()) : 'app.wxss 的 .card 没有 padding'
  ]);

  // 探索行：大卡收成一行后，四个分类入口一个都不能少，
  // 而且标签得点得着（收行时被压到 27px，调到 35px）。
  const exploreItems = await page.$$('.explore-links__item');
  let minTap = 99;
  for (const it of exploreItems) {
    const s = await it.size();
    if (s.height < minTap) minTap = s.height;
  }
  results.push([
    '探索入口没丢且点得着',
    exploreItems.length === 4 && minTap >= 34,
    `${exploreItems.length} 个分类，最小点击高 ${minTap.toFixed(0)}px`
  ]);

  // 每日一问：卡要有，而且点进去必须落在当天那一条上
  // （深链接写错也能打开页面，只是停在默认第一条，光看「能打开」会漏）
  const dailyCard = await page.$('.daily-card');
  const dailyData = (await page.data()).dailyPick;
  if (!dailyCard || !dailyData) {
    results.push(['每日一问', false, '卡片或数据缺失']);
  } else {
    await dailyCard.tap();
    await sleep(2800);
    page = await mp.currentPage();
    const opened = (await page.data()).selectedTopic;
    const openedId = opened && opened.id;
    results.push([
      '每日一问能定位',
      page.path === 'pages/topics/topics' && openedId === dailyData.id,
      `${dailyData.kind} · ${openedId === dailyData.id ? '定位正确' : `期望 ${dailyData.id} 实际 ${openedId}`}`
    ]);
  }

  // 详情页收藏/分享：view 和 button 并排，button 自带 UA 宽度会把格式撞乱
  await mp.reLaunch('/pages/matrix/matrix');
  await sleep(2600);
  page = await mp.currentPage();
  const firstEvent = await page.$('.chronology-event');
  if (firstEvent) {
    await firstEvent.tap();
    await sleep(2600);
    page = await mp.currentPage();
    const actionRow = await page.$('.detail-cover__actions');
    if (actionRow) {
      const kids = await page.$$('.detail-cover__actions > view, .detail-cover__actions > button');
      const sizes = [];
      for (const k of kids) {
        const z = await k.size();
        const o = await k.offset();
        sizes.push({ t: ((await k.text()) || '').trim(), w: z.width, h: z.height, top: o.top });
      }
      const ws = sizes.map((s) => s.w);
      const hs = sizes.map((s) => s.top);
      const wGap = Math.max(...ws) - Math.min(...ws);
      const hGap = Math.max(...hs) - Math.min(...hs);
      results.push([
        '详情页收藏/分享对齐',
        wGap <= 8 && hGap <= 2,
        sizes.map((s) => `${s.t}=${s.w.toFixed(0)}px`).join(' ') + `（宽差 ${wGap.toFixed(0)} 高差 ${hGap.toFixed(0)}）`
      ]);
    }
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
