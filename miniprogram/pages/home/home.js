const history = require('../../data/history');

Page({
  data: {
    line: 'china',
    lineLabel: '中国历史线',
    timelineCount: 0,
    independentEventCount: 0,
    textbookPointCount: 0,
    events: []
  },

  onLoad() {
    const timeline = history.eventsForLine('china').concat(history.eventsForLine('world'));
    this.setData({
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
