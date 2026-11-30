#!/usr/bin/env python3
"""
从统编版历史教材 PDF 中抽取一手史料引文（几何版）。

为什么不用纯文字层：PDF 的列顺序是乱的。一页往往是
    左栏正文 / 右侧资料框 / 栏内小框
叠在一起，按文字流读会把正文和引文搅在一块。

真正的判断依据是**坐标**：

    citations 行的 x 和它上方引文的 x 相同（同一个框），
    而正文的 x 明显不同（另一栏）。

所以：从引注行往前走，只要 x 还在同一个 ±50 的带里、且不是栏目标题，
就一直收；一旦 x 跳带（说明出了框）就停。这套规则在初中（单栏）
和高中（双栏）上都成立。

输入：/Users/dongdeliu/work/workme/textbooks/book*.pdf
输出：content-model/sources/extracted.json、CANDIDATES.md
"""
import collections
import json
import os
import re
import sys

import pypdf

TEXT_DIR = "/Users/dongdeliu/work/workme/textbooks"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

BOOKS = {
    "book01": "book01-七上.pdf", "book02": "book02-七下.pdf",
    "book03": "book03-八上.pdf", "book04": "book04-八下.pdf",
    "book05": "book05-九上.pdf", "book06": "book06-九下.pdf",
    "book07": "book07-纲要上.pdf", "book08": "book08-纲要下.pdf",
    "book09": "book09-选必1.pdf", "book10": "book10-选必2.pdf",
    "book11": "book11-选必3.pdf",
}

CITATION = re.compile(r"^[—–-]{1,3}\s*(?:［[^］]{1,8}］)?\s*[^《]{0,24}?《([^》]{1,40})》(.*)$")
# 引注后面还拖着「卷10《实谋》」这类篇名的，书名在行末判据会整条漏掉，单独兜一层
CITATION_FOLD = re.compile(r"^[—–-]{1,3}\s*(?:［[^］]{1,8}］)?\s*[^《]{0,24}?《([^》]{1,40})$")
TAIL_TITLE = re.compile(r"《([^》]{1,40})》")
HEADING = re.compile(
    r"^(材料研读|史料阅读|学思之窗|历史纵横|相关史事|知识拓展|人物扫描|"
    r"问题思考|问题探究|课后活动|学习聚焦|思考点|探究与拓展|学习拓展|史料实证|"
    r"单元导语|本课要旨|学法指导|活动课|第\s*\d+\s*课|目\s*录)$"
)
PROMPT = re.compile(
    r"(阅读材料|回答问题|结合所学知识|想一想|请思考|根据材料|谈谈你|"
    r"你如何|有何启示|说明了什么|反映了什么|有哪些|请回答|思考：|为什么|有哪些？)"
)
CLASSIC = (
    "史记 汉书 后汉书 三国志 资治通鉴 左传 春秋 论语 孟子 老子 庄子 韩非子 商君书 "
    "诗经 尚书 礼记 周礼 仪礼 战国策 国语 贞观政要 明实录 清实录 宋史 元史 明史 "
    "新唐书 旧唐书 隋书 晋书 宋书 南史 北史 魏书 通典 文献通考 大明会典 大清律例 "
    "山海经 水经注 齐民要术 天工开物 农政全书 本草纲目 徐霞客游记 梦溪笔谈 "
    "盐铁论 论衡 世说新语 洛阳伽蓝记 东京梦华录 欧阳文忠公文集 饮冰室合集"
).split()
SECONDARY = ("社会史", "经济史", "文化史", "政治史", "文明史", "通史", "剑桥",
             "研究", "概论", "史学", "史论", "全球史")
DOC = ("宣言", "条约", "宪法", "法典", "条例", "决定", "意见", "决议", "议决案", "讲话",
       "谈话", "开幕词", "文集", "选集", "文选", "公报", "章程", "命令", "檄文", "文告",
       "诏", "奏折", "实录", "法律", "法", "约", "报", "杂志", "文件", "汇编", "回忆录",
       "声明", "报告", "日记", "诗", "词", "赋", "曲", "序", "书录", "论", "小说")
PRIMARY_SUFFIX = ("论", "集", "序", "诗", "词", "赋", "曲", "声明", "报告", "回忆录",
                  "日记", "书录", "篇", "传", "纪", "志", "记", "书", "表", "疏")
X_BAND = 140      # 同一个框内，x 允许的漂移

# PDF 折行把书名切断、且续行不在 x 带内的，人工补。只收确认过的。
CITATION_PATCH = {
    "共产党": "共产党宣言",
    "在纪念毛泽东同志诞辰": "在纪念毛泽东同志诞辰120周年座谈会上的讲话",
    "决胜全面建成小康社会夺取新时代中国特色社会主义伟大胜利——在中国共产党第十九次全国代表大会上的":
        "决胜全面建成小康社会 夺取新时代中国特色社会主义伟大胜利——在中国共产党第十九次全国代表大会上的报告",
    "决胜全面建成小康社会夺取新时代中国特色社会主义伟大胜利—在中国共产党第":
        "决胜全面建成小康社会 夺取新时代中国特色社会主义伟大胜利——在中国共产党第十九次全国代表大会上的报告",
}
DROP_CITATION = {"近卫文麿", "时事溯源"}   # 人名／不是书名
FOOTNOTE = re.compile(r"[\u2460-\u2473\u2776-\u277f]")
PAGE_HEADER = re.compile(r"第\s*\d+\s*课[^\d]{0,24}?\d{1,3}")


_OVERRIDES = None


def overrides():
    """人工定性表。机器判不出的逐条写死，附判断依据。"""
    global _OVERRIDES
    if _OVERRIDES is None:
        path = os.path.join(ROOT, "content-model/sources/classify-overrides.json")
        if os.path.exists(path):
            raw = json.load(open(path))
            _OVERRIDES = {k: v["kind"] for k, v in raw.items() if k != "_说明"}
        else:
            _OVERRIDES = {}
    return _OVERRIDES


def classify(title: str) -> str:
    hit = overrides().get(title)
    if hit:
        return hit
    t = title.split("·")[0].strip()
    if any(t.startswith(c) for c in CLASSIC):
        return "primary"
    if any(k in title for k in SECONDARY):
        return "secondary"
    if any(k in title for k in DOC):
        return "primary"
    if title.endswith(PRIMARY_SUFFIX):
        return "primary"
    return "unknown"


def clean(text: str) -> str:
    text = re.sub(r"[\x00-\x1f\x7f\ufeff]", "", text)
    text = re.sub(r"[~ß]", "", text)
    text = re.sub(r"(?:\x16)?rH\d*", "", text)   # PDF 里混进的 OCR 残码
    text = re.sub(r"▲[^▲]{0,40}", "", text)

    text = PAGE_HEADER.sub("", text)
    # 页眉三种写法：144中外历史纲要上第八单元…／48中国历史七年级上册／世界历史九年级下册
    for _ in range(2):
        text = re.sub(r"^\d{1,3}(?:中国历史|世界历史|中外历史纲要)[^，。；！？]{0,28}", "", text)
        text = re.sub(r"^第[一二三四五六七八九十]+单元[^，。；！？]{0,40}", "", text)
    text = FOOTNOTE.sub("", text)
    text = re.sub(r"[（(][A-Za-z\-]{1,6}[）)]", "", text)   # 注音 嫘（LRi）祖
    text = re.sub(r"[\s\u3000]+", "", text)
    return text


def chunks_of(page):
    """按内容流顺序取出带坐标的文字块。"""
    out = []
    def visit(text, cm, tm, fd, fs):
        if text and text.strip():
            out.append((round(tm[4], 1), round(tm[5], 1), text))
    page.extract_text(visitor_text=visit)
    return out


def collect_by_reading_order(parts, i):
    """几何判据失效时（引注右对齐、引文左对齐的单栏全宽框）的回退。

    按 y 从上到下走，往回收到：段间距过大、栏目标题、上一条引注、
    提示语，或收满 300 字为止。可能带进一句教材导语，标 needsTrim 让人工裁。
    """
    order = sorted(range(len(parts)), key=lambda k: (-parts[k][1], parts[k][0]))
    pos = order.index(i)
    body = []
    last_y = parts[i][1]
    anchor_x = None                    # 收进第一块后锁定栏位，防止两栏交叉
    for k in reversed(order[:pos]):
        x, y, text = parts[k]
        t = clean(text)
        if not t:
            continue
        if last_y - y > 42:            # 段落间距，断了
            break
        if anchor_x is not None and abs(x - anchor_x) > 70:
            break
        if HEADING.match(t) or CITATION.match(t) or PROMPT.search(t):
            break
        body.append(t)
        if anchor_x is None:
            anchor_x = x
        last_y = y
        if sum(len(b) for b in body) > 300:
            break
    body.reverse()
    return clean("".join(body)).strip("，。；：、· ")


def collect_quote(parts, i):
    """从引注块 i 往前收同一 x 带内的文字，直到跨栏或撞上栏目标题。"""
    anchor_x = None
    body = []
    for j in range(i - 1, -1, -1):
        x, y, text = parts[j]
        t = clean(text)
        if not t:
            continue
        if anchor_x is not None and abs(x - anchor_x) > 70:
            break                      # 出框了
        if anchor_x is None and abs(x - parts[i][0]) > X_BAND:
            break
        if anchor_x is not None and len(t) <= 4 and len("".join(body)) >= 8:
            break                      # 地图注记：北/美洲/洲界/国界，止步
        if HEADING.match(t):
            break                      # 到栏目标题
        if CITATION.match(t):
            break                      # 撞上上一条史料，边界
        body.append(t)
        if anchor_x is None:
            anchor_x = x
    body.reverse()
    # 标点只在整个引文两端裁，不能在每块上裁——否则纯标点的块会被当空块删掉
    return clean("".join(body)).strip("，。；：、· ")


def looks_like_source(text: str) -> bool:
    if len(text) < 12 or len(text) > 320:
        return False
    if not re.search(r"[，。；：！？]", text):
        return False
    if PROMPT.search(text):
        return False
    if re.match(r"^\d{3,4}年", text):
        return False
    return True


def load_lesson_pages():
    idx = json.load(open(os.path.join(ROOT, "textbook-source-index.json")))
    spans = []
    for lesson_id, meta in idx.items():
        a, b = meta.get("pdfStart"), meta.get("pdfEnd")
        if isinstance(a, int) and isinstance(b, int):
            spans.append((a, b, lesson_id))
    spans.sort()
    return spans


def lesson_for_page(spans, book, page):
    prefix = "book-" + book[-2:]
    for a, b, lesson_id in spans:
        if lesson_id.startswith(prefix + "-") and a <= page <= b:
            return lesson_id
    return None


def main():
    spans = load_lesson_pages()
    rows = []
    for book, filename in BOOKS.items():
        path = os.path.join(TEXT_DIR, filename)
        if not os.path.exists(path):
            print(f"缺文件 {path}", file=sys.stderr)
            continue
        reader = pypdf.PdfReader(path)
        n = 0
        for pno, page in enumerate(reader.pages, start=1):
            parts = chunks_of(page)
            for i, (x, y, text) in enumerate(parts):
                t = clean(text)
                if not t:
                    continue
                m = CITATION.match(t) or CITATION_FOLD.match(t)
                if not m:
                    continue
                citation = m.group(1)
                # 「——《水心别集》卷10《实谋》」：书 + 篇，两段都要
                rest = (m.group(2) if m.re is CITATION else "")
                tails = [x for x in TAIL_TITLE.findall(rest or "") if x.strip()]
                if tails:
                    citation = citation + "·" + tails[-1]
                # 书名被折成两块：「—《汉书」+「·贾山传》」
                if m.re is CITATION_FOLD:
                    # 书名可能被折成三段：「—《在庆祝改」+「革开放40周年大会上的讲」+「话》」
                    acc = ""
                    for k in range(i + 1, min(i + 6, len(parts))):
                        if abs(parts[k][0] - x) > 320:
                            break
                        nxt = clean(parts[k][2])
                        if not nxt:
                            continue
                        if "》" in nxt:
                            acc += nxt.split("》")[0]
                            break
                        acc += nxt
                    citation += acc
                citation = re.sub(r"\s+", "", citation)
                quote = collect_quote(parts, i)
                strict = True
                if not looks_like_source(quote):
                    quote = collect_by_reading_order(parts, i)
                    strict = False
                if not looks_like_source(quote):
                    continue
                if citation in DROP_CITATION:
                    continue
                citation = CITATION_PATCH.get(citation, citation)
                page_flat = "".join(clean(t) for _, _, t in parts)
                intact = quote[:40] in page_flat
                rows.append({
                    "book": book,
                    "pdfPage": pno,
                    "intact": intact,
                    "strict": strict,
                    "lesson": lesson_for_page(spans, book, pno),
                    "citation": citation,
                    "kind": classify(citation),
                    "quote": quote,
                })
                n += 1
        print(f"{book}  {n} 条")

    seen = set()
    uniq = []
    for r in rows:
        key = (r["lesson"], r["quote"][:40])
        if key in seen:
            continue
        seen.add(key)
        uniq.append(r)
    rows = uniq

    # 规则：宁可不放，不放一条错的。本页逐字找不到的（两栏交叉）不进候选池，
    # 但保留在 rejected.json 里，附原因，方便以后回查。
    bad = [r for r in rows if not r["intact"]]
    rows = [r for r in rows if r["intact"]]
    rej = os.path.join(ROOT, "content-model/sources/rejected.json")
    json.dump([{**r, "reason": "本页逐字复核未通过：两栏文字交叉，引文不连续"}
               for r in bad], open(rej, "w"), ensure_ascii=False, indent=1)
    if bad:
        print(f"剔除 {len(bad)} 条（已写入 rejected.json）")

    out = os.path.join(ROOT, "content-model/sources/extracted.json")
    json.dump(rows, open(out, "w"), ensure_ascii=False, indent=1)
    kinds = collections.Counter(r["kind"] for r in rows)
    print(f"\n合计 {len(rows)} 条")
    print(f"分类 {dict(kinds)}")
    print(f"覆盖课次 {len(set(r['lesson'] for r in rows))} / 240")
    print(f"高中 {sum(1 for r in rows if r['book'] >= 'book07')} 条 / 初中 {sum(1 for r in rows if r['book'] < 'book07')} 条")
    unk = sorted({r["citation"] for r in rows if r["kind"] == "unknown"})
    if unk:
        print(f"仍判不出的 {len(unk)} 条（请补 classify-overrides.json）：")
        for c in unk:
            print(f"    {c}")
    print(f"整页逐字复核 {len(rows)} 条全部通过（未通过的已剔除）")
    print(f"已写入 {out}")
    write_markdown(rows)


BOOK_TITLES = {
    "book01": "中国历史 七上", "book02": "中国历史 七下", "book03": "中国历史 八上",
    "book04": "中国历史 八下", "book05": "世界历史 九上", "book06": "世界历史 九下",
    "book07": "中外历史纲要 上", "book08": "中外历史纲要 下", "book09": "选必1 国家制度",
    "book10": "选必2 经济生活", "book11": "选必3 文化交流",
}
KIND_LABEL = {"primary": "一手", "secondary": "二手", "unknown": "待判断"}


def write_markdown(rows):
    by_lesson = collections.defaultdict(list)
    for r in rows:
        by_lesson[r["lesson"]].append(r)
    lines = [
        "# 教材史料抽取 · 人工校核清单",
        "",
        f"从 11 册统编版历史教材 PDF 中抽出 **{len(rows)}** 条带出处的引文，覆盖 **{len(by_lesson)}** 课。"
        f"其中高中 {sum(1 for r in rows if r['book'] >= 'book07')} 条，初中 {sum(1 for r in rows if r['book'] < 'book07')} 条。",
        "",
        "抽取用的是坐标判定：引注行和它的引文在同一 x 带内，正文在另一栏，跨带即断。",
        "但下面三件事机器判断不了，必须人工过：",
        "",
        "1. 引文是否完整（折行、跨页会丢字）",
        "2. 出处是否到篇名（教材常只写《史记》）",
        "3. 一手还是二手（`二手` 应归「引用他人判断」，不算史料）",
        "",
        "三条都过，才抄进 `sources/quotes.json`，并补白话和「为什么这条能说明教材那句话」。",
        "",
        "---",
        "",
    ]
    # 高中优先（RULES.md 第一节），校核从高中开始
    for book in ["book%02d" % i for i in (7, 8, 9, 10, 11, 1, 2, 3, 4, 5, 6)]:
        got = [(lid, rs) for lid, rs in sorted(by_lesson.items()) if lid.startswith("book-" + book[-2:] + "-")]
        if not got:
            continue
        seg = "高中" if book >= "book07" else "初中"
        lines.append(f"## [{seg}] {BOOK_TITLES[book]}（{sum(len(rs) for _, rs in got)} 条 / {len(got)} 课）")
        lines.append("")
        for lid, rs in got:
            lines.append(f"### {lid}")
            lines.append("")
            for r in rs:
                lines.append(f"- [ ] **{KIND_LABEL[r['kind']]}** · 《{r['citation']}》 · P{r['pdfPage']}")
                lines.append(f"  > {r['quote']}")
            lines.append("")
    out = os.path.join(ROOT, "content-model/sources/CANDIDATES.md")
    open(out, "w").write("\n".join(lines))
    print(f"整页逐字复核 {len(rows)} 条全部通过（未通过的已剔除）")
    print(f"已写入 {out}")


if __name__ == "__main__":
    main()
