# DuckWalk 使用指南

[打开 DuckWalk](https://tianruidai.github.io/duckwalk/) · [AI 选路](https://github.com/TianruiDai/TianruiDai.github.io/blob/main/tools/physim/PLANNER.md) · [模型许可](https://tianruidai.github.io/walk/NOTICE.txt)

## 浏览器直接运行

1. 从「晴光大宅」开始，点「设计户型」调整房间。拖动家具、起点 A、终点 B，或点选物体修改尺寸和物理参数。
2. 选「AI 避障」或「最短路线」。前者尽量绕开可移动物体，后者允许碰到轻物。「推物实验」和「碰球挑战」默认走最短路线。两种模式都在本机规划。
3. 点「运行仿真」。浏览器首次运行会自动加载约 7 MiB 的引擎和模型，在独立线程内求解。可以取消计算、调整倍速或拖动时间轴。橙点标记首次接触，红点标记摔倒。
4. 点「跟随」或机器人小窗，从头部摄像头看路。镜头随关节和机身运动，摔倒时也随之翻转。要看脚边的球，切回 3D 或俯视。
5. 点「重置」停止求解和回放，使 MicroDuck 和物体回到仿真前的状态。保留户型、物体参数和已选路线。若要撤销对预设或导入文件的全部编辑，点右上角菜单里的「还原初始场景」。

需支持 WebAssembly 和模块化 Worker 的浏览器。缺少 WebGL 2 时，页面会用俯视图显示相同的三维计算结果。

## 设计户型

- 「晴光大宅」的外框是 10.8 × 8.4 米。点「设计户型」在现有图纸上改，或选一至四室的空白模板。选择模板会替换草图中的隔墙、楼梯和家具。草图可撤销，点「应用户型」后生效。
- 选「画墙」，拖动或依次点选两端。默认在足够长的新墙上留一道移门，也可以取消「画墙自带移门」。选「移门」点墙可再加一道。沿墙拖动已有的门可换位置，原位置自动补墙。点门可调宽、开关或移除并补墙。门的状态在运行前设定，关门会改变可行路线。
- 选「楼梯」，点空地放置。箭头指向高处。点选楼梯可以调整级数、每级高度、梯长、梯宽、顶部平台长度和方向。侧面图中绿色部分是平台。选「上楼」或「下楼」可自动设置起终点，梯脚前需要留出空间。
- 在图上选 A、B 设置起终点。起点或终点在楼梯上时，规划器从低端进出。其余路线绕开楼梯。虚线表示几何通路，能否走完全程取决于步态与接触。缩小房间前请先移开贴边物体。右上角菜单可导入、导出场景和回放。
- 试试「台阶实验」。默认四级，每级 1 cm。先以 0.30 m/s 运行一次，再把「单级 cm」改成 2，观察落脚和身体倾角。每级都有独立的碰撞几何。上端是局部抬高的平台，平台下没有可通行空间。

## 可选的外部大模型

点「路线」里的「大模型」，选择 DeepSeek、OpenRouter 或自定义兼容 Chat Completions 的 HTTPS 接口。填写模型名和自己的临时限额密钥。自定义服务可填基础地址或完整的 `/chat/completions` 地址，需允许浏览器跨域请求。

试试输入「先碰小球，再去 B」。点「生成路线」才会请求所选服务，可能产生费用。请求中包含指令、起终点、房间尺寸、物体编号、种类、位置、尺寸、角度、门的开关状态、台阶参数及是否允许接触。请只使用可信服务，不要把密钥写进指令。密钥用于请求头，关闭窗口或更换接口时清空。网页不将其写入本地存储、场景或回放。

外部模型选择绕行或允许碰撞，并可给出最多 6 个途经点。浏览器校验目标、规划相邻点之间的通路，生成预览。确认后点「运行仿真」，实际步行与接触仍由本地 MuJoCo 求解。布局或参数变化后切回本地选路，重置和回放不会重复发起模型请求。服务拒绝、格式错误、超时或路线不可行时，可修改后重试或直接选本地模式。

## 布置房间和设计实验

- **绕障**。从「空房间」开始，在起点和终点之间添加隔墙，调整位置和朝向，在墙的一端留出通路。规划器会在家具占地的四周留出 0.19 m，两个障碍之间建议保留超过 0.40 m 的净宽。起点和终点至少相距 0.25 m，并与房间边缘保持 0.19 m 的距离。
- **推物**。选择「推物实验」，保持木箱可移动，逐次改变质量或摩擦。只有未固定、质量不超过 0.35 kg、三边最大值不超过 0.40 m 的木箱和小球允许出现在规划路径上。起点需避开此类物体及其周边 0.12 m。超过阈值后规划器会绕行，比较推力影响时请让各组参数都满足阈值。
- **碰球挑战**中，保持 0.30 m/s 和最短路线，比较 0.30 kg 和 0.035 kg 的球。先看球的位移，再看 MicroDuck 能否站稳。
- **打滑**。保持布局和速度相同，逐步降低地板摩擦。机器人可能偏离路线、停滞或摔倒。仿真保留实际姿态和接触结果。

房间宽、深均为 2.4–24 m，最多 72 件物体（含墙段、移门和楼梯）。家具不能越界或相互穿插。隔墙、移门和楼梯始终固定，固定物体参与碰撞但不会移动。目标速度范围为 0.12–0.30 m/s，实际速度随步态和接触变化。

| 参数 | 取值与作用 |
| --- | --- |
| 尺寸 | 宽、深 0.05–5 m，隔墙最长 24 m，高 0.05–2.4 m。小球按直径，绿植底面按圆形处理 |
| 质量 | 0.01–250 kg。可移动物体的质量按各碰撞部件体积分配 |
| 地板与物体摩擦 | 地板 0.05–1.5，物体 0–1.5。物体与地板接触时取两者的几何平均值，小球还考虑滚动阻力 |
| 恢复系数 | 0–1，通过 MuJoCo 接触阻尼近似回弹。调到 1 也不保证弹回原高度 |

## 如何理解回放

最短路线由几何搜索给出。AI 避障用 A* 生成备选路线，再通过训练好的轻量排序器选路。跟踪控制器根据实际位置和朝向给出前进、转向指令。Pollen Robotics 的步行策略每 20 ms 输出 14 个关节的控制量，MuJoCo 每 5 ms 推进一次动力学，包含机身、15 个关节和可移动物体。每 40 ms 记录一帧，最多 6000 帧。路径用于导航，机器人和物体的位置由物理求解得到。

| 结果 | 含义 |
| --- | --- |
| `arrived` | 距目标小于 8.5 cm 后发出停步指令，约半秒后仍在目标 12 cm 内 |
| `fallen` | 机身过低或倾斜过大，浏览器记录 fallFrame 并保持最后的伺服目标，继续求解最多 1.2 秒 |
| `blocked` | 约 5 秒内净位移不足 4.3 cm |
| `timeout` | 仿真达到本次路线的时长上限 |

房间使用 `physim/duck/1`。原点在地板中心，Z 轴向上，平面位置用米，JSON 中的 `yaw` 用弧度。回放 `physim/duck/replay/1` 含初始场景、规划路径、结果、帧间隔和各帧数据。每帧 `q` 依次为机身位置、四元数 `[qw,qx,qy,qz]` 和 15 个关节位置。每帧 `items` 按场景原顺序记录各物体中心和姿态 `[x,y,z,qx,qy,qz,qw]`。`contacts` 列出该记录间隔内与机器人直接接触的物体 ID。

家具使用组合长方体、圆柱体或球体近似碰撞外形。家具避障按平面占地计算，不会从桌下穿过，也没有针对移动物体的实时重规划。关节采用模型中的位置伺服和 20 ms 命令延迟，未对实机电机间隙和力矩响应做标定。结果适合比较布局、路线和接触过程，不能直接用作实机控制指令。

## 可选的 Python 离线实验

[下载 Python 工具包](https://tianruidai.github.io/duckwalk-backend.zip)。这部分给需要对照原始模型、独立求解或做二次开发的用户。普通网页操作可以跳过。脚本会启动兼容旧客户端的本地服务。若只用命令行，安装结束后按 Ctrl+C 关闭服务即可。本地仿真不需要令牌。

解压后进入 `duckwalk-backend` 文件夹。推荐安装 [64 位 Python 3.12](https://www.python.org/downloads/)。首次启动需要访问 PyPI、GitHub 和 Hugging Face。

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

### 命令行计算

Python 工具默认走最短路线。引擎版本、浮点精度和碰撞网格的表达可能使其与浏览器回放有细微差异。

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

将生成的 `walk.json` 导入 DuckWalk 页面即可查看。默认 `living.json` 在已测试环境中生成了 421 帧，仿真时间 16.8 秒，约在第 5.92 秒接触小球，停止时距目标约 7.4 cm。不同机器的接触时刻和最终位置可能有差异。要运行集成测试，用同一解释器执行 `-B -m unittest -v test_duck_walk`。

## 依赖、来源和缓存

启动脚本在工具目录创建 `.duck-env`，按 [duck_requirements.txt](duck_requirements.txt) 安装 [MuJoCo Core 4.2.0](https://pypi.org/project/mujoco-core/4.2.0/)、[ONNX Runtime 1.32.0](https://pypi.org/project/onnxruntime/1.32.0/) 和 [NumPy](https://pypi.org/project/numpy/)。[duck_setup.py](duck_setup.py) 从以下固定版本提取模型文件，按 SHA-256 校验后写入缓存。

- [Pollen Robotics · microduck_rl · 5cb94acc](https://github.com/pollen-robotics/microduck_rl/tree/5cb94acc14fdaeca0e0e2b20e076b18761db0aaf/src/mjlab_microduck/robot/microduck) 提供 `robot_allcollisions.xml` 和配套 STL。MJCF 使用 Apache-2.0。STL 适用 [Pollen Robotics 模型许可](https://github.com/pollen-robotics/microduck_rl/blob/5cb94acc14fdaeca0e0e2b20e076b18761db0aaf/LICENSE-MODELS.md) 中的 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。
- [Pollen Robotics · microduck-policies · 9a27b7ae](https://huggingface.co/pollen-robotics/microduck-policies/tree/9a27b7ae49d1d1fadfaeb8e0a4a783514319d8dc) 提供 `velstand.onnx`，模型仓库标注 Apache-2.0。

工具包不内置这些模型。默认缓存约 26 MiB，位于当前用户主目录的 `.cache/physim/microduck-5cb94acc-9a27b7ae`。可以把 `PHYSIM_DUCK_CACHE` 设为其他绝对路径，安装与运行需使用同一个父目录。求解任务只读取本地缓存。

## 常见问题

| 现象 | 操作 |
| --- | --- |
| 下载中断或校验失败 | 确认能访问依赖来源。若提示 `Cache check failed`，将提示的版本目录移到别处，重新启动脚本。保留校验步骤 |
| 端口已占用 | 检查是否已有一个服务窗口，使用原窗口的令牌，或停止原服务后再启动 |
| `No clear route` | 移开起点周围的家具和小物体，检查通道宽度和终点位置。此时还没开始物理求解 |
