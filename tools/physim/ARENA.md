# PhySim 与 Isaac Lab Arena

从 PhySim 导出初始场景 `scene.json`，在装好 Arena 的 GPU 机器上将它放到 `tools/physim/`。以下命令在该目录执行。

```bash
python arena.py scene.json --check
python arena.py scene.json --seconds 8 --output replay.json
```

第一行只校验输入并打印材料参数，仅需 Python 标准库。第二行请用 Arena 虚拟环境的 Python，需 NVIDIA CUDA、OVPhysX 和 `pytetwild`。脚本使用第一张可见 GPU。将生成的 `replay.json` 导回 PhySim 即可播放。运行失败时请检查终端错误提示和输出文件时间，避免误读上一轮结果。

适配目标为 [Arena 0.4.0](https://github.com/isaac-sim/IsaacLab-Arena/tree/9c87f0663f7d25415dfd0eed9f60a9d143f37dc3) 及其 [Isaac Lab v3.0.0 子模块](https://github.com/isaac-sim/IsaacLab/blob/e3f7d9ff1f5d7f8280de3ece9000b7117f66bcf4/scripts/tutorials/01_assets/run_deformable_object.py)（Python 包版本 28.0.0）。其他修订的启动器与材料接口可能不同。

- Arena 的 Scene 组装一个独立环境。刚体用球或长方体，固定物体用静态碰撞体，地面为顶面位于 z = 0 的 512 m 方板。
- 柔性体由四面体网格表示。密度按质量除以初始几何体积计算。硬度 s 映射到杨氏模量 E = 10^(3 + 3s) Pa，泊松比取 0.35。动、静摩擦系数均采用场景摩擦值。恢复系数只传给刚体材料。参数用于探索，未经实测标定。
- 每秒求解 120 步，默认每秒记录 30 帧，时长可选 1 至 30 个整数秒。柔性体回放同时记录表面节点和最小二乘拟合的整体位姿。为满足文件大小限制，表面数据过多时会降低记录帧率或只保留位姿。加 `--poses-only` 可主动省略表面数据。
- 回放在世界坐标下使用米、秒和 Z 轴向上。每帧按原物体顺序存储 `[x,y,z,qx,qy,qz,qw]`。没有表面数据时，网页只显示整体运动。
