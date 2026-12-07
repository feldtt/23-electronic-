// scripts/photos-webp.mjs on a temp copy: PNG -> WebP, references rewritten, original kept in tools/foto-asli/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("photos:webp converts uploads and points products and pages at the WebP file", () => {
  const root = mkdtempSync(path.join(tmpdir(), "t23-webp-"));
  try {
    const up = path.join(root, "mockup", "toko-23", "assets", "uploads");
    const pub = path.join(root, "public", "assets", "uploads");
    mkdirSync(up, { recursive: true });
    mkdirSync(pub, { recursive: true });
    mkdirSync(path.join(root, "content", "products"), { recursive: true });
    writeFileSync(path.join(up, "a.png"), PNG);
    writeFileSync(path.join(pub, "a.png"), PNG);
    writeFileSync(path.join(up, "a.png.bak.png"), PNG); // name that contains another name
    writeFileSync(path.join(root, "content", "products", "x.json"), JSON.stringify({ photo: "/assets/uploads/a.png", photos: ["/assets/uploads/a.png"] }));
    writeFileSync(path.join(root, "mockup", "toko-23", "index.html"), '<img src="/assets/uploads/a.png"><img src="assets/uploads/a.png.bak.png"><a href="/assets/uploads/a.pngx">');
    execFileSync(process.execPath, [path.join(repo, "scripts", "photos-webp.mjs")], { env: { ...process.env, T23_SITE_ROOT: root }, stdio: "pipe" });
    assert.equal(readFileSync(path.join(up, "a.webp")).subarray(8, 12).toString("latin1"), "WEBP");
    assert.ok(existsSync(path.join(pub, "a.webp")) && !existsSync(path.join(pub, "a.png")), "public copy replaced");
    assert.ok(!existsSync(path.join(up, "a.png")) && existsSync(path.join(root, "tools", "foto-asli", "a.png")), "original moved to tools/foto-asli");
    assert.deepEqual(JSON.parse(readFileSync(path.join(root, "content", "products", "x.json"), "utf8")), { photo: "/assets/uploads/a.webp", photos: ["/assets/uploads/a.webp"] });
    assert.equal(readFileSync(path.join(root, "mockup", "toko-23", "index.html"), "utf8"), '<img src="/assets/uploads/a.webp"><img src="assets/uploads/a.png.bak.webp"><a href="/assets/uploads/a.pngx">');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
