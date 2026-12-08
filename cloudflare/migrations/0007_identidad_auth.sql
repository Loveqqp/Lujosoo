ALTER TABLE users ADD COLUMN provider_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_provider_id ON users(provider_id) WHERE provider_id IS NOT NULL;
