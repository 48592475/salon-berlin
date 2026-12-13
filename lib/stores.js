/* Dónde se guardan los turnos. Ambos guardan un documento por día. */
"use strict";
const fs = require("node:fs");
const path = require("node:path");

/* Servidor propio: un archivo JSON en disco. Node es de un solo hilo y las
   operaciones son síncronas, así que cada actualización es atómica. */
function fileStore(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "turnos.json");
  let db = { dias: {} };
  if (fs.existsSync(file)) {
    db = JSON.parse(fs.readFileSync(file, "utf8"));
    if (Array.isArray(db.turnos)) { // formato anterior
      const dias = {};
      for (const r of db.turnos) (dias[r.date] ||= []).push(r);
      db = { dias };
    }
    db.dias ||= {};
  }
  const persist = () => { fs.writeFileSync(file + ".tmp", JSON.stringify(db, null, 1)); fs.renameSync(file + ".tmp", file); };
  return {
    file,
    async getDay(date) { return db.dias[date] || []; },
    async updateDay(date, mutator) {
      const next = mutator(db.dias[date] || []);
      if (next.length) db.dias[date] = next; else delete db.dias[date];
      persist();
    },
  };
}

/* Netlify Blobs: escrituras condicionales por ETag. Si otra reserva se guardó
   en el medio, se vuelve a leer y se reintenta, así nunca se pisan dos turnos. */
function blobStore(store) {
  const key = (date) => `dia-${date}`;
  const opts = { type: "json", consistency: "strong" };
  return {
    async getDay(date) { return (await store.get(key(date), opts)) || []; },
    async updateDay(date, mutator) {
      for (let i = 0; i < 8; i++) {
        const cur = await store.getWithMetadata(key(date), opts);
        const next = mutator(cur?.data || []);
        const res = await store.setJSON(key(date), next, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
        if (res.modified) return;
        await new Promise((r) => setTimeout(r, 40 + Math.random() * 120));
      }
      throw Object.assign(new Error("Mucho movimiento en este momento. Probá de nuevo."), { status: 503 });
    },
  };
}

module.exports = { fileStore, blobStore };
