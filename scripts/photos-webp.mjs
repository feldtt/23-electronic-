// npm run photos:webp: converts every PNG/JPG in mockup/toko-23/assets/uploads to WebP and points
// product files and pages at the new name. The original goes to tools/foto-asli/ as a backup.
// Safe to run again (e.g. after photos were added without WebP support). --dry lists what would change.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { toWebp } from "./webp.mjs";

const root = process.env.T23_SITE_ROOT ? path.resolve(process.env.T23_SITE_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dry = process.argv.includes("--dry");
const uploads = path.join(root, "mockup", "toko-23", "assets", "uploads");
const publicUploads = path.join(root, "public", "assets", "uploads");
const backup = path.join(root, "tools", "foto-asli");

const renames = new Map(); // old file name -> new file name
let before = 0, after = 0;
for (const f of readdirSync(uploads).filter((x) => /\.(png|jpe?g)$/i.test(x))) {
  const base = f.replace(/\.[^.]+$/, "");
  let webp = `${base}.webp`, n = 2;
  while (existsSync(path.join(uploads, webp))) webp = `${base}-${n++}.webp`;
  const src = path.join(uploads, f);
  const buf = await toWebp(src);
  if (!buf) { console.error("sharp is not installed: run npm install"); process.exit(1); }
  before += statSync(src).size;
  after += buf.length;
  renames.set(f, webp);
  if (dry) continue;
  writeFileSync(path.join(uploads, webp), buf);
  if (existsSync(publicUploads)) writeFileSync(path.join(publicUploads, webp), buf);
  mkdirSync(backup, { recursive: true });
  if (!existsSync(path.join(backup, f))) renameSync(src, path.join(backup, f)); else rmSync(src);
  rmSync(path.join(publicUploads, f), { force: true });
}

// Point every reference ("/assets/uploads/x.png", "../assets/uploads/x.png") at the WebP file.
const textFiles = [];
const walk = (d, exts) => {
  if (!existsSync(d)) return;
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!["uploads", "screenshots", "analytics"].includes(e.name)) walk(p, exts); }
    else if (exts.test(e.name)) textFiles.push(p);
  }
};
walk(path.join(root, "content"), /\.(json|ya?ml)$/);
walk(path.join(root, "mockup", "toko-23"), /\.(html|css|js)$/);
walk(path.join(root, "public", "admin"), /\.(html|css|js|ya?ml)$/);
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
let changedFiles = 0;
if (renames.size) {
  const re = new RegExp(`(uploads/)(${[...renames.keys()].map(escRe).join("|")})(?![\\w.-])`, "g");
  for (const file of textFiles) {
    const text = readFileSync(file, "utf8");
    const next = text.replace(re, (_, pre, name) => pre + renames.get(name));
    if (next === text) continue;
    changedFiles++;
    if (!dry) writeFileSync(file, next);
  }
}
const kb = (n) => `${Math.round(n / 1024).toLocaleString("id-ID")} KB`;
console.log(`${dry ? "[dry] " : ""}${renames.size} photos to WebP: ${kb(before)} -> ${kb(after)}; ${changedFiles} files updated${renames.size && !dry ? "; originals in tools/foto-asli/" : ""}`);
