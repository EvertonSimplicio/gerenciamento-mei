-- Pedidos de nova senha. O link enviado por e-mail leva o token; aqui fica só o hash dele.
CREATE TABLE password_resets (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX password_reset_user ON password_resets(user_id);
