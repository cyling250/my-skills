#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""cnki_pipeline.py — 知网自定义导出 txt 的整理管线（两级筛选：题目→摘要）

academic-search 技能配套脚本。流程规范见 SKILL.md 与 references/cnki.md §四。
输入＝用户在知网手工导出的"自定义"格式 txt（可多个，按去重优先级顺序给出），
产物＝records.jsonl / 题目清单 / bib / 阅读清单 / 终选 bib。

子命令：
  parse      合并解析多个导出 txt，按 题名+DOI 双键去重（同键保首个，seq 全局稳定）
  titles     由 records.jsonl 生成题目清单（seq\\t题名，供一级筛子代理只读题目）
  remove     按 JSON 列表剔除记录（元素为 seq 整数或 {"seq":…,"why":…} 对象）
  bib        records.jsonl → bib（博士→@phdthesis，期刊→@article，含 abstract/keywords）
  abstracts  由 bib 提取阅读清单（seq key 作者 题名 摘要，人读与审计用）
  split      将清单或 bib 均分为 N 卷（bib 按条目边界切分），供子代理分工

依赖：仅标准库；可选 pypinyin（生成拼音引用键，缺失时回退 cnkiNNNN 键）。
用法示例见 references/cnki.md §四。异常即报错退出，不静默吞错。
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path

try:
    from pypinyin import lazy_pinyin  # 可选依赖
    _HAS_PINYIN = True
except ImportError:
    _HAS_PINYIN = False

FIELD_RE = re.compile(r"^([A-Za-z]+)(?:-[^\s:：]*)?\s*[：:]\s?(.*)$")
CJK_RE = re.compile(r"[\u4e00-\u9fff]")
LEAD_STOP = ("基于", "面向", "一种", "考虑", "关于", "浅谈", "试论", "多尺度", "数据驱动")

# ---------------------------------------------------------------- 基础工具

def out_text() -> None:
    """Windows 控制台 GBK 兜底：强制 UTF-8 输出。"""
    sys.stdout = __import__("io").TextIOWrapper(sys.stdout.buffer, encoding="utf-8")


def read_text(p: Path) -> str:
    raw = p.read_bytes()
    for enc in ("utf-8-sig", "gb18030"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")


def norm_title(t: str) -> str:
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", t)).casefold()


def load_records(path: Path) -> list[dict]:
    recs = []
    with path.open(encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if line:
                recs.append(json.loads(line))
    return recs


def dump_jsonl(recs: list[dict], path: Path) -> None:
    with path.open("w", encoding="utf-8") as fh:
        for r in recs:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")


def db_counts(recs: list[dict]) -> dict[str, int]:
    c: dict[str, int] = {}
    for r in recs:
        c[r["db"]] = c.get(r["db"], 0) + 1
    return c


def fmt_counts(recs: list[dict]) -> str:
    return "，".join(f"{k} {v}" for k, v in sorted(db_counts(recs).items()))

# ---------------------------------------------------------------- 解析

def parse_file(p: Path) -> list[dict]:
    recs: list[dict] = []
    cur: dict | None = None
    last_key = ""
    for line in read_text(p).splitlines():
        line = line.rstrip()
        m = FIELD_RE.match(line)
        if m:
            key, val = m.group(1), m.group(2).strip()
            if key == "SrcDatabase":
                if cur:
                    recs.append(cur)
                cur, last_key = {"db": val}, "db"
                continue
            if cur is not None:
                cur[key] = val
                last_key = key
        elif cur is not None and last_key and line.strip():
            cur[last_key] = cur[last_key] + "\n" + line.strip()
    if cur:
        recs.append(cur)
    return recs


def cmd_parse(args: argparse.Namespace) -> None:
    out_text()
    merged: list[dict] = []
    seen_title: set[str] = set()
    seen_doi: set[str] = set()
    n_dup = 0
    for fname in args.files:  # 顺序即优先级：先出现者保留
        recs = parse_file(Path(fname))
        kept = 0
        for r in recs:
            tkey = norm_title(r.get("Title", ""))
            dkey = norm_title(r.get("DOI", "")) if r.get("DOI") else ""
            if (tkey and tkey in seen_title) or (dkey and dkey in seen_doi):
                n_dup += 1
                continue
            if tkey:
                seen_title.add(tkey)
            if dkey:
                seen_doi.add(dkey)
            merged.append({"seq": len(merged) + 1, "db": r["db"], "file": Path(fname).name, "f": r})
            kept += 1
        print(f"{Path(fname).name}: 解析 {len(recs)} 条，去重后保留 {kept} 条")
    dump_jsonl(merged, Path(args.out))
    print(f"合计 {len(merged) + n_dup} 条，剔除重复 {n_dup} 条，入库 {len(merged)} 条（{fmt_counts(merged)}）")
    print(f"→ {args.out}")

# ---------------------------------------------------------------- 题目清单

def cmd_titles(args: argparse.Namespace) -> None:
    out_text()
    recs = load_records(Path(args.records))
    with Path(args.out).open("w", encoding="utf-8") as fh:
        for r in recs:
            fh.write(f"{r['seq']}\t{r['f'].get('Title', '(无题名)')}\n")
    print(f"题目清单 {len(recs)} 条 → {args.out}")

# ---------------------------------------------------------------- 剔除

def read_removal_list(path: Path) -> dict[int, str]:
    data = json.loads(read_text(path))
    if isinstance(data, dict):  # 允许 {"remove": [...]} 包裹
        data = data.get("remove", [])
    out: dict[int, str] = {}
    for it in data:
        if isinstance(it, int):
            out[it] = ""
        else:
            out[int(it["seq"])] = str(it.get("why", ""))
    return out


def cmd_remove(args: argparse.Namespace) -> None:
    out_text()
    recs = load_records(Path(args.records))
    removal: dict[int, str] = {}
    for lp in args.list:
        for seq, why in read_removal_list(Path(lp)).items():
            if seq in removal and why:
                removal[seq] = f"{removal[seq]}；{why}" if removal[seq] else why
            else:
                removal.setdefault(seq, why)
    known = {r["seq"] for r in recs}
    unknown = sorted(set(removal) - known)
    if unknown:
        print(f"⚠ 列表中 {len(unknown)} 个 seq 不在当前记录集（已忽略）：{unknown[:20]}")
    kept = [r for r in recs if r["seq"] not in removal]
    removed = [dict(r, _why=removal[r["seq"]]) for r in recs if r["seq"] in removal and r["seq"] in known]
    dump_jsonl(kept, Path(args.out))
    if args.removed:
        dump_jsonl(removed, Path(args.removed))
    print(f"{len(recs)} → 剔除 {len(removed)} → 保留 {len(kept)} 条（{fmt_counts(kept)}）")
    print(f"→ {args.out}")

# ---------------------------------------------------------------- 转 bib

def split_authors(s: str) -> list[str]:
    return [a.strip() for a in re.split(r"[;；]", s) if a.strip()]


def bib_escape(v: str) -> str:
    return re.sub(r"\s+", " ", v).strip()


def make_key(rec: dict, authors: list[str], year: str) -> str:
    title = rec["f"].get("Title", "")
    base = ""
    if _HAS_PINYIN and authors:
        try:
            surname = "".join(lazy_pinyin(authors[0][:1])).lower()
            core = title
            for w in LEAD_STOP:  # 逐词剥引导词（str.lstrip 不接受元组）
                while core.startswith(w):
                    core = core[len(w):]
            cjk = CJK_RE.findall(core)[:2]
            slug = "".join(lazy_pinyin("".join(cjk))).lower() if cjk else ""
            base = f"{surname}{year}{slug}"
        except Exception:
            base = ""
    if not base:
        ascii_part = re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode().lower())
        base = ascii_part[:20] or f"cnki{rec['seq']:04d}"
    return base


def norm_pages(pc: str) -> str:
    return re.sub(r"(\d)\s*-\s*(\d)", r"\1--\2", pc.strip())


def cmd_bib(args: argparse.Namespace) -> None:
    out_text()
    recs = load_records(Path(args.records))
    seen: dict[str, int] = {}
    lines_out: list[str] = []
    for r in recs:
        f = r["f"]
        authors = split_authors(f.get("Author", "") or f.get("FirstDuty", ""))
        year = (f.get("Year", "") or f.get("PubTime", "")[:4] or "不详").strip()
        key0 = make_key(r, authors, year)
        n = seen.get(key0, 0)
        seen[key0] = n + 1
        key = key0 if n == 0 else f"{key0}{chr(ord('a') + n - 1)}"
        author_field = " and ".join(authors)
        lines = [f"% cnki-pipeline seq={r['seq']} db={r['db']} file={r['file']}"]
        if r["db"] == "博士" or r["db"] == "硕士":
            degree = "博士" if r["db"] == "博士" else "硕士"
            entry_type = "phdthesis"
            body = [
                ("author", author_field),
                ("title", f.get("Title", "")),
                ("school", f.get("Source", "")),
                ("year", year),
                ("type", f"{degree}学位论文"),
            ]
        else:
            entry_type = "article"
            body = [
                ("author", author_field),
                ("title", f.get("Title", "")),
                ("journal", f.get("Source", "")),
                ("year", year),
            ]
            if f.get("Volume"):
                body.append(("volume", f["Volume"]))
            if f.get("Period"):
                body.append(("number", f["Period"]))
            if f.get("PageCount"):
                body.append(("pages", norm_pages(f["PageCount"])))
        if f.get("Keyword"):
            body.append(("keywords", f["Keyword"].replace(";", "; ")))
        if f.get("Summary"):
            body.append(("abstract", f["Summary"]))
        if f.get("DOI"):
            body.append(("doi", f["DOI"]))
        if f.get("URL"):
            body.append(("url", f["URL"]))
        body.append(("language", "zh"))
        lines.append(f"@{entry_type}{{{key},")
        for k, v in body:
            if v:
                lines.append(f"  {k} = {{{bib_escape(str(v))}}},")
        lines.append("}")
        lines_out.append("\n".join(lines))
    Path(args.out).write_text("\n\n".join(lines_out) + "\n", encoding="utf-8")
    if not _HAS_PINYIN:
        print("⚠ 未安装 pypinyin，引用键回退为题名 ASCII/cnkiNNNN 形式")
    print(f"bib 共 {len(recs)} 条 → {args.out}")

# ---------------------------------------------------------------- 阅读清单（由 bib 提取）

ENTRY_SPLIT_RE = re.compile(r"(?m)^@", re.MULTILINE)
FIELD_LINE_RE = re.compile(r"^  (\w+) = \{(.*)\},?$")
COMMENT_RE = re.compile(r"^% cnki-pipeline seq=(\d+) db=(\S+) file=(\S+)$")


def parse_own_bib(text: str) -> list[dict]:
    entries = []
    blocks = ENTRY_SPLIT_RE.split(text)

    def scan_comments(chunk: str) -> list[dict]:
        metas = []
        for ln in chunk.splitlines():
            cm = COMMENT_RE.match(ln)
            if cm:
                metas.append({"seq": int(cm.group(1)), "db": cm.group(2), "file": cm.group(3)})
        return metas

    # 注释行写在条目 @ 行之前、物理上落在上一块尾部 → 归属下一条目
    pending = scan_comments(blocks[0])
    for b in blocks[1:]:
        fields: dict[str, str] = {}
        for ln in b.splitlines():
            fm = FIELD_LINE_RE.match(ln)
            if fm:
                fields[fm.group(1)] = fm.group(2)
        meta = pending[0] if pending else {"seq": 0, "db": "?", "file": "?"}
        entries.append({**meta, "fields": fields})
        pending = scan_comments(b)
    return entries


def cmd_abstracts(args: argparse.Namespace) -> None:
    out_text()
    entries = parse_own_bib(read_text(Path(args.bib)))
    entries = [e for e in entries if e["seq"]]
    with Path(args.out).open("w", encoding="utf-8") as fh:
        fh.write("seq\tkey\t作者\t题名\t摘要\n")
        for e in entries:
            f = e["fields"]
            fh.write(f"{e['seq']}\t{Path(args.bib).stem}:{e['seq']}\t{f.get('author', '')}\t"
                     f"{f.get('title', '')}\t{f.get('abstract', '(摘要缺失，默认保留)')}\n")
    print(f"阅读清单 {len(entries)} 条 → {args.out}")

# ---------------------------------------------------------------- 分卷

def cmd_split(args: argparse.Namespace) -> None:
    out_text()
    text = read_text(Path(args.file))
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    lines = text.splitlines()
    at_idx = [i for i, ln in enumerate(lines) if ln.startswith("@")]
    if at_idx:  # bib：按条目边界切，条目前缀注释随条目走
        starts = []
        for i in at_idx:
            j = i
            while j > 0 and lines[j - 1].startswith("% cnki-pipeline"):
                j -= 1
            starts.append(j)
        units = []
        for k, s in enumerate(starts):
            e = starts[k + 1] if k + 1 < len(starts) else len(lines)
            units.append("\n".join(lines[s:e]).strip() + "\n")
    else:
        units = [ln for ln in lines if ln.strip()]
    per = -(-len(units) // args.parts)
    paths = []
    for i in range(args.parts):
        chunk = units[i * per:(i + 1) * per]
        if not chunk:
            continue
        p = outdir / f"{args.prefix}_part{i + 1}.txt"
        p.write_text("\n\n".join(chunk) + "\n", encoding="utf-8")
        paths.append((p.name, len(chunk)))
    for name, n in paths:
        print(f"{name}: {n} 条")
    print(f"共 {len(units)} 条 → {args.parts} 卷（每卷 ≤{per}）→ {outdir}")

# ---------------------------------------------------------------- 入口

def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("parse", help="合并解析导出 txt 并去重（保首个）")
    p.add_argument("files", nargs="+", help="导出 txt，顺序即去重优先级")
    p.add_argument("--out", required=True, help="输出 records.jsonl")
    p.set_defaults(fn=cmd_parse)

    p = sub.add_parser("titles", help="生成题目清单（seq\\t题名）")
    p.add_argument("--records", required=True)
    p.add_argument("--out", required=True)
    p.set_defaults(fn=cmd_titles)

    p = sub.add_parser("remove", help="按 JSON 列表剔除记录")
    p.add_argument("--records", required=True)
    p.add_argument("--list", nargs="+", required=True, help="剔除清单 JSON，可多个")
    p.add_argument("--out", required=True)
    p.add_argument("--removed", help="（可选）被剔除记录另存 jsonl，含 _why")
    p.set_defaults(fn=cmd_remove)

    p = sub.add_parser("bib", help="records.jsonl → bib")
    p.add_argument("--records", required=True)
    p.add_argument("--out", required=True)
    p.set_defaults(fn=cmd_bib)

    p = sub.add_parser("abstracts", help="由 bib 提取阅读清单")
    p.add_argument("--bib", required=True)
    p.add_argument("--out", required=True)
    p.set_defaults(fn=cmd_abstracts)

    p = sub.add_parser("split", help="均分为 N 卷（bib 按条目边界）")
    p.add_argument("--file", required=True)
    p.add_argument("--parts", type=int, required=True)
    p.add_argument("--outdir", required=True)
    p.add_argument("--prefix", default="chunk")
    p.set_defaults(fn=cmd_split)

    args = ap.parse_args()
    try:
        args.fn(args)
    except Exception as e:  # 报错保留现场
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == "__main__":
    main()
