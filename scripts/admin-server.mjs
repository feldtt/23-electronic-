// Local admin + analytics server for 23 Electronic. No dependencies.
//   node scripts/admin-server.mjs        (port 8082, override with ADMIN_PORT; ADMIN_ROOT = other data folder)
//
// Public (any device on the LAN, used by the website tracker):
//   POST /api/track              records a pageview / click event (rate limited)
// Admin login (loopback only, needs header "X-Admin: 1"; see scripts/admin-auth.mjs):
//   POST /api/login {username, password}  sets an HttpOnly session cookie
//   POST /api/logout             GET /api/session
// Admin (loopback only, "X-Admin: 1", local Host/Origin and a logged-in session):
//   GET  /api/stats?days=7       aggregated traffic + WhatsApp numbers
//   GET/POST/PUT/DELETE /api/taxonomy   categories and sub-categories
//   GET/POST /api/products       list / create
//   PUT/DELETE /api/products/:id update / delete
//   POST /api/products/bulk      POST /api/products/import
//   POST /api/upload?name=x.jpg  raw image body -> uploads folder
//   POST /api/rebuild            runs scripts/import-mockup.mjs
//
// The work is done by the modules in scripts/admin/: products, taxonomy, import, analytics, uploads.
import http from "node:http";
import { spawn } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { createAuth } from "./admin-auth.mjs";
import { stats, recordEvent } from "./admin/analytics.mjs";
import { adminAllowed, corsFor, json, readBody, readJson } from "./admin/http.mjs";
import { importProducts } from "./admin/import.mjs";
import { repoRoot, root } from "./admin/paths.mjs";
import { bulkProducts, cleanProduct, listProducts, productFile, readProduct, safeId, slugify, writeProduct } from "./admin/products.mjs";
import { addTaxonomy, deleteTaxonomy, readTaxonomy, renameTaxonomy } from "./admin/taxonomy.mjs";
import { MAX_UPLOAD, saveUpload } from "./admin/uploads.mjs";

const PORT = Number(process.env.ADMIN_PORT) || 8082;
const auth = createAuth(root);

// "Publish to website": runs the importer (one at a time).
let rebuilding = false;
function rebuild() {
  return new Promise((resolve) => {
    if (rebuilding) return resolve({ ok: false, output: "Sedang berjalan, tunggu sebentar." });
    rebuilding = true;
    const child = spawn(process.execPath, [path.join(repoRoot, "scripts", "import-mockup.mjs")], { cwd: root, env: { ...process.env, T23_SITE_ROOT: root } });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) => { rebuilding = false; resolve({ ok: code === 0, output: out.trim() }); });
    child.on("error", (e) => { rebuilding = false; resolve({ ok: false, output: String(e) }); });
  });
}

async function handle(req, res) {
  const url = new URL(req.url, "http://x");
  const route = url.pathname;
  const method = req.method;
  const isTrack = route === "/api/track";
  corsFor(req, res, isTrack);
  if (method === "OPTIONS") { res.writeHead(204); return res.end(); }

  if (isTrack && method === "POST") {
    recordEvent(await readJson(req, 4096), { ip: req.socket.remoteAddress, ua: String(req.headers["user-agent"] || "") });
    res.writeHead(204); return res.end();
  }
  if (!route.startsWith("/api/")) return json(res, 404, { error: "Not found" });
  if (!adminAllowed(req)) return json(res, 403, { error: "Only accessible from this computer" });

  if (route === "/api/login" && method === "POST") {
    let body = null;
    try { body = await readJson(req, 2048); } catch (e) { if (e.code === 413) throw e; }
    const r = await auth.login(body, res);
    return json(res, r.code, r.body);
  }
  if (route === "/api/logout" && method === "POST") { auth.logout(req, res); return json(res, 200, { ok: true }); }
  const who = auth.session(req);
  if (route === "/api/session" && method === "GET") {
    if (who) return json(res, 200, { ok: true, user: who.user });
    return json(res, 401, auth.hasPassword() ? { error: "Login required", login: true } : { error: "No admin password yet. In the project folder run: npm run admin:password", setup: true, login: true });
  }
  if (!who) return json(res, 401, { error: "Login required", login: true });

  if (route === "/api/stats" && method === "GET") {
    const days = Math.min(90, Math.max(1, Number(url.searchParams.get("days")) || 7));
    return json(res, 200, stats(days));
  }
  if (route === "/api/taxonomy") {
    if (method === "GET") return json(res, 200, readTaxonomy());
    const b = await readJson(req, 4096);
    if (method === "POST") return json(res, 200, addTaxonomy(b.type, b.name));
    if (method === "PUT") return json(res, 200, renameTaxonomy(b.type, b.from, b.to));
    if (method === "DELETE") return json(res, 200, deleteTaxonomy(b.type, b.name));
  }
  if (route === "/api/products/import" && method === "POST") return json(res, 200, importProducts(await readJson(req, 4 * 1024 * 1024)));
  if (route === "/api/products/bulk" && method === "POST") return json(res, 200, bulkProducts(await readJson(req, 65536)));
  if (route === "/api/products" && method === "GET") return json(res, 200, listProducts());
  if (route === "/api/products" && method === "POST") {
    const p = cleanProduct(await readJson(req, 65536));
    const base = `${p.category}-${slugify(p.title) || "produk"}`;
    let id = base, n = 2;
    while (existsSync(productFile(id))) id = `${base}-${n++}`;
    writeProduct(id, p);
    return json(res, 201, { id, ...p });
  }
  const m = route.match(/^\/api\/products\/([^/]+)$/);
  if (m) {
    let id = "";
    try { id = decodeURIComponent(m[1]); } catch {}
    if (!safeId(id) || !existsSync(productFile(id))) return json(res, 404, { error: "Product not found" });
    if (method === "PUT") {
      const body = await readJson(req, 65536);
      const merged = { ...readProduct(`${id}.json`), ...body };
      if (body.photo !== undefined && body.photos === undefined) delete merged.photos;
      const p = cleanProduct(merged);
      writeProduct(id, p);
      return json(res, 200, { id, ...p });
    }
    if (method === "DELETE") { rmSync(productFile(id)); return json(res, 200, { ok: true }); }
  }
  if (route === "/api/upload" && method === "POST") {
    const body = await readBody(req, MAX_UPLOAD);
    return json(res, 201, { path: await saveUpload(url.searchParams.get("name"), body) });
  }
  if (route === "/api/rebuild" && method === "POST") return json(res, 200, await rebuild());
  return json(res, 404, { error: "Not found" });
}

const server = http.createServer(async (req, res) => {
  try {
    await handle(req, res);
  } catch (err) {
    const code = err.code === 413 ? 413 : err.code === 400 ? 400 : err instanceof SyntaxError ? 400 : 500;
    if (!res.headersSent) json(res, code, { error: code === 500 ? "Server error" : err.message });
    if (code === 500) console.error(err);
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Admin + analytics server: http://localhost:${PORT}  (admin UI: http://localhost:4321/admin/index.html)`);
  if (root !== repoRoot) console.log(`Data folder: ${root}`);
});
