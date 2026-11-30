#!/usr/bin/env python3
"""
核对 240 课的页码锚点是否真的指向教材对应课次。

规则 R7 说「页码必须可核」。那就核一遍：把每课的标题拿到它声明的
pdfStart..pdfEnd 页范围里去找，找不到就说明锚点错了，或者标题对不上。

做法：页文本去掉所有空白后拼接，标题也去空白，做子串匹配。
标题被折行打散的，退一步用前 6 个字再试一次。

输出 content-model/sources/anchor-check.json
"""
import json
import os
import re
import subprocess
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


def flatten(text):
    text = re.sub(r"[\x00-\x1f\x7f\ufeff]", "", text)
    text = re.sub(r"[\s\u3000]+", "", text)
    # 全半角标点统一，否则「活动课：时事溯源」这类会假性失配
    text = text.replace(":", "：").replace(",", "，").replace(";", "；")
    text = text.replace("?", "？").replace("!", "！").replace("(", "（").replace(")", "）")
    return text


def lesson_titles():
    """课次标题。由 node 预先导出到 /tmp/lesson-titles.json（book.js 是 JS，Python 里不硬解）。"""
    path = "/tmp/lesson-titles.json"
    if not os.path.exists(path):
        subprocess.run([
            "node", "-e",
            "const o={};for(let i=1;i<=11;i++){const b=require('./miniprogram/packages/book'"
            "+String(i).padStart(2,'0')+'/data/book.js');"
            "for(const l of b.lessons)o[l.id]={title:l.title};}"
            "require('fs').writeFileSync('/tmp/lesson-titles.json',JSON.stringify(o));",
        ], cwd=ROOT, check=True)
    return {k: v["title"] for k, v in json.load(open(path)).items()}


def main():
    titles = lesson_titles()
    index = json.load(open(os.path.join(ROOT, "textbook-source-index.json")))
    readers = {}
    pages = {}

    def page_text(book, pno):
        if book not in readers:
            readers[book] = pypdf.PdfReader(os.path.join(TEXT_DIR, BOOKS[book]))
        key = (book, pno)
        if key not in pages:
            try:
                pages[key] = flatten(readers[book].pages[pno - 1].extract_text())
            except Exception:               # noqa: BLE001
                pages[key] = ""
        return pages[key]

    results = []
    for lesson_id, title in sorted(titles.items()):
        meta = index.get(lesson_id) or {}
        start, end = meta.get("pdfStart"), meta.get("pdfEnd")
        book = "book" + lesson_id.split("-")[1]
        if not isinstance(start, int) or not isinstance(end, int):
            results.append({"lesson": lesson_id, "title": title, "status": "no-anchor"})
            continue
        if book not in BOOKS:
            results.append({"lesson": lesson_id, "title": title, "status": "no-pdf"})
            continue
        blob = "".join(page_text(book, p) for p in range(start, min(end, start + 3) + 1))
        t = flatten(title)
        if t and t in blob:
            status = "ok"
        elif t and len(t) > 6 and t[:6] in blob:
            status = "ok-prefix"
        elif t and len(t) > 4 and t[-5:] in blob:
            status = "ok-suffix"
        else:
            status = "miss"
        results.append({
            "lesson": lesson_id, "title": title, "book": book,
            "pdfStart": start, "pdfEnd": end, "status": status,
        })

    out = os.path.join(ROOT, "content-model/sources/anchor-check.json")
    json.dump(results, open(out, "w"), ensure_ascii=False, indent=1)

    from collections import Counter
    c = Counter(r["status"] for r in results)
    total = len(results)
    ok = c["ok"] + c["ok-prefix"] + c["ok-suffix"]
    print(f"核对 {total} 课")
    for k in ("ok", "ok-prefix", "ok-suffix", "miss", "no-anchor", "no-pdf"):
        if c[k]:
            print(f"  {k:10} {c[k]:3}")
    print(f"命中 {ok}/{total} = {ok / total:.1%}" if total else "无可核对课次")
    print(f"已写入 {out}")


if __name__ == "__main__":
    main()
