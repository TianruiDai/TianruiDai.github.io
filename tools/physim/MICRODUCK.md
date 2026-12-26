# MicroDuck 房间行走仿真

[打开房间编辑器](https://tianruidai.github.io/physim/) · [下载后端工具包](https://tianruidai.github.io/physim-backend.zip) · [返回 PhySim](README.md)

只看「客餐厅」「绕行隔墙」「推物实验」「空房间」四个预设，可以直接在网页播放预先算好的轨迹。改动房间、物体、起终点或行走参数后，按下面的步骤在本机重新计算。只需 CPU，无需 CUDA、Isaac Lab 或 NeDO。

## 第一次运行

下载工具包，完整解压到可写目录，进入 `physim-backend` 文件夹。使用仓库源码时，进入 `tools/physim`。推荐安装 [64 位 Python 3.12](https://www.python.org/downloads/)。首次启动需要访问 PyPI、GitHub 和 Hugging Face。

### Windows x64

双击 `start-duck.cmd`。也可在解压目录的 PowerShell 中执行以下命令，第一行可用来确认 Python 版本。

```powershell
py -3.12 --version
.\start-duck.cmd
```

如果找不到 `py`，但 `python --version` 已显示 Python 3.12，可以先运行 `python -m venv .duck-env`，然后再执行 `.\start-duck.cmd`。脚本会复用创建好的环境。

### Linux x86-64

确认系统已安装 Python 3.12 和对应的 `venv` 模块，在解压目录执行以下命令。

```sh
python3.12 --version
PYTHON=python3.12 sh start-duck.sh
```

若 `python3` 已指向 3.12，直接执行 `sh start-duck.sh` 即可。Linux x86-64 和 CPython 3.12 已做实际求解测试。Windows x64 有相应的 Python 依赖包，启动流程尚未在 Windows 实机验证。

### 连接到网页

1. 等待脚本安装依赖、校验模型并显示 `PhySim http://127.0.0.1:8765   engines: duck`。保留终端窗口。只复制 `Session token:` 后面的令牌。
2. 在同一台电脑打开 [PhySim 的 HTTPS 页面](https://tianruidai.github.io/physim/)，点击「仿真后端」，保留地址 `http://127.0.0.1:8765`，粘贴令牌，点击「连接后端」。如果浏览器询问本地网络访问权限，仅对上述站点允许。
3. 选择「客餐厅」，把目标速度从 0.20 调到 0.18 m/s，点击「运行仿真」。等待计算完成，查看 MicroDuck 踢球后小球的位置和机器人的落脚点。
4. 结束时在终端按 Ctrl+C。默认每次重启都会生成新令牌，需重新连接。

服务只监听本机回环地址。连接时会检查已配置的引擎，提交时才发送场景。无需开放公网端口，也无需把令牌写进场景、网址或截图。关闭网页不会取消已提交的任务。

## 布置房间和设计实验

- **绕障**。从「空房间」开始，在起点和终点之间添加隔墙，调整位置和朝向，在墙的一端留出通路。规划器会在家具占地的四周留出 0.19 m，两个障碍之间建议保留超过 0.40 m 的净宽。起点和终点至少相距 0.25 m，并与房间边缘保持 0.19 m 的距离。
- **推物**。选择「推物实验」，保持木箱可移动，逐次改变质量或摩擦。只有未固定、质量不超过 0.35 kg、三边最大值不超过 0.40 m 的木箱和小球允许出现在规划路径上。起点需避开此类物体及其周边 0.12 m。超过阈值后规划器会绕行，比较推力影响时请让各组参数都满足阈值。
- **打滑**。保持布局和速度相同，逐步降低地板摩擦。机器人可能偏离路线、停滞或摔倒。仿真保留实际姿态和接触结果。

房间宽、深均为 2.4–8 m，可放置最多 30 件物体。家具不能越界或相互穿插。隔墙始终固定，固定物体参与碰撞但不会移动。目标速度范围为 0.12–0.30 m/s，实际速度随步态和接触变化。

| 参数 | 取值与作用 |
| --- | --- |
| 尺寸 | 宽、深 0.05–5 m，高 0.05–2.4 m。小球按直径，绿植底面按圆形处理 |
| 质量 | 0.01–250 kg。可移动物体的质量按各碰撞部件体积分配 |
| 地板与物体摩擦 | 地板 0.05–1.5，物体 0–1.5。物体与地板接触时取两者的几何平均值，小球还考虑滚动阻力 |
| 恢复系数 | 0–1，通过 MuJoCo 接触阻尼近似回弹。调到 1 也不保证弹回原高度 |

## 不连接网页也能计算

运行过启动脚本后，在同一目录打开另一个终端。第一个命令仅校验场景并打印规划路径，第二个命令运行求解。可将 `living.json` 替换为网页导出的房间文件。输出文件必须使用新文件名，已有文件会被保留。

**Windows PowerShell**

```powershell
.\.duck-env\Scripts\python.exe -B duck_room.py living.json --check
.\.duck-env\Scripts\python.exe -B duck_room.py living.json --output walk.json
```

**Linux**

```sh
.duck-env/bin/python -B duck_room.py living.json --check
.duck-env/bin/python -B duck_room.py living.json --output walk.json
```

将生成的 `walk.json` 导入 MicroDuck 页面即可查看。默认 `living.json` 在已测试环境中生成了 421 帧，仿真时间 16.8 秒，约在第 5.92 秒接触小球，停止时距目标约 7.4 cm。不同机器的接触时刻和最终位置可能有差异。要运行集成测试，用同一解释器执行 `-B -m unittest -v test_duck_walk`。

## 如何理解回放

规划器通过家具轮廓和可见顶点寻找最短折线路径。跟踪控制器根据实际位置和朝向给出前进、转向指令。Pollen Robotics 的步行策略每 20 ms 输出 14 个关节的控制量，MuJoCo 每 5 ms 推进一次动力学，包含机身、15 个关节和可移动物体。每 40 ms 记录一帧，最多 3600 帧。路径用于导航，机器人和物体的位置由物理求解得到。

| 结果 | 含义 |
| --- | --- |
| `arrived` | 距目标小于 8.5 cm 后发出停步指令，约半秒后仍在目标 12 cm 内 |
| `fallen` | 机身过低或倾斜过大，结束本次行走 |
| `blocked` | 约 5 秒内净位移不足 4.3 cm |
| `timeout` | 仿真达到本次路线的时长上限 |

房间使用 `physim/duck/1`。原点在地板中心，Z 轴向上，平面位置用米，JSON 中的 `yaw` 用弧度。回放 `physim/duck/replay/1` 含初始场景、规划路径、结果、帧间隔和各帧数据。每帧 `q` 依次为机身位置、四元数 `[qw,qx,qy,qz]` 和 15 个关节位置。每帧 `items` 按场景原顺序记录各物体中心和姿态 `[x,y,z,qx,qy,qz,qw]`。`contacts` 列出该记录间隔内与机器人直接接触的物体 ID。

家具使用组合长方体、圆柱体或球体近似碰撞外形。规划只考虑平面占地，不会从桌下穿过，也没有针对移动物体的实时重规划。关节采用模型中的位置伺服和 20 ms 命令延迟，未对实机电机间隙和力矩响应做标定。结果适合比较布局、路线和接触过程，不能直接用作实机控制指令。

## 依赖、来源和缓存

启动脚本在工具目录创建 `.duck-env`，按 [duck_requirements.txt](duck_requirements.txt) 安装 [MuJoCo Core 4.2.0](https://pypi.org/project/mujoco-core/4.2.0/)、[ONNX Runtime 1.32.0](https://pypi.org/project/onnxruntime/1.32.0/) 和 [NumPy](https://pypi.org/project/numpy/)。[duck_setup.py](duck_setup.py) 从以下固定版本提取模型文件，按 SHA-256 校验后写入缓存。

- [Pollen Robotics · microduck_rl · 5cb94acc](https://github.com/pollen-robotics/microduck_rl/tree/5cb94acc14fdaeca0e0e2b20e076b18761db0aaf/src/mjlab_microduck/robot/microduck) 提供 `robot_allcollisions.xml` 和配套 STL。MJCF 使用 Apache-2.0。STL 适用 [Pollen Robotics 模型许可](https://github.com/pollen-robotics/microduck_rl/blob/5cb94acc14fdaeca0e0e2b20e076b18761db0aaf/LICENSE-MODELS.md) 中的 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。
- [Pollen Robotics · microduck-policies · 9a27b7ae](https://huggingface.co/pollen-robotics/microduck-policies/tree/9a27b7ae49d1d1fadfaeb8e0a4a783514319d8dc) 提供 `velstand.onnx`，模型仓库标注 Apache-2.0。

工具包不内置这些模型。默认缓存约 26 MiB，位于当前用户主目录的 `.cache/physim/microduck-5cb94acc-9a27b7ae`。可以把 `PHYSIM_DUCK_CACHE` 设为其他绝对路径，安装与运行需使用同一个父目录。求解任务只读取本地缓存。

## 常见问题

| 现象 | 操作 |
| --- | --- |
| 下载中断或校验失败 | 确认能访问依赖来源。若提示 `Cache check failed`，将提示的版本目录移到别处，重新启动脚本。保留校验步骤 |
| 无法连接或令牌无效 | 确认窗口仍在运行、输出包含 `engines: duck`，使用最新的会话令牌和 HTTPS 页面。检查浏览器对该站点的本地网络权限 |
| 端口已占用 | 检查是否已有一个服务窗口，使用原窗口的令牌，或停止原服务后再启动 |
| `No clear route` | 移开起点周围的家具和小物体，检查通道宽度和终点位置。此时还没开始物理求解 |
| 连接成功但求解失败 | 在终端用上述命令直接计算同一份场景，查看完整报错。连接检查只确认服务配置，不会提前加载模型 |
