# 环境安装标准作业程序（SOP）

**总原则：外部软件一律"本地下载 → 上传 → 集群离线安装"。禁止在集群上开 VPN/代理、配境外源、或尝试集群内直连 pip/conda 下载大包。**

## 已验证不可行的路（不要再试）

| 方法 | 实测结果 |
|---|---|
| 集群内 pip 直连清华源 | ~65KB/s，755MB 的 torch 下 8 分钟仅 30MB |
| 集群内 pip 直连华科源（mirrors.hust.edu.cn/pypi/web/simple） | 大文件下载后**哈希校验失败**（内容损坏） |
| 集群内 conda create（默认源或清华 anaconda 源） | 依然龟速（~24KB/s 量级） |
| 集群上开 VPN/代理 | 出口被平台限制，注定失败且阻塞会话，禁止 |

## 第 0 步：检查可复用资产

先检查目标集群 home 下是否已有前次会话留下的环境与轮子，有则直接用：

```bash
ssh <连接别名> 'ls ~/venvs/ ~/wheels/ 2>/dev/null'
```

- `~/venvs/torch`：Python 3.12 venv，torch 2.2.1+cu121 + torchvision 0.17.1 + numpy 1.26.4 + pandas 2.2.3 + matplotlib 3.10.6，已在 H800 验证。版本符合需求就跳过全部安装步骤。
- `~/wheels/`：对应离线轮子仓库（~2.8GB）。加装新包只需：本地补下该包轮子 → 上传解压到 `~/wheels` → 集群离线安装（见第 5 步）。

## 第 1 步：本地下载轮子（本地电脑，可用镜像/代理）

本机无 Python 时用 uv 临时环境（有 python 直接 `python -m pip download` 即可）：

```bash
uv run --default-index https://pypi.tuna.tsinghua.edu.cn/simple --with pip --python 3.12 \
  python -m pip download <包及版本，如 torch==2.2.1 torchvision==0.17.1 numpy==1.26.4> \
  -d <本地wheels目录> \
  --only-binary=:all: --python-version 312 --implementation cp \
  --abi cp312 --abi abi3 --abi none \
  --platform manylinux1_x86_64 --platform manylinux2014_x86_64 --platform manylinux2014 \
  --platform manylinux_2_17_x86_64 --platform manylinux_2_27_x86_64 --platform manylinux_2_28_x86_64
```

**三个已踩过的坑：**

1. **Windows 上下载 Linux 轮子时，带 `platform_system == "Linux"` 标记的依赖会被静默跳过。** 装 torch 必须**显式点名** nvidia 全家桶 + triton（torch 2.2.1 的完整清单）：

   ```
   nvidia-cuda-nvrtc-cu12==12.1.105 nvidia-cuda-runtime-cu12==12.1.105 nvidia-cuda-cupti-cu12==12.1.105
   nvidia-cudnn-cu12==8.9.2.26 nvidia-cublas-cu12==12.1.3.1 nvidia-cufft-cu12==11.0.2.54
   nvidia-curand-cu12==10.3.2.106 nvidia-cusolver-cu12==11.4.5.107 nvidia-cusparse-cu12==12.1.0.106
   nvidia-nccl-cu12==2.19.3 nvidia-nvtx-cu12==12.1.105 nvidia-nvjitlink-cu12 triton==2.2.0
   ```

   下载完检查 `ls wheels | grep -c nvidia` 应 ≥ 12，否则离线安装必失败。
2. **torch 2.2.1 必须配 numpy<2**（`numpy==1.26.4`），否则运行时 ABI 报错；pandas 配 2.2.3（3.x 需 numpy≥2）。
3. 平台/abi 参数照抄上面的命令即可，不要精简——不同轮子的 manylinux 标签不一。

## 第 2 步：打包上传

```bash
tar -cf wheels.tar wheels/
scp -q wheels.tar <用户名>@202.114.0.141:~/        # 端口在 ~/.ssh/config 里则写别名 hust-cx
# 大量小文件务必先打包：tar 比逐文件快一个数量级以上
```

## 第 3 步：远端校验并解压

```bash
ssh <连接> 'md5sum ~/wheels.tar'                    # 与本地 md5 对比，一致再解压
ssh <连接> 'mkdir -p ~/wheels && tar -xf ~/wheels.tar -C ~ && rm ~/wheels.tar && ls ~/wheels | wc -l'
```

## 第 4 步：在 CPU 计算节点建 venv（不在登录节点！）

用集群预装的 Python 3.12（来自只读的 pytorch2.2.1 环境）建可写 venv：

```bash
ssh <连接> 'srun -p cpu -N1 -n1 -t 10 --comment=<项目> \
  /opt/app/anaconda3/envs/pytorch2.2.1/bin/python -m venv ~/venvs/<环境名>'
```

集群预装（`/opt/app/anaconda3/envs/`，只读）：pytorch2.2.1（py3.12, cu118）、pytorch2.1.0（py3.11）、pytorch1.10.0、tensorflow 系、alphafold 等。要白嫖预装 torch 可用 `python -m venv ~/venvs/x --system-site-packages`（零下载，但 numpy 版本受约束）。

## 第 5 步：离线安装（后台，CPU 计算节点）

写成脚本 `nohup` 后台跑，日志轮询（长任务铁律）：

```bash
#!/bin/bash
{
echo "[$(date +%F\ %T)] offline install"
srun -p cpu -N1 -n1 -c4 -t 40 --comment=<项目> \
  ~/venvs/<环境名>/bin/pip install --no-index --find-links ~/wheels <包列表>
echo "exit=$?"; echo "INSTALL_DONE"
} > ~/install.log 2>&1
```

启动：`nohup 脚本 >/dev/null 2>&1 &`，然后 `tail ~/install.log` 轮询直到 `INSTALL_DONE`。
注意 `--ntasks=1`——`-n2` 会让 srun 起**两个 pip 同时写同一个 venv**，互相踩踏。

## 第 6 步：GPU 验证

```bash
ssh <连接> 'srun -p gpu --gres=gpu:1 -N1 -n1 -t 5 --comment=<项目> \
  ~/venvs/<环境名>/bin/python -c "
import torch
print(torch.__version__, torch.cuda.is_available(), torch.cuda.get_device_name(0))
x = torch.randn(1024,1024,device=\"cuda\"); print(float((x@x).sum()))
"'
```

输出 `True` + 设备名 + 非零 matmul 即通过。

## 收尾

- 删除安装脚本与日志；`~/wheels` 保留（后续加装包可复用），用户不要时再删。
- 报告环境激活方式：`source ~/venvs/<环境名>/bin/activate`（sbatch 脚本里写这行）。
