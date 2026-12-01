import { createServer } from 'node:http';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isIP } from 'node:net';
import { openDatabase, atomic } from './database.mjs';

const digest = value => createHash('sha256').update(value).digest('hex');
export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}
export function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(Buffer.from(hash, 'hex'), scryptSync(password, salt, 64));
}
function fail(message, status = 400) { throw Object.assign(new Error(message), { status }); }
function string(value, max = 200, required = true) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) fail('Campo inválido.');
  return value.trim();
}
function normalizeCnpj(value, required) {
  const clean = string(value || '',30,required).replace(/[.\/\-\s]/g,'').toUpperCase();
  if ((required || clean) && !/^[A-Z0-9]{12}[0-9]{2}$/.test(clean)) fail('Informe um CNPJ com 14 caracteres.');
  return clean;
}
function money(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 1e10) fail('Valor inválido.');
  return Math.round(value * 100) / 100;
}
async function body(req) {
  let text = '';
  for await (const chunk of req) { text += chunk; if (Buffer.byteLength(text) > 1_000_000) fail('Conteúdo muito grande.', 413); }
  try { const value = JSON.parse(text || '{}'); if (!value || Array.isArray(value) || typeof value !== 'object') fail('JSON inválido.'); return value; }
  catch { fail('JSON inválido.'); }
}

export function createApp({ db = openDatabase(), staticRoot = resolve('dist'), publicOrigin = process.env.MEI_PUBLIC_ORIGIN || '' } = {}) {
  const publicUrl = publicOrigin ? new URL(publicOrigin) : null;
  if (publicUrl && (publicUrl.protocol !== 'https:' || publicUrl.pathname !== '/' || publicUrl.search || publicUrl.hash || publicUrl.username || publicUrl.password)) throw new Error('MEI_PUBLIC_ORIGIN deve conter apenas o endereço HTTPS público.');
  const attempts = new Map();
  const read = (table, uid, cid, id) => {
    const row = db.prepare(`SELECT data FROM ${table} WHERE user_id=? AND company_id=? AND id=?`).get(uid, cid, id);
    return row ? JSON.parse(row.data) : null;
  };
  const save = (table, uid, cid, value) => {
    if (table === 'transactions') db.prepare('INSERT INTO transactions(id,user_id,company_id,account_id,data) VALUES(?,?,?,?,?) ON CONFLICT(user_id,company_id,id) DO UPDATE SET account_id=excluded.account_id,data=excluded.data').run(value.id, uid, cid, value.accountId, JSON.stringify(value));
    else db.prepare('INSERT INTO accounts(id,user_id,company_id,data) VALUES(?,?,?,?) ON CONFLICT(user_id,company_id,id) DO UPDATE SET data=excluded.data').run(value.id, uid, cid, JSON.stringify(value));
  };
  const adjust = (uid, cid, tx, multiplier) => {
    const account = read('accounts', uid, cid, tx.accountId);
    if (!account) fail('Conta não encontrada.', 404);
    account.balance = money(account.balance + multiplier * (tx.type === 'INCOME' ? tx.amount : -tx.amount));
    save('accounts', uid, cid, account);
  };
  const publicUser = row => ({ id: row.id, email: row.email, user_metadata: { name: JSON.parse(row.profile).name } });
  const server = createServer(async (req, res) => {
    const send = (value, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(value)); };
    try {
      // Still bound to loopback. Only an explicitly configured tunnel hostname is accepted.
      const host = req.headers.host || '';
      const isPublic = !!publicUrl && host === publicUrl.host;
      if (!isPublic && !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) fail('Host não permitido.', 403);
      const expectedOrigin = isPublic ? publicUrl.origin : `http://${host}`;
      if (req.headers.origin && req.headers.origin !== expectedOrigin) fail('Origem não permitida.', 403);
      if (isPublic && !['GET','HEAD'].includes(req.method) && req.headers.origin !== expectedOrigin) fail('Origem obrigatória.', 403);
      res.setHeader('X-Frame-Options','DENY');
      res.setHeader('Referrer-Policy','no-referrer');
      res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
      res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
      if (isPublic) res.setHeader('Strict-Transport-Security','max-age=31536000');
      const cookieSecurity = isPublic ? '; Secure' : '';
      const url = new URL(req.url, `http://${host}`);
      const route = url.pathname;
      if (!route.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') fail('Método não permitido.', 405);
        const name = decodeURIComponent(route === '/' ? '/index.html' : route);
        const file = resolve(staticRoot, `.${name}`);
        if (!file.startsWith(staticRoot + sep) || !existsSync(file)) fail('Página não encontrada.', 404);
        const types = { '.webmanifest':'application/manifest+json', '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png', '.woff2':'font/woff2', '.ico':'image/x-icon' };
        res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'X-Content-Type-Options':'nosniff', 'Cache-Control': extname(file) === '.html' ? 'no-cache' : 'public, max-age=3600' });
        res.end(req.method === 'HEAD' ? undefined : readFileSync(file)); return;
      }
      if (route === '/api/health' && req.method === 'GET') return send({ ok: true, database: 'sqlite' });
      if (!['GET','HEAD'].includes(req.method) && req.headers['content-type']?.split(';')[0] !== 'application/json') fail('Envie JSON.', 415);
      const token = (req.headers.cookie || '').split(';').map(s=>s.trim()).find(s=>s.startsWith('mei_session='))?.slice(12) || '';
      const row = db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?').get(digest(token), Date.now());
      if (route === '/api/auth/session' && req.method === 'GET') return send({ user: row ? publicUser(row) : null });
      if (['/api/auth/login','/api/auth/register'].includes(route) && req.method === 'POST') {
        const data = await body(req);
        const email = string(data.email).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Informe um e-mail válido.');
        const password = typeof data.password === 'string' ? data.password : '';
        if (password.length < 8 || password.length > 256) fail('A senha deve ter entre 8 e 256 caracteres.');
        const now = Date.now();
        for (const [key, entry] of attempts) if (entry.until < now) attempts.delete(key);
        const forwarded = req.headers['cf-connecting-ip'];
        const key = isPublic && typeof forwarded === 'string' && isIP(forwarded) ? forwarded : req.socket.remoteAddress;
        const entry = attempts.get(key) || { count: 0, until: now + 60_000 };
        if (entry.count >= 20) fail('Muitas tentativas. Aguarde um minuto.', 429);
        entry.count++;
        attempts.set(key, entry);
        let user = db.prepare('SELECT * FROM users WHERE email=?').get(email);
        if (route.endsWith('/register')) {
          if (user) fail('Este e-mail já está cadastrado.', 409);
          const id = randomUUID(); const name = string(data.name, 120);
          const profile = { id, email, name, meiName: 'Minha MEI Digital', meiLimit: 81000 };
          atomic(db, () => {
            db.prepare('INSERT INTO users(id,email,password_hash,profile) VALUES(?,?,?,?)').run(id, email, hashPassword(password), JSON.stringify(profile));
            db.prepare('INSERT INTO companies(id,user_id,profile) VALUES(?,?,?)').run(id,id,JSON.stringify(profile));
          });
          user = db.prepare('SELECT * FROM users WHERE id=?').get(id);
        } else if (!user || !verifyPassword(password, user.password_hash)) fail('E-mail ou senha inválidos.', 401);
        const sessionToken = randomBytes(32).toString('hex');
        db.prepare('DELETE FROM sessions WHERE expires<?').run(now);
        db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(sessionToken), user.id, now + 7*86400_000);
        res.setHeader('Set-Cookie', `mei_session=${sessionToken}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${cookieSecurity}`);
        return send({ user: publicUser(user) });
      }
      if (!row) fail('Entre na sua conta para continuar.', 401);
      const uid = row.id;
      if (route === '/api/auth/logout' && req.method === 'POST') {
        db.prepare('DELETE FROM sessions WHERE token_hash=?').run(digest(token));
        res.setHeader('Set-Cookie', `mei_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${cookieSecurity}`); return send({ ok:true });
      }
      if (route === '/api/auth/password' && req.method === 'POST') {
        const data = await body(req);
        if (typeof data.currentPassword !== 'string' || data.currentPassword.length > 256 || !verifyPassword(data.currentPassword, row.password_hash)) fail('Senha atual incorreta.', 401);
        if (typeof data.password !== 'string' || data.password.length < 8 || data.password.length > 256) fail('Use uma senha entre 8 e 256 caracteres.');
        atomic(db, () => {
          db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(data.password), uid);
          db.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').run(uid, digest(token));
        }); return send({ ok:true });
      }
      const companyView = c => ({ ...JSON.parse(c.profile), id:c.id });
      if (route === '/api/companies') {
        if (req.method === 'GET') return send(db.prepare('SELECT * FROM companies WHERE user_id=? ORDER BY rowid').all(uid).map(companyView));
        if (req.method === 'POST') {
          const data = await body(req);
          const cnpj = normalizeCnpj(data.cnpj, true);
          const id = randomUUID();
          const profile = { id:uid, email:row.email, name:JSON.parse(row.profile).name,
            meiName:string(data.meiName,160), cnpj, razaoSocial:string(data.razaoSocial || '',160,false), meiLimit:81000 };
          atomic(db, () => {
            if (db.prepare('SELECT 1 FROM companies WHERE user_id=? AND cnpj=?').get(uid,cnpj)) fail('Este CNPJ já está cadastrado nesta conta.',409);
            db.prepare('INSERT INTO companies(id,user_id,profile,cnpj) VALUES(?,?,?,?)').run(id,uid,JSON.stringify(profile),cnpj);
          });
          return send({...profile,id},201);
        }
      }
      const selected = req.headers['x-company-id'];
      const owned = db.prepare('SELECT * FROM companies WHERE user_id=? ORDER BY rowid').all(uid);
      if (!selected && owned.length !== 1) fail('Selecione uma empresa. Atualize a página se necessário.',400);
      const company = selected ? owned.find(c=>c.id===selected) : owned[0];
      if (!company) fail('Empresa não encontrada.',404);
      const cid = company.id;
      if (route === '/api/profile') {
        if (req.method === 'GET') return send({...JSON.parse(company.profile),id:uid,email:row.email,companyId:cid});
        if (req.method === 'PUT') {
          const data = await body(req); const profile = JSON.parse(db.prepare('SELECT profile FROM companies WHERE user_id=? AND id=?').get(uid,cid).profile);
          profile.name = string(data.name,120); profile.meiName = string(data.meiName,160);
          for (const key of ['razaoSocial','endereco']) if (data[key] !== undefined) profile[key] = string(data[key],500,false);
          if (data.meiLimit !== undefined) { profile.meiLimit = money(data.meiLimit); if (profile.meiLimit < 0) fail('Limite inválido.'); }
          if (data.categories !== undefined) {
            const c = data.categories;
            if (!c || !['INCOME','EXPENSE'].every(k=>Array.isArray(c[k]) && c[k].length<=200 && c[k].every(v=>typeof v==='string' && v.length<=120))) fail('Categorias inválidas.');
            profile.categories = { INCOME:c.INCOME, EXPENSE:c.EXPENSE };
          }
          const cnpj = data.cnpj === undefined ? company.cnpj : normalizeCnpj(data.cnpj,false);
          profile.cnpj = cnpj;
          atomic(db, () => {
            if (cnpj && db.prepare('SELECT 1 FROM companies WHERE user_id=? AND cnpj=? AND id<>?').get(uid,cnpj,cid)) fail('Este CNPJ já está cadastrado nesta conta.',409);
            db.prepare('UPDATE companies SET profile=?,cnpj=? WHERE user_id=? AND id=?').run(JSON.stringify(profile),cnpj,uid,cid);
          }); return send({...profile,id:uid,email:row.email,companyId:cid});
        }
      }
      if (route === '/api/notes') {
        if (req.method === 'GET') return send(company.notes);
        if (req.method === 'PUT') { const data = await body(req); const notes = string(data.content,100_000,false); db.prepare('UPDATE companies SET notes=? WHERE user_id=? AND id=?').run(notes,uid,cid); return send({ok:true}); }
      }
      const match = /^\/api\/(accounts|transactions)(?:\/(.+))?$/.exec(route);
      if (match) {
        const table = match[1]; const id = match[2] ? decodeURIComponent(match[2]) : null;
        if (req.method === 'GET' && !id) return send(db.prepare(`SELECT data FROM ${table} WHERE user_id=? AND company_id=? ORDER BY rowid`).all(uid,cid).map(r=>JSON.parse(r.data)));
        if (req.method === 'PUT' && !id) {
          const data = await body(req); const value = { id:string(data.id,1000), userId:uid };
          if (table === 'accounts') {
            Object.assign(value, { name:string(data.name,160), balance:money(data.balance), color:string(data.color,80), type:data.type || 'CHECKING' });
            if (!['CHECKING','SAVINGS','CASH','INVESTMENT'].includes(value.type)) fail('Tipo de conta inválido.');
            save(table,uid,cid,value);
          } else {
            Object.assign(value, { accountId:string(data.accountId,1000), date:string(data.date,10), description:string(data.description,500), amount:money(data.amount), type:data.type, category:string(data.category || '',120,false), hasInvoice:data.hasInvoice === true });
            if (!/^\d{4}-\d{2}-\d{2}$/.test(value.date) || Number.isNaN(Date.parse(value.date)) || new Date(value.date).toISOString().slice(0,10)!==value.date || !['INCOME','EXPENSE'].includes(value.type) || value.amount<=0) fail('Lançamento inválido.');
            atomic(db, () => { const old=read(table,uid,cid,value.id); if (old) adjust(uid,cid,old,-1); adjust(uid,cid,value,1); save(table,uid,cid,value); });
          }
          return send(value);
        }
        if (req.method === 'DELETE') {
          atomic(db, () => {
            if (table === 'transactions') {
              const txs = id ? [read(table,uid,cid,id)].filter(Boolean) : db.prepare('SELECT data FROM transactions WHERE user_id=? AND company_id=?').all(uid,cid).map(r=>JSON.parse(r.data));
              txs.forEach(tx=>adjust(uid,cid,tx,-1));
            }
            if (id) db.prepare(`DELETE FROM ${table} WHERE user_id=? AND company_id=? AND id=?`).run(uid,cid,id);
            else db.prepare(`DELETE FROM ${table} WHERE user_id=? AND company_id=?`).run(uid,cid);
          }); return send({ok:true});
        }
      }
      fail('Rota não encontrada.',404);
    } catch (error) { if (!error.status) console.error(error); send({error:error.status ? error.message : 'Erro ao processar os dados locais.'},error.status || 500); }
  });
  return { server, db };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const {server,db}=createApp();
  server.listen(Number(process.env.PORT || 3000),'127.0.0.1',()=>console.log(`Gerenciamento MEI: http://127.0.0.1:${server.address().port}`));
  server.on('error',error=>{console.error(error.message);db.close();process.exitCode=1;});
  for (const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>server.close(()=>{db.close();process.exit(0);}));
}

