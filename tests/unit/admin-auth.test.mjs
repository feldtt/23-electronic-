// Admin login (scripts/admin-auth.mjs): password hashing, sessions, lockout. Uses a temp folder, never the real .admin/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { authFile, createAuth, setPassword } from "../../scripts/admin-auth.mjs";

const PASSWORD = "correct horse 23";
const fakeRes = () => { const h = {}; return { h, setHeader: (k, v) => { h[k.toLowerCase()] = v; } }; };
const reqWith = (cookie) => ({ headers: { cookie } });
const cookieOf = (res) => String(res.h["set-cookie"]).split(";")[0];

async function setup() {
  const root = mkdtempSync(path.join(tmpdir(), "t23-auth-"));
  await setPassword(root, "Admin", PASSWORD);
  return { root, auth: createAuth(root), done: () => rmSync(root, { recursive: true, force: true }) };
}

test("the password file holds only a salted hash, never the password", async () => {
  const { root, done } = await setup();
  const text = readFileSync(authFile(root), "utf8");
  assert.ok(!text.includes(PASSWORD));
  const a = JSON.parse(text);
  assert.equal(a.user, "admin");
  assert.ok(a.salt && a.hash);
  done();
});

test("setPassword refuses bad usernames and short passwords", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "t23-auth-"));
  await assert.rejects(setPassword(root, "a b", PASSWORD));
  await assert.rejects(setPassword(root, "x", PASSWORD));
  await assert.rejects(setPassword(root, "admin", "short"));
  rmSync(root, { recursive: true, force: true });
});

test("right login gives an HttpOnly SameSite=Strict session cookie that works", async () => {
  const { auth, done } = await setup();
  const res = fakeRes();
  const r = await auth.login({ username: " ADMIN ", password: PASSWORD }, res);
  assert.equal(r.code, 200);
  const sc = String(res.h["set-cookie"]);
  assert.match(sc, /HttpOnly/);
  assert.match(sc, /SameSite=Strict/);
  assert.match(sc, /Path=\/api/);
  assert.deepEqual(auth.session(reqWith(cookieOf(res))), { user: "admin" });
  auth.logout(reqWith(cookieOf(res)), fakeRes());
  assert.equal(auth.session(reqWith(cookieOf(res))), null, "logged out");
  done();
});

test("wrong or odd input is just a failed login", async () => {
  const { auth, done } = await setup();
  for (const body of [
    { username: "admin", password: "wrong password" },
    { username: "nobody", password: PASSWORD },
    { username: "admin' OR '1'='1", password: "' OR '1'='1" },
    { username: { $ne: null }, password: { $ne: null } },
    null,
  ]) { // 5 cases: a 6th failure would hit the lockout
    const res = fakeRes();
    const r = await auth.login(body, res);
    assert.equal(r.code, 401, JSON.stringify(body));
    assert.equal(res.h["set-cookie"], undefined);
  }
  done();
});

test("5 failed logins lock login, even with the right password", async () => {
  const { auth, done } = await setup();
  for (let i = 0; i < 5; i++) await auth.login({ username: "admin", password: `nope ${i}` }, fakeRes());
  const r = await auth.login({ username: "admin", password: PASSWORD }, fakeRes());
  assert.equal(r.code, 429);
  done();
});

test("forged or malformed cookies are not a session", async () => {
  const { auth, done } = await setup();
  for (const c of ["", "t23_admin=", "t23_admin=abc", `t23_admin=${"A".repeat(43)}`, "t23_admin=../../etc/passwd"]) {
    assert.equal(auth.session(reqWith(c)), null, c);
  }
  done();
});

test("changing the password ends existing sessions", async () => {
  const { root, auth, done } = await setup();
  const res = fakeRes();
  await auth.login({ username: "admin", password: PASSWORD }, res);
  assert.ok(auth.session(reqWith(cookieOf(res))));
  await new Promise((r) => setTimeout(r, 20)); // new file mtime
  await setPassword(root, "admin", "another password 1");
  assert.equal(auth.session(reqWith(cookieOf(res))), null);
  done();
});
