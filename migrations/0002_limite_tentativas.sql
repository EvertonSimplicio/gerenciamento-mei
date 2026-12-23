-- Contagem exata de tentativas de login/cadastro por janela de um minuto.
CREATE TABLE attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX attempt_expiry ON attempts(expires);
