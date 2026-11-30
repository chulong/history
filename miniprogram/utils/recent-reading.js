const STORAGE_KEY = 'historyRecentReads';
const MAX_ITEMS = 8;

function record(entry) {
  if (!entry || !entry.id || !entry.path) return;
  const previous = wx.getStorageSync(STORAGE_KEY) || [];
  const next = [{
    id: entry.id,
    type: entry.type || 'events',
    title: entry.title || '历史线索',
    period: entry.period || '',
    path: entry.path,
    visitedAt: Date.now()
  }].concat(previous.filter((item) => item.path !== entry.path)).slice(0, MAX_ITEMS);
  wx.setStorageSync(STORAGE_KEY, next);
}

function list() {
  return wx.getStorageSync(STORAGE_KEY) || [];
}

module.exports = { record, list };
