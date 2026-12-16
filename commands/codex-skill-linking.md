---
name: codex-skill-linking
description: Connect Codex CLI global instructions and skills to the Zcode Git repository.
---

# Connect Codex CLI to this repository

在 ZCode 个性化仓库根目录运行以下命令。按本机实际情况调整 Codex 用户目录。首次建立文件符号链接需要相应的 Windows 权限，必要时使用管理员 PowerShell。

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\commands\setup-codex-skills.ps1 -CodexHome D:\codex-cli-cpr\home -LinkAgents
```

已有普通文件会先备份。省略 `-LinkAgents` 可检查现有链接并补齐新增技能的目录联接。缺少 AGENTS.md 时默认创建独立副本，如副本与源冲突则停止。已有同名实体技能目录、错误链接须先核对，脚本不会替换。

日常只编辑仓库里的 AGENTS.md、skills/ 和 skills/_shared-guidance/references/。已有链接随源文件更新，另开会话可刷新已加载的指令。不要在项目中复制全局规则。跨设备需通过 Git 同步这些源文件，链接在各设备本地单独创建。删除或改名技能后人工核对旧联接。
