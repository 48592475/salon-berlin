# Publicar Salón Berlín en Netlify (gratis)

Netlify publica la web directamente desde GitHub. El plan gratuito **no pide tarjeta**, se puede usar para un negocio e incluye el almacenamiento de los turnos (Netlify Blobs), así que no hace falta crear una base de datos aparte.

## 1. Crear el sitio
1. Entrá a https://app.netlify.com/signup y tocá **Sign up with GitHub**.
2. Tocá **Add new project → Import an existing project → GitHub**. En algunas versiones dice "Add new site".
3. Autorizá a Netlify y elegí el repositorio **`salon-berlin`**.
   - Si no aparece, tocá "Configure the Netlify app on GitHub" y dale acceso a ese repositorio.
4. Netlify lee `netlify.toml` y completa todo solo. No cambies nada.
5. **Antes de publicar**, buscá **Environment variables → Add variable**:
   - Key: `ADMIN_PASSWORD`
   - Value: una clave segura para el panel de turnos, de al menos 12 caracteres
6. Tocá **Deploy**. Tarda alrededor de 1 minuto.

Si te olvidaste del paso 5, agregá la variable en **Project configuration → Environment variables** y después andá a **Deploys → Trigger deploy → Deploy project** para que se aplique.

## 2. Listo
- La web queda en una dirección como `https://salon-berlin-123.netlify.app`.
- Para cambiar el nombre, entrá a **Project configuration → Change project name** y poné, por ejemplo, `salonberlin`. La dirección pasa a ser `https://salonberlin.netlify.app`.
- El panel de turnos está en `https://TU-DIRECCION.netlify.app/#admin`.

## Límites del plan gratis
Alcanzan de sobra para una barbería: cientos de visitas y reservas por día. Si alguna vez se pasara del límite, Netlify avisa por email y el sitio se pausa hasta el mes siguiente. Nunca te cobra sin que lo autorices.

## Dominio propio (opcional)
1. Registrá el dominio en https://nic.ar (los `.com.ar` son baratos) o en otro registrador.
2. En Netlify: **Domain management → Add a domain**.
3. Copiá en tu registrador los registros DNS que te indica Netlify. El certificado HTTPS es gratis y automático.

## Hacer cambios
Editá el archivo en GitHub (por ejemplo `public/config.js` para precios, horarios o barberos), tocá **Commit changes** y Netlify vuelve a publicar solo en menos de un minuto. Los turnos guardados no se pierden.

## Ver o respaldar los turnos
Los turnos están en Netlify, en **Project → Blobs → turnos**, guardados como un archivo por día.
