// "Pencarian populer": which visitor searches are shown on the website (scripts/render/popular.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanQuery, popularSearches, POPULAR } from "../../scripts/render/popular.mjs";

const now = Date.UTC(2026, 11, 7);
const ev = (label, vid, extra = {}) => ({ t: now - 1000, type: "search", label, vid, ...extra });
const by = (label, n, extra) => Array.from({ length: n }, (_, i) => ev(label, `${label}-v${i}`, extra));

test("a query is shown only when enough different visitors searched it", () => {
  const events = [
    ...by("AC 1 PK", 5),
    ...by("kulkas sharp", 3),
    ...by("tv 43", 2), // too few visitors
    ev("freezer", "same"), ev("freezer", "same"), ev("freezer", "same"), // one visitor three times
  ];
  assert.deepEqual(popularSearches(events, now), ["ac 1 pk", "kulkas sharp"]);
});

test("old searches, other events and personal-looking text are left out", () => {
  const old = now - (POPULAR.days + 1) * 86400000;
  const events = [
    ...by("ac daikin", 4, { t: old }),
    ...by("ac lg", 4, { type: "pageview" }),
    ...by("0811 2345 6789", 4),
    ...by("me@mail.com", 4),
    ...by("http://x.co", 4),
    ...by("<b>mesin cuci</b>", 4),
  ];
  assert.deepEqual(popularSearches(events, now), ["b mesin cuci /b"], "only the markup query survives, as plain text");
});

test("cleanQuery: lower case, plain characters, sensible length", () => {
  assert.equal(cleanQuery("  AC   1/2 PK!! "), "ac 1/2 pk");
  assert.equal(cleanQuery("a"), null);
  assert.equal(cleanQuery("x".repeat(POPULAR.maxLength + 1)), null);
  assert.equal(cleanQuery("<script>alert(1)</script>"), "script alert 1 /script");
});

test("at most POPULAR.max queries, most visitors first", () => {
  const events = Array.from({ length: POPULAR.max + 4 }, (_, i) => by(`q${String(i).padStart(2, "0")}`, 3 + i)).flat();
  const out = popularSearches(events, now);
  assert.equal(out.length, POPULAR.max);
  assert.equal(out[0], `q${String(POPULAR.max + 3).padStart(2, "0")}`);
});
