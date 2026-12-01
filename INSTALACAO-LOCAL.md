# Gerenciamento MEI — SQLite local

## Abrir

1. Execute **Iniciar-MEI.cmd**.
2. Mantenha a janela aberta e acesse http://127.0.0.1:3000.
3. No primeiro acesso, crie sua conta. Nao e enviado e-mail de confirmacao: o cadastro e local.

Requisito: Node.js 24 ou superior (ja instalado neste computador). Docker, WSL, Supabase e virtualizacao nao sao necessarios. O aplicativo atende apenas este computador; nao esta publicado na internet.

## Dados

O arquivo fica em `%LOCALAPPDATA%\GerenciamentoMEI\data\mei.sqlite`, fora da pasta sincronizada pelo iCloud. O banco comeca vazio e cada usuario so acessa seus proprios dados. Senhas sao armazenadas como hashes com salt; sessoes usam cookies HttpOnly. O saldo e atualizado junto com o lancamento na mesma transacao do SQLite.

Nao apague a pasta de dados. Fechar o aplicativo ou reiniciar o computador nao apaga as informacoes. As contas do antigo Supabase nao sao migradas automaticamente.

Para trocar sua senha, entre em Configuracoes > Alterar senha. A recuperacao automatica por e-mail nao existe nesta instalacao local.

## Backup

Execute **Backup-MEI.cmd**, inclusive com o aplicativo aberto. A API de backup do SQLite cria uma copia consistente e verifica sua integridade. Copias manuais ficam em `backups/manuais`, dentro da pasta do projeto no iCloud. Os backups automaticos ficam em `backups/automaticos/diarios` e `backups/automaticos/mensais`.

Para salvar em outro dispositivo:

```powershell
.\Backup-MEI.ps1 -Destino 'E:\Backups-MEI'
```

Os backups incluem usuarios, hashes de senha e dados financeiros. Guarde-os em local protegido e mantenha copia em outro disco. Nao copie apenas o arquivo mei.sqlite enquanto o servidor estiver funcionando: as gravacoes recentes podem estar no arquivo WAL.

## Restaurar

Feche o servidor antes de restaurar. Preserve a pasta de dados atual inteira como copia de seguranca. Crie uma pasta `data` nova no mesmo local e copie o backup validado para ela com o nome `mei.sqlite`. Nao misture o backup com arquivos `-wal` ou `-shm` da instalacao anterior. Inicie o aplicativo e confira suas contas e lancamentos. Os testes automatizados validam a leitura de backups em um banco separado.

## Desenvolvimento

- `npm test`: integracao real com SQLite temporario (nao usa dados pessoais).
- `npm run build`: compila o frontend.
- `npm start`: serve o aplicativo compilado e a API na porta 3000.
- Para editar com Vite: `npm run dev:api` (API em 3001) e `npm run dev` em outra janela.
- `MEI_DB_PATH` pode indicar outro arquivo de banco; `PORT` altera a porta do servidor.

Os SQLs e a pasta `supabase/` foram preservados como referencia historica e nao participam mais da inicializacao.

## Acesso publico temporario

Execute `Compartilhar-MEI.cmd` para publicar o aplicativo com o banco local atual por um Quick Tunnel da Cloudflare. O link HTTPS aparece na janela. Cada pessoa cria sua propria conta; cadastros ficam abertos a quem tiver acesso ao endereco. O banco permanece neste computador.

Mantenha o computador ligado, sem suspensao, conectado a internet, com essa janela aberta. Fechar a janela interrompe o acesso. Cada nova execucao gera um novo endereco. Este modo e temporario, para testes, sem garantia de disponibilidade; para uso continuo, configure dominio proprio e um tunel gerenciado.

A porta 3002 continua vinculada somente a 127.0.0.1; nao abra portas no roteador. O servidor aceita apenas o hostname HTTPS configurado em MEI_PUBLIC_ORIGIN, verifica Origin nas operacoes publicas e usa cookies Secure no acesso HTTPS. O banco nunca e disponibilizado como arquivo pela web.

## Backup automático diário

Foi configurada a tarefa Windows **Backups financeiros - MEI e Gastos**, às **22h**, com recuperação do horário pendente ao entrar na conta Everton. Mantém 30 cópias diárias e 12 mensais por app, com verificação de integridade SQLite. Consulte [BACKUPS-AUTOMATICOS.md](../BACKUPS-AUTOMATICOS.md) para pastas, status e recuperação.

Os backups antigos de AppData foram preservados e copiados para `backups/anteriores`. O banco em uso continua em `%LOCALAPPDATA%\GerenciamentoMEI\data\mei.sqlite`; as copias dentro do projeto permitem restaura-lo em uma nova instalacao.
