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

function sliderValueForYear(year) {
  if (year <= HUMAN_HISTORY_START) {
    return Math.round(((year - MIN_YEAR) / (HUMAN_HISTORY_START - MIN_YEAR)) * PREHISTORY_SLIDER_MAX);
  }
  return Math.round(PREHISTORY_SLIDER_MAX + ((year - HUMAN_HISTORY_START) / (MAX_YEAR - HUMAN_HISTORY_START)) * (SLIDER_MAX - PREHISTORY_SLIDER_MAX));
}

// 时间尺刻度：用和滑块完全相同的换算，保证刻度与滑块对得上。
// 注意尺度是分段的：史前 50 万年只占 0~300，其余 300~1000。
// 刻度：主刻度带年代文字，次刻度只是短线。
// 文字挂在刻度上（而不是挂在「时代分段带」里），是因为尺子是非线性的：
// 1840–2025 真实只占全尺 2.3%，任何文字放进去都会被截半截。
const RULER_TICK_YEARS = [
  { year: -450000, major: true, label: '数十万年前' },
  { year: -100000, major: false },
  { year: -10000, major: false },
  { year: -3500, major: true, label: '前3500' },
  { year: -2000, major: false },
  { year: -1000, major: false },
  { year: 0, major: true, label: '公元元年' },
  { year: 500, major: false },
  { year: 1000, major: true, label: '1000' },
  { year: 1500, major: false },
  { year: 1800, major: false },
  { year: 2025, major: true, label: '今' }
];

// 时代分段带：只用深浅交替的底色区分时代，不写字。
const RULER_BAND_DEFS = [
  { id: 'prehistory', label: '史前', from: -500000, to: -3500 },
  { id: 'ancient', label: '上古', from: -3500, to: -221 },
  { id: 'imperial', label: '帝制', from: -221, to: 1840 },
  { id: 'modern', label: '近现代', from: 1840, to: 2025 }
];

function buildRulerTicks() {
  return RULER_TICK_YEARS.map((t) => {
    const pos = (sliderValueForYear(t.year) / SLIDER_MAX) * 100;
    return {
      pos,
      major: t.major,
      label: t.label || '',
      // 首尾两个标签贴边，改用左对齐/右对齐，否则会被尺子边界切掉
      align: pos <= 6 ? 'start' : (pos >= 94 ? 'end' : 'mid')
    };
  });
}

function buildRulerBands() {
  return RULER_BAND_DEFS.map((b) => {
    const left = (sliderValueForYear(b.from) / SLIDER_MAX) * 100;
    const right = (sliderValueForYear(b.to) / SLIDER_MAX) * 100;
    return { id: b.id, label: b.label, left, width: Math.max(0, right - left) };
  });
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
    rulerTicks: buildRulerTicks(),
    rulerBands: buildRulerBands(),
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
    const event = point.event;
    this.currentFocusEventId = event.id;
    const value = sliderValueForYear(eventYearNumber(event));
    this.setData({
      focusPosition: value,
      focusPercent: (value / SLIDER_MAX) * 100,
      focusYearLabel: event.year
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

  previewFocus(e) {
    const value = Number(e.detail.value);
    const percent = (value / SLIDER_MAX) * 100;

    // 游标和年份每一帧都跟手：只改两个数值，开销极小。
    // （旧实现把游标也关进了 70ms 节流，拖动看着一顿一顿）
    const year = yearForSliderValue(value);
    this.setData({ focusPercent: percent, focusYearLabel: formatYear(year) });

    // 查最近事件要扫全部事件 + 重渲染卡片，贵，继续节流。
    const now = Date.now();
    if (now - (this.lastPreviewUpdateAt || 0) < 80) return;

    const event = closestEvent(this.data.timelineEvents, year);
    if (!event || event.id === this.previewEventId) return;
    this.lastPreviewUpdateAt = now;
    this.previewEventId = event.id;
    this.setData(focusData(event, this.data.line, formatYear(year), year));
  },

  commitFocus(e) {
    this.focusYear(yearForSliderValue(e.detail.value), true);
  },

  jumpToYear(e) {
    this.focusYear(Number(e.currentTarget.dataset.year), true);
  },

  focusYear(year, shouldJump) {
    const event = closestEvent(this.data.timelineEvents, year);
    if (!event) return;
    this.previewEventId = event.id;
    this.currentFocusEventId = event.id;
    const focusUpdate = {
      focusPosition: sliderValueForYear(eventYearNumber(event)),
      focusPercent: (sliderValueForYear(eventYearNumber(event)) / SLIDER_MAX) * 100,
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
