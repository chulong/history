// 每日一问：从已有的 30 条问题型内容里，按日期轮换一条推到首页。
//
// 为什么要有：考古 13 条、专题 13 条、古人一天 4 条都写好了，
// 但之前全挤在「换个角度，继续探索历史」一张卡后面，基本没人点到。
// 内容已经在仓库里，缺的只是露出。
//
// 为什么用日期取模而不是随机：
// 1) 随机会出现「同一天刷新两次看到不同内容」，像在抽奖而不是像一份日课；
// 2) 纯前端没有后端下发，取模是唯一能保证「同一天所有人看到同一条、
//    且明天一定会换」的办法；
// 3) 可预测也意味着可测试——给定日期就能断言出哪一条。

const topics = require('../data/history-topics');
const archaeology = require('../data/history-archaeology');
const days = require('../data/history-days');

// 三类合并。顺序固定，否则取模结果会随 require 顺序漂移。
const POOL = [
  ...Object.values(topics).map((item) => ({ item, collection: 'questions', kind: '问题专题' })),
  ...Object.values(archaeology).map((item) => ({ item, collection: 'archaeology', kind: '考古发现' })),
  ...Object.values(days).map((item) => ({ item, collection: 'days', kind: '古人一天' }))
].filter((entry) => entry.item && entry.item.id && entry.item.question);

// 从 2024-01-01 起算的天数。用本地日期而不是 UTC，
// 否则中国时区在每天早上 8 点前会看到「昨天」的内容。
function dayNumber(date) {
  const d = date || new Date();
  const local = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.floor(local.getTime() / 86400000);
}

function pickForDate(date) {
  if (!POOL.length) return null;
  const entry = POOL[dayNumber(date) % POOL.length];
  const { item, collection, kind } = entry;
  return {
    id: item.id,
    kind,
    region: item.region || '',
    question: item.question,
    summary: item.summary || '',
    path: `/pages/topics/topics?collection=${collection}&id=${encodeURIComponent(item.id)}`
  };
}

module.exports = { pickForDate, poolSize: POOL.length };
