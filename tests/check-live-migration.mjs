import {DatabaseSync} from 'node:sqlite';
import {databasePath} from '../server/database.mjs';
import assert from 'node:assert/strict';
const old=new DatabaseSync(process.argv[2],{readOnly:true});const current=new DatabaseSync(databasePath,{readOnly:true});
try {
 assert.equal(current.prepare('PRAGMA user_version').get().user_version,2);
 assert.equal(current.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
 assert.deepEqual(current.prepare('PRAGMA foreign_key_check').all(),[]);
 for(const table of ['accounts','transactions']) {
  const sql=`SELECT id,user_id,data FROM ${table} ORDER BY user_id,id`;
  assert.deepEqual(current.prepare(sql).all(),old.prepare(sql).all(),`${table}: conteúdo preservado`);
 }
 const users=old.prepare('SELECT * FROM users ORDER BY id').all();
 for(const user of users) {
  assert.equal(current.prepare('SELECT password_hash FROM users WHERE id=?').get(user.id).password_hash,user.password_hash);
  const company=current.prepare('SELECT profile,notes FROM companies WHERE user_id=? AND id=?').get(user.id,user.id);
  assert.equal(company.profile,user.profile);assert.equal(company.notes,user.notes);
 }
 console.log('Migração real verificada: integridade e vínculos OK; perfis, notas, senhas, contas e lançamentos preservados.');
} finally {old.close();current.close();}
