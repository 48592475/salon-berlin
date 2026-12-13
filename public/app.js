/* Salón Berlín — lógica de la web y sistema de reservas.
   Servida por server.js, los turnos se guardan en el servidor (/api).
   Abierta como archivo suelto, funciona en modo demo (se guardan en el navegador). */
(() => {
  const S = window.SITE;
  const $ = (q, el = document) => el.querySelector(q);
  const $$ = (q, el = document) => [...el.querySelectorAll(q)];
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
  const DIAS_C = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const money = (n) => "$" + Number(n).toLocaleString("es-AR");
  const dur = (m) => (m >= 60 ? (m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`) : `${m} min`);
  const Core = window.BookingCore;
  const { toMin, toHHMM, ymd, parseYmd, addDays, nowBA } = Core;
  const prettyDate = (s) => { const d = parseYmd(s); return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`; };
  const waUrl = (num, text) => `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
  const nameOf = (b) => b.corto || b.nombre;

  /* ---------- Datos de servicios / equipo ---------- */
  const C = Core.create(S);
  const { service, barber, does, offer, barbersFor, worksOn } = C;
  const avatar = (b, cls = "") =>
    b.foto ? `<img src="${h(b.foto)}" alt="${h(b.nombre)}" class="${cls}">`
           : `<span class="logo-avatar ${cls}"><img src="img/logo-claro.png" alt=""></span>`;

  const ICON_WA = '<svg viewBox="0 0 32 32" fill="currentColor"><path d="M16 3C9 3 3.3 8.6 3.3 15.6c0 2.4.7 4.7 1.9 6.6L3 29l7-2.2c1.8 1 3.9 1.5 6 1.5 7 0 12.7-5.6 12.7-12.6S23 3 16 3zm5.9 15.2c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7 0c-1.9-.9-3.1-1.7-4.4-3.8-.3-.6.3-.5 1-1.8.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.8s1.2 3.2 1.4 3.5c.2.2 2.4 3.6 5.8 5 2.2.9 3 1 4.1.8.7-.1 1.9-.8 2.2-1.5.3-.8.3-1.4.2-1.5-.1-.4-.3-.5-.6-.6z"/></svg>';
  const ICON_IG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>';

  /* ---------- Almacenamiento de reservas ----------
     Modo servidor: la web la sirve server.js → se usa la API.
     Modo demo: abierta como archivo (file://) → se guarda en este navegador. */
  const API = location.protocol.startsWith("http") ? (S.api ?? "/api") : null;
  const KEY = "sb_reservas_demo_v1";           // solo modo demo
  const MINE = "sb_mis_turnos_v2";              // turnos hechos desde este dispositivo
  const load = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
  const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  let busy = [];                                // horarios ocupados {barber,date,time,min}

  async function call(path, opts = {}) {
    let r;
    try { r = await fetch(API + path, { ...opts, headers: { "Content-Type": "application/json", ...(opts.headers || {}) } }); }
    catch { throw Object.assign(new Error("No pudimos conectarnos. Revisá tu conexión o escribinos por WhatsApp."), { status: 0 }); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error || "Ocurrió un error."), { status: r.status });
    return data;
  }

  const Store = {
    async loadBusy() {
      const from = nowBA().date, to = addDays(from, S.diasReserva);
      busy = API ? await call(`/busy?from=${from}&to=${to}`) : load(KEY).map(({ barber, date, time, min }) => ({ barber, date, time, min }));
    },
    async create(p) {
      if (API) return call("/bookings", { method: "POST", body: JSON.stringify(p) });
      // demo: mismas reglas que el servidor
      await this.loadBusy();
      if (load(KEY).some((x) => x.date === p.date && Core.phoneKey(x.tel) === Core.phoneKey(p.tel))) throw Object.assign(new Error(Core.DUP_MSG), { status: 422 });
      const pool = p.barber === "any" ? barbersFor(p.service) : [barber(p.barber)];
      const free = pool.filter((b) => C.isFree(b, p.date, toMin(p.time), offer(b, p.service).min, busy));
      if (!free.length) throw Object.assign(new Error("Ese horario se acaba de ocupar. Elegí otro."), { status: 409 });
      const who = free[Math.floor(Math.random() * free.length)], o = offer(who, p.service);
      const r = { ...p, id: rid(), code: "SB-" + rid().slice(-5).toUpperCase(), barber: who.id, min: o.min, price: o.precio, created: new Date().toISOString(), token: rid() };
      save(KEY, [...load(KEY), r]);
      return r;
    },
    async cancel(t) {
      if (API) return call(`/bookings/${t.id}`, { method: "DELETE", headers: { "X-Cancel-Token": t.token } });
      save(KEY, load(KEY).filter((r) => r.id !== t.id));
    },
    async adminList(pass, date, barberId) {
      if (!API) return load(KEY).filter((r) => r.date === date && (!barberId || r.barber === barberId)).sort((a, z) => a.time.localeCompare(z.time));
      const q = new URLSearchParams({ date, ...(barberId ? { barber: barberId } : {}) });
      return call(`/admin/bookings?${q}`, { headers: { Authorization: `Bearer ${pass}` } });
    },
    async adminCancel(pass, id) {
      if (API) return call(`/bookings/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${pass}` } });
      save(KEY, load(KEY).filter((r) => r.id !== id));
    },
  };
  const isFree = (b, date, start, min) => C.isFree(b, date, start, min, busy);

  /* ---------- Bindings simples ---------- */
  $$("[data-bind]").forEach((el) => (el.textContent = S[el.dataset.bind] || ""));
  $("#addrLink").href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(S.mapsQuery)}`;
  $("#telLink").href = `tel:${S.telefonoLink}`;
  const waGeneral = waUrl(S.whatsapp, `¡Hola ${S.nombre}! Quería hacer una consulta.`);
  $("#waLink").href = waGeneral; $("#waFloat").href = waGeneral;
  if (S.email) $("#mailLink").href = `mailto:${S.email}`; else $("#mailLink").closest("li").hidden = true;
  if (S.instagram) { $("#igLink").href = `https://instagram.com/${S.instagram}`; $("#igLink").textContent = "@" + S.instagram; } else $("#igLink").closest("li").hidden = true;
  $("#mapFrame").src = `https://www.google.com/maps?q=${encodeURIComponent(S.mapsQuery)}&output=embed`;
  $("#year").textContent = new Date().getFullYear();

  /* ---------- Abierto / cerrado + tabla de horarios ---------- */
  (function hours() {
    const nb = nowBA(), dow = parseYmd(nb.date).getDay(), hs = S.horario[dow], m = nb.min;
    const open = hs && m >= toMin(hs[0]) && m < toMin(hs[1]);
    let txt;
    if (open) txt = `Abierto ahora · cierra a las ${hs[1]}`;
    else {
      let i = 0, nd;
      if (hs && m < toMin(hs[0])) nd = dow; else for (i = 1; i <= 7; i++) if (S.horario[(dow + i) % 7]) { nd = (dow + i) % 7; break; }
      txt = `Cerrado · abre ${nd === dow ? "hoy" : i === 1 ? "mañana" : "el " + DIAS[nd].toLowerCase()} a las ${S.horario[nd][0]}`;
    }
    $("#openStatus").innerHTML = `<span class="dot ${open ? "" : "off"}"></span>${txt}`;
    $("#hoursTable").innerHTML = [1, 2, 3, 4, 5, 6, 0].map((d) => {
      const x = S.horario[d];
      return `<tr class="${d === dow ? "today" : ""}"><td>${DIAS[d]}</td><td class="${x ? "" : "closed"}">${x ? `${x[0]} – ${x[1]}` : "Cerrado"}</td></tr>`;
    }).join("");
  })();

  /* ---------- Carta de precios ---------- */
  (function menu() {
    const cats = [...new Set(S.servicios.map((s) => s.cat))];
    let html = cats.map((c) => `<div class="price-cat">— ${h(c)} —</div>` + S.servicios.filter((s) => s.cat === c).map((s) => `
      <div class="price-item">
        <div class="price-row"><h4>${h(s.nombre)}${s.destacado ? '<span class="tag">Favorito</span>' : ""}</h4><span class="dots"></span><span class="price">${money(s.precio)}</span></div>
        <p><span>${h(s.desc)}</span><span>~${dur(s.min)}</span></p>
      </div>`).join("")).join("");
    const especiales = S.equipo.filter((b) => b.precios);
    especiales.forEach((b) => {
      html += `<div class="price-note"><strong>Servicios con ${h(b.nombre)}</strong><ul>${Object.keys(b.precios).map((sid) => {
        const o = offer(b, sid); return `<li>${h(service(sid).nombre)} <span>${money(o.precio)}</span></li>`; }).join("")}</ul></div>`;
    });
    $("#priceMenu").innerHTML = html;
  })();

  /* ---------- Equipo ---------- */
  (function team() {
    $("#teamGrid").innerHTML = S.equipo.map((b) => {
      const desde = Math.min(...S.servicios.filter((s) => does(b, s.id)).map((s) => offer(b, s.id).precio));
      const dias = (b.dias || [0, 1, 2, 3, 4, 5, 6]).filter((d) => S.horario[d]);
      const wa = b.whatsapp || S.whatsapp, ig = b.instagram || S.instagram;
      return `<article class="barber reveal">
        <div class="avatar">${avatar(b, "lg")}</div>
        <h3>${h(b.nombre)}</h3>
        <p class="role">${h(b.rol || "Barbero")}</p>
        ${b.bio ? `<p class="muted small" style="margin-bottom:1rem">${h(b.bio)}</p>` : ""}
        <p class="from">Desde <strong>${money(desde)}</strong> · ${dias.length === 6 ? "Lun a Sáb" : dias.map((d) => DIAS_C[d]).join(", ")}</p>
        <div class="actions">
          <button class="btn btn-ghost" data-book="${b.id}">Reservar</button>
          <a class="icon-btn" href="${waUrl(wa, `¡Hola! Quería un turno con ${nameOf(b)} en ${S.nombre}.`)}" target="_blank" rel="noopener" aria-label="WhatsApp de ${h(b.nombre)}">${ICON_WA}</a>
          ${ig ? `<a class="icon-btn ig" href="https://instagram.com/${h(ig)}" target="_blank" rel="noopener" aria-label="Instagram">${ICON_IG}</a>` : ""}
        </div>
      </article>`;
    }).join("");
    $$("[data-book]").forEach((btn) => btn.addEventListener("click", () => { reset(btn.dataset.book); $("#reservar").scrollIntoView(); }));
  })();

  /* ---------- Reseñas de Google (carrusel de textos) ---------- */
  (function renderReviews() {
    const R = S.resenas;
    if (!R || !R.items || !R.items.length) return;
    const num = (n) => String(n).replace(".", ",");
    const stars = (v) => `<span class="stars" style="--v:${Number(v) || 0}" role="img" aria-label="${num(v)} de 5 estrellas"></span>`;
    const total = Number(R.total).toLocaleString("es-AR");
    const items = R.items, n = items.length;

    $("#rvStage").innerHTML = items.map((r, i) => {
      const b = r.barbero && barber(r.barbero);
      return `<figure class="rv-slide${i ? "" : " on"}${r.texto.length > 280 ? " long" : ""}" aria-roledescription="opinión" aria-label="${i + 1} de ${n}"${i ? ' aria-hidden="true"' : ""}>
        ${stars(r.estrellas || 5)}
        <blockquote>${h(r.texto).replace(/\n+/g, " ")}</blockquote>
        <figcaption><span><b>${h(r.nombre)}</b> · ${h(r.fecha || "")} · Google</span>
          ${b ? `<button class="rv-book" data-rvbook="${h(b.id)}" tabindex="${i ? -1 : 0}">Reservar con ${h(b.corto || b.nombre)} →</button>` : ""}</figcaption>
      </figure>`;
    }).join("");
    $("#rvDots").innerHTML = items.map((_, i) => `<button aria-label="Ver opinión ${i + 1}"${i ? "" : ' class="on"'}></button>`).join("");
    $("#rvSummary").innerHTML = `${stars(R.nota)} <b>${num(R.nota)}</b> · ${total} opiniones en Google ·
      <a href="${h(R.url)}" target="_blank" rel="noopener">Ver todas</a> ·
      <a href="${h(R.url)}" target="_blank" rel="noopener">Dejá tu opinión</a>`;

    const slides = $$(".rv-slide"), dots = $$("#rvDots button");
    let cur = 0, timer = null;
    const show = (i) => {
      cur = (i + n) % n;
      slides.forEach((el, k) => {
        el.classList.toggle("on", k === cur);
        el.toggleAttribute("aria-hidden", k !== cur);
        el.querySelectorAll("button").forEach((x) => (x.tabIndex = k === cur ? 0 : -1));
      });
      dots.forEach((d, k) => d.classList.toggle("on", k === cur));
    };
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stop = () => { clearInterval(timer); timer = null; };
    const play = () => { stop(); if (!reduce) timer = setInterval(() => show(cur + 1), 7000); };
    const go = (i) => { show(i); play(); };
    $("#rvPrev").addEventListener("click", () => go(cur - 1));
    $("#rvNext").addEventListener("click", () => go(cur + 1));
    dots.forEach((d, k) => d.addEventListener("click", () => go(k)));
    const box = $("#rvCarousel");
    box.addEventListener("mouseenter", stop); box.addEventListener("mouseleave", play);
    box.addEventListener("focusin", stop); box.addEventListener("focusout", play);
    box.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") go(cur - 1); if (e.key === "ArrowRight") go(cur + 1); });
    // deslizar con el dedo
    let x0 = null;
    box.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; stop(); }, { passive: true });
    box.addEventListener("touchend", (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1)); else play();
    });
    play();

    $$("[data-rvbook]").forEach((btn) => btn.addEventListener("click", () => { reset(btn.dataset.rvbook); $("#reservar").scrollIntoView(); }));
    const hr = $("#heroRating");
    hr.innerHTML = `${stars(R.nota)} <b>${num(R.nota)}</b> · ${total} opiniones en Google`;
    hr.hidden = false;
    $("#resenas").hidden = false;
  })();

  /* ---------- Galería ---------- */
  (function gallery() {
    $("#galleryGrid").innerHTML = S.galeria.map((g) => `<a href="${h(g.src)}" data-lb><img src="${h(g.src)}" alt="${h(g.alt)}" loading="lazy"></a>`).join("") +
      (S.instagram ? `<a class="ig-tile" href="https://instagram.com/${h(S.instagram)}" target="_blank" rel="noopener"><img class="ig-logo" src="img/logo-claro.png" alt="Salón Berlín" loading="lazy"><span>Seguinos en Instagram<br>@${h(S.instagram)}</span></a>` : "");
    $$("[data-lb]").forEach((a) => a.addEventListener("click", (e) => {
      e.preventDefault();
      const lb = document.createElement("div"); lb.className = "lightbox";
      lb.innerHTML = `<img src="${a.getAttribute("href")}" alt="">`;
      lb.onclick = () => lb.remove(); document.body.append(lb);
    }));
  })();

  /* =========================================================
     RESERVAS
     ========================================================= */
  const st = { step: 1, service: null, barber: null, locked: null, date: null, time: null };

  function goto(n) {
    st.step = n;
    $$(".step-panel").forEach((p) => p.classList.toggle("active", +p.dataset.panel === n));
    $$("#steps li").forEach((li) => { const s = +li.dataset.step; li.classList.toggle("active", s === n); li.classList.toggle("done", s < n); });
    $("#backBtn").hidden = n === 1 || n === 5;
    if (n === 1) renderServices();
    if (n === 2) renderBarbers();
    if (n === 3) loadAndRenderDays();
    summary();
  }

  async function loadAndRenderDays() {
    $("#chooseDay").innerHTML = "";
    $("#chooseSlot").innerHTML = `<div class="slots-empty">Buscando horarios disponibles…</div>`;
    try { await Store.loadBusy(); }
    catch (e) {
      $("#chooseSlot").innerHTML = `<div class="slots-empty">${h(e.message)}<br><a class="link" href="${waGeneral}" target="_blank" rel="noopener">Reservar por WhatsApp</a></div>`;
      return;
    }
    if (st.step === 3) renderDays();
  }

  function summary() {
    const s = st.service && service(st.service), b = st.barber && st.barber !== "any" && barber(st.barber);
    $("#sumService").textContent = s ? s.nombre : "—";
    $("#sumBarber").textContent = b ? b.nombre : st.barber === "any" ? "Cualquiera disponible" : "—";
    $("#sumDate").textContent = st.date ? prettyDate(st.date) : "—";
    $("#sumTime").textContent = st.time || "—";
    let price = "—";
    if (s) {
      if (b) price = money(offer(b, s.id).precio);
      else { const ps = barbersFor(s.id).map((x) => offer(x, s.id).precio); const mn = Math.min(...ps), mx = Math.max(...ps); price = mn === mx ? money(mn) : `${money(mn)}+`; }
    }
    $("#sumPrice").textContent = price;
  }

  function renderServices() {
    const lb = st.locked && barber(st.locked);
    const list = S.servicios.filter((s) => !lb || does(lb, s.id));
    $("#chooseService").innerHTML = (lb ? `<p class="muted" style="grid-column:1/-1">Servicios de <b>${h(lb.nombre)}</b> · <button class="link" id="unlock" style="margin:0">ver todos los barberos</button></p>` : "") +
      list.map((s) => {
        let p;
        if (lb) { const o = offer(lb, s.id); p = `${money(o.precio)} · ~${dur(o.min)}`; }
        else { const ps = barbersFor(s.id).map((b) => offer(b, s.id).precio); p = `${Math.min(...ps) < Math.max(...ps) ? "desde " : ""}${money(Math.min(...ps))} · ~${dur(s.min)}`; }
        return `<button class="choice ${st.service === s.id ? "selected" : ""}" data-s="${s.id}"><strong>${h(s.nombre)}</strong><small>${h(s.desc)}</small><span class="c-price">${p}</span></button>`;
      }).join("");
    $$("[data-s]").forEach((el) => el.addEventListener("click", () => {
      st.service = el.dataset.s; st.date = st.time = null;
      if (st.locked) { st.barber = st.locked; goto(3); } else goto(2);
    }));
    const u = $("#unlock"); if (u) u.onclick = () => { st.locked = null; st.barber = null; renderServices(); summary(); };
  }

  function renderBarbers() {
    const list = barbersFor(st.service);
    $("#chooseBarber").innerHTML =
      `<button class="choice barber-choice any ${st.barber === "any" ? "selected" : ""}" data-b="any"><span class="any-ic">✂</span><span><strong>Cualquiera disponible</strong><br><small>Más horarios para elegir</small></span></button>` +
      list.map((b) => { const o = offer(b, st.service); return `<button class="choice barber-choice ${st.barber === b.id ? "selected" : ""}" data-b="${b.id}">${avatar(b)}<span><strong>${h(b.nombre)}</strong><br><small>${h(b.rol || "Barbero")}</small><br><span class="c-price">${money(o.precio)} · ~${dur(o.min)}</span></span></button>`; }).join("");
    $$("[data-b]").forEach((el) => el.addEventListener("click", () => { st.barber = el.dataset.b; st.date = st.time = null; goto(3); }));
  }

  /* opciones (barbero, duración) para la selección actual */
  const candidates = () => (st.barber === "any" ? barbersFor(st.service) : [barber(st.barber)]).map((b) => ({ b, min: offer(b, st.service).min }));

  function slotsFor(date) {
    const d = parseYmd(date), hs = S.horario[d.getDay()]; if (!hs) return [];
    const out = [];
    for (let t = toMin(hs[0]); t < toMin(hs[1]); t += S.intervaloMin) {
      const free = candidates().filter((c) => isFree(c.b, date, t, c.min));
      out.push({ t: toHHMM(t), free });
    }
    return out.filter((x) => candidates().some((c) => worksOn(c.b, d.getDay()) && toMin(x.t) + c.min <= toMin(hs[1])));
  }

  function renderDays() {
    const days = [], today = nowBA().date;
    for (let i = 0; i < S.diasReserva; i++) days.push(parseYmd(addDays(today, i)));
    if (!st.date) { const first = days.find((d) => slotsFor(ymd(d)).some((x) => x.free.length)); st.date = first ? ymd(first) : null; }
    $("#chooseDay").innerHTML = days.map((d) => {
      const k = ymd(d), avail = slotsFor(k).some((x) => x.free.length);
      return `<button class="day ${st.date === k ? "selected" : ""}" data-d="${k}" ${avail ? "" : "disabled"}><small>${DIAS_C[d.getDay()]}</small><b>${d.getDate()}</b><small>${MESES[d.getMonth()]}</small></button>`;
    }).join("");
    $$("[data-d]").forEach((el) => el.addEventListener("click", () => { st.date = el.dataset.d; st.time = null; renderDays(); summary(); }));
    const sel = $(".day.selected"); if (sel) sel.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    renderSlots();
  }

  function renderSlots() {
    if (!st.date) { $("#chooseSlot").innerHTML = `<div class="slots-empty">No hay turnos disponibles en los próximos días. Escribinos por WhatsApp.</div>`; return; }
    const list = slotsFor(st.date);
    $("#chooseSlot").innerHTML = list.length
      ? list.map((x) => `<button class="slot ${st.time === x.t ? "selected" : ""}" data-t="${x.t}" ${x.free.length ? "" : "disabled"}>${x.t}</button>`).join("") + `<p class="slot-legend" style="grid-column:1/-1">Los horarios tachados ya están ocupados.</p>`
      : `<div class="slots-empty">Sin horarios este día.</div>`;
    $$("[data-t]").forEach((el) => el.addEventListener("click", () => { st.time = el.dataset.t; summary(); goto(4); }));
  }

  $("#backBtn").addEventListener("click", () => {
    if (st.step === 4) goto(3);
    else if (st.step === 3) goto(st.locked ? 1 : 2);
    else if (st.step === 2) goto(1);
  });

  $("#bookingForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target, f = new FormData(form), nombre = f.get("nombre").trim(), tel = f.get("tel").trim();
    const err = $("#formError"), btn = form.querySelector("button[type=submit]");
    if (nombre.length < 2) return (err.textContent = "Ingresá tu nombre.");
    if (tel.replace(/\D/g, "").length < 8) return (err.textContent = "Ingresá un teléfono válido.");
    err.textContent = "";
    btn.disabled = true; btn.textContent = "Reservando…";
    try {
      const r = await Store.create({ service: st.service, barber: st.barber, date: st.date, time: st.time, nombre, tel, email: f.get("email").trim(), nota: f.get("nota").trim() });
      save(MINE, [...load(MINE), { id: r.id, token: r.token, code: r.code, service: r.service, barber: r.barber, date: r.date, time: r.time }]);
      st.barber = r.barber;
      form.reset();
      showSuccess({ ...r, nombre, tel });
    } catch (ex) {
      if (ex.status === 409) { toast(ex.message); st.time = null; goto(3); }
      else err.textContent = ex.message;
    } finally {
      btn.disabled = false; btn.textContent = "Confirmar reserva";
    }
  });

  function showSuccess(r) {
    const b = barber(r.barber), s = service(r.service);
    $("#ticket").innerHTML = `
      <div><span>Código</span><b class="code">${r.code}</b></div>
      <div><span>Servicio</span><b>${h(s.nombre)}</b></div>
      <div><span>Barbero</span><b>${h(b.nombre)}</b></div>
      <div><span>Fecha</span><b>${prettyDate(r.date)}</b></div>
      <div><span>Hora</span><b>${r.time} hs</b></div>
      <div><span>Total</span><b>${money(r.price)}</b></div>
      <div><span>Dirección</span><b>${h(S.direccion)}</b></div>`;
    const msg = `¡Hola ${S.nombre}! Reservé un turno por la web:\n\n• Código: ${r.code}\n• Servicio: ${s.nombre}\n• Barbero: ${b.nombre}\n• Día: ${prettyDate(r.date)} a las ${r.time} hs\n• Nombre: ${r.nombre}\n• Tel: ${r.tel}${r.nota ? `\n• Nota: ${r.nota}` : ""}`;
    $("#waConfirm").href = waUrl(b.whatsapp || S.whatsapp, msg);
    $("#calLink").href = icsUrl(r, s, b);
    goto(5);
    renderMine();
  }

  function icsUrl(r, s, b) {
    const d = parseYmd(r.date), st0 = new Date(d); st0.setHours(...r.time.split(":").map(Number));
    const en = new Date(st0.getTime() + r.min * 60000);
    const f = (x) => `${ymd(x).replace(/-/g, "")}T${String(x.getHours()).padStart(2, "0")}${String(x.getMinutes()).padStart(2, "0")}00`;
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SalonBerlin//Turnos//ES", "BEGIN:VEVENT", `UID:${r.id}@salonberlin`,
      `DTSTART;TZID=America/Argentina/Buenos_Aires:${f(st0)}`, `DTEND;TZID=America/Argentina/Buenos_Aires:${f(en)}`,
      `SUMMARY:${s.nombre} con ${b.nombre} · ${S.nombre}`, `LOCATION:${S.direccion.replace(/,/g, "\\,")}`,
      `DESCRIPTION:Código ${r.code} · Tel ${S.telefono}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    return URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  }

  function reset(lockBarber = null) {
    Object.assign(st, { service: null, barber: lockBarber, locked: lockBarber, date: null, time: null });
    goto(1);
  }
  $("#newBooking").addEventListener("click", () => reset());

  /* ---------- Mis reservas (en este dispositivo) ---------- */
  function renderMine() {
    const today = nowBA().date;
    const list = load(MINE).filter((r) => r.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    $("#myBookings").innerHTML = list.length ? `<h3>Tus próximos turnos</h3>` + list.map((r) => `
      <div class="mb-item"><div><b>${prettyDate(r.date)} · ${r.time} hs</b><div class="muted">${h(service(r.service)?.nombre)} con ${h(barber(r.barber)?.nombre)} · ${h(r.code)}</div></div>
      <button data-cancel="${h(r.id)}">Cancelar turno</button></div>`).join("") : "";
    $$("[data-cancel]").forEach((btn) => btn.addEventListener("click", async () => {
      if (!confirm("¿Cancelar este turno?")) return;
      const t = load(MINE).find((r) => r.id === btn.dataset.cancel);
      btn.disabled = true;
      try { await Store.cancel(t); toast("Turno cancelado."); }
      catch (ex) { if (ex.status !== 404) { btn.disabled = false; return toast(ex.message); } }
      save(MINE, load(MINE).filter((r) => r.id !== t.id));
      renderMine(); if (st.step === 3) loadAndRenderDays();
    }));
  }

  /* ---------- Panel de turnos (#admin) ---------- */
  const modal = $("#adminModal");
  const PASS = "sb_admin_pass";
  const getPass = () => sessionStorage.getItem(PASS);
  const setPass = (v) => (v ? sessionStorage.setItem(PASS, v) : sessionStorage.clear());
  const waClient = (tel) => { let n = tel.replace(/\D/g, "").replace(/^0/, ""); if (!n.startsWith("54")) n = "549" + n; return n; };
  function openAdmin() {
    modal.hidden = false;
    const ok = API ? !!getPass() : true;
    $("#adminLogin").hidden = ok; $("#adminPanel").hidden = !ok;
    if (ok) renderAdmin();
  }
  function closeAdmin() { modal.hidden = true; if (location.hash === "#admin") history.replaceState(null, "", location.pathname); }
  $("#adminClose").onclick = closeAdmin;
  modal.addEventListener("click", (e) => { if (e.target === modal) closeAdmin(); });
  $("#adminForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const pass = e.target.clave.value;
    try { await Store.adminList(pass, nowBA().date); setPass(pass); $("#adminError").textContent = ""; e.target.reset(); openAdmin(); }
    catch (ex) { $("#adminError").textContent = ex.message; }
  });
  $("#adminLogout").onclick = () => { setPass(null); delete $("#gcalBox").dataset.loaded; openAdmin(); };
  $("#adminBarber").innerHTML = `<option value="">Todos los barberos</option>` + S.equipo.map((b) => `<option value="${b.id}">${h(b.nombre)}</option>`).join("");
  $("#adminDate").value = nowBA().date;
  $("#adminBarber").onchange = $("#adminDate").onchange = renderAdmin;
  $("#adminRefresh").onclick = renderAdmin;

  /* ---------- Google Calendar (en el panel) ---------- */
  const gSubscribe = (url) => `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(url.replace(/^https?:/, "webcal:"))}`;
  async function renderGcal() {
    const box = $("#gcalBox"), el = $("#gcalContent");
    if (!API) { box.hidden = true; return; }
    box.hidden = false;
    let info;
    try { info = await call("/admin/calendar", { headers: { Authorization: `Bearer ${getPass()}` } }); }
    catch (ex) { el.innerHTML = `<p class="form-error">${h(ex.message)}</p>`; return; }
    const barberos = info.barberos.map((b) => `
      <li><span>${h(b.nombre)}</span>
        <span class="gcal-actions"><a href="${gSubscribe(b.url)}" target="_blank" rel="noopener">Agregar a Google</a>
        <button type="button" data-copy="${h(b.url)}">Copiar enlace</button></span></li>`).join("");
    el.innerHTML = (info.googleSync ? `
        <p class="gcal-status ok">● Sincronización instantánea activa: cada reserva aparece en tu Google Calendar en el momento, y las cancelaciones se borran.</p>
        <div class="gcal-main">
          <a class="btn btn-sm" href="https://calendar.google.com/calendar/r" target="_blank" rel="noopener">Abrir Google Calendar</a>
          <button class="btn btn-sm btn-outline" type="button" id="gcalTest">Probar conexión</button>
          <button class="btn btn-sm btn-outline" type="button" id="gcalSync">Pasar turnos existentes</button>
        </div>
        <p class="muted small" id="gcalMsg"></p>`
      : `
        <p class="muted small">Agregá todos los turnos a tu Google Calendar con un clic. Cada evento trae cliente, teléfono, WhatsApp, servicio, barbero, precio y nota.</p>
        <div class="gcal-main">
          <a class="btn btn-sm" href="${gSubscribe(info.todos)}" target="_blank" rel="noopener">Ver todos los turnos en Google Calendar</a>
          <button class="btn btn-sm btn-outline" type="button" data-copy="${h(info.todos)}">Copiar enlace</button>
        </div>
        <p class="gcal-status">Google actualiza este calendario cada algunas horas. Para que cada turno aparezca al instante, activá la sincronización instantánea (ver guía GOOGLE-CALENDAR.md).</p>`) + `
      <details class="gcal-barbers"><summary>Calendario de cada barbero (para su celular)</summary>
        <ul>${barberos}</ul>
        <p class="muted small">Cada barbero lo abre con su cuenta de Google y ve solo sus turnos. No compartas estos enlaces públicamente: muestran datos de los clientes.</p>
      </details>`;
    $$("[data-copy]", el).forEach((b) => (b.onclick = async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); toast("Enlace copiado."); }
      catch { prompt("Copiá este enlace:", b.dataset.copy); }
    }));
    const msg = (t, bad) => { const m = $("#gcalMsg"); if (m) { m.textContent = t; m.style.color = bad ? "var(--red)" : ""; } };
    const auth = () => ({ method: "POST", headers: { Authorization: `Bearer ${getPass()}` } });
    const t = $("#gcalTest"); if (t) t.onclick = async () => { msg("Probando…"); try { const r = await call("/admin/calendar/test", auth()); msg(`✓ Conectado al calendario "${r.calendario}".`); } catch (ex) { msg(ex.message, true); } };
    const sy = $("#gcalSync"); if (sy) sy.onclick = async () => { msg("Pasando turnos…"); try { const r = await call("/admin/calendar/sync", auth()); msg(`✓ ${r.ok} turnos en Google Calendar${r.errores ? ` · ${r.errores} con error: ${r.ultimoError}` : ""}.`, !!r.errores); } catch (ex) { msg(ex.message, true); } };
  }
  async function renderAdmin() {
    const bid = $("#adminBarber").value, date = $("#adminDate").value, pass = getPass();
    $("#adminMode").textContent = API ? "" : "Modo demo: estás viendo solo los turnos guardados en este navegador. Con el servidor activo se ven los de todos los clientes.";
    $("#adminLogout").hidden = !API;
    if (!$("#gcalBox").dataset.loaded && API) { $("#gcalBox").dataset.loaded = "1"; renderGcal(); }
    $("#adminList").innerHTML = `<div class="adm-empty">Cargando…</div>`;
    let list;
    try { list = await Store.adminList(pass, date, bid); }
    catch (ex) {
      if (ex.status === 401) { setPass(null); return openAdmin(); }
      return ($("#adminList").innerHTML = `<div class="adm-empty">${h(ex.message)}</div>`);
    }
    const total = list.reduce((a, r) => a + r.price, 0);
    $("#adminList").innerHTML = list.length ? `<p class="adm-sum">${list.length} turno${list.length > 1 ? "s" : ""} · ${money(total)}</p>` + list.map((r) => `
      <div class="adm-row"><span class="t">${r.time}</span>
        <div><b>${h(r.nombre)}</b> · ${h(service(r.service)?.nombre)} <small>${h(barber(r.barber)?.nombre)} · ${money(r.price)} · ${h(r.code)} · ${h(r.tel)}${r.nota ? " · “" + h(r.nota) + "”" : ""}</small></div>
        <span class="adm-actions"><a href="${waUrl(waClient(r.tel), `Hola ${r.nombre}, te escribimos de ${S.nombre} por tu turno del ${prettyDate(r.date)} a las ${r.time} hs.`)}" target="_blank" rel="noopener">WhatsApp</a>
        <button data-adm-cancel="${h(r.id)}">Cancelar</button></span></div>`).join("")
      : `<div class="adm-empty">No hay turnos para ${date ? prettyDate(date) : "esta fecha"}.</div>`;
    $$("[data-adm-cancel]").forEach((btn) => btn.addEventListener("click", async () => {
      if (!confirm("¿Cancelar este turno? El horario queda libre.")) return;
      try { await Store.adminCancel(pass, btn.dataset.admCancel); toast("Turno cancelado."); renderAdmin(); }
      catch (ex) { toast(ex.message); }
    }));
  }
  const checkHash = () => { if (location.hash === "#admin") openAdmin(); };
  window.addEventListener("hashchange", checkHash);

  /* ---------- UI general ---------- */
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), 3000); }

  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("scrolled", scrollY > 40);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();
  $("#burger").onclick = () => { $("#burger").classList.toggle("open"); $("#navLinks").classList.toggle("open"); };
  $$("#navLinks a").forEach((a) => a.addEventListener("click", () => { $("#burger").classList.remove("open"); $("#navLinks").classList.remove("open"); }));

  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12 });
  $$(".reveal").forEach((el) => io.observe(el));

  goto(1);
  renderMine();
  checkHash();
})();
