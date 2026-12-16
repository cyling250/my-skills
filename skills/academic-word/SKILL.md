---
name: academic-word
description: 学术 Word 写作与排版技能。当用户要求撰写、生成、排版、修改任何 Word 文档（docx）——包括论文、学位论文、期刊投稿、报告——时，必须加载本技能。机制：底版 docx 冻结全部版式（样式/编号/页面设置/页脚），写作只产出"内容模块"，build-from-template 管线套用打包；写作前必须锁定底版，用户未指定时主动询问（选项只列已登记底版，不提供自定义选项）。
---

# 学术 Word 写作与排版（academic-word）

**架构：底版套用**。版式全部冻结在底版 docx 里（样式表是唯一权威，用户在 Word 中改样式即全局生效）；写作 = 写一个内容模块（纯正文 XML，样式一律挂 pStyle），由 `scripts/build-from-template.mjs` 解包底版、替换正文与媒体、重打包。正文构件与验收标准见 §1–§2，底版库见 §3，底版维护红线见 §4。

## 0. 工作流程（强制顺序）

1. **触发**：发现用户要写/生成/排版/修改 Word（docx）→ 立即加载本技能（用户不必点名技能名）。
2. **锁定底版**：用户已指定 → 采用；未指定或含糊 → AskUserQuestion，**选项只列 §3 已登记底版**，不提供"自定义/其他模板"选项（用户说"随便"时选最匹配的并说明理由）。
3. **写内容模块**（契约：`export const doc = { title?, body, media? }`；参考实现 `scripts/sample-hust-doc.mjs` / `scripts/sample-elsevier-doc.mjs` / `scripts/sample-gongwen-doc.mjs`）：
   - `body`：`<w:p>`/`<w:tbl>` XML 串，**不得含 w:sectPr**（页面设置由底版提供）；
   - 构件从 `scripts/word-parts.mjs` + 对应 `scripts/hust-builders.mjs` / `scripts/elsevier-builders.mjs` 导入，**样式一律写规范 styleId**（Heading1/Heading2/Heading3/Heading4/Caption/Title/Subtitle/Figure/TableContent/Table3Line/TableGrid/Normal/Bibliography——管线按样式名解析成底版实际 id，Word 改名不影响）；
   - `media`：`[{ name: 'media/xxx.png', data: Buffer }]`，正文用 `rIdImgN` 引用（N = 声明顺序，从 1 起）。
4. **构建**：`node scripts/build-from-template.mjs <底版.docx> <内容模块.mjs> <输出.docx>`。
5. **验收**：§2.3 三重管线全过才交付，附证据（域清单、样式普查、PDF）。

## 1. 正文构件标准（内容模块用，全部经 Word 实测验证）

### 1.1 样式（唯一权威）与样式库组织

- 正文只挂 pStyle；**禁止 run 级重复样式已有的属性**（加粗/字体/颜色）。直接格式白名单（结构性微排版）：公式三列表格内段落对齐行距、Keywords/页脚等缩进清零、表格 `tblW`/`tblGrid` 列宽。
- 各底版共同样式：Normal、Title（大标题）、Subtitle（副标题）；hust/elsevier 另有 Heading1–3、Caption、Figure、TableContent、Table3Line（表样式）、Bibliography（书目）；公文底版（gongwen-base）另有 Heading1–4、Caption、Figure、TableContent、TableGrid（网格表样式），无 Bibliography。书目样式固定为**悬挂 2 字符**（`hangingChars="200"`/`hanging="480"`），Zotero 文献表挂它。大标题/副标题的格式口径：**hust 为方正小标宋简体小二（18pt）居中／同标题二（黑体四号不加粗左对齐、段前10磅/段后7磅、1.5倍、无自动编号）——2026-11-25 用户口径**；review 为黑体二号（22pt）/楷体小三（15pt）居中、段前段后 0.5 行；elsevier 为 16pt/14pt 加粗蓝色居中（Title/Subtitle 同色系）。**样式库推荐顺序（uiPriority，2026-11-25 用户裁定）**：正文0 / 无间隔1（段前后0、单倍行距、无首行缩进）/ 标题2 / 副标题3 / 标题1–3＝4/5/6 / 题注7 / 表格内容8（表内文字：小四宋体+TNR、居中、单倍行距、无任何缩进）/ 图片9（居中、无缩进、keepNext）/ 书目10；三线表表样式（Table3Line）留库尾 20；其余内置样式由 latentStyles 全隐藏默认压掉，不入库。
- 底版样式库组织（2026-11-20 用户裁定）：`qFormat` 只给写作样式；`<w:latentStyles>` 用全隐藏默认（`defSemiHidden="1" defUnhideWhenUsed="0" defQFormat="0"`，无 lsdException）压掉一切内置样式；显示顺序＝底版定义顺序，不重排。
- **底版经 Word 保存后 styleId 会被改名**（如 Heading1→1、Caption→a3）、settings 的 `updateFields` 会丢、numbering 的 lvl `pStyle` 绑定可能被剥（见 §4）——一切映射按**样式名**，不按 styleId。

### 1.2 公式（居中 + 编号 + 可引用）

**三列无边框表格，禁用制表位**（OMML 段落里的自定义制表位 Word 直接无视）。构件 `eqTable`：列宽 1750/中列/1750（hust 版心 8732→中列 5232；elsevier 9746→6246），单元格段落直接格式（白名单）。OMML：run 一律 `<m:r><w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t>…`；下标 `m:sSub`、上标 `m:sSup`、分式 `m:f`、正体 `<m:rPr><m:sty m:val="p"/>`（构件已封装 mr/mup/mfrac/msub）。编号外套书签，正文 ` REF 书签 \h ` 引用。编号口径：hust（1.1）全角括号、每章重计；elsevier (1) 半角、全文连续。**一行一式**（联排多式拆成独立编号公式）；**每个公式必须在正文引用**（句式"……如式（x）和式（y）所示。"/"…as shown in Eq. (x) and Eq. (y)."）。

### 1.3 三线表

表样式 `Table3Line` 承载全部线条：整表 `tblBorders` 顶/底线 sz=12（1.5pt）；**栏目线在 `tblStylePr w:type="firstRow"` → `<w:tcPr>` → `tcBorders` bottom sz=6**（0.75pt），正文表格 `tblLook` firstRow=1 启用。正文表格只写 `tblStyle + tblW + jc(center) + tblLayout(fixed) + tblLook + tblGrid`，行 cantSplit、表头行 tblHeader（顺序：cantSplit 在前），单元格段落挂 TableContent。两个实测坑：① tblStylePr 直接子元素只能是 pPr/rPr/tblPr/trPr/tcPr——**栏目线必须包在 tcPr 里**，裸写 tcBorders 被 Word 静默忽略（不报错不渲染）；② 包对 tcPr 后，整表级显式 `insideH=none` 不会压掉它。底版无 Table3Line 时才用直写回退（tblPr 内联 tblBorders + 首行单元格 tcBorders）。

### 1.4 图片

独立成段（默认不拼接；用户明确要求才用双列无边框表格）。段落挂 Figure 样式（keepNext 与题注同页）。`<wp:extent>` 用 EMU（=像素×9525），显示宽≤版心宽，**禁止上采样超过原生尺寸**（600dpi 原生宽 = 像素÷600×2.54cm；elsevier 版心硬上限 6188690 EMU≈17.2cm，标准显示宽 min(15.2cm, 原生宽)）。源图分辨率口径：照片≥300dpi、线图≥1000dpi、组合≥500dpi（hust 要求 600dpi TIFF），不满足提醒一次，用户不理会即照常插入。嵌入骨架：`wp:inline` → extent/effectExtent/docPr（含 descr 无障碍文本）/noChangeAspect → `a:blip r:embed="rIdImgN"` → spPr xfrm 与 extent 相同（构件 imageRun 已封装）。

### 1.5 交叉引用（SEQ/REF/书签）

- 编号一律域驱动，fldSimple 内写好缓存结果（打开即正确）：hust＝`{ STYLEREF 1 \s }`（章号）+ `.` + `{ SEQ 图|表|式 \* ARABIC \s 1 }`（每章重计）；elsevier＝`{ SEQ Fig|Table|Eq \* ARABIC }` 全文连续。
- 书签套"标签+编号"整体；正文引用 ` REF 书签 \h `。hust 的 Section 引用：书签套题名文字、REF 加 `\r \h` 取段落编号；elsevier：编号手写进标题（"1 Introduction"，**无尾点、单空格**），编号外套 `_Sec_x_x` 书签（只包编号 run），正文 `Section x.x` 一律走 REF。
- **REF 加粗继承坑**：书签源在加粗文本里时，无开关的 REF 刷新后继承加粗——解法 fldChar 复杂域 + `\* CHARFORMAT`，instrText 与缓存 run 都显式普通格式。
- elsevier 引用短语整体蓝色 0000FF（`Section x.x`/`Fig. x`/`Eq. (x)` 及前缀、连词 run 都上蓝，配合 CHARFORMAT 刷新保色）；参考文献引用与文献表不高亮（用户自有宏处理）。
- `settings.xml` 加 `<w:updateFields w:val="true"/>` 兜底全量刷新（**Word 保存底版会丢，见 §4**）。
- **源稿手写编号不得带入**：MD/LaTeX 里的编号标签（含公式 `\qquad (N)`）必须先剥掉再转换，否则双编号（实测坑）。

### 1.6 页面与页脚

sectPr 构建时从底版原样回填，不重写。页码＝页脚居中 PAGE 域（fldSimple 缓存）；**页脚段显式缩进清零**（挂 Normal 会继承 2 字符首行缩进顶偏页码——实测坑）。无页眉不写 headerReference。

### 1.7 XML 手写红线（自制底版/调试自制包时）

- **游离 run**：`para('文字') + ref(…)` 式拼接会先闭合 `</w:p>`，后续 run 成为 body 孤儿节点——XML 良构但 Word 报"试图打开文件时遇到错误"。凡引用与文字同段，必须整体走 `bodyP(RT(t1) + ref/fld + RT(t2))`。
- 包部件（`[Content_Types].xml`、`_rels/.rels`、document/rels、styles/numbering/settings/fontTable、footer、media、**docProps/core.xml+app.xml**）由 `scripts/package-parts.mjs` 提供唯一正确副本——**不手打 .rels**（Type 命名空间写错时全部 XML 良构检查照过、Word 直接报"已损坏"）。打包一律 `scripts/zip-docx.ps1`（逐文件正斜杠条目；`ZipFile.CreateFromDirectory` 会写反斜杠条目名导致打不开）。
- Word 拒收时的二分定位：以已验证包为基线做部件互换（我的树+基线 document.xml / 基线树+我的 document.xml 各测一次），故障面砍半；"单部件换入仍打开"≠无辜。
- 长 XML 落盘**禁用 Out-File**（约 120 字符处折行会撕开属性值），用 `[System.IO.File]::WriteAllText`。

### 1.8 代码框（单格表格，2026-11-20 用户裁定）

- 结构：一表仅一个单元格（tblGrid 单列、单 tr 单 tc），tblW＝版心宽 dxa、jc center、tblLayout fixed；高度随内容自适应，**不设 cantSplit**（长代码允许跨页续排）。
- 框线：**仅上下框线** `single sz=12`（1.5pt），左右与 insideH/insideV 全 none——直接写在 tblBorders，不挂表样式（Table3Line 的首行栏目线规则不适用）。
- 字体与段落：代码一律**等线**（`w:rFonts w:ascii="DengXian" w:hAnsi="DengXian" w:eastAsia="等线"`），推荐 9pt（sz 18）；段落缩进清零（`ind firstLineChars="0" firstLine="0"`）、`spacing after=0 line=240 auto`、jc left。
- 题注：**居上**，Caption 样式，格式 `【Code N】＋两空格＋说明文字`；编号 ` SEQ Code \* ARABIC ` 全文连续（fldSimple 带缓存）；**书签只包【Code N】整体，不含题注文字**（否则正文 REF 刷新后把题注文字整段拖进句子里）。
- 正文引用：每个代码框必须在正文引用，句式"实现形式如【Code 1】所示（……）"。
- 构件：word-parts.mjs `codePara(t)`（等线代码段）与 `codeBox(parasXml, bodyW)`（单格表格）、`codeCaption(nCached, title, bm)`（题注，书签只包【Code N】）。
- 对已由 Word 保存过的文档做代码框改装时：段落文本按 w:t 合并替换（Word 会拆 run），表格**先插入空表、后搬段落**（先搬后插会形成节点环）。

## 2. 管线与环境

### 2.1 技术栈

Node 直写 XML（`D:\Nodejs\node`）+ PowerShell COM/zip + pandoc + pdftotext，已验证不换。本机 Python 经 uv 可用（`D:\uv\uv.exe`），但不改用 python-docx 路线。中文输出到控制台乱码不影响文件本身；核对文本用文件中转；`pdftotext` 输出可能非 UTF-8，grep 加 `-a`。

### 2.2 LaTeX→OMML（pandoc，批量公式）

论文批量公式转原生 Word 公式：整篇 md 喂 `pandoc -f markdown -t docx` → 解包取 `word/document.xml` → 按**出现顺序**提取（展示公式 `m:oMathPara` 包 `m:oMath`、行内裸 `m:oMath`）→ 与自建文档逐位对齐嵌入（计数不符立即中止＝有公式退化成文本）。texmath 支持 `\operatorname*`、`\tfrac12`、`\mathbb`、`\boldsymbol`、`\lVert` 等常规命令。三个坑：① MD 侧手写编号标签必须先剥（否则公式内与 SEQ 各一个编号）；② texmath 会为 `\!` 与单下标 `\sum_c` 生成零宽空格（U+200B）占位 run（渲染成缺字方框）——提取后剥离"m:t 仅含不可见字符的 m:r"及随之清空的 m:sup/m:sub（普通空格 run 保留）；③ pandoc 的 docx 只取 OMML，交付文档仍由管线自建（pandoc 样式不受控）。

### 2.3 验收管线（三重，全过才交付；不可省略——跳过验收已实战翻过车）

1. **结构**：包内全部 XML 良构（XmlDocument.Load）+ 部件齐全。build-from-template 已内置。
2. **内容**：pandoc 提取文本核对；`ExportAsFixedFormat` 出 PDF，`pdftotext -layout` 查版面（公式居中、编号右置、题注位置）；表格线条做**像素扫描**判定（pdftoppm→PPM 暗行扫描，COM 读不回样式条件边框）。
3. **Word COM（权威）**：`Documents.Open` 无修复提示（**绝对路径**——相对路径按 Word 自身 CWD 解析，静默打不开）；数 `Tables/OMaths/Fields`；`Fields.Update()` 后逐域读 `Result.Text` 比对；样式普查（按 NameLocal 分组，勿在 PS 里写中文字面量）；表格 Borders+首行栏目线；含编号标题的文档必须验一处 Section/编号 REF 域。用户 Word 开着时 COM 报 80080005 → 等待重试，不要杀进程。
- **PowerShell 验收脚本一律纯 ASCII**：无 BOM 的 UTF-8 被 PS 5.1 按 ANSI 读，中文字面量乱码失效甚至吞换行毁掉整个脚本解析；CJK 探针用 `[char]0x4E66` 式拼字。

## 3. 底版库（写作前锁定其一）

> 底版文件是唯一版式权威；本节只记写作时需要的口径与约定。

### 3.1 华中科技大学博士学位论文（正文部分）——`templates/hust-base.docx`【用户 Word 微调冻结版】

- 样式库（可见集与推荐顺序＝uiPriority，2026-11-25 用户裁定）：正文(0) / 无间隔(1) / 标题（Title，方正小标宋简体小二居中）(2) / 副标题（Subtitle，同标题二格式但无自动编号——黑体四号不加粗左对齐、段前10磅/段后7磅、1.5倍）(3) / 标题 1(4) / 标题 2(5) / 标题 3(6) / 题注(7) / Table Content(8，表格内文字小四宋体+TNR 居中、单倍行距、无缩进) / Figure(9，图片段落居中、无缩进、keepNext) / 书目(10，悬挂 2 字符)；Three Line Table 表样式留库尾(20)。**标题 1 不段前分页**（2026-11-20 用户指令）。
- 页面：A4；上 4.5cm、下/左/右 2.8cm；版心宽 8732 缇；docGrid linePitch=312；页码页脚居中连续（TNR 小五），无页眉。
- 标题多级自动编号 `1 / 1.1 / 1.1.1`（suff=space 一个空格；样式链接列表双侧绑定——lvl pStyle + 样式 numPr 缺一不可，否则 Word 保存剥绑定、手动打标题不编号）；正文条目 `(1) xxx` 手工排版，不进列表。
- 题注：宋体+TNR 五号、居中；**图题居下、表题居上**；编号"章.序"（STYLEREF+SEQ \s 1）；标签+编号后**两个英文空格**接题注文字；引用域内容＝`图1.1`/`表1.1`/`式（1.1）`（全角括号）。
- 源图 600dpi TIFF，不满足提醒一次。
- 构件 `scripts/hust-builders.mjs`；示例 `scripts/sample-hust-doc.mjs`；参考文献走 Zotero（书目样式已备）。

### 3.2 爱斯维尔期刊投稿模板（Elsevier journal submission）——`templates/elsevier-base.docx`【已冻结】

- 样式库：Normal / heading 1–3 / Title / Subtitle / Caption / Figure / Table Content / Three Line Table / 书目。大标题 16pt、副标题 14pt，均加粗蓝色居中。
- 页面：A4；上下 2.54cm、左右 1.91cm；版心 9746 缇；**连续行号**（countBy=1 continuous）；双倍行距；页码页脚居中（TNR 9pt）；无页眉无 docGrid。
- 标题**手工编号**（AI 写进正文，"1 Introduction"/"2.1 Methods"，无尾点）+ `_Sec_x_x` 书签；标题/题注/引用短语蓝色 0000FF。
- 题注两端对齐、12pt；图题居下、表题居上；`Fig.␣`/`Table␣`（含尾空格，进书签）+ SEQ 全文连续 + 两英文空格 + 题注文字。
- 正文两端对齐（2026-11-06 用户按其 SCI 模板口径裁定；Elsevier guide 原文为左对齐，投该刊前与用户确认）。APA7 文中引用两种形态见 §5；**不写 References 节**。
- 图片显示尺寸＝min(15.2cm, 600dpi 原生宽)，超 21cm 高再等比压；公式编号 `(1)` 全文连续；每个公式必须在正文引用。
- **工作注记（状态块、图表清单、构建说明）不进交付文档；前置部件仅 Title/Abstract/Keywords，无作者块**（双盲友好）。
- 构件 `scripts/elsevier-builders.mjs`；示例 `scripts/sample-elsevier-doc.mjs`。

### 3.3 审稿意见（通用审稿意见书）——`templates/review-comments.docx`

样式：Normal（正文）、Title（大标题：黑体二号居中）、Subtitle（副标题：楷体小三居中，段前/段后 0.5 行）；现有“审稿意见”标题段挂 Title 样式；A4 上下 2.54cm、左右 1.91cm；无页眉页脚页码。可整体作 build-from-template 底版使用。内容结构（总评段→分类条目→五维度评价、篇幅上限）归 review 技能管。重建：`node scripts/review-template.mjs [输出.docx]`。

### 3.4 公文（通用公文底版，仅主体）——`templates/gongwen-base.docx`

- 格式依据：用户《word格式参考.docx》（2026-12-15 提供，非 GB/T 9704 国标口径——正文为**四号**仿宋_GB2312 而非国标三号）。仅主体，不含红头版头、版记、页眉页脚。
- 页面：A4；上下 2.54cm（1440 缇）、左右 3.17cm（1800 缇）；docGrid lines、linePitch=312；全文行距**固定值 28 磅**（`w:line=560 w:lineRule="exact"`）。
- 样式：Title＝主标题（方正小标宋简体、小二号 18pt、居中、不加粗、无缩进）；Subtitle＝副标题（楷体_GB2312、四号、居中、不加粗、无缩进）；Heading1＝一级标题（黑体四号不加粗）；Heading2＝二级标题（楷体_GB2312 四号加粗）；Heading3＝三级标题（仿宋_GB2312 四号加粗）；Heading4＝四级标题（仿宋_GB2312 四号不加粗）；Normal＝正文（仿宋_GB2312 四号不加粗）；各级标题与正文均首行缩进 2 字符、两端对齐。标题层次用文字手写编号（一、／（一）／1.／（1）），无自动编号。
- 版式约定：除主副标题与下方文本之间空一行（空段挂 Normal）外，各级标题与正文间不空行；主副标题、题注、图表等居中内容不得带首行缩进；标题过长时在词组边界断行。
- 图表：Caption＝题注（仿宋_GB2312 四号、居中、无缩进、固定行距 28 磅）；Figure＝图片段（居中、无缩进、keepNext、**单倍行距**——参考口径明确：固定行距会裁切图片）；TableContent＝单元格文字（仿宋_GB2312 四号、居中、无缩进、**单倍行距**——固定行距会使表格文字下移）；TableGrid＝网格表样式（四边+内部线 sz=4）；Bibliography＝参考文献（仿宋_GB2312 四号、悬挂缩进 2 字符、固定行距 28 磅）。图片显示宽度勿超 14.5cm。
- 短篇幅字号口径：主标题可改二号（22pt）、其余三号（16pt）；样式不变，改样式字号即可，不另出底版。
- 重建：`node scripts/gongwen-base.mjs [输出.docx]`；空骨架内容模块参考 `scripts/sample-gongwen-doc.mjs`。

### 3.5 模板确认话术

用户未指定底版时，AskUserQuestion 问题形如"这次写作使用哪个底版？"，选项仅列 §3 已登记四项；**不提供自定义选项**；用户回答"随便/你定"时选最匹配的并说明理由。

## 4. 底版维护红线

1. **底版 docx 文件是唯一权威**：hust-base 为用户 Word 微调冻结版，**勿运行 hust-base.mjs / elsevier-template.mjs / gongwen-base.mjs 覆盖 templates/ 下任何文件**（生成器仅供从头重推，输出到别处；hust-base 文件头有警告）。
2. **用户每次在 Word 里改存底版后，三查**（Word 保存的三个已知副作用）：① settings 的 `updateFields` 丢失；② numbering 的 lvl pStyle + 标题样式 numPr 双侧绑定被剥离（表现为手动打"标题 1"不自动编号——探针：新段挂"标题 1"读 `ListFormat.ListString`）；③ 书目悬挂 2 字符仍在。手术脚本（latent 隐藏/书目物化/updateFields/编号重绑，幂等自动备份）当前在工作区 `temp_scripts/restyle-gallery.mjs`；验收探针在 `temp_scripts/verify-academic-word.ps1`（沉淀进技能 scripts/ 须经用户确认）。
3. 改样式格式随意，**样式名与 styleId 引用关系别动**（内容按样式名解析，改名即断链）。
4. 新做底版：构件/部件一律复用 package-parts.mjs + zip-docx.ps1；样机验收走 §2.3 全套（含像素级表格线检查）。

## 5. 分工边界（参考文献 = Zotero，本技能不生成著录）

两种落地形态（§3.1/3.2 底版二选一或共存）：
- **纯文本形态**：文中引用 APA7 纯文本（`(Smith, 2020)`；叙事式 `Smith and Jones (2003)`；多篇按字母序分号隔开），不写 References 节，文献列表由用户 Zotero 后补。两作者条目正文不用 et al.（`Reichenbach & Kromerer, 2021` 式）。
- **Zotero 域形态**（可构建；插件刷新闭环未验证，须向用户如实声明）：文内引用＝fldChar 复杂域 ` ADDIN ZOTERO_ITEM CSL_CITATION {JSON} `，JSON 含 `citationItems[].uris=["http://zotero.org/users/<userID>/items/<KEY>"]` + 完整 `itemData`（CSL JSON）+ 缓存显示文本；叙事式引用加 `"suppress-author":true`。文献表＝` ADDIN ZOTERO_BIBL {"uncited":[],"omitted":[],"custom":[]} CSL_BIBLIOGRAPHY `，begin/instr/separate 放首条目段、end 放末条目段（域跨段合法）。不写 docPrefs 部件时用户首次刷新会弹"文档偏好"对话框——预期行为。userID 与 CSL JSON 从 `127.0.0.1:23119/api/users/0/items?format=csljson` 取。
- **ZoteroMCP 能力边界**：`update_item` 改不了 creators——作者字段错误必须请用户在 Zotero 手改，且要趁用户刷新引用前做；同年同首作者的 a/b 后缀要与正文既有用法一致。
- 摘要、封面、目录、声明等前置部件：按底版规格缺席时**不做**。
