const history = require('../../data/history');
const historyRegions = require('../../data/history-regions');
const periodOverviews = require('../../data/period-overviews');
const periodDeepReadings = require('../../data/period-deep-readings');
const periodEntityLinks = require('../../data/period-entity-links');
const verificationPath = require('../../data/verification-path');

const MIN_YEAR = -500000;
const HUMAN_HISTORY_START = -3500;
const PREHISTORY_SLIDER_MAX = 300;
const MAX_YEAR = 2025;
const SLIDER_MAX = 1000;
const TIMELINE_BATCH_SIZE = 40;
const ALL_EVENTS = history.eventsForLine('china').concat(history.eventsForLine('world'));

function matrixWindowForYear(year) {
  if (year < -1000) return 500;
  if (year < 500) return 250;
  if (year < 1500) return 150;
  return 125;
}

function buildCivilizationMatrix(year) {
  const windowYears = matrixWindowForYear(year);
  return historyRegions.regions.map((region) => {
    const regionEvents = ALL_EVENTS.filter((event) => historyRegions.regionsForEvent(event).includes(region.id));
    const rankedEvents = regionEvents
      .map((event) => ({ event, distance: Math.abs(eventYearNumber(event) - year) }))
      .sort((a, b) => a.distance - b.distance);
    const matches = rankedEvents
      .filter((match) => match.distance <= windowYears)
      .slice(0, 3)
      .sort((a, b) => eventYearNumber(a.event) - eventYearNumber(b.event));
    const nearest = rankedEvents[0];

    return {
      id: region.id,
      label: region.label,
      totalCount: regionEvents.length,
      independentCount: regionEvents.filter((event) => event.contentKind !== '教材知识点').length,
      textbookPointCount: regionEvents.filter((event) => event.contentKind === '教材知识点').length,
      events: matches.map((match) => ({
        id: match.event.id,
        year: match.event.year,
        title: match.event.title,
        period: match.event.period,
        gapLabel: match.distance < 1 ? '同一年份' : `相距约 ${Math.round(match.distance)} 年`
      })),
      nearestEvent: matches.length || !nearest ? null : {
        id: nearest.event.id,
        year: nearest.event.year,
        title: nearest.event.title,
        gapLabel: `约 ${Math.round(nearest.distance)} 年外`
      }
    };
  });
}

function textbookReferencesFor(events) {
  const seen = {};
  return events.flatMap((event) => verificationPath.getTextbookLinksForEvent(event.id))
    .filter((lesson) => {
      if (seen[lesson.id]) return false;
      seen[lesson.id] = true;
      return true;
    })
    .slice(0, 3);
}

function formatYear(year) {
  const roundedYear = Math.round(year);
  if (roundedYear < 0) return `公元前${Math.abs(roundedYear)}年`;
  if (roundedYear === 0) return '公元前1年';
  return `公元${roundedYear}年`;
}

// 年份气泡跟着游标走，贴到两端时要改对齐方式，否则会被轨的边界切掉。
// 阈值 14%/86% 是按最长的「公元前500000年」量出来的。
function bubbleAlign(percent) {
  if (percent <= 14) return 'start';
  if (percent >= 86) return 'end';
  return 'mid';
}

// 时间条总宽（rpx）。屏宽 750rpx，这里给 7500rpx = 10 屏。
// 刻意不把整部历史塞进一屏：塞进一屏就意味着刻度挤在一起（实测
// 1692px 时有 3 处年代文字重叠），而且 1px 跨几十年根本选不准。
// 现在屏上只显示一段，其余靠拖——尺子变长，字就不挤了。
const STRIP_WIDTH = 7500;

// 时间条刻度：按「历史读物真正会提到的年代」选，不是机械等分。
// 尺子拉长到 10 屏后有地方放字了，所以补到 20 条，让每段都有参照物。
// rank：文字挤不下时谁先让位。1 = 教材里绕不开的年代，数字越大越先被隐。
// 刻度密度要求：轴宽 4240px、一屏只看得见 340px，
// 所以任意相邻两条的间隔必须 < 340px，否则会出现「整屏没一个年代」。
// 旧的 20 条最大间隔 1025px（数十万年前→前10万），差不多三屏空白，
// 因为史前段占了轴的 30%（1272px）却只放了 3 条。补到 34 条后最大 298px。
// rank：1 = 教材绕不开，数字越大越先被隐（挤不下时只隐文字，刻度线保留）。
const STRIP_TICKS = [
  { year: -500000, label: '数十万年前', major: true, rank: 1 },
  { year: -400000, label: '前40万', major: false, rank: 6 },
  { year: -300000, label: '前30万', major: false, rank: 5 },
  { year: -200000, label: '前20万', major: false, rank: 5 },
  { year: -100000, label: '前10万', major: true, rank: 4 },
  { year: -50000, label: '前5万', major: false, rank: 5 },
  { year: -20000, label: '前2万', major: false, rank: 6 },
  { year: -10000, label: '前1万', major: true, rank: 3 },
  { year: -5000, label: '前5000', major: false, rank: 4 },
  { year: -3500, label: '前3500', major: true, rank: 1 },
  { year: -3000, label: '前3000', major: false, rank: 6 },
  { year: -2500, label: '前2500', major: false, rank: 5 },
  { year: -2070, label: '前2070', major: true, rank: 3 },
  { year: -1600, label: '前1600', major: false, rank: 5 },
  { year: -1046, label: '前1046', major: true, rank: 2 },
  { year: -770, label: '前770', major: false, rank: 3 },
  { year: -500, label: '前500', major: false, rank: 6 },
  { year: -221, label: '前221', major: true, rank: 1 },
  { year: 0, label: '公元元年', major: true, rank: 1 },
  { year: 220, label: '220', major: false, rank: 4 },
  { year: 420, label: '420', major: false, rank: 6 },
  { year: 618, label: '618', major: true, rank: 2 },
  { year: 800, label: '800', major: false, rank: 6 },
  { year: 960, label: '960', major: true, rank: 3 },
  { year: 1150, label: '1150', major: false, rank: 6 },
  { year: 1271, label: '1271', major: false, rank: 4 },
  { year: 1368, label: '1368', major: true, rank: 2 },
  { year: 1500, label: '1500', major: false, rank: 6 },
  { year: 1644, label: '1644', major: true, rank: 3 },
  { year: 1800, label: '1800', major: false, rank: 6 },
  { year: 1840, label: '1840', major: true, rank: 1 },
  { year: 1900, label: '1900', major: false, rank: 5 },
  { year: 1949, label: '1949', major: true, rank: 1 },
  // 「今」只是个收尾，和 1949 中心只差 41px 必然冲突；
  // 1949 是教材里绕不开的年代，让它赢。
  { year: 2025, label: '今', major: true, rank: 5 }
];

// 尺子是非线性的，光把尺子拉长消不掉重叠：
// 「前1万/前5000/前3500」挤在史前段的尾巴，「1912/1949/今」挤在最右。
// 做法：刻度线全部保留（密集本身就是信息），只按优先级帮文字让位：
// 证明装不下的标签隐掉，避免字叠字。
function buildStripTicks(axisWidthPx) {
  const axis = axisWidthPx || 3400;
  const GAP = 14;        // 标签间最小安全间距
  // 20rpx 字号实测：汉字约 10px，数字约 6.7px。
  // 统一按 10px/字会把「1949」这种纯数字标签高估 13px，白白挤掉位置。
  const widthOf = (s) => {
    let w = 0;
    for (const ch of s) w += /[0-9]/.test(ch) ? 6.7 : 10;
    return w;
  };

  const withPos = STRIP_TICKS.map((t, i) => ({
    ...t,
    i,
    x: (sliderValueForYear(t.year) / SLIDER_MAX) * axis
  }));

  // 按 rank 占位：1840/1949/前221 这些教材里绕不开的年代优先保留
  const order = withPos.slice().sort((a, b) => (a.rank - b.rank) || (a.i - b.i));
  const boxes = [];
  const shown = new Set();
  for (const t of order) {
    const w = widthOf(t.label);
    const L = t.x - w / 2;
    const R = t.x + w / 2;
    if (boxes.some((q) => L < q.R + GAP && R > q.L - GAP)) continue;
    boxes.push({ L, R });
    shown.add(t.i);
  }

  return withPos.map((t) => ({
    label: shown.has(t.i) ? t.label : '',
    major: t.major,
    pos: (sliderValueForYear(t.year) / SLIDER_MAX) * 100
  }));
}

function sliderValueForYear(year) {
  if (year <= HUMAN_HISTORY_START) {
    return Math.round(((year - MIN_YEAR) / (HUMAN_HISTORY_START - MIN_YEAR)) * PREHISTORY_SLIDER_MAX);
  }
  return Math.round(PREHISTORY_SLIDER_MAX + ((year - HUMAN_HISTORY_START) / (MAX_YEAR - HUMAN_HISTORY_START)) * (SLIDER_MAX - PREHISTORY_SLIDER_MAX));
}

function yearForSliderValue(value) {
  const sliderValue = Number(value);
  if (sliderValue <= PREHISTORY_SLIDER_MAX) {
    return MIN_YEAR + (HUMAN_HISTORY_START - MIN_YEAR) * (sliderValue / PREHISTORY_SLIDER_MAX);
  }
  return HUMAN_HISTORY_START + (MAX_YEAR - HUMAN_HISTORY_START) * ((sliderValue - PREHISTORY_SLIDER_MAX) / (SLIDER_MAX - PREHISTORY_SLIDER_MAX));
}

function eventYearNumber(event) {
  const sortYear = Number(event && event.sortYear);
  if (Number.isFinite(sortYear)) return sortYear;

  const label = String((event && event.year) || '');
  let match = label.match(/前(\d+)世纪/);
  if (match) return -(Number(match[1]) * 100 - 50);
  match = label.match(/前([\d,]+)(?:\s*[\/—–-]\s*([\d,]+))?年/);
  if (match) {
    const first = Number(match[1].replace(/,/g, ''));
    const second = match[2] ? Number(match[2].replace(/,/g, '')) : first;
    return -(first + second) / 2;
  }
  match = label.match(/(?:公元)?([\d,]+)(?:\s*[\/—–-]\s*([\d,]+))?年/);
  if (match) {
    const first = Number(match[1].replace(/,/g, ''));
    const second = match[2] ? Number(match[2].replace(/,/g, '')) : first;
    return (first + second) / 2;
  }
  return 0;
}

function focusData(event, line, yearLabel, selectedYear) {
  const focusYear = selectedYear === undefined ? eventYearNumber(event) : selectedYear;
  const windowYears = matrixWindowForYear(focusYear);
  return {
    focusEventId: event.id,
    focusYearLabel: yearLabel || event.year,
    // 卡片自己的年份，用来校对气泡年份有没有跑偏：
    // 两者指不同年份时屏上就是两个数字打架，而这种错位纯看截图容易漏。
    focusEventSortYear: eventYearNumber(event),
    focusPeriod: event.period,
    focusEventTitle: event.title,
    focusEventSummary: event.summary,
    civilizationMatrix: buildCivilizationMatrix(focusYear),
    matrixWindowLabel: `前后各约 ${windowYears} 年`
  };
}

function buildTimelineGroups(events, visibleCount) {
  const allGroups = [];

  events.forEach((event) => {
    const previous = allGroups[allGroups.length - 1];
    if (!previous || previous.period !== event.period) {
      allGroups.push({
        id: `era-${event.period}-${event.sequence}`,
        period: event.period,
        dates: event.dates || event.year,
        events: [event]
      });
    } else {
      previous.events.push(event);
    }
  });

  let remaining = visibleCount === undefined ? events.length : visibleCount;
  return allGroups.map((group) => {
    const visibleEvents = group.events.slice(0, remaining);
    remaining -= visibleEvents.length;
    return { ...group, totalCount: group.events.length, events: visibleEvents };
  }).filter((group) => group.events.length);
}

function buildTimeline(line, visibleCount) {
  const events = history.eventsForLine(line).slice()
    .sort((a, b) => Number(a.sortYear) - Number(b.sortYear))
    .map((event, index) => ({
      id: event.id,
      line: event.line,
      period: event.period,
      year: event.year,
      sortYear: event.sortYear,
      dates: event.dates,
      title: event.title,
      summary: event.summary,
      contentKind: event.contentKind,
      sequence: index + 1,
      sequenceLabel: index < 9 ? `0${index + 1}` : String(index + 1)
    }));

  return {
    events,
    groups: buildTimelineGroups(events, visibleCount)
  };
}

function titleSimilarity(left, right) {
  const bigrams = (value) => {
    const text = String(value || '').replace(/[“”《》：；，。！？、\s]/g, '');
    const parts = new Set();
    for (let index = 0; index < text.length - 1; index += 1) parts.add(text.slice(index, index + 2));
    return parts;
  };
  const leftPairs = bigrams(left);
  const rightPairs = bigrams(right);
  if (!leftPairs.size || !rightPairs.size) return 0;
  const shared = Array.from(leftPairs).filter((pair) => rightPairs.has(pair)).length;
  return (2 * shared) / (leftPairs.size + rightPairs.size);
}

function featuredEventsForPeriod(events) {
  const distinct = [];
  events.forEach((event) => {
    const duplicate = distinct.some((existing) =>
      Math.abs(Number(existing.sortYear) - Number(event.sortYear)) <= 2 && titleSimilarity(existing.title, event.title) >= 0.38
    );
    if (!duplicate) distinct.push(event);
  });
  if (distinct.length <= 3) return distinct;
  const indexes = [0, Math.round((distinct.length - 1) / 2), distinct.length - 1];
  return Array.from(new Set(indexes)).map((index) => distinct[index]);
}

function buildEraOverviews(line) {
  return buildTimeline(line).groups.map((group) => {
    const related = periodEntityLinks[group.period] || {};
    const events = group.events.map((event) => ({
      id: event.id,
      year: event.year,
      title: event.title,
      summary: event.summary
    }));
    return {
      id: group.id,
      period: group.period,
      dates: group.dates,
      totalCount: group.totalCount,
      overview: periodOverviews[group.period] || group.events[0].summary,
      deepReading: periodDeepReadings[group.period] || [],
      deepReadingOpen: false,
      featuredEvents: featuredEventsForPeriod(group.events).map((event) => ({
        id: event.id,
        year: event.year,
        title: event.title,
        summary: event.summary
      })),
      relatedPeople: (related.people || []).map((name) => history.people.find((person) => person.name === name)).filter(Boolean).slice(0, 4),
      relatedBooks: (related.books || []).map((name) => history.books.find((book) => book.name === name)).filter(Boolean).slice(0, 6),
      textbookReferences: textbookReferencesFor(group.events)
    };
  });
}

function closestEvent(events, year) {
  if (!events.length) return null;
  return events.reduce((closest, event) => {
    const distance = Math.abs(Number(event.sortYear) - year);
    return !closest || distance < closest.distance ? { event, distance } : closest;
  }, null).event;
}

Page({
  data: {
    category: 'events',
    categories: [
      { id: 'events', label: '时间轴', count: '' },
      { id: 'eras', label: '时代概览', count: '' },
      { id: 'people', label: '人物', count: String(history.people.length) },
      { id: 'books', label: '典籍', count: String(history.books.length) }
    ],
    line: 'china',
    lineLabel: '中国历史线',
    lineCounts: { china: history.eventsForLine('china').length, world: history.eventsForLine('world').length },
    groups: [],
    eraOverviews: [],
    timelineEvents: [],
    renderedTimelineEvents: [],
    timelineTotalCount: 0,
    independentEventCount: 0,
    textbookPointCount: 0,
    displayedEventCount: 0,
    hasMoreEvents: false,
    items: [],
    focusPosition: sliderValueForYear(-3300),
    focusPercent: (sliderValueForYear(-3300) / SLIDER_MAX) * 100,
    focusBubbleAlign: bubbleAlign((sliderValueForYear(-3300) / SLIDER_MAX) * 100),
    stripWidth: STRIP_WIDTH,
    stripTicks: buildStripTicks(),
    stripScrollLeft: 0,
    stripPad: 0,
    focusYearLabel: '公元前2800年',
    focusPeriod: '良渚文化',
    focusEventTitle: '良渚古城与大型水利系统兴起',
    focusEventSummary: '沿着年代继续向下浏览，或拖动上方时间尺快速跳转。',
    focusEventId: 'pc-liangzhu',
    civilizationMatrix: [],
    matrixWindowLabel: '',
    scrollHint: '顺着时间线向下浏览',
    shortcutYears: [
      { label: '史前人类', year: -450000 },
      { label: '文明起源', year: -3000 },
      { label: '公元前后', year: 0 },
      { label: '近现代', year: 1900 }
    ]
  },

  onLoad() {
    wx.setNavigationBarTitle({ title: '历史时间线' });
    this.setLineData('china', false);
  },

  onReady() {
    this.measureStrip();
    this.measureTimelineEvents();
  },

  onShow() {
    const requestedCategory = wx.getStorageSync('matrixRequestedCategory');
    if (requestedCategory) {
      wx.removeStorageSync('matrixRequestedCategory');
      if (requestedCategory !== this.data.category) this.selectCategoryById(requestedCategory);
      else this.scrollToTop();
    }
    if (this.data.category === 'events') this.measureTimelineEvents();
  },

  scrollToTop(onComplete) {
    wx.pageScrollTo({ scrollTop: 0, duration: 220 });
    if (typeof onComplete !== 'function') return;
    setTimeout(() => {
      this.pageScrollTop = 0;
      onComplete();
    }, 240);
  },

  onPageScroll(e) {
    this.pageScrollTop = e.scrollTop;
    if (this.data.category !== 'events' || !this.timelinePoints || !this.timelinePoints.length) return;

    const now = Date.now();
    if (now - (this.lastFocusUpdateAt || 0) < 100) return;
    this.lastFocusUpdateAt = now;

    const viewportHeight = this.viewportHeight || wx.getWindowInfo().windowHeight;
    const readingLine = e.scrollTop + viewportHeight * 0.12;
    let point = this.timelinePoints[0];
    for (let index = 1; index < this.timelinePoints.length; index += 1) {
      if (this.timelinePoints[index].top > readingLine) break;
      point = this.timelinePoints[index];
    }
    if (point.id === this.currentFocusEventId) return;

    // 只移动游标，不换焦点卡片。
    // 旧行为：滚动会把卡片整个换掉，用户正在看的内容被抽走，
    // 停下来也像「自己跳了」。现在滚动只让尺子上的游标跟着走，
    // 起「我现在读到哪个年代」的指示作用；换卡片只由拖动尺子触发。
    //
    // 但年份气泡不能跟着滚动改：气泡就压在卡片下面，
    // 改了它而不改卡片，屏上就是「前207年」配「王莽建新朝(公元9年)」，
    // 两个数字当场打架。所以滚动只动游标位置，年份文字留给卡片。
    const event = point.event;
    this.currentFocusEventId = event.id;
    const value = sliderValueForYear(eventYearNumber(event));
    const percent = (value / SLIDER_MAX) * 100;
    this.setData({
      focusPosition: value,
      focusPercent: percent,
      focusBubbleAlign: bubbleAlign(percent)
    });
  },

  // 量出时间条的可视宽和总宽，滚动换算靠它们。
  // 量完再把条对齐到当前焦点年份，否则初始停在最左边。
  measureStrip() {
    wx.createSelectorQuery().in(this)
      .select('.strip__view').boundingClientRect()
      .select('.strip__axis').boundingClientRect()
      .exec((res) => {
        if (!res || !res[0] || !res[1]) return;
        this.stripViewWidth = res[0].width;
        this.stripAxisWidth = res[1].width;
        this.stripPad = res[0].width / 2;
        // 拿到真实轴宽后重算一次刻度，按实测宽度决定哪些标签装得下
        this.setData({
          stripPad: this.stripPad,
          stripTicks: buildStripTicks(res[1].width)
        }, () => this.syncStripToFocus());
      });
  },

  // 把时间条滚到让当前焦点年份落在中线的位置。
  // suppressStripScroll 是为了避免程序滚动反过来又触发 onStripScroll，
  // 形成「自己推自己」的死循环。
  syncStripToFocus() {
    if (!this.stripAxisWidth || !this.stripViewWidth) return;
    const ratio = this.data.focusPercent / 100;
    const target = Math.max(0, ratio * this.stripAxisWidth + (this.stripPad || 0) - this.stripViewWidth / 2);
    this.suppressStripScroll = true;
    this.setData({ stripScrollLeft: target }, () => {
      setTimeout(() => { this.suppressStripScroll = false; }, 120);
    });
  },

  measureTimelineEvents() {
    if (this.data.category !== 'events') return;
    const renderedEvents = this.data.renderedTimelineEvents.slice();
    wx.createSelectorQuery().in(this).selectAll('.chronology-event').boundingClientRect((rects) => {
      if (!rects || !renderedEvents.length) return;
      const scrollTop = this.pageScrollTop || 0;
      this.timelinePoints = rects.map((rect, index) => ({
        id: renderedEvents[index] && renderedEvents[index].id,
        top: rect.top + scrollTop,
        event: renderedEvents[index]
      })).filter((point) => point.event);
      this.viewportHeight = wx.getWindowInfo().windowHeight;
    }).exec();
  },

  setLineData(line, scrollToTop) {
    const timeline = buildTimeline(line, TIMELINE_BATCH_SIZE);
    const first = timeline.events[0];
    const displayedEventCount = Math.min(TIMELINE_BATCH_SIZE, timeline.events.length);
    this.currentFocusEventId = first && first.id;
    this.timelinePoints = [];
    this.pageScrollTop = 0;

    this.setData({
      line,
      lineLabel: line === 'china' ? '中国历史线' : '世界历史线',
      groups: timeline.groups,
      eraOverviews: buildEraOverviews(line),
      timelineEvents: timeline.events,
      renderedTimelineEvents: timeline.events.slice(0, displayedEventCount),
      timelineTotalCount: timeline.events.length,
      independentEventCount: timeline.events.filter((event) => event.contentKind !== '教材知识点').length,
      textbookPointCount: timeline.events.filter((event) => event.contentKind === '教材知识点').length,
      displayedEventCount,
      hasMoreEvents: displayedEventCount < timeline.events.length,
      focusPosition: first ? sliderValueForYear(eventYearNumber(first)) : 0,
      focusPercent: first ? (sliderValueForYear(eventYearNumber(first)) / SLIDER_MAX) * 100 : 0,
      focusBubbleAlign: bubbleAlign(first ? (sliderValueForYear(eventYearNumber(first)) / SLIDER_MAX) * 100 : 0),
      ...(first ? focusData(first, line) : {
        focusYearLabel: '', focusPeriod: '', focusEventTitle: '', focusEventSummary: '',
        focusEventId: '', civilizationMatrix: [], matrixWindowLabel: ''
      })
    }, () => {
      if (scrollToTop) this.scrollToTop(() => this.measureTimelineEvents());
      else this.measureTimelineEvents();
    });
  },

  selectCategory(e) {
    const category = e.currentTarget.dataset.category;
    this.selectCategoryById(category);
  },

  selectCategoryById(category) {
    if (category === this.data.category) return;
    this.timelinePoints = [];
    if (category === 'events' || category === 'eras') {
      this.setData({ category, items: [] }, () => {
        this.scrollToTop(() => this.measureTimelineEvents());
      });
      return;
    }
    const items = category === 'people' ? history.people : history.books;
    this.setData({ category, items }, () => this.scrollToTop());
  },

  switchLine(e) {
    const line = e.currentTarget.dataset.line;
    if (line === this.data.line) return;
    this.setLineData(line, true);
  },

  // 滑动时间条：滚动位置 -> 年份。
  // 游标固定在中线，所以「当前年份」对应滚动量 + 半个可视宽。
  // 注意内层左右各有 stripPad 的 padding，轴的实际起点是 pad、
  // 长度是 innerWidth（不含 padding）。算比例时要把 pad 减掉。
  stripYearFromScroll(scrollLeft) {
    const viewWidth = this.stripViewWidth || 0;
    const axisWidth = this.stripAxisWidth || 1;
    const pad = this.stripPad || 0;
    const centre = scrollLeft + viewWidth / 2 - pad;
    const ratio = Math.min(1, Math.max(0, centre / axisWidth));
    return yearForSliderValue(ratio * SLIDER_MAX);
  },

  onStripScroll(e) {
    if (this.suppressStripScroll) return;
    const year = this.stripYearFromScroll(e.detail.scrollLeft);
    this.lastStripYear = year;

    // 年份每一帧都跟手：只改两个数，开销极小。
    // focusPercent 必须一起改——游标虽然固定在中线，
    // 但年份气泡的左右对齐和「读到哪了」的指示都靠它；
    // 不改的话拖了半天 focusPercent 还停在初始值，
    // 下次点快捷年代或切线时会从个错位置弹回去。
    const stripValue = sliderValueForYear(year);
    const stripPercent = (stripValue / SLIDER_MAX) * 100;
    this.setData({
      focusYearLabel: formatYear(year),
      focusPosition: stripValue,
      focusPercent: stripPercent,
      focusBubbleAlign: bubbleAlign(stripPercent)
    });

    // 换卡片要扫全部事件 + 重渲染，贵，节流。
    const now = Date.now();
    if (now - (this.lastPreviewUpdateAt || 0) < 90) return;
    const event = closestEvent(this.data.timelineEvents, year);
    if (!event || event.id === this.previewEventId) return;
    this.lastPreviewUpdateAt = now;
    this.previewEventId = event.id;
    this.setData(focusData(event, this.data.line, formatYear(year), year));
  },

  // 松手后吸附到最近的事件，并跳到列表对应位置
  // 松手后：只更新卡片，不再把页面滚走。
  //
  // 原来这里会 focusYear(year, true) —— shouldJump=true 会 wx.pageScrollTo
  // 到最近的事件。但事件在时间上是稀疏且不均匀的：实测中国线
  // 最大空档 -4700 -> -3300 足足 1400 年，落在空档中间时会被甚至
  // 甚至甲出 700 年——这就是「本来想到某个时间点，一松手就跳到
  // 别处」的来源。
  //
  // 现在定位权全交给用户：停在哪年就是哪年，想进详情自己点卡片。
  onStripSettle() {
    const year = this.lastStripYear;
    if (year === undefined) return;
    const event = closestEvent(this.data.timelineEvents, year);
    if (!event) return;
    this.previewEventId = event.id;
    this.currentFocusEventId = event.id;
    // 跟 onStripScroll 保持一致：停在哪年，游标和气泡就指哪年。
    const stripValue = sliderValueForYear(year);
    const stripPercent = (stripValue / SLIDER_MAX) * 100;
    this.setData({
      ...focusData(event, this.data.line, formatYear(year), year),
      focusPosition: stripValue,
      focusPercent: stripPercent,
      focusBubbleAlign: bubbleAlign(stripPercent)
    });
  },

  jumpToYear(e) {
    this.focusYear(Number(e.currentTarget.dataset.year), true);
  },

  focusYear(year, shouldJump, keepStrip) {
    const event = closestEvent(this.data.timelineEvents, year);
    if (!event) return;
    this.previewEventId = event.id;
    this.currentFocusEventId = event.id;
    // 点年代快捷键、切换中国/世界线时，要把时间条一起带过去
    if (!keepStrip) setTimeout(() => this.syncStripToFocus(), 0);
    const focusUpdate = {
      focusPosition: sliderValueForYear(eventYearNumber(event)),
      focusPercent: (sliderValueForYear(eventYearNumber(event)) / SLIDER_MAX) * 100,
      focusBubbleAlign: bubbleAlign((sliderValueForYear(eventYearNumber(event)) / SLIDER_MAX) * 100),
      ...focusData(event, this.data.line)
    };
    const eventIndex = this.data.timelineEvents.findIndex((item) => item.id === event.id);
    const requiredCount = Math.min(
      this.data.timelineTotalCount,
      Math.ceil((eventIndex + 1) / TIMELINE_BATCH_SIZE) * TIMELINE_BATCH_SIZE
    );
    const needsExpansion = requiredCount > this.data.displayedEventCount;
    if (needsExpansion) {
      this.setData({
        ...focusUpdate,
        groups: buildTimelineGroups(this.data.timelineEvents, requiredCount),
        renderedTimelineEvents: this.data.timelineEvents.slice(0, requiredCount),
        displayedEventCount: requiredCount,
        hasMoreEvents: requiredCount < this.data.timelineTotalCount
      }, () => {
        if (shouldJump) {
          wx.pageScrollTo({ selector: `#timeline-event-${event.id}`, duration: 460, offset: -170 });
          setTimeout(() => this.measureTimelineEvents(), 520);
        } else {
          this.measureTimelineEvents();
        }
      });
      return;
    }
    this.setData(focusUpdate);

    if (shouldJump) {
      wx.pageScrollTo({ selector: `#timeline-event-${event.id}`, duration: 460, offset: -170 });
    }
  },

  loadMoreEvents() {
    if (!this.data.hasMoreEvents) return;
    const displayedEventCount = Math.min(
      this.data.timelineTotalCount,
      this.data.displayedEventCount + TIMELINE_BATCH_SIZE
    );
    this.setData({
      groups: buildTimelineGroups(this.data.timelineEvents, displayedEventCount),
      renderedTimelineEvents: this.data.timelineEvents.slice(0, displayedEventCount),
      displayedEventCount,
      hasMoreEvents: displayedEventCount < this.data.timelineTotalCount
    }, () => this.measureTimelineEvents());
  },

  openItem(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}&type=${this.data.category}` });
  },

  openParallel(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}&type=events` });
  },

  openEraEvent(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}&type=events` });
  },

  togglePeriodReading(e) {
    const id = e.currentTarget.dataset.id;
    const eraOverviews = this.data.eraOverviews.map((item) => item.id === id
      ? { ...item, deepReadingOpen: !item.deepReadingOpen }
      : item);
    this.setData({ eraOverviews });
  },

  openEraEntity(e) {
    const { id, type } = e.currentTarget.dataset;
    if (!id || !type) return;
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}&type=${type}` });
  },

  openTextbookReference(e) {
    const path = e.currentTarget.dataset.path;
    if (path) wx.navigateTo({ url: path });
  },

  openGuidedRoute() {
    wx.navigateTo({ url: '/pages/detail/detail?id=shangyang-reforms&type=events' });
  },

  openShareCard(e) {
    const id = e.currentTarget.dataset.id || this.data.focusEventId;
    if (!id) return;
    wx.navigateTo({ url: `/pages/share/share?id=${id}&type=events` });
  }
});
