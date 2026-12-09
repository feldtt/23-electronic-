// "Publish to website" (scripts/import-mockup.mjs) on a running site: only files that really change are
// written, removed pages are deleted, nothing else is touched. Deleting and rewriting every page made the dev
// server answer 500 for a moment and reload every open page (measured 2026-12-09).
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { repoRoot } from "../helpers/admin-server.mjs";

let root;
const pages = () => path.join(root, "src", "pages");
const run = () => spawnSync(process.execPath, [path.join(repoRoot, "scripts", "import-mockup.mjs")], { cwd: root, env: { ...process.env, T23_SITE_ROOT: root }, encoding: "utf8" });
// path -> mtime of every generated file (pages + the generated public files).
function snapshot() {
  const out = new Map();
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else out.set(path.relative(root, p), statSync(p).mtimeMs); } };
  walk(pages());
  walk(path.join(root, "public", "assets"));
  return out;
}
const productFile = (id) => path.join(root, "content", "products", `${id}.json`);
const editProduct = (id, fn) => { const p = JSON.parse(readFileSync(productFile(id), "utf8")); fn(p); writeFileSync(productFile(id), JSON.stringify(p, null, 2)); };

before(() => {
  root = mkdtempSync(path.join(tmpdir(), "t23-import-"));
  cpSync(path.join(repoRoot, "content", "products"), path.join(root, "content", "products"), { recursive: true });
  for (const f of ["taxonomy.json", "pasang-ac.json"]) cpSync(path.join(repoRoot, "content", f), path.join(root, "content", f));
  const src = path.join(repoRoot, "mockup", "toko-23");
  cpSync(src, path.join(root, "mockup", "toko-23"), { recursive: true, filter: (p) => !p.startsWith(path.join(src, "assets", "uploads")) });
  mkdirSync(path.join(root, "mockup", "toko-23", "assets", "uploads"), { recursive: true });
  const r = run();
  assert.equal(r.status, 0, r.stderr);
});
after(() => rmSync(root, { recursive: true, force: true }));

test("publishing again without changes writes nothing", () => {
  const before = snapshot();
  const r = run();
  assert.equal(r.status, 0, r.stderr);
  const after = snapshot();
  assert.deepEqual([...after.keys()].sort(), [...before.keys()].sort(), "same files");
  const rewritten = [...after].filter(([f, t]) => before.get(f) !== t).map(([f]) => f);
  assert.deepEqual(rewritten, [], "no file rewritten");
});

test("a changed product rewrites its own page (and the lists), not unrelated pages; a removed one is deleted", () => {
  const before = snapshot();
  editProduct("kulkas-hisense-rr125d4ibn", (p) => { p.description = `${p.description}\nTest change.`; });
  rmSync(productFile("tv-aqua-43t50gfx"));
  writeFileSync(path.join(pages(), "produk", "stale-old-page.astro"), "<p>old</p>");
  const r = run();
  assert.equal(r.status, 0, r.stderr);
  const after = snapshot();
  const changed = (f) => before.get(f) !== after.get(f);
  assert.ok(changed(path.join("src", "pages", "produk", "kulkas-hisense-rr125d4ibn.astro")), "edited product page rewritten");
  assert.equal(changed(path.join("src", "pages", "faq.astro")), false, "unrelated page untouched");
  assert.equal(changed(path.join("src", "pages", "produk", "kulkas-sharp-sj-n162n-hs.astro")), false, "other product untouched");
  assert.equal(existsSync(path.join(pages(), "produk", "tv-aqua-43t50gfx.astro")), false, "removed product page deleted");
  assert.equal(existsSync(path.join(pages(), "produk", "stale-old-page.astro")), false, "stale page deleted");
});

test("when the import stops with an error, the current pages stay as they are", () => {
  const before = snapshot();
  // The home hero points at this product: unpublishing it makes the import stop with a clear message.
  editProduct("ac-midea-msft-05crn8", (p) => { p.published = false; });
  const r = run();
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Hero di mockup\/toko-23\/index\.html/);
  const after = snapshot();
  assert.deepEqual([...after.keys()].sort(), [...before.keys()].sort(), "no page deleted");
  assert.deepEqual([...after].filter(([f, t]) => before.get(f) !== t), [], "no page rewritten");
  editProduct("ac-midea-msft-05crn8", (p) => { p.published = true; });
});
