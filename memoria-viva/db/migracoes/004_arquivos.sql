-- 004 · Arquivos (fotos, vídeos, áudios) guardados no servidor e ligados às memórias.
-- Por quê: até aqui as fotos ficavam só no navegador. Agora o conteúdo vai para um armazenamento do servidor
-- (por enquanto uma pasta no disco, fora da pasta pública) e o banco guarda só os dados do arquivo.
--   - arquivo.chave: o nome interno no armazenamento (aleatório). Nunca é um endereço público nem temporário:
--     o arquivo só sai por /api/arquivos/:id, que confere quem pode ver.
--   - arquivo.id_familia: o acervo dono do arquivo (para conferir quem pode usar e somar o espaço do plano).
--   - item_memoria.anexo: foto ou áudio que vai "junto" (não é a foto principal).
--   - item_etiqueta: etiquetas de tempo de cada foto ("Natal", "Infância").
--   - memoria.versao: sobe a cada edição; quem edita manda a versão que abriu e, se outra edição chegou antes,
--     o servidor recusa em vez de apagar a mudança da outra pessoa sem avisar.
-- A tabela arquivo nunca foi usada antes, mas a migração não apaga nada: só acrescenta e afrouxa url para opcional.

ALTER TABLE arquivo ALTER COLUMN url DROP NOT NULL;
ALTER TABLE arquivo ADD COLUMN id_familia INT NULL;
ALTER TABLE arquivo ADD COLUMN chave VARCHAR(64) NULL;
ALTER TABLE arquivo ADD COLUMN chave_miniatura VARCHAR(64) NULL;
ALTER TABLE arquivo ADD COLUMN mime VARCHAR(100) NULL;
ALTER TABLE arquivo ADD COLUMN tamanho_bytes BIGINT NULL;
ALTER TABLE arquivo ADD COLUMN tamanho_miniatura INT NULL;
ALTER TABLE arquivo ADD CONSTRAINT uq_arquivo_chave UNIQUE (chave);
ALTER TABLE arquivo ADD CONSTRAINT uq_arquivo_chave_mini UNIQUE (chave_miniatura);
CREATE INDEX ix_arquivo_familia ON arquivo (id_familia);
CREATE INDEX ix_arquivo_criado ON arquivo (criado_em);
ALTER TABLE arquivo ADD CONSTRAINT fk_arquivo_familia FOREIGN KEY (id_familia) REFERENCES familia(id_familia);
COMMENT ON COLUMN arquivo.url IS 'Endereço externo, se houver. Os arquivos do servidor saem por /api/arquivos/:id';
COMMENT ON COLUMN arquivo.id_familia IS 'Acervo dono do arquivo';
COMMENT ON COLUMN arquivo.chave IS 'Nome interno no armazenamento (aleatório)';
COMMENT ON COLUMN arquivo.chave_miniatura IS 'Nome interno da miniatura (JPEG)';
COMMENT ON COLUMN arquivo.mime IS 'Tipo conferido pelo conteúdo (image/jpeg, video/mp4...)';

ALTER TABLE item_memoria ADD COLUMN anexo BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX ix_item_arquivo ON item_memoria (id_arquivo);
COMMENT ON COLUMN item_memoria.anexo IS 'Vai junto (não é a foto/vídeo principal)';

CREATE TABLE item_etiqueta (
  id_item INT NOT NULL,
  etiqueta VARCHAR(40) NOT NULL,
  PRIMARY KEY (id_item, etiqueta),
  FOREIGN KEY (id_item) REFERENCES item_memoria(id_item)
);
COMMENT ON TABLE item_etiqueta IS 'Etiquetas de tempo de uma foto: Infância, Natal...';


ALTER TABLE memoria ADD COLUMN versao INT NOT NULL DEFAULT 1;
CREATE INDEX ix_memoria_capa ON memoria (id_capa);
COMMENT ON COLUMN memoria.versao IS 'Sobe a cada edição (evita apagar a mudança de outra pessoa)';
