/* Sincronización instantánea con Google Calendar (opcional).
   Usa una "cuenta de servicio" de Google: no hace falta ninguna librería.

   Variables de entorno:
     GOOGLE_CLIENT_EMAIL   email de la cuenta de servicio (…@….iam.gserviceaccount.com)
     GOOGLE_PRIVATE_KEY    clave privada (el campo "private_key" del JSON, tal cual)
     GOOGLE_CALENDAR_ID    ID del calendario compartido con esa cuenta
*/
"use strict";
const crypto = require("node:crypto");
const { eventInfo, TZ } = require("./calendar.js");

const SCOPE = "https://www.googleapis.com/auth/calendar.events";
const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

function fromEnv(env = process.env, extra = {}) {
  const email = env.GOOGLE_CLIENT_EMAIL, key = env.GOOGLE_PRIVATE_KEY, calendarId = env.GOOGLE_CALENDAR_ID;
  if (!email || !key || !calendarId) return null;
  const urls = {};
  if (env.GOOGLE_TOKEN_URL) urls.tokenUrl = env.GOOGLE_TOKEN_URL; // solo para pruebas
  if (env.GOOGLE_API_BASE) urls.apiBase = env.GOOGLE_API_BASE;
  return createGcal({ email, privateKey: key, calendarId, ...urls, ...extra });
}

function createGcal({ email, privateKey, calendarId, S, tokenUrl = "https://oauth2.googleapis.com/token", apiBase = "https://www.googleapis.com/calendar/v3", timeoutMs = 6000 }) {
  // la clave suele pegarse con "\n" literales: se convierten en saltos de línea reales
  const pem = String(privateKey).replace(/\\n/g, "\n").replace(/^"|"$/g, "").trim();
  let token = null, tokenExp = 0;

  async function getToken() {
    if (token && Date.now() < tokenExp - 60_000) return token;
    const now = Math.floor(Date.now() / 1000);
    const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claim = b64url(JSON.stringify({ iss: email, scope: SCOPE, aud: tokenUrl, iat: now, exp: now + 3600 }));
    let sig;
    try { sig = b64url(crypto.sign("RSA-SHA256", Buffer.from(`${head}.${claim}`), pem)); }
    catch { throw new Error("La clave privada de Google (GOOGLE_PRIVATE_KEY) no es válida. Copiá el campo private_key completo."); }
    const res = await fetch(tokenUrl, {
      method: "POST", signal: AbortSignal.timeout(timeoutMs),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${sig}` }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token) throw new Error(`Google rechazó la cuenta de servicio: ${data.error_description || data.error || res.status}`);
    token = data.access_token; tokenExp = Date.now() + (data.expires_in || 3600) * 1000;
    return token;
  }

  async function call(method, path, body) {
    const res = await fetch(`${apiBase}${path}`, {
      method, signal: AbortSignal.timeout(timeoutMs),
      headers: { Authorization: `Bearer ${await getToken()}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  }

  const cal = () => `/calendars/${encodeURIComponent(calendarId)}`;
  // ID de evento de Google: solo 0-9 y a-v → el ID del turno sin guiones (hexadecimal) cumple
  const eventId = (r) => "sb" + r.id.replace(/[^0-9a-f]/gi, "").toLowerCase();
  const colorFor = (barberId) => String((S.equipo.findIndex((b) => b.id === barberId) % 11) + 1);

  function toEvent(r) {
    const e = eventInfo(r, S);
    return {
      id: eventId(r), summary: e.summary, description: e.description, location: e.location,
      start: { dateTime: e.startLocal, timeZone: TZ }, end: { dateTime: e.endLocal, timeZone: TZ },
      colorId: colorFor(r.barber),
      extendedProperties: { private: { codigo: r.code, barbero: r.barber } },
    };
  }

  const fail = (what, r) => new Error(`Google Calendar (${what}): ${r.data?.error?.message || r.status}`);

  return {
    async upsert(r) {
      const ev = toEvent(r);
      let res = await call("POST", `${cal()}/events`, ev);
      if (res.status === 409) res = await call("PUT", `${cal()}/events/${ev.id}`, ev); // ya existía
      if (!res.ok) throw fail("crear evento", res);
    },
    async remove(r) {
      const res = await call("DELETE", `${cal()}/events/${eventId(r)}`);
      if (!res.ok && res.status !== 404 && res.status !== 410) throw fail("borrar evento", res);
    },
    async test() {
      const res = await call("GET", `${cal()}/events?maxResults=1`);
      if (res.status === 404) throw new Error("No se encontró el calendario. Revisá GOOGLE_CALENDAR_ID y que esté compartido con la cuenta de servicio.");
      if (res.status === 403) throw new Error("La cuenta de servicio no tiene permiso. Compartí el calendario con ella con permiso \"Hacer cambios en eventos\".");
      if (!res.ok) throw fail("probar conexión", res);
      return { calendario: res.data.summary || calendarId };
    },
  };
}

module.exports = { createGcal, fromEnv };
