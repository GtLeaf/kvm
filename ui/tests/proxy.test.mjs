// Run after build:device. Exercise the packaged SPA against a disposable
// loopback-only server. No credentials, KVM or Tailscale access required.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { chromium } from "playwright-core";

test("local package serves the login UI, proxies API and signaling, rejects foreign origins", async t => {
  const origin = "http://127.0.0.1:8787";
  const backend = createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/device/status") return res.end('{"isSetup":true}');
    if (req.url === "/device") return res.writeHead(401).end("{}");
    if (req.url === "/auth/login-local" && req.method === "POST") {
      res.setHeader("Set-Cookie", "authToken=test; HttpOnly; Path=/; SameSite=Lax");
      return res.end("{}");
    }
    res.end("{}");
  });
  backend.on("upgrade", (req, socket) => {
    if (
      req.url !== "/webrtc/signaling/client" ||
      req.headers.cookie !== "authToken=test"
    ) {
      return socket.destroy();
    }
    const accept = createHash("sha1")
      .update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
      .digest("base64");
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n" +
        "Connection: Upgrade\r\nSec-WebSocket-Accept: " +
        accept +
        "\r\n\r\n",
    );
    socket.end(Buffer.from([0x81, 2, 79, 75])); // one unmasked text frame, "OK"
  });
  backend.listen(0, "127.0.0.1");
  await once(backend, "listening");
  t.after(() => backend.close());

  const proxy = spawn("caddy", ["run", "--config", "Caddyfile"], {
    cwd: new URL("../../", import.meta.url),
    env: { ...process.env, KVM_UPSTREAM: "http://127.0.0.1:" + backend.address().port },
    stdio: ["ignore", "ignore", "inherit"],
  });
  t.after(() => proxy.kill());
  await once(proxy, "spawn");
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(8000);
  assert.equal(proxy.exitCode, null, "Caddy failed to start");
  await page.goto(origin);
  await page.locator('input[type="password"]').waitFor();
  assert.equal(new URL(page.url()).pathname, "/login-local");
  await page.reload();
  await page.locator('input[type="password"]').waitFor();
  assert.equal(
    await page.evaluate(async () => {
      await fetch("/auth/login-local", { method: "POST", body: "{}" });
      return new Promise((resolve, reject) => {
        const socket = new WebSocket(
          "ws://" + location.host + "/webrtc/signaling/client",
        );
        socket.onmessage = e => resolve(e.data);
        socket.onerror = () => reject(new Error("WebSocket failed"));
        setTimeout(() => reject(new Error("No WebSocket frame")), 3000);
      });
    }),
    "OK",
  );
  const blocked = await fetch(origin + "/api/rpc", {
    method: "POST",
    headers: { Origin: "https://example.org" },
  });
  assert.equal(blocked.status, 403);
});
