# -*- coding: utf-8 -*-
"""墨迹连续性核验：判定"某根候选杆在图纸上到底画没画"。

用途（判读横担/斜杆挂在哪一层时最有力的证据）
  · 对**已判读出**的构件，验证图纸墨迹连续率应 ≈100%；
  · 对**假设不存在**的构件（如对侧横担、更上一层的长斜杆），验证应 ≈0~2%；
  · 空白对照（塔外）应 0%，用来确认方法本身有效。

原理
  高倍渲染该区域，沿候选线每 1px 取样，检查取样点邻域内是否有暗像素；
  连续率 = 命中点数 / 采样点数。曲线（间隙圆等）不影响：候选是直线，墨迹检测只看是否"画到了"。

用法
  python ink_continuity.py <PDF> --page 1 --zoom 30 \
      --line 384.84,196.77,360.96,231.45 --line 383.76,221.73,360.96,231.45 \
      --line 358,200,358,228 --out check.png
  # 同一页可给多条 --line，脚本自动取并集包围盒渲染一次
  # 需要自动判定时加 --expect 0.9（连续率 ≥ 0.9 判"存在"，≤ 0.05 判"不存在"）

输出：每条候选线的连续率（%），以及（给 --expect 时）存在/不存在判定。
依赖：pymupdf、Pillow、numpy
"""
import argparse
import math
from pathlib import Path


def main() -> int:
    ap = argparse.ArgumentParser(description="候选杆墨迹连续性核验")
    ap.add_argument("pdf")
    ap.add_argument("--page", type=int, default=1)
    ap.add_argument("--zoom", type=float, default=30.0, help="渲染倍率（≥20 才稳）")
    ap.add_argument("--line", action="append", required=True,
                    help='候选线 "x0,y0,x1,y1"（页坐标 pt），可重复')
    ap.add_argument("--tol-px", type=int, default=2, help="取样点邻域半径（像素）")
    ap.add_argument("--margin", type=float, default=3.0, help="渲染包围盒外扩（pt）")
    ap.add_argument("--expect", type=float, help="判定阈值：≥该值判存在")
    ap.add_argument("--out", help="渲染图输出路径（可选，便于人工复核）")
    args = ap.parse_args()

    import numpy as np
    import pymupdf
    from PIL import Image

    cands = []
    for s in args.line:
        x0, y0, x1, y1 = [float(v) for v in s.split(",")]
        cands.append(((x0, y0), (x1, y1)))

    xs = [p[0] for c in cands for p in c]
    ys = [p[1] for c in cands for p in c]
    clip = pymupdf.Rect(min(xs) - args.margin, min(ys) - args.margin,
                        max(xs) + args.margin, max(ys) + args.margin)
    page = pymupdf.open(args.pdf)[args.page - 1]
    pm = page.get_pixmap(matrix=pymupdf.Matrix(args.zoom, args.zoom), clip=clip)
    if args.out:
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        pm.save(args.out)
    arr = np.frombuffer(pm.samples, dtype=np.uint8).reshape(pm.height, pm.width, pm.n)
    gray = arr[:, :, :3].mean(axis=2)
    print(f"页 {args.page} 渲染 clip={tuple(round(v, 2) for v in clip)} zoom={args.zoom} "
          f"→ {pm.width}x{pm.height}px" + (f"  图: {args.out}" if args.out else ""))

    r = args.tol_px
    for (a, b) in cands:
        n = max(int(math.dist(a, b) * args.zoom), 1)
        hit = 0
        misses = []
        for i in range(n + 1):
            t = i / n
            x = a[0] + (b[0] - a[0]) * t
            y = a[1] + (b[1] - a[1]) * t
            px = int(round((x - clip.x0) * args.zoom))
            py = int(round((y - clip.y0) * args.zoom))
            win = gray[max(0, py - r):py + r + 1, max(0, px - r):px + r + 1]
            if win.size and (win < 128).any():
                hit += 1
            elif len(misses) < 4:
                misses.append((round(t * 100), px, py))
        ratio = hit / (n + 1)
        verdict = ""
        if args.expect is not None:
            if ratio >= args.expect:
                verdict = " → 存在（有构件）"
            elif ratio <= 0.05:
                verdict = " → 不存在（无线段）"
            else:
                verdict = " → 可疑：既非连续也非空白，需人工放大看"
        print(f"  ({a[0]:.2f},{a[1]:.2f}) → ({b[0]:.2f},{b[1]:.2f})  长 {math.dist(a, b):.2f}pt"
              f"  连续率 {ratio * 100:>5.1f}%{verdict}")
        if misses and ratio < 0.99:
            print(f"      漏点样本(沿杆%,px,py): {misses}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
