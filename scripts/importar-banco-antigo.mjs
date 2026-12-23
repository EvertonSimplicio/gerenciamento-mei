// Passa UM usuário do banco local antigo, com empresas, contas e lançamentos, para o site.
// Se o e-mail já tiver conta no site, mantém a conta e a senha novas e só acrescenta os dados.
// Senão, cria a conta com a senha antiga (o site converte o hash no primeiro login).
// Uso: node scripts/importar-banco-antigo.mjs <banco.sqlite> <e-mail> <saida.sql>
// Só gera o SQL; para aplicar: npx wrangler d1 execute gerenciamento-mei-db --remote --file <saida.sql>
// O arquivo gerado tem dados financeiros: apague depois de aplicar.
import { DatabaseSync } from 'node:sqlite';
import { writeFileSync, mkdtempSync, copyFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [source, emailArg, output] = process.argv.slice(2);
if (!output) throw new Error('Informe: banco, e-mail e arquivo de saída.');
const email = emailArg.toLowerCase();
// Lê sempre uma cópia: abrir o SQLite pode alterar os arquivos -wal e -shm.
const folder = mkdtempSync(join(tmpdir(), 'mei-importar-'));
for (const end of ['', '-wal', '-shm']) if (existsSync(source + end)) copyFileSync(source + end, join(folder, 'mei.sqlite' + end));
const db = new DatabaseSync(join(folder, 'mei.sqlite'));
try {
  if (db.prepare('PRAGMA user_version').get().user_version !== 2) throw new Error('Este banco é de uma versão diferente.');
  const user = db.prepare('SELECT * FROM users WHERE lower(email)=?').get(email);
  if (!user) throw new Error('E-mail não encontrado no banco antigo.');
  const q = value => `'${String(value).replace(/'/g, "''")}'`;
  const target = `FROM users WHERE email=${q(email)}`;
  const own = json => `json_set(${q(json)},'$.userId',id)`;
  const sql = [`INSERT INTO users(id,email,password_hash,profile) SELECT ${q(user.id)},${q(email)},${q(user.password_hash)},${q(user.profile)} WHERE NOT EXISTS (SELECT 1 ${target});`]; const total = { empresas: 0, contas: 0, lancamentos: 0 };
  for (const c of db.prepare('SELECT * FROM companies WHERE user_id=? ORDER BY rowid').all(user.id)) {
    const accounts = db.prepare('SELECT * FROM accounts WHERE user_id=? AND company_id=? ORDER BY rowid').all(user.id, c.id);
    const txs = db.prepare('SELECT * FROM transactions WHERE user_id=? AND company_id=? ORDER BY rowid').all(user.id, c.id);
    if (!c.cnpj && !c.notes && !accounts.length && !txs.length) continue; // empresa inicial nunca usada
    sql.push(`INSERT INTO companies(id,user_id,profile,notes,cnpj) SELECT ${q(c.id)},id,json_set(${q(c.profile)},'$.id',id,'$.email',email),${q(c.notes)},${q(c.cnpj)} ${target};`);
    for (const a of accounts) sql.push(`INSERT INTO accounts(id,user_id,company_id,data) SELECT ${q(a.id)},id,${q(c.id)},${own(a.data)} ${target};`);
    for (const t of txs) sql.push(`INSERT INTO transactions(id,user_id,company_id,account_id,data) SELECT ${q(t.id)},id,${q(c.id)},${q(t.account_id)},${own(t.data)} ${target};`);
    total.empresas++; total.contas += accounts.length; total.lancamentos += txs.length;
  }
  // Tira a empresa inicial do cadastro novo, só se ela continuar vazia e houver outra.
  sql.push(`DELETE FROM companies WHERE user_id=(SELECT id ${target}) AND id=user_id AND cnpj='' AND notes=''
    AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.user_id=companies.user_id AND a.company_id=companies.id)
    AND (SELECT count(*) FROM companies c WHERE c.user_id=companies.user_id)>1;`);
  writeFileSync(output, sql.join('\n') + '\n');
  console.log(JSON.stringify(total));
} finally { db.close(); rmSync(folder, { recursive: true, force: true }); }
