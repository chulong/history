# -*- coding: utf-8 -*-
"""抽取教材「材料研读 / 相关史事」框里的行内引文。

教材有两种引文写法：
  A（已覆盖）  正文……\\n——[朝代]作者《书名·篇名》
  B（本次补） 材料研读《汉书·食货志》记载：“汉兴……人相食，死者过半。”

B 型的特征是：书名在句中，引文用中文引号包起来，前面有「记载 / 写道 / 载 / 说」，
且整段落在「材料研读」或「相关史事」栏目里。判据是**书名 + 引号 + 提示动词**三者同在，
不靠坐标——行内引文和正文本来就同栏。
"""
import json, re, pypdf

BOOKS = {1:"七上",2:"七下",3:"八上",4:"八下",5:"九上",6:"九下",
         7:"纲要上",8:"纲要下",9:"选必1",10:"选必2",11:"选必3"}
ROOT = "/Users/dongdeliu/work/workme/textbooks"
IDX = json.load(open("textbook-source-index.json"))
_c = {}

def page_text(b, pg):
    if b not in _c:
        _c[b] = pypdf.PdfReader(f"{ROOT}/book{b:02d}-{BOOKS[b]}.pdf")
    t = re.sub(r"[\s\u3000]+", "", _c[b].pages[pg - 1].extract_text())
    t = re.sub(r"（[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]{1,10}）", "", t)
    t = re.sub(r"[①②③④⑤⑥⑦⑧⑨⑩]", "", t)
    t = re.sub(r"(?:\x16)?rH\d*", "", t)          # OCR 残码
    t = re.sub(r"~ß", "", t)
    return t

BOOK_RE = re.compile(r"《([^》]{1,40})》")
VERB = re.compile(r"(记载|写道|载：|载:|中说|说：|说:|认为|指出|记述|所记)")
BOX  = re.compile(r"(材料研读|相关史事|史料阅读|问题思考)")

def scan():
    out = []
    for lid, it in IDX.items():
        b = int(lid.split("-")[1])
        pages = {}
        for pg in range(it["pdfStart"], it["pdfEnd"] + 1):
            pages[pg] = page_text(b, pg)
        # 本课全文，记下每段起点对应的页
        for pg, t in pages.items():
            for bm in BOOK_RE.finditer(t):
                title = bm.group(1)
                tail = t[bm.end():bm.end() + 60]
                if not VERB.search(tail):
                    continue
                qm = re.search(r"“([^”]{12,400})”", tail)
                if not qm:
                    continue
                # 引文必须紧跟书名（中间只隔提示语）
                gap = tail[:qm.start()]
                if len(gap) > 16:
                    continue
                quote = qm.group(1)
                ctx = t[max(0, bm.start() - 90):qm.end() + 90]
                out.append({
                    "lesson": lid, "book": b, "pdfPage": pg,
                    "citation": title, "quote": quote,
                    "inBox": bool(BOX.search(ctx)),
                    "ctx": ctx,
                })
    # 去重：同课同引文
    seen, uniq = set(), []
    for r in out:
        k = (r["lesson"], r["quote"][:20])
        if k in seen:
            continue
        seen.add(k); uniq.append(r)
    return uniq

if __name__ == "__main__":
    rows = scan()
    json.dump(rows, open("content-model/sources/inline-candidates.json", "w"),
              ensure_ascii=False, indent=1)
    empty = {l.split("|")[1] for l in open("/tmp/empty.txt")} if False else set()
    print("行内引文候选 %d 条 / %d 课" % (len(rows), len({r['lesson'] for r in rows})))
    inb = [r for r in rows if r["inBox"]]
    print("其中落在材料研读/相关史事框内 %d 条 / %d 课"
          % (len(inb), len({r['lesson'] for r in inb})))
