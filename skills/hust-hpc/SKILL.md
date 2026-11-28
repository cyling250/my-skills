---
name: hust-hpc
description: 华中科技大学超算平台（HUST HPC）全流程操作技能：SSH 连接、Slurm 作业提交与监控、深度学习环境安装、大数据上传、集群选择与答疑。凡用户提到华科超算、HUST 计算平台、超算集群、提交作业、GPU 卡、上传数据到集群、装 torch/conda 环境、sbatch/srun/slurm，或平台地址 202.114.0.141、hpc.hust.edu.cn——必须使用本技能，即使用户没有说"超算"二字。
---

# HUST 超算平台操作

本技能让 AI 完全接管用户在华中科技大学高性能计算平台上的操作。适用对象：任何安装本技能的 ZCode 实例。**所有个人凭据都不在本技能内**，按下方「连接引导」在运行时向用户收集。

## 铁律（先读，违反任何一条都会浪费用户大量时间或违反平台规范）

1. **⛔ 严禁在超算上开 VPN / 代理 / 境外加速隧道。** 集群外网出口被平台严格限制（实测到清华镜像仅约 65KB/s，境外几乎不可达），任何"在集群上挂 VPN/代理再下载"的尝试注定失败且会长时间阻塞会话。**所有外部软件一律：本地电脑下载（可用镜像/代理）→ scp 上传 → 集群离线安装。** 标准流程见 `references/env-setup.md`。
2. **⛔ 登录节点（head/workstation）禁止跑任何安装、编译、下载、计算。** 计算节点默认不允许直接登录，一切工作通过 `srun`/`sbatch` 提交。GPU 只存在于计算节点：登录节点 `nvidia-smi` 无回显是正常的。
3. **⛔ 可预见的长任务必须放后台**：`nohup 脚本 > 日志 2>&1 &` 或 `sbatch`，本地用短命令轮询日志/队列，绝不阻塞等待。
4. **⛔ 谨慎操作**：不留测试垃圾文件/作业；测试完即清理；`scancel`/`pkill` 前确认只作用于当前用户自己的作业。
5. **扣费**：该平台所有分区（含 CPU）提交作业必须带 `--comment=<项目标识>`，`--account=<用户名>` 的个人扣费方式会被拒绝（实测）。作业从启动计费到结束；`salloc` 忘记退出会持续计费；实例模式停止后必须"释放资源"否则继续扣费。

## 连接引导（每轮会话开始时执行）

按顺序检查，缺什么才向用户要什么，**绝不重复索要已有信息**：

1. **查已有配置**：读本机 `~/.ssh/config` 是否已有该平台别名（如 `Host hust-*` → 202.114.0.141）；查用户记忆文件（如 memory 目录）里是否存过端点/用户名/项目名；问一句"之前装过密钥吗，还是首次配置？"。
2. **测密钥认证**：`ssh -p <端口> -o BatchMode=yes -o ConnectTimeout=15 <用户名>@202.114.0.141 'hostname'`——成功则直接进入操作。
3. **缺信息时向用户收集**（只问缺的）：
   - 平台用户名（"我的信息→基本信息"里查）
   - 目标集群 SSH 端口（平台网页"工作台→资源总览"→对应集群行→点 SSH 服务地址按钮；端点表见 `references/platform.md`）
   - 扣费项目标识（用于 `--comment`；项目列表在平台"项目"页）
4. **密钥未装时**，两条路让用户选：
   - **推荐（不传密码）**：让用户在平台网页点该集群"控制台"打开 Web 终端，粘贴一条 `echo '<公钥>' >> ~/.ssh/authorized_keys` 命令（公钥用 `ssh-keygen -t ed25519` 现生成）。
   - **全自动（需密码）**：用户给出平台密码，AI 用 `uv run --with paramiko` 跑装钥脚本（paramiko 密码登录 → 写 authorized_keys → 之后全部走密钥）。提醒用户：装完可在平台改密；若从没用密码 SSH 登录过，需先在平台网页重置一次密码。
5. 密码只在装钥瞬间使用，不写入任何文件、记忆或输出。

## 常用操作速查

```bash
# 一次性命令（在 CPU 计算节点执行；GPU 任务加 --gres=gpu:1 --partition=gpu）
ssh <别名或端口参数> 'srun -p cpu -N1 -n1 -t 30 --comment=<项目> <命令>'

# 交互式 GPU 调试（用完两次 exit 释放，否则持续计费）
salloc -p gpu -N1 -n2 --gres=gpu:1 -t 1:00:00 --comment=<项目>
ssh gpu1   # ssh 到分到的节点

# 作业与队列
sinfo                      # 分区与节点状态
squeue -u <用户名>          # 我的作业
scancel <作业ID>            # 取消（先确认是自己名下）

# 查看自己的历史扣费作业
sacct -u <用户名> --starttime today
```

sbach 脚本模板（"1 GPU 卡 + 4 个 CPU 节点"作业）与作业监控、数据传输的完整操作见 `references/operations.md`。

## 环境安装——只走"本地下载 → 上传 → 离线安装"

集群内 conda/pip 直连任何源都不可靠（清华源 ~65KB/s；华科源 mirrors.hust.edu.cn 大文件哈希损坏；conda 官方源极慢）。**不要尝试在集群上配镜像源、装 uv、开代理。** 完整 SOP（含 Windows 本地 `pip download` 的平台标记坑、nvidia 依赖显式点名、torch+numpy 版本兼容）严格按 `references/env-setup.md` 执行。

已知可复用资产（目标集群 home 下，存在则直接复用，勿重建）：
- `~/venvs/torch` —— Python 3.12 venv，torch 2.2.1+cu121 全套（torchvision/numpy 1.26/pandas/matplotlib），已在 H800 上验证
- `~/wheels/` —— 对应离线轮子仓库（约 2.8GB），加装包：本地补下轮子 → 上传 → `pip install --no-index --find-links ~/wheels <包名>`

## 集群怎么选（速答）

- **GPU 深度学习作业（含多节点）→ 成像一号**（2 节点 × 8 卡 H800 PCIe 80G，最新最强，CPU 节点大量空闲）
- 引力一号：A100×8 × 4 节点，CPU 空闲节点最多（~94 个）
- 强磁一号：A100×2 × 8 节点（常空闲），但 CPU 节点紧张
- 白云一号：无 GPU；数学交叉：GPU 属课题组分区，但有 `free*` 免费分区（即"免费节点"，2 小时时限）
- 更多资源详情与目录结构见 `references/platform.md`

## 常见疑问速答（详细解释在 references）

- **"为什么不能在集群里直接 pip install？"** —— 外网出口 ~65KB/s，且镜像站大文件传输损坏；必须本地下载后离线安装。
- **"为什么不能开 VPN？"** —— 同上，出口被封，开 VPN 是无效操作，还会阻塞会话；铁律 1。
- **"nvidia-smi 报 command not found？"** —— 你在登录节点；GPU 只能通过 srun/sbatch 在计算节点上用。
- **"提交报 invalid account or account/partition combination"** —— 缺 `--comment=<项目标识>`。
- **"import torch 后 CUDA 不可用？"** —— 先确认在计算节点上跑；再看驱动（H800 节点实测 Driver 550.54.14 / CUDA 12.4，cu121 及以下构建均兼容）；torch 2.2.1 需 numpy<2。
- **"100G 数据怎么传？"** —— 本地 `tar` 打包 → `scp`（实测 ~41MB/s，100G 约 42 分钟）→ md5 校验 → 集群解压。网页上传每次限 10 个文件，不可用。
- **"作业在哪排队/看进度？"** —— `sinfo` 看分区空闲，`squeue -u <用户名>` 看自己作业；作业日志 `slurm-<ID>.out` 在提交目录。

## 平台文档（需要细节时抓取，仅校内/VPN 可访问）

文档站 `https://hpc.hust.edu.cn/docs/zh/<路径>`：内容直接内嵌在返回的 HTML 里，`curl` 后去标签即可读；全部页面列表：`curl -X POST https://hpc.hust.edu.cn/docs/graphql -H "Content-Type: application/json" -d '{"query":"query { pages { list { path title } } }"}'`。常用页：`manual/transfer`（文件传输）、`app/gpu_cluster`（GPU 集群）、`app/public_cluster`（公共集群与目录）、`manual/job`（Slurm 指南）、`app/conda`（Conda 指南）、`manual/apply-instance`（申请实例）。
