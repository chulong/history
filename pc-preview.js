const state = { line: "china", index: 0, filter: "all", query: "", entity: null, selectedLesson: null, detailTab: "story", catalogLevel: "all", catalogBook: "book-01", catalogQuery: "" };
let history = { china: [], world: [] };
let catalogs = { people: [], books: [] };
let textbooks = [];
const lineMeta = {
  china: { title: "中国历史线", description: "从新石器时代到21世纪初，按年代串起代表性历史节点。", start: "约前3300年", end: "2001年" },
  world: { title: "世界历史线", description: "从早期城市文明到二战结束，查看世界史代表性节点。", start: "约前3400年", end: "1945年" }
};
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));
const events = () => history[state.line];
const activeEvent = () => events()[state.index];
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));
const sameEraAliases = {
  "希腊化时代": { people: ["托勒密埃及", "孔雀王朝"], books: [] },
  "西周": { people: [], books: ["周代"] },
  "东周": { people: ["春秋战国"], books: ["周代"] },
  "三国": { people: [], books: [] },
  "十字军东征": { people: ["中世纪欧洲"], books: [] },
  "黑死病时期": { people: ["中世纪欧洲"], books: [] },
  "工业革命": { people: [], books: ["苏格兰启蒙"] }
};
function linkedItems(event, type) {
  const aliases = sameEraAliases[event.period]?.[type] || [];
  return catalogs[type].filter((item) => item.period === event.period || aliases.includes(item.period));
}
function chronologyValue(year) {
  const text = String(year);
  const bce = text.match(/前(\\d+)(世纪)?/);
  if (bce) return bce[2] ? -(Number(bce[1]) * 100 - 50) : -Number(bce[1]);
  const ce = text.match(/(?:公元)?(\\d+)(?:年)?/);
  return ce ? Number(ce[1]) : 0;
}
function eventMatches(event, query) {
  if (!query) return true;
  const related = [...linkedItems(event, "people"), ...linkedItems(event, "books")];
  return [event.period, event.year, event.title, event.summary, event.detail, ...related.flatMap((item) => [item.name, item.summary])]
    .filter(Boolean).join(" ").toLowerCase().includes(query);
}
function matchingIndices() {
  const query = state.query.trim().toLowerCase();
  return events().map((event, index) => ({ event, index }))
    .filter(({ event }) => eventMatches(event, query)).map(({ index }) => index);
}
function selectEvent(index) {
  if (state.index === index && !state.entity) return;
  state.index = index;
  state.entity = null;
  state.selectedLesson = null;
  state.detailTab = "story";
  render();
}
function renderTimeline() {
  const list = events();
  const indices = matchingIndices();
  const meta = lineMeta[state.line];
  $("#lineTitle").textContent = meta.title;
  $("#lineDesc").textContent = meta.description;
  const visibleEvents = indices.map((index) => list[index]);
  const peopleCount = new Set(visibleEvents.flatMap((event) => linkedItems(event, "people").map((item) => item.id))).size;
  const booksCount = new Set(visibleEvents.flatMap((event) => linkedItems(event, "books").map((item) => item.id))).size;
  $("#count").textContent = state.query
    ? `${indices.length} 条匹配 · ${peopleCount} 位人物 · ${booksCount} 部著作`
    : `${indices.length} 个事件 · ${peopleCount} 位人物 · ${booksCount} 部著作`;
  $("#start").textContent = meta.start;
  $("#end").textContent = meta.end;

  if (!indices.length) {
    $("#years").innerHTML = "";
    $("#track").innerHTML = '<div class="empty">没有匹配的历史节点，试试人名、书名或时代名称。</div>';
    $("#periods").innerHTML = "";
    $("#range").disabled = true;
    $("#activePeriod").textContent = "";
    return;
  }
  $("#range").disabled = false;
  const columns = `repeat(${indices.length}, minmax(132px,1fr))`;
  const railWidth = Math.max($("#track").parentElement.clientWidth, indices.length * 132);
  $("#years").style.gridTemplateColumns = columns;
  $("#track").style.gridTemplateColumns = columns;
  $("#years").style.minWidth = railWidth + "px";
  $("#track").style.minWidth = railWidth + "px";
  if (!indices.includes(state.index)) state.index = indices[0];
  const position = indices.indexOf(state.index);
  $("#range").max = String(indices.length - 1);
  $("#range").value = String(position);
  $("#activePeriod").textContent = `正在浏览：${list[state.index].period}`;
  $("#years").innerHTML = indices.map((index) => `<span>${esc(list[index].year)}</span>`).join("");
  $("#track").innerHTML = indices.map((index) => {
    const event = list[index];
    return `<button class="node ${index === state.index ? "active" : ""}" data-index="${index}" aria-pressed="${index === state.index}">
      <i class="dot"></i><span class="node-date">${esc(event.year)}</span><span class="node-title">${esc(event.title)}</span>
    </button>`;
  }).join("");
  $("#periods").innerHTML = indices.map((index) => {
    const event = list[index];
    return `<button class="period ${index === state.index ? "active" : ""}" data-index="${index}">${esc(event.period)}</button>`;
  }).join("");
  $$(".node, .period").forEach((button) => button.addEventListener("click", () => selectEvent(Number(button.dataset.index))));
}
function renderMatrix() {
  const list = events();
  const indices = matchingIndices();
  const rows = state.filter === "all" ? ["events", "people", "books"] : [state.filter];
  const rowLabels = { events: "事件", people: "人物", books: "著作" };
  if (!indices.length) {
    $("#grid").innerHTML = '<div class="empty">搜索没有匹配项。</div>';
    return;
  }
  $("#grid").style.gridTemplateColumns = `88px repeat(${indices.length}, minmax(104px,1fr))`;
  const headers = indices.map((index) => `<div class="cell head ${index === state.index ? "current" : ""}">${esc(list[index].period)}</div>`).join("");
  const body = rows.map((row) => {
    const cells = indices.map((index) => {
      const event = list[index];
      if (row === "events") {
        return `<div class="cell"><button class="matrix-item event-item ${index === state.index && !state.entity ? "selected" : ""}" data-index="${index}">
          <b>${esc(event.title)}</b><small>${esc(event.year)}</small></button></div>`;
      }
      const items = linkedItems(event, row);
      if (!items.length) return '<div class="cell"><div class="empty">暂未收录</div></div>';
      return `<div class="cell">${items.map((item) => `<button class="matrix-item entity-item ${state.entity?.id === item.id ? "selected" : ""}" data-type="${row}" data-id="${esc(item.id)}">
        <b>${esc(item.name)}</b><small>${esc(item.period)} · ${row === "people" ? "人物条目" : "著作条目"}</small></button>`).join("")}</div>`;
    }).join("");
    return `<div class="cell row-name ${row}">${rowLabels[row]}</div>${cells}`;
  }).join("");
  $("#grid").innerHTML = `<div class="cell head">线索 / 时代</div>${headers}${body}`;
  $$(".event-item").forEach((button) => button.addEventListener("click", () => selectEvent(Number(button.dataset.index))));
  $$(".entity-item").forEach((button) => button.addEventListener("click", () => {
    state.entity = { type: button.dataset.type, id: button.dataset.id };
    state.selectedLesson = null;
    renderDetail();
    renderMatrix();
  }));
}
function eventTabs(event) {
  return [
    { id: "story", label: "事件经过", title: "发生了什么", body: event.detail || event.summary },
    { id: "context", label: "时代背景", title: "放回时代背景", body: event.context },
    { id: "timeline", label: "关键节点", title: "关键时间点", rows: event.keyTimeline || [] },
    { id: "meaning", label: "历史影响", title: "为什么值得记住", body: event.takeaway },
    { id: "source", label: "史料来源", title: "来源与说明", body: event.source }
  ];
}
function animateDetail(markup) {
  const detail = $("#detail");
  detail.classList.remove("is-updating");
  detail.innerHTML = markup;
  void detail.offsetWidth;
  detail.classList.add("is-updating");
  window.setTimeout(() => detail.classList.remove("is-updating"), 420);
}
function renderEntityDetail() {
  const { type, id } = state.entity;
  const list = catalogs[type] || [];
  const item = list.find((entry) => entry.id === id);
  if (!item) return;
  const label = type === "people" ? "人物" : "历史著作";
  const aliases = sameEraAliases;
  const matchingEvent = events().find((event) => event.period === item.period ||
    Object.entries(aliases).some(([period, map]) => (map[type] || []).includes(item.period) && event.period === period));
  const related = matchingEvent
    ? `<button class="related-event" data-open-index="${events().indexOf(matchingEvent)}">回到相关时代：${esc(matchingEvent.period)} · ${esc(matchingEvent.title)}</button>`
    : '<div class="related-note">这条样例目前没有对应的事件节点。</div>';
  animateDetail(`<div class="detail-top">
    <div class="detail-meta"><span class="detail-type">${label} · ${esc(item.period)}</span><button class="back-event" id="backToEvent">返回事件</button></div>
    <h2>${esc(item.name)}</h2><p class="entity-summary">${esc(item.summary)}</p>
  </div>
  <div class="detail-body entity-body">
    <section class="detail-section"><h3>${type === "people" ? "放回历史脉络" : "这部著作记录了什么"}</h3>
      <p>${type === "people" ? "先看人物所处的时代，再和左侧事件、同一时代的其他线索对照。" : "把著作放回成书时代和记述对象中读，注意它与事件发生年代可能不同。"}</p>
    </section>
    <section class="detail-section"><h3>继续沿时间探索</h3>${related}</section>
    <div class="source">${esc(item.source)}</div>
    <div class="entity-return"><button id="backToEventBottom">回到当前事件</button></div>
  </div>`);
  $("#backToEvent").addEventListener("click", () => { state.entity = null; renderDetail(); renderMatrix(); });
  $("#backToEventBottom").addEventListener("click", () => { state.entity = null; renderDetail(); renderMatrix(); });
  const relatedButton = $(".related-event");
  if (relatedButton) relatedButton.addEventListener("click", () => selectEvent(Number(relatedButton.dataset.openIndex)));
}
function renderEventDetail(event) {
  const tabs = eventTabs(event);
  if (!tabs.some((tab) => tab.id === state.detailTab)) state.detailTab = "story";
  const selected = tabs.find((tab) => tab.id === state.detailTab);
  const panel = selected.rows
    ? `<div class="time-list">${selected.rows.map((row) => `<div class="time-row"><b>${esc(row.year)}</b><span>${esc(row.text)}</span></div>`).join("")}</div>`
    : `<p>${esc(selected.body || "本条内容仍在整理中。")}</p>`;
  const related = [...linkedItems(event, "people").map((item) => ({ type: "people", item })),
    ...linkedItems(event, "books").map((item) => ({ type: "books", item }))];
  const relatedMarkup = related.length
    ? `<div class="related-list"><span>同一时代线索</span>${related.map(({ type, item }) => `<button class="related-chip" data-type="${type}" data-id="${esc(item.id)}">${esc(item.name)}</button>`).join("")}</div>`
    : "";
  animateDetail(`<div class="detail-top">
    <div class="detail-meta"><span class="detail-type">${state.line === "china" ? "中国历史" : "世界历史"} · ${esc(event.period)}</span><span class="detail-year">${esc(event.year)}</span></div>
    <h2>${esc(event.title)}</h2><div class="dates">${esc(event.dates)}</div><p class="summary">${esc(event.summary)}</p>
    <div class="listen"><button data-mode="quick">快速了解<small>约 10 分钟 · 主线梳理</small></button><button data-mode="deep">深度讲解<small>约 45 分钟 · 背景与影响</small></button></div>
  </div>
  <div class="detail-body">
    <div class="detail-tabs" role="tablist" aria-label="事件解读分层">${tabs.map((tab) => `<button role="tab" aria-selected="${tab.id === state.detailTab}" class="detail-tab ${tab.id === state.detailTab ? "active" : ""}" data-tab="${tab.id}">${tab.label}</button>`).join("")}</div>
    <section class="detail-section tab-panel" role="tabpanel"><h3>${selected.title}</h3>${panel}</section>
    ${relatedMarkup}
  </div>`);
  $$(".detail-tab").forEach((button) => button.addEventListener("click", () => {
    state.detailTab = button.dataset.tab;
    renderEventDetail(event);
  }));
  $$(".related-chip").forEach((button) => button.addEventListener("click", () => {
    state.entity = { type: button.dataset.type, id: button.dataset.id };
    state.selectedLesson = null;
    renderDetail();
    renderMatrix();
  }));
  $$(".listen button").forEach((button) => button.addEventListener("click", () => openPlayer(button.dataset.mode, event)));
}

function shortBookLabel(book) {
  if (book.level === "初中") {
    const grade = ({ "七年级": "七", "八年级": "八", "九年级": "九" })[book.grade] || "";
    return grade + (book.title.includes("上册") ? "上" : "下");
  }
  if (book.title.includes("纲要")) return book.title.endsWith("上）") ? "纲要上" : "纲要下";
  const number = book.title.match(/必修([1-3])/);
  return number ? "选必" + number[1] : book.title;
}
function lessonCards(items) {
  return items.map(function(entry) {
    const book = entry.book, lesson = entry.lesson;
    const study = lesson.study || {};
    const knowledgeCount = (study.expanded || []).length;
    const lessonMeta = knowledgeCount
      ? knowledgeCount + ' 个知识环节 · 按原书页码整理'
      : '按原书页码整理';
    return '<button class="lesson-card" data-book="' + esc(book.id) + '" data-lesson="' + esc(lesson.id) + '">' +
      '<span class="lesson-card-no">' + esc(lesson.label) + '</span><b>' + esc(lesson.title) + '</b>' +
      '<small>知识主线 · ' + esc(study.summary || lesson.unit || "按时代建立联系") + '</small>' +
      '<span class="lesson-card-meta">' + esc(lessonMeta) + '</span></button>';
  }).join("");
}
function bindLessonCards() {
  $$(".lesson-card").forEach((button) => button.addEventListener("click", () => {
    state.selectedLesson = { bookId: button.dataset.book, lessonId: button.dataset.lesson };
    state.entity = null;
    renderDetail();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }));
}
function renderCatalog() {
  if (!textbooks.length) return;
  const visibleBooks = textbooks.filter((book) => state.catalogLevel === "all" || book.level === state.catalogLevel);
  if (!visibleBooks.some((book) => book.id === state.catalogBook)) state.catalogBook = visibleBooks[0] ? visibleBooks[0].id : "";
  $("#bookTabs").innerHTML = visibleBooks.map(function(book) {
    const active = book.id === state.catalogBook && !state.catalogQuery;
    return '<button class="book-tab ' + (active ? "active" : "") + '" role="tab" aria-selected="' + active +
      '" data-book="' + esc(book.id) + '" title="' + esc(book.title) + '"><span>' + esc(shortBookLabel(book)) +
      '</span><small>' + book.lessons.length + '条</small></button>';
  }).join("");
  $$(".book-tab").forEach((button) => button.addEventListener("click", () => {
    state.catalogBook = button.dataset.book;
    state.catalogQuery = "";
    $("#catalogSearch").value = "";
    renderCatalog();
  }));
  const query = state.catalogQuery.trim().toLowerCase();
  if (query) {
    const matches = [];
    visibleBooks.forEach((book) => book.lessons.forEach((lesson) => {
      const study = lesson.study || {};
      const searchable = [book.title, book.grade, lesson.unit, lesson.label, lesson.title,
        ...(lesson.topics || []), study.summary, ...(study.keyPoints || []),
        ...(study.expanded || []).flatMap((item) => [item.title, item.body]), study.selfCheck]
        .filter(Boolean).join(" ").toLowerCase();
      if (searchable.includes(query)) matches.push({ book: book, lesson: lesson });
    }));
    const total = textbooks.reduce((sum, book) => sum + book.lessons.length, 0);
    $("#catalogCount").textContent = matches.length + " 条匹配 · 共 " + total + " 条";
    $("#catalogBookInfo").innerHTML = '<div class="catalog-search-meta"><b>跨册搜索结果</b><span>已在' +
      (state.catalogLevel === "all" ? "全部教材" : state.catalogLevel) + '中查找课名、单元和学习卡内容</span></div>';
    if (!matches.length) {
      $("#lessonIndex").innerHTML = '<div class="catalog-empty">没有找到匹配课次，试试更短的关键词。</div>';
      return;
    }
    const groups = [];
    matches.forEach((entry) => {
      let group = groups.find((item) => item.book.id === entry.book.id);
      if (!group) { group = { book: entry.book, lessons: [] }; groups.push(group); }
      group.lessons.push(entry);
    });
    $("#lessonIndex").innerHTML = groups.map((group) => '<section class="catalog-result-book"><h3>' +
      esc(group.book.title) + '<small>' + group.lessons.length + ' 条</small></h3><div class="lesson-grid">' +
      lessonCards(group.lessons) + '</div></section>').join("");
    bindLessonCards();
    return;
  }
  const book = visibleBooks.find((entry) => entry.id === state.catalogBook);
  if (!book) return;
  const total = textbooks.reduce((sum, item) => sum + item.lessons.length, 0);
  $("#catalogCount").textContent = textbooks.length + " 册 · " + total + " 张学习卡";
  $("#catalogBookInfo").innerHTML = '<div class="catalog-book-heading"><div><b>' + esc(book.title) +
    '</b><span>' + esc(book.level) + ' · ' + esc(book.track) + ' · ' + book.lessons.length + ' 个课次与活动</span></div></div>' +
    '<div class="unit-chips">' + book.units.map((unit) => '<span>' + esc(unit.title) + '</span>').join("") + '</div>';
  const groups = [];
  book.lessons.forEach((lesson) => {
    const unit = lesson.unit || "其他课次";
    let group = groups.find((item) => item.unit === unit);
    if (!group) { group = { unit: unit, items: [] }; groups.push(group); }
    group.items.push({ book: book, lesson: lesson });
  });
  $("#lessonIndex").innerHTML = groups.map((group) => '<section class="unit-group"><div class="unit-heading"><h3>' +
    esc(group.unit) + '</h3><span>' + group.items.length + ' 项</span></div><div class="lesson-grid">' +
    lessonCards(group.items) + '</div></section>').join("");
  bindLessonCards();
}
function textbookBookLabel(book) {
  return String(book?.title || "历史教材").replace(/\s*[·]\s*/g, " · ");
}
function lessonSourcePagesMarkup(book, sourcePages) {
  const pageStart = Number(sourcePages?.printStart);
  const pageEnd = Number(sourcePages?.printEnd);
  const pageRange = Number.isFinite(pageStart) && Number.isFinite(pageEnd)
    ? (pageStart === pageEnd ? '原书第 ' + pageStart + ' 页' : '原书第 ' + pageStart + '—' + pageEnd + ' 页')
    : '本课原书页码待核';
  return '<section class="source-page-card"><div class="source-page-card__heading"><b>教材来源与页码</b><span>本课依据</span></div>' +
    '<p>统编版 · 人民教育出版社 · ' + esc(textbookBookLabel(book)) + ' · ' + esc(pageRange) + '</p>' +
    '<p class="source-page-card__note">学习卡依据教材内容整理，按原书印刷页码标注出处。</p></section>';
}
function lessonMaterialGuideMarkup(book, lesson, sourcePages) {
  return '<section class="lesson-material" id="lesson-material"><div class="lesson-material__head"><div><span class="kicker">BASED ON THE TEXTBOOK</span><h3>教材内容依据</h3></div><span>逐课整理</span></div>' +
    '<p class="lesson-material__note">本课内容依据教材正文、相关史事、材料研读、问题思考、课后活动和知识拓展整理。</p>' +
    lessonSourcePagesMarkup(book, sourcePages) + '</section>';
}

const lessonChronologies = {
  "book-09-l05": [
    { period: "先秦", scope: "西周—战国", selection: "世官 · 荐举 · 军功", oversight: "尚未单列", selectionDetail: "西周至春秋，官位多由贵族世袭；战国时期，荐举贤能和军功授爵成为补充。", oversightDetail: "本课把考核与监察制度的线索集中呈现在秦汉及其后的官僚体系中。" },
    { period: "秦汉", scope: "秦—两汉", selection: "以吏为师 · 察举", oversight: "上计 · 刺史", selectionDetail: "秦以学习律令、‘以吏为师’选官；汉代发展察举、征辟，常科与特科并行。", oversightDetail: "秦汉以计簿考核地方政务，汉武帝设置州刺史巡察郡国。" },
    { period: "魏晋", scope: "魏晋南北朝", selection: "九品中正", oversight: "门第影响加深", selectionDetail: "220年曹魏实行九品中正制，由中正按家世、道德与才能评定九品；后期门第影响渐重。", oversightDetail: "选拔标准逐渐受门阀影响，反映出制度运行与社会结构之间的拉扯。" },
    { period: "隋唐", scope: "隋—唐", selection: "分科考试 · 科举", oversight: "吏部考课 · 御史台", selectionDetail: "隋唐科举以分科考试选人，扩大了通过考试进入官僚体系的渠道；考试后仍有吏部选任。", oversightDetail: "吏部考核官员，御史台及道监察地方，选拔与监督共同支撑官僚行政。" },
    { period: "宋元", scope: "宋—元", selection: "科举继续发展", oversight: "台谏合一", selectionDetail: "宋代科举逐渐趋向不问家世；元代1313年下诏恢复科举，但制度运行时有中断。", oversightDetail: "宋代御史与谏官职责逐渐合一，形成台谏合一的监督方式。" },
    { period: "明清", scope: "明—清", selection: "乡试 · 会试 · 殿试", oversight: "考满 · 京察 · 大计", selectionDetail: "明清科举以乡试、会试、殿试为主要路径；明代还通过南北卷调节地域录取。", oversightDetail: "明代以考满、考察管理官员；清代定期京察和大计，并由都察院、六科监察百官。" }
  ]
};

function lessonChronicleMarkup(items) {
  const stageMarkup = items.map((item, index) => '<button class="chronicle-marker' + (index === 0 ? ' is-active' : '') + '" data-chronicle-index="' + index + '" aria-pressed="' + (index === 0 ? 'true' : 'false') + '"><small>' + esc(item.scope) + '</small><b>' + esc(item.period) + '</b></button>').join('');
  const laneMarkup = (key, title, laneClass) => '<div class="chronicle-lane ' + laneClass + '"><div class="chronicle-lane__label"><small>' + (laneClass.includes('selection') ? '01' : '02') + '</small><b>' + title + '</b></div><div class="chronicle-lane__cells">' + items.map((item, index) => '<div class="chronicle-cell' + (index === 0 ? ' is-active' : '') + '" data-chronicle-index="' + index + '"><span>' + esc(item[key]) + '</span></div>').join('') + '</div></div>';
  return '<section class="lesson-chronicle" id="lesson-chronicle"><div class="chronicle-heading"><div><span>INSTITUTIONS THROUGH TIME</span><h3>选官与监察，如何走过千年</h3><p>拖动时间游标，对照选拔方式与官员监督的变化。</p></div><div class="chronicle-count"><b>02</b><span>条制度线</span></div></div><div class="chronicle-scroller"><div class="chronicle-board"><div class="chronicle-axis-row"><div class="chronicle-axis-title"><small>历史阶段</small><b>由左向右</b></div><div class="chronicle-markers">' + stageMarkup + '</div></div>' +
    laneMarkup('selection', '选官方式', 'chronicle-lane--selection') + laneMarkup('oversight', '考核与监察', 'chronicle-lane--oversight') +
    '</div></div><div class="chronicle-reading" aria-live="polite"><div class="chronicle-reading__index"><small id="chronicleIndex">STAGE 01 / 06</small><b id="chroniclePeriod">先秦</b><span id="chronicleScope">西周—战国</span></div><div class="chronicle-reading__body"><h4 id="chronicleHeadline">从世袭走向举荐</h4><div class="chronicle-reading__columns"><article><small>选官方式</small><p id="chronicleSelectionDetail">' + esc(items[0].selectionDetail) + '</p></article><article><small>考核与监察</small><p id="chronicleOversightDetail">' + esc(items[0].oversightDetail) + '</p></article></div></div></div><label class="chronicle-scrubber"><span>拖动年代</span><input id="lessonChronicleRange" type="range" min="0" max="' + (items.length - 1) + '" value="0" aria-label="拖动查看选官制度的历史变化"><span>共 ' + items.length + ' 个阶段</span></label></section>';
}

function updateLessonChronicle(items, index) {
  const nextIndex = Math.max(0, Math.min(items.length - 1, Number(index) || 0));
  const item = items[nextIndex];
  $$('.chronicle-marker').forEach((marker) => {
    const active = Number(marker.dataset.chronicleIndex) === nextIndex;
    marker.classList.toggle('is-active', active);
    marker.setAttribute('aria-pressed', String(active));
  });
  $$('.chronicle-cell').forEach((cell) => cell.classList.toggle('is-active', Number(cell.dataset.chronicleIndex) === nextIndex));
  $('#chronicleIndex').textContent = 'STAGE ' + String(nextIndex + 1).padStart(2, '0') + ' / ' + String(items.length).padStart(2, '0');
  $('#chroniclePeriod').textContent = item.period;
  $('#chronicleScope').textContent = item.scope;
  $('#chronicleHeadline').textContent = item.selection;
  $('#chronicleSelectionDetail').textContent = item.selectionDetail;
  $('#chronicleOversightDetail').textContent = item.oversightDetail;
}

function renderLessonDetail() {
  const book = textbooks.find((item) => item.id === state.selectedLesson.bookId);
  const lesson = book && book.lessons.find((item) => item.id === state.selectedLesson.lessonId);
  if (!book || !lesson) return;
  const unit = lesson.unit || "教材活动";
  const study = lesson.study || {};
  const sourcePages = lesson.sourcePages || null;
  const expanded = study.expanded || [];
  const narrative = study.narrative || [];
  const deepReading = study.deepReading || [];
  const topics = lesson.topics || [];
  const keyPoints = study.keyPoints || [];
  const lessonIndex = book.lessons.findIndex((item) => item.id === lesson.id);
  const lessonNumber = lessonIndex + 1;
  const chronologyItems = lessonChronologies[lesson.id] || [];
  const chronologyContent = chronologyItems.length ? lessonChronicleMarkup(chronologyItems) : '';
  const topicContent = topics.length
    ? '<div class="topic-chips lesson-topics"><span class="topic-label">本课线索</span>' + topics.map((topic) => '<span>' + esc(topic) + '</span>').join("") + '</div>'
    : '';
  const factItems = [
    ...(expanded.length ? [['' + expanded.length, '个知识环节']] : []),
    ...(keyPoints.length ? [['' + keyPoints.length, '个关键知识']] : []),
    ...(sourcePages?.printStart ? [['原书', '页码已标注']] : [])
  ];
  const lessonFacts = factItems.length
    ? '<div class="lesson-facts">' + factItems.map(([value, label]) => '<span><b>' + value + '</b> ' + label + '</span>').join('') + '</div>'
    : '';
  const fallbackSummary = lesson.kind === "活动课"
    ? "这是一节综合活动课，适合结合本册前后课次整理材料、观察历史联系并完成表达。"
    : "本课按教材原编排归入「" + unit + "」单元。";
  const pointContent = keyPoints.length
    ? '<ul class="study-points">' + keyPoints.map((point, index) =>
        '<li><span>' + (index + 1) + '</span><p>' + esc(point) + '</p></li>').join("") + '</ul>'
    : '<p>本课重点可结合教材小标题和单元主题继续补充。</p>';
  const questionContent = study.selfCheck
    ? '<div class="study-question"><small>想一想</small><p>' + esc(study.selfCheck) + '</p></div>'
    : '';
  const narrativeDerived = Boolean(study.narrativeDerived);
  const expandedContent = narrativeDerived
    ? ''
    : expanded.length
      ? '<section class="knowledge-expansion" id="lesson-knowledge"><h3><span>教材知识梳理</span><small>' + expanded.length + ' 个知识环节</small></h3><div class="expansion-list">' +
        expanded.map((item, index) => '<article id="knowledge-item-' + (index + 1) + '"><small>知识环节 ' + String(index + 1).padStart(2, '0') + '</small><b>' + esc(item.title) + '</b><p>' + esc(item.body) + '</p></article>').join("") +
        '</div></section>'
      : '';
  const narrativeContent = narrative.length
    ? '<section class="lesson-narrative' + (narrativeDerived ? ' lesson-narrative--derived' : '') + '" id="lesson-narrative"><h3><span>' + (narrativeDerived ? '本课完整梳理' : '本课知识脉络') + '</span><small>' + (narrativeDerived ? expanded.length + ' 个知识环节 · ' + narrative.length + ' 条脉络' : narrative.length + ' 条阅读线索') + '</small></h3><div class="narrative-list">' +
      (narrativeDerived
        ? narrative.map((group, groupIndex) => '<article class="narrative-group"><small>脉络 ' + String(groupIndex + 1).padStart(2, '0') + '</small><b>' + esc(group.title) + '</b>' + (group.summary ? '<p>' + esc(group.summary) + '</p>' : '') + '<div class="narrative-group__items">' +
            group.items.map((item) => '<section class="narrative-knowledge-item" id="knowledge-item-' + (item.index + 1) + '"><small>知识环节 ' + String(item.index + 1).padStart(2, '0') + '</small><b>' + esc(item.title) + '</b><p>' + esc(item.body) + '</p></section>').join("") +
          '</div></article>').join("")
        : narrative.map((item, index) => '<article><small>脉络 ' + String(index + 1).padStart(2, '0') + '</small><b>' + esc(item.title) + '</b><p>' + esc(item.body) + '</p></article>').join("")) +
      '</div></section>'
    : '';
  const deepReadingContent = deepReading.length
    ? '<section class="lesson-deep-reading" id="lesson-deep-reading"><h3><span>深入理解</span><small>把背景、变化和影响连起来</small></h3><div class="deep-reading-list">' +
      deepReading.map((item) => '<article><small>' + esc(item.stage) + '</small><b>' + esc(item.title) + '</b><p>' + esc(item.body) + '</p></article>').join('') +
      '</div></section>'
    : '';
  const lessonOutline = [
    ...(chronologyItems.length ? [['lesson-chronicle', '制度时间轴']] : []),
    ...(book.lessons.length > 1 ? [['lesson-context', '本册课程']] : []),
    ...(narrative.length ? [["lesson-narrative", narrativeDerived ? "本课完整梳理" : "本课知识脉络"]] : []),
    ...(deepReading.length ? [["lesson-deep-reading", "深入理解"]] : []),
    ...(!narrativeDerived && expanded.length ? [["lesson-knowledge", "教材知识梳理"]] : []),
    ["lesson-keypoints", "关键知识"],
    ["lesson-material", "教材材料导读"]
  ];
  const outline = lessonOutline.map(([id, label]) => '<a href="#' + id + '">' + label + '</a>').join("");
  const neighboringLessons = [
    { item: book.lessons[lessonIndex - 1], label: '上一课' },
    { item: book.lessons[lessonIndex + 1], label: '下一课' },
  ].filter((entry) => entry.item);
  const connectionContent = neighboringLessons.length
    ? '<section class="lesson-connections lesson-route" id="lesson-context"><div class="lesson-route__head"><div><span>COURSE PATH</span><h3>本册课程脉络</h3></div><small>第 ' + lessonNumber + ' 课 · 共 ' + book.lessons.length + ' 课</small></div><div class="lesson-route__track">' +
      (book.lessons[lessonIndex - 1] ? '<button class="course-link lesson-route__node" data-book="' + esc(book.id) + '" data-lesson="' + esc(book.lessons[lessonIndex - 1].id) + '"><small>上一课</small><b>' + esc(book.lessons[lessonIndex - 1].title) + '</b><span>' + esc(book.lessons[lessonIndex - 1].unit || '') + '</span></button>' : '') +
      '<div class="lesson-route__node is-current" aria-current="step"><small>正在学习 · 第 ' + lessonNumber + ' 课</small><b>' + esc(lesson.title) + '</b><span>' + esc(unit) + '</span></div>' +
      (book.lessons[lessonIndex + 1] ? '<button class="course-link lesson-route__node" data-book="' + esc(book.id) + '" data-lesson="' + esc(book.lessons[lessonIndex + 1].id) + '"><small>下一课</small><b>' + esc(book.lessons[lessonIndex + 1].title) + '</b><span>' + esc(book.lessons[lessonIndex + 1].unit || '') + '</span></button>' : '') +
      '</div></section>'
    : '';
  animateDetail('<div class="lesson-reader"><header class="detail-top lesson-hero"><div class="detail-meta"><div class="lesson-hero__identity"><span class="detail-type">' +
    esc(book.level) + '历史教材</span><span class="lesson-hero__book">' + esc(book.title) + '</span></div><button class="back-event" id="backToTimeline">回到时间线 <span aria-hidden="true">↗</span></button></div>' +
    '<div class="lesson-hero__main"><div class="lesson-hero__copy"><span class="lesson-hero__eyebrow">HISTORY LESSON · 教材精读</span><h2>' + esc(lesson.title) + '</h2><div class="dates"><span>' + esc(lesson.label) + '</span><i></i><span>' + esc(unit) +
    '</span></div><p class="summary">' + esc(study.summary || fallbackSummary) + '</p>' + lessonFacts + topicContent +
    (sourcePages?.printStart ? '<span class="source-range">原书第 ' + esc(sourcePages.printStart) + (sourcePages.printEnd && sourcePages.printEnd !== sourcePages.printStart ? '—' + esc(sourcePages.printEnd) : '') + ' 页</span>' : '') +
    '</div><div class="lesson-hero__seal" aria-label="本册第 ' + lessonNumber + ' 课"><span>LESSON</span><strong>' + String(lessonNumber).padStart(2, '0') + '</strong><i></i><small>本册第 ' + lessonNumber + ' 课</small><em>OF ' + book.lessons.length + '</em></div></div></header>' +
    '<nav class="lesson-outline" aria-label="本课内容导航">' + outline + '</nav>' +
    chronologyContent +
    connectionContent +
    '<div class="detail-body">' +
    narrativeContent +
    deepReadingContent +
    expandedContent +
    '<section class="detail-section" id="lesson-keypoints"><h3>关键知识</h3>' + pointContent + '</section>' +
    (questionContent ? '<section class="detail-section">' + questionContent + '</section>' : '') +
    lessonMaterialGuideMarkup(book, lesson, sourcePages) +
    '<div class="entity-return"><button id="backToCatalog">返回教材目录</button></div></div></div>');
  $("#backToTimeline").addEventListener("click", () => {
    state.selectedLesson = null;
    renderDetail();
    $("#timeline").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("#backToCatalog").addEventListener("click", () => {
    state.selectedLesson = null;
    state.entity = null;
    renderDetail();
    $("#catalog").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $$(".course-link").forEach((button) => button.addEventListener("click", () => {
    state.selectedLesson = { bookId: button.dataset.book, lessonId: button.dataset.lesson };
    state.entity = null;
    renderDetail();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }));
  if (chronologyItems.length) {
    const chronologyRange = $("#lessonChronicleRange");
    $$(".chronicle-marker").forEach((marker) => marker.addEventListener("click", () => {
      chronologyRange.value = marker.dataset.chronicleIndex;
      updateLessonChronicle(chronologyItems, chronologyRange.value);
    }));
    chronologyRange.addEventListener("input", () => updateLessonChronicle(chronologyItems, chronologyRange.value));
  }
}
function renderDetail() {
  const readerOpen = Boolean(state.selectedLesson);
  $("#timeline").classList.toggle("lesson-reader-open", readerOpen);
  document.body.classList.toggle("reading-mode", readerOpen);
  if (state.selectedLesson) {
    renderLessonDetail();
    return;
  }
  if (state.entity) {
    renderEntityDetail();
    return;
  }
  const event = activeEvent();
  if (!event) {
    animateDetail('<div class="empty-detail">选择一个时间节点，查看事件的经过、背景、影响与史料。</div>');
    return;
  }
  renderEventDetail(event);
}
function openPlayer(mode, event) {
  $("#playerTitle").textContent = event.title;
  $("#playerText").textContent = mode === "quick"
    ? "10 分钟速听录音尚未接入；当前先提供分段文字主线。"
    : "深度讲解录音尚未接入；当前可逐层查看背景、节点、影响与来源。";
  $("#player").hidden = false;
}
function render() {
  $$(".line").forEach((button) => {
    const active = button.dataset.line === state.line;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  $$(".filter").forEach((button) => {
    const active = button.dataset.filter === state.filter;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  renderTimeline();
  renderCatalog();
  renderMatrix();
  renderDetail();
}
$$(".line").forEach((button) => button.addEventListener("click", () => {
  state.line = button.dataset.line;
  state.index = 0;
  state.entity = null;
  state.selectedLesson = null;
  state.detailTab = "story";
  state.query = "";
  $("#search").value = "";
  $("#clear").hidden = true;
  render();
}));
$$(".filter").forEach((button) => button.addEventListener("click", () => {
  state.filter = button.dataset.filter;
  render();
}));

$$(".catalog-level").forEach((button) => button.addEventListener("click", () => {
  state.catalogLevel = button.dataset.level;
  $$(".catalog-level").forEach((item) => {
    const active = item.dataset.level === state.catalogLevel;
    item.classList.toggle("active", active);
    item.setAttribute("aria-pressed", String(active));
  });
  renderCatalog();
}));
$("#catalogSearch").addEventListener("input", (event) => {
  state.catalogQuery = event.target.value;
  renderCatalog();
});
$("#range").addEventListener("input", (event) => {
  const indices = matchingIndices();
  if (indices.length) selectEvent(indices[Number(event.target.value)]);
});
$("#search").addEventListener("input", (event) => {
  state.query = event.target.value;
  state.entity = null;
  $("#clear").hidden = !state.query;
  render();
});
$("#clear").addEventListener("click", () => {
  state.query = "";
  $("#search").value = "";
  $("#clear").hidden = true;
  render();
  $("#search").focus();
});
$("#close").addEventListener("click", () => { $("#player").hidden = true; });
$("#toTop").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
const topNavLinks = $$(".topbar nav a");
topNavLinks.forEach((link) => link.addEventListener("click", (event) => {
  const target = link.hash === "#timeline" ? $(".timeline") : document.querySelector(link.hash);
  if (!target) return;
  event.preventDefault();
  state.selectedLesson = null;
  state.entity = null;
  renderDetail();
  topNavLinks.forEach((item) => {
    const active = item === link;
    item.classList.toggle("active", active);
    if (active) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
  target.scrollIntoView({ behavior: "smooth", block: "start" });
}));

let draggingTrack = false;
let pendingX = null;
let dragFrame = 0;
const track = $("#track");
function previewAtX(clientX) {
  const indices = matchingIndices();
  if (!indices.length) return;
  const rect = track.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  const index = indices[Math.round(ratio * (indices.length - 1))];
  if (index !== state.index || state.entity) selectEvent(index);
}
track.addEventListener("pointerdown", (event) => {
  if (!matchingIndices().length) return;
  draggingTrack = true;
  track.classList.add("scrubbing");
  track.setPointerCapture(event.pointerId);
  previewAtX(event.clientX);
});
track.addEventListener("pointermove", (event) => {
  if (!draggingTrack) return;
  pendingX = event.clientX;
  if (!dragFrame) dragFrame = requestAnimationFrame(() => {
    dragFrame = 0;
    if (pendingX !== null) previewAtX(pendingX);
  });
});
function stopScrub() {
  draggingTrack = false;
  track.classList.remove("scrubbing");
  pendingX = null;
}
track.addEventListener("pointerup", stopScrub);
track.addEventListener("pointercancel", stopScrub);

async function initialize() {
  try {
    const response = await fetch("/api/history");
    if (!response.ok) throw new Error("history data unavailable");
    const data = await response.json();
    history = { china: data.chinaEvents, world: data.worldEvents };
    catalogs = { people: data.people, books: data.books };
    textbooks = data.textbooks || [];
    const params = new URLSearchParams(window.location.search);
    const requestedLessonId = params.get("lesson");
    const requestedBookId = params.get("book");
    const requestedBook = requestedLessonId && (
      textbooks.find((book) => book.id === requestedBookId && book.lessons.some((lesson) => lesson.id === requestedLessonId)) ||
      textbooks.find((book) => book.lessons.some((lesson) => lesson.id === requestedLessonId))
    );
    if (requestedBook) {
      state.selectedLesson = { bookId: requestedBook.id, lessonId: requestedLessonId };
      state.catalogBook = requestedBook.id;
      state.catalogLevel = requestedBook.level || "all";
    }
    render();
  } catch (error) {
    $("#count").textContent = "内容暂时无法读取";
    console.error(error);
  }
}
render();
initialize();
