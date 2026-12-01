-- Publicações independentes por acervo; não altera memórias existentes.
CREATE TABLE public.publicacao_familia (
  id_origem integer NOT NULL REFERENCES public.memoria(id_memoria) ON DELETE CASCADE,
  id_familia integer NOT NULL REFERENCES public.familia(id_familia) ON DELETE CASCADE,
  id_publicacao integer NOT NULL UNIQUE REFERENCES public.memoria(id_memoria) ON DELETE CASCADE,
  PRIMARY KEY (id_origem, id_familia),
  CHECK (id_origem <> id_publicacao)
);
ALTER TABLE public.publicacao_familia ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.publicacao_familia FROM PUBLIC;
-- Cota mensal compartilhada por acervo, sem conteúdo de conversa.
CREATE TABLE public.uso_ia_acervo_mes (
  id_familia integer NOT NULL REFERENCES public.familia(id_familia) ON DELETE CASCADE,
  mes date NOT NULL,
  quantidade integer NOT NULL CHECK (quantidade >= 0),
  PRIMARY KEY (id_familia, mes)
);
ALTER TABLE public.uso_ia_acervo_mes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.uso_ia_acervo_mes FROM PUBLIC;
