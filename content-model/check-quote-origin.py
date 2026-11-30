# -*- coding: utf-8 -*-
"""判每条史料原文「是不是本课教材引的」。

判据：把本课 PDF 页面（pdfStart–pdfEnd）抽成文字，去掉空白与标点，
看史料 original 是否整段逐字出现在里面。这样判的是「教材本课有没有这段字」，
不是「像不像」，也不是「有没有引号」。

输出 quote-origin.json：{quoteId: {inTextbook: bool, lesson, seg: [...]}}
并打印与既有 origin 字段的矛盾清单。
"""
import json, re, sys, pypdf

BOOKS = {1: "七上", 2: "七下", 3: "八上", 4: "八下", 5: "九上", 6: "九下",
         7: "纲要上", 8: "纲要下", 9: "选必1", 10: "选必2", 11: "选必3"}
ROOT = "/Users/dongdeliu/work/workme/textbooks"
PUNCT = re.compile(r'[，。、；：？！“”‘’「」『』（）《》〈〉…—·,.;:?!"()\[\]{}]')
_cache = {}


def page_text(b, pg):
    if b not in _cache:
        _cache[b] = pypdf.PdfReader(f"{ROOT}/book{b:02d}-{BOOKS[b]}.pdf")
    t = _cache[b].pages[pg - 1].extract_text()
    t = re.sub(r"（[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]{1,10}）", "", t)
    t = re.sub(r"[\s\u3000]+", "", t)
    return PUNCT.sub("", re.sub(r"[①②③④⑤⑥⑦⑧⑨⑩]", "", t))


IDX = json.load(open("../textbook-source-index.json"))
QUOTES = json.load(open("sources/quotes.json"))


def lesson_text(lid):
    b = int(lid.split("-")[1])
    it = IDX[lid]
    return "".join(page_text(b, pg) for pg in range(it["pdfStart"], it["pdfEnd"] + 1))


def segments(original):
    """引文常带省略号，分成几段，每段都要在教材里找到。"""
    parts = [p for p in re.split(r"…+|\.\.\.", original) if p.strip()]
    return [PUNCT.sub("", re.sub(r"[\s\u3000]+", "", p)) for p in parts]


def main():
    apply_ = "--apply" in sys.argv
    out, conflict, partial, missing_text = {}, [], [], []
    for q in QUOTES:
        lid = q["lesson"]
        try:
            t = lesson_text(lid)
        except Exception as e:                      # 索引缺课或 PDF 缺页
            missing_text.append((q["id"], lid, str(e)[:40]))
            continue
        segs = [s for s in segments(q["original"]) if len(s) >= 4]
        hit = [s for s in segs if s in t]
        in_tb = bool(segs) and len(hit) == len(segs)
        if hit and not in_tb:
            partial.append((q["id"], lid, len(hit), len(segs)))
        out[q["id"]] = {"inTextbook": in_tb, "lesson": lid, "seg": [len(hit), len(segs)]}
        o = q.get("origin")
        if o and o != ("textbook" if in_tb else "supplement"):
            conflict.append((q["id"], lid, o, "textbook" if in_tb else "supplement", len(hit), len(segs)))

    json.dump(out, open("quote-origin.json", "w"), ensure_ascii=False, indent=0)
    n_tb = sum(1 for v in out.values() if v["inTextbook"])
    print(f"判完 {len(out)} 条：教材本课能逐字找到 {n_tb} 条 / 找不到 {len(out) - n_tb} 条")
    print(f"部分命中（引文跨页或教材只引一句）{len(partial)} 条")
    for p in partial[:15]:
        print("  部分", p)
    print(f"与既有 origin 矛盾 {len(conflict)} 条")
    for c in conflict[:15]:
        print("  矛盾", c)
    if missing_text:
        print(f"缺底本 {len(missing_text)} 条")
        for m in missing_text[:10]:
            print("  缺", m)

    if apply_:
        changed = 0
        for q in QUOTES:
            v = out.get(q["id"])
            if not v:
                continue
            want = "textbook" if v["inTextbook"] else "supplement"
            if q.get("origin") != want:
                q["origin"] = want
                changed += 1
        json.dump(QUOTES, open("sources/quotes.json", "w"), ensure_ascii=False, indent=2)
        open("sources/quotes.json", "a").write("\n")
        print(f"\n已写入 origin：改 {changed} 条")

    # 按册汇总，便于看哪册整册都是我们配的
    from collections import Counter
    per = Counter()
    for qid, v in out.items():
        per[(v["lesson"].split("-")[1], v["inTextbook"])] += 1
    print("\n按册：教材引 / 我们配")
    for b in sorted({k[0] for k in per}):
        print(f"  book{b}: {per[(b, True)]} / {per[(b, False)]}")


if __name__ == "__main__":
    main()
