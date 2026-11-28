# -*- coding: utf-8 -*-
"""图纸叠加：把 JSON 杆系模型的正视投影按标定叠回单线图页上，肉眼核对落线。

用途
  · 判读完成后核对"模型里的每根杆"是否落在图纸对应线段上；
  · 新改动的杆件用红色加粗，一眼看出新增/改动的位置对不对。

标定怎么给（关键）
  取**两个已知标高层**在图上的 y 坐标（页坐标 pt）：
    --calib 36.0:231.45,40.5:169.05      # z=36.0m 落在 y=231.45pt，z=40.5m 落在 y=169.05pt
  由此得比例尺 S(mm/pt) = Δz·1000/Δy，以及 z=0 的基准行。塔中心线与 X 的对应关系用
  --centerline-x 给（模型 x=0 处的页 x 坐标，pt）。这些值应当来自图面标注（根开/呼高/
  塔顶宽）互相印证，而不是靠像素猜。

用法
  python overlay_on_page.py data/35-AB21D/Z1.json <PDF> --page 1 \
      --bbox 355,160,425,275 --zoom 10 --centerline-x 388.74 \
      --calib 36.0:231.45,40.5:169.05 --highlight-from 513 --out overlay.png
  加 --highlight-from N 可把 id ≥ N 的杆件画成红色粗线。
依赖：pymupdf、Pillow
"""
import argparse
import json
from pathlib import Path


def main() -> int:
    ap = argparse.ArgumentParser(description="模型 → 图纸叠加")
    ap.add_argument("model")
    ap.add_argument("pdf")
    ap.add_argument("--page", type=int, default=1)
    ap.add_argument("--bbox", required=True, help="渲染区域 x0,y0,x1,y1（页坐标 pt）")
    ap.add_argument("--zoom", type=float, default=10.0)
    ap.add_argument("--centerline-x", type=float, required=True, help="模型 x=0 对应的页 x（pt）")
    ap.add_argument("--calib", required=True, help="两个标高层 z:y，如 36.0:231.45,40.5:169.05")
    ap.add_argument("--highlight-from", type=int, help="id ≥ 该值的杆件画红色粗线")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    import pymupdf
    from PIL import Image, ImageDraw

    (z1, y1), (z2, y2) = [(float(a), float(b)) for a, b in
                          (p.split(":") for p in args.calib.split(","))]
    if z2 == z1 or y1 == y2:
        print("标定无效：两个 z 或两个 y 相同")
        return 2
    s = (z2 - z1) * 1000.0 / (y1 - y2)          # mm per pt
    xc = args.centerline_x
    print(f"标定：1pt = {s:.3f} mm   中心线 x={xc}pt   z=0 ↔ y={y1 + z1 * 1000 / s:.3f}pt")

    d = json.loads(Path(args.model).read_text(encoding="utf-8"))
    pos = {n["id"]: (n["x"], n["y"], n["z"]) for n in d["nodes"]}

    def to_pt(x_m, z_m):
        return (xc + x_m * 1000.0 / s, y1 + (z1 * 1000.0 - z_m * 1000.0) / s)

    clip = pymupdf.Rect(*[float(v) for v in args.bbox.split(",")])
    page = pymupdf.open(args.pdf)[args.page - 1]
    pm = page.get_pixmap(matrix=pymupdf.Matrix(args.zoom, args.zoom), clip=clip)
    img = Image.frombytes("RGB", (pm.width, pm.height), pm.samples)
    dr = ImageDraw.Draw(img)

    n_new = 0
    for m in d["members"]:
        a, b = pos[m["nodes"][0]], pos[m["nodes"][1]]
        pa, pb = to_pt(a[0], a[2]), to_pt(b[0], b[2])
        hot = args.highlight_from is not None and m["id"] >= args.highlight_from
        n_new += 1 if hot else 0
        dr.line([(pa[0] - clip.x0) * args.zoom, (pa[1] - clip.y0) * args.zoom,
                 (pb[0] - clip.x0) * args.zoom, (pb[1] - clip.y0) * args.zoom],
                fill=(255, 0, 0) if hot else (120, 200, 255), width=2 if hot else 1)
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    img.save(args.out)
    print(f"杆件 {len(d['members'])} 条投影（红色高亮 {n_new} 条）→ {args.out}  {img.size}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
