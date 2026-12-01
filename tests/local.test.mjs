import { request as httpRequest } from 'node:http';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';
import { createApp } from '../server/index.mjs';
import { openDatabase } from '../server/database.mjs';

test('SQLite: autenticação, isolamento, saldos atômicos, persistência e backup', async()=>{
 const folder=mkdtempSync(join(tmpdir(),'mei-sqlite-'));const path=join(folder,'test.sqlite');
 let db=openDatabase(path);const {server}=createApp({db});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`;
 const request=async(route,method='GET',data,cookie='')=>{
   const r=await fetch(url+'/api'+route,{method,headers:{'Content-Type':'application/json',Cookie:cookie},body:data===undefined?undefined:JSON.stringify(data)});
   return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
 };
 try {
   assert.equal((await request('/accounts')).status,401);
   const u=await request('/auth/register','POST',{name:'Teste',email:'one@example.com',password:'Password123!'});assert.equal(u.status,200);const cookie=u.cookie;
   assert.equal((await request('/accounts','GET',undefined,cookie)).data.length,0);
   const other=await request('/auth/register','POST',{name:'Outro',email:'two@example.com',password:'Password123!'});
   assert.equal((await request('/auth/login','POST',{email:'one@example.com',password:'Incorrect123'})).status,401);
   assert.equal((await request('/accounts','PUT',{id:'a',name:'Banco',balance:100,color:'bg-blue-600'},cookie)).status,200);
   const tx={id:'t',accountId:'a',date:'2026-11-04',description:'Venda',amount:25.15,type:'INCOME'};
   assert.equal((await request('/transactions','PUT',tx,cookie)).status,200);
   assert.equal((await request('/accounts','GET',undefined,cookie)).data[0].balance,125.15);
   await request('/transactions','PUT',tx,cookie);
   assert.equal((await request('/accounts','GET',undefined,cookie)).data[0].balance,125.15,'upsert must not duplicate balance');
   assert.equal((await request('/transactions','PUT',{...tx,accountId:'missing'},cookie)).status,404);
   assert.equal((await request('/accounts','GET',undefined,cookie)).data[0].balance,125.15,'failed edit rolls back reversal');
   assert.equal((await request('/transactions','PUT',tx,other.cookie)).status,404);
   assert.equal((await request('/accounts','GET',undefined,other.cookie)).data.length,0);
   await request('/transactions','PUT',{...tx,type:'EXPENSE',amount:10.05},cookie);
   assert.equal((await request('/accounts','GET',undefined,cookie)).data[0].balance,89.95);
   await request('/transactions/t','DELETE',{},cookie);
   assert.equal((await request('/accounts','GET',undefined,cookie)).data[0].balance,100);
   await request('/notes','PUT',{content:'Persistir notas'},cookie);
   assert.equal((await request('/notes','GET',undefined,other.cookie)).data,'');
   const blocked=await fetch(url+'/api/auth/logout',{method:'POST',headers:{Origin:'https://example.org','Content-Type':'application/json',Cookie:cookie},body:'{}'});assert.equal(blocked.status,403);
   assert.equal((await request('/auth/password','POST',{currentPassword:'Password123!',password:'NewPassword456!'},cookie)).status,200);
   assert.equal((await request('/auth/login','POST',{email:'one@example.com',password:'Password123!'})).status,401);
   assert.equal((await request('/auth/login','POST',{email:'one@example.com',password:'NewPassword456!'})).status,200);
   const target=join(folder,'backup.sqlite');await backup(db,target);
   const restored=new DatabaseSync(target);
   assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
   assert.equal(restored.prepare('SELECT notes FROM companies WHERE id=?').get(u.data.user.id).notes,'Persistir notas');
   assert.equal(restored.prepare('SELECT COUNT(*) AS n FROM accounts').get().n,1);restored.close();
   await request('/auth/logout','POST',{},cookie);
   assert.equal((await request('/accounts','GET',undefined,cookie)).status,401);
   await new Promise(r=>server.close(r));db.close();db=openDatabase(path);
   assert.equal(db.prepare('SELECT notes FROM companies WHERE id=?').get(u.data.user.id).notes,'Persistir notas');
 } finally { if(server.listening) await new Promise(r=>server.close(r));db.close();rmSync(folder,{recursive:true,force:true}); }
});

function rawFetch(url, options={}) { return new Promise((resolve,reject)=>{const req=httpRequest(url,{method:options.method||'GET',headers:options.headers},res=>{res.resume();res.on('end',()=>resolve({status:res.statusCode,headers:{get:key=>Array.isArray(res.headers[key])?res.headers[key].join(';'):res.headers[key]}}));});req.on('error',reject);req.end(options.body);});}
test('publicacao HTTPS: host exato, origem obrigatoria e cookie Secure', async()=>{
 const folder=mkdtempSync(join(tmpdir(),'mei-public-'));const db=openDatabase(join(folder,'test.sqlite'));
 const {server}=createApp({db,publicOrigin:'https://mei.example.com'});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}`;
 try {
  let response=await rawFetch(url+'/api/health',{headers:{Host:'outro.example.com'}});assert.equal(response.status,403);
  const payload=JSON.stringify({name:'Teste',email:'public@example.com',password:'PublicTest123!'});
  response=await rawFetch(url+'/api/auth/register',{method:'POST',headers:{Host:'mei.example.com','Content-Type':'application/json'},body:payload});assert.equal(response.status,403);
  response=await rawFetch(url+'/api/auth/register',{method:'POST',headers:{Host:'mei.example.com',Origin:'https://invasor.example.com','Content-Type':'application/json'},body:payload});assert.equal(response.status,403);
  response=await rawFetch(url+'/api/auth/register',{method:'POST',headers:{Host:'mei.example.com',Origin:'https://mei.example.com','Content-Type':'application/json'},body:payload});assert.equal(response.status,200);
  assert.match(response.headers.get('set-cookie'),/; Secure/);assert.equal(response.headers.get('x-frame-options'),'DENY');
  assert.match(response.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 } finally {await new Promise(r=>server.close(r));db.close();rmSync(folder,{recursive:true,force:true});}
});
