const recentReading = require('../../utils/recent-reading');
const history = require('../../data/history');
const textbooks = require('../../data/textbook-index');
const studyProgress = require('../../utils/study-progress');
const { lessonLocator, buildProgress, buildReview } = studyProgress;

function favoriteItemFor(id) {
  const event = history.findEvent(id);
  if (event) return {
    id,
    typeLabel: '事件',
    title: event.title,
    subtitle: event.year || event.period,
    path: '/pages/detail/detail?id=' + encodeURIComponent(id) + '&type=events'
  };

  const person = history.findCatalogItem('people', id);
  if (person) return {
    id,
    typeLabel: '人物',
    title: person.name,
    subtitle: person.period,
    path: '/pages/detail/detail?id=' + encodeURIComponent(id) + '&type=people'
  };

  const book = history.findCatalogItem('books', id);
  if (book) return {
    id,
    typeLabel: '典籍',
    title: book.name,
    subtitle: book.period,
    path: '/pages/detail/detail?id=' + encodeURIComponent(id) + '&type=books'
  };

  for (const textbook of textbooks) {
    const lesson = textbook.lessons.find((item) => item.id === id);
    if (!lesson) continue;
    return {
      id,
      typeLabel: '课次',
      title: lesson.title,
      subtitle: textbook.title + ' · ' + (lesson.pageLabel || ('教材第 ' + lesson.page + ' 页')),
      path: '/' + textbook.packageRoot + '/pages/lesson/lesson?id=' + encodeURIComponent(id)
    };
  }

  return { id, typeLabel: '已失效', title: '收藏内容暂不可用', subtitle: '可移除此条记录', path: '' };
}

function favoriteItemsFor(ids) {
  return ids.map(favoriteItemFor);
}

Page({
  data: {
    favoriteCount: 0, favoriteItems: [], favoritesExpanded: false, recentReads: [], timelineCount: 0,
    progress: { totalLessons: 0, totalFinished: 0, percent: 0, books: [], nextUp: null },
    reviewItems: []
  },

  onShow() {
    const favorites = wx.getStorageSync('historyFavorites') || [];
    const completed = wx.getStorageSync('historyLessonCompletions') || [];
    this.setData({
      favoriteCount: favorites.length,
      favoriteItems: favoriteItemsFor(favorites),
      recentReads: recentReading.list(),
      timelineCount: history.eventsForLine('china').length + history.eventsForLine('world').length,
      progress: buildProgress(completed),
      reviewItems: buildReview(completed)
    });
  },

  openLesson(e) {
    const path = e.currentTarget.dataset.path || '';
    if (/^\/packages\/book\d\d\/pages\/lesson\/lesson\?/.test(path)) wx.navigateTo({ url: path });
  },

  openMatrix() { wx.switchTab({ url: '/pages/matrix/matrix' }); },

  openDoc(e) {
    const type = (e.currentTarget.dataset.type) || 'about';
    wx.navigateTo({ url: '/pages/doc/doc?type=' + type });
  },

  openRecent(e) {
    const path = e.currentTarget.dataset.path || '';
    const validDetail = path.indexOf('/pages/detail/detail?') === 0;
    const validLesson = /^\/packages\/book\d\d\/pages\/lesson\/lesson\?/.test(path);
    if (validDetail || validLesson) wx.navigateTo({ url: path });
  },

  showFavorites() { this.setData({ favoritesExpanded: !this.data.favoritesExpanded }); },

  openFavorite(e) {
    const path = e.currentTarget.dataset.path || '';
    if (path) wx.navigateTo({ url: path });
  },

  removeFavorite(e) {
    const id = e.currentTarget.dataset.id;
    const favorites = wx.getStorageSync('historyFavorites') || [];
    const next = favorites.filter((item) => item !== id);
    wx.setStorageSync('historyFavorites', next);
    this.setData({ favoriteCount: next.length, favoriteItems: favoriteItemsFor(next) });
    wx.showToast({ title: '已移出收藏', icon: 'none' });
  }
});
