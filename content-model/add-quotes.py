# -*- coding: utf-8 -*-
"""史料入库工具。用法：python3 content-model/add-quotes.py spec.json

spec 是数组，每项：
  id, lesson, title, chapter(可空→single), author, era,
  original, gloss, note,
  origin: "textbook" | "supplement"
  verify: {book: 1..11, page: PDF页码}      # 单页逐字核
       或 {lesson: "book-01-l13"}          # 跨页：在本课全部页里逐字核（引文跨页必用这个）
       或 {corpus: "史藏_正史_元史.txt"}    # 公版古籍：在 textbooks/corpus/ 下的底本里逐字核
       或 {paper: "1955-04-25_亚非会议联合公报"}  # 报纸/公报：在 textbooks/corpus/papers/ 下的原文里逐字核

任何一条校验不过就整批不写，报出是哪条、哪个位置开始不一致。
"""
import json, re, sys, pypdf

BOOKS = {1: "七上", 2: "七下", 3: "八上", 4: "八下", 5: "九上", 6: "九下",
         7: "纲要上", 8: "纲要下", 9: "选必1", 10: "选必2", 11: "选必3"}
ROOT = "/Users/dongdeliu/work/workme/textbooks"
_cache = {}

def page_text(b, pg):
    if b not in _cache:
        _cache[b] = pypdf.PdfReader(f"{ROOT}/book{b:02d}-{BOOKS[b]}.pdf")
    t = re.sub(r"[\s\u3000]+", "", _cache[b].pages[pg - 1].extract_text())
    t = re.sub(r"（[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]{1,10}）", "", t)  # 注音括注
    return re.sub(r"[①②③④⑤⑥⑦⑧⑨⑩]", "", t)                            # 脚注圈号

IDX = json.load(open("textbook-source-index.json"))

def lesson_text(lid):
    it = IDX[lid]
    b = int(lid.split("-")[1])
    return "".join(page_text(b, pg) for pg in range(it["pdfStart"], it["pdfEnd"] + 1))

CORPUS = "/Users/dongdeliu/work/workme/textbooks/corpus"

PUNCT = re.compile(r'[，。、；：？！“”‘’「」『』（）《》〈〉…—·,.;:?!"()\[\]{}]')

PAPERS = f"{CORPUS}/papers"

def paper_text(name):
    """报纸原文：只去掉空白，标点照原样比对（报纸是排过版的，标点在）。"""
    t = open(f"{PAPERS}/{name}.md", encoding="utf-8", errors="ignore").read()
    return re.sub(r"[\s\u3000]+", "", t)

def corpus_text(name):
    t = open(f"{CORPUS}/{name}", encoding="utf-8", errors="ignore").read()
    return PUNCT.sub("", re.sub(r"[\s\u3000]+", "", t))

def main(spec):
    bad = []
    for e in spec:
        v = e["verify"]
        if "paper" in v:
            t = paper_text(v["paper"])
            if re.sub(r"[\s\u3000]+", "", e["original"]) not in t:
                bad.append((e["id"], "报纸原文里找不到：「%s」" % e["original"][:14])); continue
            continue
        corpus_mode = "corpus" in v
        if corpus_mode:
            t = corpus_text(v["corpus"])
            cmp_ok = PUNCT.sub("", e["original"]) in t
            if not cmp_ok:
                bad.append((e["id"], "底本里找不到（已忽略标点）：「%s」" % e["original"][:12])); continue
            continue
        elif "lesson" in v:
            t = lesson_text(v["lesson"])
        else:
            t = page_text(v["book"], v["page"])
        if e["original"] not in t:
            # 找出第一处不一致，方便定位
            head = e["original"][:6]
            i = t.find(head)
            if i < 0:
                bad.append((e["id"], "整条找不到，页面上没有「%s」" % head))
            else:
                k = 0
                while k < min(len(e["original"]), len(t) - i) and e["original"][k] == t[i + k]:
                    k += 1
                bad.append((e["id"], "第 %d 字起不一致：书上「%s」/ 我「%s」"
                            % (k, t[i + k:i + k + 12], e["original"][k:k + 12])))
    if bad:
        print("✗ 未通过 %d 条：" % len(bad))
        for i, why in bad:
            print("   ", i, why)
        return 1

    path = "content-model/sources/quotes.json"
    q = json.load(open(path))
    have = {x["id"] for x in q}
    added = 0
    for e in spec:
        if e["id"] in have:
            print("   跳过（已存在）", e["id"]); continue
        src = {"title": e["title"], "author": e["author"], "era": e["era"]}
        if e.get("chapter"):
            src["chapter"] = e["chapter"]
        else:
            src["single"] = True
        q.append({"id": e["id"], "lesson": e["lesson"], "source": src,
                  "original": e["original"], "gloss": e["gloss"], "note": e["note"],
                  "origin": e.get("origin", "textbook"), "verified": True})
        added += 1
    json.dump(q, open(path, "w"), ensure_ascii=False, indent=1)
    print("✓ 逐字校验全部通过，新增 %d 条，共 %d 条" % (added, len(q)))
    return 0

if __name__ == "__main__":
    sys.exit(main(json.load(open(sys.argv[1]))))
