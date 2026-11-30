const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const history = require("./miniprogram/data/history.js");
const extras = require("./pc-extras.js");
const textbooks = require("./textbook-catalog.js");
const studyGuide = require("./textbook-study-guide.js");
const textbookSourceIndex = require("./textbook-source-index.json");
const lessonConnections = require("./lesson-connections.js");
const lessonDepthNotes = require("./lesson-depth-notes.js");
const lessonExpansionFiles = fs.readdirSync(__dirname)
  .filter((file) => /^lesson-expansions(?:-book-\d{2})?\.js$/.test(file))
  .sort();
const lessonExpansions = Object.assign({}, ...lessonExpansionFiles.map((file) => require(path.join(__dirname, file))));
const lessonCuratedFiles = fs.readdirSync(__dirname)
  .filter((file) => /^lesson-curated-content-book-\d{2}\.js$/.test(file))
  .sort();
const lessonCuratedContent = Object.assign({}, ...lessonCuratedFiles.map((file) => require(path.join(__dirname, file))));
const lessonEnrichmentFiles = fs.readdirSync(__dirname)
  .filter((file) => /^lesson-enrichments-book-\d{2}\.js$/.test(file))
  .sort();
const lessonEnrichments = Object.assign({}, ...lessonEnrichmentFiles.map((file) => require(path.join(__dirname, file))));
const lessonContentRevisions = require("./lesson-content-revisions.js");
const lessonFocusedRevisions = require("./lesson-focused-revisions.js");
const lessonStudyGuideRevisions = require("./lesson-study-guide-revisions.js");
const lessonNarrativeRevisions = require("./lesson-narrative-revisions.js");
const lessonBook02Revisions = require("./lesson-book-02-revisions.js");
const lessonBook02DeepReading = require("./lesson-book-02-deep-reading.js");
const lessonDeepReadingRevisions = require("./lesson-deep-reading-revisions.js");
const lessonNarrativeFiles = fs.readdirSync(__dirname)
  .filter((file) => /^lesson-narratives-book-\d{2}\.js$/.test(file))
  .sort();
const lessonNarratives = Object.assign({}, ...lessonNarrativeFiles.map((file) => require(path.join(__dirname, file))));
const lessonExpandedContent = (lessonId) => {
  const core = lessonCuratedContent[lessonId] || [
    ...(lessonExpansions[lessonId] || []),
    ...(lessonConnections[lessonId] || []),
    ...(lessonDepthNotes[lessonId] || [])
  ];
  const items = [...core, ...(lessonEnrichments[lessonId] || [])].map((item, index) => ({
    ...item,
    ...(lessonContentRevisions[lessonId]?.[index] || {}),
    ...(lessonFocusedRevisions[lessonId]?.[index] || {}),
    ...(lessonBook02Revisions.content[lessonId]?.[index] || {})
  }));
  const contentOrder = lessonBook02DeepReading.order[lessonId];
  return contentOrder ? contentOrder.map((index) => items[index]).filter(Boolean) : items;
};
const generatedLessonNarrative = (lessonId, authoredNarrative = []) => {
  const items = lessonExpandedContent(lessonId);
  if (items.length < 4) return [];
  const groupSize = Math.ceil(items.length / 3);
  return [0, 1, 2].map((groupIndex) => {
    const start = groupIndex * groupSize;
    const group = items.slice(start, start + groupSize);
    if (!group.length) return null;
    return {
      title: authoredNarrative[groupIndex]?.title || group[0].title,
      summary: authoredNarrative[groupIndex]?.body || '',
      items: group.map((item, itemIndex) => ({
        ...item,
        index: start + itemIndex
      }))
    };
  }).filter(Boolean);
};
const cleanTopics = (topics) => (topics || []).filter((topic) =>
  !/联系方式|课后活动知识拓展|历史纵横历史纵横|唐戴帷帽|阿拉伯数字是阿拉伯人对|《农政全书》也是有关国计民生的科|随着交通设施的改善和人民生|故宫博物院为什么把养|中国古代的赋役制度学习聚焦/.test(topic)
);
const root = __dirname;
const files = {
  "/": ["pc-preview.html", "text/html; charset=utf-8"],
  "/pc-preview.html": ["pc-preview.html", "text/html; charset=utf-8"],
  "/pc-preview.css": ["pc-preview.css", "text/css; charset=utf-8"],
  "/pc-preview.js": ["pc-preview.js", "text/javascript; charset=utf-8"]
};
const order = {
  china: {
    "pc-liangzhu": -2800, "oracle-bones": -1250, "pc-zhou": -1046, "pc-eastern-zhou": -770,
    "qin-unification": -221, "pc-han-foundation": -202, "zhang-qian": -138, "paper-making": 105,
    "pc-three-kingdoms": 220, "pc-sui": 589, "pc-tang-foundation": 618, "an-shi": 755,
    "pc-song": 960, "pc-opium": 1840, "pc-xinhai": 1911, "pc-prc": 1949
  },
  world: {
    "pc-sumer-writing": -3200, "hammurabi": -1750, "pc-persia": -550, "rome-republic": -509,
    "athens-reform": -508, "alexander": -334, "pc-roman-empire": -27, "western-rome": 476,
    "pc-hijra": 622, "pc-crusade": 1096, "pc-black-death": 1347, "pc-constantinople": 1453,
    "pc-reformation": 1517, "pc-industrial": 1760, "pc-french-rev": 1789, "pc-wwi": 1914, "pc-wwii-end": 1945
  }
};
const sortEvents = (line, list) => [...list].sort((a, b) => (a.sortYear ?? order[line][a.id] ?? 0) - (b.sortYear ?? order[line][b.id] ?? 0));
const server = http.createServer((request, response) => {
  const urlPath = new URL(request.url, "http://localhost").pathname;
  if (urlPath === "/api/history") {
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    response.end(JSON.stringify({
      chinaEvents: sortEvents("china", [...history.chinaEvents, ...extras.chinaEvents]),
      worldEvents: sortEvents("world", [...history.worldEvents, ...extras.worldEvents]),
      people: [...history.people, ...extras.people],
      books: [...history.books, ...extras.books],
      textbooks: textbooks.map((book) => ({
        ...book,
        lessons: book.lessons.map((lesson) => {
          const authoredNarrative = lessonBook02DeepReading.narrative[lesson.id] || lessonBook02Revisions.narrative[lesson.id] || lessonNarrativeRevisions[lesson.id] || lessonNarratives[lesson.id] || [];
          const generatedNarrative = generatedLessonNarrative(lesson.id, authoredNarrative);
          return {
            ...lesson,
            topics: cleanTopics(lesson.topics),
            sourcePages: textbookSourceIndex[lesson.id] || null,
            study: {
              ...(studyGuide[lesson.id] || {}),
              ...(lessonStudyGuideRevisions[lesson.id] || {}),
              ...(lessonBook02Revisions.guide[lesson.id] || {}),
              ...(lessonBook02DeepReading.guide[lesson.id] || {}),
              expanded: lessonExpandedContent(lesson.id),
              narrative: generatedNarrative.length ? generatedNarrative : authoredNarrative,
              narrativeDerived: generatedNarrative.length > 0,
              deepReading: lessonDeepReadingRevisions[lesson.id] || []
            }
          };
        })
      }))
    }));
    return;
  }
  const file = files[urlPath];
  if (!file) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
    return;
  }
  fs.readFile(path.join(root, file[0]), (error, data) => {
    if (error) {
      response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Preview file unavailable");
      return;
    }
    response.writeHead(200, { "Content-Type": file[1], "Cache-Control": "no-store" });
    response.end(data);
  });
});
const port = Number(process.env.PORT || 4188);
server.listen(port, "127.0.0.1", () => console.log(`历史刻度 PC 预览已启动：http://127.0.0.1:${port}`));
