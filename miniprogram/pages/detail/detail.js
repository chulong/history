const history = require('../../data/history');
const entityDepth = require('../../data/entity-depth');
const verificationPath = require('../../data/verification-path');
const contentLayers = require('../../data/content-layers');
const recentReading = require('../../utils/recent-reading');

const PERIOD_ALIASES = {
  '周代': ['西周', '东周', '春秋战国'],
  '古罗马': ['古罗马', '罗马帝国'],
  '托勒密埃及': ['希腊化时代', '罗马帝国'],
  '古代印度': ['印度河文明', '孔雀王朝'],
  '苏格兰启蒙': ['启蒙运动', '法国大革命']
};

function relatedEventsFor(item, type) {
  if (type === 'events') {
    const lineEvents = history.eventsForLine(item.line).slice().sort((a, b) => Number(a.sortYear) - Number(b.sortYear));
    const index = lineEvents.findIndex((event) => event.id === item.id);
    return [lineEvents[index - 1], lineEvents[index + 1]].filter(Boolean);
  }

  const periods = PERIOD_ALIASES[item.period] || [item.period];
  return history.eventsForLine('china').concat(history.eventsForLine('world'))
    .filter((event) => periods.some((period) => event.period === period || event.period.includes(period) || period.includes(event.period)))
    .sort((a, b) => Number(a.sortYear) - Number(b.sortYear))
    .slice(0, 4);
}

function sourceKindFor(entry) {
  if (/教材参照|教材参考|统编版教材/.test(entry)) return '教材参照';
  if (/出土|考古|遗址|器物|铭文|文物|UNESCO|考古发掘/i.test(entry)) return '考古与机构资料';
  if (/《|原文|碑铭|甲骨|档案|诏令|法典/.test(entry)) return '史料线索';
  if (/研究|学术|论文|史学/.test(entry)) return '研究线索';
  return '延伸线索';
}

function parseSourceEntries(source) {
  return String(source || '').replace(/^参考[：:]\s*/, '').split(/[；;]/).map((entry) => entry.trim())
    .filter(Boolean)
    .map((text) => ({ text, kind: sourceKindFor(text) }));
}

Page({
  data: { item: null, itemType: 'events', typeLabel: '历史事件', mainSectionTitle: '事件经过', isFavorite: false, layerInfo: null },

  onLoad(options) {
    const type = options.type || 'events';
    const item = type === 'events' ? history.findEvent(options.id) : history.findCatalogItem(type, options.id);
    if (!item) {
      wx.showToast({ title: '暂时找不到这条内容', icon: 'none' });
      return;
    }
    const isEvent = type === 'events';
    const depth = isEvent ? {} : (entityDepth[item.id] || {});
    const normalized = isEvent ? item : {
      ...item,
      title: item.name,
      year: item.period,
      dates: item.period,
      detail: depth.detail || item.detail || item.summary,
      context: depth.context || item.context || '',
      takeaway: depth.takeaway || item.takeaway || '',
      keyTimeline: depth.keyTimeline || item.keyTimeline || []
    };
    const typeLabel = type === 'people' ? '历史人物' : (type === 'books' ? '历史典籍' : (item.contentKind || '历史事件'));
    const readingChain = isEvent ? [
      { phase: '01', label: '时代背景', body: normalized.context },
      { phase: '02', label: '关键变化', body: normalized.detail },
      { phase: '03', label: '历史影响', body: normalized.takeaway }
    ].filter((step) => step.body) : [];
    const relatedEvents = relatedEventsFor(normalized, type);
    const verificationLessons = verificationPath.getTextbookLinksForHistoryItem(normalized.id);
    const sourceEntries = parseSourceEntries(normalized.source).filter((entry) =>
      !verificationLessons.length || entry.kind !== '教材参照'
    );

    // 这一条是教材里的，还是项目扩充的？由 content-layers 索引决定，可回溯
    const layerMeta = isEvent ? contentLayers.EVENTS[normalized.id] : null;
    const layerInfo = layerMeta
      ? {
        code: layerMeta.l,
        name: (contentLayers.LAYERS[layerMeta.l] || {}).name || '内容',
        anchor: layerMeta.a || null
      }
      : null;

    this.setData({
      item: normalized,
      itemType: type,
      layerInfo,
      typeLabel,
      readingChain,
      relatedEvents,
      relatedTitle: isEvent ? '接着沿时间读' : '放回同时代事件',
      sourceEntries,
      hasVerificationPath: sourceEntries.length > 0 || verificationLessons.length > 0,
      verificationLessons,
      sourceHint: isEvent
        ? (sourceEntries.length
          ? '先看上面的史料、考古或研究线索；教材课次与印刷页码可补充对应时代的知识脉络。'
          : '目前没有单列史料或研究线索；下方教材课次可作为相关时代背景参照。')
        : '教材课次帮助定位人物或作品的知识脉络；这里的介绍是内容梳理，不是教材或典籍原文。',
      mainSectionTitle: isEvent ? (item.contentKind === '教材知识点' ? '教材知识点梳理' : '事件经过') : (type === 'people' ? '人物简介' : '作品与时代'),
      isFavorite: (wx.getStorageSync('historyFavorites') || []).includes(options.id)
    });

    recentReading.record({
      id: normalized.id,
      type,
      title: normalized.title,
      period: normalized.period || normalized.year || '',
      path: '/pages/detail/detail?id=' + encodeURIComponent(normalized.id) + '&type=' + type
    });
    wx.setNavigationBarTitle({ title: `历史刻度｜${normalized.title}${normalized.year ? ' ' + normalized.year : ''}` });
  },

  onShow() {
    if (!this.data.item) return;
    const isFavorite = (wx.getStorageSync('historyFavorites') || []).includes(this.data.item.id);
    if (isFavorite !== this.data.isFavorite) this.setData({ isFavorite });
  },

  onShareAppMessage() {
    const item = this.data.item || {};
    return { title: `${item.title || '历史线索'} · 历史刻度`, path: '/pages/detail/detail?id=' + item.id + '&type=' + this.data.itemType };
  },

  toggleFavorite() {
    const favorites = wx.getStorageSync('historyFavorites') || [];
    const id = this.data.item.id;
    const next = favorites.includes(id) ? favorites.filter((item) => item !== id) : favorites.concat(id);
    wx.setStorageSync('historyFavorites', next);
    this.setData({ isFavorite: next.includes(id) });
    wx.showToast({ title: next.includes(id) ? '已加入收藏' : '已取消收藏', icon: 'none' });
  },

  openMatrix() {
    wx.switchTab({ url: '/pages/matrix/matrix' });
  },

  openShareCard() {
    const item = this.data.item;
    if (!item) return;
    wx.navigateTo({ url: '/pages/share/share?id=' + item.id + '&type=' + this.data.itemType });
  },

  openRelated(e) {
    const id = e.currentTarget.dataset.id;
    if (id) wx.navigateTo({ url: '/pages/detail/detail?id=' + encodeURIComponent(id) + '&type=events' });
  },

  copySource() {
    const source = this.data.item && this.data.item.source;
    if (!source) return;
    wx.setClipboardData({
      data: source,
      success: () => wx.showToast({ title: '来源已复制', icon: 'none' })
    });
  },

  copySourceEntry(e) {
    const source = e.currentTarget.dataset.source;
    if (!source) return;
    wx.setClipboardData({
      data: source,
      success: () => wx.showToast({ title: '这条线索已复制', icon: 'none' })
    });
  },

  openTextbookLesson(e) {
    const path = e.currentTarget.dataset.path;
    if (path) wx.navigateTo({ url: path });
  },

  back() {
    if (getCurrentPages().length > 1) wx.navigateBack();
    else wx.switchTab({ url: '/pages/home/home' });
  }
});
