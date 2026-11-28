# -*- coding: utf-8 -*-
"""页面渲染：整本页图批量导出，或对单页做高倍裁剪放大。

用途
  ① 批量模式：把矢量单线图/分册 PDF 每页渲染成 pages/pNNN.png（标定、叠加、目视判读的底图）。
  ② 裁剪模式：把某一页的局部高倍放大（横担、挂点、辅材这类细节必须先放大再判读）。

用法
  # 批量：渲染第 1~7 页，zoom=2.5（约 180DPI）
  python render_pages.py <PDF> --out-dir pages --pages 1-7 --zoom 2.5

  # 裁剪：第 1 页 x 355..425pt, y 160..275pt，放大 16 倍
  python render_pages.py <PDF> --page 1 --bbox 355,160,425,275 --zoom 16 --out head.png

注意
  · 页坐标是**旋转后**空间（page.rect 空间，原点左上、y 向下），与 pages/pNNN.png 像素
    坐标的关系是「像素 = 页坐标 × zoom」。若某页 page.rotation != 0，务必用本脚本的
    --bbox 直接裁剪（脚本内部处理旋转），不要自己按 mediabox 换算。
依赖：pymupdf
"""
import argparse
import sys
from pathlib import Path


def parse_pages(spec: str, total: int) -> list[int]:
    if spec == "all":
        return list(range(total))
    out: list[int] = []
    for part in spec.split(","):
        part = part.strip()
        if "-" in part:
            a, b = part.split("-", 1)
            out.extend(range(int(a) - 1, int(b)))
        elif part:
            out.append(int(part) - 1)
    return [p for p in out if 0 <= p < total]


def main() -> int:
    ap = argparse.ArgumentParser(description="PDF 页渲染 / 单页高倍裁剪")
    ap.add_argument("pdf", help="PDF 路径")
    ap.add_argument("--out-dir", help="批量模式输出目录（生成 pNNN.png）")
    ap.add_argument("--pages", default="all", help="批量模式页范围，如 1-7 或 1,3,5 或 all")
    ap.add_argument("--zoom", type=float, default=2.5, help="渲染倍率（默认 2.5；细节放大用 16~40）")
    ap.add_argument("--page", type=int, help="裁剪模式页号（1 起）")
    ap.add_argument("--bbox", help="裁剪模式裁剪框 x0,y0,x1,y1（页坐标 pt）")
    ap.add_argument("--out", help="裁剪模式输出 PNG 路径")
    args = ap.parse_args()

    import pymupdf

    pdf = Path(args.pdf)
    if not pdf.exists():
        print(f"找不到 PDF：{pdf}", file=sys.stderr)
        return 2
    doc = pymupdf.open(pdf)

    if args.page and args.bbox and args.out:
        page = doc[args.page - 1]
        rect = pymupdf.Rect(*[float(v) for v in args.bbox.split(",")])
        pm = page.get_pixmap(matrix=pymupdf.Matrix(args.zoom, args.zoom), clip=rect)
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        pm.save(args.out)
        print(f"页 {args.page} 裁剪 {tuple(rect)} zoom={args.zoom} → {args.out} "
              f"({pm.width}x{pm.height}px)")
        return 0

    if not args.out_dir:
        print("批量模式需要 --out-dir；裁剪模式需要 --page/--bbox/--out", file=sys.stderr)
        return 2
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    pages = parse_pages(args.pages, doc.page_count)
    for i in pages:
        page = doc[i]
        pm = page.get_pixmap(matrix=pymupdf.Matrix(args.zoom, args.zoom))
        p = out_dir / f"p{i + 1:03d}.png"
        pm.save(p)
        print(f"p{i + 1:03d}.png  {pm.width}x{pm.height}px  ({page.rect.width:.0f}x{page.rect.height:.0f}pt)")
    print(f"共渲染 {len(pages)} 页 → {out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
