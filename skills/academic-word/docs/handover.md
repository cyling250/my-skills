# 项目交接文档（academic-word 技能）
> 本文档由 AI 维护，用于任务交接。主档 ≤ 500 行，旧条目见 docs/handover/archive/。
> 最后更新：2026-12-15 21:02 · Agent_20261215205449

## 项目快照
学术 Word 写作与排版技能（`当前会话提供的 academic-word 技能目录`）。核心机制：**底版 docx 冻结样式/编号/页面设置，写作只写内容模块（pStyle 挂样式）**，样式表是唯一权威。
- `SKILL.md`：**已按"底版套用"架构全文重写（v2，2026-11-20）**——工作流、正文构件标准、管线与验收、底版库、底版维护红线、Zotero 边界。
- `templates/`：四份权威 docx——`hust-base.docx`（用户冻结版，标题 1 不段前分页）、`elsevier-base.docx`、`review-comments.docx`（审稿意见模板）、`gongwen-base.docx`（公文通用底版，仅主体）；均含 Title/Subtitle 样式。
- `scripts/` 关键件：
  - `build-from-template.mjs`：**主入口**——`node build-from-template.mjs <底版> <内容模块> <输出>`，解包底版只换正文与媒体；
  - `word-parts.mjs`：样式驱动公共构件 + `Table3Line` 表样式定义；
  - `hust-builders.mjs` / `elsevier-builders.mjs`：两模板各自的标题/题注/公式编号构件；
  - `sample-hust-doc.mjs` / `sample-elsevier-doc.mjs`：内容模块参考实现（契约：`export const doc = { title?, body, media? }`，body 不得含 sectPr）；
  - `hust-base.mjs` / `elsevier-template.mjs`：底版再生成器；`package-parts.mjs`：.rels/[Content_Types] 等易错部件的唯一正确副本；
  - `zip-docx.ps1`：打包（正斜杠条目）；`review-template.mjs`：审稿意见模板重建；
  - `gongwen-base.mjs` / `sample-gongwen-doc.mjs`：公文底版再生成器与空骨架内容模块。
- 常用命令：见 SKILL.md §0 与各脚本头注。验收三重管线见 SKILL.md §2.3。
- 红线：不手打 .rels；正文不写 run 级冗余直接格式；PowerShell 验收脚本纯 ASCII；已交付文件严禁子代理视觉审阅（交用户审）。

## 历史任务
## 历史任务
### T-005 新增公文通用底版（第四份底版）
- 执行智能体：Agent_20261215205449
- 结果：✅ 按用户《word格式参考.docx》新建 `templates/gongwen-base.docx` + `gongwen-base.mjs` + `sample-gongwen-doc.mjs`（仅主体；四号仿宋_GB2312、固定行距 28 磅、主标题小二号方正小标宋简体、一至四级标题样式、Caption/Figure/TableContent/TableGrid）；build-from-template 增 Heading4/TableGrid 映射，Word COM 与回环构建验收通过；SKILL.md §0/§1.1/§3.4/§3.5/§4.1 同步。
- 相关坑：P-007 ｜ 细档：无（本条自足）

### T-004 华科底版样式库按用户口径重排＋Title/Subtitle 改版＋无间隔新增
- 执行智能体：Agent_20261125153400
- 结果：✅ hust-base.docx 手术（改前备份于项目 temp_scripts/out/hust-base_改前_20261125.docx）：Title＝方正小标宋简体小二居中、Subtitle＝同标题二（黑体四号不加粗左对齐 200/140 1.5倍 孤行开 无编号）、新增 NoSpacing(1)、uiPriority 重排为 正文0/无间隔1/标题2/副标题3/标题1–3=4/5/6/题注7/表格内容8/图片9/书目10/三线表20；hust-base.mjs 与底版全量同步（含 latentStyles 全隐藏与 Bibliography）；SKILL.md §1.1/§3.1 口径更新。底版样机经 build-from-template 回归验证（样式顺序/编号 suff=space/updateFields 探针全过）。
- 相关坑：手术 v1 曾发生 uiPriority 跨样式块误写（非贪婪 .*? 越过 </w:style>），v2 改"先取块、块内改、再拼回"修复——同 P-006 教训 ｜ 细档：无（本条自足）
- 相关任务：用户 2026-11-25 口径（正文→无间隔→标题→副标题→标题1–3→题注→表格内容→图片→书目的库序；主标题方正小标宋小二；副标题同标题二无编号）

### T-003 三底版补 Title/Subtitle 样式 + 华科标题 1 去段前分页
- 执行智能体：Agent_20261120181842
- 结果：✅ 三底版加入 Title/Subtitle（hust/review 黑体 22pt/楷体 15pt 居中，elsevier 16/14pt 加粗蓝）；hust 标题 1 移除 pageBreakBefore；Word COM 无修复打开、样式探针全对、19+7 域与 NUMPROBE=5 回归通过。
- 相关坑：无 ｜ 细档：[handover/t003_标题样式与分页.md](handover/t003_标题样式与分页.md)

### T-001 模板化改造：底版 docx + 只换正文（样式唯一权威）
- 执行智能体：Agent_20261120100627
- 结果：✅ 两底版生成并过 Word COM 三重验收（19+7 域逐域全对、_Sec_ 交叉引用闭环、三线表样式像素级验证）；build-from-template 双回环实测通过；修复 elsevier 生成器正则转义丢失 bug；SKILL.md 同步更新。
- 相关坑：P-001、P-002、P-003、P-004 ｜ 细档：[handover/t001_模板化改造.md](handover/t001_模板化改造.md)

### T-002 底版冻结化：样式库组织 + 书目悬挂 + 编号绑定恢复
- 执行智能体：Agent_20261120100627
- 结果：✅ 按用户裁定完成——样式库只显示写作样式（latentStyles 全隐藏默认）、书目 Bibliography 悬挂 2 字符物化进两底版、恢复被 Word 保存丢掉的 updateFields、恢复"样式链接列表"双侧绑定（新建"标题 1"自动编号实测 ListString=5）；build-from-template 改按样式名解析 styleId/numId，用用户版 hust-base 回环实测全绿。
- 相关坑：P-005、P-006 ｜ 细档：[handover/t002_底版冻结化.md](handover/t002_底版冻结化.md)

## 当前任务
**无进行中任务**——四份底版就绪（hust / elsevier / review / gongwen）。公文写作按 T-005 的 `gongwen-base.docx`：仅主体、四号仿宋_GB2312、固定行距 28 磅；写具体公文时用 `sample-gongwen-doc.mjs` 作骨架，需要图表/公式专用构件时再按需补。

## 踩坑记录
### P-007 格式参考稿不是现成底版
- 关联任务：T-005 ｜ 记录智能体：Agent_20261215205449
- 现象：用户《word格式参考.docx》正文全是逐段直接格式，Normal 样式字号 sz=32 且带首行缩进，与示例段落的 sz=28 不一致。
- 原因：参考文件本身是"格式说明稿"，版式靠直接格式演示，不是按底版套用架构制作的模板。
- 解决：抽出文字规格重建 gongwen-base.docx 样式库，正文只挂 pStyle。教训：用户给"格式参考"先抽规格再重建底版，不要直接改名当底版用。

### P-001 生成器正则反斜杠丢失
- 关联任务：T-001 ｜ 记录智能体：Agent_20261120100627
- 现象：`elsevier-template.mjs` 的 `(?:\d+)` 变 `(?:d+)`，`_Sec_` 书签不生成，REF 刷新后报"未找到引用源"，XML 检查照常通过。
- 原因：.mjs 经某转存渠道丢失正则反斜杠；已交付 demo docx 是旧版产物，掩盖了问题。
- 解决：已修 + SKILL.md §4.3 记坑；复用正则前 grep 检查 `\d`/`\.`，验收必含一处编号交叉引用。教训：文档验证记录要绑定产物指纹（域清单），不能只记"通过"。
### P-002 表样式条件格式不渲染
- 关联任务：T-001 ｜ 记录智能体：Agent_20261120100627
- 现象：`tblStylePr firstRow` 里裸写 `<w:tcBorders>`，三线表栏目线静默不渲染（顶/底线正常）。
- 原因：tblStylePr 直接子元素只能是 pPr/rPr/tblPr/trPr/tcPr，tcBorders 必须包在 `<w:tcPr>` 里；Word 不报错只是忽略。
- 解决：包 tcPr 后像素扫描确认栏目线渲染；COM 读回 row1Bottom=1。教训：OOXML 构件嵌套以 ECMA schema 序列为准，Word 宽容≠正确。
### P-003 PS5.1 无 BOM 脚本中文乱码
- 关联任务：T-001 ｜ 记录智能体：Agent_20261120100627
- 现象：验收 .ps1 含中文注释/正则时解析错乱（意外标记）或模式静默失配。
- 原因：Write 工具落盘 UTF-8 无 BOM，PS 5.1 按 ANSI(GBK) 读，多字节序列吞换行/乱码。
- 解决：PowerShell 脚本一律纯 ASCII；样式探针用 NameLocal 分组普查规避中文匹配。教训已在 SKILL.md §1.8。
### P-004 Word COM 相对路径静默失败
- 关联任务：T-001 ｜ 记录智能体：Agent_20261120100627
- 现象：`Documents.Open('out\\x.docx')` 相对 shell 工作目录，Word 按**自己**的工作目录解析，打开失败无输出。
- 原因：COM 服务器进程的 CWD 与 shell 无关。
- 解决：验收脚本一律传绝对路径。
### P-005 Word 保存底版的三个副作用
- 关联任务：T-002 ｜ 记录智能体：Agent_20261120100627
- 现象：① styleId 被改名（Heading1→1、Caption→a3、Normal→a）；② settings 的 updateFields 丢失；③ numbering 的 lvl `pStyle` 绑定与样式 numPr 被剥离（手动应用"标题 1"不再自动编号）。
- 原因：Word 保存时按自身规范重写包：styleId 紧凑化、不写 updateFields、只保留双侧齐全的"样式链接列表"。
- 解决：build-from-template 按样式名解析映射；手术恢复 updateFields 与双侧绑定。教训：用户每次在 Word 里改存底版后，跑一遍验收探针（updateFields / NUMPROBE / 书目悬挂）再冻结。
### P-006 非贪婪正则截断 latentStyles 块
- 关联任务：T-002 ｜ 记录智能体：Agent_20261120100627
- 现象：`<w:latentStyles[\s\S]*?(?:</w:latentStyles>|/>)` 在块内第一个 `/>`（lsdException）处提前截断，留下孤儿标签，XML 良构失败。
- 原因：非贪婪交替匹配遇到块内自闭合子元素。
- 解决：先配对形式 `[^>]*>[\s\S]*?</w:latentStyles>`，再自闭合形式 `[^>]*/>`。教训：替换"含自闭合子元素的块"绝不能用 `|/>` 交替收尾。

## 修改台账
（近 30 行；更早 → handover/archive/ledger-arch.md）
- 2026-12-15 21:02 ｜ Agent_20261215205449 ｜ 底版+脚本+SKILL.md ｜ 新增 T-005：公文通用底版 gongwen-base.docx（按用户 word格式参考）、gongwen-base.mjs、sample-gongwen-doc.mjs；build-from-template 增 Heading4/TableGrid 映射；SKILL.md §3.4/§3.5 登记 ｜ 第四份底版就绪
- 2026-11-25 23:30 ｜ Agent_20261125153400 ｜ 底版+SKILL.md+再生成器 ｜ 新增 T-004：hust-base 样式库按用户口径重排＋Title/Subtitle 改版＋NoSpacing；SKILL.md §1.1/§3.1 更新 ｜ 华科底版样式库专项完成
- 2026-11-20 ｜ Agent_20261120181842 ｜ 底版+脚本 ｜ 标题样式（T-003）：三底版加 Title/Subtitle、hust 标题 1 去 pageBreakBefore；build-from-template 增 Subtitle 映射，三生成器同步，SKILL.md §0/§1.1/§3 更新。
- 2026-11-20 ｜ Agent_20261120100627 ｜ 全库 ｜ 模板化改造（T-001）：新增 build-from-template/word-parts/builders/sample/package-parts/hust-base 6 脚本，重写 elsevier-template，删 hust-demo.mjs；SKILL.md §0/§1.1/§1.3/§1.7/§1.8/§2/§4 更新；新增本 handover。
- 2026-11-20 ｜ Agent_20261120100627 ｜ 底版+管线 ｜ 底版冻结化（T-002）：两底版样式库手术（latent 全隐藏/书目悬挂2字符/updateFields/编号双侧绑定），build-from-template 增样式名与 numId 解析，生成器加冻结警告，SKILL.md §0/§1.1/§4.1/§4.3 更新。
- 2026-11-20 ｜ Agent_20261120100627 ｜ 全库 ｜ SKILL.md **全文重写为 v2**（底版套用架构单一叙述，不再保留从零生成配方主线）；经用户裁定清理：templates 下过时 PDF×2、旧 elsevier-demo.docx、.build-*×3，工作区 ppm 渲染与回环展开树；底版备份实际位于工作区根 out/backup/（restyle-gallery 脚本的 BACKUP 路径相对写法所致，t002 细档已更正）。
