/* Lógica de turnos compartida entre el navegador y el servidor.
   Así las reglas de disponibilidad son exactamente las mismas en ambos lados. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BookingCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const TZ = "America/Argentina/Buenos_Aires";

  const toMin = (t) => { const [a, b] = t.split(":").map(Number); return a * 60 + b; };
  const toHHMM = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const parseYmd = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };

  /* Fecha y minuto actual en Buenos Aires, sin importar la zona del equipo. */
  function nowBA() {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date()).map((x) => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
  }

  function create(S) {
    const service = (id) => S.servicios.find((s) => s.id === id);
    const barber = (id) => S.equipo.find((b) => b.id === id);
    const does = (b, sid) => !b.servicios || b.servicios.includes(sid);
    const offer = (b, sid) => { const s = service(sid); const o = (b.precios || {})[sid] || {}; return { precio: o.precio ?? s.precio, min: o.min ?? s.min }; };
    const barbersFor = (sid) => S.equipo.filter((b) => does(b, sid));
    const worksOn = (b, dow) => !!S.horario[dow] && (!b.dias || b.dias.includes(dow));

    /* busy: lista de { barber, date, time, min } ya reservados */
    function isFree(b, date, start, min, busy) {
      const dow = parseYmd(date).getDay(), hs = S.horario[dow];
      if (!worksOn(b, dow)) return false;
      if (start < toMin(hs[0]) || start + min > toMin(hs[1])) return false;
      const now = nowBA();
      if (date < now.date) return false;
      if (date === now.date && start <= now.min + 15) return false;
      if (date > addDays(now.date, S.diasReserva)) return false;
      return !busy.some((r) => r.barber === b.id && r.date === date && start < toMin(r.time) + r.min && toMin(r.time) < start + min);
    }

    return { service, barber, does, offer, barbersFor, worksOn, isFree };
  }

  // mismo teléfono escrito distinto (011…, +54 9 11…, 15…): comparamos los últimos 8 dígitos
  const phoneKey = (t) => String(t || "").replace(/\D/g, "").slice(-8);
  const DUP_MSG = "Ya tenés un turno reservado para ese día con este teléfono. Si querés cambiarlo, cancelalo primero desde «Mis turnos» o escribinos.";

  return { TZ, toMin, toHHMM, ymd, parseYmd, addDays, nowBA, create, phoneKey, DUP_MSG };
});
