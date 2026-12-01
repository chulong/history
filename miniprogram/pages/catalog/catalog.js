const books = require('../../data/textbook-index');

Page({
  data: {
    level: 'all',
    levels: [
      { id: 'all', label: '全部课本' },
      { id: '初中', label: '初中' },
      { id: '高中', label: '高中' }
    ],
    books,
    visibleBooks: books,
    currentBook: null,
    groups: [],
    query: '',
    searchResults: [],
    searchScopeLabel: '搜索范围：全部 11 册',
    totalLessons: 0
  },

  onLoad() {
    this.setData({ totalLessons: books.reduce((total, book) => total + book.lessons.length, 0) });
    // 学段是长期不变的属性：一个高二学生不应该每次进来都重选一遍。
    // 记在本机，不上传（和收藏一致）。
    const saved = wx.getStorageSync('historyStage');
    const valid = this.data.levels.some((item) => item.id === saved);
    this.setVisibleBooks(valid ? saved : 'all');
  },

  setVisibleBooks(level) {
    const visibleBooks = level === 'all' ? books : books.filter((book) => book.level === level);
    const currentBookId = this.data.currentBook ? this.data.currentBook.id : '';
    const currentBook = visibleBooks.some((book) => book.id === currentBookId)
      ? this.data.currentBook
      : visibleBooks[0];
    this.setData({
      level,
      visibleBooks,
      currentBook,
      query: '',
      searchResults: [],
      searchScopeLabel: level === 'all'
        ? `搜索范围：全部 ${visibleBooks.length} 册`
        : `搜索范围：${level} ${visibleBooks.length} 册`
    });
    if (currentBook) this.refreshGroups(currentBook, '');
  },

  selectLevel(e) {
    const level = e.currentTarget.dataset.level;
    this.setVisibleBooks(level);
    try { wx.setStorageSync('historyStage', level); } catch (err) { /* 存储失败不影响使用 */ }
  },

  selectBook(id) {
    const currentBook = books.find((book) => book.id === id);
    if (!currentBook) return;
    this.setData({ currentBook, query: '', searchResults: [] });
    this.refreshGroups(currentBook, '');
  },

  chooseBook(e) {
    this.selectBook(e.currentTarget.dataset.id);
  },

  refreshGroups(book, query) {
    const normalized = String(query || '').trim().toLowerCase();
    const lessons = book.lessons.filter((lesson) => !normalized ||
      `${lesson.title} ${lesson.unit || ''} ${lesson.label || ''}`.toLowerCase().includes(normalized));
    const groups = [];
    lessons.forEach((lesson) => {
      const unit = lesson.unit || '其他课次';
      let group = groups.find((item) => item.unit === unit);
      if (!group) {
        group = { unit, lessons: [] };
        groups.push(group);
      }
      group.lessons.push(lesson);
    });
    this.setData({ groups, query, searchResults: [] });
  },

  searchLessons(e) {
    const query = String(e.detail.value || '').trim();
    if (!query) {
      if (this.data.currentBook) this.refreshGroups(this.data.currentBook, '');
      return;
    }

    const normalized = query.toLowerCase();
    const searchResults = this.data.visibleBooks.flatMap((book) => book.lessons
      .filter((lesson) => {
        const searchable = [
          lesson.title,
          lesson.unit,
          lesson.label,
          lesson.kind,
          book.title,
          book.grade,
          book.track,
          ...(lesson.topics || [])
        ].join(' ').toLowerCase();
        return searchable.includes(normalized);
      })
      .map((lesson) => ({
        id: lesson.id,
        packageRoot: book.packageRoot,
        bookTitle: book.title,
        title: lesson.title,
        label: lesson.label || lesson.kind,
        unit: lesson.unit,
        pageLabel: lesson.pageLabel,
        topics: (lesson.topics || []).filter((topic) => topic.toLowerCase().includes(normalized)).slice(0, 2),
        topicsLabel: (lesson.topics || []).filter((topic) => topic.toLowerCase().includes(normalized)).slice(0, 2).join('、')
      })));
    this.setData({ query, searchResults, groups: [] });
  },

  openLesson(e) {
    const packageRoot = e.currentTarget.dataset.packageRoot || (this.data.currentBook && this.data.currentBook.packageRoot);
    const id = e.currentTarget.dataset.id;
    if (!packageRoot || !id) return;
    wx.navigateTo({ url: `/${packageRoot}/pages/lesson/lesson?id=${id}` });
  },

  clearSearch() {
    if (this.data.currentBook) this.refreshGroups(this.data.currentBook, '');
  }
});
