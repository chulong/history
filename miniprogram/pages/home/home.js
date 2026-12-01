const history = require('../../data/history');
const { buildProgress, buildReview } = require('../../utils/study-progress');
const { pickForDate } = require('../../utils/daily-pick');

Page({
  data: {
    line: 'china',
    lineLabel: '中国历史线',
    timelineCount: 0,
    independentEventCount: 0,
    textbookPointCount: 0,
    events: [],
    progress: { totalFinished: 0, percent: 0, nextUp: null },
    reviewItems: [],
    dailyPick: null
  },

  // 进度和重温要用 onShow：从课文页标完返回时要立刻刷新，
  // 放在 onLoad 里会停在旧数据上。
  onShow() {
    const completed = wx.getStorageSync('historyLessonCompletions') || [];
    this.setData({
      progress: buildProgress(completed),
      reviewItems: buildReview(completed, 3)
    });
  },

  onLoad() {
    const timeline = history.eventsForLine('china').concat(history.eventsForLine('world'));
    this.setData({
      dailyPick: pickForDate(),
      timelineCount: timeline.length,
      independentEventCount: timeline.filter((event) => event.contentKind !== '教材知识点').length,
      textbookPointCount: timeline.filter((event) => event.contentKind === '教材知识点').length
    });
    this.setLineData('china');
  },

  openSearch() {
    wx.navigateTo({ url: '/pages/search/search' });
  },

  openTopics() {
    wx.navigateTo({ url: '/pages/topics/topics' });
  },

  openProfile() {
    wx.switchTab({ url: '/pages/profile/profile' });
  },

  openDailyPick() {
    const path = this.data.dailyPick && this.data.dailyPick.path;
    if (path) wx.navigateTo({ url: path });
  },

  openExploreCollection(e) {
    const collection = e.currentTarget.dataset.collection || 'questions';
    wx.navigateTo({ url: `/pages/topics/topics?collection=${encodeURIComponent(collection)}` });
  },

  setLineData(line) {
    const list = history.eventsForLine(line);
    this.setData({
      line,
      lineLabel: line === 'china' ? '中国历史线' : '世界历史线',
      events: list.slice(0, 3)
    });
  },

  switchLine(e) {
    this.setLineData(e.currentTarget.dataset.line);
  },

  openCatalog() {
    wx.switchTab({ url: '/pages/catalog/catalog' });
  },

  // 接着读 / 重温：课文页在分包里，只能 navigateTo
  openLesson(e) {
    const path = e.currentTarget.dataset.path;
    if (path) wx.navigateTo({ url: path });
  },

  openMatrix() {
    wx.switchTab({ url: '/pages/matrix/matrix' });
  },

  openEraOverview() {
    wx.setStorageSync('matrixRequestedCategory', 'eras');
    wx.switchTab({ url: '/pages/matrix/matrix' });
  },

  openTimeline() {
    wx.switchTab({ url: '/pages/matrix/matrix' });
  },

  openDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/detail/detail?id=${id}` });
  }
});
