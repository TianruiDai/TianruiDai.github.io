# DuckWalk

[打开网页](https://tianruidai.github.io/duckwalk/) · [使用指南](MICRODUCK.md) · [AI 选路与训练](https://github.com/TianruiDai/TianruiDai.github.io/blob/main/tools/physim/PLANNER.md)

在「房间」调整尺寸或添加隔墙，在「家具」摆放物体，在「路线」设定 A、B 后点「运行仿真」。浏览器首次运行时自动加载物理引擎、机器人碰撞模型和步态权重，无需安装或连接服务。

- **AI 避障**用模拟数据训练的模型从可行路线中选路，兼顾通行时间、接触和到达风险。
- **最短路线**允许接触可推动的轻物。选「客餐厅」切换两种模式，观察小球是否被踢走。
- 时间轴上的橙点标记首次接触。点击可切到跟随视角。右上角菜单可导入、导出房间和回放。

## 开发和复现

仓库根目录运行 `npm ci`、`npm run build`。构建前脚本从锁定的 npm 包复制 MuJoCo 4.2.0 单线程运行时，并校验文件和步态模型。用 `node tools/physim/test_web.mjs` 测试同一套 WebAssembly 动力学和规划逻辑。部署目录为 `out/`。

- 浏览器端的 Worker、物理仿真和模型位于 [public/walk](https://github.com/TianruiDai/TianruiDai.github.io/tree/main/public/walk)。[模型来源与许可](https://tianruidai.github.io/walk/NOTICE.txt)包含碰撞网格的非商业、署名、相同方式共享条款。
- 要重新生成碰撞几何，请先安装 Python 依赖并运行 `duck_setup.py`，再从仓库根目录运行 `python tools/physim/web_robot.py public/walk`。脚本从 MuJoCo 编译后的碰撞凸包生成内嵌顶点的 XML，保留关节、惯性和执行器参数。
- 旧版 Python 工具可用于离线实验。网页运行与该服务相互独立，Python 默认使用几何最短路线。
