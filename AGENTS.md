# 双 Harness 共享规则

本文是 Codex CLI 与 ZCode 共用的短核心规则。详细规则按任务需要读取，避免每次会话重复加载。

## 1. 优先级与范围

- 遵循系统消息、用户当前请求和当前客户端实际可用的工具。本文只补充工作习惯与本机约定。
- 先检查当前工作区和已有文件，再决定是否提问。事实自行查，问题只询问用户的决策和偏好。
- 任务涉及三步以上、跨会话或预计持续一天以上时，在工作区写入 `requirements/YYYYMMDD-主题.md`。
- 只有目标、交付物或关键参数确实不清楚时才提问。一次最多四个选择题，推荐项放第一位。用户未回答时采用合理默认并明确记录。

## 2. 渐进披露与技能路由

- 相对路径均从当前客户端用户级 `AGENTS.md` 所在目录解析，勿从项目目录查找。只读命中任务的细则。同一会话内，相同文件通过不同入口可见时只读取一次，文件有变更或上下文丢失时再读。
- 需要需求精细化时读取 `skills/_shared-guidance/references/requirements.md`。
- 需要 Windows、网络、脚本或 Office 规则时读取 `skills/_shared-guidance/references/environment.md`。
- 需要交接文档时读取 `skills/_shared-guidance/references/handover.md`。
- 用户说【批注式汇报】时读取 `skills/_shared-guidance/references/annotation.md`。
- 做学术检索时读取 `skills/_shared-guidance/references/literature.md`，并按需加载 `academic-search`。
- 做审稿、评审或审查意见时读取 `skills/_shared-guidance/references/review.md`，并按需加载对应技能。
- 技能的 `SKILL.md` 只在任务真正适用时读取，细节优先放在该技能的 `references/` 中。

## 3. 任务执行

- 清晰任务先给出简短目标、交付物和代决假设，再直接推进。纯问答、已完成工作的追问、琐碎操作免需求单。
- 修改前保留可回滚路径。禁止硬编码密钥、密码或令牌，禁止无授权的破坏性删除和覆盖。
- 当前客户端不提供某工具时，使用当前环境可验证的替代方案，不假定另一 Harness 的专属工具存在。
- 如果当前客户端支持子代理且任务适合委派，传递本文件路径并要求子代理先读取。子代理只提供证据，主代理统一裁决。

## 4. 本机约定

- 当前机器为 Windows。命令、编码、脚本、网络分流和 Office 路由统一遵循 `environment.md`。
- Rust 工具链在用户目录为 `C:\Users\35160` 的那台机器上装在 D 盘（`D:\Rust\cargo`、`D:\Rust\rustup`，由用户级环境变量 `CARGO_HOME`、`RUSTUP_HOME` 指定，不在 `%USERPROFILE%\.cargo`），路径与用法见 `environment.md` 工具链表。
- Abaqus 2026 依赖的 Oracle JDK 21.0.9 装在 `D:\JAVA\jdk21-oracle`（SIMULIA 只认 Oracle JDK，查注册表 `JavaSoft\JDK`；源 exe SHA-256 已对官方存档核验，由其解出的 MSI 以 INSTALLDIR 安装到 D 盘）；开发用 JDK 21 仍为 `D:\JAVA\jdk21`（Temurin），全局默认 `java` 与 `JAVA_HOME` 保持 jdk8 不变。路径与用法见 `environment.md` 工具链表。
- **后台长跑任务必须保证能退出**：启动后告知任务与日志路径；停止任务时必须终止整棵进程树（Windows 用 `taskkill /F /T`，或枚举子进程逐个 `Stop-Process`——只杀外壳会留下孤儿 python）；停止或完成后台任务后必须验证无残留进程（`Get-Process python`）再继续后续操作；长跑脚本内的重试逻辑必须有界（有限次数）。运行中的任务每个 python 进程存活数分钟属正常，停止后才残留的才是孤儿。**完成通知由后台任务自身触发，禁止再挂轮询监视进程（如 `until ... sleep` 循环）**。
- 共享源是 ZCode 用户目录（本机 `C:\Users\35160\.zcode`，另一台按实际目录定位）。Codex 通过文件符号链接读取同一份 AGENTS.md，通过目录联接读取各共享技能和细则。修改时编辑源文件，避免编辑器替换链接。
- 不把项目内的同名复制目录当作共享源。需要新增或修改共享技能时，优先操作规范源并检查 junction 目标。

## 5. 交付与表达

- 交付前验证文件存在、命令可运行、结果符合验收标准。报告事实、已完成事项、未完成事项和需要用户决定的事项。
- 文档和对话使用清晰、具体、克制的中文。不要把过程性猜测写成事实。
- 任务结束时仅在确有交接需要时更新 `docs/handover.md`，格式遵循对应参考文档。

## 6. 双 Harness 同步

- 已链接的文件修改后无需复制。新增技能目录、迁移设备或排查链接时，从共享仓库运行 `commands/setup-codex-skills.ps1`，必要时用 `-CodexHome` 指定实际路径。首次创建文件符号链接加 `-LinkAgents`。项目规则只写项目特有内容。
- 同步脚本失败时先检查源文件、目标目录和目标文件是否被占用，再报告具体路径与错误。权限问题不能通过复制另一份重复规则来掩盖。
- Git 远程仓库由 `.zcode` 管理。提交或推送前先查看 `git status`，不要覆盖用户已有未提交修改。
