# 创建时间：2026-12-02 15:30（由 temp_scripts/script_20261202_151000.py 泛化沉淀，用户裁定）
# 用途：topic 技能【落盘】开题报告 Word 的三重验收（academic-word §2.3 ＋ 开题三查）：
#       ① pandoc 提文本：六个一级节名＋摘要＋进度表文字齐全
#       ② Word COM（子进程＋看门狗）：打开无弹窗；一级标题恰为六节且编号 1～6；
#          Fields.Update() 后 STYLEREF/SEQ 域结果为数字、REF 域结果非空；摘要单独成页（题名 p1、
#          正文一级标题自 p2 起）；书目条目全部悬挂缩进；进度表（表头含"研究工作阶段"）三线
#          1.5pt/0.75pt；导出 PDF
#       ③ PDF 版面：页数与每页首末行；进度表所在页像素扫描——恰 3 条等长横线（顶线/栏目线/底线）
#       COM 启动失败兜底：DispatchEx 独立实例 → GetActiveObject 连接运行中的 Word（只读验收文档，
#       不改应用设置、不 Quit）；残留清理只动"本次新增＋无窗口"的 WINWORD（academic-word：不杀进程）
# 依赖：pywin32（建议用项目 .venv 的 python.exe 运行）；官方预装 pandoc / pdfinfo / pdftotext /
#       pdftoppm（PATH 可见）；本机 MS Word
# 用法：python accept-proposal.py <输出.docx> [--outdir DIR] [--timeout 秒]
import argparse
import io
import json
import os
import subprocess
import sys
import time

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")

COM_CHILD = "--com-child"  # 内部约定：子进程模式（父进程自我调用）
WD_ALERTS_NONE = 0
WD_EXPORT_PDF = 17
WD_BORDER_TOP, WD_BORDER_BOTTOM = -1, -3
WD_LINE_SINGLE = 1
WD_ACTIVE_END_PAGE = 3
# 开题报告六节（华科学校模板骨架，节名照抄不改字；标题编号由底版多级列表自动生成）
SIX_SECTIONS = [
    "研究背景、目的及意义",
    "国内外研究现状",
    "研究目标、研究内容、拟解决的关键科学问题",
    "研究方案及可行性分析",
    "进度安排",
    "参考文献",
]
SCHED_HEADER = "研究工作阶段"  # 进度表表头首格
results = []


def check(name, ok, detail=""):
    results.append(bool(ok))
    print(f"  [{'PASS' if ok else 'FAIL'}] {name}" + (f" —— {detail}" if detail else ""))


def run(cmd, timeout=120):
    return subprocess.run(cmd, capture_output=True, timeout=timeout)


def winword_pids():
    """→ {pid: (启动时间 'HH:mm:ss', 是否有窗口)}；读不到进程时返回空表。"""
    ps = run(["powershell.exe", "-NoProfile", "-Command",
              "Get-Process WINWORD -ErrorAction SilentlyContinue | ForEach-Object { "
              "'{0}|{1}|{2}' -f $_.Id, $_.StartTime.ToString('HH:mm:ss'), [int]($_.MainWindowHandle -ne 0) }"])
    out = {}
    for ln in ps.stdout.decode("gbk", "ignore").splitlines():
        parts = ln.strip().split("|")
        if len(parts) == 3 and parts[0].isdigit():
            out[int(parts[0])] = (parts[1], parts[2] == "1")
    return out


# ---------------- ① pandoc 提文本 ----------------
def stage1_pandoc(docx, outdir):
    print("=== ① pandoc 提文本 ===")
    txt = os.path.join(outdir, "accept_pandoc.txt")
    r = run(["pandoc", docx, "-t", "plain", "--wrap=none", "-o", txt])
    check("pandoc 转换", r.returncode == 0, r.stderr.decode("utf-8", "ignore")[:200])
    t = open(txt, encoding="utf-8").read() if r.returncode == 0 else ""
    for kw in SIX_SECTIONS + ["摘要", SCHED_HEADER]:
        check(f"含“{kw}”", kw in t)
    return t


# ---------------- ② Word COM（子进程入口） ----------------
def com_child(docx, pdf, res_json):
    import pythoncom
    import win32com.client

    res = {"mode": None, "checks": [], "info": [], "fatal": ""}

    def check(name, ok, detail=""):
        res["checks"].append([name, bool(ok), detail])

    def save():
        with open(res_json, "w", encoding="utf-8") as f:
            json.dump(res, f, ensure_ascii=False, indent=1)

    pythoncom.CoInitialize()
    app, mode, errs = None, None, []
    try:
        app = win32com.client.DispatchEx("Word.Application")
        mode = "own"
    except Exception as e:  # 用户 Word 正在运行时握手失败（80080005）：转连接模式，不杀进程
        errs.append(f"DispatchEx：{e}")
        try:
            app = win32com.client.GetActiveObject("Word.Application")
            mode = "attached"
        except Exception as e2:
            errs.append(f"GetActiveObject：{e2}")
    res["mode"] = mode
    res["info"].append("启动尝试：" + ("；".join(errs) if errs else "独立实例一次成功"))
    if app is None:
        res["fatal"] = "COM 无法启动也无法连接（请关闭正在运行的 Word 后重试）"
        save()
        return
    doc = None
    own = mode == "own"
    try:
        if own:
            app.Visible = False
            app.DisplayAlerts = WD_ALERTS_NONE
        res["info"].append(f"连接模式={mode}；连接前已打开文档数={app.Documents.Count}")
        t0 = time.time()
        doc = app.Documents.Open(FileName=docx, ConfirmConversions=False, ReadOnly=True,
                                 AddToRecentFiles=False, Visible=False, OpenAndRepair=False)
        check("Documents.Open 无报错无弹窗", True, f"{time.time() - t0:.1f}s")

        res["info"].append(f"计数：Tables={doc.Tables.Count} Fields={doc.Fields.Count} "
                           f"OMaths={doc.OMaths.Count} InlineShapes={doc.InlineShapes.Count} "
                           f"Paragraphs={doc.Paragraphs.Count}")

        # 标题：六节齐、顺序对、编号 1～6 连续；子级编号含点
        h1s = []
        for p in doc.Paragraphs:
            if p.OutlineLevel == 1:
                h1s.append((p.Range.ListFormat.ListString.strip(), p.Range.Text.strip()))
        res["info"].extend(f"一级标题 {ls} {tx}" for ls, tx in h1s)
        check("一级标题恰为六节且顺序正确", [tx for _, tx in h1s] == SIX_SECTIONS, str([tx[:12] for _, tx in h1s]))
        check("一级标题编号 1～6 连续", [ls for ls, _ in h1s] == [str(i) for i in range(1, 7)], str([ls for ls, _ in h1s]))
        subs = [p.Range.ListFormat.ListString.strip() for p in doc.Paragraphs if 1 < p.OutlineLevel <= 3]
        check("二级/三级标题编号均含点（如 2.1/2.1.1）", all("." in s for s in subs) if subs else True,
              str(subs[:8]))

        # 域：刷新后 STYLEREF/SEQ 为数字、REF 非空
        doc.Fields.Update()
        bad = []
        for f in doc.Fields:
            code = f.Code.Text.strip()
            r_ = f.Result.Text.strip()
            if code.startswith("STYLEREF") or code.startswith("SEQ"):
                if not r_.isdigit():
                    bad.append(f"{code[:36]}→“{r_}”")
            elif code.startswith("REF") and not r_:
                bad.append(f"{code[:36]}→空")
        res["info"].append(f"域刷新后逐一读取完成，异常 {len(bad)} 个")
        check("域刷新后结果有效（STYLEREF/SEQ 数字、REF 非空）", not bad, "；".join(bad[:6]))

        # 摘要单独成页：题名段（Title/标题 样式）在 p1，第一个一级标题自 p2 起
        title_page = h1_page = None
        for p in doc.Paragraphs:
            if title_page is None and p.Style.NameLocal in ("标题", "Title"):
                title_page = p.Range.Information(WD_ACTIVE_END_PAGE)
            if p.OutlineLevel == 1:
                h1_page = p.Range.Information(WD_ACTIVE_END_PAGE)
                break
        check("摘要单独成页（题名 p1，正文一级标题自 p2 起）", title_page == 1 and h1_page == 2,
              f"题名 p{title_page}，一级标题 p{h1_page}")

        # 书目：条目存在且全部悬挂缩进
        bib_n = hang_n = 0
        for p in doc.Paragraphs:
            if p.Style.NameLocal.lower() in ("bibliography", "书目"):  # 中文 Word NameLocal 是“书目”
                bib_n += 1
                hang_n += int(abs(p.LeftIndent - p.FirstLineIndent) > 10)
        check("参考文献条目挂书目样式且全部悬挂", bib_n > 0 and hang_n == bib_n, f"{hang_n}/{bib_n}")

        # 进度表三线（COM 侧）：按表头文字定位
        sched = None
        for i in range(1, doc.Tables.Count + 1):
            tb = doc.Tables(i)
            try:
                if SCHED_HEADER in tb.Rows(1).Range.Text:
                    sched = tb
                    break
            except Exception:
                continue
        check("找到进度表（表头含“%s”）" % SCHED_HEADER, sched is not None)
        if sched is not None:
            top, bot = sched.Borders(WD_BORDER_TOP), sched.Borders(WD_BORDER_BOTTOM)
            hdr = sched.Rows(1).Cells(1).Borders(WD_BORDER_BOTTOM)
            # Border.LineWidth：Word 对象模型属性名，值＝磅×8（1.5pt=12、0.75pt=6）
            res["info"].append(f"进度表线：top={top.LineStyle}/{top.LineWidth} bottom={bot.LineStyle}/{bot.LineWidth} "
                               f"首行下={hdr.LineStyle}/{hdr.LineWidth}；行数={sched.Rows.Count}")
            check("进度表顶线/底线 1.5pt 单线", top.LineStyle == WD_LINE_SINGLE and bot.LineStyle == WD_LINE_SINGLE
                  and abs(top.LineWidth - 12) < 0.01 and abs(bot.LineWidth - 12) < 0.01)
            check("进度表首行栏目线 0.75pt 单线", hdr.LineStyle == WD_LINE_SINGLE and abs(hdr.LineWidth - 6) < 0.01)

        doc.ExportAsFixedFormat(pdf, WD_EXPORT_PDF)
        check("导出 PDF", os.path.exists(pdf), os.path.basename(pdf))
        res["info"].append(f"Word 统计页数：{doc.ComputeStatistics(2)}")
    except Exception as e:
        res["fatal"] = f"{type(e).__name__}: {e}"
    finally:
        try:
            if doc is not None:
                doc.Close(0)
        except Exception as e:
            res["fatal"] += f"；关闭文档失败 {e}"
        if own:
            try:
                app.Quit(0)
            except Exception:
                pass
        pythoncom.CoUninitialize()
        save()


# ---------------- ② 父进程：看门狗＋残留清理 ----------------
def stage2_word_com(docx, pdf, outdir, timeout):
    print("=== ② Word COM ===")
    before = winword_pids()
    res_json = os.path.join(outdir, "accept_com.json")
    if os.path.exists(res_json):
        os.remove(res_json)
    t0 = time.time()
    try:
        r = subprocess.run([sys.executable, os.path.abspath(__file__), COM_CHILD, docx, pdf, res_json],
                           capture_output=True, timeout=timeout)
        timed_out = False
    except subprocess.TimeoutExpired:
        r, timed_out = None, True

    # 残留清理：只结束"本次运行期间新出现＋无窗口"的 WINWORD；验收前已有的一律不碰
    for pid, (started, has_win) in winword_pids().items():
        if pid not in before and not has_win:
            print(f"  清理本次残留的后台 Word 进程 PID {pid}（启动于 {started}，无窗口）")
            run(["taskkill", "/PID", str(pid), "/F"])

    if timed_out:
        check("Word COM 子进程未超时", False, f"{timeout}s 无响应（可能有弹窗或实例挂起）")
        return False
    print(f"  子进程用时 {time.time() - t0:.1f}s，退出码 {r.returncode}")
    if not os.path.exists(res_json):
        check("COM 子进程产出结果", False, r.stderr.decode("utf-8", "ignore")[-400:])
        return False
    res = json.load(open(res_json, encoding="utf-8"))
    for ln in res["info"]:
        print("   ", ln)
    for name, ok, detail in res["checks"]:
        check(name, ok, detail)
    if res["fatal"]:
        print(f"  [FATAL] {res['fatal']}")
    return all(c[1] for c in res["checks"]) and not res["fatal"] and os.path.exists(pdf)


# ---------------- ③ PDF 版面＋表格线像素扫描 ----------------
def stage3_pdf(pdf, outdir):
    print("=== ③ PDF 版面 ===")
    info = run(["pdfinfo", pdf]).stdout.decode("utf-8", "ignore")
    print("  " + " | ".join(l for l in info.splitlines() if l.startswith(("Pages", "Page size"))))
    txt = os.path.join(outdir, "accept_pdf.txt")
    run(["pdftotext", "-layout", pdf, txt])
    raw = open(txt, "rb").read().decode("utf-8", "ignore")
    pages = raw.split("\f")
    print(f"  pdftotext 页数：{len([p for p in pages if p.strip()])}")
    for i, p in enumerate(pages, 1):
        if p.strip():
            lines = [l for l in p.splitlines() if l.strip()]
            print(f"    p{i}: {len(lines)} 行 | 首行：{lines[0].strip()[:36]} | 末行：{lines[-1].strip()[:36]}")
    # 表格线扫描：表可能跨页（tblHeader 重复表头），取含表头文字的最后一页；
    # 图表坐标轴线比表格线短，按"线长≥最长线长 90%"过滤
    tp = next((i for i, p in enumerate(pages, 1) if SCHED_HEADER in p), None)
    check("PDF 中找到进度表", tp is not None, f"第 {tp} 页")
    if tp:
        while tp < len(pages) and SCHED_HEADER in pages[tp]:
            tp += 1
        for f in os.listdir(outdir):
            if f.startswith("tab") and f.endswith(".pgm"):
                os.remove(os.path.join(outdir, f))
        run(["pdftoppm", "-gray", "-r", "150", "-f", str(tp), "-l", str(tp), pdf, os.path.join(outdir, "tab")])
        pgm = next((os.path.join(outdir, f) for f in os.listdir(outdir)
                    if f.startswith("tab") and f.endswith(".pgm")), None)
        data = open(pgm, "rb").read()
        tok, pos = [], 0
        while len(tok) < 4:  # P5 头：魔数 宽 高 最大值（跳过注释行）
            while data[pos:pos + 1].isspace():
                pos += 1
            if data[pos:pos + 1] == b"#":
                pos = data.index(b"\n", pos)
                continue
            end = pos
            while not data[end:end + 1].isspace():
                end += 1
            tok.append(data[pos:end])
            pos = end
        while data[pos:pos + 1].isspace():
            pos += 1
        w, h = int(tok[1]), int(tok[2])
        px = data[pos:pos + w * h]
        groups = []
        for y in range(h):
            row = px[y * w:(y + 1) * w]
            best = cur = 0
            for v in row:
                cur = cur + 1 if v < 128 else 0
                if cur > best:
                    best = cur
            if best > w * 0.5:  # 连续暗段超过半页宽 → 横线而非文字
                if groups and y - groups[-1][-1] <= 2:
                    groups[-1].append(y)
                else:
                    groups.append([y])
        widths = []
        for g in groups:
            row = px[g[0] * w:(g[0] + 1) * w]
            xs = [x for x, v in enumerate(row) if v < 128]
            widths.append((g[0], max(xs) - min(xs)))
        if widths:
            wmax = max(wd for _, wd in widths)
            widths = [(y, wd) for y, wd in widths if wd >= wmax * 0.9]
        print(f"  扫描第 {tp} 页；过滤后表格线（y 像素 @150dpi，线长像素）：{widths}  页宽 {w}")
        check("表格横线恰 3 条（顶线/栏目线/底线）", len(groups) == 3 and len(widths) == 3,
              f"{len(groups)} 组 / 过滤后 {len(widths)} 条")
        check("三条线等长（贯通表宽，±4px 抗锯齿容差）",
              len(widths) == 3 and max(wd for _, wd in widths) - min(wd for _, wd in widths) <= 4, str(widths))
        check("栏目线紧贴顶线、底线在后（表头一行）",
              len(groups) == 3 and (groups[1][0] - groups[0][0]) < (groups[2][0] - groups[1][0]))


def main():
    if len(sys.argv) > 1 and sys.argv[1] == COM_CHILD:  # 内部子进程模式：--com-child <docx> <pdf> <res.json>（不经 argparse）
        com_child(os.path.abspath(sys.argv[2]), sys.argv[3], sys.argv[4])
        return
    ap = argparse.ArgumentParser(
        description="topic 技能【落盘】开题报告三重验收：pandoc 提文本＋Word COM（域/标题/书目/进度表三线）＋PDF 版面像素扫描。"
                    "依赖 pywin32 与官方预装 pandoc/pdfinfo/pdftotext/pdftoppm。")
    ap.add_argument("docx", help="待验收的开题报告 .docx（绝对路径）")
    ap.add_argument("--outdir", help="验收产物目录（默认＝docx 所在目录）")
    ap.add_argument("--timeout", type=int, default=150, help="Word COM 子进程看门狗秒数（默认 150）")
    a = ap.parse_args()
    docx = os.path.abspath(a.docx)
    outdir = os.path.abspath(a.outdir) if a.outdir else os.path.dirname(docx)
    pdf = os.path.join(outdir, "accept_sample.pdf")
    print(f"验收对象：{docx}")
    stage1_pandoc(docx, outdir)
    ok = stage2_word_com(docx, pdf, outdir, a.timeout)
    if ok:
        stage3_pdf(pdf, outdir)
    else:
        print("=== ③ PDF 版面：COM 阶段未通过，跳过 ===")
    print(f"\n=== 汇总：{sum(results)}/{len(results)} 项通过 ===")
    if not all(results):
        print("未通过项见上 FAIL")
        sys.exit(1)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        import traceback

        traceback.print_exc()
        sys.exit(1)
