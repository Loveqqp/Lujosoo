CREATE TABLE IF NOT EXISTS favorites (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 producto_id TEXT NOT NULL, creado TEXT NOT NULL,
 PRIMARY KEY(user_id,producto_id)
);
INSERT OR IGNORE INTO favorites(user_id,producto_id,creado)
 SELECT c.user_id,j.value,datetime('now') FROM customer_accounts c,json_each(c.favoritos) j;
CREATE INDEX IF NOT EXISTS favorites_created ON favorites(user_id,creado DESC);
