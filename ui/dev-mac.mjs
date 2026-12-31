// Launched by Start-KVM.command with ui/ as the working directory.
import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { isIPv4 } from "node:net";
import { homedir } from "node:os";

const listenPort = 5173;

function tailscaleIP() {
  const bundle = "/Applications/Tailscale.app/Contents/MacOS/Tailscale";
  // Use the app's bundled CLI if the optional shell integration is missing.
  for (const file of [homedir() + bundle, "tailscale", bundle]) {
    let ip;
    try {
      ip = execFileSync(file, ["ip", "-4"], {
        encoding: "utf8",
        timeout: 5000,
        env: { ...process.env, TAILSCALE_BE_CLI: "1" },
        stdio: ["ignore", "pipe", "pipe"],
      }).trim();
    } catch (err) {
      if (err.code === "ENOENT") continue;
      break;
    }
    // Fail closed. Never use Vite's default 0.0.0.0 or guess a VPN interface.
    const [first, second] = ip.split(".").map(Number);
    if (isIPv4(ip) && first === 100 && second >= 64 && second <= 127) return ip;
    break;
  }
  throw new Error(
    "无法获取 Mac 的 Tailscale IPv4。请打开 Tailscale 并连接，确认 tailscale ip -4 可用。",
  );
}

async function main() {
  const target = process.argv[2]?.trim() ?? "";
  const [ip, port, ...extra] = target.split(":");
  if (
    !isIPv4(ip) ||
    ip === "0.0.0.0" ||
    extra.length ||
    (port !== undefined && (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535))
  ) {
    throw new Error(
      "请输入 KVM 的 IPv4 或 IPv4:端口，例如 100.64.0.1 或 100.64.0.1:8080。",
    );
  }
  const host = tailscaleIP();
  if (ip === host)
    throw new Error("你填的是这台 Mac 的地址。请使用 KVM 的 Tailscale IPv4。");

  const installed = statSync("node_modules/.package-lock.json", {
    throwIfNoEntry: false,
  });
  if (
    !existsSync("node_modules/.bin/vite") ||
    !installed ||
    installed.mtimeMs < statSync("package-lock.json").mtimeMs
  ) {
    console.log("正在安装项目依赖，请稍候…");
    execFileSync("npm", ["ci", "--include=dev", "--no-audit", "--no-fund"], {
      stdio: "inherit",
    });
  }

  // Keep the same proxy routes, WebSocket signaling and hot reload as manual development.
  process.env.KVM_PROXY_URL = "ws://" + target;
  process.env.USE_SSL = "false";
  const { createServer } = await import("vite");
  const { default: QRCode } = await import("qrcode");
  const server = await createServer({
    mode: "device",
    clearScreen: false,
    server: { host, port: listenPort, strictPort: true },
  });
  await server.listen();
  const url = `http://${host}:${listenPort}/`;
  console.log(
    `\nPicoKVM  ·  ${target}\n手机连接 Tailscale 后扫码，或在 Chrome 打开 ${url}\n`,
  );
  console.log(await QRCode.toString(url, { type: "terminal", small: true }));
  console.log("操作会发送到真实设备。保持此窗口打开，按 Ctrl+C 停止调试。");
}

main().catch(err => {
  if (err.code === "EADDRNOTAVAIL") {
    console.error("无法监听 Mac 的 Tailscale 地址。请确认 Tailscale 已连接后重试。");
  } else if (
    err.code === "EADDRINUSE" ||
    err.message.includes(`Port ${listenPort} is already in use`)
  ) {
    console.error(`端口 ${listenPort} 已被占用。请检查是否已启动调试服务。`);
  } else {
    console.error("启动失败。", err.message);
  }
  process.exit(1);
});
