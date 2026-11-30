const history = require('../../data/history');
const textbookIndex = require('../../data/textbook-index');
const topicDefinitions = require('../../data/history-topics');
const archaeologyDefinitions = require('../../data/history-archaeology');
const dayDefinitions = require('../../data/history-days');
const routeDefinitions = require('../../data/history-routes');

const collectionDefinitions = {
  questions: { id: 'questions', label: '问题专题', title: '从一个问题，走进一段历史', subtitle: '看清哪些结论有证据、哪些地方仍有争论；需要核对时，可以回到教材课次和资料线索。', items: topicDefinitions, detailHeading: '目前较稳妥的解释', evidenceHeading: '从证据看', sourceHeading: '资料线索', actionLabel: '查看证据与相关内容' },
  archaeology: { id: 'archaeology', label: '考古发现', title: '走进考古现场', subtitle: '从遗址、器物和考古过程出发，看看物证能回答什么，也标明它还不能证明什么。', items: archaeologyDefinitions, detailHeading: '遗址与发现', evidenceHeading: '考古证据与边界', sourceHeading: '机构资料与研究线索', actionLabel: '查看遗址与考古证据' },
  days: { id: 'days', label: '古人一天', title: '把历史放进日常生活', subtitle: '根据遗址、器物和文献做情境复原；每篇都区分可见证据和想象推演。', items: dayDefinitions, detailHeading: '一天的情境复原', evidenceHeading: '复原依据与不确定之处', sourceHeading: '遗址与资料线索', actionLabel: '阅读情境复原与依据' }
};

const lessonsById = {};
textbookIndex.forEach((book) => {
  book.lessons.forEach((lesson) => {
    lessonsById[lesson.id] = {
      ...lesson,
      bookTitle: book.title,
      packageRoot: book.packageRoot,
      path: `/${book.packageRoot}/pages/lesson/lesson?id=${encodeURIComponent(lesson.id)}`
    };
  });
});

function prepareTopic(topic, collection) {
  return {
    ...topic,
    collectionId: collection.id,
    collectionLabel: collection.label,
    detailHeading: collection.detailHeading,
    evidenceHeading: collection.evidenceHeading,
    sourceHeading: collection.sourceHeading,
    actionLabel: collection.actionLabel,
    events: (topic.eventIds || []).map((id) => history.findEvent(id)).filter(Boolean),
    people: (topic.peopleIds || []).map((id) => history.findCatalogItem('people', id)).filter(Boolean),
    books: (topic.bookIds || []).map((id) => history.findCatalogItem('books', id)).filter(Boolean),
    lessons: (topic.lessonIds || []).map((id) => lessonsById[id]).filter(Boolean)
  };
}

const topicsByCollection = Object.values(collectionDefinitions).reduce((result, collection) => {
  result[collection.id] = collection.items.map((topic) => prepareTopic(topic, collection));
  return result;
}, {});
const allTopics = Object.keys(topicsByCollection).reduce((all, collectionId) => all.concat(topicsByCollection[collectionId]), []);
const routes = routeDefinitions.map((route) => ({
  ...route,
  steps: route.steps.map((step, index) => {
    let target = null;
    if (step.kind === 'topic') {
      target = (topicsByCollection[step.collection] || []).find((topic) => topic.id === step.id);
    } else if (step.kind === 'event') {
      target = history.findEvent(step.id);
    } else {
      target = history.findCatalogItem(step.kind === 'person' ? 'people' : 'books', step.id);
    }
    return {
      ...step,
      index: index + 1,
      contentTitle: target ? (target.question || target.title || target.name) : '',
      contentMeta: target ? (target.region || target.year || target.period || '') : '',
      typeLabel: step.kind === 'topic' ? (target && target.collectionLabel) : (step.kind === 'event' ? '历史事件' : (step.kind === 'person' ? '历史人物' : '历史典籍'))
    };
  }).filter((step) => step.contentTitle)
}));

const collections = Object.values(collectionDefinitions).map(({ items, ...collection }) => ({ ...collection, count: items.length })).concat([
  { id: 'routes', label: '专题路线', title: '按一条路线，分集读历史', subtitle: '每条路线由多站内容组成，沿着问题、史料、考古与时间线逐步展开。', count: routes.length }
]);

Page({
  data: {
    collections,
    collectionId: 'questions',
    collectionTitle: collectionDefinitions.questions.title,
    collectionSubtitle: collectionDefinitions.questions.subtitle,
    topics: topicsByCollection.questions,
    selectedTopic: null,
    routes,
    selectedRoute: null,
    routeOpenedCount: 0
  },

  onLoad(options) {
    const collectionId = options.collection === 'routes' || collectionDefinitions[options.collection] ? options.collection : 'questions';
    this.selectCollectionById(collectionId);
    if (options.routeId) this.selectRouteById(decodeURIComponent(options.routeId));
    else if (options.id) this.selectTopicById(decodeURIComponent(options.id), false, collectionId);
    wx.setNavigationBarTitle({ title: collectionId === 'routes' ? '专题路线' : '历史探索' });
  },

  selectCollection(e) {
    this.selectCollectionById(e.currentTarget.dataset.collection);
  },

  selectCollectionById(collectionId) {
    if (collectionId === 'routes') {
      const routeCollection = collections.find((item) => item.id === 'routes');
      this.setData({
        collectionId: 'routes',
        collectionTitle: routeCollection.title,
        collectionSubtitle: routeCollection.subtitle,
        topics: [],
        selectedTopic: null,
        selectedRoute: null,
        routeOpenedCount: 0
      });
      return;
    }
    const collection = collectionDefinitions[collectionId] || collectionDefinitions.questions;
    this.setData({
      collectionId: collection.id,
      collectionTitle: collection.title,
      collectionSubtitle: collection.subtitle,
      topics: topicsByCollection[collection.id],
      selectedTopic: null,
      selectedRoute: null,
      routeOpenedCount: 0
    });
  },

  selectRoute(e) {
    this.selectRouteById(e.currentTarget.dataset.id);
  },

  selectRouteById(id) {
    const selectedRoute = routes.find((route) => route.id === id);
    if (!selectedRoute) return;
    const openedRoutes = wx.getStorageSync('historyRouteOpenedSteps') || {};
    const openedSteps = openedRoutes[selectedRoute.id] || [];
    this.setData({ selectedRoute, routeOpenedCount: openedSteps.length });
  },

  backToRoutes() {
    this.setData({ collectionId: 'routes', selectedRoute: null, selectedTopic: null, routeOpenedCount: 0 });
  },

  openRouteStep(e) {
    const { id, kind, collection } = e.currentTarget.dataset;
    if (!id || !kind) return;
    const route = this.data.selectedRoute;
    const step = route && route.steps.find((item) => item.id === id && item.kind === kind);
    if (!step) return;

    const openedRoutes = wx.getStorageSync('historyRouteOpenedSteps') || {};
    const openedSteps = openedRoutes[route.id] || [];
    if (!openedSteps.includes(id)) {
      openedRoutes[route.id] = openedSteps.concat(id);
      wx.setStorageSync('historyRouteOpenedSteps', openedRoutes);
      this.setData({ routeOpenedCount: openedRoutes[route.id].length });
    }

    if (kind === 'topic') {
      this.selectTopicById(id, true, collection || step.collection);
      return;
    }
    const type = kind === 'event' ? 'events' : (kind === 'person' ? 'people' : 'books');
    wx.navigateTo({ url: `/pages/detail/detail?id=${encodeURIComponent(id)}&type=${type}` });
  },

  selectTopic(e) {
    this.selectTopicById(e.currentTarget.dataset.id, true);
  },

  selectTopicById(id, shouldScroll, collectionHint) {
    const selectedTopic = (collectionHint ? topicsByCollection[collectionHint] || [] : allTopics).find((topic) => topic.id === id);
    if (!selectedTopic) return;
    this.setData({ selectedTopic }, () => {
      if (shouldScroll) wx.pageScrollTo({ selector: '#topic-detail', duration: 260, offset: -10 });
    });
  },

  closeTopic() {
    this.setData({ selectedTopic: null });
  },

  openEvent(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: `/pages/detail/detail?id=${encodeURIComponent(id)}&type=events` });
  },

  openPerson(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: `/pages/detail/detail?id=${encodeURIComponent(id)}&type=people` });
  },

  openBook(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: `/pages/detail/detail?id=${encodeURIComponent(id)}&type=books` });
  },

  openLesson(e) {
    const path = e.currentTarget.dataset.path;
    if (path) wx.navigateTo({ url: path });
  },

  copySourceUrl(e) {
    const url = e.currentTarget.dataset.url;
    if (!url) return;
    wx.setClipboardData({
      data: url,
      success: () => wx.showToast({ title: '资料地址已复制', icon: 'none' })
    });
  }
});
