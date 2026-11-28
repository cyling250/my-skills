# -*- coding: utf-8 -*-
"""在可搜索 PDF 里按关键字定位页（单线图源版 PDF 自带文本，可直接搜塔型名）。

用途
  · 单线图定位：搜「35-AB21D-Z1」直接得到该塔型所在页，不用翻整本；
  · 核对：搜模块号可一次列出该模块占用的全部页（如 35-AB21D → 第 1~7 页）。

用法
  python find_page.py <PDF> --query 35-AB21D-Z1
  python find_page.py <PDF> --query 35-AB21D --pages 1-20
  # 扫描件（如分册正文）没有文本层，搜不到属正常——那类页面按 metadata-extraction.md 走目录

依赖：pymupdf
"""
import argparse
from pathlib import Path


def main() -> int:
    ap = argparse.ArgumentParser(description="PDF 文本搜索定位页")
    ap.add_argument("pdf")
    ap.add_argument("--query", required=True, help="关键字，如 35-AB21D-Z1")
    ap.add_argument("--pages", help="限定搜索范围 a-b（PDF 页码，1 起）")
    ap.add_argument("--max", type=int, default=20, help="最多打印多少命中页")
    args = ap.parse_args()

    import pymupdf

    doc = pymupdf.open(args.pdf)
    lo, hi = 1, doc.page_count
    if args.pages:
        a, b = args.pages.split("-")
        lo, hi = int(a), int(b)

    hits = []
    for i in range(lo - 1, min(hi, doc.page_count)):
        page = doc[i]
        if page.search_for(args.query):
            head = " ".join(page.get_text().split())[:70]
            hits.append((i + 1, head))

    print(f"{Path(args.pdf).name}（共 {doc.page_count} 页）：搜索 {args.query!r} "
          f"→ 命中 {len(hits)} 页")
    for pno, head in hits[:args.max]:
        print(f"  PDF 第 {pno} 页：{head}")
    if not hits:
        print("  （无命中：该 PDF 可能没有文本层，扫描件请按目录页定位）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
