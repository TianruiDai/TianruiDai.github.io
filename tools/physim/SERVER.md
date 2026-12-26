# 将 PhySim 连接到自己的 GPU

服务运行在安装了求解器的 Linux 机器上。网页只在点击“提交计算”后传送场景参数。仿真在独立的 Python 进程中运行，完成后浏览器自动加载回放。浏览器本地预览和文件导入始终可以独立使用。

## 启动

在 GPU 主机进入仓库的 `tools/physim` 目录。服务本身只需 Python 3.11 或更高版本的标准库。把以下路径换成实际虚拟环境中的 Python 可执行文件和可信的权重文件。不要把它们放入站点静态目录。

```bash
python3 -B server.py \
  --arena-python /path/to/IsaacLab-Arena/.venv/bin/python \
  --nedo-python /path/to/envs/nedo/bin/python \
  --weights /path/to/nedo/checkpoints/2026-12-05.pt
```

- 只装了 [Arena](ARENA.md) 时保留 `--arena-python`。只装了 [NeDO](NEDO.md) 时仅保留 `--nedo-python` 和 `--weights`。
- 未配置任何引擎也可启动并测试连接。健康检查只列出配置的引擎，不会加载模型或检查显存。
- 在私有交互终端中启动，复制一次性显示的会话令牌。关闭并重启会生成新令牌。不要将启动输出重定向到日志。后台运行时请通过环境变量 `PHYSIM_TOKEN` 注入强随机令牌，长度为 24 到 256 个非空白可打印 ASCII 字符。服务不会打印预设令牌。
- 默认只监听 GPU 主机的 `127.0.0.1:8765`。用 Ctrl+C 停止。不需要开放公网端口。

## 从浏览器连接

浏览器与 GPU 在同一台电脑上时，直接使用默认服务地址。若 GPU 在远端，先在浏览器所在电脑执行以下命令并保持这个终端打开，将 `user@gpu-host` 替换为自己的 SSH 目标。

```bash
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:8765:127.0.0.1:8765 user@gpu-host
```

打开 [PhySim 的 HTTPS 页面](https://tianruidai.github.io/physim/bodies/)，填写 `http://127.0.0.1:8765` 和会话令牌，点击“连接服务”。浏览器询问本地网络访问时，仅对上述可信页面授权。选好求解器和时长，点击“提交计算”。公网 HTTP 镜像不提供连接选项。开发时可用 `--origin http://127.0.0.1:8998` 额外允许这个本机前端来源。

NeDO 至少需要一个柔性体。若场景含运动刚体，服务先用 Arena 生成同一场景的位姿轨迹，再将轨迹作为 NeDO 的单向边界。NeDO 的反力不会改写 Arena 的刚体轨迹。

## 任务约定

所有实际请求均须携带 `Authorization: Bearer <token>`。不要将令牌放入 URL、场景或脚本。浏览器的 OPTIONS 预检不需要令牌。

| 请求 | 内容 |
| --- | --- |
| GET `/v1/health` | 已配置的 `engines` 列表 |
| POST `/v1/jobs` | 发送 JSON，字段为 `engine`（`arena` 或 `nedo`）、`scene`、`seconds`（1–8 整数秒，默认 4）。成功返回 202 和任务 `id` |
| GET `/v1/jobs/{id}` | `status` 为 `queued`、`running`、`done` 或 `error`。失败时包含 `message` |
| GET `/v1/jobs/{id}/result` | 完成后返回 `physim/replay/1` JSON |

单个请求最多 128 KiB，最多 12 个物体，回放不超过 25 MB。单卡串行，最多接收 3 个未完成任务。默认每个任务总超时 900 秒，可用 `--timeout` 调整。任务完成后临时工作目录会删除，内存仅保留最近 4 个完成或失败的任务，最多保留 15 分钟。关闭浏览器不会取消正在运行的计算。

终端只显示任务阶段和简短的错误状态。排错时请先用同一场景和相同的 Python 解释器按引擎说明独立运行适配器。服务测试可执行 `python3 -B test_server.py`，它用临时测试程序检查 HTTP、任务限制及两阶段调度，无需 GPU。
