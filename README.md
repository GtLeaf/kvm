![luckfox](https://github.com/LuckfoxTECH/luckfox-pico/assets/144299491/cec5c4a5-22b9-4a9a-abb1-704b11651e88)
[中文](./README_CN.md)
# Luckfox PicoKVM
Luckfox PicoKVM is a lightweight IP KVM operation and maintenance tool. It allows remote access to a target device’s display and simulates HID input over the network, enabling contactless operation and management of development boards, PCs, and servers. The product delivers stable, low-latency video capture and remote control, making it well-suited for scenarios such as remote computer management and server maintenance. The software is based on a secondary development of [JetKVM](https://jetkvm.com/).

## Features
* **Micro SD card support**: Used for software boot settings or storage expansion
* **USB multifunction configuration**: Supports emulating a USB sound card or MTP device. Files in the shared MTP directory can be uploaded or downloaded via HTTP
* **Serial port control**: Connects to the serial port of the controlled device for control and debugging
* **IO level configuration**: Controls expansion IO output (high/low level)
* **1.54-inch touchscreen**: Displays IP address, connection status, and system runtime status
* **Multiple remote access methods**: Remote management via WebRTC through cross-network connections or FRP reverse proxy

## Debug Android touch input from a Mac over Tailscale

[中文调试指南](./README_CN.md#用-mac-和-tailscale-调试-android-触控)

Run the development UI on your Mac and control a real PicoKVM from Android Chrome. Vite updates the page when you save frontend changes. You can leave the device software running throughout.

### Launch from Finder

1. Connect your Mac, Android phone and PicoKVM to the same Tailscale network. Note the **KVM’s IPv4 address**. Check that both clients can open the original KVM page and the phone can display video, then close the original control session.
2. Install Node.js 22 and npm on the Mac. With Homebrew, run `brew install node@22`. With nvm, run `nvm install 22.15.0`.
3. [Download and extract this branch](https://github.com/GtLeaf/kvm/archive/refs/heads/feature/mobile-touch.zip) or run `git clone --branch feature/mobile-touch https://github.com/GtLeaf/kvm.git`. If you already have this branch checked out, run `git pull --ff-only` in the repository root.
4. In Finder, double-click [Start-KVM.command](./Start-KVM.command) in the repository root. Enter the KVM IP, such as `100.64.0.1`, and press Return. The launcher detects the Mac’s Tailscale IPv4 address and runs `npm ci` on first use, which requires internet access.
5. Leave Terminal open. Scan the QR code with your phone or enter the displayed URL in Chrome. Sign in with your KVM account. Try tapping, long-pressing for a right click and dragging to select on an empty desktop. When done, release held buttons, close the tab and press Ctrl+C on the Mac.

The launcher expects a KVM served over HTTP. For a custom port, enter `100.64.0.1:8080`. Omit the scheme, path and credentials. You can also pass the address from the repository root.

```bash
./Start-KVM.command 100.64.0.1
```

The server binds only to the Mac’s Tailscale address. If detection fails, check that Tailscale is connected and that Tailscale.app is installed or `tailscale ip -4` works. If TCP port 5173 is busy, stop the previous development server. The page controls a real device. Limit access to that port to your test devices with Tailscale access rules and keep it off the public internet.

### Manual startup (optional)

Run these commands in `ui`. Replace `100.64.0.1` with the **KVM’s Tailscale IP** and `100.64.0.2` with the **Mac’s Tailscale IP**. Open `http://100.64.0.2:5173/` on the phone using the Mac’s address.

```bash
npm ci
KVM_PROXY_URL=ws://100.64.0.1 npx vite --mode=device --host 100.64.0.2 --port 5173 --strictPort
```

### Inspect Android Chrome from the Mac (optional)

1. Enable USB debugging in Android developer options, connect a USB data cable and authorize the Mac on your phone.
2. Keep the page open on the phone. In Chrome on the Mac, open `chrome://inspect/#devices`, enable **Discover USB devices** and click **Inspect** next to the phone’s tab.
3. Set touch event breakpoints in **Sources** and check `/webrtc/signaling/client` under **Network → WS**. You can test gestures without a USB cable.

If the page fails to load, check the Mac’s bind address, macOS firewall permissions for incoming Node.js connections and Tailscale access rules. If login works but video fails, check WebRTC connectivity from the phone to the KVM. Vite proxies API calls and signaling. WebRTC video and input still need a connection between the phone and the KVM.

## Compilation
* Compile frontend only
  ```bash
  make frontend
  ```
* Compile backend only
  ```bash
  make build_dev
  ```
* Full compilation
  ```bash
  make build_release
  ```
* Compile to generate **bin/kvm_app**, then upload the file to Luckfox PicoKVM via SSH or MTP, replacing **/userdata/picokvm/bin/kvm_app**

## Detailed Usage Instructions
[Luckfox PicoKVM](https://wiki.luckfox.com/Luckfox-PicoKVM/)
