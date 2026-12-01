import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const databasePath = resolve(process.env.MEI_DB_PATH || fileURLToPath(new URL('../.data/mei.sqlite', import.meta.url)));
export function openDatabase(path = databasePath) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path, { timeout: 5000 });
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
      profile TEXT NOT NULL, notes TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      data TEXT NOT NULL, PRIMARY KEY(user_id,id)
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      account_id TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(user_id,id),
      FOREIGN KEY(user_id,account_id) REFERENCES accounts(user_id,id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS transaction_account ON transactions(user_id,account_id);
    CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
    `);
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > 2) { db.close(); throw new Error('Banco criado por uma versão mais recente do aplicativo.'); }
  if (version < 2) atomic(db, () => {
    db.exec(`
      CREATE TABLE companies (
        id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        profile TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', cnpj TEXT NOT NULL DEFAULT '',
        PRIMARY KEY(user_id,id)
      );
      INSERT INTO companies(id,user_id,profile,notes,cnpj)
        SELECT id,id,profile,notes,upper(replace(replace(replace(coalesce(json_extract(profile,'$.cnpj'),''),'.',''),'/',''),'-','')) FROM users;
      CREATE UNIQUE INDEX company_cnpj ON companies(user_id,cnpj) WHERE cnpj<>'';
      CREATE TABLE accounts_v2 (
        id TEXT NOT NULL, user_id TEXT NOT NULL, company_id TEXT NOT NULL, data TEXT NOT NULL,
        PRIMARY KEY(user_id,company_id,id),
        FOREIGN KEY(user_id,company_id) REFERENCES companies(user_id,id) ON DELETE CASCADE
      );
      CREATE TABLE transactions_v2 (
        id TEXT NOT NULL, user_id TEXT NOT NULL, company_id TEXT NOT NULL, account_id TEXT NOT NULL, data TEXT NOT NULL,
        PRIMARY KEY(user_id,company_id,id),
        FOREIGN KEY(user_id,company_id,account_id) REFERENCES accounts_v2(user_id,company_id,id) ON DELETE CASCADE
      );
      INSERT INTO accounts_v2 SELECT id,user_id,user_id,data FROM accounts;
      INSERT INTO transactions_v2 SELECT id,user_id,user_id,account_id,data FROM transactions;
      DROP TABLE transactions;
      DROP TABLE accounts;
      ALTER TABLE accounts_v2 RENAME TO accounts;
      ALTER TABLE transactions_v2 RENAME TO transactions;
      CREATE INDEX transaction_company_account ON transactions(user_id,company_id,account_id);
      PRAGMA user_version=2;
    `);
  });
  return db;
}

export function atomic(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const value = fn(); db.exec('COMMIT'); return value; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
