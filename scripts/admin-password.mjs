// Set or change the admin login: npm run admin:password
// Saves a scrypt hash in .admin/auth.json (gitignored). Changing it logs out every open session.
import readline from "node:readline";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MIN_PASSWORD, setPassword } from "./admin-auth.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// One readline for every question (several in a row lose typed input on Windows).
// While `muted` is on, what is typed is not echoed.
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: !!process.stdin.isTTY });
rl.setPrompt("");
let muted = false;
rl._writeToOutput = (s) => { if (!muted) rl.output.write(s); };
const lines = [];
let waiting = null;
rl.on("line", (l) => { if (waiting) { const w = waiting; waiting = null; w(l); } else lines.push(l); });
function ask(question, hidden = false) {
  process.stdout.write(question);
  muted = hidden;
  return new Promise((resolve) => {
    const done = (a) => { if (hidden) process.stdout.write("\n"); muted = false; resolve(a); };
    if (lines.length) done(lines.shift()); else waiting = done;
  });
}
// Drop control characters (stray escape codes, BOM, CR) from what was typed.
const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f-\u009f﻿]/g, "");

try {
  let user = "";
  for (let i = 0; i < 3 && !user; i++) {
    const raw = clean(await ask("Username admin [admin]: ")).trim() || "admin";
    if (/^[A-Za-z0-9._-]{3,64}$/.test(raw)) user = raw.toLowerCase();
    else console.log(`  Username ${JSON.stringify(raw)} tidak bisa dipakai: 3-64 karakter, hanya huruf, angka, titik, _ atau -.`);
  }
  if (!user) throw new Error("Username tidak valid.");
  const p1 = await ask(`Password baru (min. ${MIN_PASSWORD} karakter, tidak tampil saat diketik): `, true);
  const p2 = await ask("Ulangi password: ", true);
  if (p1 !== p2) throw new Error("Password tidak sama. Jalankan lagi.");
  await setPassword(root, user, p1);
  console.log(`Tersimpan. Login dengan username "${user}". Sesi yang sedang terbuka otomatis keluar.`);
} catch (e) {
  console.error("Gagal:", e.message);
  process.exitCode = 1;
} finally {
  rl.close();
}
