/* Servidor de Salón Berlín: sirve la web y guarda los turnos.
   Sin dependencias: solo Node.js 18 o superior.

   Variables de entorno:
     PORT            puerto (por defecto 3000)
     ADMIN_PASSWORD  clave del panel de turnos (obligatoria para usar el panel)
     DATA_DIR        carpeta donde se guarda turnos.json (por defecto ./data)
*/
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const Core = require("./booking-core.js");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, "data"));
const DB_FILE = path.join(DATA_DIR, "turnos.json");

/* ---------- Configuración del negocio (el mismo config.js de la web) ---------- */
function loadConfig() {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "config.js"), "utf8"), sandbox, { filename: "config.js" });
  return sandbox.window.SITE;
}
const S = loadConfig();
const C = Core.create(S);

/* ---------- Base de datos en un archivo JSON ---------- */
fs.mkdirSync(DATA_DIR, { recursive: true });
let db = { turnos: [] };
if (fs.existsSync(DB_FILE)) db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
function persist() {
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, DB_FILE); // escritura atómica
}
const busyList = () => db.turnos.map(({ barber, date, time, min }) => ({ barber, date, time, min }));
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

/* ---------- Utilidades HTTP ---------- */
const SEC_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
};
function send(res, status, body, headers = {}) {
  const isJson = typeof body !== "string" && !Buffer.isBuffer(body);
  res.writeHead(status, { ...SEC_HEADERS, ...(isJson ? { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } : {}), ...headers });
  res.end(isJson ? JSON.stringify(body) : body);
}
const fail = (res, status, error) => send(res, status, { error });

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0, chunks = [];
    req.on("data", (c) => { size += c.length; if (size > 10_000) { reject(new Error("too_large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch { reject(new Error("bad_json")); } });
    req.on("error", reject);
  });
}

/* límite simple: máx. N reservas por IP por hora */
const hits = new Map();
function rateLimited(ip, max = 8) {
  const now = Date.now(), list = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  if (list.length >= max) return true;
  list.push(now); hits.set(ip, list); return false;
}
const clientIp = (req) => (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket.remoteAddress;

function isAdmin(req) {
  if (!ADMIN_PASSWORD) return false;
  const given = Buffer.from(String(req.headers["authorization"] || "").replace(/^Bearer\s+/i, ""));
  const real = Buffer.from(ADMIN_PASSWORD);
  return given.length === real.length && crypto.timingSafeEqual(given, real);
}

const RE_DATE = /^\d{4}-\d{2}-\d{2}$/, RE_TIME = /^\d{2}:\d{2}$/;
const str = (v, max) => String(v ?? "").trim().slice(0, max);

/* ---------- API ---------- */
async function api(req, res, url) {
  const p = url.pathname, m = req.method;

  // Horarios ocupados (sin datos personales)
  if (m === "GET" && p === "/api/busy") {
    const from = url.searchParams.get("from"), to = url.searchParams.get("to");
    if (!RE_DATE.test(from || "") || !RE_DATE.test(to || "")) return fail(res, 400, "Rango de fechas inválido.");
    return send(res, 200, busyList().filter((r) => r.date >= from && r.date <= to));
  }

  // Crear reserva
  if (m === "POST" && p === "/api/bookings") {
    if (rateLimited(clientIp(req))) return fail(res, 429, "Demasiadas reservas desde esta conexión. Probá más tarde o escribinos por WhatsApp.");
    let b;
    try { b = await readJson(req); } catch { return fail(res, 400, "Datos inválidos."); }
    const s = C.service(b.service);
    if (!s) return fail(res, 400, "Servicio inválido.");
    if (!RE_DATE.test(b.date || "") || !RE_TIME.test(b.time || "")) return fail(res, 400, "Fecha u hora inválida.");
    const nombre = str(b.nombre, 80), tel = str(b.tel, 30), email = str(b.email, 120), nota = str(b.nota, 300);
    if (nombre.length < 2) return fail(res, 400, "Ingresá tu nombre.");
    if (tel.replace(/\D/g, "").length < 8) return fail(res, 400, "Ingresá un teléfono válido.");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 400, "Email inválido.");

    const pool = b.barber === "any" ? C.barbersFor(s.id) : [C.barber(b.barber)].filter((x) => x && C.does(x, s.id));
    if (!pool.length) return fail(res, 400, "Barbero inválido.");
    const start = Core.toMin(b.time), busy = busyList();
    const free = pool.filter((x) => C.isFree(x, b.date, start, C.offer(x, s.id).min, busy));
    if (!free.length) return fail(res, 409, "Ese horario se acaba de ocupar. Elegí otro.");

    const who = free[crypto.randomInt(free.length)], o = C.offer(who, s.id);
    const token = crypto.randomBytes(24).toString("hex");
    const r = {
      id: crypto.randomUUID(),
      code: "SB-" + crypto.randomBytes(4).toString("hex").slice(0, 5).toUpperCase(),
      service: s.id, barber: who.id, date: b.date, time: b.time, min: o.min, price: o.precio,
      nombre, tel, email, nota, created: new Date().toISOString(), tokenHash: sha(token),
    };
    db.turnos.push(r);
    persist();
    console.log(`[turno] ${r.code} ${r.date} ${r.time} ${who.id} ${s.id}`);
    const { tokenHash, tel: _t, email: _e, ...pub } = r;
    return send(res, 201, { ...pub, token });
  }

  // Cancelar (cliente con su token, o admin)
  const mCancel = p.match(/^\/api\/bookings\/([\w-]+)$/);
  if (m === "DELETE" && mCancel) {
    const i = db.turnos.findIndex((r) => r.id === mCancel[1]);
    if (i < 0) return fail(res, 404, "El turno no existe o ya fue cancelado.");
    const token = String(req.headers["x-cancel-token"] || "");
    if (!isAdmin(req) && sha(token) !== db.turnos[i].tokenHash) return fail(res, 403, "No autorizado.");
    const [r] = db.turnos.splice(i, 1);
    persist();
    console.log(`[cancelado] ${r.code}`);
    return send(res, 200, { ok: true });
  }

  // Panel: listar turnos
  if (m === "GET" && p === "/api/admin/bookings") {
    if (!ADMIN_PASSWORD) return fail(res, 503, "Falta configurar ADMIN_PASSWORD en el servidor.");
    if (!isAdmin(req)) return fail(res, 401, "Clave incorrecta.");
    const date = url.searchParams.get("date"), bid = url.searchParams.get("barber");
    const list = db.turnos
      .filter((r) => (!date || r.date === date) && (!bid || r.barber === bid))
      .sort((a, z) => (a.date + a.time).localeCompare(z.date + z.time))
      .map(({ tokenHash, ...r }) => r);
    return send(res, 200, list);
  }

  if (m === "GET" && p === "/api/health") return send(res, 200, { ok: true, turnos: db.turnos.length });
  return fail(res, 404, "No encontrado.");
}

/* ---------- Archivos estáticos (solo los de la web) ---------- */
const PUBLIC = new Set(["/index.html", "/styles.css", "/app.js", "/config.js", "/booking-core.js"]);
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === "/") p = "/index.html";
  const okImg = p.startsWith("/img/") && !p.includes("..") && MIME[path.extname(p).toLowerCase()];
  if (!PUBLIC.has(p) && !okImg) return fail(res, 404, "No encontrado.");
  const file = path.join(ROOT, p);
  fs.readFile(file, (err, data) => {
    if (err) return fail(res, 404, "No encontrado.");
    const ext = path.extname(file).toLowerCase();
    send(res, 200, data, { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600" });
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    if (req.method !== "GET" && req.method !== "HEAD") return fail(res, 405, "Método no permitido.");
    serveStatic(req, res, url);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) fail(res, 500, "Error del servidor.");
  }
}).listen(PORT, () => {
  console.log(`Salón Berlín → http://localhost:${PORT}`);
  console.log(`Turnos guardados en ${DB_FILE}`);
  if (!ADMIN_PASSWORD) console.warn("⚠️  ADMIN_PASSWORD no está configurada: el panel de turnos queda deshabilitado.");
});
