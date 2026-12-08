-- ============================================================================
-- LUJOSO · Esquema de base de datos para SQLite   (versión 2)
-- ----------------------------------------------------------------------------
-- Se usa cuando api/config.php tiene 'tipo' => 'sqlite'. No necesitas
-- ejecutarlo a mano: api/lib/bd.php lo ejecuta solo y crea
-- database/lujoso.sqlite con el catálogo y la cuenta de administrador.
-- La explicación de cada tabla está en database/esquema-mysql.sql.
-- ============================================================================

CREATE TABLE IF NOT EXISTS usuarios (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario     VARCHAR(40)  NOT NULL UNIQUE COLLATE NOCASE,
  nombre      VARCHAR(80)  NOT NULL,
  clave_hash  VARCHAR(255) NOT NULL,             -- contraseña cifrada con password_hash (bcrypt)
  rol         VARCHAR(10)  NOT NULL DEFAULT 'cliente',   -- 'cliente' o 'admin'
  creado      VARCHAR(25)  NOT NULL
);

CREATE TABLE IF NOT EXISTS ajustes_sitio (
  clave  VARCHAR(40) PRIMARY KEY,                -- sitio, contenido (JSON), esquema, sembrado
  valor  TEXT
);

CREATE TABLE IF NOT EXISTS categorias (
  id              VARCHAR(40) PRIMARY KEY,
  nombre          VARCHAR(80) NOT NULL,
  descripcion     TEXT,
  imagen          TEXT,
  icono           VARCHAR(20) NOT NULL DEFAULT 'caja',
  activa          INTEGER NOT NULL DEFAULT 1,
  orden           INTEGER NOT NULL DEFAULT 0,
  respaldo        VARCHAR(10) NOT NULL DEFAULT 'inicial',   -- 'grano' (dibujo de frijol) o 'inicial'
  etiqueta_lista  VARCHAR(30) NOT NULL DEFAULT 'Lista',
  info            TEXT,
  atributos       TEXT                                      -- JSON: [{id,nombre,tipo,opciones,unidad,filtro,tarjeta}]
);

CREATE TABLE IF NOT EXISTS listas_precio (
  id            VARCHAR(40) PRIMARY KEY,
  categoria_id  VARCHAR(40) NOT NULL REFERENCES categorias(id) ON DELETE CASCADE,
  nombre        VARCHAR(80) NOT NULL,
  etiqueta      VARCHAR(80),
  descripcion   TEXT,
  unidad        VARCHAR(12),
  orden         INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lista_presentaciones (
  lista_id  VARCHAR(40) NOT NULL REFERENCES listas_precio(id) ON DELETE CASCADE,
  id        VARCHAR(30) NOT NULL,
  cantidad  NUMERIC NOT NULL DEFAULT 0,
  nombre    VARCHAR(40),
  orden     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (lista_id, id)
);

CREATE TABLE IF NOT EXISTS grupos_precio (
  id        VARCHAR(40) PRIMARY KEY,
  lista_id  VARCHAR(40) NOT NULL REFERENCES listas_precio(id) ON DELETE CASCADE,
  nombre    VARCHAR(40),
  orden     INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS precios_grupo (
  grupo_id         VARCHAR(40) NOT NULL REFERENCES grupos_precio(id) ON DELETE CASCADE,
  presentacion_id  VARCHAR(30) NOT NULL,
  precio           NUMERIC NOT NULL DEFAULT 0,
  PRIMARY KEY (grupo_id, presentacion_id)
);

CREATE TABLE IF NOT EXISTS productos (
  id              VARCHAR(40) PRIMARY KEY,
  categoria_id    VARCHAR(40) NOT NULL REFERENCES categorias(id),
  nombre          VARCHAR(120) NOT NULL,
  descripcion     TEXT,
  imagen          TEXT,
  galeria         TEXT,                          -- JSON: ["uploads/…", …]
  activo          INTEGER NOT NULL DEFAULT 1,
  destacado       INTEGER NOT NULL DEFAULT 0,
  disponible      INTEGER NOT NULL DEFAULT 1,
  orden           INTEGER NOT NULL DEFAULT 0,
  lista_id        VARCHAR(40),
  grupo_id        VARCHAR(40),
  atributos       TEXT,                          -- JSON: {idAtributo: valor}
  extras          TEXT,                          -- JSON: [{nombre, valor}]
  dibujo          VARCHAR(200),                  -- JSON: {pat,c1,c2,c3} (respaldo "grano")
  ajustes_imagen  TEXT,                          -- JSON: {tarjeta:{z,x,y,r,fit}, detalle:{…}, miniatura:{…}}
  busqueda        TEXT,                          -- texto normalizado para el buscador
  creado          VARCHAR(25),
  actualizado     VARCHAR(25)
);

CREATE TABLE IF NOT EXISTS producto_variantes (
  producto_id  VARCHAR(40) NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
  id           VARCHAR(30) NOT NULL,
  nombre       VARCHAR(80) NOT NULL,
  precio       NUMERIC NOT NULL DEFAULT 0,
  existencia   INTEGER,
  orden        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (producto_id, id)
);

CREATE INDEX IF NOT EXISTS idx_listas_categoria ON listas_precio(categoria_id);
CREATE INDEX IF NOT EXISTS idx_gprecio_lista ON grupos_precio(lista_id);
CREATE INDEX IF NOT EXISTS idx_prod_categoria ON productos(categoria_id, activo, orden);
CREATE INDEX IF NOT EXISTS idx_prod_grupo ON productos(grupo_id);
CREATE INDEX IF NOT EXISTS idx_prod_lista ON productos(lista_id);
CREATE INDEX IF NOT EXISTS idx_prod_destacado ON productos(destacado);
