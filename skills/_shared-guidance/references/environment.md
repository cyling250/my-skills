## 二、本机环境（按当前客户端识别操作系统与 shell）

### 出网：按站点归属分流

判断对象是**命令实际访问的域名**，不是命令本身（pip/npm 看源不看命令，`pip config list`、`npm config get registry` 查当前源）；TLD 不是判据，看站点主体，拿不准按国外走代理。

- **国内 → 直连**：`*.edu.cn` 高校镜像（tuna/ustc 等）、`*.cn` 政府站、gitee、mirrors.aliyun.com / mirrors.cloud.tencent.com / mirrors.huaweicloud.com、registry.npmmirror.com、pypi.tuna.tsinghua.edu.cn、国内云控制台与文档、中文站。
- **国外 → 代理 `http://127.0.0.1:17890`**：GitHub 全家（clone/push/raw/api、gh CLI）、arXiv/OpenAlex/Crossref/Hugging Face 等学术接口、pypi.org / registry.npmjs.org / crates.io / Maven Central / Docker Hub 默认源、Google/Stack Overflow 等一切境外站点。

```bash
(echo > /dev/tcp/127.0.0.1/17890) 2>/dev/null && echo PROXY_OK || echo PROXY_DOWN   # 国外站点先测代理端口（同一任务内已确认可用时不重复测）
HTTPS_PROXY=http://127.0.0.1:17890 HTTP_PROXY=http://127.0.0.1:17890 <命令>          # git/curl/wget/pip/npm/gh 通用
```

硬性纪律：①国内直连失败 → 同一命令加代理前缀重试**一次**，仍失败即停并报告用户；②代理端口不通只测一次即停，请用户开启代理；③外站不绕道——代理不可用或走代理失败时，不得改直连、不得自行换源换镜像，要换路先问用户。

### 工具链

先对照下表，再 `where <命令>` 实测；两头都没查过，不许断言"未安装"。实测结果与本文冲突时以实测为准，并提醒用户更新本节。

**多机统一（2026-12-28 用户裁定）**：两机环境统一为同一规格——D 盘只放软件，工具链与环境变量按 AGENTS.md §4 表配置，不按机器区分，原"双机判据"（`D:\dotnet`／`E:\ZcodeFiles`）废除。下表历史"C 机/E 机"标注仅存档；发现分叉默认按统一规格修改环境。实测手段不变：先对照表再 `where <命令>`。

| 工具 | 路径 | 用法要点 |
|---|---|---|
| Node.js | `D:\Nodejs\node` | node/npm 已在 PATH；npm 全局包 `D:\npm-global`、缓存 `D:\npm-cache`（用户级 `.npmrc`，2026-12-28 迁移；E 盘旧目录与 `NPM_CONFIG_PREFIX/CACHE/DEVDIR` 变量已清除） |
| JDK 8（默认） | `D:\JAVA\jdk8` | java 已在 PATH |
| JDK 21 | 开发：`D:\JAVA\jdk21`（Temurin 21.0.12）；系统注册：`D:\JAVA\jdk21-oracle`（Oracle 21.0.9，2026-12-22 随 Abaqus 2026 安装，注册表 `JavaSoft\JDK\21.0.9` 指向该目录；两机均已装，E 机于 2026-12-25 实测确认） | 开发临时切换：`JAVA_HOME="D:\JAVA\jdk21" PATH="/d/JAVA/jdk21/bin:$PATH" <命令>`，不改全局配置；全局默认 `java`/`JAVA_HOME` 应为 jdk8，Oracle 版只应通过注册表被 Abaqus 取用。E 机的 PATH 抢占问题见下表后的说明 |
| Maven 3.9.16 | `D:\Maven\apache-maven` | mvn 已加入用户 PATH；本地仓库不用 `~/.m2`，由全局 `conf/settings.xml` 配置：统一 `D:\maven\repository`＋阿里云 central 镜像（maven.aliyun.com/repository/public），国内直连即可，仅镜像未收录的仓库才按国外走代理（两机完成：E 机 2026-12-28 迁仓库，C 机 2026-12-29 加镜像） |
| uv（Python） | `D:\uv\uv.exe` | uv/uvx 在 PATH；要 Python 优先 `uv run`，不找全局 python。受管解释器在 `D:\uv\python`（用户级 `UV_PYTHON_INSTALL_DIR`，2026-12-28 迁移；版本别名目录为 junction），缓存在 `D:\uv\cache`（`UV_CACHE_DIR`） |
| 会话预装工具 | 只使用当前会话实际提供的工具与路径，不假定任何环境专属目录可访问。 | 仅在当前会话实际提供时调用。
| MSVC | `D:\Microsoft Visual Studio\18\Community` | 编译前先执行 `VC\Auxiliary\Build\vcvars64.bat` |
| CMake | `D:\CMake\bin` | 已在 PATH |
| Rust（rustup，stable-x86_64-pc-windows-msvc，1.100.1） | `D:\Rust\cargo`（CARGO_HOME）、`D:\Rust\rustup`（RUSTUP_HOME），两机一致（E 机 2026-12-28 从默认位置迁移完成） | 用户级环境变量 `CARGO_HOME`/`RUSTUP_HOME` 已设，PATH 含 `D:\Rust\cargo\bin`，不含 `%USERPROFILE%\.cargo`。链接器都用 MSVC，编译前先执行 `vcvars64.bat`；crates.io（国外）下载加代理前缀 |
| TeX Live 2026 | `D:\texlive\2026\bin\windows` | pdflatex/xelatex |
| .NET SDK | `D:\dotnet`，两机一致（E 机 2026-12-28 装 SDK 10.0.405 LTS；C 机 10.0.403，小版本差随补丁滚动） | SDK 加入用户 PATH；E 机机器级 PATH 尚残留 `C:\Program Files\dotnet\`（旧运行时宿主），待开启 sudo 后清理，清理前裸 `dotnet` 会解析到该宿主，验证 SDK 用 `D:\dotnet\dotnet.exe`。NuGet 恢复（nuget.org，国外）加代理前缀；遥测用 `DOTNET_CLI_TELEMETRY_OPTOUT=1` 关闭（用户级） |

**2026-12-28 多机统一动作（两机均已完成）**：Rust 迁 `D:\Rust`（用户级 `CARGO_HOME`/`RUSTUP_HOME`）；.NET SDK 装 `D:\dotnet`；Maven 本地仓库统一 `D:\maven\repository`＋阿里云镜像；npm 全局包/缓存迁 `D:\npm-global`/`D:\npm-cache` 并清除 `NPM_CONFIG_PREFIX/CACHE/DEVDIR` 用户级变量；uv 受管解释器迁 `D:\uv\python`（`UV_PYTHON_INSTALL_DIR`）、缓存 `D:\uv\cache`（`UV_CACHE_DIR`）。E 机 2026-12-28 执行；C 机 2026-12-29 实测补齐同规格（npm/uv 用户级变量、PATH、默认 uv 目录 junction 均已指向 D 盘）。

**Java 的 PATH 顺序（2026-12-25 E 机处理完毕）**：Oracle 安装时把 `C:\Program Files\Common Files\Oracle\Java\javapath` 写进**机器级** PATH，而 jdk8 的 `D:\JAVA\jdk8\bin` 在用户 PATH 里；Windows 进程的 PATH 是机器级在前、用户级在后，于是全局 `java` 一度变成 21.0.9。当日已把 `D:\JAVA\jdk8\bin` 提到机器级 PATH 第 3 位（javapath 之前，javapath 保留不删），实测 `java`/`javac` 为 1.8.0_502（Temurin），`mvn -v` 的 runtime 为 `D:\JAVA\jdk8\jre`。改前 PATH 备份在工作区 `temp_scripts/path_backup_machine_20261225_121911.txt`。Abaqus 不受影响——它按注册表 `JavaSoft\JDK\21.0.9` 取 Java，不看 PATH 顺序，`D:\SIMULIA` 下也没有自带 JRE。

### 命令与脚本

- **单行命令**直接执行。调 PowerShell 必须显式经 powershell.exe 并指定 UTF-8 输出编码：

  ```bash
  powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; <命令>"
  ```

- **两行及以上的操作**一律写成 Python 临时脚本 `temp_scripts/script_YYYYMMDD_HHmmss.py`（头部注明创建时间/用途/依赖，含 try/except 打印错误保留现场），禁止把多行逻辑塞进单行命令、也禁止终端逐行凑。
- 只用**项目根的 `.venv`**，禁系统全局 Python（技能明确要求使用环境预装解释器的除外）；执行用解释器**绝对路径**：`<项目根>/.venv/Scripts/python.exe <项目根>/temp_scripts/script_xxx.py`；装依赖用 `.venv` 的 pip（`"<项目根>/.venv/Scripts/python.exe" -m pip install <包>`），仅当 pip 不可用才兜底 `uv pip install --python "<项目根>/.venv/Scripts/python.exe" <包>`。
- `temp_scripts/` 是临时工作区，不是长期存档：任务收尾时清点分流——可复用的脚本沉淀进 `scripts/`（带 docstring 与 `--help`），只服务本次任务的纯中间脚本和 `temp_scripts/out/` 中间产物直接删除，不长期保留；`temp_scripts/`（含 `out/`）进 `.gitignore`。
- 红线：脚本不硬编码密钥/密码；不含 rm -rf、批量删除/覆盖用户数据等破坏性操作。

### PowerShell 5.1 的退出码（DSH `pwsh` 工具，2026-12-29 实测）

本机 DSH 的 `pwsh` 工具实际解析到 `C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe`（5.1），不是 PowerShell 7。它的 `-Command` 退出码有两点容易误判：

- **不要给原生命令加 `2>&1`**。Python/OpenSees/git 等写 stderr 时，PowerShell 5.1 会把重定向后的每一行 stderr 转成 `NativeCommandError`；即使程序本身退出码是 0（如 OpenSeesPy 的 `WARNING`），整个 pwsh 调用也会以 1 结束，DSH 显示 `[exit code: 1]`。DSH 本身会分开捕获 stdout/stderr 并显示 `[stderr]`，不需要在命令里合并。去掉 `2>&1` 后，原生程序退出 0 时 pwsh 退出 0；退出非 0 时 PowerShell 5.1 的 `-Command` 通常只给 1，不保留具体码——要拿到具体码，同样在命令末尾加 `; exit $LASTEXITCODE`。
  - 对：`& 'E:\project\.venv\Scripts\python.exe' 'E:\project\temp_scripts\probe.py'`
  - 错：`& '...\python.exe' '...\probe.py' 2>&1`；`... 2>&1 | Select-String ...`
  - 确实需要过滤输出时，在同一命令末尾显式回传原生退出码：`& '...\python.exe' '...\probe.py' 2>&1 | Select-String -NotMatch 'WARNING'; exit $LASTEXITCODE`。这会用原生程序的退出码覆盖末尾 cmdlet 的状态，只适用于“原生程序成功即视为成功”的探测命令。
- **命令不要以失败的非终止查询收尾**。`Get-ChildItem <不存在路径> -ErrorAction SilentlyContinue | Select-Object ...` 是最后一条管道且失败，即使前面已输出 `True`，PowerShell 也以 1 退出；而单独 `Test-Path <不存在路径>` 返回 `False` 但退出码是 0。检查存在性时用 `if (Test-Path ...) { ... } else { ... }`，或在末尾输出一条成功标记 / `exit 0`（仅在确实不把失败当失败时）。
- Python 探测脚本本身也要如实反映结果：`ops.element(...)` 抛异常、`ops.analyze()` 返回负数或结果断言失败时，打印诊断后 `sys.exit(1)`；不要 `except Exception: print('FAIL'); continue` 后正常退出 0。否则去掉 `2>&1` 后 DSH 会看到 0，但物理上探测已经失败。

### Office 操作规范（2026-11-20 用户裁定）

若当前会话实际提供文档处理工具（pandoc、pdftoppm、qpdf、文档转换器等），优先使用；路径以当前环境实测为准，不假定存在任何环境专属启动器。不得擅自安装系统级 LibreOffice 或下载第三方便携版。

**Word（docx）按稿件类型分两条路（`academic-word` 仅在学术稿件时加载）：**

1. **学术论文 / 学位论文 / 期刊投稿**：走 `academic-word` 技能，不换路线。
   - 写作排版：底版套用 + Node 直写 OOXML（技能 §2.1 已验证，不用 python-docx 重写版式）。
   - 批量公式：环境预装 `pandoc` 转 OMML（技能 §2.2）。
   - 验收：若本机已安装 Microsoft Word，则可用 Word COM（pywin32 驱动本机 MS Word）打开无修复提示、数域/表/公式、`Fields.Update()` 后逐域核对；PDF 用 pywin32 驱动 Word 的 `ExportAsFixedFormat` 出（Word 分页是学术稿的权威口径），再用环境预装 `pdftotext -layout` / `pdftoppm` 查版面。LO 只用于日常预览/批量转换，**不得替代**最终验收。
2. **一般 Word 文档（非学术）**：若当前客户端提供 documents:docx 技能则使用；否则使用该客户端实际可用的 Word 文档工具。
   - 创建/编辑：按技能路由（`python-docx` 或 docx-js）；复杂版式仍由技能处理。
   - `.doc` → `.docx`、`.docx` → PDF：用当前环境实际可用的文档转换工具处理。
   - `.docx` → 图片：先转 PDF，再用 `pdftoppm`（环境预装）或 `pymupdf` 渲染。
   - 需要保留 Word 域/目录/分页的正式交付，仍用 Word COM 导 PDF。

**统一启动器**：若当前环境提供 LibreOffice 统一启动器（例如文档技能自带的 `scripts/zcode_libreoffice.py`），必须先 `check`；转换用 `run --timeout 120 -- --convert-to pdf --outdir <输出目录> <输入文件>`；xlsx 重算用 `recalc --timeout 120 <工作簿.xlsx>`。不要直接跑 `soffice`。

**其他 Office**：xlsx 用 openpyxl/pandas，pptx 用 python-pptx/pptxgenjs，pdf 用 pymupdf（环境提供对应技能时优先按其规范）；公式重算/Office 转 PDF 走统一启动器。依赖按技能要求安装；自写项目脚本仍优先项目 `.venv`，不得装系统 Python。

**红线**：① 不直接调用 `soffice`/`libreoffice` 命令，只走统一启动器；② 不装系统级 LibreOffice、7-Zip/WinRAR 等工具；③ 生成后的 Word/Excel/PPT/图片严禁调用子代理视觉审阅，直接交用户审查。

### 下载与逆向纪律（所有 Agent 通用，2026-11-18 用户指令）

- **禁止下载工具类软件**：Agent（主代理与子代理同等执行）不许下载、不许安装工具软件——ZIP 解压工具（7-Zip、WinRAR 等）、系统级 LibreOffice 安装包都在禁列；当前环境已提供的预装工具例外，见上方 Office 操作规范；取证优先走网页、在线文档、代码仓库在线浏览。
- **ZIP 允许下载**：源码包、数据包等 ZIP 确需下载可以下载，但解压一律用 Python（zipfile 等），禁止安装或调用任何第三方解压工具。
- **要逆向就装本体**：确需研究第三方软件时，下载其**官方安装包直接安装**，安装后就地检查所需内容（安装目录/注册表/接口行为），检查完**立即卸载并删除下载物**，不留残留；安装包若需解包检查，同样用 Python 解压，不经第三方解压工具。
