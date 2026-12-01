import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync,backup} from 'node:sqlite';
import {openDatabase} from '../server/database.mjs';
import {createApp} from '../server/index.mjs';

test('migração preserva integralmente dados antigos, credenciais, sessões e vínculos; reabrir é idempotente',()=>{
 const dir=mkdtempSync(join(tmpdir(),'mei-migration-'));const path=join(dir,'old.sqlite');let db=new DatabaseSync(path);
 try {
  db.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT UNIQUE,password_hash TEXT,profile TEXT,notes TEXT);
    CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),expires INTEGER);
    CREATE TABLE accounts(id TEXT,user_id TEXT,data TEXT,PRIMARY KEY(user_id,id));
    CREATE TABLE transactions(id TEXT,user_id TEXT,account_id TEXT,data TEXT,PRIMARY KEY(user_id,id),FOREIGN KEY(user_id,account_id) REFERENCES accounts(user_id,id));
    PRAGMA user_version=1;`);
  const profile=JSON.stringify({id:'u',meiName:'Original',cnpj:'12.345.678/0001-90',categories:{INCOME:['Serviço'],EXPENSE:['Compra']},meiLimit:81000});
  db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run('u','old@example.invalid','hash-preservado',profile,'nota antiga');
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run('token','u',9999999999999);
  const account=JSON.stringify({id:'a',balance:123.45});const tx=JSON.stringify({id:'t',accountId:'a',amount:23.45});
  db.prepare('INSERT INTO accounts VALUES(?,?,?)').run('a','u',account);
  db.prepare('INSERT INTO transactions VALUES(?,?,?,?)').run('t','u','a',tx);
  db.close();db=openDatabase(path);
  assert.equal(db.prepare('SELECT profile FROM companies').get().profile,profile);
  assert.equal(db.prepare('SELECT notes FROM companies').get().notes,'nota antiga');
  assert.equal(db.prepare('SELECT cnpj FROM companies').get().cnpj,'12345678000190');
  assert.equal(db.prepare('SELECT password_hash FROM users').get().password_hash,'hash-preservado');
  assert.equal(db.prepare('SELECT token_hash FROM sessions').get().token_hash,'token');
  assert.equal(db.prepare('SELECT data FROM accounts WHERE company_id=?').get('u').data,account);
  assert.equal(db.prepare('SELECT data FROM transactions WHERE company_id=?').get('u').data,tx);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  db.close();db=openDatabase(path);
  assert.equal(db.prepare('SELECT count(*) n FROM companies').get().n,1);
  assert.equal(db.prepare('PRAGMA user_version').get().user_version,2);
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});

test('empresas: isolamento por CNPJ/usuário, duplicação, saldos, reset e backup completo',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'mei-companies-'));const db=openDatabase(join(dir,'test.sqlite'));
 const {server}=createApp({db});await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}/api`;
 const request=async(path,method='GET',data,cookie='',company='')=>{
  const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',Cookie:cookie,...(company?{'X-Company-Id':company}:{})},body:data===undefined?undefined:JSON.stringify(data)});
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
 };
 try {
  const first=await request('/auth/register','POST',{name:'Pessoa',email:'first@example.invalid',password:'Password123!'});const cookie=first.cookie;
  const a=(await request('/companies','GET',undefined,cookie)).data[0].id;
  const second=await request('/companies','POST',{meiName:'Esposa',cnpj:'12.345.678/0001-90'},cookie);assert.equal(second.status,201);const b=second.data.id;
  assert.equal((await request('/companies','POST',{meiName:'Duplicada',cnpj:'12345678000190'},cookie)).status,409);
  assert.equal((await request('/companies','POST',{meiName:'Inválida',cnpj:'123'},cookie)).status,400);
  assert.equal((await request('/accounts','GET',undefined,cookie)).status,400,'old tab cannot guess company');
  const outsider=await request('/auth/register','POST',{name:'Outro',email:'other@example.invalid',password:'Password123!'});
  for(const path of ['/profile','/notes','/accounts','/transactions']) assert.equal((await request(path,'GET',undefined,outsider.cookie,b)).status,404);
  assert.equal((await request('/accounts','PUT',{id:'x',name:'Ataque',balance:1,color:'blue'},outsider.cookie,b)).status,404);
  const account={id:'same',name:'Banco',balance:100,color:'bg-blue-600'};
  for(const c of [a,b])assert.equal((await request('/accounts','PUT',account,cookie,c)).status,200);
  await request('/accounts','PUT',{...account,id:'a-only'},cookie,a);
  const tx={id:'same',accountId:'same',date:'2026-11-04',description:'Venda',amount:25,type:'INCOME',category:'Vendas'};
  await Promise.all([request('/transactions','PUT',tx,cookie,a),request('/transactions','PUT',{...tx,amount:40},cookie,b)]);
  assert.equal((await request('/accounts','GET',undefined,cookie,a)).data[0].balance,125);
  assert.equal((await request('/accounts','GET',undefined,cookie,b)).data[0].balance,140);
  assert.equal((await request('/transactions','PUT',{...tx,accountId:'a-only'},cookie,b)).status,404);
  assert.equal((await request('/accounts','GET',undefined,cookie,b)).data[0].balance,140,'failed cross-company edit is atomic');
  await request('/notes','PUT',{content:'nota B'},cookie,b);
  assert.equal((await request('/notes','GET',undefined,cookie,a)).data,'');
  const profile=(await request('/profile','GET',undefined,cookie,b)).data;
  await request('/profile','PUT',{...profile,categories:{INCOME:['Só B'],EXPENSE:[]},meiLimit:50000},cookie,b);
  assert.equal((await request('/profile','GET',undefined,cookie,a)).data.categories,undefined);
  const profileA=(await request('/profile','GET',undefined,cookie,a)).data;
  assert.equal((await request('/profile','PUT',{...profileA,cnpj:profile.cnpj},cookie,a)).status,409);
  const target=join(dir,'backup.sqlite');await backup(db,target);const restored=openDatabase(target);
  try{assert.equal(restored.prepare('SELECT count(*) n FROM companies').get().n,3);assert.equal(restored.prepare('SELECT count(*) n FROM transactions').get().n,2);assert.deepEqual(restored.prepare('PRAGMA foreign_key_check').all(),[]);}finally{restored.close();}
  await request('/transactions','DELETE',{},cookie,b);await request('/accounts','DELETE',{},cookie,b);
  assert.equal((await request('/accounts','GET',undefined,cookie,b)).data.length,0);
  assert.equal((await request('/transactions','GET',undefined,cookie,a)).data.length,1);
  assert.equal((await request('/accounts','GET',undefined,cookie,a)).data[0].balance,125);
 }finally{await new Promise(r=>server.close(r));db.close();rmSync(dir,{recursive:true,force:true});}
});
