# 图型代码配方(chart-recipes)

所有配方都以这段开头代码为前提,其中的路径即技能安装路径。视觉规范(排列、字体、
刻度、网格)以 `style-data.md` 为准,本文件只负责代码骨架:

```python
import sys
from pathlib import Path
SKILL_ROOT = Path("<当前会话提供的 scientific-plotting 技能目录>")
sys.path.insert(0, str(SKILL_ROOT / "scripts"))
import numpy as np
import sci_style as ss

ss.apply_style()   # 宋体+TNR 文字 8pt/数字 7.5pt(图例 6pt)、0.7pt 框、1pt 线、主刻度短划网格(已默认开)
```

数据图的通用收尾分三步:先 `ss.cap_axes(ax, xlim=..., ylim=...)` 给坐标轴封头,
再 `ss.save_tiff(fig, path)` 输出交付原件,最后 `ss.png_twin(fig, path)` 生成
Markdown 预览孪生。画布方面,单图用 `ss.new_figure()`(缺省排列一 70×50mm),
多面板用 `ss.new_panels(n)`(超过 4 张自动排成一行三张),长曲线用
`ss.new_panels(n, mode="stack")`。数据序列超过 4 条时用 `ss.colors(n)` 自动补足
稳妥色;数据带误差且用户未说明样式时,先问用户要带帽误差棒 ±SD 还是半透明阴影带。

---

## 0. 多面板工作流(先子图后拼接,正式出图推荐)

多子图不必在一张画布上直绘:先把每张子图按其排列单格尺寸独立渲染成面板文件
(排列一单格 70×50、排列二单格 46.67×33.33),面板**不带编号**,
(a)(b)(c) 由用户后期在 Visio 中标注;再用拼接函数把面板合成总图。
面板是独立的小图,可单独查看、可复用,改版式时只需重新拼接,不必重画。

```python
def panel_a(path):                               # 面板 = 独立小图,不带编号
    ss.apply_style()
    fig, ax = ss.new_figure()                    # 单格画布 = 排列一 70×50
    ...
    ss.cap_axes(ax, xlim=..., ylim=...)
    fig.savefig(path, dpi=600, facecolor="white")

import os; os.makedirs("panels", exist_ok=True)
for i, fn in enumerate((panel_a, panel_b, panel_c, panel_d)):
    fn(f"panels/panel_{'abcd'[i]}.png")

ss.stitch_panels([f"panels/panel_{c}.png" for c in "abcd"],
                 "fig_x.tiff", cols=2)           # 等宽网格:每行 2 张
ss.report_size_mm("fig_x.tiff")                  # 拼接后核对总图画幅
```

各行的面板数或尺寸不同的混合版式(如通栏总览行加一行三张行),用
`ss.stitch_rows(rows, out)` 拼接,`rows` 参数形如 `[[路径,...],[路径,...]]`,
每个元素是该行面板路径的列表;行高取该行最高的面板,行内垂直居中,栅格无缝衔接。
TIFF 采用 LZW 压缩;同名 `.png` 作为 Markdown 预览孪生(拼接两次得到,
或由 TIFF 孪生转换)。

---

## 1. 折线图

```python
fig, ax = ss.new_figure()                       # 排列一单图 70×50mm
x = np.linspace(0, 10, 200)
ax.plot(x, np.sin(x),        color=ss.MAIN, lw=ss.LINE_W, label="Case A")  # 重要线主色
ax.plot(x, np.sin(x - 1.0),  color=ss.GRAY, lw=ss.LINE_W, label="Case B")  # 对比线
ax.plot(x, np.sin(x - 2.0),  color=ss.BLUE, lw=ss.LINE_W, label="Case C")
ax.set_xlabel("Time (s)")
ax.set_ylabel("Amplitude (m)")
ax.legend(loc="best")                           # 无框;遮挡数据就换位置
ss.cap_axes(ax, xlim=(0, 10), ylim=(-1.5, 1.5)) # 封头+主刻度+子刻度
ss.save_tiff(fig, r"fig_line_amplitude.tiff")
```

- 第 1 条序列用主色 `ss.MAIN`,对比线依次用 `ss.GRAY`、`ss.BLUE`、`ss.GREEN`。
- 默认不带 marker;用户要求标出数据点时加 `marker="o", markersize=3, markevery=...`。
- 网格默认已开,不要再调用 `add_grid`。
- **颜色与线型分层**:颜色区分主类别(不同骨干、方法),同一类别内的不同情况用
  线型区分;典型做法是同一骨干的训练与验证曲线共用一种颜色,实线表示训练、
  虚线表示验证(`ls="-"` 与 `ls="--"`)。
- 数值重合且本就有物理意义的曲线(如两条理应相同的链路)保持覆盖,在图注中说明
  即可,不强行加线型区分。
- **轴范围贴数据**:`ylim` 与 `xlim` 按数据极值加约 5% 余量手选整齐值
  (如数据在 0~0.22,`ylim` 取 (0, 0.25)),不拉到远超数据的范围。
- **图例置顶(外部标注)**:图例放图上方时,不要用 `subplots_adjust` 挤压图框,
  改用 `ss.new_panels(n, top_mm=13)` 把画布整体加高 13mm、面板下移,再以
  `ax.legend(loc="lower center", bbox_to_anchor=(0.5, 1.02), ncol=2)` 置顶;
  满高柱状图、分组柱状图加容差线常见此版式。多面板共享图例时同理,图例横跨整个通栏。

## 2. 柱状图

```python
groups = ["A", "B", "C", "D"]
before = [12.1, 15.3, 9.8, 14.2]
after  = [18.4, 19.1, 16.5, 20.3]
xpos = np.arange(len(groups))
w = 0.35
ax.bar(xpos - w/2, before, width=w, color=ss.MAIN, label="Before")
ax.bar(xpos + w/2, after,  width=w, color=ss.GRAY, label="After")   # 纯色无描边
ax.set_xticks(xpos)
ax.set_xticklabels(groups)
ax.set_xlabel("Group")
ax.set_ylabel("Value (m/s)")
ax.legend(loc="best")                            # 无框,优先图内空白处;满高柱改图例置顶(见折线图节)
ss.cap_axes(ax, xlim=(-0.6, len(groups) - 0.4), ylim=(0, 24), cap_x=False)
ss.save_tiff(fig, r"fig_bar_compare.tiff")
ss.png_twin(fig, r"fig_bar_compare.png")         # MD 预览孪生
```

分类轴的封头规则只约束数值轴:x 轴用 `set_xticks` 设类别位置、`set_xticklabels`
设组名,并传 `cap_x=False` 跳过数值封头,次刻度也随之自动去除(类目之间没有
中间值,`cap_axes` 已内置这一处理)。柱子过密时可用 `ss.no_grid(ax)` 关掉网格。
缺失类目(某组没有该系列)传 `np.nan`,柱子自动留空,在图注中说明。

分类标签在留白里装不下时,画幅不动(排列一单图保持 70×50mm),按阶梯顺序处理:
先缩写并在图注中解码(如 RC 表示 rectangular column);再旋转,角度不超过 30°
(`rotation=25~30`,搭配 `ha="right"`),垂直占用约为标签长乘以旋转角的正弦
再加字高,控制在底留白 8.8mm 以内;然后拆成多行;仍不行就问用户。

## 3. 长折线图(时间/波形,横轴单位秒)——排列三

波形、时程类数据使用排列三:画幅为通栏 140×50mm,多道子图依次向下排列。

```python
fs, t_end = 1000.0, 30.0                        # 采样率、时长
t = np.arange(0, t_end, 1/fs)
y = np.sin(2*np.pi*5*t) + 0.3*np.random.randn(t.size)
fig, axes = ss.new_panels(1, mode="stack")      # 通栏单行;多道传 n=道数
ax = axes[0]
# 点数过大(>10万)先等间隔降采样,视觉等价即可:
step = max(1, t.size // 100_000)
ax.plot(t[::step], y[::step], color=ss.MAIN, lw=ss.LINE_W)
ax.set_xlabel("Time (s)")
ax.set_ylabel("Velocity (m/s)")
ss.cap_axes(ax, xlim=(0, t_end))
ss.save_tiff(fig, r"fig_wave_timeseries.tiff")
```

横轴是常规数值轴,不使用日期轴;刻度数不少于 5,封头由 `cap_axes` 保证。
多道时程用 `ss.new_panels(k, mode="stack")`。

## 4. 雷达图(指标对比,仅线条不填充)

```python
fig = ss.new_figure(single_ax=False)
ax = fig.add_subplot(111, polar=True)
fig.subplots_adjust(left=0.16, right=0.84, top=0.84, bottom=0.22)  # 顶部指标名/下方图例留位
metrics = ["Accuracy", "Precision", "Recall", "F1", "Speed"]
vals_a = [0.9, 0.8, 0.85, 0.87, 0.7]
vals_b = [0.8, 0.9, 0.75, 0.82, 0.9]
n = len(metrics)
angles = np.linspace(0, 2*np.pi, n, endpoint=False).tolist()
angles += angles[:1]                             # 闭合
for vals, c, lb in ((vals_a, ss.MAIN, "Model A"), (vals_b, ss.GRAY, "Model B")):
    v = vals + vals[:1]
    ax.plot(angles, v, color=c, lw=ss.LINE_W, label=lb)   # 只画线,严禁 fill
ax.set_xticks(angles[:-1])
ax.set_xticklabels(metrics)
ax.set_ylim(0, 1.0)
ax.set_yticks([0.5, 1.0])                        # 50mm 画幅 7.5pt 数字易挤,圈数宁少勿多
ss.style_polar_frame(ax)                         # 外圈 0.7pt,网格灰/短划/0.5pt
ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.10),
          ncol=2, columnspacing=1.0, handlelength=1.5)   # 画幅小,图例放图下方
ss.save_tiff(fig, r"fig_radar_metrics.tiff")
```

## 5. 热力图(相关性)

```python
data = np.random.randn(8, 8)                     # 换成真实数据
corr = np.corrcoef(data)
n = corr.shape[0]
fig, ax = ss.new_figure()
fig.subplots_adjust(right=0.78)                  # 右侧留出 colorbar+刻度数字的位置
im = ax.imshow(corr, cmap="RdBu_r", vmin=-1, vmax=1)
ax.set_xticks(range(n)); ax.set_yticks(range(n))
ax.set_xticklabels([f"V{i+1}" for i in range(n)], rotation=45, ha="right")
ax.set_yticklabels([f"V{i+1}" for i in range(n)])
if n <= 5:                                       # 50mm 画幅:格子够大才放得下 "-0.12"
    for i in range(n):
        for j in range(n):
            v = corr[i, j]
            ax.text(j, i, f"{v:.2f}", ha="center", va="center",
                    color="white" if abs(v) > 0.6 else "black")
cbar = fig.colorbar(im, ax=ax, fraction=0.05, pad=0.03)
cbar.outline.set_linewidth(ss.FRAME_W)           # colorbar 带框 0.7pt
cbar.set_label("Pearson r")
ss.save_tiff(fig, r"fig_heatmap_corr.tiff")
```

热力图无传统坐标轴,封头规则不适用;50mm 画幅下行列超过 5 时格内放不下数字,一律省略标注。

## 6. 示意图(必须 SVG,圆角矩形+箭头;视觉规范见 style-schematic.md)

示意图遵循 `style-schematic.md`:全部使用圆角矩形,橙、蓝分组框 3pt,细节框
0.7pt 黑边黑字,嵌入真实感元素,符号固化。画幅自由,视觉比例按 14.4cm 与
10.5pt 设计;matplotlib 路线可用 `plt.figure(figsize=...)` 取自由尺寸,再用
`ss.save_svg` 输出,直接写 SVG XML 也可以。

```python
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

fig = plt.figure(figsize=(190/25.4, 64/25.4))    # 示意图画幅自由
ax = fig.add_axes([0, 0, 1, 1]); ax.axis("off")
ax.set_xlim(0, 1); ax.set_ylim(0, 1)

def box(x, y, w, h, text, fc="white", ec="black", lw=0.7):
    ax.add_patch(FancyBboxPatch((x, y), w, h,
                 boxstyle="round,pad=0.008,rounding_size=0.015",
                 fc=fc, ec=ec, lw=lw))           # 全部圆角;细节框 0.7pt 黑边
    ax.text(x + w/2, y + h/2, text, ha="center", va="center", color="black")

def arrow(p1, p2, color="black"):
    ax.add_patch(FancyArrowPatch(p1, p2, arrowstyle="-|>",
                 mutation_scale=14, lw=ss.LINE_W, color=color))

box(0.08, 0.60, 0.24, 0.14, "Signal\nacquisition")
box(0.42, 0.60, 0.24, 0.14, "Preprocessing")
box(0.76, 0.60, 0.20, 0.14, "Feature\nextraction")
arrow((0.32, 0.67), (0.42, 0.67))
arrow((0.66, 0.67), (0.76, 0.67))

# 分组框:一个模块的原理用一个 3pt 圆角矩形框起来(橙/蓝色系)
ax.add_patch(FancyBboxPatch((0.04, 0.54), 0.98-0.08, 0.28,
             boxstyle="round,pad=0.008,rounding_size=0.02",
             fc="none", ec="#D95F02", lw=3.0))

# 单模块原理:绘制真实对象+算法运行过程(图文结合),不是纯框线
xs = np.linspace(0.08, 0.30, 100)
ax.plot(xs, 0.30 + 0.06*np.sin(2*np.pi*3*(xs-0.08)/0.22),
        color=ss.MAIN, lw=ss.LINE_W)

ss.save_svg(fig, r"schematic_signal_flow.svg")   # 必须 SVG
ss.png_twin(fig, r"schematic_signal_flow.png")   # 预览孪生
```

## 7. 误差的两种合法画法(先问用户选哪种)

误差有两种合法画法,动手前先问用户选哪一种:带帽端 ±SD 的误差棒,或半透明阴影带。

```python
# (a) 带帽端 ±SD 误差棒
ax.errorbar(x, y, yerr=sd, capsize=3, ls="-", lw=ss.LINE_W, color=ss.MAIN)

# (b) 半透明阴影带
ax.plot(x, y, color=ss.MAIN, lw=ss.LINE_W)
ax.fill_between(x, y - sd, y + sd, color=ss.MAIN, alpha=0.15, lw=0)
```

## 8. 统计显著性标注

```python
ax.bar([0, 1], [12.1, 18.4], width=0.5, color=[ss.MAIN, ss.GRAY])
ax.set_xticks([0, 1]); ax.set_xticklabels(["Ctrl", "Treat"])
ss.cap_axes(ax, xlim=(-0.6, 1.6), ylim=(0, 22), cap_x=False)
ss.add_sig(ax, 0, 1, y=19.5, h=0.6, p=0.003)     # → 标 " ** "
ss.save_tiff(fig, r"fig_bar_sig.tiff")
```

---

## 自查提醒(写完脚本后)

1. 有没有 `apply_style()`?有没有手写 rcParams 覆盖规范(禁止)?
2. 画布是不是 `new_figure()` / `new_panels()` 出来的?排列尺寸对照 style-data.md 第 1 节。
3. 出图前是否调用了 `cap_axes`?热力图/雷达图除外。
4. 颜色 >4 条用 `ss.colors(n)` 了吗?误差样式问过用户了吗?
5. 第 1 条序列是不是主色 `ss.MAIN`?对比线是不是 GRAY/BLUE/GREEN 色带?
6. 输出扩展名对吗:数据图 `.tiff`(+`.png` 孪生)、示意图 `.svg`(+`.png` 孪生)?
7. 图内是否**不带** (a)(b)(c) 编号(编号由用户在 Visio 标注)?仅用户明确要求时才调 `label_panels`。
