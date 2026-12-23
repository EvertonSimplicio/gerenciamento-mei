# App na internet (Cloudflare)

Endereço: https://gerenciamentomei.com.br (também responde em https://gerenciamento-mei.evertonleandro27.workers.dev)

O domínio usa uma rota do Worker sobre o registro DNS do túnel antigo. Não apague esse registro no painel da Cloudflare: sem ele, o domínio para.

O app roda no Cloudflare Workers e os dados ficam no banco D1 `gerenciamento-mei-db`, na sua conta Cloudflare.
Não depende deste computador ligado. O modo local (`Iniciar-MEI.cmd`) continua funcionando, com um banco separado: os dados dos dois não se misturam nem se sincronizam.

## Criar conta
Só cria conta quem tem o código que está em `CODIGO-DE-CADASTRO.txt` (não envie esse arquivo para o GitHub).
- Trocar o código: `npx wrangler secret put SIGNUP_CODE`
- Fechar o cadastro de vez: `npx wrangler secret delete SIGNUP_CODE` (quem já tem conta continua entrando)

## Comandos
- `npm run deploy`: publica a versão atual
- `npm run backup:nuvem`: baixa uma cópia do banco para `backups/nuvem`. O backup diário das 22h cobre só o banco local.
- `npm run dev:cloudflare`: testa no computador antes de publicar (código de cadastro local em `.dev.vars`; na primeira vez, `npx wrangler d1 migrations apply gerenciamento-mei-db --local`)
- `npm test` e `npm run test:worker`: testes das versões local e nuvem

Mudanças no banco: crie um novo arquivo em `migrations/` e rode `npx wrangler d1 migrations apply gerenciamento-mei-db --remote`. Não altere arquivos já aplicados.

## Recuperação de senha
"Esqueci minha senha", na tela de login, envia um link que vale por 60 minutos e só funciona uma vez. O e-mail sai de `nao-responda@gerenciamentomei.com.br` pelo serviço de e-mail da Cloudflare.
- Uma vez só: `npx wrangler email sending enable gerenciamentomei.com.br`
- No plano gratuito, a Cloudflare só entrega para e-mails confirmados na sua conta. Para cada pessoa que usa o app: `npx wrangler email routing addresses create EMAIL`, e a pessoa clica no link de confirmação que recebe. Sem isso, o pedido dela não chega. O plano pago envia para qualquer e-mail.
- Falhas de envio aparecem nos registros do Worker como "Falha ao enviar e-mail de nova senha".

## Versão
O rodapé do login mostra a versão e a data em que o app foi gerado. Antes de publicar uma mudança, aumente o número com `npm version patch --no-git-tag-version`.
