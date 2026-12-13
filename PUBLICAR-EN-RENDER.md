# Publicar Salón Berlín en Render

Render publica la web a partir de un repositorio de GitHub, así que son dos partes: subir el código a GitHub y conectarlo a Render.

## 1. Subir el código a GitHub (desde el navegador)
1. Creá una cuenta en https://github.com si no tenés.
2. Entrá a https://github.com/new
   - Nombre: `salon-berlin`
   - Elegí **Private**
   - Tocá **Create repository**
3. En la página que aparece, tocá **"uploading an existing file"**.
4. Descomprimí el zip y **arrastrá todo el contenido de la carpeta `salon-berlin`**, con la carpeta `img` incluida, pero no la carpeta en sí.
   Tienen que quedar `index.html`, `server.js`, `render.yaml`, etc. en la raíz del repositorio.
5. Tocá **Commit changes**.

## 2. Crear el servicio en Render
1. Creá una cuenta en https://render.com. Lo más fácil es entrar con tu cuenta de GitHub.
2. Arriba a la derecha: **New + → Blueprint**.
3. Conectá GitHub y elegí el repositorio `salon-berlin`.
4. Render lee `render.yaml` y te muestra el servicio con su disco. Te va a pedir un valor:
   - **ADMIN_PASSWORD**: inventá una clave segura para el panel, de al menos 12 caracteres.
5. Tocá **Apply**. Tarda 1 o 2 minutos.
6. Cuando diga **Live**, la web va a estar en una dirección como `https://salon-berlin.onrender.com`
   - El panel de turnos queda en `https://salon-berlin.onrender.com/#admin`

## Costo
El plan **Starter** cuesta alrededor de **USD 7 por mes**, más unos centavos por el disco de 1 GB.
Es necesario porque el plan gratuito **no tiene disco**: los turnos se borrarían cada vez que el servicio se reinicia, y además la web tarda unos 50 segundos en abrir si nadie la visitó en un rato.

## Dominio propio (opcional)
Si querés usar algo como `www.salonberlin.com.ar`:
1. Registralo en https://nic.ar o en otro registrador.
2. En Render, entrá a tu servicio → **Settings → Custom Domains** → agregá el dominio.
3. Copiá en tu registrador los registros DNS que te indica Render. El certificado HTTPS es gratis y automático.

## Hacer cambios después
Editá el archivo en GitHub (por ejemplo `config.js` para cambiar precios u horarios), tocá **Commit** y Render vuelve a publicar solo en 1 o 2 minutos.
Los turnos guardados no se pierden, porque viven en el disco y no en el código.

## Copias de seguridad
Render hace snapshots diarios del disco. También podés bajar los turnos desde el **Shell** del servicio con `cat /var/data/turnos.json`.
