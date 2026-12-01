-- O protótipo pode executar servidores em computadores diferentes, conectados ao mesmo PostgreSQL.
-- Os bytes ficam em tabela privada, separada dos metadados, com a mesma chave interna de armazenamento.
CREATE TABLE public.arquivo_conteudo (
  subpasta varchar(100) NOT NULL CHECK (subpasta ~ '^([a-f0-9]{2}|familias/[1-9][0-9]{0,9})$'),
  nome varchar(32) NOT NULL CHECK (nome ~ '^[a-f0-9]{32}$'),
  conteudo bytea NOT NULL CHECK (octet_length(conteudo) BETWEEN 1 AND 20971520),
  criado_em timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (subpasta, nome)
);
ALTER TABLE public.arquivo_conteudo ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.arquivo_conteudo FROM PUBLIC;
-- Não mexe em instalações que já utilizam um bucket S3.
UPDATE public.configuracao SET valor = 'postgres', descricao = 'Onde ficam as fotos: postgres (protótipo compartilhado), local ou s3'
WHERE chave = 'armazenamento' AND (valor IS NULL OR trim(valor) IN ('', 'local'));
