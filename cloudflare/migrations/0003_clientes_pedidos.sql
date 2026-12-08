ALTER TABLE users ADD COLUMN email TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(email COLLATE NOCASE) WHERE email IS NOT NULL;
CREATE TABLE IF NOT EXISTS customer_accounts (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 telefono TEXT NOT NULL DEFAULT '', direccion TEXT NOT NULL DEFAULT '',
 carrito TEXT NOT NULL DEFAULT '[]', favoritos TEXT NOT NULL DEFAULT '[]', revision INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS cart_merges (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, merge_id TEXT NOT NULL,
 PRIMARY KEY(user_id,merge_id)
);
CREATE TABLE IF NOT EXISTS orders (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
 idempotency TEXT NOT NULL, nombre TEXT NOT NULL, nota TEXT NOT NULL,
 estado TEXT NOT NULL CHECK(estado IN ('generado','pendiente','confirmado','preparacion','completado','cancelado')),
 total_centavos INTEGER NOT NULL CHECK(total_centavos>=0), creado TEXT NOT NULL, actualizado TEXT NOT NULL,
 UNIQUE(owner,idempotency)
);
CREATE INDEX IF NOT EXISTS orders_user_created ON orders(user_id,creado DESC);
CREATE INDEX IF NOT EXISTS orders_status_created ON orders(estado,creado DESC);
CREATE TABLE IF NOT EXISTS order_items (
 order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, posicion INTEGER NOT NULL,
 producto_id TEXT NOT NULL, variante_id TEXT NOT NULL, nombre TEXT NOT NULL, variante TEXT NOT NULL,
 cantidad INTEGER NOT NULL CHECK(cantidad>0), precio_centavos INTEGER NOT NULL CHECK(precio_centavos>=0),
 PRIMARY KEY(order_id,posicion)
);
CREATE INDEX IF NOT EXISTS items_product ON order_items(producto_id);
CREATE TABLE IF NOT EXISTS password_resets (
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires INTEGER NOT NULL, usado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS resets_user ON password_resets(user_id);
CREATE TABLE IF NOT EXISTS media_assets (
 id TEXT PRIMARY KEY, ruta TEXT NOT NULL UNIQUE, mime TEXT NOT NULL, bytes INTEGER NOT NULL,
 creado TEXT NOT NULL, autor TEXT NOT NULL
);
