import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, rmdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildSearchIndex, expandProductMarkers, loadProducts, renderDetailPages } from "./render-products.mjs";
import { readPopularSearches } from "./render/popular.mjs";
import { loadPasang } from "./render/pasang.mjs";

// T23_SITE_ROOT: build another copy of the project (the admin tests publish into a temp folder).
const repoRoot = process.env.T23_SITE_ROOT ? path.resolve(process.env.T23_SITE_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mockupRoot = path.join(repoRoot, "mockup", "toko-23");
const pagesRoot = path.join(repoRoot, "src", "pages");
const publicRoot = path.join(repoRoot, "public");

const products = loadProducts(repoRoot);
const pasang = loadPasang(repoRoot);

// Design artifacts that must NOT be copied into the deployed site.
const SKIP_ENTRIES = new Set(["screenshots", ".thumbnail"]);
// Source parts of assets/partials.js; joined into one file below instead of copied.
const PARTIALS_DIR = path.join("assets", "partials");

if (!existsSync(mockupRoot)) {
  throw new Error(`Mockup folder not found: ${mockupRoot}`);
}

mkdirSync(pagesRoot, { recursive: true });
mkdirSync(publicRoot, { recursive: true });

// Publishing runs while the dev server serves the site. Deleting and rewriting every page made it answer 500 for
// a moment and reload every open page, so only files whose content really changed are written, each one through
// a temp file + rename (a reader never sees half a file), and only pages that no longer exist are deleted.
// Everything is computed and checked first: when the import stops with an error, the site stays as it was.
function writeIfChanged(file, content) {
  const data = Buffer.isBuffer(content) ? content : Buffer.from(content);
  if (existsSync(file) && statSync(file).size === data.length && readFileSync(file).equals(data)) return false;
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, data);
  try { renameSync(tmp, file); } catch { writeFileSync(file, data); rmSync(tmp, { force: true }); } // file busy (Windows)
  return true;
}
// src/pages/... -> page source, filled below and written at the end.
const pageOut = new Map();

function walkHtmlFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (SKIP_ENTRIES.has(entry.name)) {
      return [];
    }

    const current = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      return walkHtmlFiles(current);
    }

    return entry.isFile() && entry.name.endsWith(".html") ? [current] : [];
  });
}

function preserveScripts(html) {
  // Astro treats raw `{` / `}` in page markup as JSX expressions. In these
  // mockups every `{` lives inside a <script> element — inline JS, <script src>,
  // or <script type="application/ld+json">. Marking ALL script tags as is:inline
  // tells Astro to emit them verbatim, which protects every brace and keeps the
  // client-side partials.js loader working unchanged.
  let out = html.replace(/<script(?![^>]*\bis:inline\b)/g, "<script is:inline");

  // Vite's dev dependency scan reads `<script src="assets/x.js">` as an import of a package
  // named "assets/x.js" and logs "dependencies are imported but could not be resolved".
  // Page-relative script paths are rewritten to root-absolute ones (served from public/).
  out = out.replace(/(<script\b[^>]*\bsrc=")(?:\.\.\/)*(assets\/)/g, "$1/$2");

  // Rewrite bare root-relative asset references (href="/x" / src="/x") to keep a
  // leading slash so they resolve under build.format:'file'. The mockup uses
  // page-relative paths (assets/... and ../assets/...) which already resolve, so
  // this is a defensive no-op here but keeps the importer general.
  out = out.replace(/(\b(?:href|src)=")\/(?!\/)/g, "$1/");

  return out;
}

/**
 * Map a mockup HTML file to its Astro page path.
 *
 * The mockup was authored as a plain static site where each folder has an
 * index.html (e.g. produk/index.html) and pages link to it as "produk/index.html"
 * / "index.html" / "../index.html". Astro's build.format:'file' collapses
 * src/pages/produk/index.astro to /produk.html, which would break every one of
 * those authored links. To keep the site byte-for-byte faithful (no link
 * rewriting), a folder index is emitted at its authored URL /<folder>/index.html
 * by nesting it as src/pages/<folder>/index/index.astro. The root index.html and
 * all leaf pages keep their natural one-to-one mapping.
 */
function toAstroPath(relativePath) {
  if (relativePath === "index.html") {
    return path.join(pagesRoot, "index.astro");
  }

  const dir = path.dirname(relativePath);
  const base = path.basename(relativePath);

  if (base === "index.html" && dir !== ".") {
    // produk/index.html -> src/pages/produk/index/index.astro -> /produk/index.html
    return path.join(pagesRoot, dir, "index", "index.astro");
  }

  // produk/ac.html -> src/pages/produk/ac.astro -> /produk/ac.html
  return path.join(pagesRoot, relativePath.replace(/\.html$/, ".astro"));
}

for (const sourcePath of walkHtmlFiles(mockupRoot)) {
  const relativePath = path.relative(mockupRoot, sourcePath);
  const astroPath = toAstroPath(relativePath);

  const html = expandProductMarkers(readFileSync(sourcePath, "utf8"), products, pasang);
  pageOut.set(astroPath, preserveScripts(html));
}

// One detail page per published product: produk/<id>.html (the id is the content file name).
for (const { id, html } of renderDetailPages(products, pasang)) {
  pageOut.set(path.join(pagesRoot, "produk", `${id}.astro`), preserveScripts(html));
}

// The home hero lists a few products by hand (data-hero-page="<page slug>"). Stop with a clear message
// when one of those product pages no longer exists (product renamed, deleted or unpublished).
{
  const homeHtml = readFileSync(path.join(mockupRoot, "index.html"), "utf8");
  const missing = [...homeHtml.matchAll(/data-hero-page="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((slug) => !pageOut.has(path.join(pagesRoot, "produk", `${slug}.astro`)));
  if (missing.length) {
    throw new Error(`Hero di mockup/toko-23/index.html menunjuk ke produk yang tidak ada: ${missing.join(", ")}. Perbarui atau hapus kartunya.`);
  }
}

// Write the pages that changed, then delete pages that are gone (removed or renamed products) and empty folders.
for (const [file, content] of pageOut) writeIfChanged(file, content);
(function prune(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { prune(p); if (!readdirSync(p).length) rmdirSync(p); }
    else if (!pageOut.has(p)) rmSync(p, { force: true });
  }
})(pagesRoot);

// Copy EVERY non-.html file/dir into public/, preserving relative paths,
// except design artifacts (screenshots/, .thumbnail).
function copyAssets(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const sourcePath = path.join(dir, entry.name);
    const relativePath = path.relative(mockupRoot, sourcePath);
    if (SKIP_ENTRIES.has(entry.name) || relativePath === PARTIALS_DIR) {
      continue;
    }
    const targetPath = path.join(publicRoot, relativePath);

    if (entry.isDirectory()) {
      copyAssets(sourcePath);
      continue;
    }

    if (entry.isFile() && !entry.name.endsWith(".html")) {
      writeIfChanged(targetPath, readFileSync(sourcePath));
    }
  }
}

copyAssets(mockupRoot);

// assets/partials.js (shared header, footer, menus, search, tracking) is built from the parts in
// assets/partials/, in file-name order, inside one function so they share variables.
const PARTIALS_HEAD = [
  "// Shared header / footer / sticky WA for 23 Electronic. GENERATED from mockup/toko-23/assets/partials/*.js",
  "// Each page sets: window.__page = { active: 'home'|'produk'|'jasa'|'tentang'|'kontak'|'faq'|'review', basePath: '' or '../' }",
  "",
  "(function () {",
].join("\n");
{
  const dir = path.join(mockupRoot, PARTIALS_DIR);
  const parts = readdirSync(dir).filter((f) => f.endsWith(".js")).sort().map((f) => readFileSync(path.join(dir, f), "utf8").replace(/\r/g, "").trimEnd());
  writeIfChanged(path.join(publicRoot, "assets", "partials.js"), `${PARTIALS_HEAD}\n${parts.join("\n\n")}\n})();\n`);
}

// Header search reads this file (generated, not in mockup/).
writeIfChanged(path.join(publicRoot, "assets", "search-index.json"), JSON.stringify(buildSearchIndex(products)));
// "Pencarian populer" chips: real visitor searches (empty until enough visitors searched; the site then shows the categories).
writeIfChanged(path.join(publicRoot, "assets", "search-popular.json"), JSON.stringify(readPopularSearches(path.join(repoRoot, "content", "analytics", "events.jsonl"))));
