# 手机触控版试用指南

本分支基于 Luckfox 官方 App 0.2.0。保留原有登录、视频、WebRTC、HID 和设备管理逻辑。先核对设备 App 版本，旧版后端不一定有相同的 HID 协议。试用前请确认手机能直接打开原厂网页，并保存原地址。如果只有一条远程通道，建议在有人能接触设备时再做首次联调。

## 在 Android 手机上试用

手机上运行一个仅监听 `127.0.0.1:8787` 的 Caddy 服务。它提供修改后的网页，并把 API、登录 Cookie 和 WebSocket 信令转发给指定的 PicoKVM。WebRTC 音视频和数据通道仍需手机能直接或通过中继连到设备。这个服务不能恢复离线设备。

1. 安装 [Termux](https://github.com/termux/termux-app#installation)，把试用包 `PicoKVM-mobile.zip` 放到手机的 Download 目录。
2. 在 Termux 里安装 Caddy 和解压工具。若已把压缩包放进 Termux 主目录，可跳过共享存储授权，把解压命令里的路径改为 `~/PicoKVM-mobile.zip`。

   ```sh
   pkg install caddy unzip
   termux-setup-storage
   unzip ~/storage/downloads/PicoKVM-mobile.zip -d ~/picokvm-mobile
   cd ~/picokvm-mobile
   ```

3. 如果通过 Tailscale 访问，先连接 Tailscale，确认浏览器和 Termux 都能走这个网络。把示例地址替换为**你自己的 KVM 管理地址**，包括协议和非默认端口，不带末尾路径、用户名或密码。仅在可信内网或加密的私有网络上使用 HTTP。使用 HTTPS 时需有受信任且主机名匹配的证书。

   ```sh
   KVM_UPSTREAM=http://100.101.102.103 caddy run --config Caddyfile
   ```

4. 保持 Termux 运行，在同一台手机浏览器打开 <http://127.0.0.1:8787/>，用原设备账号登录。若原页面仍在控制设备，先结束原会话，防止两个标签页抢占控制权。不要直接打开 HTML，也不要把 ZIP 上传到固件更新页。
5. 结束时先松开按键并退出登录，关闭试用页，在 Termux 按 Ctrl+C 停止服务。下次只需进入 `~/picokvm-mobile` 并重新执行步骤 3。回到原厂地址即可使用原界面。

本地代理没有独立的权限隔离。不要把监听地址改成公网或局域网地址，不要使用来源不明的代理配置。在同一浏览器切换目标设备前，退出登录并清除该本地站点的数据。网页上的设备操作仍会作用于真机。试用手势无需重启、刷机、升级或变更远程网络设置。

## 手势

| 目标 | 操作 |
|---|---|
| 普通桌面 | 选 Absolute Mouse（绝对鼠标）。单击左键，连点双击，长按约 0.6 秒右键。单指滑动拖动窗口或框选。 |
| 看清小按钮 | 打开右上角放大镜。双指捏合缩放、同向移动平移。放大后单指仍控制远端。关闭放大镜后双指滑动发送滚轮。 |
| 连续框选 | 在 WebRTC 的绝对鼠标模式下点“拖拽锁定”，再触碰框选起点。抬手后可以在别处继续滑动，最后点“松开左键”。切走页面或双指接管会尝试释放。 |
| 真实多点触摸 | 选 Touch Screen（触摸屏），单指和多指都发给远端。此时隐藏本地缩放按钮，可用重置视图恢复 1 倍。要求 WebRTC HID 已连接，且目标系统能识别 USB 触摸屏。 |
| 每次点击都弹出键盘 | 关闭工具栏中点按画面唤起虚拟键盘的开关。 |

切换鼠标和触摸屏会更改设备模拟的 USB 输入类型，可能短暂中断键鼠。优先在当前模式下试用。拖拽锁定仅在工具栏可见、USB 鼠标已启用且 WebRTC HID 就绪时显示。网络突然断开时无法保证最后一条松键指令送达，请先在空白桌面或绘图软件中试用。

## 从源码构建及测试

在仓库根目录使用 Node.js 22.15.0 和 npm。已有试用包可以直接使用其中的 `static/` 和 `Caddyfile`，无需自行构建。桌面电脑上也可在根目录执行同一条 Caddy 启动命令，限该电脑上的浏览器访问。

```sh
cd ui
npm ci
npm run build:device
# 将路径换成本机的 Chromium 可执行文件。也可使用 Playwright 自带的 Chromium。
export CHROMIUM_PATH=/usr/bin/chromium
npm run test:touch
# 下面这项需要浏览器能产生本地 ICE 候选地址
TEST_RTC=1 npm run test:touch
# 需要 PATH 含 Caddy 2，且本机 8787 端口空闲
npm run test:proxy
```

- `test:touch` 用 Chromium 模拟触摸，挂载实际 React 手势处理、坐标映射和 HID 编码，检查发到记录器的二进制包与 JSON-RPC 消息。可选的 `TEST_RTC=1` 另建浏览器内的 WebRTC 对端并验证握手和触点释放。
- `test:proxy` 以模拟设备验证构建产物、登录页刷新、Cookie、信令 WebSocket 和跨源拦截。测试不需要真实设备、账号或密码。
- 真机验收请对比横竖屏、1 倍及 2 倍下的落点，长按菜单是否仅触发一次，连续两段框选是否保持，切后台后能否正常松键。触摸屏模式另测双指动作只在远端生效。浏览器模拟不能验证目标 USB 兼容性、真实网络延迟或 Android 后台进程管理。

原厂程序通过 Go embed 内嵌前端。要直接替换设备自带界面需要重新构建并部署 `kvm_app`，另行准备回退和本地救援方式。本试用包不包含设备安装或重启脚本。
