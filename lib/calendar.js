/* Turnos → eventos de calendario (texto compartido) y archivo .ics para suscribirse
   desde Google Calendar, iPhone, Outlook, etc. */
"use strict";
const Core = require("../public/booking-core.js");

const TZ = "America/Argentina/Buenos_Aires";
const BA_OFFSET_H = 3; // Argentina: UTC-3 todo el año (sin horario de verano)

const waNumber = (tel) => { let n = String(tel || "").replace(/\D/g, "").replace(/^0/, ""); if (n && !n.startsWith("54")) n = "549" + n; return n; };
const money = (n) => "$" + Number(n).toLocaleString("es-AR");

function eventInfo(r, S, { withBarber = true } = {}) {
  const C = Core.create(S);
  const s = C.service(r.service), b = C.barber(r.barber);
  const servicio = s ? s.nombre : r.service, barbero = b ? b.nombre : r.barber;
  const corto = b ? (b.corto || b.nombre) : r.barber;
  const wa = waNumber(r.tel);
  const lines = [
    `Cliente: ${r.nombre}`,
    r.tel ? `Teléfono: ${r.tel}` : "",
    wa ? `WhatsApp: https://wa.me/${wa}` : "",
    r.email ? `Email: ${r.email}` : "",
    `Servicio: ${servicio}`,
    `Barbero: ${barbero}`,
    `Precio: ${money(r.price)}`,
    `Código: ${r.code}`,
    r.nota ? `Nota del cliente: ${r.nota}` : "",
    "",
    "Reservado desde la web de Salón Berlín.",
  ].filter((x, i, a) => x !== "" || (i > 0 && a[i - 1] !== ""));
  return {
    summary: `${servicio} · ${r.nombre}${withBarber ? ` (${corto})` : ""}`,
    description: lines.join("\n"),
    location: S.direccion,
    startLocal: `${r.date}T${r.time}:00`,
    endLocal: `${r.date}T${Core.toHHMM(Core.toMin(r.time) + r.min)}:00`,
  };
}

/* "2026-12-15T11:00:00" (hora de Buenos Aires) → "20261215T140000Z" */
function toUtcStamp(local) {
  const [d, t] = local.split("T"), [y, m, dd] = d.split("-").map(Number), [hh, mi] = t.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, dd, hh + BA_OFFSET_H, mi)).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}
const isoStamp = (iso) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

const esc = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/* RFC 5545: líneas de máx. 75 bytes, las siguientes empiezan con un espacio */
function fold(line) {
  const out = []; let cur = "", bytes = 0, limit = 75;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (bytes + n > limit) { out.push(cur); cur = " "; bytes = 1; limit = 75; }
    cur += ch; bytes += n;
  }
  out.push(cur);
  return out.join("\r\n");
}

function buildIcs(bookings, S, { name, withBarber = true } = {}) {
  const L = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Salon Berlin//Turnos//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(name)}`, `X-WR-TIMEZONE:${TZ}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT15M", "X-PUBLISHED-TTL:PT15M",
  ];
  for (const r of bookings) {
    const e = eventInfo(r, S, { withBarber });
    L.push(
      "BEGIN:VEVENT",
      `UID:${r.id}@salonberlin`,
      `DTSTAMP:${isoStamp(r.created || new Date().toISOString())}`,
      `DTSTART:${toUtcStamp(e.startLocal)}`,
      `DTEND:${toUtcStamp(e.endLocal)}`,
      `SUMMARY:${esc(e.summary)}`,
      `DESCRIPTION:${esc(e.description)}`,
      `LOCATION:${esc(e.location)}`,
      "STATUS:CONFIRMED",
      "END:VEVENT",
    );
  }
  L.push("END:VCALENDAR");
  return L.map(fold).join("\r\n") + "\r\n";
}

module.exports = { TZ, eventInfo, buildIcs, toUtcStamp, waNumber };
