## 六、参考文献查询规则

学术检索一律优先 OpenAlex（已购 key），Crossref 只作兜底。

- **API 凭据**：从本机安全配置读取 OPENALEX_API_KEY；不要把真实凭据写入 AGENTS.md、技能文件、仓库或命令日志。调用示例仅使用占位符。
- **调用模式**：`https://api.openalex.org/works?filter=primary_location.source.issn:<ISSN>,title_and_abstract.search:<检索式>&select=...&per-page=50&cursor=*&api_key=<key>`；翻页用 `meta.next_cursor`；来源定位用 `/sources?filter=issn:<ISSN>` 或 `/autocomplete/sources?q=<刊名>`。
- **摘要还原**：OpenAlex 摘要按 `abstract_inverted_index`（词→位置数组倒排）存储，需自行还原成句。
- **已核对的 ISSN**：Engineering Structures = `0141-0296`（S165454098）；Structures = `2352-0124`（S2898442875，注意不是 2352-0240——该号在 OpenAlex/Crossref 均查无此刊）。不确定的 ISSN 先查 `/autocomplete/sources` 再过滤，别凭记忆硬编。
- Crossref 期刊级检索 `/journals/{issn}/works` 同走代理但共享 IP 易 429，同类需求优先用 OpenAlex。
