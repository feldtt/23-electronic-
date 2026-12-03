// Admin login for scripts/admin-server.mjs. No dependencies.
//
// - One admin account. Its password is stored only as a scrypt hash in .admin/auth.json
//   (gitignored). Set or change it with `npm run admin:password`.
// - Login input is only ever compared as bytes: it is never evaluated, never put in a shell,
//   a file path, a regex or HTML. Anything typed into the login box is just a wrong password.
// - A successful login gets a random session token in an HttpOnly, SameSite=Strict cookie,
//   so page scripts cannot read it. Sessions live in memory: restarting the server, or
//   changing the password, logs everyone out.
// - Failed logins are rate limited (5 per 15 minutes, then locked for 15 minutes).
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

export const MIN_PASSWORD = 10;
const MAX_USER = 64;
const MAX_PASSWORD = 256;
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 64;
const COOKIE = "t23_admin";
const IDLE_MS = 2 * 60 * 60 * 1000; // 2 hours without activity
const ABSOLUTE_MS = 12 * 60 * 60 * 1000; // 12 hours max
const MAX_SESSIONS = 20;
const FAIL_WINDOW_MS = 15 * 60 * 1000;
const FAIL_LIMIT = 5;

const kdf = (password, salt) => new Promise((resolve, reject) => {
  scrypt(password, salt, KEYLEN, SCRYPT, (err, key) => (err ? reject(err) : resolve(key)));
});
const sha256 = (s) => createHash("sha256").update(s).digest();
const normUser = (u) => String(u).trim().toLowerCase();

export function authFile(root) {
  return path.join(root, ".admin", "auth.json");
}

// Writes a new password hash. Used by scripts/admin-password.mjs.
export async function setPassword(root, user, password) {
  const u = normUser(user);
  if (!/^[a-z0-9._-]{3,64}$/.test(u)) throw new Error("Username: 3-64 characters, letters, numbers, . _ - only.");
  if (typeof password !== "string" || password.length < MIN_PASSWORD) throw new Error(`Password must be at least ${MIN_PASSWORD} characters.`);
  if (password.length > MAX_PASSWORD) throw new Error(`Password must be at most ${MAX_PASSWORD} characters.`);
  const salt = randomBytes(16);
  const hash = await kdf(password, salt);
  const file = authFile(root);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ v: 1, user: u, salt: salt.toString("base64"), hash: hash.toString("base64"), created: new Date().toISOString() }, null, 2) + "\n", { mode: 0o600 });
}

export function createAuth(root) {
  const file = authFile(root);
  const sessions = new Map(); // sha256(token) hex -> { user, created, last, stamp }
  let fails = []; // timestamps of failed logins
  let lockedUntil = 0;
  let cache = { mtime: 0, data: null };

  function readAuth() {
    if (!existsSync(file)) return null;
    const mtime = statSync(file).mtimeMs;
    if (mtime !== cache.mtime) {
      try {
        const d = JSON.parse(readFileSync(file, "utf8"));
        cache = { mtime, data: d && d.user && d.salt && d.hash ? d : null };
      } catch { cache = { mtime, data: null }; }
    }
    return cache.data;
  }
  // A session is tied to the password it was created under; a new password ends it.
  const stampOf = (a) => (a ? a.hash.slice(0, 16) : "");

  function readCookie(req) {
    const raw = String(req.headers.cookie || "");
    for (const part of raw.split(";")) {
      const i = part.indexOf("=");
      if (i > 0 && part.slice(0, i).trim() === COOKIE) return part.slice(i + 1).trim();
    }
    return "";
  }
  const cookie = (value, maxAge) => `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${maxAge}`;

  function prune(now) {
    for (const [k, s] of sessions) if (now - s.last > IDLE_MS || now - s.created > ABSOLUTE_MS) sessions.delete(k);
    while (sessions.size > MAX_SESSIONS) sessions.delete(sessions.keys().next().value);
  }

  // Returns { user } for a valid session, else null. Refreshes the idle timer.
  function session(req) {
    const token = readCookie(req);
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const now = Date.now();
    prune(now);
    const s = sessions.get(sha256(token).toString("hex"));
    if (!s || s.stamp !== stampOf(readAuth())) return null;
    s.last = now;
    return { user: s.user };
  }

  // Body already parsed and size-limited by the caller.
  async function login(body, res) {
    const now = Date.now();
    if (now < lockedUntil) return { code: 429, body: { error: "Too many failed attempts. Try again later.", retryAfter: Math.ceil((lockedUntil - now) / 1000) } };
    const a = readAuth();
    if (!a) return { code: 503, body: { error: "No admin password yet. In the project folder run: npm run admin:password", setup: true } };

    const user = body && typeof body.username === "string" ? body.username : "";
    const pass = body && typeof body.password === "string" ? body.password : "";
    const okShape = user.length > 0 && user.length <= MAX_USER && pass.length > 0 && pass.length <= MAX_PASSWORD;

    // Always run the hash so a wrong username takes as long as a wrong password.
    const key = await kdf(okShape ? pass : "x", Buffer.from(a.salt, "base64"));
    const want = Buffer.from(a.hash, "base64");
    const passOk = key.length === want.length && timingSafeEqual(key, want);
    const userOk = timingSafeEqual(sha256(normUser(user)), sha256(a.user));

    if (!(okShape && passOk && userOk)) {
      fails = fails.filter((t) => now - t < FAIL_WINDOW_MS);
      fails.push(now);
      if (fails.length >= FAIL_LIMIT) { lockedUntil = now + FAIL_WINDOW_MS; fails = []; }
      await new Promise((r) => setTimeout(r, 400));
      return { code: 401, body: { error: "Wrong username or password." } };
    }

    fails = [];
    const token = randomBytes(32).toString("base64url");
    prune(now);
    sessions.set(sha256(token).toString("hex"), { user: a.user, created: now, last: now, stamp: stampOf(a) });
    res.setHeader("Set-Cookie", cookie(token, Math.floor(ABSOLUTE_MS / 1000)));
    return { code: 200, body: { ok: true, user: a.user } };
  }

  function logout(req, res) {
    const token = readCookie(req);
    if (token) sessions.delete(sha256(token).toString("hex"));
    res.setHeader("Set-Cookie", cookie("", 0));
  }

  return { session, login, logout, hasPassword: () => !!readAuth() };
}
