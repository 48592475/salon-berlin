/* =========================================================
   CONFIGURACIÓN DEL NEGOCIO
   Este es el único archivo que hay que editar para usar
   la web con otra peluquería o barbería.
   ========================================================= */
const SITE = {
  nombre: "Salón Berlín",
  eslogan: "Barbería clásica en Palermo · Desde 1999",
  frase: "La barba o la vida.",
  descripcion:
    "Desde 1999 en la misma esquina de Palermo. Navaja, toalla caliente, buena música y un sillón Chesterfield para esperar tu turno. Cortes clásicos y modernos hechos con oficio, sin apuro.",

  direccion: "Gurruchaga 1481, C1414DIC, Palermo, CABA",
  telefono: "011 7104-0686",
  telefonoLink: "+541171040686",
  whatsapp: "5491171040686", // formato internacional sin "+" (confirmar número de WhatsApp)
  email: "", // opcional: si se completa, aparece en Contacto
  instagram: "salonberlin", // ⚠️ confirmar usuario
  mapsQuery: "Gurruchaga 1481, C1414DIC, Buenos Aires",

  moneda: "ARS",

  /* Horario: 0 = domingo … 6 = sábado. null = cerrado. ⚠️ confirmar */
  horario: {
    0: null,
    1: ["10:00", "20:00"],
    2: ["10:00", "20:00"],
    3: ["10:00", "20:00"],
    4: ["10:00", "20:00"],
    5: ["10:00", "20:00"],
    6: ["10:00", "18:00"],
  },
  intervaloMin: 30, // cada cuánto se ofrecen turnos
  diasReserva: 21, // cuántos días hacia adelante se puede reservar

  /* Servicios y precios generales (precio en ARS, duración en minutos) */
  servicios: [
    { id: "corte", cat: "Clásicos", nombre: "Corte de cabello", desc: "Tijera y/o máquina, terminación prolija.", min: 30, precio: 40000 },
    { id: "barba", cat: "Clásicos", nombre: "Recorte de barba", desc: "Diseño, rebaje y perfilado.", min: 30, precio: 30000 },
    { id: "afeitado", cat: "Clásicos", nombre: "Afeitada tradicional", desc: "Navaja, toalla caliente y bálsamo.", min: 30, precio: 58000 },
    { id: "corte-barba", cat: "Combos", nombre: "Corte de cabello + Recorte de barba", desc: "Corte completo y barba prolija.", min: 60, precio: 65000 },
    { id: "corte-afeitado", cat: "Combos", nombre: "Corte de cabello + Afeitada tradicional", desc: "El ritual completo: corte y navaja.", min: 60, precio: 86000 },
  ],

  /* Equipo. Cada profesional puede tener:
     - servicios: ids que realiza (si se omite, hace todos)
     - precios: precio/duración propios que reemplazan al general
     - whatsapp / instagram propios (si se omiten, se usan los del local)
     - dias: días que atiende (0 dom … 6 sáb; si se omite, todos los días abiertos)
     - foto: ruta a imagen; vacía = insignia del local */
  equipo: [
    { id: "damian", nombre: "Damián Pierazzoli", corto: "Damián", rol: "Barbero" },
    {
      id: "fernando", nombre: "Fernando Elo", corto: "Fernando", rol: "Barbero senior",
      servicios: ["corte", "corte-barba", "barba"],
      precios: {
        "corte": { precio: 55000, min: 60 },
        "corte-barba": { precio: 80000, min: 60 },
        "barba": { precio: 42000, min: 60 },
      },
    },
    { id: "juan", nombre: "Juan Ignacio Gonzalez", corto: "Juan", rol: "Barbero" },
    { id: "matias", nombre: "Matías Rios", corto: "Matías", rol: "Barbero" },
    { id: "mauro", nombre: "Mauro Ortiz", corto: "Mauro", rol: "Barbero" },
    { id: "nacho", nombre: "Nacho Labat", corto: "Nacho", rol: "Barbero" },
    { id: "victor", nombre: "Víctor Ilparruchiere", corto: "Víctor", rol: "Barbero" },
  ],

  /* Reseñas reales copiadas de Google Maps (las elige el local).
     Para actualizarlas: cambiá nota/total y los textos. "barbero" (opcional) = id del equipo. */
  resenas: {
    nota: 4.6,
    total: 888,
    url: "https://www.google.com/maps/search/?api=1&query=Sal%C3%B3n%20Berl%C3%ADn%20Gurruchaga%201481%20Palermo",
    items: [
      { nombre: "María José M.", fecha: "Julio 2026", estrellas: 5,
        texto: "El salón Berlín tiene una onda muy cool: está muy bien ambientado y cuenta con un barcito muy lindo que hace que la experiencia sea aún más agradable.\n\nPero lo más importante es la calidad humana y profesional del equipo. El barbero que le cortó el pelo a nuestro hijo Fermín (lamentablemente no sabemos su nombre) hizo un trabajo excelente: el corte quedó impecable y, además, fue muy amable y cálido conversando con él durante todo el proceso.\n\nLa verdad es que pasamos un muy lindo rato. ¡Muchas gracias!" },
      { nombre: "Guido C.", fecha: "Julio 2026", estrellas: 5, barbero: "damian",
        texto: "Dami, un genio siempre con buena onda y desplegando su magia en las tijeras!\nChueco, siempre dispuesto y luciendo un bigote digno de una barberia TOP!\nGenios! Ademas siempre bien musicalizado!" },
      { nombre: "Nicolas H.", fecha: "Septiembre 2026", estrellas: 5, barbero: "matias",
        texto: "Excelente servicio! Pase caminando por la puerta, entre sin saber ni tener referencias. Me cortó Matías. 10 puntos. Recomendable" },
      { nombre: "Tobias N.", fecha: "2022", estrellas: 5, barbero: "nacho",
        texto: "La mejor peluquería de Palermo. La atención es muy buena. Los turnos se respetan. La ambientación es muy buena. Siempre me atiendo con Nacho, de lo mejor! Super recomendable. Tiene descuento si pagas en efectivo. Siempre buena onda!" },
      { nombre: "Dana V.", fecha: "Noviembre 2026", estrellas: 5,
        texto: "Super recomendable. Vine a acompañar a mis amigos a que se corten el pelo y mientras esperaba me tome unos tragos. Super buena onda el de la barra." },
    ],
  },

  galeria: [
    { src: "img/fachada.jpg", alt: "Fachada de Salón Berlín con el poste de barbería" },
    { src: "img/interior.jpg", alt: "Interior del salón, sillón Chesterfield" },
    { src: "img/fachada-bn.jpg", alt: "La vereda de Gurruchaga en blanco y negro" },
  ],

  /* Dirección de la API de turnos ("/api" = el mismo sitio).
     La clave del panel NO va acá: se configura en el hosting (ADMIN_PASSWORD). */
  api: "/api",
};

/* Lo usan la web (window.SITE) y el servidor (require). No tocar. */
if (typeof module === "object" && module.exports) module.exports = SITE;
else window.SITE = SITE;
