# -*- coding: utf-8 -*-
"""矢量直线段导出：把单线图页里的直线段抽成 JSON（供核验/定位用，不用于取几何尺寸）。

为什么要这么写
  · **不要用 page.get_drawings()**：图元在 XObject 里，返回坐标未应用变换，是乱码。
  · 正确姿势：page.get_svg_image() 导出 SVG，再解析 <path> 的 d 属性，**逐条应用
    transform 矩阵**（SVG 的 matrix(a,b,c,d,e,f) 映射 (x,y)→(ax+cy+e, bx+dy+f)）。
  · 必须处理 H/h/V/v 直线命令与命令的隐式重复（"L x y x y x y"），否则只抓到少量线段。
  · 曲线（C/S/Q/T/A）一律跳过——间隙圆、跳线都是曲线，正好借此把它们滤掉。

用法
  python vector_lines.py <PDF> --page 1 --out segs.json
  python vector_lines.py <PDF> --page 1 --out segs.json --bbox 300,150,430,770   # 只留该区域
  python vector_lines.py <PDF> --page 1 --bands                                  # 打印 x 条带分布，定位塔身

输出 JSON
  {"page_rect": [w,h], "segments": [[[x0,y0],[x1,y1]], ...]}   # 页坐标 pt（旋转后空间）
依赖：pymupdf
"""
import argparse
import json
import re
from pathlib import Path

PATH_RE = re.compile(r"<path\b([^>]*?)/?>", re.S)
ATTR_RE = re.compile(r'(\w[\w:-]*)\s*=\s*"([^"]*)"')
TOK_RE = re.compile(r"[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")
ARGC = {"C": 6, "S": 4, "Q": 4, "T": 2, "A": 7}


def parse_transform(s: str):
    if not s:
        return (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)
    s = s.strip()
    m = re.match(r"matrix\(([^)]*)\)", s)
    if m:
        return tuple(float(x) for x in TOK_RE.findall(m.group(1)))
    m = re.match(r"translate\(([^)]*)\)", s)
    if m:
        v = [float(x) for x in TOK_RE.findall(m.group(1))]
        return (1.0, 0.0, 0.0, 1.0, v[0], v[1] if len(v) > 1 else 0.0)
    m = re.match(r"scale\(([^)]*)\)", s)
    if m:
        v = [float(x) for x in TOK_RE.findall(m.group(1))]
        return (v[0], 0.0, 0.0, v[-1], 0.0, 0.0)
    return (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)


def apply(m, p):
    a, b, c, d, e, f = m
    return (a * p[0] + c * p[1] + e, b * p[0] + d * p[1] + f)


def segs_from_path(d: str) -> list:
    toks = TOK_RE.findall(d)
    i, cur, start, segs, cmd = 0, None, None, [], None
    while i < len(toks):
        t = toks[i]
        if re.match(r"[A-Za-z]", t):
            cmd = t
            i += 1
            if cmd in "Zz":
                if cur and start and cur != start:
                    segs.append((cur, start))
                cur = start
            continue
        if cmd is None:
            i += 1
            continue
        up, rel = cmd.upper(), cmd.islower()
        if up == "M":
            x, y = float(toks[i]), float(toks[i + 1]); i += 2
            if rel and cur:
                x, y = cur[0] + x, cur[1] + y
            cur = (x, y); start = cur
            cmd = "l" if rel else "L"
        elif up == "L":
            x, y = float(toks[i]), float(toks[i + 1]); i += 2
            if rel:
                x, y = cur[0] + x, cur[1] + y
            segs.append((cur, (x, y))); cur = (x, y)
        elif up == "H":
            v = float(toks[i]); i += 1
            x = cur[0] + v if rel else v
            segs.append((cur, (x, cur[1]))); cur = (x, cur[1])
        elif up == "V":
            v = float(toks[i]); i += 1
            y = cur[1] + v if rel else v
            segs.append((cur, (cur[0], y))); cur = (cur[0], y)
        elif up in ARGC:
            i += ARGC[up]
        else:
            i += 1
    return segs


def main() -> int:
    ap = argparse.ArgumentParser(description="单线图页 → 直线段 JSON")
    ap.add_argument("pdf")
    ap.add_argument("--page", type=int, default=1)
    ap.add_argument("--out", help="输出 JSON 路径")
    ap.add_argument("--bbox", help="只保留完全落在该框内的线段 x0,y0,x1,y1")
    ap.add_argument("--bands", action="store_true", help="打印 x 条带分布（定位塔身用）")
    args = ap.parse_args()

    import pymupdf

    doc = pymupdf.open(args.pdf)
    page = doc[args.page - 1]
    svg = page.get_svg_image(matrix=pymupdf.Matrix(1, 1))

    segs = []
    for pm in PATH_RE.finditer(svg):
        attrs = dict(ATTR_RE.findall(pm.group(1)))
        d = attrs.get("d")
        if not d:
            continue
        tf = parse_transform(attrs.get("transform"))
        for p0, p1 in segs_from_path(d):
            segs.append((apply(tf, p0), apply(tf, p1)))

    if args.bbox:
        x0, y0, x1, y1 = [float(v) for v in args.bbox.split(",")]
        segs = [s for s in segs
                if x0 <= min(s[0][0], s[1][0]) and max(s[0][0], s[1][0]) <= x1
                and y0 <= min(s[0][1], s[1][1]) and max(s[0][1], s[1][1]) <= y1]

    xs = [p[0] for s in segs for p in s]
    ys = [p[1] for s in segs for p in s]
    print(f"页 {args.page}（{page.rect.width:.1f}x{page.rect.height:.1f}pt） → 直线段 {len(segs)} 条")
    if segs:
        print(f"包围盒 x {min(xs):.2f}~{max(xs):.2f}  y {min(ys):.2f}~{max(ys):.2f}")

    if args.bands:
        band: dict[int, int] = {}
        for p0, p1 in segs:
            k = int((p0[0] + p1[0]) / 2 // 25) * 25
            band[k] = band.get(k, 0) + 1
        print("x 条带分布（每 25pt 一档，塔身/表格所在列一眼可见）:")
        for k in sorted(band):
            print(f"  x {k:>4}-{k + 25:>4}: {band[k]:>5}  " + "#" * min(60, band[k] // 4))

    if args.out:
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        Path(args.out).write_text(json.dumps(
            {"page_rect": [page.rect.width, page.rect.height],
             "segments": [[list(a), list(b)] for a, b in segs]}, ensure_ascii=False),
            encoding="utf-8")
        print("已写:", args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
