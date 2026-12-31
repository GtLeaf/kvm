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

### First-time setup

1. Connect the Mac, phone and PicoKVM to the same Tailscale network. Find their IPv4 addresses in Tailscale.
2. Open the original KVM page from both the Mac and phone. Confirm video works on the phone. Bookmark the original address and close the control session to avoid competing for control.
3. Install Git and Node.js 22 on the Mac. The project specifies Node.js `22.15.0`. With nvm, run `nvm install 22.15.0`. With Homebrew, run `brew install node@22`, then `export PATH="$(brew --prefix node@22)/bin:$PATH"` in your terminal.

Run these commands on the Mac. If you already have this branch checked out, run `npm ci` in the repository’s `ui` directory.

```bash
git clone --branch feature/mobile-touch https://github.com/GtLeaf/kvm.git
cd kvm/ui
npm ci
```

### Start the development server

Run this command from `ui`. The example assumes the original KVM page uses HTTP. Replace `100.64.0.1` with the **KVM’s Tailscale IP** and `100.64.0.2` with the **Mac’s Tailscale IP**. Include the port in the KVM address if it uses a non-default port.

```bash
KVM_PROXY_URL=ws://100.64.0.1 npx vite --mode=device --host 100.64.0.2 --port 5173 --strictPort
```

Keep the terminal open. In Android Chrome, open `http://100.64.0.2:5173/` using the **Mac’s** address and sign in with your KVM account. Try tapping, long-pressing for a right click and dragging to select on an empty desktop. When finished, release any held buttons, close the tab and press Ctrl+C on the Mac. For later sessions, just run the server command from `ui`.

The development server forwards commands to the real device. Use Tailscale access rules to restrict TCP port 5173 on the Mac to your test devices. Keep the port off the public internet.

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
