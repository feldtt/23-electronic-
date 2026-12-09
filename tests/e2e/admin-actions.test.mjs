// Seller Center buttons, clicked in a headless browser against a test admin server (temp catalogue and site copy):
// add / edit / delete a product, photo upload, inline cost, pricing rule, bulk actions, CSV import, series editor, Publish to website.
// Each step checks the result through the API, and that no error toast or script error appeared.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { browserPath, launch, sleep } from "../helpers/browser.mjs";
import { TEST_PASSWORD, TEST_USER, repoRoot, startAdmin } from "../helpers/admin-server.mjs";
import { serveDir } from "../helpers/static-server.mjs";

const dist = path.join(repoRoot, "dist");
const skip = !existsSync(path.join(dist, "admin", "index.html")) ? "dist/ missing: run npm run build" : !browserPath() ? "no Edge/Chrome found (set BROWSER)" : false;

// 1x1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

let site, srv, page, cookie, files;
before(async () => {
  if (skip) return;
  files = mkdtempSync(path.join(tmpdir(), "t23-files-"));
  writeFileSync(path.join(files, "Foto Test.png"), PNG);
  writeFileSync(path.join(files, "import.csv"), "name,model,category,sub-category,price\r\nTest Import A,TIA-1,AC,Inverter,2500000\r\nTest Import B,TIB-1,AC,Inverter,\r\n");
  site = await serveDir(dist);
  srv = await startAdmin({ withSite: true });
  cookie = await srv.login();
  page = await launch();
  await page.reroutePort(8082, srv.port);
  await page.size(1400, 1000);
  await page.goto(`${site.url}/admin/index.html`, 1000);
  await page.eval(`(() => {
    document.getElementById('lgUser').value = ${JSON.stringify(TEST_USER)};
    document.getElementById('lgPass').value = ${JSON.stringify(TEST_PASSWORD)};
    document.getElementById('loginForm').requestSubmit();
  })()`);
  await page.waitFor("document.getElementById('login').hidden && !document.getElementById('logoutBtn').hidden", 10000);
  // Record every toast message, so a step can check that no error toast appeared.
  await page.eval(`window.__toasts = []; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.classList && window.__toasts.push({ err: n.classList.contains('err'), text: n.textContent })))).observe(document.getElementById('toasts'), { childList: true })`);
});
after(async () => {
  await page?.close(); await srv?.stop(); await site?.close();
  if (files) rmSync(files, { recursive: true, force: true });
});

const api = async (route) => (await srv.request("GET", route, { cookie })).body;
const product = async (id) => (await api("/api/products")).find((p) => p.id === id);
const byTitle = async (title) => (await api("/api/products")).find((p) => p.title === title);
// Waits until fn() (an API check) returns something truthy.
async function until(fn, what, timeout = 8000) {
  const end = Date.now() + timeout;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`Timed out: ${what}`);
    await sleep(150);
  }
}
async function noErrors(step) {
  const errToasts = await page.eval("window.__toasts.filter((t) => t.err).map((t) => t.text)");
  assert.deepEqual(errToasts, [], `${step}: error toast`);
  assert.deepEqual(page.errors, [], `${step}: script error`);
}
const toastSeen = (text) => page.waitFor(`window.__toasts.some((t) => t.text.includes(${JSON.stringify(text)}))`, 30000);
async function productsPage(search) {
  await page.eval("location.hash = '#/dashboard'");
  await sleep(200);
  await page.eval("location.hash = '#/produk'");
  await page.waitFor("document.querySelector('#tbl tbody tr') || null", 8000);
  await page.eval(`(() => { const q = document.getElementById('q'); q.value = ${JSON.stringify(search)}; q.dispatchEvent(new Event('input')); })()`);
  await sleep(200);
}
const row = (id) => `#tbl tr[data-id=${JSON.stringify(id)}]`;

test("add a product with a photo from the editor", { skip }, async () => {
  await productsPage("");
  await page.eval("document.getElementById('addBtn').click()");
  await page.waitFor("document.querySelector('.drawer.on #f_title') || null");
  await page.eval(`(() => {
    document.getElementById('f_title').value = 'Test Editor AC';
    document.getElementById('f_model').value = 'TE-1';
    document.getElementById('f_desc').value = 'Baris 1\\nBaris 2';
    document.getElementById('f_cost').value = '900.000';
    document.getElementById('f_disc').value = '250.000';
    document.getElementById('f_cost').dispatchEvent(new Event('input'));
    document.getElementById('f_specs').value = 'Daya: 400 Watt';
  })()`);
  await page.setFiles("#file", [path.join(files, "Foto Test.png")]);
  await page.waitFor("/photo added/.test(document.getElementById('drop').textContent)", 8000);
  await page.eval("document.getElementById('pf').requestSubmit()");
  const p = await until(() => byTitle("Test Editor AC"), "product created");
  assert.equal(p.cost, 900000);
  assert.equal(p.price, 1500000, "price = cost + 600.000");
  assert.equal(p.discount, 250000);
  assert.equal(p.description, "Baris 1\nBaris 2");
  assert.deepEqual(p.specs, [{ label: "Daya", value: "400 Watt" }]);
  assert.equal(p.photos[0], "/assets/uploads/foto-test.webp");
  assert.ok(existsSync(path.join(srv.root, "mockup", "toko-23", "assets", "uploads", "foto-test.webp")));
  await noErrors("add product");
});

test("edit a product in the editor", { skip }, async () => {
  const { id } = await byTitle("Test Editor AC");
  await productsPage("Test Editor");
  await page.eval(`document.querySelector(${JSON.stringify(`${row(id)} .ed`)}).click()`);
  await page.waitFor("document.querySelector('.drawer.on #f_title') || null");
  assert.equal(await page.eval("document.getElementById('f_cost').value"), "900,000", "cost shown with commas");
  // typing formats the cost with commas as you go
  assert.equal(await page.eval("(() => { const x = document.getElementById('f_cost'); x.value = '1234567'; x.dispatchEvent(new Event('input')); const v = x.value; x.value = '900,000'; x.dispatchEvent(new Event('input')); return v; })()"), "1,234,567");
  await page.eval("document.getElementById('f_title').value = 'Test Editor AC v2'; document.getElementById('pf').requestSubmit()");
  await until(async () => (await product(id))?.title === "Test Editor AC v2", "title saved");
  assert.equal((await product(id)).price, 1500000, "other fields kept");
  await noErrors("edit product");
});

test("change the cost in the table; the price follows and the row shows it", { skip }, async () => {
  const { id } = await byTitle("Test Editor AC v2");
  await productsPage("Test Editor");
  await page.eval(`(() => { const pr = document.querySelector(${JSON.stringify(`${row(id)} .pr`)}); pr.value = '2,750,000'; pr.dispatchEvent(new Event('change')); })()`);
  await until(async () => (await product(id)).price === 3350000, "price = new cost + 600.000");
  await page.waitFor(`document.querySelector(${JSON.stringify(`${row(id)} .pr`)}).value === '2,750,000' || null`);
  await page.waitFor(`/Sells Rp 3\\.100\\.000/.test(document.querySelector(${JSON.stringify(`${row(id)} .psub`)}).textContent) || null`);
  await noErrors("inline cost");
});

test("change the stock in the table without opening the editor: type it, − / +, empty = not tracked", { skip }, async () => {
  const { id } = await byTitle("Test Editor AC v2");
  await productsPage("Test Editor");
  const sel = (s) => JSON.stringify(`${row(id)} ${s}`);
  const note = () => page.eval(`document.querySelector(${sel(".ssub")}).textContent`);
  await page.eval(`(() => { const s = document.querySelector(${sel(".st")}); s.value = '5'; s.dispatchEvent(new Event('change')); })()`);
  await until(async () => (await product(id)).stock === 5, "stock typed");
  await page.waitFor(`document.querySelector(${sel(".ssub")}).textContent === 'In stock' || null`);
  await page.eval(`document.querySelector(${sel('.stb[data-d="-1"]')}).click()`);
  await until(async () => (await product(id)).stock === 4, "minus one");
  await page.waitFor(`document.querySelector(${sel(".st")}).value === '4' || null`);
  await page.eval(`document.querySelector(${sel('.stb[data-d="1"]')}).click()`);
  await until(async () => (await product(id)).stock === 5, "plus one");
  await page.eval(`(() => { const s = document.querySelector(${sel(".st")}); s.value = '0'; s.dispatchEvent(new Event('change')); })()`);
  await until(async () => (await product(id)).stock === 0, "out of stock");
  await page.waitFor(`document.querySelector(${sel(".ssub")}).textContent === 'Out of stock' || null`);
  // Minus never goes below 0.
  await page.eval(`document.querySelector(${sel('.stb[data-d="-1"]')}).click()`);
  assert.equal((await product(id)).stock, 0);
  await page.eval(`(() => { const s = document.querySelector(${sel(".st")}); s.value = ''; s.dispatchEvent(new Event('change')); })()`);
  await until(async () => (await product(id)).stock === null, "not tracked");
  assert.equal(await note(), "Not tracked");
  assert.equal((await product(id)).price, 3350000, "other fields kept");
  await noErrors("inline stock");
});

test("'Cek gudang dulu': switch in the table (no editor needed), in the editor, and bulk on/off", { skip }, async () => {
  const { id } = await byTitle("Test Editor AC v2");
  await productsPage("Test Editor");
  const sel = (s) => JSON.stringify(`${row(id)} ${s}`);
  const ck = () => page.eval(`document.querySelector(${sel(".ck")}).checked`);
  // Table switch: saves right away, no editor.
  assert.equal(await ck(), false);
  await page.eval(`(() => { const c = document.querySelector(${sel(".ck")}); c.checked = true; c.dispatchEvent(new Event('change')); })()`);
  await until(async () => (await product(id)).check_first === true, "switched on in the table");
  await page.eval(`(() => { const c = document.querySelector(${sel(".ck")}); c.checked = false; c.dispatchEvent(new Event('change')); })()`);
  await until(async () => (await product(id)).check_first === false, "switched off in the table");
  assert.equal(await page.eval("!!document.querySelector('.drawer.on')"), false, "the editor never opened");
  await page.eval(`document.querySelector(${sel(".ed")}).click()`);
  await page.waitFor("document.querySelector('.drawer.on #f_check') || null");
  assert.equal(await page.eval("document.getElementById('f_check').checked"), false);
  await page.eval("document.getElementById('f_check').checked = true; document.getElementById('pf').requestSubmit()");
  await until(async () => (await product(id)).check_first === true, "saved from the editor");
  await productsPage("Test Editor");
  await page.waitFor(`document.querySelector(${sel(".ck")}).checked || null`);
  // Bulk: select the row, "Ready to order" clears it, "Cek gudang" sets it.
  await page.eval(`(() => { const c = document.querySelector(${sel(".pick")}); c.checked = true; c.dispatchEvent(new Event('change')); })()`);
  await page.eval(`document.querySelector('#bulk button[data-a="ready"]').click()`);
  await until(async () => (await product(id)).check_first === false, "bulk ready");
  await page.waitFor(`!document.querySelector(${sel(".ck")}).checked || null`);
  await page.eval(`(() => { const c = document.querySelector(${sel(".pick")}); if (!c.checked) { c.checked = true; c.dispatchEvent(new Event('change')); } })()`);
  await page.eval(`document.querySelector('#bulk button[data-a="checkFirst"]').click()`);
  await until(async () => (await product(id)).check_first === true, "bulk cek gudang");
  await page.eval(`document.querySelector('#bulk button[data-a="ready"]').click()`);
  await until(async () => (await product(id)).check_first === false, "back to ready");
  await page.eval(`document.querySelector('#bulk button[data-a="clear"]')?.click()`);
  await noErrors("cek gudang");
});

test("editor refuses a discount over Rp 300.000", { skip }, async () => {
  const { id } = await byTitle("Test Editor AC v2");
  await productsPage("Test Editor");
  await page.eval(`document.querySelector(${JSON.stringify(`${row(id)} .ed`)}).click()`);
  await page.waitFor("document.querySelector('.drawer.on #f_disc') || null");
  await page.eval("const x = document.getElementById('f_disc'); x.value = '350.000'; x.dispatchEvent(new Event('input'))");
  assert.ok(await page.eval("document.getElementById('psum').classList.contains('bad')"), "summary warns");
  await page.eval("document.getElementById('pf').requestSubmit()");
  await page.waitFor("window.__toasts.some((t) => t.err) || null");
  const errs = await page.eval("window.__toasts.filter((t) => t.err).map((t) => t.text)");
  assert.ok(errs.some((t) => t.includes("at most Rp 300.000")), `error toast: ${errs}`);
  await page.eval("window.__toasts = window.__toasts.filter((t) => !t.err)"); // expected error, not a failure of later steps
  assert.equal((await product(id)).discount, 250000, "not saved");
  await page.eval("document.getElementById('cancel').click()");
  await noErrors("discount limit");
});

test("bulk: hide, show, add a sub-category", { skip }, async () => {
  const { id } = await byTitle("Test Editor AC v2");
  await productsPage("Test Editor");
  await page.eval(`document.querySelector(${JSON.stringify(`${row(id)} .pick`)}).click()`);
  await page.waitFor("!document.getElementById('bulk').hidden");
  await page.eval("document.querySelector('#bulk button[data-a=hide]').click()");
  await until(async () => (await product(id)).published === false, "hidden");
  await page.eval("document.querySelector('#bulk button[data-a=publish]').click()");
  await until(async () => (await product(id)).published === true, "shown");
  await page.eval("(() => { const s = document.getElementById('bk_add'); s.value = 'Inverter'; s.dispatchEvent(new Event('change')); })()");
  await until(async () => (await product(id)).group.includes("Inverter"), "sub-category added");
  await page.eval("document.querySelector('#bulk button[data-a=clear]').click()");
  await noErrors("bulk");
});

test("import products from a CSV file", { skip }, async () => {
  await productsPage("");
  await page.eval("document.getElementById('impBtn').click()");
  await page.waitFor("document.querySelector('.drawer.on #imp_file') || null");
  await page.setFiles("#imp_file", [path.join(files, "import.csv")]);
  await page.waitFor("!document.getElementById('imp_go').disabled", 10000);
  assert.match(await page.eval("document.getElementById('imp_prev').textContent"), /2\s*new/);
  await page.eval("document.getElementById('imp_go').click()");
  const a = await until(() => byTitle("Test Import A"), "imported A");
  assert.equal(a.model, "TIA-1");
  assert.equal(a.price, 2500000);
  assert.deepEqual(a.group, ["Inverter"]);
  assert.ok(await byTitle("Test Import B"));
  await noErrors("import");
});

test("group two products into a series", { skip }, async () => {
  const a = await byTitle("Test Import A"), b = await byTitle("Test Import B");
  await page.eval("location.hash = '#/seri'");
  await page.waitFor("document.getElementById('sNew') || null", 8000);
  await page.eval("document.getElementById('sNew').click()");
  await page.waitFor("document.getElementById('sn') || null");
  await page.eval(`(() => {
    document.getElementById('sn').value = 'Test Series';
    const q = document.getElementById('sq'); q.value = 'Test Import'; q.dispatchEvent(new Event('input'));
  })()`);
  for (const [p, label] of [[a, "1 PK"], [b, "2 PK"]]) {
    await page.eval(`(() => {
      const tr = document.querySelector('#sList tr[data-id=${JSON.stringify(p.id)}]');
      tr.querySelector('.sp-on').click();
      const v = tr.querySelector('.sp-var'); v.value = ${JSON.stringify(label)}; v.dispatchEvent(new Event('input'));
    })()`);
  }
  await page.eval("document.getElementById('sSave').click()");
  await until(async () => (await product(a.id)).series === "Test Series" && (await product(b.id)).series === "Test Series", "series saved");
  assert.equal((await product(b.id)).variant, "2 PK");
  await noErrors("series");
});

test("delete a product from the editor (asks twice)", { skip }, async () => {
  const { id } = await byTitle("Test Editor AC v2");
  await productsPage("Test Editor");
  await page.eval(`document.querySelector(${JSON.stringify(`${row(id)} .ed`)}).click()`);
  await page.waitFor("document.querySelector('.drawer.on #del') || null");
  await page.eval("document.getElementById('del').click()");
  await sleep(100);
  assert.ok(await product(id), "first click only asks");
  await page.eval("document.getElementById('del').click()");
  await until(async () => !(await product(id)), "deleted");
  await noErrors("delete");
});

test("Publish to website builds the pages (in the temp copy)", { skip }, async () => {
  await page.eval("document.getElementById('rebuildBtn').click()");
  await toastSeen("Website updated");
  const pages = path.join(srv.root, "src", "pages", "produk");
  assert.ok(existsSync(path.join(pages, "test-series.astro")), "series page built");
  assert.match(readFileSync(path.join(pages, "test-series.astro"), "utf8"), /Test Import A/);
  assert.ok(existsSync(path.join(srv.root, "public", "assets", "search-index.json")));
  await noErrors("publish");
});
