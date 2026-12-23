// Testa a API do Cloudflare no runtime real (workerd) com um D1 em memória.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

const origin = 'https://mei.example.com';
const CODE = 'codigo-de-teste';
async function start(bindings = { SIGNUP_CODE: CODE }) {
  const { outputFiles } = await build({ entryPoints: ['worker/index.ts'], bundle: true, format: 'esm', target: 'es2022', write: false });
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: outputFiles[0].text, compatibilityDate: '2026-12-01', d1Databases: { DB: 'test' }, bindings,
    ratelimits: { LIMITE: { namespace_id: '1', simple: { limit: 1000, period: 60 } } } }));
  const db = await mf.getD1Database('DB');
  for (const file of readdirSync('migrations').sort()) {
    const sql = readFileSync('migrations/' + file, 'utf8').replace(/--.*$/gm, '');
    for (const statement of sql.split(';').map(s => s.trim()).filter(Boolean)) await db.prepare(statement).run();
  }
  const request = async (route, method = 'GET', data, cookie = '', company, headers = {}) => {
    const r = await mf.dispatchFetch(origin + '/api' + route, { method, headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie, ...(company ? { 'X-Company-Id': company } : {}), ...headers }, body: data === undefined ? undefined : JSON.stringify(data) });
    return { status: r.status, data: await r.json(), raw: r.headers.get('set-cookie') || '', cookie: r.headers.get('set-cookie')?.split(';')[0], headers: r.headers };
  };
  const register = (email, code = CODE) => request('/auth/register', 'POST', { name: 'Teste', email, password: 'Password123!', code });
  return { mf, db, request, register };
}

test('cadastro com código, login, sessão, senha e proteção de origem', async () => {
  const { mf, db, request, register } = await start();
  try {
    assert.equal((await request('/accounts')).status, 401);
    const plain = await mf.dispatchFetch('http://mei.example.com/', { redirect: 'manual' });
    assert.equal(plain.status, 301); assert.equal(plain.headers.get('location'), 'https://mei.example.com/');
    assert.equal((await register('a@example.com', 'errado')).status, 403);
    assert.equal((await register('a@example.com', undefined)).status, 200);
    assert.equal((await register('a@example.com')).status, 409);
    const u = await request('/auth/login', 'POST', { email: 'A@example.com', password: 'Password123!' });
    assert.equal(u.status, 200);
    assert.match(u.raw, /^__Host-mei_session=[0-9a-f]{64}; HttpOnly; Secure; SameSite=Strict; Path=\//);
    const stored = await db.prepare('SELECT * FROM users').first();
    assert.match(stored.password_hash, /^pbkdf2:100000:/);
    assert.ok(!(await db.prepare('SELECT token_hash FROM sessions').all()).results.some(s => u.cookie.includes(s.token_hash)), 'o token não fica legível no banco');
    assert.equal((await request('/auth/login', 'POST', { email: 'a@example.com', password: 'Incorrect123' })).status, 401);
    assert.equal((await request('/auth/login', 'POST', { email: 'nobody@example.com', password: 'Incorrect123' })).status, 401);
    assert.equal((await request('/auth/logout', 'POST', {}, u.cookie, undefined, { Origin: 'https://invasor.example' })).status, 403);
    const noOrigin = await mf.dispatchFetch(origin + '/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: u.cookie }, body: '{}' });
    assert.equal(noOrigin.status, 403);
    assert.equal((await request('/notes', 'PUT', { content: 'x'.repeat(1_100_000) }, u.cookie)).status, 413);
    const second = await request('/auth/login', 'POST', { email: 'a@example.com', password: 'Password123!' });
    assert.equal((await request('/auth/password', 'POST', { currentPassword: 'errada', password: 'NewPassword456!' }, u.cookie)).status, 401);
    assert.equal((await request('/auth/password', 'POST', { currentPassword: 'Password123!', password: 'NewPassword456!' }, u.cookie)).status, 200);
    assert.equal((await request('/companies', 'GET', undefined, second.cookie)).status, 401, 'trocar a senha derruba as outras sessões');
    assert.equal((await request('/auth/login', 'POST', { email: 'a@example.com', password: 'Password123!' })).status, 401);
    assert.equal((await request('/companies', 'GET', undefined, u.cookie)).status, 200);
    await db.prepare('UPDATE sessions SET expires=1').run();
    assert.equal((await request('/companies', 'GET', undefined, u.cookie)).status, 401, 'sessão vencida');
  } finally { await mf.dispose(); }
});

test('cadastro fechado sem código configurado e limite de tentativas', async () => {
  const { mf, db, request, register } = await start({});
  try {
    assert.equal((await request('/auth/session')).data.signup, 'closed');
    assert.equal((await register('a@example.com', '')).status, 403);
    const login = email => request('/auth/login', 'POST', { email, password: 'Incorrect123' });
    // Uma tentativa por e-mail já foi gasta no cadastro acima.
    const statuses = (await Promise.all(Array.from({ length: 12 }, () => login('a@example.com')))).map(r => r.status);
    assert.equal(statuses.filter(s => s === 401).length, 9, statuses.join()); assert.equal(statuses.filter(s => s === 429).length, 3);
    const others = []; for (let i = 0; i < 9; i++) others.push((await login(`b${i}@example.com`)).status);
    assert.equal(others.at(-1), 429, 'limite por IP com e-mails diferentes');
    await db.prepare('UPDATE attempts SET expires=1').run();
    assert.equal((await login('a@example.com')).status, 401, 'libera depois de um minuto');
  } finally { await mf.dispose(); }
});

test('saldos atômicos e isolamento entre empresas e usuários', async () => {
  const { mf, db, request, register } = await start();
  try {
    const { cookie, data } = await register('one@example.com');
    const a = data.user.id;
    const created = await request('/companies', 'POST', { meiName: 'B', cnpj: '11.222.333/0001-81' }, cookie);
    assert.equal(created.status, 201); const b = created.data.id;
    assert.equal((await request('/companies', 'POST', { meiName: 'C', cnpj: '11222333000181' }, cookie)).status, 409);
    assert.equal((await request('/accounts', 'GET', undefined, cookie)).status, 400);
    const outsider = await register('two@example.com');
    for (const path of ['/profile', '/notes', '/accounts', '/transactions']) assert.equal((await request(path, 'GET', undefined, outsider.cookie, b)).status, 404);
    for (const path of ['/accounts', '/transactions', '/accounts/same', '/transactions/same']) assert.equal((await request(path, 'DELETE', {}, outsider.cookie, b)).status, 404);
    const account = { id: 'same', name: 'Banco', balance: 100, color: 'bg-blue-600' };
    for (const c of [a, b]) assert.equal((await request('/accounts', 'PUT', account, cookie, c)).status, 200);
    await request('/accounts', 'PUT', { ...account, id: 'a-only' }, cookie, a);
    const balance = async (c, id = 'same') => (await request('/accounts', 'GET', undefined, cookie, c)).data.find(x => x.id === id).balance;
    const tx = { id: 'same', accountId: 'same', date: '2026-11-04', description: 'Venda', amount: 25.15, type: 'INCOME', category: 'Vendas' };
    await Promise.all([request('/transactions', 'PUT', tx, cookie, a), request('/transactions', 'PUT', { ...tx, amount: 40 }, cookie, b)]);
    assert.equal(await balance(a), 125.15); assert.equal(await balance(b), 140);
    await request('/transactions', 'PUT', tx, cookie, a);
    assert.equal(await balance(a), 125.15, 'regravar não duplica o saldo');
    assert.equal((await request('/transactions', 'PUT', { ...tx, accountId: 'a-only' }, cookie, b)).status, 404);
    assert.equal(await balance(b), 140, 'edição recusada não altera o saldo');
    await request('/transactions', 'PUT', { ...tx, accountId: 'a-only' }, cookie, a);
    assert.equal(await balance(a), 100); assert.equal(await balance(a, 'a-only'), 125.15, 'mudar de conta move o valor');
    await request('/transactions', 'PUT', { ...tx, type: 'EXPENSE', amount: 10.05 }, cookie, a);
    assert.equal(await balance(a), 89.95); assert.equal(await balance(a, 'a-only'), 100);
    await request('/transactions/same', 'DELETE', {}, cookie, a);
    assert.equal(await balance(a), 100);
    await Promise.all(Array.from({ length: 10 }, (_, i) => request('/transactions', 'PUT', { ...tx, id: 'p' + i, amount: 1.1 }, cookie, a)));
    assert.equal(await balance(a), 111, 'gravações simultâneas');
    await request('/transactions', 'DELETE', {}, cookie, a);
    assert.equal(await balance(a), 100); assert.equal(await balance(b), 140);
    await request('/notes', 'PUT', { content: 'nota B' }, cookie, b);
    assert.equal((await request('/notes', 'GET', undefined, cookie, a)).data, '');
    const profile = (await request('/profile', 'GET', undefined, cookie, b)).data;
    assert.equal((await request('/profile', 'PUT', { ...profile, categories: { INCOME: ['Só B'], EXPENSE: [] }, meiLimit: 50000 }, cookie, b)).status, 200);
    const profileA = (await request('/profile', 'GET', undefined, cookie, a)).data;
    assert.equal(profileA.categories, undefined);
    assert.equal((await request('/profile', 'PUT', { ...profileA, cnpj: profile.cnpj }, cookie, a)).status, 409);
    for (const bad of [{ ...tx, date: '2026-02-30' }, { ...tx, amount: -1 }, { ...tx, type: 'X' }]) assert.equal((await request('/transactions', 'PUT', bad, cookie, b)).status, 400);
    await request('/accounts', 'DELETE', {}, cookie, b);
    assert.equal((await request('/transactions', 'GET', undefined, cookie, b)).data.length, 0);
    assert.equal((await request('/accounts', 'GET', undefined, cookie, a)).data.length, 2);
    assert.deepEqual((await db.prepare('PRAGMA foreign_key_check').all()).results, []);
  } finally { await mf.dispose(); }
});
