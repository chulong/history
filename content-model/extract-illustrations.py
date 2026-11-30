# -*- coding: utf-8 -*-
"""按「图框坐标 + 字号」抽教材插图图注，补 eighth-grade 下册这类文字层拍平的册。

背景：先前用 pypdf 只拿到纯文字流，八下把字号压成 1.0、图注又是没有《》的普通行，
判据失效 → book04 只有 5/20 课有图注。改用 pymupdf：
  1. 读每页真实的图片矩形（page.get_image_rects）
  2. 读每个文本行的 bbox 与字号
  3. 图注 = 字号明显小于正文（正文 12pt，图注 9pt）**且**贴着某个图框上下沿
这样判的是几何关系，不是「像不像一句话」。

用法（系统 python3.8 装不上 pymupdf，用 venv）：
    /opt/homebrew/bin/python3 -m venv /tmp/pdfenv
    /tmp/pdfenv/bin/pip install pymupdf
    /tmp/pdfenv/bin/python content-model/extract-illustrations.py            # 只报数、写 candidates
    /tmp/pdfenv/bin/python content-model/extract-illustrations.py --apply    # 写回 textbook-source-index.json
"""
import json
import os
import re
import sys
from collections import Counter

import pymupdf

BOOKS = {1: "七上", 2: "七下", 3: "八上", 4: "八下", 5: "九上", 6: "九下",
         7: "纲要上", 8: "纲要下", 9: "选必1", 10: "选必2", 11: "选必3"}
ROOT = "/Users/dongdeliu/work/workme/textbooks"
HERE = os.path.dirname(os.path.abspath(__file__))
IDX_PATH = os.path.join(HERE, "..", "textbook-source-index.json")

JUNK = re.compile(r"[~ß\x00-\x1f]|^[0-9]{1,3}$|中国历史（|中国历史 八|中外历史纲要|选择性必修|^第\s*\d+\s*课")
# 地图图例不是图注：八下 P32 地图的「国界」「省、自治区、直辖市界」都跟图注同字号
LEGEND = re.compile(r"^(国界|省、自治区|直辖市界|注：|图例)")
# 教材版式里的装饰性课名「/经济体制改革/」不是图注
TITLE_MARK = re.compile(r"^/.+/$")
# 图表坐标轴数字（八下 P23「2014年」「11 352.3.064 369.0」）不是图注
NUMISH = re.compile(r"^[0-9０-９\s.．·,，、%—-]+[年月日]?$")
CAPTION_GAP = 46      # 图注离图框上下沿最多这么多 pt
SIZE_DROP = 1.6      # 比正文小这么多 pt 以上才算图注


def body_size_pt(doc, sample=60):
    """整册正文字号，按字符数加权。

    不能按页算：一页里若「相关史事」框占了大半，10.5pt 的框内文字会盖过 12pt 正文，
    把该页正文字号判成 10.5，图注（9pt）就被当成「不够小」漏掉——七上 P8 就是这么漏的。
    """
    c = Counter()
    for page in doc[:sample]:
        for b in page.get_text("dict")["blocks"]:
            if b["type"] != 0:
                continue
            for l in b["lines"]:
                for s in l["spans"]:
                    t = s["text"].strip()
                    if t:
                        c[round(s["size"], 1)] += len(t)
    if not c:
        return 12.0
    total = sum(c.values())
    # 取「字量占比 ≥25% 的最大字号」当正文：八下有些页正文 12pt、有些页 10.5pt，
    # 只取最常见那个会把另一种正文误切成图注。
    majors = [s for s, n in c.items() if n >= total * 0.25]
    return max(majors) if majors else c.most_common(1)[0][0]


def lines_of(page):
    out = []
    for b in page.get_text("dict")["blocks"]:
        if b["type"] != 0:
            continue
        for l in b["lines"]:
            txt = "".join(s["text"] for s in l["spans"]).strip()
            if not txt:
                continue
            out.append({"text": txt, "bbox": l["bbox"],
                        "size": round(max(s["size"] for s in l["spans"]), 1)})
    return out


def page_captions(page, body):
    h = page.rect.height
    rows = [l for l in lines_of(page)
            if l["size"] <= body - SIZE_DROP
            and 40 < l["bbox"][1] < h - 55          # 掐掉页眉页脚
            and not JUNK.search(l["text"])
            and not LEGEND.search(l["text"])
            and not TITLE_MARK.match(l["text"])
            and not NUMISH.match(l["text"])
            # 图注不是句子：不出现句末标点。这条专挡「相关史事」框内的小字。
            and "。" not in l["text"] and "；" not in l["text"]
            ]
    if not rows:
        return []
    rects = []
    for im in page.get_images(full=True):
        try:
            rects.extend(page.get_image_rects(im[0]))
        except Exception:
            pass
    caps = []
    for r in rects:
        if r.width < 40 or r.height < 40:          # 装饰线、图标
            continue
        cx0, cy0, cx1, cy1 = r
        pick = []
        for l in rows:
            x0, y0, x1, y1 = l["bbox"]
            mid = (x0 + x1) / 2
            if not (cx0 - 20 <= mid <= cx1 + 20):
                continue
            below = 0 <= y0 - cy1 <= CAPTION_GAP
            above = 0 <= cy0 - y1 <= CAPTION_GAP
            if below or above:
                pick.append((0 if below else 1, y0, l))
        if not pick:
            continue
        pick.sort(key=lambda t: (t[0], t[1]))
        # 同一图注可能折成两行：相邻且字号相同的行连起来
        merged, cur = [], None
        for _, y, l in pick:
            # 折行的图注要接上，但不能无限接：紧跟图注的说明文也是同字号。
            # 判据 = 贴着上一行（<22pt）、同字号、接完不超过 40 字。
            wrap = cur and len(cur["text"]) + len(l["text"]) <= 40
            if wrap and abs(y - cur["last_y"]) < 22 and l["size"] == cur["size"]:
                cur["text"] += l["text"]
                cur["last_y"] = y
            else:
                if cur:
                    merged.append(cur)
                cur = {"text": l["text"], "size": l["size"], "last_y": y}
        if cur:
            merged.append(cur)
        for m in merged:
            t = m["text"].strip()
            if len(t) >= 4:
                caps.append({"caption": t, "size": m["size"]})
    # 折行接错时会把两条图注连成一条（「中国制造的第一批喷气式歼击机长春一汽…」）：
    # 若这条里已经包含两条独立的图注，就把它扔掉。
    caps = [c for c in caps
            if sum(1 for o in caps if o is not c and len(o["caption"]) >= 6
                   and o["caption"] in c["caption"]) < 2]
    # 同页重复图注去重
    seen, uniq = set(), []
    for c in caps:
        if c["caption"] in seen:
            continue
        seen.add(c["caption"])
        uniq.append(c)
    return uniq


def main():
    apply_ = "--apply" in sys.argv
    idx = json.load(open(IDX_PATH, encoding="utf-8"))
    docs = {}
    found = {}
    for lid, it in idx.items():
        b = int(lid.split("-")[1])
        if b not in docs:
            docs[b] = pymupdf.open(f"{ROOT}/book{b:02d}-{BOOKS[b]}.pdf")
        doc = docs[b]
        body = body_size_pt(doc)
        names = []
        for pg in range(it["pdfStart"], it["pdfEnd"] + 1):
            for c in page_captions(doc[pg - 1], body):
                if c["caption"] not in names:
                    names.append(c["caption"])
        found[lid] = names

    old_total = sum(len(v.get("illustrations") or []) for v in idx.values())
    new_total = sum(len(v) for v in found.values())
    old_lessons = sum(1 for v in idx.values() if v.get("illustrations"))
    new_lessons = sum(1 for v in found.values() if v)
    print(f"旧：{old_total} 幅 / {old_lessons} 课      新：{new_total} 幅 / {new_lessons} 课")

    # 用旧清单当标尺：新方法能不能捞回旧条目（漏了就说明判据偏严）
    hit = miss = 0
    missed = []
    for lid, v in idx.items():
        olds = v.get("illustrations") or []
        for name in olds:
            if any(name == f or name in f or f in name for f in found[lid]):
                hit += 1
            else:
                miss += 1
                missed.append((lid, name))
    print(f"旧条目被新方法复现 {hit} / {hit + miss}（漏 {miss}）")
    for m in missed[:12]:
        print("  漏", m)

    print("\n按册：旧 → 新（课次覆盖）")
    todo = os.environ.get("ONLY_BOOK")
    print("\n按册：旧 → 新（课次覆盖）")
    for b in sorted(docs):
        pre = f"book-{b:02d}-"
        o = [k for k in idx if k.startswith(pre) and idx[k].get("illustrations")]
        n = [k for k in idx if k.startswith(pre) and found[k]]
        print(f"  book{b:02d} {BOOKS[b]}: 旧 {len(o)} 课 → 新 {len(n)} 课")

    out = os.path.join(HERE, "sources/illustration-candidates.json")
    json.dump(found, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("\n候选写入", out)

    if apply_:
        only = set(todo.split(",")) if todo else None
        added = 0
        for lid, names in found.items():
            if only and lid.split("-")[1] not in only:
                continue
            # 只补不换：旧清单里有一批矢量地图（无位图矩形），几何判据看不见它们。
            old = idx[lid].get("illustrations") or []
            merged = list(old)
            for n in names:
                if any(n == o or (len(o) >= 6 and (o in n or n in o)) for o in old + merged):
                    continue
                merged.append(n)
                added += 1
            idx[lid]["illustrations"] = merged
            print(f"  {lid}: {len(old)} → {len(merged)}")
        json.dump(idx, open(IDX_PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"新增 {added} 幅，已写回", IDX_PATH)


if __name__ == "__main__":
    main()
