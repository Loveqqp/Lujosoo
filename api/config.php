<?php
/* ============================================================================
   CONFIGURACIÓN DEL SERVIDOR  ·  api/config.php
   ----------------------------------------------------------------------------
   Único archivo del servidor que normalmente necesitas editar.

   BASE DE DATOS
   · 'mysql' (por defecto): XAMPP, Hostgator, cPanel… Ya viene listo para
     XAMPP: servidor 127.0.0.1, usuario root, sin contraseña, base "lujoso".
     Si la base de datos no existe, se crea sola (en XAMPP). En Hostgator
     créala antes en cPanel → "Bases de datos MySQL" y escribe aquí sus datos.
   · 'sqlite': no requiere instalar nada. Se crea sola en
     database/lujoso.sqlite la primera vez que se abre la página.

   ADMINISTRADOR
   · La cuenta se crea sola la primera vez con estos datos.
   · Después de crearla, cambiar la contraseña aquí NO la cambia. Para cambiarla
     usa:  php api/herramientas/cambiar-clave.php Admin TuNuevaClave
   ============================================================================ */

return [

  'bd' => [
    'tipo' => 'sqlite',                                    // 'mysql' o 'sqlite'

    // MySQL / MariaDB
    'mysql' => [
      // En XAMPP usa 127.0.0.1 (no "localhost"): en Windows "localhost" puede
      // tardar ~1 segundo extra en cada conexión. En Hostgator usa 'localhost'.
      'host'       => '127.0.0.1',
      'puerto'     => 3306,
      'base'       => 'lujoso',          // nombre de la base de datos (Hostgator: usuariocpanel_lujoso)
      'usuario'    => 'root',            // XAMPP: root          · Hostgator: usuariocpanel_admin
      'contrasena' => '',                // XAMPP: vacío         · Hostgator: la que pusiste en cPanel
      'crear_base' => true,              // crea la base si no existe (en Hostgator no hay permiso; no pasa nada)
    ],

    // SQLite: ruta del archivo (la carpeta database/ debe poder escribirse)
    'sqlite_archivo' => __DIR__ . '/../database/lujoso.sqlite',
  ],

  // Cuenta de administrador que se crea la primera vez
  'admin_inicial' => [
    'usuario'    => 'Admin',
    'nombre'     => 'Admin',
    'contrasena' => getenv('LUJOSO_ADMIN_PASSWORD') ?: '',
  ],

  // ¿Los visitantes pueden crear su propia cuenta de cliente?
  'permitir_registro' => true,

  // Fotos que sube el administrador
  'subidas' => [
    'carpeta'      => __DIR__ . '/../uploads',   // carpeta en disco (debe poder escribirse)
    'ruta_publica' => 'uploads',                 // cómo se escribe en el catálogo (relativa a index.html)
    'max_mb'       => 8,                         // tamaño máximo por foto
  ],

  // Catálogo con el que se llena la base de datos la primera vez
  'catalogo_inicial' => __DIR__ . '/../js/catalogo-inicial.js',

  // Cada vez que el administrador guarda, también se reescribe
  // js/catalogo-inicial.js con el catálogo actual. Así, si copias la carpeta
  // a otra computadora (con una base de datos nueva), arranca con tus cambios
  // y tus fotos (que están en uploads/).
  'sincronizar_codigo' => true,
];
