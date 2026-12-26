# PhySim

[MicroDuck 房间](https://tianruidai.github.io/physim/) · [刚体与柔性体编辑器](https://tianruidai.github.io/physim/bodies/) · [下载后端工具包](https://tianruidai.github.io/physim-backend.zip)

## MicroDuck 行走仿真

在房间里摆放家具、调整物体质量与摩擦、设置起点和终点。要用自己的布局计算双足行走和碰撞，请按 [MicroDuck 安装与使用](MICRODUCK.md) 在本机启动 CPU 服务。Windows 运行 `start-duck.cmd`，Linux 运行 `PYTHON=python3.12 sh start-duck.sh`。在网页打开「仿真后端」，粘贴终端显示的令牌，点击「连接后端」，再点「运行仿真」。

MicroDuck 使用独立的房间场景和回放格式。下文介绍[刚体与柔性体](https://tianruidai.github.io/physim/bodies/)的网页预览与 GPU 后端。

## 刚体与柔性体

在左侧选择场景、添加物体，在中间拖动物体或旋转视角，在右侧设置几何和材料。运行后可以暂停、单步和重置。场景按预设分别保存在当前浏览器。要保留多个版本，使用「导出场景」。导出的是初始条件。载入计算结果后，可以单独保存回放。

### 从预览到求解

浏览器可独立运行。刚体有平动与转动，柔性体用三个方向的弹性伸缩近似压缩和回弹。预览用于布置和比较场景，不输出有限元应力或局部褶皱。两个 GPU 后端需要各自的运行环境。服务代码、适配器、示例和测试随工具包一起提供，求解器、CUDA 和权重需另行安装。

| 使用场景 | 运行方式 |
| --- | --- |
| 直接在网页看碰撞、回弹和堆叠 | 点击「运行」即可，无需 GPU 服务 |
| 计算刚体和柔性体接触 | [Isaac Lab Arena 0.4.0](ARENA.md) |
| 研究柔性体在静止或给定运动边界下的形变 | [NeDO](NEDO.md)，可用 Arena 轨迹单向驱动边界 |
| 在网页提交任务并自动接收回放 | 按 [服务启动与连接](SERVER.md) 在 GPU 主机上运行 server.py |

### 最小检查

解压后在本目录运行。第一行仅需要 Python 标准库，第二行需要 NumPy 和 SciPy。两条命令都只检查输入和配置，不做 GPU 仿真。

```bash
python3 arena.py mixed.json --check
python3 nedo_bridge.py soft.json --check
```

在装好对应引擎的环境下，还可以直接执行适配器并在网页中导入回放。确认已安装 CUDA、Isaac Lab 及 Arena，或已安装 NeDO 并备好可信权重后，按上述引擎说明运行。每个适配器都可以独立使用，无需先启动服务。HTTP 镜像可以编辑和导入导出文件，连接服务请用 HTTPS 站点。

### 数据约定

- 场景为 `physim/1`，右手坐标系，Z 轴向上。位置为几何中心，长度用米，时间用秒，质量用千克。重力为沿负 Z 轴的加速度大小。球体的三个尺寸都是直径，方块用三边全长。每个场景最多 12 个物体。
- `stiffness` 为 0 至 1 的归一化硬度。GPU 适配器将其映射到 10³ 至 10⁶ Pa 的杨氏模量。预览与 GPU 求解使用不同模型，不保证相同参数下的数值一致。请避免初始穿插。
- 回放为 `physim/replay/1`，包含 `scene`、帧间隔 `dt` 和 `frames`。每帧按物体顺序提供 `[x,y,z,qx,qy,qz,qw]`。可选的 `meshes[id]` 用 `triangles` 和 `vertices[frame]` 记录外表面三角形索引和世界坐标。只有位姿时按未变形几何显示。
- 工具测试可在本目录运行 `python3 -B -m unittest discover -v`。测试覆盖输入、几何、任务管理和回放协议。需要在目标 GPU 主机上独立验证求解器与材料模型。
