-- 006 · Sem áudio (pedido da mentoria, continuação da 005).
-- Por quê: o projeto guarda só fotos e álbuns. O áudio que ia junto da memória sai também.
--   - Os itens de áudio são APAGADOS das memórias (com as marcações, etiquetas e sugestões da IA que eram deles).
--   - Os arquivos de áudio saem do banco (o armazenamento é limpo pela faxina de arquivos sem dono, em até 24 h).
--   - arquivo.tipo e item_memoria.tipo passam a aceitar só 'foto'; a coluna arquivo.duracao_seg sai.
-- ATENÇÃO: esta migração apaga dados (os áudios guardados). Faça backup antes (pg_dump).

-- o que aponta para os itens de áudio (ordem das chaves estrangeiras)
DELETE FROM sugestao_ia s USING item_memoria it
 WHERE it.id_item = s.id_item AND (it.tipo = 'audio');
DELETE FROM marcacao mc USING item_memoria it
 WHERE it.id_item = mc.id_item AND (it.tipo = 'audio');
DELETE FROM item_etiqueta ie USING item_memoria it
 WHERE it.id_item = ie.id_item AND (it.tipo = 'audio');
DELETE FROM item_memoria WHERE tipo = 'audio';

-- arquivos de áudio: ninguém mais aponta para eles
UPDATE memoria SET id_capa = NULL WHERE id_capa IN (SELECT id_arquivo FROM arquivo WHERE tipo = 'audio');
UPDATE pessoa SET id_foto = NULL WHERE id_foto IN (SELECT id_arquivo FROM arquivo WHERE tipo = 'audio');
UPDATE item_memoria SET id_arquivo = NULL WHERE id_arquivo IN (SELECT id_arquivo FROM arquivo WHERE tipo = 'audio');
DELETE FROM arquivo WHERE tipo = 'audio';

ALTER TABLE item_memoria DROP CONSTRAINT ck_item_memoria_tipo;
ALTER TABLE item_memoria ADD CONSTRAINT ck_item_memoria_tipo CHECK (tipo IN ('foto'));
COMMENT ON COLUMN item_memoria.anexo IS 'Vai junto (não é a foto principal)';
COMMENT ON TABLE item_memoria IS 'Foto dentro de uma memória';
ALTER TABLE arquivo DROP CONSTRAINT ck_arquivo_tipo;
ALTER TABLE arquivo ADD CONSTRAINT ck_arquivo_tipo CHECK (tipo IN ('foto'));
ALTER TABLE arquivo DROP COLUMN duracao_seg;
COMMENT ON COLUMN arquivo.mime IS 'Tipo conferido pelo conteúdo (image/jpeg, image/png...)';
COMMENT ON TABLE arquivo IS 'Foto enviada: só os dados. O conteúdo fica no armazenamento em subpasta/nome';
UPDATE configuracao SET descricao = 'Onde ficam as fotos: local (pasta ARQUIVOS_PASTA do servidor) ou s3' WHERE chave = 'armazenamento';
