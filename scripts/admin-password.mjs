// Set or change the admin login: npm run admin:password
// Saves a scrypt hash in .admin/auth.json (gitignored). Changing it logs out every open session.
import readline from "node:readline";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MIN_PASSWORD, setPassword } from "./admin-auth.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Asks a question; with hidden=true the typed characters are not echoed.
function ask(question, hidden = false) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = (s) => { if (s.includes(question)) process.stdout.write(question); };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
  });
}

try {
  const user = (await ask("Username admin [admin]: ")).trim() || "admin";
  const p1 = await ask(`Password baru (min. ${MIN_PASSWORD} karakter): `, true);
  const p2 = await ask("Ulangi password: ", true);
  if (p1 !== p2) throw new Error("Password tidak sama.");
  await setPassword(root, user, p1);
  console.log(`Tersimpan. Login dengan username "${user.toLowerCase()}". Sesi yang sedang terbuka otomatis keluar.`);
} catch (e) {
  console.error("Gagal:", e.message);
  process.exitCode = 1;
}
