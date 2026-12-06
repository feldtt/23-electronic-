// Where the admin server reads and writes. ADMIN_ROOT points it at another folder (the tests use a temp copy).
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const root = process.env.ADMIN_ROOT ? path.resolve(process.env.ADMIN_ROOT) : repoRoot;
export const productsDir = path.join(root, "content", "products");
export const analyticsDir = path.join(root, "content", "analytics");
export const taxonomyFile = path.join(root, "content", "taxonomy.json");
export const eventsFile = path.join(analyticsDir, "events.jsonl");
export const uploadDirs = [
  path.join(root, "mockup", "toko-23", "assets", "uploads"),
  path.join(root, "public", "assets", "uploads"),
];
mkdirSync(analyticsDir, { recursive: true });
mkdirSync(productsDir, { recursive: true });
