---
name: academic-search
description: 学术论文检索技能。英文文献用 OpenAlex API 检索（走代理，带已购 key）；中文文献由 AI 按研究内容生成知网专业检索式（SU= 字段语法，默认近五年），用户在知网手工检索并导出题录 txt，AI 负责解析、去重、转 bib 与中英配比。凡用户要查文献、补文献、按中英比例配平参考文献、统计文献数量，或提到 OpenAlex、知网、CNKI 检索，必须加载本技能。
---

# academic-search：学术论文检索（OpenAlex＋知网）

## 一、总则

检索分两条路，出口统一为**题录记录**（题名、作者、年份、期刊/会议、卷期页、DOI 或 CN 号），落盘到工作区，供后续入 bib／Zotero：

1. **英文文献**：OpenAlex API，AI 直接检索。规则见 references/openalex.md。
2. **中文文献**：**AI 生成知网专业检索式（默认近五年）→ 用户在知网专业检索页手工检索并导出题录 txt → AI 解析入库**。AI 不驱动浏览器操作知网（2026-12-02 实测自动化不稳定，详见 references/cnki.md 路线声明）。规则与检索式规范见 references/cnki.md。

中英配比类任务先盘点现状（统计现有 bib／文档书目中的中英条数），按目标比例给出缺口算术（保持英文不动、保持总量、或用户指定总量三种口径），由用户选定后再定检索量。

## 二、英文：OpenAlex（要点，细则见 references/openalex.md）

- 凭据与 ISSN 核对见 `../_shared-guidance/references/literature.md`，从安全配置读取 OPENALEX_API_KEY。代理规则见共享环境细则。
- 期刊级检索用 `filter=primary_location.source.issn:<ISSN>`；不确定的 ISSN 先查 `/autocomplete/sources`，不凭记忆硬编。
- 摘要按 `abstract_inverted_index`（词→位置数组倒排）自行还原成句。
- 翻页用 `meta.next_cursor`；`per-page` 最多 50。
- 检索记录（检索式、命中数、题录清单）落盘工作区。

## 三、中文：知网检索式＋用户手工导出（细则见 references/cnki.md）

1. AI 按研究内容逐项生成**专业检索式**（`SU=` 字段前缀＋AND/OR，见 cnki.md §一）：`(对象词组) AND (方法词组)` 骨架，上位词在 `+` 组内展开；每式跑两轮——学术期刊（勾北大核心/CSCD 滤垃圾刊）＋学位论文（博＋硕）；时间窗默认近五年（2026-12-14 用户裁定），由页面"发表时间"范围框设置，不写入检索式。
2. 用户操作（六步，详见 cnki.md §二）：粘贴检索式检索 → 显示改 50 → 全选 → 翻页续选 → 导出与分析 → 导出文献 → **最底部"自定义"** → 字段全选 → 导出 txt。
3. AI 整理管线（脚本 `scripts/cnki_pipeline.py`，细则见 cnki.md §四）：`parse` 合并去重（题名+DOI 双键、按文件序保首个、seq 全局稳定）→ `titles` 题目清单 → **一级筛**子代理只读题目、剔"题目即可断定无关"者 → `remove` 剔除 → `bib` 转 bib（含摘要字段）→ `abstracts` 阅读清单 → **二级筛**子代理分卷读 bib 按摘要剔 → `remove` → 终选 bib。两级筛**均不设数量配额**、疑留从留、摘要缺失或无法判断的一律剔除（无摘要＝无法定位插入点）；判定基准＝**论文/开题的研究内容清单本身**（子代理提示词内嵌内容清单，见 cnki.md §四），不是大类领域；`split` 按卷分工（bib 按条目边界切）。SrcDatabase 核对博/硕/期刊构成，更新中英配比。

## 四、纪律

- 出网分流按 AGENTS.md：OpenAlex 走代理；知网是国内站，用户手工访问。
- **不驱动浏览器操作知网**：反爬验证与页面状态易丢失使自动化不可靠（2026-12-02 实测，细节见 cnki.md §五实验记录）；用户明确要求自动化实验时除外。
- 检索需求模糊时先问清：目的（配平比例/定向补文献/综述）、关键词与范围、数量目标、时间窗；能从现有文档查到的不问。
- 题录注明来源（OpenAlex／知网）与检索日期；OpenAlex 的 publication_year 可能是 online-first 年，与正文书写年不一致属正常，以题录为准。
