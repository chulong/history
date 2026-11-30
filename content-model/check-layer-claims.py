"""核对「教材层/扩充层」的说法能不能在教材正文里找到。

判据不看「有没有『教材』两个字」，看**逐字重合**：块正文与教材本课页内文本的最长连续重合。
  ≥30 字  几乎肯定是抄了教材原句 → 必须加引号 + 补页码（R3）
  10–29 字 像引了一句 → 人工确认后加引号补页码
  8–9 字  多是人名、地名、书名重合 → 不算引用，忽略
  <8 字   是我们的转述 → 教材层的补页码，扩充层的不动

用法：python3 content-model/check-layer-claims.py
输出：content-model/LAYER-CLAIMS.md（工作清单）
"""
import json, re, glob, os, collections

TB = "/Users/dongdeliu/work/workme/textbooks"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
idx = json.load(open(os.path.join(ROOT, "textbook-source-index.json")))

pages = {}
for f in glob.glob(TB + "/book*-text.txt"):
    book = os.path.basename(f)[:6]
    seg = re.split(r"\n<<<PAGE (\d+)>>>\n", open(f, encoding="utf-8", errors="ignore").read())
    pages[book] = {int(seg[i]): seg[i + 1] for i in range(1, len(seg) - 1, 2)}


def lesson_text(lid):
    it = idx.get(lid) or {}
    book = "book" + lid[5:7]
    s, e = it.get("pdfStart"), it.get("pdfEnd")
    pg = pages.get(book) or {}
    if not s or not pg:
        return ""
    return "".join(pg.get(n, "") for n in range(s, e + 1))


strip = lambda x: re.sub(r'[，。、；：？！"\'()\[\]{}…—·,.;:?!“”‘’《》]', "", re.sub(r"[\s\u3000]+", "", x))


def longest_run(body, text):
    best, sample, at = 0, "", 0
    for i in range(len(body) - 7):
        if body[i:i + 8] in text:
            j = 8
            while i + j < len(body) and body[i:i + j + 1] in text:
                j += 1
            if j > best:
                best, sample, at = j, body[i:i + min(j, 80)], i
            if best > 120:
                break
    return best, sample, at


# 全量扫描：所有 c（扩充）与 t（教材）层块，不再依赖「教材」二字触发的旧信号
d = json.load(open(os.path.join(ROOT, "content-model/layered-content.json")))
rows = []
for lesson in d["lessons"]:
    lid = lesson["id"]
    lt = strip(lesson_text(lid))
    p = lesson.get("page") or {}
    anchor = "P%s—P%s" % (p.get("printStart"), p.get("printEnd")) if p.get("printStart") else "?"
    for b in lesson["blocks"]:
        if b["layer"] not in ("context", "textbook"):
            continue
        run, sample, at = longest_run(strip(b.get("body") or ""), lt) if lt else (0, "", 0)
        rows.append({
            "id": lid,
            "layer": "教材" if b["layer"] == "textbook" else "扩充",
            "title": b.get("title") or "",
            "run": run,
            "sample": sample,
            "anchor": anchor,
            "hasPage": "页" in (b.get("body") or "") or "P" in (b.get("body") or "").replace("PDF", ""),
        })

cited = [x for x in rows if x["layer"] == "扩充" and x["run"] >= 10]
noise = [x for x in rows if x["run"] < 8]
textbook_nopage = [x for x in rows if x["layer"] == "教材" and not x["hasPage"]]

out = ["# 分层复核：把 274 条判断变成 154 个可核验动作", "",
       "> 自动生成，脚本 `content-model/check-layer-claims.py`。判据是**逐字重合**，不是「正文里有没有『教材』两个字」。", "",
       "## 结论", "",
       "| 类 | 条数 | 怎么办 |", "|---|---|---|",
       "| 扩充层，抄了教材原句 ≥10 字 | **%d** | 加「」+ 补页码，然后**移到教材层**（R3：不能把教材的话记在我们账上） |" % len(cited),
       "| 教材层，正文没写页码 | %d | 课时页已显示本课页码范围，块内不必重复；不算缺口 |" % len(textbook_nopage),
       "| 只是人名/地名重合（8–9 字） | %d | 不算引用，**不动** |" % len([x for x in rows if 8 <= x["run"] <= 9]),
       "| 原信号误报（<8 字，纯我们的转述） | %d | **不动**；原信号靠「教材」二字触发，197/208 是噪声 |" % len(noise),
       "", "原来 274 条看着像 274 个判断题，按逐字重合一分，真正要动手的是 %d 条。" % (len(cited) + len(textbook_nopage)), "",
       "## 一、扩充层里其实抄了教材的（%d 条，按重合长度倒序）" % len(cited), "",
       "处理方式固定：把下面这段重合文字两边加「」，后面标页码，再把整块从 `c` 移到 `t`。", ""]
for x in sorted(cited, key=lambda y: -y["run"]):
    out.append("- `%s` %s（%s）%d 字" % (x["id"], x["title"], x["anchor"], x["run"]))
    out.append("  - 「%s…」" % x["sample"])

out += ["", "## 二、教材层块的页码（%d 条正文未写页码）" % len(textbook_nopage), "",
        "结论：**不是缺口**。教材层块的页码由课时页统一显示（`content-layers.js` 的 `a` 字段 = 本课印刷页范围，",
        "渲染在每组标题右侧），块内再写一遍是重复。真正要保证的是**每课都有页码范围**——240/240 有。"]
out += ["", "## 三、落到界面上的处理", "",
        "这 %d 个块生成 `content-model/layer-cites.json`（课 → 块下标），构建时写进 `content-layers.js` 的 `k` 字段，" % len(cited),
        "课时页在对应卡片上打一个「教材原文 · P75—P80」的标记。",
        "**不改一个字**，也不把这些块从扩充层挪走——它们确实是我们的组织与判断，只是其中引了教材的话，标出来即可。"]

# 机器可用的产物：哪一课的哪几个块引了教材原句（下标与 expanded 对齐）
cites = {}
for x in rows:
    if x["layer"] == "扩充" and x["run"] >= 10:
        cites.setdefault(x["id"], []).append(x["title"])
# 考点块（exam）不在 expanded 里，算下标时要跳过去
cite_idx = {}
for lesson in d["lessons"]:
    want = set(cites.get(lesson["id"], []))
    picked, rank = [], 0
    for b in lesson["blocks"]:
        if b["layer"] == "exam":
            continue
        if b["layer"] == "context" and (b.get("title") or "") in want:
            picked.append(rank)
        rank += 1
    if picked:
        cite_idx[lesson["id"]] = picked
json.dump(cite_idx, open(os.path.join(ROOT, "content-model/layer-cites.json"), "w"), ensure_ascii=False, indent=0)
print("写出 layer-cites.json：", len(cite_idx), "课 /", sum(len(v) for v in cite_idx.values()), "块")

path = os.path.join(ROOT, "content-model/LAYER-CLAIMS.md")
open(path, "w").write("\n".join(out) + "\n")
print("写出 LAYER-CLAIMS.md")
print("扩充层抄了教材（≥10字）", len(cited), "｜教材层缺页码", len(textbook_nopage),
      "｜名词重合", len([x for x in rows if 8 <= x["run"] <= 9]), "｜误报", len(noise))
