const book = require('../../data/book');
const verificationPath = require('../../../../data/verification-path');
const recentReading = require('../../../../utils/recent-reading');

Page({
  data: {
    bookTitle: '',
    bookSource: '',
    gradeTitle: '',
    chapterLabel: '',
    lesson: null,
    study: {},
    expanded: [],
    keyPoints: [],
    narrative: [],
    deepReading: [],
    selfCheckHints: [],
    selfCheckHintsExpanded: false,
    isCompleted: false,
    previousLesson: null,
    nextLesson: null,
    historyLinks: [],
    sourcePageLabel: '原书页码待核',
    isFavorite: false
  },

  onLoad(options) {
    this.loadLesson(options.id);
  },

  onShow() {
    if (!this.data.lesson) return;
    const isFavorite = (wx.getStorageSync('historyFavorites') || []).includes(this.data.lesson.id);
    const completed = wx.getStorageSync('historyLessonCompletions') || [];
    const isCompleted = completed.includes(this.data.lesson.id);
    if (isFavorite !== this.data.isFavorite || isCompleted !== this.data.isCompleted) {
      this.setData({ isFavorite, isCompleted });
    }
  },

  onShareAppMessage() {
    const lesson = this.data.lesson || {};
    return {
      title: `${lesson.title || '历史学习卡'} · ${this.data.bookTitle}`,
      path: `/packages/book${book.id.slice(-2)}/pages/lesson/lesson?id=${lesson.id || ''}`
    };
  },

  loadLesson(id) {
    const index = book.lessons.findIndex((item) => item.id === id);
    if (index < 0) {
      wx.showToast({ title: '暂时找不到这节课', icon: 'none' });
      return;
    }
    const lesson = book.lessons[index];
    recentReading.record({
      id: lesson.id,
      type: 'lesson',
      title: lesson.title,
      period: lesson.unit || book.title,
      path: '/packages/book' + book.id.slice(-2) + '/pages/lesson/lesson?id=' + encodeURIComponent(lesson.id)
    });
    const study = lesson.study || {};
    const expanded = (study.expanded || []).map((item, itemIndex) => ({
      ...item,
      ordinal: String(itemIndex + 1).padStart(2, '0')
    }));
    const keyPoints = (study.keyPoints || []).map((text, itemIndex) => ({
      text,
      ordinal: String(itemIndex + 1).padStart(2, '0')
    }));
    const narrative = (study.narrative || []).map((item, itemIndex) => ({
      ...item,
      ordinal: String(itemIndex + 1).padStart(2, '0')
    }));
    const deepReading = (study.deepReading || []).map((item, itemIndex) => ({
      ...item,
      ordinal: String(itemIndex + 1).padStart(2, '0')
    }));
    const pages = lesson.sourcePages;
    let sourcePageLabel = '原书页码待核';
    if (pages && pages.printStart) {
      sourcePageLabel = pages.printEnd && pages.printEnd !== pages.printStart
        ? `原书第 ${pages.printStart}—${pages.printEnd} 页`
        : `原书第 ${pages.printStart} 页`;
    }
    const favorites = wx.getStorageSync('historyFavorites') || [];
    this.setData({
      bookTitle: book.title,
      bookSource: book.source || '统编版 · 人民教育出版社',
      gradeTitle: `${book.level} · ${book.grade} · ${book.track}`,
      chapterLabel: lesson.unit || '教材活动',
      lesson,
      study,
      expanded,
      keyPoints,
      narrative,
      deepReading,
      selfCheckHints: keyPoints.slice(0, 3),
      selfCheckHintsExpanded: false,
      previousLesson: book.lessons[index - 1] || null,
      nextLesson: book.lessons[index + 1] || null,
      historyLinks: verificationPath.getHistoryLinksForLesson(lesson.id),
      sourcePageLabel,
      isFavorite: favorites.includes(lesson.id),
      isCompleted: (wx.getStorageSync('historyLessonCompletions') || []).includes(lesson.id)
    }, () => wx.pageScrollTo({ scrollTop: 0, duration: 180 }));
    wx.setNavigationBarTitle({ title: `历史刻度｜${lesson.title}` });
  },

  toggleFavorite() {
    const favorites = wx.getStorageSync('historyFavorites') || [];
    const id = this.data.lesson.id;
    const next = favorites.includes(id) ? favorites.filter((item) => item !== id) : favorites.concat(id);
    wx.setStorageSync('historyFavorites', next);
    this.setData({ isFavorite: next.includes(id) });
    wx.showToast({ title: next.includes(id) ? '已加入收藏' : '已取消收藏', icon: 'none' });
  },

  toggleSelfCheckHints() {
    this.setData({ selfCheckHintsExpanded: !this.data.selfCheckHintsExpanded });
  },

  toggleLessonCompletion() {
    if (!this.data.lesson) return;
    const id = this.data.lesson.id;
    const completed = wx.getStorageSync('historyLessonCompletions') || [];
    const next = completed.includes(id) ? completed.filter((item) => item !== id) : completed.concat(id);
    wx.setStorageSync('historyLessonCompletions', next);
    const isCompleted = next.includes(id);
    this.setData({ isCompleted });
    wx.showToast({ title: isCompleted ? '已记录本课完成' : '已取消完成记录', icon: 'none' });
  },

  openNeighbor(e) {
    const id = e.currentTarget.dataset.id;
    if (id) this.loadLesson(id);
  },

  openHistoryItem(e) {
    const path = e.currentTarget.dataset.path;
    if (path) wx.navigateTo({ url: path });
  },

  backToCatalog() {
    const pages = getCurrentPages();
    let catalogIndex = -1;
    for (let index = pages.length - 1; index >= 0; index -= 1) {
      if (pages[index].route === 'pages/catalog/catalog') {
        catalogIndex = index;
        break;
      }
    }
    if (catalogIndex >= 0) {
      wx.navigateBack({ delta: pages.length - catalogIndex - 1 });
      return;
    }
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 });
      return;
    }
    wx.switchTab({ url: '/pages/home/home' });
  },

  scrollToSection(e) {
    const selector = `#${e.currentTarget.dataset.section}`;
    wx.pageScrollTo({ selector, duration: 260 });
  }
});
