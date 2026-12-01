# Vários CNPJs na mesma conta

1. Abra o aplicativo e entre com seu e-mail e senha de sempre.
2. No topo, toque em **Minhas empresas**.
3. Toque em **Adicionar empresa**, preencha o nome e o CNPJ e toque em **Cadastrar empresa**.
4. A nova empresa será selecionada. Em Ajustes, complete a razão social, endereço e limite anual.
5. Para trocar, use **Empresa selecionada**, no topo de qualquer página.

Os dados que já existiam continuam na primeira empresa. Uma nova empresa começa vazia. Contas bancárias, saldos, lançamentos, categorias, anotações, importação e exportação ficam separados. “Zerar dados” afeta apenas contas e lançamentos da empresa selecionada.

Em Relatórios, escolha o mês ou **Ano completo** e o ano. O relatório e a impressão mostram apenas a empresa selecionada. O resumo anual não envia declaração a órgãos públicos.

O login continua sendo um só. Quem conhece esse login pode acessar todas as empresas dele. Este recurso não cria acesso independente para outra pessoa.

O backup SQLite completo inclui todas as empresas. Guarde backups recentes fora do computador. Para recuperar um backup com várias empresas, utilize o instalador atualizado (versão 1.1.0 ou posterior). Backups antigos de uma única empresa são convertidos automaticamente na primeira abertura com esta versão.

## Verificação técnica

Schema 2 com migração transacional do schema 1. Chaves e vínculos incluem usuário e empresa. A API valida a empresa por sessão em toda operação; solicitações sem empresa são recusadas quando há mais de uma. Cada tela usa um cliente fixo por empresa, sem seleção global compartilhada entre abas. A troca desmonta os formulários anteriores e descarta respostas de leitura atrasadas.

Testes: migração e reabertura, credenciais e sessões preservadas, isolamento entre empresas e usuários, rejeição de CNPJ duplicado, rollback de saldos, exclusão por empresa, backup/restauração, cadastro pelo navegador, abas independentes, relatórios mensal/anual e impressão. Layout verificado em 320, 390, 768, 1024 e 1440 pixels; teclado físico de celular não testado.
