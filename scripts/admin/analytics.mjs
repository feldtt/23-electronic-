// Visitor analytics: events from the website tracker (content/analytics/events.jsonl) and the dashboard numbers.
import { appendFileSync, existsSync, readFileSync, statSync } from "node:fs";
import { eventsFile } from "./paths.mjs";

const EVENT_TYPES = new Set(["pageview", "click_whatsapp", "click_call", "click_maps", "search"]);
// The tracker endpoint is open to the whole LAN, so it is capped: per device per minute, and in total file size.
const PER_MINUTE = 60;
const MAX_FILE_BYTES = 100 * 1024 * 1024;
const recent = new Map(); // ip -> { start, n }

function allowed(ip, now) {
  if (recent.size > 5000) recent.clear();
  const r = recent.get(ip);
  if (!r || now - r.start > 60000) { recent.set(ip, { start: now, n: 1 }); return true; }
  return ++r.n <= PER_MINUTE;
}

// Stores one event. Returns false when it was dropped (bot, unknown type, rate limit, file full).
export function recordEvent(e, { ip = "", ua = "" } = {}) {
  const now = Date.now();
  if (!e || typeof e !== "object" || /bot|crawl|spider|headless|lighthouse/i.test(ua) || !EVENT_TYPES.has(e.type)) return false;
  if (!allowed(ip, now)) return false;
  if (existsSync(eventsFile) && statSync(eventsFile).size > MAX_FILE_BYTES) return false;
  const clip = (v, n) => String(v ?? "").slice(0, n);
  const rec = {
    t: now, type: e.type, vid: clip(e.vid, 40) || "anon",
    path: clip(e.path, 200), page: clip(e.page, 40), ref: clip(e.ref, 120),
    label: clip(e.label, 80), product: clip(e.product, 120),
    dev: /Mobi|Android|iPhone/i.test(ua) ? "mobile" : "desktop",
  };
  appendFileSync(eventsFile, JSON.stringify(rec) + "\n");
  return true;
}

function loadEvents() {
  if (!existsSync(eventsFile)) return [];
  return readFileSync(eventsFile, "utf8").split("\n").flatMap((l) => {
    if (!l) return [];
    try { return [JSON.parse(l)]; } catch { return []; }
  });
}
const dayKey = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
function summarize(events) {
  const views = events.filter((e) => e.type === "pageview");
  const wa = events.filter((e) => e.type === "click_whatsapp");
  const visitors = new Set(events.map((e) => e.vid)).size;
  const waVisitors = new Set(wa.map((e) => e.vid)).size;
  return {
    pageviews: views.length,
    visitors,
    waClicks: wa.length,
    waVisitors,
    callClicks: events.filter((e) => e.type === "click_call").length,
    mapsClicks: events.filter((e) => e.type === "click_maps").length,
    conversion: visitors ? waVisitors / visitors : 0,
  };
}
function topBy(list, keyFn, n = 8) {
  const m = new Map();
  for (const e of list) { const k = keyFn(e); if (k) m.set(k, (m.get(k) || 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}
export function stats(days) {
  const all = loadEvents();
  const now = Date.now();
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (days - 1));
  const from = start.getTime();
  const prevFrom = from - days * 86400000;
  const cur = all.filter((e) => e.t >= from);
  const prev = all.filter((e) => e.t >= prevFrom && e.t < from);

  const series = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(from); d.setDate(d.getDate() + i);
    const key = dayKey(d.getTime());
    const day = cur.filter((e) => dayKey(e.t) === key);
    const s = summarize(day);
    series.push({ date: key, pageviews: s.pageviews, visitors: s.visitors, waClicks: s.waClicks });
  }
  const views = cur.filter((e) => e.type === "pageview");
  const waEv = cur.filter((e) => e.type === "click_whatsapp");
  const hours = Array.from({ length: 24 }, () => ({ pageviews: 0, waClicks: 0 }));
  for (const e of views) hours[new Date(e.t).getHours()].pageviews++;
  for (const e of waEv) hours[new Date(e.t).getHours()].waClicks++;

  const waByPath = new Map();
  for (const e of waEv) waByPath.set(e.path, (waByPath.get(e.path) || 0) + 1);

  return {
    days,
    generatedAt: now,
    totalEventsEver: all.length,
    current: summarize(cur),
    previous: summarize(prev),
    series,
    hours,
    topPages: topBy(views, (e) => e.path, 8).map(([p, n]) => ({ path: p, views: n, waClicks: waByPath.get(p) || 0 })),
    topProducts: topBy(waEv.filter((e) => e.product), (e) => e.product, 8).map(([name, n]) => ({ name, clicks: n })),
    topButtons: topBy(waEv, (e) => e.label || "(tanpa label)", 6).map(([name, n]) => ({ name, clicks: n })),
    topSearches: topBy(cur.filter((e) => e.type === "search"), (e) => String(e.label || "").toLowerCase().replace(/\s+/g, " ").trim(), 8).map(([name, n]) => ({ name, searches: n })),
    referrers: topBy(views, (e) => e.ref || "Direct", 6).map(([name, n]) => ({ name, visits: n })),
    devices: {
      mobile: views.filter((e) => e.dev === "mobile").length,
      desktop: views.filter((e) => e.dev !== "mobile").length,
    },
    recentWa: waEv.slice(-12).reverse().map((e) => ({ t: e.t, path: e.path, label: e.label || "", product: e.product || "", dev: e.dev })),
  };
}
