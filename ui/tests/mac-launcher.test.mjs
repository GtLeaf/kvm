// Exercise the Finder launcher from another directory, without a real tailnet.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

function fixture(t, { app = false, address = "100.101.102.103" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "KVM Mac "));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const put = (name, body) => {
    const file = join(dir, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, body, { mode: 0o755 });
  };
  put("ui/package-lock.json", "{}");
  put(
    "bin/npm",
    `#!/bin/sh
    test "$1" = ci || exit 1
    echo "npm ci"
    mkdir -p node_modules/.bin
    touch node_modules/.bin/vite node_modules/.package-lock.json
    chmod +x node_modules/.bin/vite`,
  );
  put(
    app ? "Applications/Tailscale.app/Contents/MacOS/Tailscale" : "bin/tailscale",
    `#!/bin/sh
    test "$*" = "ip -4" || exit 1
    echo "${address}"`,
  );
  put(
    "ui/node_modules/vite/index.js",
    `
    exports.createServer = async ({ mode, server }) => ({
      listen: async () => console.log(JSON.stringify({
        mode, ...server, proxy: process.env.KVM_PROXY_URL,
      })),
    });`,
  );
  put("ui/node_modules/qrcode/index.js", "exports.toString = url => 'QR=' + url;");
  const launcher = join(dir, "Start-KVM.command");
  copyFileSync(new URL("../../Start-KVM.command", import.meta.url), launcher);
  copyFileSync(new URL("../dev-mac.mjs", import.meta.url), join(dir, "ui/dev-mac.mjs"));
  return (args, input = "") => {
    const result = spawnSync(launcher, args, {
      cwd: tmpdir(),
      input,
      encoding: "utf8",
      timeout: 10000,
      env: { HOME: dir, PATH: join(dir, "bin") + ":" + process.env.PATH },
    });
    if (result.error) throw result.error;
    return { code: result.status, output: result.stdout + result.stderr };
  };
}

test("interactive startup binds only to the Mac Tailscale IPv4 and installs once", t => {
  const run = fixture(t);
  const { code, output } = run([], "100.64.0.1\n");
  assert.equal(code, 0, output);
  assert.match(output, /npm ci/);
  assert.match(output, /"mode":"device"/);
  assert.match(output, /"host":"100.101.102.103"/);
  assert.match(output, /"port":5173/);
  assert.match(output, /"strictPort":true/);
  assert.match(output, /"proxy":"ws:\/\/100.64.0.1"/);
  assert.match(output, /QR=http:\/\/100.101.102.103:5173\//);
  const second = run(["100.64.0.1:8080"]);
  assert.equal(second.code, 0, second.output);
  assert.match(second.output, /"proxy":"ws:\/\/100.64.0.1:8080"/);
  assert.doesNotMatch(second.output, /npm ci/);
});

test("the macOS app works without a CLI in PATH", t => {
  const { code, output } = fixture(t, { app: true })(["100.64.0.1"]);
  assert.equal(code, 0, output);
  assert.match(output, /100.101.102.103:5173/);
});

test("using the Mac's address as the KVM fails before installation", t => {
  const { code, output } = fixture(t)(["100.101.102.103"]);
  assert.equal(code, 1);
  assert.match(output, /Mac/);
  assert.doesNotMatch(output, /QR=|npm ci/);
});

test("invalid inputs never start the proxy", t => {
  const run = fixture(t);
  for (const arg of [
    "",
    "1.2.3.999",
    "100.64.0.1:0",
    "100.64.0.1:65536",
    "100.64.0.1/@other",
  ]) {
    const { code, output } = run([arg]);
    assert.notEqual(code, 0, arg);
    assert.doesNotMatch(output, /QR=|npm ci/);
  }
});

test("missing or non-Tailscale addresses never fall back to a LAN bind", t => {
  for (const address of [
    "",
    "0.0.0.0",
    "192.168.1.1",
    "100.128.1.1",
    "100.64.0.1\n100.64.0.2",
  ]) {
    const { code, output } = fixture(t, { address })(["100.64.1.2"]);
    assert.notEqual(code, 0, address);
    assert.match(output, /Tailscale/);
    assert.doesNotMatch(output, /QR=|npm ci/);
  }
});
