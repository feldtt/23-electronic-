// "Pencarian populer" chips in the header search: what visitors really searched for (the "search" events
// in content/analytics/events.jsonl). The list is published on the website, so a query only counts when
// at least MIN_VISITORS different visitors typed it, and anything that looks personal (numbers, emails) is left out.
import { existsSync, readFileSync } from "node:fs";

export const POPULAR = { minVisitors: 3, max: 8, days: 90, maxLength: 40 };

// "  AC   1 PK!! " -> "ac 1 pk". Null when the query should never be shown.
export function cleanQuery(raw) {
  const q = String(raw ?? "").toLowerCase().replace(/[^a-z0-9/,. -]+/g, " ").replace(/\s+/g, " ").trim();
  if (q.length < 2 || q.length > POPULAR.maxLength) return null;
  if (/\d{5,}/.test(q.replace(/[ .,-]/g, "")) || /@|https?|www/.test(String(raw))) return null; // phone numbers, emails, links
  return q;
}

export function popularSearches(events, now = Date.now()) {
  const since = now - POPULAR.days * 86400000;
  const seen = new Map(); // query -> Set(visitor id)
  for (const e of events) {
    if (!e || e.type !== "search" || !(e.t >= since)) continue;
    const q = cleanQuery(e.label);
    if (!q) continue;
    if (!seen.has(q)) seen.set(q, new Set());
    seen.get(q).add(String(e.vid || "anon"));
  }
  return [...seen]
    .filter(([, v]) => v.size >= POPULAR.minVisitors)
    .sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))
    .slice(0, POPULAR.max)
    .map(([q]) => q);
}

export function readPopularSearches(eventsFile, now) {
  if (!existsSync(eventsFile)) return [];
  const events = readFileSync(eventsFile, "utf8").split("\n").flatMap((l) => {
    if (!l) return [];
    try { return [JSON.parse(l)]; } catch { return []; }
  });
  return popularSearches(events, now);
}
