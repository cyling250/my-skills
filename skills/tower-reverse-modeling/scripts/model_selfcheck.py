# -*- coding: utf-8 -*-
"""数据自检：杆系 JSON 的完整性 + 基本几何摘要（每次改动模型后先跑这个）。

检查项
  · 节点/杆件 id 是否唯一；杆件引用的节点是否都存在
  · 是否有两端同节点、零长杆件、重复杆件（同两端+同类型）
  · 是否有坐标完全重合的节点、孤立节点（没有任何杆件用到）
  · 按类型统计杆件数；打印 z 层列表与各层节点样式（看是否有意外中间节点）
  · 打印 |x| 最大处的臂尖节点（横担臂尖核对用）

用法
  python model_selfcheck.py data/35-AB21D/Z1.json
  退出码：0 全部通过；1 存在问题。
依赖：仅标准库
"""
import argparse
import json
import sys
from collections import Counter
from pathlib import Path


def main() -> int:
    ap = argparse.ArgumentParser(description="杆系 JSON 自检")
    ap.add_argument("model")
    args = ap.parse_args()

    d = json.loads(Path(args.model).read_text(encoding="utf-8"))
    nodes, members = d["nodes"], d["members"]
    pos = {n["id"]: (n["x"], n["y"], n["z"]) for n in nodes}
    ok = True

    def check(label, bad):
        nonlocal ok
        print(f"{label}: {bad or '无'}")
        ok &= not bad

    check("节点 id 重复", [k for k, v in Counter(n["id"] for n in nodes).items() if v > 1])
    check("杆件 id 重复", [k for k, v in Counter(m["id"] for m in members).items() if v > 1])
    check("引用不存在的节点", [m["id"] for m in members if any(x not in pos for x in m["nodes"])])
    check("两端同节点", [m["id"] for m in members if m["nodes"][0] == m["nodes"][1]])
    check("零长杆件", [m["id"] for m in members if pos[m["nodes"][0]] == pos[m["nodes"][1]]])
    check("重复杆件(同两端+同类型)",
          [k for k, v in Counter((tuple(sorted(m["nodes"])), m["type"]) for m in members).items() if v > 1])
    check("坐标重合的节点", [k for k, v in Counter(pos.values()).items() if v > 1])
    used = {x for m in members for x in m["nodes"]}
    check("孤立节点", [n["id"] for n in nodes if n["id"] not in used])

    print(f"\n模型 {d.get('tower', '?')}  单位 {d.get('unit', '?')}  坐标 {d.get('coordinate', '?')}")
    print(f"节点 {len(nodes)}  杆件 {len(members)}")
    print("类型分布:")
    for t, c in Counter(m["type"] for m in members).most_common():
        print(f"  {t:<8} {c}")
    xs = [p[0] for p in pos.values()]
    zs = [p[2] for p in pos.values()]
    print(f"X {min(xs):.3f}~{max(xs):.3f}  Z {min(zs):.3f}~{max(zs):.3f} m")
    print(f"z 层（{len(set(round(z, 3) for z in zs))} 个）: "
          f"{sorted(set(round(z, 3) for z in zs))}")
    xmax = max(abs(v) for v in xs)
    tips = sorted({(round(p[0], 3), round(p[1], 3), round(p[2], 3)) for p in pos.values()
                   if abs(p[0]) > 0.9 * xmax})
    if tips:
        print(f"|x| 接近最大的节点（横担/地线支架臂尖核对，|x| > {0.9 * xmax:.3f}）: {tips}")

    print(f"\n自检结果: {'全部通过' if ok else '存在问题'}")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
