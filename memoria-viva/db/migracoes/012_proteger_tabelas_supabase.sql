-- O aplicativo acessa PostgreSQL exclusivamente pelo backend (pg).
-- Bloqueia leitura/escrita pela Data API sem políticas explícitas; o proprietário das tabelas continua acessando.
ALTER TABLE public.arquivo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comentario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compartilhamento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.configuracao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.convite ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.familia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_etiqueta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_memoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.laco ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marcacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memoria_etiqueta ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memoria_pessoa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.migracao_aplicada ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pessoa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pessoa_gosto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plano ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sugestao_ia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uso_ia_texto ENABLE ROW LEVEL SECURITY;
