# 用 NeDO 回放柔性体形变

`nedo_bridge.py` 是离线适配器。网页导出场景 JSON，GPU 机器计算后，再把回放 JSON 导回 PhySim。浏览器中的实时预览不会启动 NeDO。

## 环境

使用 Linux、NVIDIA CUDA GPU 和 [NeDO 独立实现](https://github.com/zhojyu/nedo/tree/c9134bfb432291fb196ecbac6e19c8f402718c62)。下列命令从本页所在的 `tools/physim` 目录执行。请在工作目录外准备一个全新的上游代码目录。Isaac Lab Arena 和 NeDO 分别使用各自的 Python 环境。

```bash
export NEDO_HOME="$HOME/nedo-physim"
git clone https://github.com/zhojyu/nedo.git "$NEDO_HOME"
git -C "$NEDO_HOME" checkout --detach c9134bfb432291fb196ecbac6e19c8f402718c62
conda env create -f "$NEDO_HOME/environment.yml"
conda activate nedo
python -m pip install --no-deps -e "$NEDO_HOME"
export WEIGHTS="$NEDO_HOME/checkpoints/2026-12-05.pt"
```

仅使用可信的权重文件。程序根据场景构建四面体网格，无需上游示例数据。可先在仅安装 NumPy 和 SciPy 的 CPU 环境中运行 `python nedo_bridge.py scene.json --check`，检查输入、网格和边界轨迹。该检查不加载网络、不产生仿真结果。

## 两种用法

在 PhySim 打开“弹性对照”，导出为 `scene.json`。场景中至少要有一个柔性体。地面和固定刚体直接作为静止边界。

```bash
python nedo_bridge.py scene.json --weights "$WEIGHTS" --output nedo-replay.json
```

对于“刚柔碰撞”等带运动刚体的场景，先在 [Arena 环境](ARENA.md) 计算同一场景的轨迹。使用 `--poses-only` 可以保留较高的采样频率。随后切回 NeDO 环境。

```bash
# 在 Arena 环境中
python arena.py scene.json --seconds 4 --poses-only --output arena-replay.json

# 在 NeDO 环境中
conda activate nedo
python nedo_bridge.py scene.json --weights "$WEIGHTS" --seconds 4 \
  --rigid-motion arena-replay.json --output nedo-replay.json
```

将 `nedo-replay.json` 导入 PhySim。运动刚体的位姿来自输入轨迹，位置按时间线性插值，旋转按四元数球面插值。NeDO 重算柔性体，忽略轨迹中的旧柔性体形变。**这是单向驱动，NeDO 计算出的反力不会改变运动刚体的轨迹。** 需要保留 Isaac 原始接触结果时，直接载入包含形变的 Arena 回放。

## 参数与边界

- 物体位置以米为单位，质量以千克为单位。网页 Z 轴向上，NeDO 的 Y 轴向上。适配器对网格、速度和边界作同一旋转，导出时转回世界坐标。
- 每个柔性体有 197 个节点、768 个四面体。球体用多面体近似。密度按质量除以离散体积计算。杨氏模量取 `10 ** (3 + 3 * stiffness)` Pa，泊松比为 0.35。单元刚度和密度按物体分别设置。材质参数是演示值，未做实物标定。
- 本适配器对所有柔性体使用同一个摩擦系数，取柔性体摩擦系数的算术平均。独立恢复系数不参与 NeDO 求解。请避免初始穿插和高速薄壁碰撞。
- 每秒 300 个物理步，每步 15 次迭代。默认导出 4 秒，每秒 30 帧，支持 `--seconds 1` 到 `--seconds 8`。边界轨迹需覆盖整段时间。程序拒绝覆盖现有文件。
- 回放上限 25 MB。每个柔性体的 `meshes[id]` 保存 192 个三角面和每帧 98 个表面顶点的世界坐标。位姿栏仅记录其质心和单位四元数，形状与旋转均由实际顶点呈现。
