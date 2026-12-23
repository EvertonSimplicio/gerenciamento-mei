-- Mesmo modelo do banco local (schema 2), sem as etapas de conversão.
CREATE TABLE users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
  profile TEXT NOT NULL
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX session_expiry ON sessions(expires);
CREATE INDEX session_user ON sessions(user_id);
CREATE TABLE companies (
  id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  profile TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', cnpj TEXT NOT NULL DEFAULT '',
  PRIMARY KEY(user_id,id)
);
CREATE UNIQUE INDEX company_cnpj ON companies(user_id,cnpj) WHERE cnpj<>'';
CREATE TABLE accounts (
  id TEXT NOT NULL, user_id TEXT NOT NULL, company_id TEXT NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY(user_id,company_id,id),
  FOREIGN KEY(user_id,company_id) REFERENCES companies(user_id,id) ON DELETE CASCADE
);
CREATE TABLE transactions (
  id TEXT NOT NULL, user_id TEXT NOT NULL, company_id TEXT NOT NULL, account_id TEXT NOT NULL, data TEXT NOT NULL,
  PRIMARY KEY(user_id,company_id,id),
  FOREIGN KEY(user_id,company_id,account_id) REFERENCES accounts(user_id,company_id,id) ON DELETE CASCADE
);
CREATE INDEX transaction_company_account ON transactions(user_id,company_id,account_id);
