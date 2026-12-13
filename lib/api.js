/* API de turnos, independiente del hosting.
   Recibe un Request estándar y devuelve un Response estándar, así funciona igual
   en Netlify Functions y en el servidor Node propio (server.js).

   Los turnos se guardan agrupados por día. El `store` debe ofrecer:
     getDay(date)                → lista de turnos de ese día
     updateDay(date, mutator)    → aplica mutator(lista) de forma atómica y guarda lo que devuelve
*/
"use strict";
const crypto = require("node:crypto");
const Core = require("../public/booking-core.js");
const { buildIcs } = require("./calendar.js");

const RE_DATE = /^\d{4}-\d{2}-\d{2}$/;
const RE_TIME = /^\d{2}:\d{2}$/;
const RE_ID = /^(\d{8})-[a-f0-9-]{36}$/;
const str = (v, max) => String(v ?? "").trim().slice(0, max);
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

function createApi({ S, store, adminPassword = "", gcal = null, log = () => {} }) {
  const C = Core.create(S);
  const hits = new Map(); // límite de reservas por IP (por instancia)

  function rateLimited(ip, max = 8) {
    const now = Date.now(), list = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
    if (list.length >= max) return true;
    list.push(now); hits.set(ip, list); return false;
  }

  function isAdmin(req) {
    if (!adminPassword) return false;
    const given = Buffer.from((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
    const real = Buffer.from(adminPassword);
    return given.length === real.length && crypto.timingSafeEqual(given, real);
  }

  async function body(req) {
    const text = await req.text();
    if (text.length > 10_000) throw new HttpError(413, "Datos demasiado grandes.");
    try { return JSON.parse(text || "{}"); } catch { throw new HttpError(400, "Datos inválidos."); }
  }

  const busyOf = (list) => list.map(({ barber, date, time, min }) => ({ barber, date, time, min }));
  const priv = ({ tokenHash, ...r }) => r;
  const feedKey = () => crypto.createHmac("sha256", adminPassword).update("calendario-v1").digest("hex").slice(0, 32);
  const originOf = (req, url) => `${(req.headers.get("x-forwarded-proto") || url.protocol.replace(":", "")).split(",")[0]}://${req.headers.get("x-forwarded-host") || url.host}`;

  /* Google Calendar instantáneo: si falla, el turno igual queda guardado */
  async function syncSafe(action, r) {
    if (!gcal) return;
    try { await gcal[action](r); }
    catch (e) { log(`[google calendar] ${action} ${r.code}: ${e.message}`); }
  }

  async function daysRange(from, to) {
    const days = [];
    for (let d = from; d <= to && days.length < 120; d = Core.addDays(d, 1)) days.push(d);
    return (await Promise.all(days.map((d) => store.getDay(d)))).flat();
  }

  async function route(req) {
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/+$/, ""), m = req.method;

    // Horarios ocupados (sin datos personales)
    if (m === "GET" && p === "/api/busy") {
      const from = url.searchParams.get("from") || "", to = url.searchParams.get("to") || "";
      if (!RE_DATE.test(from) || !RE_DATE.test(to)) throw new HttpError(400, "Rango de fechas inválido.");
      return json(200, busyOf(await daysRange(from, to)));
    }

    // Crear reserva
    if (m === "POST" && p === "/api/bookings") {
      const ip = (req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
      if (rateLimited(ip)) throw new HttpError(429, "Demasiadas reservas desde esta conexión. Probá más tarde o escribinos por WhatsApp.");
      const b = await body(req);
      const s = C.service(b.service);
      if (!s) throw new HttpError(400, "Servicio inválido.");
      if (!RE_DATE.test(b.date || "") || !RE_TIME.test(b.time || "")) throw new HttpError(400, "Fecha u hora inválida.");
      const nombre = str(b.nombre, 80), tel = str(b.tel, 30), email = str(b.email, 120), nota = str(b.nota, 300);
      if (nombre.length < 2) throw new HttpError(400, "Ingresá tu nombre.");
      if (tel.replace(/\D/g, "").length < 8) throw new HttpError(400, "Ingresá un teléfono válido.");
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Email inválido.");
      const pool = b.barber === "any" ? C.barbersFor(s.id) : [C.barber(b.barber)].filter((x) => x && C.does(x, s.id));
      if (!pool.length) throw new HttpError(400, "Barbero inválido.");

      const token = crypto.randomBytes(24).toString("hex");
      const start = Core.toMin(b.time);
      let created;
      // atómico por día: si dos personas reservan a la vez, solo una gana
      await store.updateDay(b.date, (list) => {
        // una persona (mismo teléfono) = un turno por día
        if (list.some((x) => Core.phoneKey(x.tel) === Core.phoneKey(tel))) throw new HttpError(422, Core.DUP_MSG);
        const free = pool.filter((x) => C.isFree(x, b.date, start, C.offer(x, s.id).min, list));
        if (!free.length) throw new HttpError(409, "Ese horario se acaba de ocupar. Elegí otro.");
        const who = free[crypto.randomInt(free.length)], o = C.offer(who, s.id);
        created = {
          id: `${b.date.replace(/-/g, "")}-${crypto.randomUUID()}`,
          code: "SB-" + crypto.randomBytes(4).toString("hex").slice(0, 5).toUpperCase(),
          service: s.id, barber: who.id, date: b.date, time: b.time, min: o.min, price: o.precio,
          nombre, tel, email, nota, created: new Date().toISOString(), tokenHash: sha(token),
        };
        return [...list, created];
      });
      log(`[turno] ${created.code} ${created.date} ${created.time} ${created.barber} ${created.service}`);
      await syncSafe("upsert", created);
      const { tokenHash, tel: _t, email: _e, ...pub } = created;
      return json(201, { ...pub, token });
    }

    // Cancelar (cliente con su token, o admin)
    const mc = p.match(/^\/api\/bookings\/([\w-]+)$/);
    if (m === "DELETE" && mc) {
      const id = mc[1], mm = id.match(RE_ID);
      if (!mm) throw new HttpError(404, "El turno no existe o ya fue cancelado.");
      const date = `${mm[1].slice(0, 4)}-${mm[1].slice(4, 6)}-${mm[1].slice(6)}`;
      const admin = isAdmin(req), token = req.headers.get("x-cancel-token") || "";
      let removed;
      await store.updateDay(date, (list) => {
        const r = list.find((x) => x.id === id);
        if (!r) throw new HttpError(404, "El turno no existe o ya fue cancelado.");
        if (!admin && sha(token) !== r.tokenHash) throw new HttpError(403, "No autorizado.");
        removed = r;
        return list.filter((x) => x.id !== id);
      });
      log(`[cancelado] ${removed.code}`);
      await syncSafe("remove", removed);
      return json(200, { ok: true });
    }

    // Panel: turnos de un día
    if (m === "GET" && p === "/api/admin/bookings") {
      if (!adminPassword) throw new HttpError(503, "Falta configurar ADMIN_PASSWORD en el hosting.");
      if (!isAdmin(req)) throw new HttpError(401, "Clave incorrecta.");
      const date = url.searchParams.get("date") || "", bid = url.searchParams.get("barber");
      if (!RE_DATE.test(date)) throw new HttpError(400, "Fecha inválida.");
      const list = (await store.getDay(date)).filter((r) => !bid || r.barber === bid).sort((a, z) => a.time.localeCompare(z.time));
      return json(200, list.map(priv));
    }

    // Calendario para suscribirse (Google Calendar, iPhone, Outlook): /api/calendario/<clave>/<todos|barbero>.ics
    const mf = p.match(/^\/api\/calendario\/([a-f0-9]{32})\/([\w-]+)\.ics$/);
    if (m === "GET" && mf) {
      if (!adminPassword || mf[1] !== feedKey()) throw new HttpError(404, "No encontrado.");
      const who = mf[2] === "todos" ? null : S.equipo.find((b) => b.id === mf[2]);
      if (mf[2] !== "todos" && !who) throw new HttpError(404, "No encontrado.");
      const today = Core.nowBA().date;
      const list = (await daysRange(Core.addDays(today, -45), Core.addDays(today, S.diasReserva + 1)))
        .filter((r) => !who || r.barber === who.id)
        .sort((a, z) => (a.date + a.time).localeCompare(z.date + z.time));
      const name = who ? `Turnos ${who.corto || who.nombre} · ${S.nombre}` : `Turnos ${S.nombre}`;
      return new Response(buildIcs(list, S, { name, withBarber: !who }), {
        status: 200,
        headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store", "Content-Disposition": `inline; filename="${mf[2]}.ics"` },
      });
    }

    // Panel: enlaces de calendario y estado de Google Calendar
    if (p.startsWith("/api/admin/calendar")) {
      if (!adminPassword) throw new HttpError(503, "Falta configurar ADMIN_PASSWORD en el hosting.");
      if (!isAdmin(req)) throw new HttpError(401, "Clave incorrecta.");
      const base = `${originOf(req, url)}/api/calendario/${feedKey()}`;
      if (m === "GET" && p === "/api/admin/calendar") {
        return json(200, {
          googleSync: !!gcal,
          todos: `${base}/todos.ics`,
          barberos: S.equipo.map((b) => ({ id: b.id, nombre: b.nombre, url: `${base}/${b.id}.ics` })),
        });
      }
      if (m === "POST" && p === "/api/admin/calendar/test") {
        if (!gcal) throw new HttpError(400, "La sincronización con Google Calendar no está configurada.");
        try { return json(200, { ok: true, ...(await gcal.test()) }); }
        catch (e) { throw new HttpError(502, e.message); }
      }
      if (m === "POST" && p === "/api/admin/calendar/sync") {
        if (!gcal) throw new HttpError(400, "La sincronización con Google Calendar no está configurada.");
        const today = Core.nowBA().date;
        const list = await daysRange(today, Core.addDays(today, S.diasReserva + 1));
        let ok = 0, errores = 0, ultimoError = "";
        for (let i = 0; i < list.length; i += 5) {
          await Promise.all(list.slice(i, i + 5).map(async (r) => {
            try { await gcal.upsert(r); ok++; } catch (e) { errores++; ultimoError = e.message; }
          }));
        }
        return json(200, { ok, errores, ultimoError });
      }
    }

    if (m === "GET" && p === "/api/health") return json(200, { ok: true });
    throw new HttpError(404, "No encontrado.");
  }

  return async function handle(req) {
    try { return await route(req); }
    catch (e) {
      if (e instanceof HttpError || Number.isInteger(e.status)) return json(e.status, { error: e.message });
      console.error(e);
      return json(500, { error: "Error del servidor. Probá de nuevo en un momento." });
    }
  };
}

module.exports = { createApi, HttpError };
