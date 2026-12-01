# Ajustes para celular — 04/11/2026

- Cabeçalho compacto e navegação inferior também em tablets.
- Área segura inferior para iPhone e botões de toque com pelo menos 44 px nas ações principais.
- Modais com rolagem interna, limite na área visível e acompanhamento de visualViewport.
- Fechamento por Escape, contenção do foco e retorno ao botão anterior.
- Cores das contas em múltiplas linhas; descrição, categoria e nomes longos quebram linha.
- Campos de formulário com fonte mínima de 16 px no celular para evitar zoom automático.
- Relatório em cartões no celular e documento completo preservado para impressão.
- Login e ajustes com margens menores em telas estreitas.

Validação: Chrome headless, usuário e SQLite temporários, larguras 320, 390, 768,
1024 e 1440 px. Conferidos login, painel, extrato, contas, relatório, configurações,
notas e formulários. Sem transbordamento horizontal da página ou erros JavaScript.
Conta, lançamento e anotação foram salvos pela interface e persistiram após recarregar.
Altura reduzida de 320 px verificou acesso ao botão de envio. Impressão conferida via
media print. TypeScript e testes de autenticação/isolamento passaram.

Isso não substitui o teste do teclado nativo em um iPhone/Android real.
Capturas em mobile-validation/. Teste reproduzível: tests/mobile-layout.cjs;
defina MEI_PLAYWRIGHT_PATH para uma instalação do Playwright. O teste usa Chrome
em seu caminho padrão e nunca utiliza o banco pessoal.
