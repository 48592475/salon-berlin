# Turnos en Google Calendar

En el **Acceso administrador** (`tu-web.netlify.app/#admin`, o el link al pie de la página) hay una sección **Google Calendar**. Hay dos formas de usarla.

---

## Opción A: Suscripción (funciona ya, sin configurar nada)

1. Entrá al panel con tu clave.
2. Tocá **"Ver todos los turnos en Google Calendar"**.
3. Google Calendar se abre y te pregunta si querés agregar el calendario. Tocá **Agregar**.

Listo: aparece el calendario **"Turnos Salón Berlín"** con todos los turnos. Cada evento trae cliente, teléfono, link a su WhatsApp, email, servicio, barbero, precio, código y nota.

**Para cada barbero:** en "Calendario de cada barbero", cada uno toca **Agregar a Google** con su cuenta y ve solo sus turnos en el celular.

⚠️ **Limitación:** Google actualiza los calendarios suscritos cada algunas horas, así que un turno nuevo puede tardar en aparecer. Para verlo al instante, usá la opción B.

🔒 Los links tienen una clave secreta. No los publiques. Si alguna vez se filtran, cambiá `ADMIN_PASSWORD` en Netlify: se generan links nuevos y los viejos dejan de funcionar.

---

## Opción B: Sincronización instantánea (recomendada)

Cada reserva se crea en tu Google Calendar **en el momento**, con un color distinto por barbero, y cada cancelación se borra sola. Se configura una sola vez y lleva unos 10 minutos. Es gratis.

### 1. Crear el calendario
1. Entrá a https://calendar.google.com con la cuenta de Google del local.
2. A la izquierda, en **Otros calendarios**, tocá **+ → Crear calendario**.
3. Nombre: `Turnos Salón Berlín`. Zona horaria: **Buenos Aires**. Tocá **Crear calendario**.

### 2. Crear la "cuenta de servicio" (el robot que escribe los turnos)
1. Entrá a https://console.cloud.google.com con la misma cuenta y aceptá los términos si te los pide.
2. Arriba, en el selector de proyectos, tocá **Proyecto nuevo**, ponele de nombre `salon-berlin` y tocá **Crear**. Asegurate de que quede seleccionado.
3. Entrá a https://console.cloud.google.com/apis/library/calendar-json.googleapis.com y tocá **Habilitar**.
4. Entrá a https://console.cloud.google.com/iam-admin/serviceaccounts y tocá **+ Crear cuenta de servicio**.
   - Nombre: `turnos-web`
   - Tocá **Crear y continuar**, después **Listo**. No hace falta asignarle roles.
5. Tocá la cuenta que creaste → pestaña **Claves** → **Agregar clave → Crear clave nueva → JSON → Crear**.
   Se descarga un archivo `.json`. **Guardalo bien y no lo compartas.**

### 3. Compartir el calendario con el robot
1. Abrí el archivo `.json` con el Bloc de notas y copiá el valor de `"client_email"`. Es algo como `turnos-web@salon-berlin.iam.gserviceaccount.com`.
2. En Google Calendar, pasá el mouse sobre **Turnos Salón Berlín** → **⋮ → Configuración y uso compartido**.
3. En **Compartir con personas específicas**, tocá **+ Agregar personas**, pegá ese email y elegí el permiso **"Hacer cambios en eventos"**. Tocá **Enviar**.
4. Más abajo, en **Integrar el calendario**, copiá el **ID del calendario**. Es algo como `abc123...@group.calendar.google.com`.

### 4. Cargar los datos en Netlify
En Netlify, entrá a tu proyecto → **Project configuration → Environment variables** y agregá estas 3 variables (**Add a variable**):

| Key | Value |
|---|---|
| `GOOGLE_CLIENT_EMAIL` | el `client_email` del archivo `.json` |
| `GOOGLE_PRIVATE_KEY` | el `private_key` del `.json`, **completo**: desde `-----BEGIN PRIVATE KEY-----` hasta `-----END PRIVATE KEY-----\n`, sin las comillas |
| `GOOGLE_CALENDAR_ID` | el ID del calendario del paso 3 |

Después entrá a **Deploys → Trigger deploy → Deploy project** y esperá a que diga **Published**.

### 5. Probar
1. Entrá al panel de administrador. En Google Calendar tiene que decir **"● Sincronización instantánea activa"**.
2. Tocá **Probar conexión**. Tiene que aparecer: ✓ Conectado al calendario "Turnos Salón Berlín".
3. Tocá **Pasar turnos existentes** para copiar a Google los turnos que ya estaban reservados.
4. Hacé una reserva de prueba en la web: aparece en tu Google Calendar en segundos. Después cancelala.

Si usás la opción B, **no te suscribas también al calendario "todos"** de la opción A, porque verías cada turno repetido. Los calendarios por barbero sí se pueden usar igual.

### Si algo falla
- **"No se encontró el calendario"**: revisá `GOOGLE_CALENDAR_ID` y que el calendario esté compartido con el `client_email`.
- **"La cuenta de servicio no tiene permiso"**: el permiso al compartir tiene que ser "Hacer cambios en eventos", no "Ver".
- **"La clave privada no es válida"**: volvé a copiar `private_key` completa, con las líneas BEGIN y END.
- **Si Google falla, la reserva igual se guarda** y se ve en el panel. Cuando lo arregles, tocá "Pasar turnos existentes".
