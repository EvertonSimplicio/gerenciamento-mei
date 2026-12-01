import { DatabaseSync, backup } from 'node:sqlite';
import { mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { databasePath } from './database.mjs';

if (!existsSync(databasePath)) throw new Error('Banco ainda não criado. Inicie o aplicativo primeiro.');
const directory = resolve(process.argv[2] || resolve(dirname(fileURLToPath(import.meta.url)), '../backups/manuais'));
mkdirSync(directory, {recursive:true});
const target = resolve(directory, `mei-${new Date().toISOString().replace(/[:.]/g,'-')}-${randomUUID().slice(0,8)}.sqlite`);
const db = new DatabaseSync(databasePath,{readOnly:true});
try {
  await backup(db,target);
  const copy=new DatabaseSync(target,{readOnly:true});
  try { if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok') throw new Error('Falha na integridade do backup.'); }
  finally {copy.close();}
  console.log(`Backup verificado: ${target}`);
} finally {db.close();}
