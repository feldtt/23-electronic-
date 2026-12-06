// Drives a headless Edge or Chrome over the DevTools protocol. No dependencies (Node 22+ has WebSocket).
// Set BROWSER=<path to chrome/edge> if it is not in a standard place.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CANDIDATES = [
  process.env.BROWSER,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/microsoft-edge",
].filter(Boolean);

export const browserPath = () => CANDIDATES.find((p) => existsSync(p));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch() {
  const exe = browserPath();
  if (!exe) throw new Error("No Edge/Chrome found. Set BROWSER=<path>.");
  const port = 9300 + Math.floor(Math.random() * 600);
  const profile = mkdtempSync(join(tmpdir(), "t23-browser-"));
  const proc = spawn(exe, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "--disable-extensions", "about:blank"], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 80 && !target; i++) {
    await sleep(250);
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch {}
  }
  if (!target) { proc.kill(); throw new Error("Browser did not start"); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener("open", r); ws.addEventListener("error", j); });

  let id = 0;
  const pending = new Map();
  const handlers = new Map();
  const errors = []; // uncaught page exceptions
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    handlers.get(m.method)?.(m.params);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const i = ++id;
    pending.set(i, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  await send("Runtime.enable");
  await send("Page.enable");

  const page = {
    errors,
    send,
    on: (method, fn) => handlers.set(method, fn),
    // Evaluates an expression (string) in the page and returns its JSON value. Throws on page errors.
    async eval(expr) {
      const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    async size(width, height = 900) {
      await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
    },
    // Navigates and waits for the load event plus a short settle time for client-side rendering.
    async goto(url, settle = 400) {
      const loaded = new Promise((r) => handlers.set("Page.loadEventFired", r));
      await send("Page.navigate", { url });
      await Promise.race([loaded, sleep(15000)]);
      await sleep(settle);
    },
    // Polls until the expression is truthy (or times out) and returns its value.
    async waitFor(expr, timeout = 5000) {
      const end = Date.now() + timeout;
      for (;;) {
        const v = await page.eval(expr).catch(() => null);
        if (v) return v;
        if (Date.now() > end) throw new Error(`Timed out waiting for: ${expr}`);
        await sleep(100);
      }
    },
    // Sends requests for port `from` to port `to` instead (the admin page always calls :8082).
    async reroutePort(from, to) {
      handlers.set("Fetch.requestPaused", (p) => {
        send("Fetch.continueRequest", { requestId: p.requestId, url: p.request.url.replace(`:${from}/`, `:${to}/`) }).catch(() => {});
      });
      await send("Fetch.enable", { patterns: [{ urlPattern: `*:${from}/*` }] });
    },
    // Puts local files into an <input type=file> (as if picked by the user) and fires its change event.
    async setFiles(selector, files) {
      const { root } = await send("DOM.getDocument", { depth: 0 });
      const { nodeId } = await send("DOM.querySelector", { nodeId: root.nodeId, selector });
      if (!nodeId) throw new Error(`No element: ${selector}`);
      await send("DOM.setFileInputFiles", { nodeId, files });
    },
    mouse: (x, y) => send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }),
    async click(x, y) {
      await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
      await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    },
    // Centre of the first element matching the CSS selector.
    center: (sel) => page.eval(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`),
    async close() {
      try { ws.close(); } catch {}
      proc.kill();
      await sleep(300);
      try { rmSync(profile, { recursive: true, force: true }); } catch {}
    },
  };
  return page;
}
