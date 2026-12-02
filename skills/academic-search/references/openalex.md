# OpenAlex 检索细则

## 密钥与代理

- 已购 key：`sQYdhhMblysFwwA3ztK3jb`（付费独享 $1/天额度；调用一律加 `api_key=<key>`，否则与同 IP 共享 $0.10 免费额度易限流）。
- 国外接口，走代理 `http://127.0.0.1:17890`：

```bash
(echo > /dev/tcp/127.0.0.1/17890) 2>/dev/null && echo PROXY_OK || echo PROXY_DOWN   # 先测代理端口（同一任务内已确认可用时不重复测）
HTTPS_PROXY=http://127.0.0.1:17890 HTTP_PROXY=http://127.0.0.1:17890 curl '...'
```

- 代理端口不通只测一次即停，请用户开启代理；不得绕道直连、不得自行换源。

## 调用模式

- 期刊级检索：`https://api.openalex.org/works?filter=primary_location.source.issn:<ISSN>,title_and_abstract.search:<检索式>&select=...&per-page=50&cursor=*&api_key=<key>`
- 翻页：响应 `meta.next_cursor` 作为下一页 `cursor=` 值。
- 来源定位：`/sources?filter=issn:<ISSN>` 或 `/autocomplete/sources?q=<刊名>`；**不确定的 ISSN 先查再过滤，不凭记忆硬编**。
- `search=` 参数是全文检索，会混入无关领域；限定标题摘要用 `title_and_abstract.search:"词组"`。
- `type:review` 过滤不可靠（标注稀疏常误报 0），不作硬过滤。

## 摘要还原

`abstract_inverted_index` 为 词→位置数组 的倒排表：按位置合并即得摘要句。自写脚本还原，注意 UTF-8 输出（Windows 控制台 GBK）。

## 已核对 ISSN

| 期刊 | ISSN | OpenAlex source id |
|---|---|---|
| Engineering Structures | 0141-0296 | S165454098 |
| Structures | 2352-0124 | S2898442875（注意不是 2352-0240，该号查无此刊） |

## 已知坑

- 会议论文 type 是 "conference-paper" 不是 "proceedings-article"，按类型优选版本时注意。
- 变音作者姓（Bosché/Schönberger/Křivý）匹配前须 unicodedata NFD 去音后按整词匹配；两字短姓（Su）子串匹配会误命中。
- 部分记录 publication_year 是 online-first 年（与正文书写年不一致是正常现象）。
- Crossref 兜底：`/journals/{issn}/works` 同走代理但共享 IP 易 429，同类需求优先 OpenAlex。
