# -*- coding: utf-8 -*-
"""
科研绘图规范样式模块(scientific-plotting 技能配套脚本)

用途:为数据图/展示图/示意图提供统一 matplotlib 样式。
     字体:宋体+Times New Roman;文字 8pt,刻度数字 7.5pt,图例 6pt。
     线宽分三档:数据线 1pt,图框与刻度线 0.7pt,网格 0.5pt(短划线,仅主网格)。
     刻度朝内、只在下边和左边;主刻度长 1.47mm,次刻度长 0.7mm,
     次刻度二分主刻度。配色为四色定序:#CB0505 主线,之后依次灰、蓝、绿,
     超过 4 条自动补稳妥色。
     画幅与字号基准(2026-12-11 定稿):70×50mm(7×5cm,紧凑布局),
     其他目标高度按 k=H/50 等比缩放。排列一:单图 70×50,两图 140×50,
     3-4 图 140×100;排列二:一行三张,每张 46.67×33.33;
     排列三:长曲线通栏 140×50,逐行向下。子图编号 (a)(b)(c) 由用户
     在 Visio 中标注,脚本不打编号。出处留档:师兄样张 272×190mm、
     数字 28pt、文字 30pt,只作比例参考。详见同技能 SKILL.md 与
     references/style-*.md。
依赖:matplotlib、numpy、Pillow(TIFF 输出需要)

用法:
    import sys
    from pathlib import Path
    SKILL_ROOT = Path("<当前会话提供的 scientific-plotting 技能目录>")
    sys.path.insert(0, str(SKILL_ROOT / "scripts"))
    import sci_style as ss
    ss.apply_style()
    fig, axes = ss.new_panels(2)        # 两图排列 140×50(编号由用户 Visio 标注)
    ...
    ss.cap_axes(ax, xlim=(0, 10))
    ss.save_tiff(fig, r"out.tiff")
    ss.png_twin(fig, r"out.png")        # 预览孪生(MD 引用 PNG,交付 TIFF)
"""

import matplotlib as mpl
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.ticker import AutoMinorLocator, MaxNLocator, NullLocator

# ---------- 规范常量(与 SKILL.md / style-*.md 一致,勿随意改动) ----------
MM = 1 / 25.4                       # 毫米 -> 英寸

# 画幅与字号基准(2026-12-11 用户定稿):工作画幅 70×50mm(7×5cm,紧凑布局),
# 文字 8pt、刻度数字 7.5pt、图例 6pt;其他目标高度按 k=H/50 等比缩放。
# 出处留档:师兄样张 272×190mm、数字 28pt、文字 30pt,只作比例参考,不作推导源。
PANEL_W_MM, PANEL_H_MM = 70.0, 50.0        # 排列一:单张子图 7×5cm
ROW_W_MM = 2.0 * PANEL_W_MM                # 通栏宽 140mm(排列一多图/排列三)
ROW3_W_MM, ROW3_H_MM = 2/3 * PANEL_W_MM, 2/3 * PANEL_H_MM   # 排列二:一行三张 46.667×33.333
CELL_GAP_MM = 0.0                       # 栅格无缝:2×70=140、3×46.67=140;
                                        # 子图间视觉间隔由面板内留白提供

# 每张子图四周留白 (mm):按 8pt 文字的实际占用宽度标定,与画幅解耦
# (9pt 时代标定值为 12.5/2.5/10.0/2.5)
MARGIN_L_MM = 11.0
MARGIN_R_MM = 2.2
MARGIN_B_MM = 8.8
MARGIN_T_MM = 2.2

FONT_FAMILY = "serif"
FONT_SERIF = ["Times New Roman", "SimSun"]   # 西文 Times New Roman,中文回退宋体
TEXT_SIZE = 8.0                              # 文字/轴标题 8pt
NUM_SIZE = 7.5                               # 刻度数字 7.5pt,略小于文字
LEGEND_SIZE = 6.0                            # 图例 6pt
PANEL_LABEL_SIZE = 9.3                       # 子图编号备用字号(默认不打编号,见 label_panels)
FONT_SIZE = TEXT_SIZE                        # 兼容旧脚本的历史别名(等于文字字号)
LINE_W = 1.0                                 # 数据线宽(pt):图内的折线、柱状、误差棒
FRAME_W = 0.7                                # 图框与刻度线宽(pt):外部骨架
GRID_W = 0.5                                 # 网格线宽(pt)
TICK_MAJOR_PT = 1.47 * 72.0 / 25.4           # 主刻度长 1.47mm(2.1mm×0.7),合 4.17pt
TICK_MINOR_PT = 0.7 * 72.0 / 25.4            # 次刻度长 0.7mm(1.0mm×0.7),合 1.98pt
DPI = 600                                    # 交付分辨率

MAIN = (203 / 255, 5 / 255, 5 / 255)         # #CB0505 重要线主色
GRAY = (89 / 255, 89 / 255, 89 / 255)        # #595959 对比色 1
BLUE = (0 / 255, 24 / 255, 191 / 255)        # #0018BF 对比色 2
GREEN = (0 / 255, 94 / 255, 63 / 255)        # #005E3F 对比色 3
COLORS = [MAIN, GRAY, BLUE, GREEN]           # 四色定序:第 1 条=主线
# >4 条时自动补的同风格稳妥色(低饱和、白底可辨,按序取用)
EXTENDED_COLORS = [
    (230 / 255, 159 / 255, 0 / 255),         # #E69F00 橙
    (86 / 255, 180 / 255, 233 / 255),        # #56B4E9 天蓝
    (204 / 255, 121 / 255, 167 / 255),       # #CC79A7 玫红
    (106 / 255, 61 / 255, 154 / 255),        # #6A3D9A 紫
    (177 / 255, 89 / 255, 40 / 255),         # #B15928 棕
]
GRID_GRAY = (128 / 255, 128 / 255, 128 / 255)

# 兼容旧脚本的历史别名
RED = MAIN
BLACK = GRAY


def apply_style():
    """应用全局 rcParams。每个绘图脚本开头调用一次。"""
    mpl.rcParams.update({
        # 字体:西文 Times New Roman、中文宋体(mpl>=3.6 逐字回退,
        # font.family 必须直接给具体字体名列表);mathtext 用 stix
        "font.family":       FONT_SERIF,
        "font.serif":        FONT_SERIF,
        "mathtext.fontset":  "stix",
        "font.size":         TEXT_SIZE,
        "axes.titlesize":    TEXT_SIZE,
        "axes.labelsize":    TEXT_SIZE,
        "xtick.labelsize":   NUM_SIZE,
        "ytick.labelsize":   NUM_SIZE,
        "legend.fontsize":   LEGEND_SIZE,
        # 框线:四边全画 0.7pt;主/次刻度线均 0.7pt
        "axes.linewidth":    FRAME_W,
        "xtick.major.width": FRAME_W,
        "ytick.major.width": FRAME_W,
        "xtick.minor.width": FRAME_W,
        "ytick.minor.width": FRAME_W,
        # 刻度:朝内;仅下/左两边有刻度(上/右只画边框);主 1.47mm、次 0.7mm
        "xtick.major.size":  TICK_MAJOR_PT,
        "ytick.major.size":  TICK_MAJOR_PT,
        "xtick.minor.size":  TICK_MINOR_PT,
        "ytick.minor.size":  TICK_MINOR_PT,
        "xtick.direction":   "in",
        "ytick.direction":   "in",
        "xtick.top":         False,
        "ytick.right":       False,
        "xtick.minor.visible": True,
        "ytick.minor.visible": True,
        # 网格:默认开,仅主网格(无次网格),点划线 0.5pt,置于数据线下方
        "axes.grid":         True,
        "axes.grid.which":   "major",
        "axes.axisbelow":    True,
        "grid.linestyle":    "--",
        "grid.linewidth":    GRID_W,
        "grid.color":        GRID_GRAY,
        # 图例无边框
        "legend.frameon":    False,
        # 背景纯白
        "figure.facecolor":  "white",
        "axes.facecolor":    "white",
        "savefig.facecolor": "white",
        # SVG 中文字保持为文本(便于 Visio/AI 二次编辑)
        "svg.fonttype":      "none",
        "axes.unicode_minus": False,
    })


def colors(n):
    """n 条序列的规范配色:前 4 条按四色定序,更多自动补同风格稳妥色。"""
    if n <= len(COLORS):
        return COLORS[:n]
    need = n - len(COLORS)
    if need > len(EXTENDED_COLORS):
        raise ValueError(f"序列数 {n} 超出可用色板({len(COLORS) + len(EXTENDED_COLORS)}),先合并类别")
    return COLORS + EXTENDED_COLORS[:need]


def _panel_axes(fig, x_mm, y_mm, w_mm, h_mm, t_mm=None):
    """在画布 (x_mm, y_mm) 处放一张子图;子图内部按 MARGIN_*_MM 留白。
    t_mm:顶部留白,缺省 MARGIN_T_MM;面板编号 (a)(b)(c) 画在框外左上,
    需要更高顶留白时传大值。"""
    t = MARGIN_T_MM if t_mm is None else t_mm
    W, H = fig.get_size_inches()[0] / MM, fig.get_size_inches()[1] / MM
    ax = fig.add_axes([(x_mm + MARGIN_L_MM) / W,
                       1 - (y_mm + h_mm - MARGIN_B_MM) / H,
                       (w_mm - MARGIN_L_MM - MARGIN_R_MM) / W,
                       (h_mm - MARGIN_B_MM - t) / H])
    return ax


def new_panels(n, mode=None, top_mm=0.0, gap_mm=0.0):
    """按论文排列规范新建多面板画布,返回 (fig, [ax, ...])。

    mode 缺省按 n 自动:
      n=1   排列一 单图       70×50
      n=2   排列一 一行两图   140×50
      n=3-4 排列一 两行(2+1) 140×100
      n>4   排列二 一行三张   每张 46.67×33.33,行数=ceil(n/3)
    mode 显式指定:
      "row3"  强制排列二(含 n<=4 的批量展示场景)
      "stack" 排列三 长曲线通栏逐行向下,每行 140×50
    top_mm:图例置顶等外部标注高度——画布整体加高该值,面板下移;
    图例随后用 ax.legend(loc="lower center", bbox_to_anchor=(0.5, 1.02))。
    未用满的栅格槽不生成坐标轴。子图编号用 label_panels() 统一打。
    """
    if n < 1:
        raise ValueError("n 至少为 1")
    if mode is None:
        mode = "auto"
    if mode == "stack":
        rows = n
        w_cell, h_cell = ROW_W_MM, PANEL_H_MM
        cols = 1
    elif mode == "row3" or n > 4:
        rows = (n + 2) // 3
        w_cell, h_cell = ROW3_W_MM, ROW3_H_MM
        cols = 3
    elif n == 1:
        rows, cols, w_cell, h_cell = 1, 1, PANEL_W_MM, PANEL_H_MM
    elif n == 2:
        rows, cols, w_cell, h_cell = 1, 2, PANEL_W_MM, PANEL_H_MM
    else:  # n = 3 或 4:两行,上行两张、下行靠左
        rows, cols, w_cell, h_cell = 2, 2, PANEL_W_MM, PANEL_H_MM
    W = cols * w_cell + (cols - 1) * gap_mm if cols > 1 else w_cell
    if cols == 3:
        W = 3 * w_cell + 2 * gap_mm
    H = top_mm + rows * h_cell + (rows - 1) * gap_mm
    fig = plt.figure(figsize=(W * MM, H * MM))
    t_head = MARGIN_T_MM                           # 编号与框顶平齐,不额外占高
    axes = []
    for i in range(n):
        r, c = divmod(i, cols)
        x_mm = c * (w_cell + gap_mm)
        y_mm = top_mm + r * (h_cell + gap_mm)   # 自顶向下
        axes.append(_panel_axes(fig, x_mm, y_mm, w_cell, h_cell, t_mm=t_head))
    return fig, axes


PANEL_LABEL_HEAD_MM = 2.5                  # 子图格顶缘额外留白(编号不再占用)


def label_panels(axes, labels=None):
    """子图编号(默认不用):编号 (a)(b)(c) 由用户后期在 Visio 中标注,
    脚本一律不打编号;仅当用户明确要求脚本编号时才调用本函数。
    标在子图格子左上角、与线框上边缘平齐,横向挂在左侧留白内,9.3pt。
    编号不占用框上高度,面板顶部留白因此收窄,线框可以更高。

    单图不要调用;多面板默认也不调用(用户 Visio 标注)。
    """
    if labels is None:
        labels = [f"({chr(97 + i)})" for i in range(len(axes))]
    for ax, lab in zip(axes, labels):
        fig = ax.figure
        W, H = (s / MM for s in fig.get_size_inches())
        bb = ax.get_position()
        x = bb.x0 - (MARGIN_L_MM - 0.5) / W     # 格子左缘内缩 0.5mm,给 y 首位刻度让距
        y = bb.y1                               # 与线框上边缘平齐
        ax.text(x, y, lab, transform=fig.transFigure,
                ha="left", va="top", fontsize=PANEL_LABEL_SIZE)


def new_figure(w_mm=PANEL_W_MM, h_mm=PANEL_H_MM, single_ax=True,
               margins=True):
    """自由尺寸画布(毫米)。数据图单张用缺省 70×50(排列一);
    示意图/展示图可用任意尺寸(视觉比例按"14.4cm 宽-10.5pt 文字"设计)。
    single_ax=True 返回 (fig, ax);margins=False 时不做子图留白
    (示意图全幅自绘时用)。"""
    fig = plt.figure(figsize=(w_mm * MM, h_mm * MM))
    if margins and single_ax:
        fig.subplots_adjust(left=MARGIN_L_MM / w_mm,
                            right=1 - MARGIN_R_MM / w_mm,
                            bottom=MARGIN_B_MM / h_mm,
                            top=1 - MARGIN_T_MM / h_mm)
    if single_ax:
        return fig, fig.add_subplot(111)
    return fig


def new_figure_axbox(ax_w_mm=56.8, ax_h_mm=39.0,
                     l_mm=None, r_mm=None, b_mm=None, t_mm=None,
                     single_ax=True):
    """按"图框(坐标区)尺寸"新建画布:图框严格 = ax_w×ax_h mm,
    画布 = 图框 + 四边留白。图例置顶等外部标注把高度计入 t_mm。
    缺省图框 56.8×39.0 = 排列一单图 70×50 扣除标准留白。"""
    l = MARGIN_L_MM if l_mm is None else l_mm
    r = MARGIN_R_MM if r_mm is None else r_mm
    b = MARGIN_B_MM if b_mm is None else b_mm
    t = MARGIN_T_MM if t_mm is None else t_mm
    w = ax_w_mm + l + r
    h = ax_h_mm + b + t
    fig = plt.figure(figsize=(w * MM, h * MM))
    fig.subplots_adjust(left=l / w, right=1 - r / w, bottom=b / h, top=1 - t / h)
    if single_ax:
        return fig, fig.add_subplot(111)
    return fig


def _capped_ticks(lo, hi, min_ticks=5):
    """在 [lo, hi] 内生成不少于 min_ticks 个『好看』的刻度。

    封头原则:端点落在刻度上;但**不强行封头**——端点与相邻刻度的间距
    小于平均间距一半时,宁缺该端点刻度(挤压重叠比缺封头更糟),调用方应
    改选落在网格上的范围。"""
    ticks = np.array([])
    for nbins in range(min_ticks, min_ticks + 6):
        values = MaxNLocator(nbins=nbins).tick_values(lo, hi)
        values = values[(values >= lo - 1e-12) & (values <= hi + 1e-12)]
        if values.size >= min_ticks:
            ticks = values
            break
    if ticks.size == 0:                       # 兜底:均匀取 min_ticks 个
        ticks = np.linspace(lo, hi, min_ticks)
    tol = (hi - lo) * 1e-6
    med = np.median(np.diff(ticks)) if ticks.size > 1 else (hi - lo)
    for end in (lo, hi):                      # 封头:端点是刻度且不挤邻刻度
        near = np.min(np.abs(ticks - end)) if ticks.size else np.inf
        if not np.any(np.abs(ticks - end) <= tol) and near >= 0.5 * med:
            ticks = np.sort(np.append(ticks, end))
    return ticks


def cap_axes(ax, xlim=None, ylim=None, min_ticks=5, cap_x=True, cap_y=True):
    """坐标轴封头:X/Y 轴首尾必须有刻度数字,且每轴至少 min_ticks 个主刻度;
    数值轴同时挂子刻度定位器(次刻度二分主刻度,不标数字)。

    xlim/ylim 传 (lo, hi);缺省时用当前自动范围。放在出图前最后一步调用。
    分类轴(如柱状图的组名、月份)传 cap_x=False 跳过,保留原类别刻度;
    **分类轴同时不挂次刻度**(类目之间没有中间值,1.5 月无意义);
    封头规则只用于数值轴。范围选择先观察数据:如 1.1–5.5 → 0–6 间距 1;
    0.95–0.99 → 0.94–1 间距 0.01;等间距封头,不强行封头。
    """
    if xlim is not None:
        ax.set_xlim(xlim)
    if ylim is not None:
        ax.set_ylim(ylim)
    if cap_x:
        ax.set_xticks(_capped_ticks(*ax.get_xlim(), min_ticks))
        ax.xaxis.set_minor_locator(AutoMinorLocator(2))
    else:
        ax.xaxis.set_minor_locator(NullLocator())   # 分类轴无次刻度
    if cap_y:
        ax.set_yticks(_capped_ticks(*ax.get_ylim(), min_ticks))
        ax.yaxis.set_minor_locator(AutoMinorLocator(2))


def no_grid(ax):
    """网格默认开;确需无网格的图(如柱状图太密)用它显式关掉。"""
    ax.grid(False)


def add_grid(ax):
    """历史兼容入口:网格已由 apply_style 默认打开,本函数仅作显式确认。"""
    ax.grid(True, which="major", linestyle="--",
            linewidth=GRID_W, color=GRID_GRAY)
    ax.set_axisbelow(True)


def style_polar_frame(ax):
    """雷达图外圈与网格线遵守线宽规范(外圈 0.7pt,网格灰/短划/0.5pt)。"""
    ax.spines["polar"].set_linewidth(FRAME_W)
    ax.grid(True, linestyle="--", linewidth=GRID_W, color=GRID_GRAY)
    ax.set_axisbelow(True)


def add_sig(ax, x1, x2, y, h, p):
    """统计显著性星号标注:在两比较组之间画横线+竖须并标 */**/***/ns。

    x1/x2 为两组的 x 位置,y 为横线高度,h 为竖须高度,p 为 P 值。
    体系:* P<0.05,** P<0.01,*** P<0.001,ns 不显著。
    """
    if p < 0.001:
        text = "***"
    elif p < 0.01:
        text = "**"
    elif p < 0.05:
        text = "*"
    else:
        text = "ns"
    ax.plot([x1, x1, x2, x2], [y, y + h, y + h, y],
            lw=LINE_W, color=GRAY, clip_on=False)
    ax.text((x1 + x2) / 2, y + h, text, ha="center", va="bottom",
            fontsize=FONT_SIZE)


def save_tiff(fig, path, dpi=DPI):
    """按规范输出交付原件:TIFF 600dpi,LZW 压缩控制体积。"""
    fig.savefig(path, dpi=dpi, pil_kwargs={"compression": "tiff_lzw"})
    return path


def png_twin(fig, path):
    """同名 PNG 预览孪生:MD/预览器引用 PNG,交付走 TIFF/SVG 原件。"""
    if path.lower().endswith((".tif", ".tiff")):
        path = path[:-4] + ".png" if path.lower().endswith(".tiff") \
            else path[:-5] + ".png"
    fig.savefig(path, dpi=DPI, facecolor="white")
    return path


def save_svg(fig, path):
    """示意图输出 SVG(svg.fonttype='none',文字保持可编辑)。"""
    fig.savefig(path, format="svg")
    return path


def report_size_mm(path, dpi=DPI):
    """程序化自检:打印图像文件的毫米尺寸(像素 ÷ dpi × 25.4)。"""
    from PIL import Image
    im = Image.open(path)
    w_mm = im.size[0] / dpi * 25.4
    h_mm = im.size[1] / dpi * 25.4
    print(f"{path}: {im.size[0]}x{im.size[1]} px = {w_mm:.1f}x{h_mm:.1f} mm")
    return w_mm, h_mm


def stitch_rows(rows, out_path, align="center", bg="white"):
    """把已渲染的面板图文件按行拼接为总图(纯像素操作,600dpi 无损)。

    多面板推荐工作流"先子图后拼接"的拼接步:每张子图先按其排列单格尺寸
    独立渲染成面板文件(编号 (a)(b)(c) 随面板单独打),再本函数合成总图。
    改版式只重拼不重画;面板可单看、可复用。

    rows: 行列表,每行是该行面板文件路径的列表;行内面板数与面板尺寸
          均可不同(如通栏总览行 + 一行三张行)——行高取该行最高面板,
          行内面板垂直居中。
    align: 行内水平对齐 "center"(缺省)或 "left"。
    栅格无缝(gap=0),面板间视觉间隔由各面板自带留白提供;
    栅格对齐的前提是面板按排列规范尺寸渲染。
    按 out_path 扩展名保存:.tif/.tiff 走 LZW,其余(如 .png)直接存。
    """
    from PIL import Image
    rows_im = [[Image.open(p).convert("RGB") for p in row] for row in rows]
    row_h = [max(im.height for im in row) for row in rows_im]
    W = max(sum(im.width for im in row) for row in rows_im)
    H = sum(row_h)
    canvas = Image.new("RGB", (W, H), bg)
    y = 0
    for row, h in zip(rows_im, row_h):
        x = (W - sum(im.width for im in row)) // 2 if align == "center" else 0
        for im in row:
            canvas.paste(im, (x, y + (h - im.height) // 2))
            x += im.width
        y += h
    if out_path.lower().endswith((".tif", ".tiff")):
        canvas.save(out_path, compression="tiff_lzw")
    else:
        canvas.save(out_path)
    return out_path


def stitch_panels(paths, out_path, cols, **kw):
    """等宽网格拼接便捷入口:n 张面板按每行 cols 张排布后 stitch_rows。"""
    rows = [paths[i:i + cols] for i in range(0, len(paths), cols)]
    return stitch_rows(rows, out_path, **kw)
