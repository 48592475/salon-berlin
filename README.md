# Salón Berlín: web + sistema de turnos

## Cómo funciona
- `server.js` sirve la web y guarda los turnos en `data/turnos.json`. No usa librerías externas, solo Node.js 18 o más nuevo.
- Todos los clientes ven la misma agenda: si alguien reserva a las 11:00 con Fernando, ese horario aparece ocupado para los demás.
- El servidor revisa cada reserva antes de guardarla: barbero, servicio, horario de atención, duración y superposición con otros turnos. No se puede saltear desde el navegador.
- La clave del panel está guardada en el servidor, no en la web.
- Si abrís `index.html` con doble clic, sin servidor, la web funciona en **modo demo** y guarda los turnos solo en ese navegador.

## Probarlo en tu computadora
1. Instalá Node.js (https://nodejs.org).
2. En esta carpeta, ejecutá:
   ```
   ADMIN_PASSWORD=una-clave-segura npm start
   ```
   En Windows (PowerShell): `$env:ADMIN_PASSWORD="una-clave-segura"; npm start`
3. Abrí http://localhost:3000. El panel está en http://localhost:3000/#admin

## Publicarlo en internet
Paso a paso para Render: ver **PUBLICAR-EN-RENDER.md** (ya incluye `render.yaml`).

Sirve cualquier hosting que corra Node.js, por ejemplo Render, Railway, Fly.io o un VPS.
- Comando de inicio: `npm start`
- Variables de entorno:
  - `ADMIN_PASSWORD`: la clave del panel. **Obligatoria**: sin ella el panel queda deshabilitado.
  - `DATA_DIR`: carpeta donde se guardan los turnos. Tiene que estar en un **disco persistente**, porque si no, los turnos se borran cada vez que el hosting reinicia.
  - `PORT`: la suelen poner los hostings automáticamente.
- Ejemplo en Render: creá un "Web Service", agregá un "Disk" montado en `/var/data` y poné `DATA_DIR=/var/data`.
- Hacé copias de seguridad de `turnos.json` cada tanto.

## API
| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/api/busy?from=AAAA-MM-DD&to=AAAA-MM-DD` | Horarios ocupados, sin datos personales |
| POST | `/api/bookings` | Crea un turno. Devuelve el código y un token para cancelarlo |
| DELETE | `/api/bookings/:id` | Cancela un turno. Lo puede hacer el cliente (header `X-Cancel-Token`) o el admin (`Authorization: Bearer <clave>`) |
| GET | `/api/admin/bookings?date=&barber=` | Lista de turnos con datos del cliente (solo admin) |

## Archivos
- `config.js`: **todo lo editable**: datos del local, horarios, servicios, precios, barberos y fotos. Lo usan la web y el servidor; después de editarlo, reiniciá el servidor.
- `booking-core.js`: las reglas de disponibilidad, compartidas entre la web y el servidor.
- `app.js`: la interfaz. `styles.css`: el diseño. `img/`: las fotos.

## Datos que faltan completar
- Horarios reales. Ahora dice lun–vie 10–20, sáb 10–18 y domingo cerrado.
- WhatsApp de cada barbero (`whatsapp: "54911..."` en cada uno), Instagram y email.
- Fotos de cada barbero (`foto: "img/nombre.jpg"`).
