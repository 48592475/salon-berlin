/* Servidor propio (opcional): sirve la web y la API de turnos con Node.js.
   En Netlify no se usa: allá la API corre en netlify/functions/api.mjs.

   Variables de entorno:
     PORT            puerto (por defecto 3000)
     ADMIN_PASSWORD  clave del panel de turnos
     DATA_DIR        carpeta donde se guarda turnos.json (por defecto ./data)
*/
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { createApi } = require("./lib/api.js");
const { fileStore } = require("./lib/stores.js");
const gcalLib = require("./lib/gcal.js");
const S = require("./public/config.js");

const PUBLIC = path.join(__dirname, "public");
const PORT = Number(process.env.PORT) || 3000;
const store = fileStore(path.resolve(process.env.DATA_DIR || path.join(__dirname, "data")));
const gcal = gcalLib.fromEnv(process.env, { S });
const api = createApi({ S, store, gcal, adminPassword: process.env.ADMIN_PASSWORD || "", log: console.log });

const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
const SEC = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "X-Frame-Options": "SAMEORIGIN" };

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on("data", (c) => { size += c.length; if (size > 10_000) { reject(new Error("too_large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function serveStatic(req, res, pathname) {
  let p;
  try { p = decodeURIComponent(pathname); } catch { p = ""; }
  if (p === "/" || p === "") p = "/index.html";
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(404, SEC); return res.end("No encontrado"); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, SEC); return res.end("No encontrado"); }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { ...SEC, "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600" });
    res.end(req.method === "HEAD" ? undefined : data);
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      const body = ["GET", "HEAD"].includes(req.method) ? undefined : await readBody(req);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
      if (!headers.has("x-forwarded-for")) headers.set("x-forwarded-for", req.socket.remoteAddress || "");
      const out = await api(new Request(url, { method: req.method, headers, body }));
      res.writeHead(out.status, { ...SEC, ...Object.fromEntries(out.headers) });
      return res.end(Buffer.from(await out.arrayBuffer()));
    }
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, SEC); return res.end(); }
    serveStatic(req, res, url.pathname);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) { res.writeHead(500, { "Content-Type": "application/json" }); res.end('{"error":"Error del servidor."}'); }
  }
}).listen(PORT, () => {
  console.log(`Salón Berlín → http://localhost:${PORT}`);
  console.log(`Turnos guardados en ${store.file}`);
  console.log(`Google Calendar instantáneo: ${gcal ? "activado" : "no configurado"}`);
  if (!process.env.ADMIN_PASSWORD) console.warn("⚠️  ADMIN_PASSWORD no está configurada: el panel de turnos queda deshabilitado.");
});
