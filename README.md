# Ejecución de esta copia (htdocs)

El trabajo de esta actualización se hizo en C:\xampp\htdocs\lujoso. La instalación local usa SQLite. Ejecuta iniciar-servidor.bat y visita http://localhost:8000/cuenta.html. La cuenta Admin ya está creada en esta computadora; su contraseña no está en el código.

El iniciador prepara una raíz pública en .runtime/public y sirve únicamente esos archivos. No depende de router.php: Windows denegó volver a escribir ese nombre. No es necesario desactivar el antivirus. Reinicia el iniciador tras modificar HTML/CSS/JS; los cambios administrativos y las fotos nuevas se publican al guardar.

Para Cloudflare, lee [cloudflare/LEEME.md](cloudflare/LEEME.md). No se ha publicado nada ni creado servicios remotos.

---

# Lujoso · Tienda en línea

Tienda con **categorías, productos, listas de precio, buscador, página por producto, "Mi pedido" (por WhatsApp o correo), cuentas y panel de administración**. Todo se administra desde el panel; no hace falta tocar código para agregar categorías, productos, precios, promociones o textos.

Funciona de tres formas (la página detecta sola cuál usar):

| Modo | Cuándo | Dónde se guarda |
|---|---|---|
| **Servidor** | XAMPP u hosting con PHP (Hostgator, cPanel…) | Base de datos MySQL (o SQLite) y fotos en `uploads/` |
| **Local** | Doble clic en `index.html` u hosting sin PHP | Solo en ese navegador (para probar) |
| **claude.ai** | Publicada como Artifact | Archivos del Artifact |

---

## 1. Inicio rápido (XAMPP)

1. Copia la carpeta del proyecto a `C:\xampp\htdocs\lujoso`.
2. Abre el panel de XAMPP y enciende **Apache** y **MySQL**.
3. Abre la tienda: **http://localhost/lujoso/**
4. Entra al panel: **http://localhost/lujoso/admin/** (o "Entrar" → usuario `Admin`, la contraseña que configuraste).
5. Revisa que todo esté bien: **http://localhost/lujoso/api/estado.php** debe decir `"bd": "ok"`.

La primera visita crea las tablas y el catálogo. En instalaciones nuevas crea Admin con la herramienta de terminal; no existe una contraseña predeterminada. **Cambia la contraseña de Admin** (Mi cuenta → Cambiar contraseña).

---

## 2. Estructura del proyecto

```
lujoso/
├── index.html            Portada: presentación, categorías, promociones, destacados, ventajas, nosotros, preguntas, contacto
├── catalogo.html         Tarjetas de categorías
├── categoria.html        UNA página para cualquier categoría (?id=frijoles) con filtros y orden
├── producto.html         Página individual de cualquier producto (?id=negro) + relacionados
├── precios.html          Listas de precios (?categoria=frijoles)
├── buscar.html           Resultados del buscador (?q=flor)
├── carrito.html          Mi pedido (se envía por WhatsApp o correo)
├── cuenta.html           Iniciar sesión / crear cuenta (?tab=registro)
├── perfil.html           Mi cuenta y cambio de contraseña
├── admin/index.html      Panel de administración (una página con secciones)
│
├── css/
│   ├── base.css          Colores, tipografía, botones, formularios, encabezado y pie (todas las páginas)
│   ├── tienda.css        Piezas y páginas de la tienda
│   └── admin.css         Panel
│
├── js/
│   ├── config.js         Fotos puestas "a mano" (opcional)
│   ├── catalogo-inicial.js  Catálogo completo; se reescribe solo al guardar en modo servidor
│   ├── core/             Lógica sin pantalla (no dibuja nada)
│   │   ├── utilidades.js   $, $$, esc, dinero, norm, avisos…
│   │   ├── modelo.js       FORMA de los datos, validación, precios, migración (★ empieza aquí)
│   │   ├── almacen.js      Modos servidor / local / claude.ai, API, subir fotos, guardar desde el panel
│   │   ├── consultas.js    Respuestas de cada página SIN servidor (espejo de api/lib/consultas.php)
│   │   ├── datos.js        Única puerta para pedir datos (Datos.inicio(), Datos.producto(id)…)
│   │   ├── sesion.js       Entrar, registrarse, salir, cambiar contraseña
│   │   ├── imagenes.js     Fotos, ajustes por sección, dibujos de respaldo e íconos
│   │   └── pedido.js       Mi pedido (carrito) y mensajes de WhatsApp/correo
│   ├── componentes/      Piezas de pantalla que se repiten
│   │   ├── encabezado.js   Encabezado, menú móvil, pie y arranque de cada página
│   │   ├── buscador.js     Buscador del encabezado
│   │   ├── tarjetas.js     Tarjetas de producto y categoría, vacíos, errores
│   │   └── lista-precios.js Tablero de precios reutilizable
│   ├── paginas/          Un archivo por página de la tienda (inicio.js, producto.js…)
│   └── admin/            Panel: admin.js (estructura) + una sección por archivo
│
├── api/                  Servidor PHP
│   ├── config.php        ★ Base de datos, cuenta Admin inicial, límites
│   ├── catalogo.php      Lecturas (GET) por página: inicio, categoría, producto, precios, buscar…
│   ├── admin.php         Guardar desde el panel (POST, solo administrador)
│   ├── auth.php          Cuentas
│   ├── subir.php         Subir fotos
│   ├── estado.php        Revisión de la instalación
│   ├── exportar.php      Descargar el catálogo (respaldo)
│   ├── lib/              bd.php (conexión y migración), modelo.php (validación), almacen.php (leer/guardar),
│   │                     consultas.php (lecturas con SQL), http.php (sesión, CSRF, JSON)
│   └── herramientas/cambiar-clave.php   Cambiar contraseñas desde la terminal
│
├── database/             Esquemas SQL (y lujoso.sqlite si usas SQLite)
├── uploads/              Fotos que sube el administrador
├── img/                  Fondo e imágenes puestas a mano
└── pruebas/              Prueba que compara el servidor contra el modo sin servidor (para desarrolladores)
```

### Cómo fluye una página

```
producto.html ─► js/paginas/producto.js ─► Datos.producto("negro")
                                              │
                ┌─────────────────────────────┴───────────────────────────┐
         modo servidor                                              modo local
   api/catalogo.php?accion=producto&id=negro          js/core/consultas.js (catálogo del navegador)
   └► api/lib/consultas.php → MySQL (solo esa fila)
                └─────────────── misma respuesta ─────────────────────────┘
                                              │
                          Tarjetas / Visual / ListaPrecios dibujan la página
```

Las páginas **no cargan el catálogo completo**: cada una pide solo lo que muestra (una categoría, un producto, los resultados del buscador). Por eso la tienda sigue rápida con cientos o miles de productos. `js/catalogo-inicial.js` solo se descarga en modo local o si el servidor no responde.

---

## 3. Modelo de datos

La forma completa está comentada al inicio de `js/core/modelo.js`. En resumen:

| Parte | Qué es | Ejemplo |
|---|---|---|
| **Categoría** | Gran grupo del catálogo, con sus **atributos** | Frijoles, Herramientas |
| **Atributo** | Dato que tienen los productos de una categoría. Tipos: `texto`, `numero` (con unidad), `opcion` (lista), `sino`. Puede ser **filtro** y/o mostrarse en la **tarjeta** | Origen, Tamaño, Marca, Material |
| **Lista de precios** | Tabla de precios de una categoría (antes "línea") | Exterior, Premium |
| **Presentación** | Fila de la lista: cantidad + unidad o un nombre | 14g, 1 kg, Pieza |
| **Grupo (columna)** | Precios compartidos: los productos de la misma columna cuestan lo mismo | Precio A, Precio B |
| **Producto** | Nombre, descripción, fotos (principal + galería), activo, destacado, disponible, atributos, extras | Negro Jamapa |
| **Variante** | Precio propio de un producto (si no usa lista), con existencia opcional | 16 oz — $189.50 — quedan 4 |
| **Extra** | Dato libre de un solo producto | Garantía: 1 año |
| **Contenido** | Textos de la tienda | Portada, promociones, preguntas… |
| **Sitio** | Nombre, lema, portada, fondo | |

**Precio de un producto** (una sola regla, `Modelo.variantesDe`):
1. Si pertenece a un **grupo** de una lista → sus presentaciones y precios salen de la lista.
2. Si no → sus **variantes** con precio propio.
3. Si no tiene ninguno → "Precio a consultar".

Los precios admiten centavos y se muestran con formato mexicano: `$2,950`, `$189.50` (`Util.dinero`).

---

## 4. Instalación y configuración

### XAMPP (tu computadora)
Ver sección 1. Configuración en `api/config.php` (ya viene lista para XAMPP: `127.0.0.1`, usuario `root`, sin contraseña, base `lujoso`).

### Hostgator / cPanel
1. En cPanel → **Bases de datos MySQL**: crea una base y un usuario con todos los permisos.
2. En `api/config.php` pon `host` = `localhost` y los datos de tu base (en Hostgator llevan prefijo: `usuariocpanel_lujoso`).
3. Sube **toda** la carpeta a `public_html/` (o a una subcarpeta).
4. Da permiso de escritura (755 o 775) a `uploads/`, `database/` y `js/` (para que se reescriba `js/catalogo-inicial.js`).
5. Abre `https://tu-sitio.com/api/estado.php` → `"bd": "ok"`.
6. Entra con `Admin` y tu contraseña y **cambia la contraseña**.

Si tu hosting ya tenía la versión anterior con la base de datos llena, no hagas nada: la migración es automática (sección 5).

### SQLite (sin MySQL)
En `api/config.php` cambia `'tipo' => 'mysql'` por `'tipo' => 'sqlite'`. Se crea sola `database/lujoso.sqlite`.

### Sin servidor
Doble clic en `index.html`. Todo funciona para probar; lo que guardes en el panel queda **solo en ese navegador**. Para llevarlo a XAMPP u hosting: Panel → Respaldo → **Descargar catálogo** y allá **Importar catálogo**.

### Nginx
Agrega a la configuración del sitio:
```nginx
location ~ ^/(database|api/lib|api/herramientas|pruebas)/ { deny all; }
location = /api/config.php { deny all; }
location ~ ^/uploads/.*\.php$ { deny all; }
location ~ \.(zip|md)$ { deny all; }
```

---

## 5. Base de datos

### Tablas (versión 2)

| Tabla | Qué guarda |
|---|---|
| `usuarios` | Cuentas (contraseña cifrada con bcrypt), rol `admin` o `cliente` |
| `ajustes_sitio` | `sitio` y `contenido` (JSON), marca `esquema = 2` |
| `categorias` | Categorías y sus atributos (JSON) |
| `listas_precio` | Listas de precio de cada categoría |
| `lista_presentaciones` | Presentaciones de cada lista |
| `grupos_precio` | Columnas de precio |
| `precios_grupo` | Precio de cada columna en cada presentación |
| `productos` | Productos; atributos, extras, galería, dibujo y ajustes de foto en JSON; `busqueda` = texto para el buscador |
| `producto_variantes` | Variantes con precio propio |

Los esquemas completos están en `database/esquema-mysql.sql` y `database/esquema-sqlite.sql`.

### Migración desde la versión anterior (automática)
La primera vez que se abre la página con el código nuevo (`api/lib/bd.php → bd_preparar`):
1. Crea las tablas nuevas.
2. Si la base tenía la versión anterior (tablas `lineas`, `linea_pesos`, `grupos`, `precios`, `frijoles`), **copia** todo a las tablas nuevas: cada línea → lista de precios de la categoría "Frijoles", cada frijol → producto con sus atributos Origen, Tamaño, Cocción e Ideal para, conservando fotos, ajustes, precios y cuentas.
3. Las tablas viejas **no se borran**: quedan como respaldo. Cuando confirmes que todo está bien, puedes eliminarlas en phpMyAdmin.
4. Reescribe `js/catalogo-inicial.js` en el formato nuevo.

Los archivos `catalogo-inicial.js` del formato anterior también se aceptan (al importar o al crear una base nueva) y se convierten solos.

### Respaldo
- Panel → Respaldo → **Descargar catálogo** (todo el catálogo en un archivo).
- En modo servidor, cada vez que guardas también se actualiza `js/catalogo-inicial.js`; las fotos están en `uploads/`. **Copiar la carpeta completa lleva todo** a otra computadora: con una base de datos vacía, se llena sola con ese archivo.
- Las cuentas de usuarios solo viven en la base de datos: respáldalas con phpMyAdmin (Exportar).

---

## 6. Panel de administración (cómo hacer cada cosa)

Entra en `admin/index.html`. El menú tiene: **Resumen, Categorías, Productos, Precios, Contenido, Apariencia, Respaldo**. Cada editor tiene abajo una barra con **Guardar**; si sales con cambios sin guardar, el panel te avisa. Cada guardado queda al instante en la tienda.

### Agregar una categoría (por ejemplo, Herramientas)
1. Categorías → **Nueva categoría**.
2. Nombre, descripción, imagen o ícono.
3. **Características de sus productos**: agrega cada dato (Marca = texto; Material = opción con "Acero, Madera"; Peso = número con unidad kg; Inalámbrico = sí/no). Marca **Filtro** para filtrar por él en la tienda y **Tarjeta** para verlo en la tarjeta del producto.
4. Guarda. Su dirección será `categoria.html?id=herramientas`.

Ocultar una categoría (botón **Visible/Oculta**) esconde también sus productos sin borrar nada. Solo se puede **eliminar** una categoría sin productos.

### Agregar un producto
1. Productos → **Agregar producto** → nombre y categoría.
2. **Fotos**: principal (se reduce y convierte a WebP sola), ajuste opcional por lugar (tarjeta, página del producto, miniaturas) y galería.
3. **Precio**: "De una lista de precios" (elige lista y columna) o "Precio propio" (variantes con precio y existencia).
4. **Características**: los campos de la categoría + **extras** libres.
5. **Crear producto**. Su dirección se crea con el nombre: `producto.html?id=martillo-truper`.

En la lista de productos: la **estrella** lo destaca en la portada, **Duplicar** crea una copia para productos parecidos, y con una categoría elegida puedes ordenar con ↑ ↓.

### Cambiar precios
- **Listas**: Precios → categoría → lista. Cambia los precios de cada columna, agrega/quita presentaciones (filas) o columnas, y mueve productos entre columnas.
- **Precio propio**: en la misma pantalla, abajo, "Productos con precio propio" permite cambiar precios y existencias de varios productos a la vez.

### Agregar una variante nueva
- Producto con precio propio: editar producto → Precio → **Agregar variante**.
- Producto de una lista: Precios → la lista → **Agregar presentación** (aparece para todos los productos de la lista).

### Agregar un tipo de atributo nuevo a una categoría
Categorías → editar → **Agregar característica**. No hace falta tocar código. (Para crear un *tipo* de dato distinto a texto/número/opción/sí-no, ver sección 10.)

### Contenido
Textos de la portada (lo escrito entre `*asteriscos*` en el título sale en dorado; `{productos}`, `{categorias}` y `{listas}` se cambian por los números reales), **promociones** (con etiqueta, imagen y enlace a una categoría, producto, lista de precios o dirección), **productos destacados**, ventajas, nosotros, preguntas frecuentes, **contacto** (el WhatsApp se usa para los pedidos), aviso de precios y pie de página.

### Apariencia
Nombre y lema de la tienda, imagen de portada con ajuste, fondo (mosaico o imagen completa), encaje general de las fotos y si el fondo se mueve.

---

## 7. Buscador

- Está en el encabezado de todas las páginas. Al escribir (espera 150 ms) busca en **todas las categorías** y muestra foto, nombre, categoría, lista y precio. ↑ ↓ para moverse, Enter para abrir, Esc para cerrar, tecla `/` para enfocarlo.
- Elegir un resultado abre `producto.html?id=…`; Enter sin elegir abre `buscar.html?q=…` con hasta 60 resultados.
- Busca en: nombre, categoría, lista de precios, descripción, valores de atributos, extras y nombres de variantes. Todas las palabras deben aparecer; no importan acentos ni mayúsculas ("canario" encuentra "Canário").
- Orden: primero los que **empiezan** con lo escrito, luego los que lo tienen en el nombre, luego el orden del catálogo.
- **Servidor**: busca con SQL en la columna `productos.busqueda` (texto ya normalizado que se actualiza al guardar el producto, su categoría o su lista), con límite de resultados. No necesita tener el catálogo cargado en la página.
- **Sin servidor**: la misma lógica en `Consultas.buscar` (JS).

---

## 8. Página de producto

`producto.html?id=…` (`js/paginas/producto.js`) muestra: galería (foto principal con su ajuste + galería), categoría, lista y columna de precio, disponibilidad, descripción, "mismo precio que", **selector de presentación/variante** (con "% menos por gramo" cuando aplica y "Agotado"/"Quedan N" según existencia), cantidad, **Agregar a mi pedido**, **Preguntar por WhatsApp** (mensaje ya escrito), características (atributos + extras + lista) y **"También te puede interesar"** (misma categoría, primero la misma lista).

## 9. Mi pedido

La tienda no cobra en línea. "Mi pedido" (`carrito.html`) junta productos, variantes y cantidades en el navegador, vuelve a pedir los **precios actuales** antes de enviar, y arma el mensaje para **WhatsApp** o **correo** (o copiarlo). Ver `js/core/pedido.js`.

---

## 10. Cómo agregar funcionalidades (para desarrolladores)

**Reglas de la arquitectura**
- Las páginas **solo** piden datos con `Datos.*` y dibujan con los componentes. Nunca leen tablas ni `localStorage` directamente.
- `js/core/consultas.js` y `api/lib/consultas.php` devuelven **exactamente** las mismas formas. Si cambias una, cambia la otra y corre la prueba de paridad (sección 11).
- `js/core/modelo.js` y `api/lib/modelo.php` validan igual. El servidor es el que manda (el navegador nunca es de confianza).
- Nada está escrito para una categoría en especial: lo específico de cada categoría son datos (atributos, respaldo, etiqueta de lista).

**Agregar un campo a los productos** (ej. "SKU")
1. `database/esquema-*.sql`: columna nueva (o guárdalo dentro de `extras`/`atributos` si no necesitas buscar por él).
2. `api/lib/modelo.php → norm_producto` y `js/core/modelo.js → normProducto`: validarlo.
3. `api/lib/almacen.php`: leerlo en `productos_de_filas` y guardarlo en `producto_insertar`/`producto_guardar`.
4. Panel: un campo en `js/admin/productos.js` con `Admin.campo({ c: "sku", … })`.
5. Mostrarlo: `js/paginas/producto.js`.
   Nota: para una base ya creada agrega la columna con `ALTER TABLE` (o una migración en `bd_preparar` subiendo `ESQUEMA_VERSION`).

**Agregar un tipo de atributo** (ej. "color")
Añádelo en `TIPOS_ATRIBUTO` (JS y PHP), en su validación (`normProducto` / `norm_producto`), en cómo se muestra (`Modelo.valorAtributo` / `valor_atributo`) y en su campo del panel (`caracteristicasHTML` en `js/admin/productos.js`, y la lista `TIPOS` de `js/admin/categorias.js`).

**Agregar una página a la tienda**
Copia la estructura de una página existente (todas comparten el mismo esqueleto), crea `js/paginas/mi-pagina.js` que llame `Layout.iniciar()` y pida sus datos con `Datos`. Si necesita datos nuevos, agrega la acción en `api/catalogo.php` + `api/lib/consultas.php` y su espejo en `js/core/consultas.js` + `js/core/datos.js`. Para que aparezca en el menú, agrégala a `PAGINAS` en `js/componentes/encabezado.js`.

**Agregar una sección al panel**
Crea `js/admin/mi-seccion.js` con `Admin.vista("mi-seccion", { titulo, icono, orden, dibujar(t, ruta) { … } })` y agrega el `<script>` en `admin/index.html`. Para guardar usa `Admin.guardar("accion", datos, boton)`; la acción se agrega en `api/admin.php` y en `OPS_LOCALES` de `js/core/almacen.js`.

**Cobrar en línea (futuro)**
Falta: tabla `pedidos` (y `pedido_renglones`), una acción en la API para crearlos desde `carrito.html` (el carrito ya junta producto, variante y cantidad), una sección "Pedidos" en el panel y un proveedor de pagos (Mercado Pago, Stripe, Conekta…) con su verificación en el servidor.

---

## 11. Pruebas

`pruebas/paridad.js` compara, para el mismo catálogo, cada respuesta de `api/catalogo.php` (MySQL) contra `js/core/consultas.js` (sin servidor): portada, categorías, cada producto, precios y varias búsquedas. Necesita Node.js 18+ y el servidor encendido:

```
node pruebas/paridad.js http://localhost/lujoso/
```

Debe terminar con `N/N respuestas idénticas`. La carpeta `pruebas/` está bloqueada al navegador.

---

## 12. Cuentas y seguridad

- Contraseñas con `password_hash` (bcrypt). Sesión con cookie `httponly` y `SameSite=Lax`, token **CSRF** en cada cambio.
- Solo el administrador puede guardar y subir fotos (se revisa en el servidor en cada petición). Todo lo que envía el panel se valida en `api/lib/modelo.php`.
- Las fotos se revisan por su contenido real, se renombran y `uploads/` no ejecuta código.
- `database/`, `api/lib/`, `api/herramientas/`, `api/config.php`, `pruebas/`, `*.zip` y `*.md` están bloqueados al navegador.
- Cambiar contraseña: en **Mi cuenta**, o desde la terminal: `php api/herramientas/cambiar-clave.php Admin NuevaClave` (si el usuario no existe, lo crea como administrador).
- Mientras el administrador siga usando la contraseña inicial de `api/config.php`, el panel muestra un aviso para cambiarla.
- Cada instalación usa su propia cookie de sesión (dos copias de la tienda en el mismo servidor no comparten sesión).
- Las fotos que ya no usa ningún producto se borran solas; al **importar** un catálogo no se borran al instante (por si necesitas volver al respaldo) sino después de 24 horas.
- En modo local las cuentas son **de prueba** (se guardan en el navegador).

---

## 13. Problemas comunes

| Problema | Solución |
|---|---|
| Arriba sale "No se pudo conectar con la base de datos" | Enciende MySQL en XAMPP. Revisa `api/config.php`. Mientras tanto se muestra el catálogo del archivo. |
| El panel dice "Solo este navegador" en tu hosting | El hosting no ejecuta PHP o falta la carpeta `api/`. Abre `/api/estado.php`. |
| "No se pudo guardar la foto" | Permiso de escritura en `uploads/`. |
| "La sesión expiró" | Recarga la página e intenta de nuevo. |
| Un producto dice "Precio a consultar" | No tiene columna de precio ni variantes: edítalo (Resumen lista los pendientes). |
| Una foto no aparece | Revisa la ruta (mayúsculas y extensión). La consola (F12) dice qué archivo falta; mientras tanto se muestra el respaldo. |
| Olvidé la contraseña de Admin | `php api/herramientas/cambiar-clave.php Admin NuevaClave` |
| Empezar de cero (SQLite) | Borra `database/lujoso.sqlite`. |

---

## 14. Limitaciones conocidas

- No hay cobro en línea ni pedidos guardados en la base (sección 10).
- Las direcciones son `producto.html?id=…` (funcionan sin servidor). Direcciones "bonitas" (`/producto/negro`) y mejor SEO requerirían reglas del servidor o generar las páginas en PHP.
- La página de una categoría trae todos sus productos visibles de una vez (y los dibuja de 24 en 24). Para categorías con muchos miles de productos convendría paginar también en el servidor (`api/catalogo.php?accion=categoria&pagina=…`).
- El modo claude.ai se conserva del proyecto anterior pero no se puede probar fuera de claude.ai.

## 15. Archivos de la versión anterior que ya no se usan

`js/nucleo.js`, `js/modos.js`, `js/tienda.js`, `js/cuentas.js`, `js/admin.js`, `js/inicio.js`, `js/imagenes.js`, `css/estilos.css` y `LEEME.md`. Su lógica pasó a `js/core/`, `js/componentes/`, `js/paginas/`, `js/admin/` y `css/`. Puedes borrarlos.
