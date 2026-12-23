// API do Gerenciamento MEI no Cloudflare Workers + D1.
// Mesmas rotas e regras de server/index.mjs (versão local).
import { scryptSync } from 'node:crypto';

interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  LIMITE: RateLimit;
  SIGNUP_CODE?: string;
  EMAIL?: SendEmail;
}
type Data = Record<string, any>;
interface UserRow { id: string; email: string; password_hash: string; profile: string }
interface CompanyRow { id: string; profile: string; notes: string; cnpj: string }

const COOKIE = '__Host-mei_session';
const WEEK = 7 * 86400;
const RESET_MINUTES = 60;
const RESET_MAX = 5; // links válidos ao mesmo tempo, para ninguém encher a caixa de entrada de outra pessoa
const SENDER = { email: 'nao-responda@gerenciamentomei.com.br', name: 'Gerenciamento MEI' };
const MAX_BODY = 1_000_000;
const ITERATIONS = 100_000; // máximo aceito pelo Workers

class HttpError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
function fail(message: string, status = 400): never { throw new HttpError(message, status); }

const hex = (value: ArrayBuffer | Uint8Array) => [...new Uint8Array(value as ArrayBuffer)].map(b => b.toString(16).padStart(2, '0')).join('');
const unhex = (value: string) => Uint8Array.from(value.match(/../g) || [], b => parseInt(b, 16));
const sha256 = (value: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
const digest = async (value: string) => hex(await sha256(value));
async function same(a: string, b: string) { return crypto.subtle.timingSafeEqual(await sha256(a), await sha256(b)); }

async function derive(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}
async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2:${ITERATIONS}:${hex(salt)}:${await derive(password, salt, ITERATIONS)}`;
}
const NO_USER = `pbkdf2:${ITERATIONS}:${'0'.repeat(32)}:${'0'.repeat(64)}`;
const isLegacy = (stored: string) => /^[0-9a-f]{32}:[0-9a-f]{128}$/.test(stored);
async function verifyPassword(password: string, stored: string) {
  const [kind, iterations, salt, hash] = stored.split(':');
  // Contas trazidas do banco local usam scrypt ("salt:hash"); viram PBKDF2 no primeiro login.
  if (isLegacy(stored)) return same(scryptSync(password, kind, 64).toString('hex'), iterations);
  if (kind !== 'pbkdf2') return false;
  return same(await derive(password, unhex(salt), Number(iterations)), hash);
}

function text(value: unknown, max = 200, required = true): string {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) fail('Campo inválido.');
  return value.trim();
}
function normalizeCnpj(value: unknown, required: boolean) {
  const clean = text(value || '', 30, required).replace(/[.\/\-\s]/g, '').toUpperCase();
  if ((required || clean) && !/^[A-Z0-9]{12}[0-9]{2}$/.test(clean)) fail('Informe um CNPJ com 14 caracteres.');
  return clean;
}
function money(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 1e10) fail('Valor inválido.');
  return Math.round(value * 100) / 100;
}
async function body(req: Request): Promise<Data> {
  const chunks: Uint8Array[] = []; let size = 0;
  if (req.body) for await (const chunk of req.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > MAX_BODY) fail('Conteúdo muito grande.', 413);
    chunks.push(chunk);
  }
  let value: unknown;
  try { value = JSON.parse(await new Blob(chunks).text() || '{}'); } catch { fail('JSON inválido.'); }
  if (!value || Array.isArray(value) || typeof value !== 'object') fail('JSON inválido.');
  return value as Data;
}

const send = (value: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(value), {
  status,
  headers: {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Strict-Transport-Security': 'max-age=31536000',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'", ...headers,
  },
});
const cookie = (token: string, age: number) => ({ 'Set-Cookie': `${COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${age}` });
const publicUser = (row: UserRow) => ({ id: row.id, email: row.email, user_metadata: { name: JSON.parse(row.profile).name } });

// Efeito de um lançamento no saldo da conta.
const DELTA = "CASE json_extract(t.data,'$.type') WHEN 'INCOME' THEN json_extract(t.data,'$.amount') ELSE -json_extract(t.data,'$.amount') END";
// Soma (sign '+') ou desfaz (sign '-') um lançamento no saldo da conta dele.
const adjust = (env: Env, sign: '+' | '-', uid: string, cid: string, id: string) => env.DB.prepare(
  `UPDATE accounts SET data=json_set(data,'$.balance',round(json_extract(data,'$.balance') ${sign}
     (SELECT ${DELTA} FROM transactions t WHERE t.user_id=?1 AND t.company_id=?2 AND t.id=?3),2))
   WHERE user_id=?1 AND company_id=?2 AND id=(SELECT account_id FROM transactions WHERE user_id=?1 AND company_id=?2 AND id=?3)`).bind(uid, cid, id);

// O limitador nativo é só um filtro barato (a contagem dele é aproximada); a contagem exata fica no D1.
async function limitAttempts(env: Env, limits: [key: string, max: number][]) {
  const blocked = () => fail('Muitas tentativas. Aguarde um minuto.', 429);
  if (!(await env.LIMITE.limit({ key: limits[0][0] })).success) blocked();
  const now = Date.now();
  const keys = await Promise.all(limits.map(([key]) => digest(key)));
  const [, ...results] = await env.DB.batch<{ count: number }>([
    env.DB.prepare('DELETE FROM attempts WHERE expires<=?').bind(now),
    ...keys.map(key => env.DB.prepare('INSERT INTO attempts(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count').bind(key, now + 60_000)),
  ]);
  if (results.some((result, i) => result.results[0].count > limits[i][1])) blocked();
}

function validEmail(value: unknown) {
  const email = text(value).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Informe um e-mail válido.');
  return email;
}
const clientIp = (req: Request) => 'ip:' + (req.headers.get('cf-connecting-ip') || 'local');

// Roda depois da resposta: nem o texto nem o tempo dela revelam se o e-mail tem conta.
async function sendReset(env: Env, mail: SendEmail, email: string, origin: string) {
  try {
    const now = Date.now();
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    const hash = await digest(token);
    const [, created] = await env.DB.batch([
      env.DB.prepare('DELETE FROM password_resets WHERE expires<=?').bind(now),
      env.DB.prepare(`INSERT INTO password_resets(token_hash,user_id,expires)
        SELECT ?1,u.id,?2 FROM users u WHERE u.email=?3 AND (SELECT count(*) FROM password_resets r WHERE r.user_id=u.id)<?4`).bind(hash, now + RESET_MINUTES * 60_000, email, RESET_MAX),
    ]);
    if (!created.meta.changes) return;
    // O token vai depois do "#": essa parte do endereço não é enviada ao servidor nem fica em registros de acesso.
    const link = `${origin}/#redefinir=${token}`;
    const notice = `O link vale por ${RESET_MINUTES} minutos e só funciona uma vez. Se você não fez este pedido, ignore este e-mail: sua senha continua a mesma.`;
    try {
      await mail.send({
        to: email, from: SENDER, subject: 'Crie uma nova senha no Gerenciamento MEI',
        text: `Olá!\n\nRecebemos um pedido para criar uma nova senha no Gerenciamento MEI. Abra este link:\n\n${link}\n\n${notice}\n`,
        html: `<!doctype html><html lang="pt-BR"><body style="font-family:Arial,sans-serif;color:#0f172a;line-height:1.5"><p>Olá!</p><p>Recebemos um pedido para criar uma nova senha no Gerenciamento MEI.</p><p><a href="${link}" style="display:inline-block;background:#2563eb;color:#ffffff;padding:12px 24px;border-radius:12px;text-decoration:none;font-weight:bold">Criar nova senha</a></p><p>Se o botão não abrir, copie este endereço no navegador:<br>${link}</p><p>${notice}</p></body></html>`,
      });
    } catch (error) {
      await env.DB.prepare('DELETE FROM password_resets WHERE token_hash=?').bind(hash).run();
      throw error;
    }
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : undefined;
    console.error(JSON.stringify({ message: 'Falha ao enviar e-mail de nova senha', code, error: error instanceof Error ? error.message : String(error) }));
  }
}

async function forgotPassword(env: Env, ctx: ExecutionContext, req: Request) {
  if (!env.EMAIL) fail('A recuperação de senha não está disponível.', 503);
  const email = validEmail((await body(req)).email);
  await limitAttempts(env, [[clientIp(req), 20], ['recuperar:' + email, 3]]);
  ctx.waitUntil(sendReset(env, env.EMAIL, email, new URL(req.url).origin));
  return send({ ok: true });
}

async function resetPassword(env: Env, req: Request) {
  const data = await body(req);
  await limitAttempts(env, [[clientIp(req), 20]]);
  const invalid = () => fail('Este link venceu ou já foi usado. Peça um novo.', 400);
  if (typeof data.token !== 'string' || !/^[0-9a-f]{64}$/.test(data.token)) invalid();
  if (typeof data.password !== 'string' || data.password.length < 8 || data.password.length > 256) fail('Use uma senha entre 8 e 256 caracteres.');
  const hash = await digest(data.token);
  const owner = "(SELECT user_id FROM password_resets WHERE token_hash=?1 AND expires>?2)";
  const now = Date.now();
  if (!await env.DB.prepare('SELECT 1 FROM password_resets WHERE token_hash=?1 AND expires>?2').bind(hash, now).first()) invalid();
  // batch é uma transação: com dois usos ao mesmo tempo, só o primeiro troca a senha.
  const [changed] = await env.DB.batch([
    env.DB.prepare(`UPDATE users SET password_hash=?3 WHERE id=${owner}`).bind(hash, now, await hashPassword(data.password)),
    env.DB.prepare(`DELETE FROM sessions WHERE user_id=${owner}`).bind(hash, now),
    env.DB.prepare(`DELETE FROM password_resets WHERE user_id=${owner}`).bind(hash, now),
  ]);
  if (!changed.meta.changes) invalid();
  return send({ ok: true }, 200, cookie('', 0));
}

async function authenticate(env: Env, req: Request, route: string) {
  const data = await body(req);
  const email = validEmail(data.email);
  const password = typeof data.password === 'string' ? data.password : '';
  if (password.length < 8 || password.length > 256) fail('A senha deve ter entre 8 e 256 caracteres.');
  await limitAttempts(env, [[clientIp(req), 20], ['email:' + email, 10]]);

  const now = Date.now();
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const session = async (uid: string) => env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)').bind(await digest(token), uid, now + WEEK * 1000);
  let user = await env.DB.prepare('SELECT * FROM users WHERE email=?').bind(email).first<UserRow>();

  if (route === '/api/auth/register') {
    // O código é conferido antes de revelar se o e-mail já existe.
    if (!env.SIGNUP_CODE) fail('O cadastro de novas contas está fechado.', 403);
    if (typeof data.code !== 'string' || data.code.length > 200 || !await same(data.code.trim(), env.SIGNUP_CODE)) fail('Código de cadastro incorreto.', 403);
    if (user) fail('Este e-mail já está cadastrado.', 409);
    const id = crypto.randomUUID();
    const profile = JSON.stringify({ id, email, name: text(data.name, 120), meiName: 'Minha MEI Digital', meiLimit: 81000 });
    user = { id, email, password_hash: await hashPassword(password), profile };
    try {
      await env.DB.batch([
        env.DB.prepare('INSERT INTO users(id,email,password_hash,profile) VALUES(?,?,?,?)').bind(id, email, user.password_hash, profile),
        env.DB.prepare('INSERT INTO companies(id,user_id,profile) VALUES(?,?,?)').bind(id, id, profile),
        await session(id),
      ]);
    } catch (error) { if (String(error).includes('UNIQUE')) fail('Este e-mail já está cadastrado.', 409); throw error; }
  } else {
    // Sem usuário, calcula o hash do mesmo jeito: o tempo de resposta não revela quais e-mails existem.
    const ok = await verifyPassword(password, user?.password_hash || NO_USER);
    if (!user || !ok) fail('E-mail ou senha inválidos.', 401);
    const statements = [env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(now), await session(user.id)];
    if (isLegacy(user.password_hash)) statements.push(env.DB.prepare('UPDATE users SET password_hash=? WHERE id=? AND password_hash=?').bind(await hashPassword(password), user.id, user.password_hash));
    await env.DB.batch(statements);
  }
  return send({ user: publicUser(user) }, 200, cookie(token, WEEK));
}

async function handle(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(req.url);
  const route = url.pathname;
  if (url.protocol === 'http:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    if (req.method !== 'GET' && req.method !== 'HEAD') fail('Use HTTPS.', 403);
    url.protocol = 'https:';
    return Response.redirect(url.href, 301);
  }
  if (route === '/') return env.ASSETS.fetch(req);
  if (!route.startsWith('/api/')) fail('Página não encontrada.', 404);
  const method = req.method;
  const reading = method === 'GET' || method === 'HEAD';
  const origin = req.headers.get('origin');
  if (origin ? origin !== url.origin : !reading) fail('Origem não permitida.', 403);
  if (!reading && req.headers.get('content-type')?.split(';')[0] !== 'application/json') fail('Envie JSON.', 415);
  if (route === '/api/health' && method === 'GET') return send({ ok: true });
  if (method === 'POST' && (route === '/api/auth/login' || route === '/api/auth/register')) return authenticate(env, req, route);
  if (method === 'POST' && route === '/api/auth/forgot') return forgotPassword(env, ctx, req);
  if (method === 'POST' && route === '/api/auth/reset') return resetPassword(env, req);

  const token = (req.headers.get('cookie') || '').split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
  const tokenHash = token ? await digest(token) : '';
  const row = token ? await env.DB.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?').bind(tokenHash, Date.now()).first<UserRow>() : null;
  if (route === '/api/auth/session' && method === 'GET') return send({ user: row ? publicUser(row) : null, signup: env.SIGNUP_CODE ? 'code' : 'closed', recovery: !!env.EMAIL });
  if (!row) fail('Entre na sua conta para continuar.', 401);
  const uid = row.id;

  if (route === '/api/auth/logout' && method === 'POST') {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(tokenHash).run();
    return send({ ok: true }, 200, cookie('', 0));
  }
  if (route === '/api/auth/password' && method === 'POST') {
    const data = await body(req);
    await limitAttempts(env, [['senha:' + uid, 10]]);
    if (typeof data.password !== 'string' || data.password.length < 8 || data.password.length > 256) fail('Use uma senha entre 8 e 256 caracteres.');
    if (typeof data.currentPassword !== 'string' || data.currentPassword.length > 256 || !await verifyPassword(data.currentPassword, row.password_hash)) fail('Senha atual incorreta.', 401);
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET password_hash=? WHERE id=?').bind(await hashPassword(data.password), uid),
      env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').bind(uid, tokenHash),
      env.DB.prepare('DELETE FROM password_resets WHERE user_id=?').bind(uid),
    ]);
    return send({ ok: true });
  }

  const owned = (await env.DB.prepare('SELECT * FROM companies WHERE user_id=? ORDER BY rowid').bind(uid).all<CompanyRow>()).results;
  if (route === '/api/companies') {
    if (method === 'GET') return send(owned.map(c => ({ ...JSON.parse(c.profile), id: c.id })));
    if (method === 'POST') {
      const data = await body(req);
      const cnpj = normalizeCnpj(data.cnpj, true);
      const id = crypto.randomUUID();
      const profile = { id: uid, email: row.email, name: JSON.parse(row.profile).name,
        meiName: text(data.meiName, 160), cnpj, razaoSocial: text(data.razaoSocial || '', 160, false), meiLimit: 81000 };
      await uniqueCnpj(env.DB.prepare('INSERT INTO companies(id,user_id,profile,cnpj) VALUES(?,?,?,?)').bind(id, uid, JSON.stringify(profile), cnpj));
      return send({ ...profile, id }, 201);
    }
  }
  const selected = req.headers.get('x-company-id');
  if (!selected && owned.length !== 1) fail('Selecione uma empresa. Atualize a página se necessário.', 400);
  const company = selected ? owned.find(c => c.id === selected) : owned[0];
  if (!company) fail('Empresa não encontrada.', 404);
  const cid = company.id;

  if (route === '/api/profile') {
    const profile = JSON.parse(company.profile);
    if (method === 'GET') return send({ ...profile, id: uid, email: row.email, companyId: cid });
    if (method === 'PUT') {
      const data = await body(req);
      profile.name = text(data.name, 120); profile.meiName = text(data.meiName, 160);
      for (const key of ['razaoSocial', 'endereco']) if (data[key] !== undefined) profile[key] = text(data[key], 500, false);
      if (data.meiLimit !== undefined) { profile.meiLimit = money(data.meiLimit); if (profile.meiLimit < 0) fail('Limite inválido.'); }
      if (data.categories !== undefined) {
        const c = data.categories;
        if (!c || !['INCOME', 'EXPENSE'].every(k => Array.isArray(c[k]) && c[k].length <= 200 && c[k].every((v: unknown) => typeof v === 'string' && v.length <= 120))) fail('Categorias inválidas.');
        profile.categories = { INCOME: c.INCOME, EXPENSE: c.EXPENSE };
      }
      profile.cnpj = data.cnpj === undefined ? company.cnpj : normalizeCnpj(data.cnpj, false);
      await uniqueCnpj(env.DB.prepare('UPDATE companies SET profile=?,cnpj=? WHERE user_id=? AND id=?').bind(JSON.stringify(profile), profile.cnpj, uid, cid));
      return send({ ...profile, id: uid, email: row.email, companyId: cid });
    }
  }
  if (route === '/api/notes') {
    if (method === 'GET') return send(company.notes);
    if (method === 'PUT') {
      const notes = text((await body(req)).content, 100_000, false);
      await env.DB.prepare('UPDATE companies SET notes=? WHERE user_id=? AND id=?').bind(notes, uid, cid).run();
      return send({ ok: true });
    }
  }

  const match = /^\/api\/(accounts|transactions)(?:\/(.+))?$/.exec(route);
  if (match) {
    const table = match[1]; // só pode ser accounts ou transactions
    let id: string | null = null;
    if (match[2]) try { id = decodeURIComponent(match[2]); } catch { fail('Endereço inválido.'); }
    if (method === 'GET' && !id) {
      const { results } = await env.DB.prepare(`SELECT data FROM ${table} WHERE user_id=? AND company_id=? ORDER BY rowid`).bind(uid, cid).all<{ data: string }>();
      return send(results.map(r => JSON.parse(r.data)));
    }
    if (method === 'PUT' && !id) {
      const data = await body(req);
      const value: Data = { id: text(data.id, 1000), userId: uid };
      if (table === 'accounts') {
        Object.assign(value, { name: text(data.name, 160), balance: money(data.balance), color: text(data.color, 80), type: data.type || 'CHECKING' });
        if (!['CHECKING', 'SAVINGS', 'CASH', 'INVESTMENT'].includes(value.type)) fail('Tipo de conta inválido.');
        await env.DB.prepare('INSERT INTO accounts(id,user_id,company_id,data) VALUES(?,?,?,?) ON CONFLICT(user_id,company_id,id) DO UPDATE SET data=excluded.data').bind(value.id, uid, cid, JSON.stringify(value)).run();
      } else {
        Object.assign(value, { accountId: text(data.accountId, 1000), date: text(data.date, 10), description: text(data.description, 500), amount: money(data.amount), type: data.type, category: text(data.category || '', 120, false), hasInvoice: data.hasInvoice === true });
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value.date) || Number.isNaN(Date.parse(value.date)) || new Date(value.date).toISOString().slice(0, 10) !== value.date || !['INCOME', 'EXPENSE'].includes(value.type) || value.amount <= 0) fail('Lançamento inválido.');
        // batch é uma transação: se a conta não existir, nada muda.
        try {
          await env.DB.batch([
            adjust(env, '-', uid, cid, value.id),
            env.DB.prepare('INSERT INTO transactions(id,user_id,company_id,account_id,data) VALUES(?,?,?,?,?) ON CONFLICT(user_id,company_id,id) DO UPDATE SET account_id=excluded.account_id,data=excluded.data').bind(value.id, uid, cid, value.accountId, JSON.stringify(value)),
            adjust(env, '+', uid, cid, value.id),
          ]);
        } catch (error) { if (String(error).includes('FOREIGN KEY')) fail('Conta não encontrada.', 404); throw error; }
      }
      return send(value);
    }
    if (method === 'DELETE') {
      const statements: D1PreparedStatement[] = [];
      if (table === 'transactions') statements.push(id ? adjust(env, '-', uid, cid, id) : env.DB.prepare(
        `UPDATE accounts SET data=json_set(data,'$.balance',round(json_extract(data,'$.balance') -
           (SELECT coalesce(sum(${DELTA}),0) FROM transactions t WHERE t.user_id=accounts.user_id AND t.company_id=accounts.company_id AND t.account_id=accounts.id),2))
         WHERE user_id=? AND company_id=?`).bind(uid, cid));
      statements.push(id
        ? env.DB.prepare(`DELETE FROM ${table} WHERE user_id=? AND company_id=? AND id=?`).bind(uid, cid, id)
        : env.DB.prepare(`DELETE FROM ${table} WHERE user_id=? AND company_id=?`).bind(uid, cid));
      await env.DB.batch(statements);
      return send({ ok: true });
    }
  }
  fail('Rota não encontrada.', 404);
}
async function uniqueCnpj(statement: D1PreparedStatement) {
  try { await statement.run(); }
  catch (error) { if (String(error).includes('UNIQUE')) fail('Este CNPJ já está cadastrado nesta conta.', 409); throw error; }
}

export default {
  async fetch(req, env, ctx) {
    try { return await handle(req, env, ctx); }
    catch (error) {
      if (error instanceof HttpError) return send({ error: error.message }, error.status);
      console.error(JSON.stringify({ message: 'Erro na API', route: new URL(req.url).pathname.split('/').slice(0, 3).join('/'), error: error instanceof Error ? error.message : String(error) }));
      return send({ error: 'Erro ao processar os dados.' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
