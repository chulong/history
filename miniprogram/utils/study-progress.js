// 学习进度与重温：首页和「我的」共用。
//
// 这两份数据原先只写在 profile.js 里，首页看不到，
// 导致学生每次想「接着上次读」都得先点进「我的」。
// 抽出来放这里，两边共用一份逻辑，避免各算各的算出不一样的数。

const textbooks = require('../data/textbook-index');

function lessonLocator(id) {
  for (const textbook of textbooks) {
    const lesson = textbook.lessons.find((item) => item.id === id);
    if (lesson) return { textbook, lesson };
  }
  return null;
}

function lessonPath(textbook, id) {
  return `/${textbook.packageRoot}/pages/lesson/lesson?id=${encodeURIComponent(id)}`;
}

// 读了多少 / 按册分布 / 接着读哪一课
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
        path: lessonPath(target, lesson.id),
        // 一课没读过的新用户，这里是「从哪开始」而不是「接着读」，
        // 文案得跟着变，否则一上来就说「接着读」很莫名其妙。
        fresh: totalFinished === 0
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
function buildReview(completedIds, limit) {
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
        path: lessonPath(found.textbook, id)
      };
    })
    .filter((item) => item && item.days >= 3)
    .sort((a, b) => b.days - a.days)
    .slice(0, limit || 5);
}

module.exports = { lessonLocator, buildProgress, buildReview };
