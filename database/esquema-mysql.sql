-- ============================================================================
-- LUJOSO · Esquema de base de datos para MySQL / MariaDB   (versión 2)
-- ----------------------------------------------------------------------------
-- NO necesitas ejecutarlo a mano: api/lib/bd.php lo ejecuta solo la primera
-- vez (crea las tablas, carga el catálogo y la cuenta Admin). Si prefieres,
-- impórtalo en phpMyAdmin (pestaña "Importar") dentro de tu base de datos.
--
-- Tablas:
--   usuarios             cuentas de clientes y administradores
--   ajustes_sitio        clave → valor: "sitio" y "contenido" (JSON), "esquema"
--   categorias           Frijoles, Herramientas… (con sus atributos en JSON)
--   listas_precio        listas de precio de cada categoría (antes "líneas")
--   lista_presentaciones presentaciones de cada lista (14g, 1 kg, Pieza…)
--   grupos_precio        columnas de precio de cada lista
--   precios_grupo        precio de cada grupo en cada presentación
--   productos            productos (atributos, extras, galería… en JSON)
--   producto_variantes   variantes con precio propio (cuando no usa lista)
--
-- Tablas de la versión 1 (lineas, linea_pesos, grupos, precios, frijoles):
-- si existían, sus datos se copian solos a las tablas nuevas y NO se borran
-- (quedan como respaldo). Cuando confirmes que todo está bien puedes
-- eliminarlas desde phpMyAdmin.
--
-- Los "id" usan ascii_bin: distinguen mayúsculas igual que la página.
-- ============================================================================

CREATE TABLE IF NOT EXISTS usuarios (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  usuario     VARCHAR(40)  NOT NULL UNIQUE,
  nombre      VARCHAR(80)  NOT NULL,
  clave_hash  VARCHAR(255) NOT NULL,
  rol         VARCHAR(10)  NOT NULL DEFAULT 'cliente',
  creado      VARCHAR(25)  NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ajustes_sitio (
  clave  VARCHAR(40) NOT NULL PRIMARY KEY,
  valor  MEDIUMTEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categorias (
  id              VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  nombre          VARCHAR(80)  NOT NULL,
  descripcion     TEXT,
  imagen          TEXT,
  icono           VARCHAR(20)  NOT NULL DEFAULT 'caja',
  activa          TINYINT(1)   NOT NULL DEFAULT 1,
  orden           INT          NOT NULL DEFAULT 0,
  respaldo        VARCHAR(10)  NOT NULL DEFAULT 'inicial',
  etiqueta_lista  VARCHAR(30)  NOT NULL DEFAULT 'Lista',
  info            TEXT,
  atributos       MEDIUMTEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS listas_precio (
  id            VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  categoria_id  VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  nombre        VARCHAR(80) NOT NULL,
  etiqueta      VARCHAR(80),
  descripcion   TEXT,
  unidad        VARCHAR(12),
  orden         INT NOT NULL DEFAULT 0,
  INDEX idx_listas_categoria (categoria_id),
  CONSTRAINT fk_listas_categoria FOREIGN KEY (categoria_id) REFERENCES categorias(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lista_presentaciones (
  lista_id  VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id        VARCHAR(30) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  cantidad  DECIMAL(14,3) NOT NULL DEFAULT 0,
  nombre    VARCHAR(40),
  orden     INT NOT NULL DEFAULT 0,
  PRIMARY KEY (lista_id, id),
  CONSTRAINT fk_present_lista FOREIGN KEY (lista_id) REFERENCES listas_precio(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS grupos_precio (
  id        VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  lista_id  VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  nombre    VARCHAR(40),
  orden     INT NOT NULL DEFAULT 0,
  INDEX idx_grupos_lista (lista_id),
  CONSTRAINT fk_gprecio_lista FOREIGN KEY (lista_id) REFERENCES listas_precio(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS precios_grupo (
  grupo_id         VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  presentacion_id  VARCHAR(30) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  precio           DECIMAL(12,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (grupo_id, presentacion_id),
  CONSTRAINT fk_pgrupo_grupo FOREIGN KEY (grupo_id) REFERENCES grupos_precio(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS productos (
  id              VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  categoria_id    VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  nombre          VARCHAR(120) NOT NULL,
  descripcion     TEXT,
  imagen          TEXT,
  galeria         MEDIUMTEXT,
  activo          TINYINT(1) NOT NULL DEFAULT 1,
  destacado       TINYINT(1) NOT NULL DEFAULT 0,
  disponible      TINYINT(1) NOT NULL DEFAULT 1,
  orden           INT NOT NULL DEFAULT 0,
  lista_id        VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NULL,
  grupo_id        VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NULL,
  atributos       MEDIUMTEXT,
  extras          MEDIUMTEXT,
  dibujo          VARCHAR(200),
  ajustes_imagen  TEXT,
  busqueda        TEXT,
  creado          VARCHAR(25),
  actualizado     VARCHAR(25),
  INDEX idx_prod_categoria (categoria_id, activo, orden),
  INDEX idx_prod_grupo (grupo_id),
  INDEX idx_prod_lista (lista_id),
  INDEX idx_prod_destacado (destacado),
  CONSTRAINT fk_prod_categoria FOREIGN KEY (categoria_id) REFERENCES categorias(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS producto_variantes (
  producto_id  VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id           VARCHAR(30) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  nombre       VARCHAR(80) NOT NULL,
  precio       DECIMAL(12,2) NOT NULL DEFAULT 0,
  existencia   INT NULL,
  orden        INT NOT NULL DEFAULT 0,
  PRIMARY KEY (producto_id, id),
  CONSTRAINT fk_var_producto FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
