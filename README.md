# Lumi Nails Studio

Aplicación React + Node. Instala Node.js LTS y ejecuta `INICIAR-WINDOWS.bat` (Windows) o `INICIAR-MAC.command` (Mac).
Se abre en http://localhost:3000 · Panel: http://localhost:3000/admin
**Primer acceso local de una instalación nueva:** admin@lumi.com / admin1234; cambia la contraseña desde Cuenta. En Render, la cuenta inicial se crea con `ADMIN_EMAIL` y `ADMIN_PASSWORD`.
Desde el panel puedes crear manicuristas (cada una ve su agenda), editar nombre, duración, precio y estado de los servicios, subir o eliminar fotos y bloquear horarios. Los cambios del catálogo se muestran al volver a cargar el sitio.
Para desarrollo, `npm run dev` inicia la API y Vite; abre la dirección que Vite muestra en la terminal.

## Qué incluye
- Catálogo, galería y reserva online, con validación de horarios disponibles en el servidor.
- WhatsApp con selector de país y prefijo automático (Colombia predeterminado), validación internacional del teléfono y nombres sin números.
- Reglas: lunes a sábado, 9:00-18:00; almuerzo 13:00-14:00; anticipación mínima 2 horas y máximo 60 días. Zona horaria Colombia.
- Panel con contraseñas protegidas con scrypt, sesión en cookie HttpOnly y límite de intentos.
- Recuperación de contraseña por correo: enlace de un solo uso, válido durante 30 minutos.
- En modo local, datos en `data/db.json` y fotos en `data/uploads/`: **haz copia de la carpeta `data`**. En Render, los datos se guardan en Supabase.

## Configurar correo para recuperar contraseñas

1. Copia `.env.example` como `.env` (en PowerShell: `Copy-Item .env.example .env`).
2. Completa `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` y `SMTP_FROM` con los datos de tu proveedor de correo.
3. Deja `APP_URL=http://localhost:3000` para probar localmente. En producción, usa la dirección pública HTTPS de la aplicación.
4. Reinicia el servidor para que cargue los cambios.

Para Gmail usa `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587` y `SMTP_SECURE=false`; `SMTP_USER` y la dirección de `SMTP_FROM` deben ser tu cuenta Gmail. `SMTP_PASS` debe ser una contraseña de aplicación creada en la configuración de seguridad de Google (con verificación en dos pasos), no la contraseña habitual de la cuenta. No compartas esa clave. Para otros proveedores, usa sus datos SMTP; normalmente el puerto 587 usa `SMTP_SECURE=false` y el 465 `SMTP_SECURE=true`. El archivo `.env` está excluido de Git.

Si SMTP no está configurado, la solicitud de recuperación mostrará un aviso y no enviará correos.

## Despliegue gratuito de prueba

El proyecto incluye una configuración para Render Free y Supabase Free. El servidor de Render puede dormir tras 15 minutos sin tráfico y tardar alrededor de un minuto en despertar. Supabase Free incluye 500 MB de base de datos y 1 GB de archivos, y pausa proyectos después de una semana sin actividad. Estos planes no garantizan disponibilidad para producción.

1. Crea un proyecto de Supabase y ejecuta [`supabase/schema.sql`](./supabase/schema.sql) en su SQL Editor. La tabla privada guarda las reservas y cuentas; el bucket público `gallery` guarda las fotos del sitio.
2. Crea un repositorio público nuevo y limpio para el código. **No hagas público el repositorio de desarrollo actual:** su historial contiene `data/db.json` y archivos de `data/uploads/`. `.gitignore` evita nuevos archivos, pero no borra los que ya están en el historial. No copies `.env`, `data/`, `node_modules/`, `dist/` ni `.git` al repositorio nuevo. Los datos locales se conservan en este equipo y no se migran.
3. En Render, crea un Blueprint desde ese repositorio; Render detectará [`render.yaml`](./render.yaml). Mantén el plan `Free`.
4. Completa las variables solicitadas en Render: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAIL` y `ADMIN_PASSWORD`. La contraseña inicial debe tener al menos 12 caracteres. Guarda la clave `SUPABASE_SERVICE_ROLE_KEY` solo en Render; nunca en el frontend ni en GitHub.
5. Render proporciona la dirección HTTPS automáticamente para los enlaces de recuperación. Si usas otro dominio, configura `APP_URL` en Render. Para habilitar recuperación por correo, añade allí las variables SMTP descritas arriba. Configura `WHATSAPP` con el número del negocio, código de país y solo dígitos, sin `+`.

Las reservas, servicios, cuentas y datos de galería se guardan en Supabase; las fotos se alojan en su bucket. El servidor puede dormir en el plan gratuito, así que el primer acceso después de inactividad puede tardar. No incluye pagos en línea ni recordatorios automáticos.

Para un servicio de producción, usa alojamiento con disponibilidad y almacenamiento persistente garantizados.
