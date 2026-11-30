const history = require('./history');
const textbooks = require('./textbook-index');
const historyTextbookLinks = require('./history-textbook-links');
const curriculumTimelineLinks = require('./curriculum-timeline-links');
const timelineTextbookCoverage = require('./timeline-textbook-coverage');
const allTextbookLinks = { ...historyTextbookLinks, ...curriculumTimelineLinks };

const lessonsById = {};
textbooks.forEach((book) => {
  book.lessons.forEach((lesson) => {
    lessonsById[lesson.id] = { ...lesson, book };
  });
});

function lessonIdsForHistoryItem(itemId) {
  if (allTextbookLinks[itemId]) return allTextbookLinks[itemId];
  return timelineTextbookCoverage.lessonIdsForEvent(history.findEvent(itemId));
}

function getTextbookLinksForHistoryItem(itemId) {
  return lessonIdsForHistoryItem(itemId).map((lessonId) => {
    const match = lessonsById[lessonId];
    if (!match) return null;
    return {
      id: match.id,
      title: match.title,
      bookTitle: match.book.title,
      bookSource: match.book.source,
      pageLabel: match.pageLabel || `教材第 ${match.page} 页`,
      packageRoot: match.book.packageRoot,
      path: `/${match.book.packageRoot}/pages/lesson/lesson?id=${encodeURIComponent(match.id)}`
    };
  }).filter(Boolean);
}

function getTextbookLinksForEvent(eventId) {
  return getTextbookLinksForHistoryItem(eventId);
}

function getHistoryLinksForLesson(lessonId) {
  const eventIds = Array.from(new Set([
    ...Object.keys(allTextbookLinks),
    ...history.eventsForLine('china').map((event) => event.id),
    ...history.eventsForLine('world').map((event) => event.id)
  ]));
  return eventIds
    .filter((eventId) => lessonIdsForHistoryItem(eventId).includes(lessonId))
    .map((itemId) => {
      const event = history.findEvent(itemId);
      if (event) {
        return {
          id: event.id,
          title: event.title,
          year: event.year || event.period,
          summary: event.summary,
          source: event.source,
          path: `/pages/detail/detail?id=${encodeURIComponent(event.id)}&type=events`
        };
      }

      const person = history.findCatalogItem('people', itemId);
      if (person) {
        return {
          id: person.id,
          title: person.name,
          year: person.period,
          summary: person.summary,
          source: person.source,
          path: `/pages/detail/detail?id=${encodeURIComponent(person.id)}&type=people`
        };
      }

      const book = history.findCatalogItem('books', itemId);
      if (book) {
        return {
          id: book.id,
          title: book.name,
          year: book.period,
          summary: book.summary,
          source: book.source,
          path: `/pages/detail/detail?id=${encodeURIComponent(book.id)}&type=books`
        };
      }

      return null;
    })
    .filter(Boolean);
}

module.exports = { getTextbookLinksForEvent, getTextbookLinksForHistoryItem, getHistoryLinksForLesson };
