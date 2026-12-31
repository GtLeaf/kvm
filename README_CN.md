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

### 一键启动

1. 让 Mac、Android 手机和 PicoKVM 连接同一个 Tailscale 网络。记下 **KVM 的 IPv4 地址**。确认 Mac 和手机均能访问原厂网页，手机能看到视频，再关闭原厂控制页。
2. 在 Mac 上准备 Node.js 22 和 npm。使用 Homebrew 可运行 `brew install node@22`，使用 nvm 可运行 `nvm install 22.15.0`。
3. [下载并解压本分支](https://github.com/GtLeaf/kvm/archive/refs/heads/feature/mobile-touch.zip)，或用 Git 运行 `git clone --branch feature/mobile-touch https://github.com/GtLeaf/kvm.git`。已有该分支的用户在仓库根目录运行 `git pull --ff-only` 即可。
4. 在 Finder 中双击仓库根目录的 [Start-KVM.command](./Start-KVM.command)，输入 KVM 的 IP（如 `100.64.0.1`）并回车。脚本会自动读取 Mac 的 Tailscale IPv4，首次启动会联网运行 `npm ci` 安装前端依赖。
5. 保持终端打开。用手机扫描终端中的二维码，或在 Chrome 输入显示的地址，使用 KVM 账号登录。先在空白桌面试试点按、长按右键和拖动框选。结束时松开按键并关闭调试页，在 Mac 终端按 Ctrl+C。

脚本适用于通过 HTTP 访问的 KVM。使用非默认端口时可填 `100.64.0.1:8080`，无需填写协议、路径或密码。也可以从仓库根目录直接传入地址。

```bash
./Start-KVM.command 100.64.0.1
```

脚本只监听 Mac 的 Tailscale 地址。若读取失败，请检查 Tailscale 是否已连接，并确认系统已安装 Tailscale.app 或可运行 `tailscale ip -4`。若 TCP 5173 端口被占用，请先停止之前启动的调试服务。开发页能操作真实设备，请用 Tailscale 访问规则将该端口限制给自己的调试设备，避免向公网开放。

### 手动启动（可选）

在 `ui` 目录执行以下命令。把 `100.64.0.1` 换成 **KVM 的 Tailscale IP**，`100.64.0.2` 换成 **Mac 的 Tailscale IP**。手机浏览器打开 `http://100.64.0.2:5173/`（使用 Mac 的地址）。

```bash
npm ci
KVM_PROXY_URL=ws://100.64.0.1 npx vite --mode=device --host 100.64.0.2 --port 5173 --strictPort
```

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
