-- Contador de uso diário por conta (sem armazenar prompts, respostas ou conteúdo de memórias).
CREATE TABLE uso_ia_texto (
  id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON DELETE CASCADE,
  dia DATE NOT NULL,
  quantidade INTEGER NOT NULL CHECK (quantidade >= 0),
  PRIMARY KEY (id_usuario, dia)
);
-- Sem políticas públicas: leitura e escrita apenas pelo backend autorizado.
ALTER TABLE uso_ia_texto ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE uso_ia_texto IS 'Contagem diária de mensagens Gemini por conta; não contém os textos do chat.';
