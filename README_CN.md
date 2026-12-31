![luckfox](https://github.com/LuckfoxTECH/luckfox-pico/assets/144299491/cec5c4a5-22b9-4a9a-abb1-704b11651e88)
[English](./README.md)
# Luckfox PicoKVM
[手机触控版试用、部署和自测](./MOBILE_CN.md)

Luckfox PicoKVM 是一款轻量级 IP KVM 运维工具，支持通过网络远程获取目标设备画面并模拟 HID 输入，实现对开发板、电脑及服务器等系统的无接触运维管理。该产品具备稳定、低延迟的视频采集和远程控制能力，广泛适用于远程电脑控制和服务器维护等场景。软件基于 [JetKVM](https://jetkvm.com/) 二次开发。

## 特性
* **Micro SD 卡支持**:可用于软件启动设置或存储拓展
* **USB 多功能配置**:支持模拟 USB 声卡或 MTP 设备，在 MTP 共享目录下可通过 HTTP 上传或下载文件 
* **串口控制**:可连接受控设备的串口，实现对受控设备的串口控制和调试
* **IO 电平配置**:控制拓展 IO 输出高低电平
* **1.54 寸触控屏幕**:显示 IP 地址、连接状态及系统运行状态
* **多种远程访问方案**:使用 WebRTC 通过异域组网或 FRP 端口反向代理进行远程管理

## 用 Mac 和 Tailscale 调试 Android 触控

在 Mac 上运行开发版网页，用 Android 手机操作真实的 PicoKVM。保存前端代码后，Vite 会自动更新手机上的页面。整个过程无需替换设备程序或重启 KVM。

### 首次准备

1. 让 Mac、手机和 PicoKVM 接入同一个 Tailscale 网络。在 Tailscale 客户端查看各自的 IPv4 地址。
2. 确认 Mac 和手机都能打开 KVM 原厂网页，手机能看到视频。保留原厂地址，关闭原厂控制页，避免两个会话争用控制权。
3. 在 Mac 上准备 Git 和 Node.js 22。项目指定的版本是 `22.15.0`。已安装 nvm 可运行 `nvm install 22.15.0`。使用 Homebrew 可运行 `brew install node@22`，并在当前终端执行 `export PATH="$(brew --prefix node@22)/bin:$PATH"`。

在 Mac 终端下载代码并安装依赖。已有此分支的本地副本时，直接进入仓库的 `ui` 目录执行 `npm ci`。

```bash
git clone --branch feature/mobile-touch https://github.com/GtLeaf/kvm.git
cd kvm/ui
npm ci
```

### 启动开发版

在 `ui` 目录执行下面的命令。示例假设原厂网页使用 HTTP，请把 `100.64.0.1` 换成 **KVM 的 Tailscale IP**，把 `100.64.0.2` 换成 **Mac 的 Tailscale IP**。如果原厂网页使用非默认端口，在 KVM 地址后加上端口号。

```bash
KVM_PROXY_URL=ws://100.64.0.1 npx vite --mode=device --host 100.64.0.2 --port 5173 --strictPort
```

保持终端运行，在手机 Chrome 打开 `http://100.64.0.2:5173/`（使用 **Mac** 的地址），用 KVM 账号登录。先在空白桌面测试点按、长按右键和拖动框选。结束时先松开按键，关闭调试页，再在 Mac 终端按 Ctrl+C。下次只需在 `ui` 目录重新启动开发版。

开发服务器会转发真实的设备操作。请用 Tailscale 访问规则将 Mac 的 TCP 5173 端口限制给自己的调试设备，不要向公网开放。

### 用 Mac 查看手机 Chrome 的调试信息（可选）

1. 在 Android 开发者选项中启用 USB 调试，用 USB 数据线连接 Mac，在手机上授权这台 Mac。
2. 保持手机 Chrome 的调试页打开。在 Mac Chrome 打开 `chrome://inspect/#devices`，勾选 **Discover USB devices**，找到手机上的调试页并点击 **Inspect**。
3. 在 **Sources** 中给触摸事件设置断点，在 **Network → WS** 中查看 `/webrtc/signaling/client` 的连接和消息。仅用手机测试手势时无需 USB 线。

如果手机打不开页面，检查 Mac 的监听地址、macOS 防火墙是否允许 Node.js 接收入站连接，以及 Tailscale 访问规则。如果能登录但没有视频，先检查手机到 KVM 的 WebRTC 连接。Vite 代理接口和信令，WebRTC 视频和控制数据仍需手机与 KVM 建立连接。

## 编译
* 仅编译前端
    ```bash
    make frontend
    ```
* 仅编译后端
    ```bash
    make build_dev
    ```
* 完整编译
    ```bash
    make build_release
    ```
* 编译生成 **bin/kvm_app**，通过 ssh 或 MTP 将文件上传到 Luckfox PicoKVM，替换 **/userdata/picokvm/bin/kvm_app**

## 详细使用说明
[Luckfox PicoKVM](https://wiki.luckfox.com/zh/Luckfox-PicoKVM/)
