# 作业操作与数据传输

## Slurm 基础

| 命令 | 用途 |
|---|---|
| `sinfo` | 分区/节点状态（idle 空闲 / mix 部分占用 / alloc 满 / drain 停用） |
| `squeue -u <用户名>` | 我的作业（ST：PD 排队 / R 运行）；`squeue -p <分区>` 看某分区 |
| `sbatch 脚本.sh` | 提交批处理作业；日志 `slurm-<作业ID>.out` 落在提交目录 |
| `srun ... 命令` | 单次命令直接在计算节点执行（阻塞到完成） |
| `salloc ...` | 交互式分配；之后 `ssh <节点名>` 进计算节点；**用完两次 exit 释放** |
| `scancel <ID>` | 取消（先 `squeue` 确认是自己名下） |
| `sacct -u <用户名> --starttime today` | 历史作业与用量 |

## sbatch 脚本模板

**"1 GPU 卡 + 4 个 CPU 节点"作业**（用户实际需求场景）：

```bash
#!/bin/bash
#SBATCH --job-name=JOBNAME
#SBATCH --partition=gpu          # 分区名先 sinfo 确认
#SBATCH --nodes=4                # 4 个节点
#SBATCH --ntasks-per-node=1
#SBATCH --gres=gpu:1             # 整个作业共 1 块卡（落在其中一个节点）
#SBATCH --time=2:00:00           # 超时资源被回收
#SBATCH --comment=<项目标识>      # 必须！否则拒绝提交
source ~/venvs/torch/bin/activate
python train.py
```

要点：
- `--gres=gpu:1` 是作业总量 1 卡（落在其中一个节点上）；每节点都要卡用 `--gpus-per-node`。
- 多机多卡训练需在代码里做分布式初始化（torchrun/torch.distributed，或 pytorch-lightning 的 `Trainer(num_nodes=...)`）。
- 日志在提交目录 `slurm-<ID>.out`；作业完成后网页端也可在"作业详情→作业输出"下载日志。

## 长任务后台模式（铁律 3 的标准做法）

```bash
# 1. 写脚本，内部用 srun 把每步送到计算节点，全部输出重定向到日志
cat > task.sh << 'EOF'
#!/bin/bash
{
srun -p cpu -N1 -n1 -t 60 --comment=<项目> 长命令
echo "TASK_DONE"
} > ~/task.log 2>&1
EOF
# 2. 脱离会话启动
nohup bash task.sh >/dev/null 2>&1 &
# 3. 本地短命令轮询（每次 ssh 都很快返回）
ssh <连接> 'tail -5 ~/task.log; grep -c TASK_DONE ~/task.log'
```

或者直接 `sbatch`（天然后台），`squeue` + 日志文件监控。**不要在一条 ssh 里 sleep 等待长任务。**

## 数据传输 SOP（100G 级）

```bash
# 1. 本地打包（海量小文件必须打包，否则传输效率差一个数量级）
tar -cf data.tar 数据目录/
# 2. 上传（可断点续传的 rsync 更佳；scp 也可）
scp -P <端口> data.tar <用户名>@202.114.0.141:/home/<用户名>/
# 3. 两端 md5 校验（大文件可分段抽查）
md5sum data.tar
ssh <连接> 'md5sum ~/data.tar'
# 4. 集群解压
ssh <连接> 'tar -xf ~/data.tar -C /home/<用户名>/ && ls'
```

- 实测校内到集群 ~41MB/s，100G 约 42 分钟。上传期间可轮询 `ls -lh` 目标文件大小看进度。
- 数据放 `/home/<用户名>/`（集群 home）；项目组共享则放 `/groups/g<项目ID>/home/<用户名>/`。
- 作业脚本里用绝对路径引用数据，别依赖相对路径。

## 故障排查速查

| 现象 | 原因与处理 |
|---|---|
| `invalid account or account/partition combination` | 缺 `--comment=<项目标识>`；或项目余额耗尽 |
| `nvidia-smi: command not found` | 在登录节点；GPU 要 srun/sbatch 到 gpu 分区用 |
| `srun: error: Unable to allocate resources` | 分区满/参数错；`sinfo` 看分区与节点状态，换分区或等待 |
| `Permission denied (publickey,...)` | 密钥没装/没生效；回到 SKILL.md「连接引导」第 4 步 |
| pip 装完 `import torch` 报 CUDA 不可用 | 确认在计算节点；查驱动 `nvidia-smi`（H800 节点 CUDA 12.4，cu121 及以下兼容）；torch 2.2.1 必须配 numpy<2 |
| 下载卡住不动 | 多半在等外网——检查是否误在集群内直连下载；杀掉改走离线安装 |
| `THESE PACKAGES DO NOT MATCH THE HASHES` | 镜像源传大文件损坏（华科源实测如此）；换本地下载上传法 |
| pip 装到一半环境互相冲突 | 检查是否 `--ntasks>1` 导致多个 pip 并发写同一 venv；用 `-n1` |

## 操作收尾习惯

- 测试产生的脚本、日志、空目录：用完即删（`rm` 前确认路径）。
- 自己名下临时作业：`scancel -u <用户名> -n <作业名>` 精准清理，勿误伤他人。
- 上传的中转 tar 包：解压校验后删除，home 空间留给数据。
- 向用户报告时给出：作业 ID、所在节点、日志路径、计费项目，方便追溯。
