// The admin server over HTTP (scripts/admin-server.mjs), against a temp copy of the catalogue.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { startAdmin } from "../helpers/admin-server.mjs";

let srv, cookie;
before(async () => { srv = await startAdmin(); cookie = await srv.login(); });
after(async () => { await srv?.stop(); });

// A real 1x1 PNG (uploads are converted to WebP, so it must be a readable image).
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const productCount = () => readdirSync(path.join(srv.root, "content", "products")).filter((f) => f.endsWith(".json")).length;

test("admin routes refuse requests without the X-Admin header", async () => {
  const r = await srv.request("GET", "/api/products", { admin: false, cookie });
  assert.equal(r.status, 403);
});

test("admin routes refuse a foreign Host (DNS rebinding) or Origin", async () => {
  assert.equal((await srv.request("GET", "/api/products", { cookie, headers: { Host: "evil.example:8082" } })).status, 403);
  assert.equal((await srv.request("GET", "/api/products", { cookie, headers: { Origin: "https://evil.example" } })).status, 403);
  assert.equal((await srv.request("GET", "/api/products", { cookie, headers: { Origin: "http://localhost:4321" } })).status, 200);
});

test("no session, no data", async () => {
  for (const [m, r] of [["GET", "/api/products"], ["GET", "/api/stats"], ["POST", "/api/rebuild"], ["POST", "/api/upload?name=a.png"], ["DELETE", "/api/products/ac-daikin-ftkh25yv14"]]) {
    const res = await srv.request(m, r);
    assert.equal(res.status, 401, `${m} ${r}`);
  }
  assert.ok(existsSync(path.join(srv.root, "content", "products", "ac-daikin-ftkh25yv14.json")));
});

test("a session cookie from a made-up token is refused", async () => {
  const r = await srv.request("GET", "/api/products", { cookie: `t23_admin=${"x".repeat(43)}` });
  assert.equal(r.status, 401);
});

test("logged in: products list matches the files", async () => {
  const r = await srv.request("GET", "/api/products", { cookie });
  assert.equal(r.status, 200);
  assert.equal(r.body.length, productCount());
});

test("create, edit and delete a product; line breaks are stored as \\n", async () => {
  const c = await srv.request("POST", "/api/products", { cookie, body: { category: "ac", title: "Test AC", description: "a\r\r\nb", price: "Rp 1.500.000", stock: "3" } });
  assert.equal(c.status, 201);
  assert.equal(c.body.id, "ac-test-ac");
  assert.equal(c.body.description, "a\nb");
  assert.equal(c.body.price, 1500000);
  assert.equal(c.body.stock, 3);
  const u = await srv.request("PUT", "/api/products/ac-test-ac", { cookie, body: { title: "Test AC 2", group: ["Inverter"] } });
  assert.equal(u.status, 200);
  assert.equal(u.body.title, "Test AC 2");
  assert.equal(u.body.description, "a\nb", "untouched fields kept");
  const d = await srv.request("DELETE", "/api/products/ac-test-ac", { cookie });
  assert.equal(d.status, 200);
  assert.ok(!existsSync(path.join(srv.root, "content", "products", "ac-test-ac.json")));
});

test("pricing: cost + Rp 600.000 = price; discount at most Rp 300.000 and needs a price", async () => {
  const c = await srv.request("POST", "/api/products", { cookie, body: { category: "ac", title: "Price AC", cost: "Rp 4.000.000", price: 1, discount: "250.000" } });
  assert.equal(c.status, 201);
  assert.equal(c.body.cost, 4000000);
  assert.equal(c.body.price, 4600000, "price follows the cost, a typed price is ignored");
  assert.equal(c.body.discount, 250000);
  const id = c.body.id;
  let u = await srv.request("PUT", `/api/products/${id}`, { cookie, body: { cost: 5000000 } });
  assert.equal(u.body.price, 5600000, "changing the cost moves the price");
  assert.equal(u.body.discount, 250000, "discount kept");
  u = await srv.request("PUT", `/api/products/${id}`, { cookie, body: { discount: 300001 } });
  assert.equal(u.status, 400, "more than Rp 300.000 off is refused");
  assert.match(u.body.error, /at most Rp 300\.000 \(profit stays at least Rp 300\.000\)/);
  u = await srv.request("PUT", `/api/products/${id}`, { cookie, body: { discount: 300000 } });
  assert.equal(u.status, 200);
  const noPrice = await srv.request("POST", "/api/products", { cookie, body: { category: "ac", title: "No Price AC", discount: 100000 } });
  assert.equal(noPrice.status, 400, "a discount without a price is refused");
  // Bulk discount: products without a price are skipped, the rest get it; over the limit is refused.
  const b = await srv.request("POST", "/api/products/bulk", { cookie, body: { ids: [id, "ac-aqua-aqa-kcr12fqal3"], action: "discount", value: 200000 } });
  assert.equal(b.status, 200);
  assert.equal(b.body.changed, 1);
  assert.equal(b.body.skipped, 1);
  assert.equal((await srv.request("POST", "/api/products/bulk", { cookie, body: { ids: [id], action: "discount", value: 400000 } })).status, 400);
  const list = (await srv.request("GET", "/api/products", { cookie })).body;
  assert.equal(list.find((p) => p.id === id).discount, 200000);
  await srv.request("DELETE", `/api/products/${id}`, { cookie });
});

test("'Cek gudang dulu' (check_first) is saved, kept on other edits, and set in bulk", async () => {
  const c = await srv.request("POST", "/api/products", { cookie, body: { category: "ac", title: "Check First AC", check_first: true } });
  assert.equal(c.status, 201);
  const id = c.body.id;
  assert.equal(c.body.check_first, true);
  let u = await srv.request("PUT", `/api/products/${id}`, { cookie, body: { stock: 3 } });
  assert.equal(u.body.check_first, true, "kept when another field changes");
  u = await srv.request("PUT", `/api/products/${id}`, { cookie, body: { check_first: false } });
  assert.equal(u.body.check_first, false);
  assert.equal((await srv.request("POST", "/api/products/bulk", { cookie, body: { ids: [id], action: "checkFirst", value: true } })).status, 200);
  assert.equal((await srv.request("GET", "/api/products", { cookie })).body.find((p) => p.id === id).check_first, true);
  assert.equal((await srv.request("POST", "/api/products/bulk", { cookie, body: { ids: [id], action: "checkFirst", value: false } })).status, 200);
  assert.equal((await srv.request("GET", "/api/products", { cookie })).body.find((p) => p.id === id).check_first, false);
  await srv.request("DELETE", `/api/products/${id}`, { cookie });
});

test("product ids cannot reach outside content/products", async () => {
  for (const id of ["..%2F..%2Fpackage", "..%2Fpackage", "%2E%2E%2Fpackage", "%E0%A4%A", "a%00b"]) {
    const r = await srv.request("DELETE", `/api/products/${id}`, { cookie });
    assert.equal(r.status, 404, id);
  }
  assert.ok(existsSync(path.join(srv.root, "content", "taxonomy.json")));
});

test("invalid product data is refused", async () => {
  assert.equal((await srv.request("POST", "/api/products", { cookie, body: { category: "ac", title: "" } })).status, 400);
  assert.equal((await srv.request("POST", "/api/products", { cookie, body: { category: "ac", title: "x", photos: ["javascript:alert(1)"] } })).status, 400);
  assert.equal((await srv.request("POST", "/api/products", { cookie, body: { category: "ac", title: "x", photos: ["/assets/uploads/../../x.png"] } })).status, 400);
  assert.equal((await srv.request("POST", "/api/products", { cookie, body: "{not json" })).status, 400);
});

test("uploads: only real JPG/PNG/WebP images, saved under a clean name as WebP", async () => {
  const fake = await srv.request("POST", "/api/upload?name=evil.png", { cookie, body: "<script>alert(1)</script>", headers: { "Content-Type": "application/octet-stream" } });
  assert.equal(fake.status, 400);
  const html = await srv.request("POST", "/api/upload?name=page.html", { cookie, body: PNG, headers: { "Content-Type": "application/octet-stream" } });
  assert.equal(html.status, 400);
  const ok = await srv.request("POST", `/api/upload?name=${encodeURIComponent("../../My Photo!.PNG")}`, { cookie, body: PNG, headers: { "Content-Type": "application/octet-stream" } });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.path, "/assets/uploads/my-photo.webp");
  for (const d of ["mockup/toko-23/assets/uploads", "public/assets/uploads"]) {
    const b = readFileSync(path.join(srv.root, d, "my-photo.webp"));
    assert.equal(b.subarray(8, 12).toString("latin1"), "WEBP", "converted, not just renamed");
  }
  // A PNG with a broken body is refused, not saved.
  const broken = await srv.request("POST", "/api/upload?name=broken.png", { cookie, body: Buffer.concat([PNG.subarray(0, 8), Buffer.from("junk")]), headers: { "Content-Type": "application/octet-stream" } });
  assert.equal(broken.status, 400);
});

test("bodies over the size limit get 413", async () => {
  const r = await srv.request("POST", "/api/products", { cookie, body: JSON.stringify({ category: "ac", title: "x", description: "a".repeat(70000) }), headers: { "Content-Type": "application/json" } });
  assert.equal(r.status, 413);
});

test("tracker: valid events are stored, junk is dropped, and it is rate limited", async () => {
  const file = path.join(srv.root, "content", "analytics", "events.jsonl");
  const lines = () => (existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean).length : 0);
  const send = (e, ua = "Mozilla/5.0") => srv.request("POST", "/api/track", { admin: false, body: e, headers: { "User-Agent": ua } });
  assert.equal((await send({ type: "pageview", path: "/", vid: "v1" })).status, 204);
  assert.equal(lines(), 1);
  assert.equal((await send({ type: "search", path: "/", vid: "v1", label: "ac 1 pk" })).status, 204, "searches are counted");
  assert.equal(lines(), 2);
  await send({ type: "rm -rf", path: "/" });
  await send({ type: "pageview", path: "/" }, "Googlebot");
  assert.equal(lines(), 2, "unknown type and bots are not stored");
  const big = await send({ type: "pageview", path: "x".repeat(5000) });
  assert.equal(big.status, 413);
  for (let i = 0; i < 70; i++) await send({ type: "click_whatsapp", path: "/", vid: "v1" });
  assert.ok(lines() <= 60, `rate limit: ${lines()} events stored`);
  const rec = JSON.parse(readFileSync(file, "utf8").split("\n")[0]);
  assert.deepEqual(Object.keys(rec).sort(), ["dev", "label", "page", "path", "product", "ref", "t", "type", "vid"]);
});

test("taxonomy: add, rename and delete a sub-category; bad category names refused", async () => {
  let r = await srv.request("POST", "/api/taxonomy", { cookie, body: { type: "group", name: "Test Group" } });
  assert.equal(r.status, 200);
  assert.ok(r.body.groups.includes("Test Group"));
  r = await srv.request("PUT", "/api/taxonomy", { cookie, body: { type: "group", from: "Test Group", to: "Test Group 2" } });
  assert.ok(r.body.groups.includes("Test Group 2"));
  r = await srv.request("DELETE", "/api/taxonomy", { cookie, body: { type: "group", name: "Test Group 2" } });
  assert.ok(!r.body.groups.includes("Test Group 2"));
  r = await srv.request("PUT", "/api/taxonomy", { cookie, body: { type: "category", from: "<b>x</b>", to: "X" } });
  assert.equal(r.status, 400);
  r = await srv.request("DELETE", "/api/taxonomy", { cookie, body: { type: "category", name: "ac" } });
  assert.equal(r.status, 400, "built-in categories cannot be deleted");
});

test("logout ends the session", async () => {
  const c2 = await srv.login();
  await srv.request("POST", "/api/logout", { cookie: c2 });
  assert.equal((await srv.request("GET", "/api/products", { cookie: c2 })).status, 401);
});
