# DuckWalk

[打开网页](https://tianruidai.github.io/duckwalk/) · [使用指南](MICRODUCK.md) · [AI 选路与训练](https://github.com/TianruiDai/TianruiDai.github.io/blob/main/tools/physim/PLANNER.md)

打开「晴光大宅」，点「运行仿真」看 MicroDuck 穿过两个门口，或在「路线」里点「上楼」或「下楼」再运行。点「设计户型」可以画墙、沿墙拖动移门、调整台阶和平台。浏览器自动加载引擎、碰撞模型和步态权重，无需安装。

- **AI 避障**和**最短路线**均在本机规划。试试「碰球挑战」，切换两种路线观察摔倒和绕行的差别。
- **大模型**可通过用户选择的 Chat Completions 接口按自然语言规划。仅在点「生成路线」后才把指令和布局发给提供商。浏览器校验途经点并连接可行路线，仿真仍在本地运行。
- 「跟随」使用头部第一视角。橙点标记接触，红点标记摔倒。「重置」保留户型并让所有物体归位。

## 开发和复现

仓库根目录运行 `npm ci`、`npm run build`。构建前脚本从锁定的 npm 包复制 MuJoCo 4.2.0 单线程运行时，并校验文件和步态模型。用 `node tools/physim/test_web.mjs` 测试 WebAssembly 动力学。用同目录的 `test_layout.mjs`、`test_doors.mjs`、`test_stairs.mjs`、`test_itinerary.mjs` 和 `test_external.mjs` 测试分区、门、台阶、路线校验和模拟 API 请求。部署目录为 `out/`。

- 浏览器端的 Worker、物理仿真和模型位于 [public/walk](https://github.com/TianruiDai/TianruiDai.github.io/tree/main/public/walk)。[模型来源与许可](https://tianruidai.github.io/walk/NOTICE.txt)包含碰撞网格的非商业、署名、相同方式共享条款。
- 要重新生成碰撞几何，请先安装 Python 依赖并运行 `duck_setup.py`，再从仓库根目录运行 `python tools/physim/web_robot.py public/walk`。脚本从 MuJoCo 编译后的碰撞凸包生成内嵌顶点的 XML，保留关节、惯性和执行器参数。
- 旧版 Python 工具可用于离线实验。网页运行与该服务相互独立，Python 默认使用几何最短路线。
