# Acesso publico e inicio automatico

O atalho `Gerenciamento MEI.lnk` na pasta Inicializar do usuario executa
`Iniciar-MEI-Automatico.ps1` em segundo plano ao entrar no Windows.
E necessario entrar na conta Everton depois de reiniciar; nao inicia antes do login.

O supervisor inicia o aplicativo em `127.0.0.1:3003` para o dominio
`https://gerenciamentomei.com.br` e o conector Cloudflare. Ele verifica os processos
a cada 10 segundos e reinicia os que encerrarem. Uma trava evita dois supervisores.
O computador precisa permanecer ligado, conectado e sem suspender.

O banco continua em `%LOCALAPPDATA%\GerenciamentoMEI\data\mei.sqlite`.
O token esta protegido com DPAPI do usuario em
`%LOCALAPPDATA%\GerenciamentoMEI\tunnel-token.dpapi`, fora do repositorio.
Os logs ficam em `%LOCALAPPDATA%\GerenciamentoMEI\logs` e sao substituidos quando
o respectivo processo reinicia. Nao mova a pasta do projeto sem atualizar o atalho.

Para desativar a inicializacao futura, remova apenas o atalho da pasta Inicializar.
O servico cloudflared que ja existia no Windows nao foi alterado.
