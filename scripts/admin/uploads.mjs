// Product photo uploads: saved to both the mockup and public/ uploads folders, as WebP.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { toWebp } from "../webp.mjs";
import { fail } from "./http.mjs";
import { uploadDirs } from "./paths.mjs";
import { slugify } from "./products.mjs";

export const MAX_UPLOAD = 8 * 1024 * 1024;
// The file must really be the image type its name says (checked from its first bytes),
// so a renamed HTML or script file is refused.
const SIGNATURES = {
  ".jpg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  ".png": (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  ".webp": (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
};
SIGNATURES[".jpeg"] = SIGNATURES[".jpg"];

// name: the original file name; body: the file bytes. Returns the public path.
// JPG/PNG are converted to WebP (much smaller); without sharp the original is kept.
export async function saveUpload(name, body) {
  const orig = path.basename(String(name || "foto.jpg"));
  let ext = path.extname(orig).toLowerCase();
  if (!SIGNATURES[ext]) throw fail(400, "Format must be JPG, PNG, or WebP");
  if (!body.length) throw fail(400, "File is empty");
  if (!SIGNATURES[ext](body)) throw fail(400, "File content is not a JPG, PNG, or WebP image");
  if (ext !== ".webp") {
    const webp = await toWebp(body).catch(() => { throw fail(400, "The image could not be read"); });
    if (webp) { body = webp; ext = ".webp"; }
  }
  const base = slugify(orig.slice(0, orig.length - path.extname(orig).length)) || "foto";
  let file = `${base}${ext}`, n = 2;
  while (uploadDirs.some((d) => existsSync(path.join(d, file)))) file = `${base}-${n++}${ext}`;
  for (const d of uploadDirs) { mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, file), body); }
  return `/assets/uploads/${file}`;
}
