# Cloudflare y ejecución local

Todo se preparó en `C:\xampp\htdocs\lujoso`. No se desplegó, no se creó ninguna base remota y no se activó facturación.

## Local PHP (lo que puedes abrir ahora)

Ejecuta `iniciar-servidor.bat`; abre http://localhost:8000/cuenta.html e inicia como Admin con tu contraseña. SQLite guarda las cuentas en `database/lujoso.sqlite`. No subas ese archivo a una carpeta pública ni lo incluyas en Git.

El iniciador ejecuta `scripts/preparar-local.php` y sirve `.runtime/public`. Esta carpeta contiene solo recursos públicos y entradas controladas de la API. Los archivos PHP internos y la base quedan fuera. Windows denegó restaurar `router.php`; el iniciador ya no necesita ese archivo. No se modificó el antivirus. Tras cambiar código reinicia el iniciador. Apache de XAMPP también puede servir la carpeta original con sus reglas `.htaccess`.

## Local Cloudflare (probado)

```powershell
npm ci
npm run build
npm run migrate:local
node scripts/crear-admin.cjs
npx wrangler d1 execute DB --local --file=.wrangler/admin.sql
npm run dev
```

Abre http://localhost:8787. El script de Admin pide la contraseña sin mostrarla y guarda únicamente un hash scrypt en un archivo excluido de Git. La cuenta Admin ya fue creada también en el D1 local de esta computadora. La base PHP y D1 son instalaciones separadas; las cuentas no se copian automáticamente entre ellas.

Si npm da un error del certificado de la red, usa `$env:NODE_OPTIONS='--use-system-ca'` antes de `npm ci`. No desactives la verificación TLS.

## Preparación manual para publicar

Una carga de HTML por sí sola no instala el backend. Para conservar autenticación y perfiles debes desplegar el Worker junto con sus recursos y enlazar D1.

1. En tu cuenta de Cloudflare crea una base D1, o elige una existente después de respaldarla.
2. Copia su `database_id` en `wrangler.jsonc`, sustituyendo el identificador de ceros. Ajusta `database_name` si corresponde.
3. Ejecuta tú mismo, cuando decidas publicarlo:

```powershell
npx wrangler login
npx wrangler d1 migrations apply DB --remote
node scripts/crear-admin.cjs
npx wrangler d1 execute DB --remote --file=.wrangler/admin.sql
npm run build
npx wrangler deploy
```

La migración crea tablas de esta aplicación sin borrar tablas existentes. No es una migración automática de un backend distinto. Revisa primero los nombres si tu base ya tiene tablas `users`, `sessions` o `store_settings`.

Para llevar el catálogo que editaste en PHP a Workers, expórtalo como perfil JSON desde el panel local y luego impórtalo y aplícalo en el panel de Workers. La base de fábrica está en `database/factory-default.json` y no se reescribe al guardar. `dist/` se genera con una lista de recursos permitidos: no incluye PHP, bases de datos, hashes, documentación ni archivos de desarrollo.

Variables y bindings:

- `DB`: obligatorio, base de datos D1.
- `ASSETS`: recursos estáticos; lo configura Wrangler.
- `REGISTRO`: `true` o `false`.
- `MEDIA`: binding R2 opcional para subir fotos nuevas desde el panel. No está activado.
- `LUJOSO_ADMIN_PASSWORD`: variable de terminal opcional para generar el hash en vez de introducirlo en el asistente. No se publica como variable del Worker.

Para habilitar fotos nuevas en Workers, crea un bucket R2 manualmente si aceptas sus condiciones y añade a `wrangler.jsonc` una sección `r2_buckets` con `binding: "MEDIA"` y tu `bucket_name`. Las imágenes existentes de `img/` y `uploads/` ya se publican como recursos estáticos. Sin MEDIA el panel muestra un error claro al intentar subir fotos. No elimina fotos de perfiles ni respaldos.

## Funcionalidad entregada y límites

Se implementaron y probaron Admin, sesiones, cierre de sesión, registro por usuario, permisos de backend, administración de catálogo existente y perfiles persistentes. Los perfiles permiten selección de módulos, guardar, duplicar, editar nombre y descripción, exportar/importar JSON (2 MB), combinar por identificadores con política de conflictos, reemplazar, respaldar antes de aplicar, restaurar fábrica y recuperar respaldos. El original está protegido. Hay perfiles iniciales de apariencia habitual, Navidad y Día de las Madres; no inventan descuentos ni ventas. Se conservó la identidad visual, con colores editables y animaciones que respetan movimiento reducido.

Esta entrega no implementa todo el documento adjunto. Quedan pendientes el registro por correo y recuperación por email, Turnstile, favoritos, carrito sincronizado entre dispositivos, pedidos persistentes y sus estados, estadísticas de pedidos, editor de borradores con vista previa, edición del contenido de un perfil sin aplicarlo, exportación/importación ZIP, promociones con descuentos y calendario, acciones masivas y edición visual de orden y visibilidad de secciones. El carrito local y WhatsApp existentes se conservan: abrir WhatsApp no registra una venta.

Los perfiles y el catálogo de Workers usan instantáneas JSON versionadas en D1; no se afirma que esté implementado el esquema relacional completo de pedidos/clientes del documento. El catálogo se consulta con las mismas reglas del frontend. Para catálogos grandes sigue pendiente separar entidades y paginación. Los cambios de catálogo de Workers usan control de revisión y un batch atómico; las restauraciones PHP se realizan dentro de una transacción y no tocan usuarios.

Seguridad: PHP usa password_hash; Workers usa scrypt nativo (`N=16384,r=8,p=5`, sal aleatoria, comparación de tiempo constante), siguiendo una alternativa de memoria de [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). No se redujo el costo de las contraseñas para ajustarlo a un plan. Cookies HttpOnly y SameSite; Secure en HTTPS, token CSRF y límite de intentos de acceso. No se exportan usuarios, hashes o sesiones en perfiles. Los endpoints y recursos privados se comprobaron desde HTTP.

No se ha medido el CPU en producción. Workers Free tiene un límite de 10 ms por invocación y 100,000 peticiones al día: el hashing nativo debe validarse en tu cuenta antes de dar por aprobada la autenticación en ese plan. Las pruebas de Wrangler local no demuestran cumplimiento de ese límite. Si se excede, hace falta un servicio de autenticación externo compatible o un plan adecuado; no rebajes scrypt. No se activó ningún plan de pago.

Fuentes revisadas el 8 de diciembre de 2026:

- [Workers: límites](https://developers.cloudflare.com/workers/platform/limits/)
- [Crypto nativo en Workers](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/)
- [D1: plan gratuito](https://developers.cloudflare.com/d1/platform/pricing/) — 5 millones de filas leídas/día, 100,000 escritas/día y 5 GB totales.
- [R2: precios y cuota gratuita](https://developers.cloudflare.com/r2/pricing/) — Standard incluye 10 GB-mes, 1 millón de operaciones A y 10 millones B; los excedentes pueden generar cargos.

## Verificación

```powershell
# Define LUJOSO_TEST_PASSWORD en tu terminal; no la escribas en el repositorio.
npm test
node pruebas/cuentas.cjs
node pruebas/visual.cjs
node pruebas/cloudflare.cjs
```

Pruebas aprobadas en PHP y Wrangler local: Admin, denegación a invitados, perfiles, duplicado, rechazo de JSON inválido, importación válida, combinación, reemplazo, fábrica protegida, recuperación, conservación del catálogo y cuentas, cierre de sesión y bloqueo de archivos privados. También se probó registro de cliente, rechazo de un rol admin enviado desde el registro público, cambio de contraseña y denegación de acceso administrativo al cliente en ambos backends. Prueba visual en Chrome real sin interfaz: login y guardado/eliminación de perfil en escritorio (1440 px), móvil (390 px), sin errores JS ni desbordamiento y movimiento reducido. Capturas en `.runtime/`.

Las pruebas crean y eliminan perfiles temporales. Las aplicaciones de perfil generan respaldos y actividad reales, tal como sucede en uso normal. Conservación PHP: 20 respaldos y 100 entradas de actividad; Workers también conserva los últimos 20 respaldos y 100 registros de actividad. No hay pruebas ni cambios en tu sitio publicado.
