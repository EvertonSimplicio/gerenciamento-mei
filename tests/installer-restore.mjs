import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
const folder=mkdtempSync(join(tmpdir(),'mei-installer-companies-'));
const script=resolve(process.argv[2],'preparar-banco.mjs');
const run=(s,t)=>spawnSync(process.execPath,[script,s,t],{encoding:'utf8'});
try {
 const source=join(folder,'new.sqlite');const result=run('NOVO',source);assert.equal(result.status,0,result.stderr);
 let db=new DatabaseSync(source);
 try{
  db.prepare('INSERT INTO users(id,email,password_hash,profile) VALUES(?,?,?,?)').run('u','test@example.invalid','dummy','{}');
  for(const id of ['a','b']){
   db.prepare('INSERT INTO companies(id,user_id,profile,notes) VALUES(?,?,?,?)').run(id,'u','{}','nota '+id);
   db.prepare('INSERT INTO accounts(id,user_id,company_id,data) VALUES(?,?,?,?)').run('bank','u',id,JSON.stringify({balance:id==='a'?100:200}));
  }
 }finally{db.close();}
 const target=join(folder,'restored.sqlite');const restore=run(source,target);assert.equal(restore.status,0,restore.stderr);
 db=new DatabaseSync(target);
 try{assert.equal(db.prepare('SELECT count(*) n FROM companies').get().n,2);assert.equal(db.prepare("SELECT notes FROM companies WHERE id='b'").get().notes,'nota b');assert.equal(JSON.parse(db.prepare("SELECT data FROM accounts WHERE company_id='a'").get().data).balance,100);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);}finally{db.close();}
 assert.notEqual(run('NOVO',target).status,0);
 const invalid=join(folder,'invalid.sqlite');db=new DatabaseSync(invalid);db.exec('CREATE TABLE outro(id)');db.close();
 const rejected=join(folder,'rejected.sqlite');assert.notEqual(run(invalid,rejected).status,0);assert.equal(existsSync(rejected),false);
 console.log('PASS: instalador cria banco vazio, restaura duas empresas com saldos/notas separados e rejeita sobrescrita ou banco incompatível.');
}finally{rmSync(folder,{recursive:true,force:true});}
