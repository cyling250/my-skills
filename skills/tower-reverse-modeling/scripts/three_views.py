# -*- coding: utf-8 -*-
"""三视图：把 JSON 杆系模型出成正视(x-z)/侧视(y-z)/俯视(x-y)三张图，按构件分类着色。

用途（横担建模后的结构自检）
  · 正视：横担左右是否对称（图纸允许不对称，但必须与图一致）；
  · 侧视：前后两片是否成对（前后必须对称）；
  · 俯视：臂尖的"前后连线"是否把前后两片连成闭合。
  视图只画 z > --zmin 的部分（默认 33.5m，即塔头），并给箭头/轴线定位。

用法
  python three_views.py data/35-AB21D/Z1.json --out-prefix temp/head --zmin 33.5 --highlight-from 513
  # 产物：<prefix>_front.png / _side.png / _top.png；id ≥ highlight-from 的杆件画粗线

分类配色（8 类，与软件默认一致）
  主材 #E64A4A / 横材 #8B5CF6 / 斜材 #5C8FF5 / 辅材 #EDC938
  横担主材 #14B8A6 / 横担斜材 #FF8A3D / 横担辅材 #F472B6 / 横担横材 #A3E635
依赖：Pillow
"""
import argparse
import json
from pathlib import Path

COLORS = {
    "主材": (230, 74, 74), "横材": (139, 92, 246), "斜材": (92, 143, 245), "辅材": (237, 201, 56),
    "横担主材": (20, 184, 166), "横担斜材": (255, 138, 61), "横担辅材": (244, 114, 182),
    "横担横材": (163, 230, 53),
}


def main() -> int:
    ap = argparse.ArgumentParser(description="模型三视图")
    ap.add_argument("model")
    ap.add_argument("--out-prefix", required=True)
    ap.add_argument("--zmin", type=float, default=33.5, help="只画 z ≥ 该值（m）")
    ap.add_argument("--px-per-m", type=float, default=90.0)
    ap.add_argument("--highlight-from", type=int, help="id ≥ 该值的杆件画粗线")
    args = ap.parse_args()

    from PIL import Image, ImageDraw

    d = json.loads(Path(args.model).read_text(encoding="utf-8"))
    pos = {n["id"]: (n["x"], n["y"], n["z"]) for n in d["nodes"]}
    k = args.px_per_m

    def draw(name, ia, ja, ax_label, ay_label):
        pts = [p for p in pos.values() if p[2] >= args.zmin]
        if not pts:
            print(f"z ≥ {args.zmin} 无节点，跳过 {name}")
            return
        i0, i1 = min(p[ia] for p in pts) - 0.4, max(p[ia] for p in pts) + 0.4
        j0, j1 = min(p[ja] for p in pts) - 0.4, max(p[ja] for p in pts) + 0.4
        w, h = int((i1 - i0) * k) + 80, int((j1 - j0) * k) + 80
        img = Image.new("RGB", (w, h), (255, 255, 255))
        dr = ImageDraw.Draw(img)

        def m(p):
            return (40 + (p[ia] - i0) * k, h - 40 - (p[ja] - j0) * k)

        for mem in d["members"]:
            a, b = pos[mem["nodes"][0]], pos[mem["nodes"][1]]
            if a[2] < args.zmin and b[2] < args.zmin:
                continue
            hot = args.highlight_from is not None and mem["id"] >= args.highlight_from
            dr.line([m(a), m(b)], fill=COLORS.get(mem["type"], (0, 0, 0)),
                    width=3 if hot else 1)
        out = f"{args.out_prefix}_{name}.png"
        Path(out).parent.mkdir(parents=True, exist_ok=True)
        img.save(out)
        print(f"{out}  {w}x{h}  {ax_label}={i0:.2f}~{i1:.2f}m  {ay_label}={j0:.2f}~{j1:.2f}m")

    draw("front", 0, 2, "X", "Z")
    draw("side", 1, 2, "Y", "Z")
    draw("top", 0, 1, "X", "Y")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
