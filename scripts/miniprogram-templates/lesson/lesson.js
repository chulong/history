const book = require('../../data/book');
const contentQuotes = require('../../data/content-quotes');
const contentLayers = require('../../../../data/content-layers');
const verificationPath = require('../../../../data/verification-path');
const recentReading = require('../../../../utils/recent-reading');

const MODE_TEXT = {
  general: {
    intro: '这里是当时人自己写下的文字。教材替你总结过一遍，原文让你听见当事人的口气。',
    outro: '原文不替代教材——教材讲「发生了什么」，原文让你看见「当时人怎么说」。'
  },
  student: {
    intro: '教材给的是结论，这里是结论所依的原文。答题要用的是三样：谁、在哪份文件里、怎么说的。',
    outro: '史料原文不替代教材正文。材料题考的正是这两者的落差：教材讲「发生了什么」，原文让你看见「当时人怎么说」。'
  }
};

Page({
  data: {
    bookTitle: '',
    bookSource: '',
    gradeTitle: '',
    chapterLabel: '',
    lesson: null,
    study: {},
    expanded: [],
    groups: [],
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
    isFavorite: false,
    mode: 'general',
    modes: [],
    modeDesc: '',
    openFolded: false,
    moreOpen: false,
    quotes: [],
    sourceState: 'empty',
    sourceWhy: '',
    quoteIntro: MODE_TEXT.general.intro,
    quoteOutro: MODE_TEXT.general.outro,
    illustrations: []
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
    const layerEntry = contentLayers.LESSONS[lesson.id] || {};
    const citesTextbook = layerEntry.k || [];
    const expanded = (study.expanded || []).map((item, itemIndex) => ({
      ...item,
      ordinal: String(itemIndex + 1).padStart(2, '0'),
      // 这块正文里引了教材原句（逐字 ≥10 字），页面上要标出来
      cite: citesTextbook.indexOf(itemIndex) >= 0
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
    const illustrations = (layerEntry.f || []).map((name, nameIndex) => ({
      name,
      ordinal: String(nameIndex + 1).padStart(2, '0')
    }));
    this.lessonId = lesson.id;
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
      illustrations,
      quotes: contentQuotes.forLesson(lesson.id),
      sourceState: contentQuotes.state(lesson.id),
      sourceWhy: contentQuotes.why(lesson.id),
      isFavorite: favorites.includes(lesson.id),
      isCompleted: (wx.getStorageSync('historyLessonCompletions') || []).includes(lesson.id)
    }, () => {
      this.applyMode(wx.getStorageSync('historyReadMode') || 'general');
      wx.pageScrollTo({ scrollTop: 0, duration: 180 });
    });
    wx.setNavigationBarTitle({ title: `历史刻度｜${lesson.title}` });
  },

  applyMode(modeId) {
    const mode = contentLayers.MODES[modeId] ? modeId : 'general';
    const groups = contentLayers.group(this.data.expanded, this.lessonId, mode)
      .map((groupItem) => ({
        ...groupItem,
        blocks: groupItem.blocks.map((block, blockIndex) => ({
          ...block,
          ordinal: String(blockIndex + 1).padStart(2, '0')
        }))
      }));
    const text = MODE_TEXT[mode] || MODE_TEXT.general;
    this.setData({
      mode,
      modeDesc: contentLayers.MODES[mode].desc,
      modes: Object.keys(contentLayers.MODES).map((key) => ({
        key,
        name: contentLayers.MODES[key].name,
        active: key === mode
      })),
      groups,
      quoteIntro: text.intro,
      quoteOutro: text.outro,
      openFolded: false
    });
  },

  setMode(e) {
    const mode = e.currentTarget.dataset.mode;
    if (!mode || mode === this.data.mode) return;
    wx.setStorageSync('historyReadMode', mode);
    this.applyMode(mode);
  },

  toggleFolded() {
    this.setData({ openFolded: !this.data.openFolded });
  },

  toggleMore() {
    this.setData({ moreOpen: !this.data.moreOpen });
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
    const id = this.data.lesson.id;
    const completed = wx.getStorageSync('historyLessonCompletions') || [];
    const wasCompleted = completed.includes(id);
    const nowCompleted = !wasCompleted;
    const next = wasCompleted ? completed.filter((item) => item !== id) : completed.concat(id);
    wx.setStorageSync('historyLessonCompletions', next);
    // 记一下完成时间，「我的」里靠它算隔了多少天该重温
    const stamps = wx.getStorageSync('historyLessonCompletedAt') || {};
    if (nowCompleted) { stamps[id] = Date.now(); } else { delete stamps[id]; }
    wx.setStorageSync('historyLessonCompletedAt', stamps);
    // 之前这里回写的是旧状态，导致按钮显示与实际相反
    this.setData({ isCompleted: nowCompleted });
    wx.showToast({ title: nowCompleted ? '已标记完成' : '已取消记录', icon: 'none' });
  },

  openNeighbor(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({
      url: `/packages/book${book.id.slice(-2)}/pages/lesson/lesson?id=${id}`
    });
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
    // 教材目录现在是 tab，栈里没有时直接切过去（原来回首页，跳脱了读教材的语境）
    wx.switchTab({ url: '/pages/catalog/catalog' });
  },

  scrollToSection(e) {
    const selector = `#${e.currentTarget.dataset.section}`;
    wx.pageScrollTo({ selector, duration: 260 });
  }
});
