/* API de turnos en Netlify. Los turnos se guardan en Netlify Blobs (incluido gratis). */
import { getStore } from "@netlify/blobs";
import apiLib from "../../lib/api.js";
import storesLib from "../../lib/stores.js";
import S from "../../public/config.js";
import gcalLib from "../../lib/gcal.js";

const gcal = gcalLib.fromEnv(process.env, { S }); // se reutiliza entre llamadas (guarda el token de Google)

export default async (req) => {
  const store = storesLib.blobStore(getStore({ name: "turnos", consistency: "strong" }));
  const api = apiLib.createApi({ S, store, gcal, adminPassword: process.env.ADMIN_PASSWORD || "", log: console.log });
  return api(req);
};

export const config = { path: "/api/*" };
