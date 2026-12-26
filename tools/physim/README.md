# DuckWalk

[打开 DuckWalk](https://tianruidai.github.io/duckwalk/) · [下载后端](https://tianruidai.github.io/duckwalk-backend.zip) · [安装与实验指南](MICRODUCK.md)

四个预设可直接在网页回放。要让 MicroDuck 在自己布置的房间里行走，请在本机启动 CPU 后端。

1. 安装 64 位 Python 3.12，解压工具包，进入 `duckwalk-backend` 目录。
2. Windows 双击 `start-duck.cmd`。Linux 在终端执行 `PYTHON=python3.12 sh start-duck.sh`。首次启动会联网下载依赖和模型。
3. 保持终端打开。复制 `Session token:` 后的令牌，在网页点击「后端」，粘贴令牌后点击「连接」。
4. 摆放家具，设置起点和终点，点击「运行仿真」。结束后在终端按 Ctrl+C 关闭服务。
