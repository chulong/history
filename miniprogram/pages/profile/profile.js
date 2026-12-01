const recentReading = require('../../utils/recent-reading');
const history = require('../../data/history');
const textbooks = require('../../data/textbook-index');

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

function lessonLocator(id) {
  for (const textbook of textbooks) {
    const lesson = textbook.lessons.find((item) => item.id === id);
    if (lesson) return { textbook, lesson };
  }
  return null;
}

// 学习进度：分区页已在写 historyLessonCompletions，但之前没任何地方读它。
// 这里把它汇成「读了多少 / 按册分布 / 接着读哪一课」。
function buildProgress(completedIds) {
  const done = new Set(completedIds);
  const byBook = textbooks.map((book) => {
    const total = book.lessons.length;
    const finished = book.lessons.filter((lesson) => done.has(lesson.id)).length;
    return {
      id: book.id,
      title: book.title,
      level: book.level,
      total,
      finished,
      percent: total ? Math.round((finished / total) * 100) : 0
    };
  });

  const totalLessons = byBook.reduce((sum, book) => sum + book.total, 0);
  const totalFinished = byBook.reduce((sum, book) => sum + book.finished, 0);

  // 「接着读」：从有进度且未读完的那册里，取第一课未完成的
  let nextUp = null;
  const started = byBook.filter((book) => book.finished > 0 && book.finished < book.total);
  const pool = started.length ? started : byBook.filter((book) => book.finished < book.total);
  if (pool.length) {
    const target = textbooks.find((book) => book.id === pool[0].id);
    const lesson = target.lessons.find((item) => !done.has(item.id));
    if (lesson) {
      nextUp = {
        title: lesson.title,
        meta: `${target.title} · ${lesson.label}`,
        path: `/${target.packageRoot}/pages/lesson/lesson?id=${encodeURIComponent(lesson.id)}`
      };
    }
  }

  return {
    totalLessons,
    totalFinished,
    percent: totalLessons ? Math.round((totalFinished / totalLessons) * 100) : 0,
    books: byBook.filter((book) => book.finished > 0),
    nextUp
  };
}

// 隔段重温：超过 3 天没回顾的已完成课次，提醒再看一眼。
// 不做复杂算法，只用「最后标记时间」排序，足以解决「学完就忘」。
function buildReview(completedIds) {
  const stamps = wx.getStorageSync('historyLessonCompletedAt') || {};
  const now = Date.now();
  const DAY = 86400000;
  return completedIds
    .map((id) => {
      const found = lessonLocator(id);
      if (!found) return null;
      const at = stamps[id] || 0;
      const days = at ? Math.floor((now - at) / DAY) : 999;
      return {
        id,
        title: found.lesson.title,
        meta: `${found.textbook.title} · ${found.lesson.label}`,
        days,
        dayLabel: at ? (days === 0 ? '今天读的' : `${days} 天前读的`) : '很久以前',
        path: `/${found.textbook.packageRoot}/pages/lesson/lesson?id=${encodeURIComponent(id)}`
      };
    })
    .filter((item) => item && item.days >= 3)
    .sort((a, b) => b.days - a.days)
    .slice(0, 5);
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
