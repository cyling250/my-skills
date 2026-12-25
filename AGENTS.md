# 用户级工作规则

本文件是跨项目的个人规则：这台机器怎么用、我的工作习惯、以及可复用的技能。
详细规则不写在这里，按需从技能与参考文档读取，避免每次会话重复加载。

## 1. 优先级与提问纪律

- 遵循系统提示、用户当前请求和当前会话实际可用的工具。本文件只补充工作习惯与本机约定。
- 先检查工作区和已有文件，再决定是否提问。事实自行查，问题只询问用户的决策和偏好。
- 只有目标、交付物或关键参数确实不清楚时才提问。一次最多四个选择题，推荐项放第一位。用户未回答时采用合理默认并明确记录。
- 拿不准的事先说明假设再动手；不要把过程性猜测写成结论。

## 2. 渐进披露与文档路由

以下相对路径均从**本文件所在目录**解析，不从项目目录查找。

| 需要什么 | 读哪里 |
|---|---|
| 需求精细化 | `skills/_shared-guidance/references/requirements.md` |
| Windows、网络、脚本、Office | `skills/_shared-guidance/references/environment.md` |
| 交接文档 | `skills/_shared-guidance/references/handover.md` |
| 用户说【批注式汇报】 | `skills/_shared-guidance/references/annotation.md` |
| 学术检索 | `skills/_shared-guidance/references/literature.md` |
| 审稿、评审、审查意见 | `skills/_shared-guidance/references/review.md` |

- 技能的 `SKILL.md` 只在任务真正适用时读取，细节优先留在该技能的 `references/` 里。
- 同一会话内同一文件只读一次；文件变更或上下文丢失后再读。

## 3. 任务执行

- 清晰的任务先给出简短目标、交付物和代决假设，再直接推进。纯问答、追问已完成的工作、琐碎操作不需要需求单。
- 三步以上、跨会话或预计超过一天的任务，在工作区写 `requirements/YYYYMMDD-主题.md`。
- 修改前保留可回滚路径。禁止硬编码密钥、密码或令牌，禁止未经授权的破坏性删除和覆盖。
- 当前环境没有某个工具时，使用可验证的替代方案，不假定其他环境的专属工具存在。
- 适合委派且当前环境支持子代理时，把本文件路径交给子代理并要求它先读。子代理只提供证据，由主代理统一裁决。

## 4. 本机环境

系统为 Windows。命令、编码、脚本、网络分流与 Office 处理的完整规则见
`skills/_shared-guidance/references/environment.md`，要点如下：

- **出网分流**：按命令实际访问的站点归属判断，不看命令本身。国内站点直连（`*.edu.cn` 高校镜像、`*.cn`、gitee、阿里云/腾讯云/华为云镜像、npmmirror、清华 pypi）；国外站点走代理 `http://127.0.0.1:17890`（GitHub 全家、arXiv/OpenAlex、pypi.org、npmjs、crates.io、Maven Central、Docker Hub 等）。
  - 代理端口不通只测一次即停，请用户开启代理。
  - 国内直连失败，同一命令加代理前缀重试一次；仍失败即停并报告。
  - 外站不绕道：代理不可用时不得改直连、不得自行换源换镜像，要换路先问用户。
- **命令**：单行命令直接执行；两行及以上的逻辑写成 Python 临时脚本，不把多行逻辑塞进单行命令，也不在终端逐行凑。
- **Python**：优先项目根的 `.venv`，用解释器绝对路径调用；不装系统级 Python。`temp_scripts/` 是临时工作区，收尾时把可复用脚本沉淀到 `scripts/`，纯中间产物删除。
- **不下载安装工具类软件**（解压工具、系统级 LibreOffice 等）。ZIP 用 Python 的 `zipfile` 解压。确需研究第三方软件时，装官方安装包、就地检查、检查完立即卸载并删除下载物。
- **Office**：学术论文、学位论文、期刊投稿走 `academic-word` 技能，不换路线；一般 Word 文档用当前环境可用的文档工具。不擅自安装系统级 LibreOffice 或第三方便携版。生成的 Word/Excel/PPT/图片直接交用户审查，不调用子代理做视觉审阅。
- **工具链**（实际路径、切换方式与镜像配置见 environment.md）：

  | 工具 | 位置 |
  |---|---|
  | Node.js | `D:\Nodejs` |
  | JDK 8（默认） | `D:\JAVA\jdk8` |
  | JDK 21（开发，Temurin） | `D:\JAVA\jdk21` |
  | JDK 21.0.9（Oracle，Abaqus 用） | `D:\JAVA\jdk21-oracle` |
  | Maven | `D:\Maven\apache-maven` |
  | uv | `D:\uv\uv.exe` |
  | MSVC | `D:\Microsoft Visual Studio\18\Community`（编译前先跑 `vcvars64.bat`） |
  | CMake | `D:\CMake\bin` |
  | Rust | `D:\Rust\cargo`（CARGO_HOME）、`D:\Rust\rustup`（RUSTUP_HOME） |
  | TeX Live 2026 | `D:\texlive\2026\bin\windows` |
  | .NET SDK | `D:\dotnet` |

- **Abaqus 2026 只认 Oracle JDK**（SIMULIA 查注册表 `JavaSoft\JDK`），其 Oracle JDK 21.0.9 装在 `D:\JAVA\jdk21-oracle`，未进 PATH；开发统一用 Temurin 的 `D:\JAVA\jdk21`；全局默认 `java` 与 `JAVA_HOME` 始终是 jdk8，不改。
- **双机判据**：存在 `D:\dotnet` 为 C 机；存在 `E:\ZcodeFiles` 为 E 机。上表按所在机器取用，未登记的行用 `where <命令>` 实测。
- 先对照上表再 `where` 实测；两头都没查过，不许断言"未安装"。实测与本文冲突时以实测为准，并提醒用户更新本节。

## 5. 后台与长任务

- 后台任务必须保证能退出。启动后告知任务与日志路径。
- 停止时必须终止整棵进程树（Windows 用 `taskkill /F /T`，或枚举子进程逐个 `Stop-Process`）。只杀外壳会留下孤儿进程。
- 停止或完成后验证无残留进程（如 `Get-Process python`）再继续后续操作。
- 重试逻辑必须有界。完成通知由任务自身触发，不额外挂轮询监视进程。

## 6. 交付与表达

- 交付前验证：文件存在、命令可运行、结果符合验收标准。
- 报告事实、已完成事项、未完成事项和需要用户决定的事项。
- 文档和对话使用清晰、具体、克制的中文。不要把过程性猜测写成事实。
- 任务结束时仅在确有交接需要时更新 `docs/handover.md`，格式遵循 handover 参考文档。

## 7. 本规则的维护

- 本文件与 `skills/` 同属一个 git 仓库（远端 `my-skills`）。只改这份源文件，不要在多处各维护一份同样的规则。
- 新环境部署时，把仓库拉取或复制到该环境约定的用户级规则与技能目录即可，不做跨目录链接。
