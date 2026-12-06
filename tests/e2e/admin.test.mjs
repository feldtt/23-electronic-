// The Seller Center (dist/admin/) in a headless browser, talking to a test admin server with a temp catalogue.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { browserPath, launch, sleep } from "../helpers/browser.mjs";
import { TEST_PASSWORD, TEST_USER, repoRoot, startAdmin } from "../helpers/admin-server.mjs";
import { serveDir } from "../helpers/static-server.mjs";

const dist = path.join(repoRoot, "dist");
const skip = !existsSync(path.join(dist, "admin", "index.html")) ? "dist/ missing: run npm run build" : !browserPath() ? "no Edge/Chrome found (set BROWSER)" : false;

let site, srv, page;
before(async () => {
  if (skip) return;
  site = await serveDir(dist);
  srv = await startAdmin();
  page = await launch();
  await page.reroutePort(8082, srv.port);
  await page.size(1280);
});
after(async () => { await page?.close(); await srv?.stop(); await site?.close(); });

const visible = (id) => page.eval(`!document.getElementById(${JSON.stringify(id)}).hidden`);
const submitLogin = (user, pass) => page.eval(`(() => {
  document.getElementById('lgUser').value = ${JSON.stringify(user)};
  document.getElementById('lgPass').value = ${JSON.stringify(pass)};
  document.getElementById('loginForm').requestSubmit();
})()`);

test("login screen; typed code is never run; wrong password is refused", { skip }, async () => {
  await page.goto(`${site.url}/admin/index.html`, 1200);
  assert.ok(await visible("login"), "login screen shown");
  await page.eval("window.__pwned = false");
  await submitLogin('<img src=x onerror="window.__pwned=true">', '"><script>window.__pwned=true</script>');
  await page.waitFor("!document.getElementById('lgErr').hidden");
  assert.equal(await page.eval("window.__pwned"), false);
  assert.equal(await page.eval("document.querySelectorAll('#login img[src=x], #login [onerror], #login script').length"), 0);
  assert.ok(await visible("login"), "still on the login screen");
  assert.equal(await page.eval("document.cookie.includes('t23_admin')"), false);
});

test("right login opens the dashboard; the session cookie is hidden from page scripts", { skip }, async () => {
  await submitLogin(TEST_USER, TEST_PASSWORD);
  await page.waitFor("document.getElementById('login').hidden", 8000);
  await page.waitFor("!document.getElementById('logoutBtn').hidden");
  assert.equal(await page.eval("document.cookie.includes('t23_admin')"), false, "HttpOnly");
  await page.waitFor("document.querySelector('#view .card') || null", 8000);
  assert.deepEqual(page.errors, []);
});

test("tracker data from the network is shown as text on the dashboard, never as HTML", { skip }, async () => {
  const evil = '<img src=x onerror="window.__pwned=true"><b id=inj>x</b>';
  for (const type of ["pageview", "click_whatsapp"]) {
    await srv.request("POST", "/api/track", { admin: false, headers: { "User-Agent": "Mozilla/5.0" }, body: { type, path: `/${evil}`, ref: evil, label: evil, product: evil, vid: "e2e" } });
  }
  await page.eval("window.__pwned = false; location.hash = '#/produk'");
  await sleep(300);
  await page.eval("location.hash = '#/dashboard'");
  await page.waitFor("document.querySelector('#view .rank') || null", 8000);
  assert.ok(await page.eval("document.getElementById('view').textContent.includes('<b id=inj>')"), "shown as text");
  assert.equal(await page.eval("document.querySelectorAll('#inj, #view img[src=x]').length"), 0);
  assert.equal(await page.eval("window.__pwned"), false);
});

test("every admin page renders without script errors", { skip }, async () => {
  for (const [hash, sel] of [["#/produk", "#tbl tbody tr"], ["#/kategori", "#view .card"], ["#/seri", "#view .card"], ["#/dashboard", "#view .card"]]) {
    await page.eval(`location.hash = ${JSON.stringify(hash)}`);
    await page.waitFor(`document.querySelector(${JSON.stringify(sel)}) || null`, 8000);
    assert.deepEqual(page.errors, [], hash);
  }
});

test("products table lists the whole catalogue and the editor opens", { skip }, async () => {
  await page.eval("location.hash = '#/produk'");
  await page.waitFor("document.querySelector('#tbl tbody tr') || null", 8000);
  const total = (await srv.request("GET", "/api/products", { cookie: await srv.login() })).body.length;
  assert.equal(await page.eval("document.getElementById('navCount').textContent"), String(total));
  await page.eval("document.querySelector('#tbl tbody tr .ed').click()");
  await page.waitFor("document.querySelector('.drawer.on #f_title') || null");
  const title = await page.eval("document.getElementById('f_title').value");
  assert.ok(title.length > 0);
  assert.deepEqual(page.errors, []);
});

test("sign out returns to the login screen", { skip }, async () => {
  await page.eval("document.querySelector('.drawer.on #dx, .drawer.on .drawer-h button')?.click()");
  await sleep(200);
  await page.eval("document.getElementById('logoutBtn').click()");
  await page.waitFor("!document.getElementById('login').hidden", 8000);
  assert.deepEqual(page.errors, []);
});
