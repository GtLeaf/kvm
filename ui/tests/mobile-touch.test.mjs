import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { createServer } from "vite";

let server, browser;
before(async () => {
  delete process.env.KVM_PROXY_URL;
  server = await createServer({
    optimizeDeps: { entries: ["tests/touch.html"] },
    mode: "device",
    server: { host: "127.0.0.1", port: 0, open: false },
  });
  await server.listen();
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
});
after(async () => {
  await browser?.close();
  await server?.close();
});

async function surface(t, query = "", width = 800, height = 450) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36",
  });
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on("pageerror", err => errors.push(err.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(server.resolvedUrls.local[0] + "tests/touch.html?" + query);
  await page.waitForSelector("body[data-ready]", { timeout: 15000 });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...points) =>
    cdp.send("Input.dispatchTouchEvent", {
      type: "touch" + type,
      touchPoints: points.map(([x, y], id) => ({ id, x, y })),
    });
  const packets = () => page.evaluate(() => window.packets);
  const view = () => page.locator("#surface").boundingBox();
  return { page, touch, packets, view };
}

function pointer(bytes) {
  assert.equal(bytes[0], 3);
  const v = new DataView(Uint8Array.from(bytes).buffer);
  return [v.getInt32(1), v.getInt32(5), bytes[9]];
}

test("2x zoom keeps a tap at the correct remote coordinates", async t => {
  const { page, packets } = await surface(t, "scale=2");
  await page.touchscreen.tap(600, 225);
  assert.deepEqual((await packets()).map(pointer), [
    [20479, 16384, 1],
    [20479, 16384, 0],
  ]);
});

test("long press sends only the right button", async t => {
  const { page, touch, packets } = await surface(t);
  await touch("Start", [350, 180]);
  await page.waitForFunction(() => window.packets.some(p => p[9] === 2), null, {
    timeout: 1500,
  });
  await touch("End");
  assert.deepEqual(
    (await packets()).map(p => p[9]),
    [2, 0],
  );
});

test("drag at 2x holds left from anchor to final position without panning", async t => {
  const { touch, packets, view } = await surface(t, "scale=2");
  await touch("Start", [200, 225]);
  await touch("Move", [600, 225]);
  await touch("End");
  const reports = (await packets()).map(pointer);
  assert.deepEqual(reports[0], [12288, 16384, 1]);
  assert.deepEqual(reports.at(-2), [20479, 16384, 1]);
  assert.deepEqual(reports.at(-1), [20479, 16384, 0]);
  assert.equal((await view()).x, -400);
});

test("two fingers pinch and pan without a phantom click", async t => {
  const { page, touch, view, packets } = await surface(t);
  await touch("Start", [300, 225], [500, 225]);
  await touch("Move", [250, 225], [650, 225]);
  await touch("End");
  await page.waitForFunction(
    () => document.querySelector("video").getBoundingClientRect().width > 1500,
  );
  const rect = await view();
  assert.equal(rect.width, 1600);
  assert.equal(rect.x, -350);
  assert.equal(
    (await packets()).some(p => p[9] !== 0),
    false,
  );
});

test("a cancelled tap cannot click or turn into a long press", async t => {
  const { touch, packets } = await surface(t);
  await touch("Start", [250, 200]);
  await touch("Cancel");
  assert.deepEqual(await packets(), []);
});

test("native touch at 2x reports a contact, tip up and then an empty surface", async t => {
  const { page, packets } = await surface(t, "mode=touch-screen&scale=2");
  await page.touchscreen.tap(200, 225);
  await page.waitForFunction(() => window.packets.some(p => p[1] === 0), null, {
    timeout: 1000,
  });
  const reports = await packets();
  assert.deepEqual(reports[0], [11, 1, 0, 0, 0, 48, 0, 0, 0, 64, 0, 3]);
  assert.ok(reports.some(p => p[11] === 2));
  assert.deepEqual(reports.at(-1), [11, 0]);
});

test("both contacts reach the remote touch screen without local zoom", async t => {
  const { touch, packets, view } = await surface(t, "mode=touch-screen");
  await touch("Start", [300, 225], [500, 225]);
  await touch("Move", [250, 225], [650, 225]);
  await touch("End");
  assert.ok((await packets()).some(p => p[1] === 2 && p[11] === 3 && p[21] === 3));
  assert.equal((await view()).width, 800);
});

test("portrait taps ignore the letterbox and map the center correctly", async t => {
  const { page, packets } = await surface(t, "", 360, 800);
  await page.touchscreen.tap(180, 100);
  await page.touchscreen.tap(180, 400);
  assert.deepEqual((await packets()).map(pointer), [
    [16384, 16384, 1],
    [16384, 16384, 0],
  ]);
});

test("two-finger scroll does not press a mouse button", async t => {
  const { page, touch, packets } = await surface(t, "scroll");
  await touch("Start", [300, 125], [500, 125]);
  await touch("Move", [300, 225], [500, 225]);
  await touch("End");
  await page.waitForFunction(() =>
    window.rpc.some(r => r.method === "wheelReport" && r.params.wheelY),
  );
  assert.equal(
    (await packets()).some(p => p[9] !== 0),
    false,
  );
});

test("blur stops a pending right click", async t => {
  const { page, touch, packets } = await surface(t);
  await touch("Start", [200, 100]);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.waitForTimeout(700);
  await touch("End");
  assert.equal(
    (await packets()).some(p => p[9] !== 0),
    false,
  );
});

test("two quick taps produce two complete clicks", async t => {
  const { page, packets } = await surface(t);
  await page.touchscreen.tap(300, 200);
  await page.touchscreen.tap(300, 200);
  await page.waitForTimeout(100);
  assert.deepEqual(
    (await packets()).map(p => p[9]),
    [1, 0, 1, 0],
  );
});

test("drag lock keeps left down while lifting and repositions without jumping", async t => {
  const { page, touch, packets } = await surface(t);
  const lock = page.getByRole("button", { name: "Drag lock" });
  await lock.tap();
  await touch("Start", [200, 225]);
  await touch("Move", [400, 225]);
  await touch("End");
  await touch("Start", [100, 225]);
  await touch("Move", [200, 225]);
  await touch("End");
  const held = (await packets()).map(pointer);
  assert.equal(held.length > 0 && held.every(p => p[2] === 1), true);
  assert.equal(
    held.every(p => p[0] >= 8192),
    true,
  );
  await lock.tap();
  await page.waitForFunction(() => window.packets.at(-1)[9] === 0);
  assert.deepEqual(pointer((await packets()).at(-1)), [20480, 16384, 0]);
});

test("blur releases drag lock even after lifting the finger", async t => {
  const { page, touch, packets } = await surface(t);
  await page.getByRole("button", { name: "Drag lock" }).tap();
  await touch("Start", [200, 225]);
  await touch("End");
  assert.equal((await packets()).at(-1)[9], 1);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.deepEqual(pointer((await packets()).at(-1)), [8192, 16384, 0]);
  await page.touchscreen.tap(250, 225);
  assert.equal((await packets()).at(-1)[9], 0);
});

test(
  "WebRTC loopback peer receives touch down and complete release",
  {
    skip:
      process.env.TEST_RTC !== "1" && "Set TEST_RTC=1 on a host with working WebRTC ICE",
  },
  async t => {
    const { page, packets } = await surface(t, "rtc&scale=2&mode=touch-screen");
    await page.touchscreen.tap(400, 225);
    await page.waitForFunction(() => window.packets.some(p => p[1] === 0));
    const reports = await packets();
    assert.deepEqual(reports[0], [11, 1, 0, 0, 0, 64, 0, 0, 0, 64, 0, 3]);
    assert.ok(reports.some(p => p[11] === 2));
    assert.deepEqual(reports.at(-1), [11, 0]);
  },
);

test("absolute clicks still use JSON-RPC when the binary channel is unavailable", async t => {
  const { page, packets } = await surface(t, "legacy");
  await page.touchscreen.tap(400, 225);
  assert.deepEqual(await packets(), []);
  const messages = await page.evaluate(() =>
    window.rpc.map(r => [r.method, r.params.buttons]),
  );
  assert.deepEqual(messages, [
    ["absMouseReport", 1],
    ["absMouseReport", 0],
  ]);
});

test("a drag interrupted by a second finger releases left before the zoom", async t => {
  const { touch, packets } = await surface(t);
  await touch("Start", [100, 225]);
  await touch("Move", [200, 225]);
  await touch("Start", [200, 225], [500, 225]);
  await touch("Move", [220, 225], [650, 225]);
  await touch("End");
  const buttons = (await packets()).map(p => p[9]);
  assert.deepEqual(buttons, [1, 1, 0]);
});

test("repeated taps can't fire a deferred click after losing focus", async t => {
  const { page, packets } = await surface(t);
  const count = await page.evaluate(() => {
    const el = document.querySelector("video");
    for (let i = 0; i < 3; i++) {
      for (const type of ["pointerdown", "pointerup"]) {
        el.dispatchEvent(
          new PointerEvent(type, {
            pointerType: "touch",
            pointerId: 2,
            bubbles: true,
            clientX: 200,
            clientY: 225,
          }),
        );
      }
    }
    window.dispatchEvent(new Event("blur"));
    return window.packets.length;
  });
  await page.waitForTimeout(100);
  assert.equal((await packets()).length, count);
});
