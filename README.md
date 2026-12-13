# Salón Berlín: web + sistema de turnos

Web de la barbería con servicios, precios, equipo, galería, contacto y reservas online por barbero, más un panel de turnos para el local.

## Publicar (gratis)
Paso a paso en **[PUBLICAR-EN-NETLIFY.md](PUBLICAR-EN-NETLIFY.md)**. El repositorio ya trae `netlify.toml`, así que Netlify se configura solo.

## Estructura
```
public/             la web, que se publica tal cual
  config.js         ← TODO LO EDITABLE: datos del local, horarios, servicios, precios, barberos
  index.html, styles.css, app.js, img/
  booking-core.js   reglas de disponibilidad, compartidas entre la web y el servidor
lib/api.js          API de turnos, independiente del hosting
lib/stores.js       dónde se guardan los turnos: Netlify Blobs o un archivo JSON
lib/calendar.js     turnos como eventos de calendario y archivo .ics para suscribirse
lib/gcal.js         sincronización instantánea con Google Calendar (opcional)
netlify/functions/  la API corriendo en Netlify
server.js           servidor Node opcional, por si algún día se usa otro hosting o un VPS
```

## Google Calendar
El administrador ve todos los turnos en Google Calendar, con los datos de cada cliente. Puede suscribirse sin configurar nada o activar la sincronización instantánea. Guía: **[GOOGLE-CALENDAR.md](GOOGLE-CALENDAR.md)**.

## Cómo funcionan las reservas
- Todos los clientes comparten la misma agenda. El servidor revisa cada reserva antes de guardarla: barbero, servicio, horario de atención, duración y superposición con otros turnos.
- Si dos personas reservan el mismo horario al mismo tiempo, entra solo una. Los turnos se guardan con escrituras atómicas por día.
- El precio lo calcula el servidor según el barbero. Por ejemplo, Fernando Elo tiene precios propios.
- El cliente puede cancelar su turno desde el mismo dispositivo. El local puede cancelar cualquiera desde el panel (`/#admin`).
- La clave del panel (`ADMIN_PASSWORD`) se configura en el hosting y no aparece en la web.
- Si abrís `public/index.html` con doble clic, sin servidor, la web funciona en **modo demo** y guarda los turnos solo en ese navegador.

## Probar en tu computadora
Con Node.js instalado:
```
ADMIN_PASSWORD=una-clave npm start
```
Después abrí http://localhost:3000. Los turnos se guardan en `data/turnos.json`.

## API
| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/api/busy?from=AAAA-MM-DD&to=AAAA-MM-DD` | Horarios ocupados, sin datos personales |
| POST | `/api/bookings` | Crea un turno. Devuelve el código y un token para cancelarlo |
| DELETE | `/api/bookings/:id` | Cancela un turno. Lo puede hacer el cliente (`X-Cancel-Token`) o el admin (`Authorization: Bearer <clave>`) |
| GET | `/api/admin/bookings?date=AAAA-MM-DD&barber=` | Turnos de un día con datos del cliente (solo admin) |
| GET | `/api/admin/calendar` | Links de calendario y estado de Google Calendar (solo admin) |
| POST | `/api/admin/calendar/test` · `/sync` | Probar Google Calendar y pasar los turnos existentes (solo admin) |
| GET | `/api/calendario/<clave>/<todos\|barbero>.ics` | Calendario para suscribirse. La clave secreta sale de `ADMIN_PASSWORD` |

## Datos que faltan completar
- Horarios reales. Ahora dice lun–vie 10–20, sáb 10–18 y domingo cerrado.
- WhatsApp de cada barbero (`whatsapp: "54911..."`), Instagram y email.
- Fotos de cada barbero (`foto: "img/nombre.jpg"`, con la imagen en `public/img/`).
