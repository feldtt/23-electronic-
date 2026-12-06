// Small HTTP helpers for the admin server: JSON replies, size-limited bodies, and the "is this request
// from this computer" checks.

// An error with an HTTP status; the router turns it into a JSON reply.
export const fail = (code, message) => Object.assign(new Error(message), { code });

export const json = (res, code, body) => {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(JSON.stringify(body));
};

// Over the limit: stop keeping data and answer 413 (the rest of the upload is read and dropped).
export const readBody = (req, limit) => new Promise((resolve, reject) => {
  const chunks = []; let size = 0; let over = false;
  req.on("data", (c) => {
    if (over) return;
    size += c.length;
    if (size > limit) { over = true; chunks.length = 0; reject(fail(413, "Payload too large")); return; }
    chunks.push(c);
  });
  req.on("end", () => resolve(Buffer.concat(chunks)));
  req.on("error", reject);
});
export const readJson = async (req, limit) => JSON.parse((await readBody(req, limit)).toString("utf8"));

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];
export const isLoopback = (addr = "") => ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(addr);

// The admin UI runs on this computer (http://localhost:4321/admin/). Only those origins may
// call the admin API from a browser, with cookies.
export function localOrigin(origin) {
  try {
    const u = new URL(origin);
    return (u.protocol === "http:" || u.protocol === "https:") && LOCAL_HOSTS.includes(u.hostname);
  } catch { return false; }
}
// The Host header must name this computer too. This stops DNS rebinding: a web page whose own
// domain is pointed at 127.0.0.1 sends its domain as Host, and no Origin on same-origin GETs.
export function localHost(host = "") {
  try { return LOCAL_HOSTS.includes(new URL(`http://${host}`).hostname); } catch { return false; }
}

export function corsFor(req, res, isTrack) {
  const origin = req.headers.origin;
  if (isTrack) {
    res.setHeader("Access-Control-Allow-Origin", "*");
  } else if (origin && localOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Admin");
}

// Admin routes: this computer, the custom header (a plain form or link on another site cannot
// send it), a local Host, and, when a browser sends an Origin, a local one.
export const adminAllowed = (req) =>
  isLoopback(req.socket.remoteAddress) &&
  req.headers["x-admin"] === "1" &&
  localHost(req.headers.host) &&
  (!req.headers.origin || localOrigin(req.headers.origin));
