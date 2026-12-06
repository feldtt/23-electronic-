// Starts scripts/admin-server.mjs on a random port against a temp copy of content/, with a test password.
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setPassword } from "../../scripts/admin-auth.mjs";

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const TEST_USER = "tester";
export const TEST_PASSWORD = "test password 123";

// withSite: also copy mockup/ (without the photos) so "Publish to website" can build into the temp folder.
export async function startAdmin({ withSite = false } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "t23-admin-"));
  cpSync(path.join(repoRoot, "content", "products"), path.join(root, "content", "products"), { recursive: true });
  cpSync(path.join(repoRoot, "content", "taxonomy.json"), path.join(root, "content", "taxonomy.json"));
  if (withSite) {
    const src = path.join(repoRoot, "mockup", "toko-23");
    cpSync(src, path.join(root, "mockup", "toko-23"), { recursive: true, filter: (p) => !p.startsWith(path.join(src, "assets", "uploads")) });
  }
  mkdirSync(path.join(root, "mockup", "toko-23", "assets", "uploads"), { recursive: true });
  mkdirSync(path.join(root, "public", "assets", "uploads"), { recursive: true });
  await setPassword(root, TEST_USER, TEST_PASSWORD);

  const port = 8200 + Math.floor(Math.random() * 700);
  const proc = spawn(process.execPath, [path.join(repoRoot, "scripts", "admin-server.mjs")], {
    env: { ...process.env, ADMIN_ROOT: root, ADMIN_PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`admin server did not start:\n${log}`)), 10000);
    proc.stdout.on("data", (d) => { log += d; if (log.includes("Admin + analytics server")) { clearTimeout(t); resolve(); } });
    proc.stderr.on("data", (d) => { log += d; });
    proc.on("exit", (c) => { clearTimeout(t); reject(new Error(`admin server exited (${c}):\n${log}`)); });
  });

  // Raw request (lets a test set Host/Origin freely). Returns { status, headers, body (parsed JSON or text) }.
  const request = (method, route, { headers = {}, body, admin = true, cookie } = {}) => new Promise((resolve, reject) => {
    const h = { ...(admin ? { "X-Admin": "1" } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers };
    let data = body;
    if (body !== undefined && !Buffer.isBuffer(body) && typeof body !== "string") { data = JSON.stringify(body); h["Content-Type"] = "application/json"; }
    if (data !== undefined) h["Content-Length"] = Buffer.byteLength(data); // Node does not frame DELETE bodies by itself
    const req = http.request({ host: "127.0.0.1", port, method, path: route, headers: { Host: `localhost:${port}`, ...h } }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        let parsed = text;
        try { parsed = text ? JSON.parse(text) : null; } catch {}
        resolve({ status: res.statusCode, headers: res.headers, body: parsed });
      });
    });
    req.on("error", reject);
    if (data !== undefined) req.write(data);
    req.end();
  });

  async function login() {
    const r = await request("POST", "/api/login", { body: { username: TEST_USER, password: TEST_PASSWORD } });
    if (r.status !== 200) throw new Error(`login failed: ${r.status} ${JSON.stringify(r.body)}`);
    return String(r.headers["set-cookie"]).split(";")[0];
  }

  return {
    root, port, request, login,
    async stop() {
      proc.removeAllListeners("exit");
      proc.kill();
      await new Promise((r) => setTimeout(r, 200));
      rmSync(root, { recursive: true, force: true });
    },
  };
}
