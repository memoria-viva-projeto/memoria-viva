-- 005 · Redução de escopo (pedido da mentoria).
-- Por quê: o projeto foca no principal, que são fotos e álbuns com a história da família.
--   1. A tabela data_flexivel sai. A data "do jeito que a pessoa lembra" (dia, mês, ano, década, período, "por volta de")
--      passa a ficar em colunas na própria tabela: memoria e item_memoria (data_*) e pessoa (nasc_* e fal_*).
--      As datas que já existiam são copiadas antes de a tabela sair.
--   2. Música, receita, vídeo e conselho saem. As memórias desses tipos são APAGADAS, com tudo o que era delas.
--      Os itens de vídeo e os links do YouTube saem também; os arquivos de vídeo saem do banco (o disco é limpo pela
--      faxina de arquivos sem dono, em até 24 h).
--   3. Arquivos: a tabela arquivo guarda só a subpasta e o nome do arquivo no armazenamento (nunca uma URL).
--      Onde fica o armazenamento (pasta local ou S3: bucket, região, endereço) vem da nova tabela configuracao.
--      As chaves de acesso da nuvem NÃO ficam no banco: ficam nas variáveis de ambiente do servidor.
-- ATENÇÃO: esta migração apaga dados (memórias dos tipos removidos) e tabelas. Faça backup antes (pg_dump).

-- ---------- 1. Datas nas próprias tabelas ----------

ALTER TABLE memoria ADD COLUMN data_modo VARCHAR(30) NULL CONSTRAINT ck_memoria_data_modo CHECK (data_modo IN ('dia','mes','ano','decada','periodo','naosei'));
ALTER TABLE memoria ADD COLUMN data_dia SMALLINT NULL;
ALTER TABLE memoria ADD COLUMN data_mes SMALLINT NULL;
ALTER TABLE memoria ADD COLUMN data_ano SMALLINT NULL;
ALTER TABLE memoria ADD COLUMN data_ano_fim SMALLINT NULL;
ALTER TABLE memoria ADD COLUMN data_aprox BOOLEAN NOT NULL DEFAULT false;
COMMENT ON COLUMN memoria.data_modo IS 'Como a pessoa lembra a data';
COMMENT ON COLUMN memoria.data_ano IS 'Na década guarda o primeiro ano (1970)';
COMMENT ON COLUMN memoria.data_ano_fim IS 'Só no modo período';
COMMENT ON COLUMN memoria.data_aprox IS 'Por volta de';

ALTER TABLE item_memoria ADD COLUMN data_modo VARCHAR(30) NULL CONSTRAINT ck_item_memoria_data_modo CHECK (data_modo IN ('dia','mes','ano','decada','periodo','naosei'));
ALTER TABLE item_memoria ADD COLUMN data_dia SMALLINT NULL;
ALTER TABLE item_memoria ADD COLUMN data_mes SMALLINT NULL;
ALTER TABLE item_memoria ADD COLUMN data_ano SMALLINT NULL;
ALTER TABLE item_memoria ADD COLUMN data_ano_fim SMALLINT NULL;
ALTER TABLE item_memoria ADD COLUMN data_aprox BOOLEAN NOT NULL DEFAULT false;
COMMENT ON COLUMN item_memoria.data_modo IS 'Vazio = vale a da memória';
COMMENT ON COLUMN item_memoria.data_ano IS 'Na década guarda o primeiro ano (1970)';
COMMENT ON COLUMN item_memoria.data_ano_fim IS 'Só no modo período';
COMMENT ON COLUMN item_memoria.data_aprox IS 'Por volta de';

ALTER TABLE pessoa ADD COLUMN nasc_modo VARCHAR(30) NULL CONSTRAINT ck_pessoa_nasc_modo CHECK (nasc_modo IN ('dia','mes','ano','decada','periodo','naosei'));
ALTER TABLE pessoa ADD COLUMN nasc_dia SMALLINT NULL;
ALTER TABLE pessoa ADD COLUMN nasc_mes SMALLINT NULL;
ALTER TABLE pessoa ADD COLUMN nasc_ano SMALLINT NULL;
ALTER TABLE pessoa ADD COLUMN nasc_ano_fim SMALLINT NULL;
ALTER TABLE pessoa ADD COLUMN nasc_aprox BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE pessoa ADD COLUMN fal_modo VARCHAR(30) NULL CONSTRAINT ck_pessoa_fal_modo CHECK (fal_modo IN ('dia','mes','ano','decada','periodo','naosei'));
ALTER TABLE pessoa ADD COLUMN fal_dia SMALLINT NULL;
ALTER TABLE pessoa ADD COLUMN fal_mes SMALLINT NULL;
ALTER TABLE pessoa ADD COLUMN fal_ano SMALLINT NULL;
ALTER TABLE pessoa ADD COLUMN fal_ano_fim SMALLINT NULL;
ALTER TABLE pessoa ADD COLUMN fal_aprox BOOLEAN NOT NULL DEFAULT false;
COMMENT ON COLUMN pessoa.nasc_modo IS 'Nascimento';
COMMENT ON COLUMN pessoa.fal_modo IS 'Falecimento';

UPDATE memoria m
 SET data_modo = d.modo, data_dia = d.dia, data_mes = d.mes, data_ano = d.ano, data_ano_fim = d.ano_fim, data_aprox = d.aprox
 FROM data_flexivel d WHERE d.id_data = m.id_data;
UPDATE item_memoria it
 SET data_modo = d.modo, data_dia = d.dia, data_mes = d.mes, data_ano = d.ano, data_ano_fim = d.ano_fim, data_aprox = d.aprox
 FROM data_flexivel d WHERE d.id_data = it.id_data;
UPDATE pessoa p
 SET nasc_modo = d.modo, nasc_dia = d.dia, nasc_mes = d.mes, nasc_ano = d.ano, nasc_ano_fim = d.ano_fim, nasc_aprox = d.aprox
 FROM data_flexivel d WHERE d.id_data = p.id_nascimento;
UPDATE pessoa p
 SET fal_modo = d.modo, fal_dia = d.dia, fal_mes = d.mes, fal_ano = d.ano, fal_ano_fim = d.ano_fim, fal_aprox = d.aprox
 FROM data_flexivel d WHERE d.id_data = p.id_falecimento;

-- PostgreSQL remove as restrições locais ao remover as colunas; sem CASCADE.
ALTER TABLE memoria DROP COLUMN id_data;
ALTER TABLE item_memoria DROP COLUMN id_data;
ALTER TABLE pessoa DROP COLUMN id_nascimento, DROP COLUMN id_falecimento;
DROP TABLE data_flexivel;

-- ---------- 2. Só foto e álbum ----------

-- o que aponta para as memórias que saem e para os itens de vídeo / YouTube (ordem das chaves estrangeiras)
DELETE FROM sugestao_ia s USING memoria m
 WHERE m.id_memoria = s.id_memoria AND (m.tipo IN ('musica','receita','video','conselho'));
DELETE FROM sugestao_ia s USING item_memoria it
 WHERE it.id_item = s.id_item AND (it.tipo IN ('video','youtube') OR it.id_memoria IN (SELECT id_memoria FROM memoria WHERE tipo IN ('musica','receita','video','conselho')));
DELETE FROM marcacao mc USING item_memoria it, memoria m
 WHERE it.id_item = mc.id_item AND m.id_memoria = it.id_memoria AND (m.tipo IN ('musica','receita','video','conselho') OR it.tipo IN ('video','youtube'));
DELETE FROM item_etiqueta ie USING item_memoria it, memoria m
 WHERE it.id_item = ie.id_item AND m.id_memoria = it.id_memoria AND (m.tipo IN ('musica','receita','video','conselho') OR it.tipo IN ('video','youtube'));
DELETE FROM item_memoria it USING memoria m
 WHERE m.id_memoria = it.id_memoria AND (m.tipo IN ('musica','receita','video','conselho') OR it.tipo IN ('video','youtube'));
DELETE FROM memoria_pessoa x USING memoria m
 WHERE m.id_memoria = x.id_memoria AND (m.tipo IN ('musica','receita','video','conselho'));
DELETE FROM memoria_etiqueta x USING memoria m
 WHERE m.id_memoria = x.id_memoria AND (m.tipo IN ('musica','receita','video','conselho'));
DELETE FROM comentario x USING memoria m
 WHERE m.id_memoria = x.id_memoria AND (m.tipo IN ('musica','receita','video','conselho'));
DELETE FROM reacao x USING memoria m
 WHERE m.id_memoria = x.id_memoria AND (m.tipo IN ('musica','receita','video','conselho'));
DELETE FROM compartilhamento x USING memoria m
 WHERE m.id_memoria = x.id_memoria AND (m.tipo IN ('musica','receita','video','conselho'));

DROP TABLE ingrediente;
DROP TABLE receita;
DROP TABLE musica;
DROP TABLE video;
DROP TABLE conselho;

DELETE FROM memoria WHERE tipo IN ('musica','receita','video','conselho');

-- arquivos de vídeo: ninguém mais aponta para eles
UPDATE memoria SET id_capa = NULL WHERE id_capa IN (SELECT id_arquivo FROM arquivo WHERE tipo = 'video');
UPDATE pessoa SET id_foto = NULL WHERE id_foto IN (SELECT id_arquivo FROM arquivo WHERE tipo = 'video');
UPDATE item_memoria SET id_arquivo = NULL WHERE id_arquivo IN (SELECT id_arquivo FROM arquivo WHERE tipo = 'video');
DELETE FROM arquivo WHERE tipo = 'video';

ALTER TABLE memoria DROP CONSTRAINT ck_memoria_tipo;
ALTER TABLE memoria ADD CONSTRAINT ck_memoria_tipo CHECK (tipo IN ('foto','album'));
ALTER TABLE item_memoria DROP CONSTRAINT ck_item_memoria_tipo;
ALTER TABLE item_memoria ADD CONSTRAINT ck_item_memoria_tipo CHECK (tipo IN ('foto','audio'));
ALTER TABLE item_memoria DROP COLUMN youtube_id;
ALTER TABLE item_memoria DROP COLUMN youtube_titulo;
ALTER TABLE item_memoria DROP COLUMN youtube_canal;
COMMENT ON TABLE item_memoria IS 'Foto ou áudio dentro de uma memória';
ALTER TABLE arquivo DROP CONSTRAINT ck_arquivo_tipo;
ALTER TABLE arquivo ADD CONSTRAINT ck_arquivo_tipo CHECK (tipo IN ('foto','audio'));

-- ---------- 3. Arquivos: subpasta + nome; onde fica o armazenamento vem da configuração ----------

CREATE TABLE configuracao (
  chave VARCHAR(60) NOT NULL,
  valor VARCHAR(500) NULL,
  descricao VARCHAR(255) NULL,
  PRIMARY KEY (chave)
);
COMMENT ON TABLE configuracao IS 'Configurações do sistema que podem mudar sem trocar o código (nunca senhas ou chaves de acesso)';


INSERT INTO configuracao (chave, valor, descricao) VALUES
('armazenamento', 'local', 'Onde ficam fotos e áudios: local (pasta ARQUIVOS_PASTA do servidor) ou s3'),
('s3_bucket', NULL, 'Nome do bucket (só com armazenamento = s3)'),
('s3_regiao', NULL, 'Região do bucket, ex.: sa-east-1'),
('s3_endereco', NULL, 'Endereço do serviço. Vazio = AWS. Preencha para R2, Backblaze ou MinIO');

ALTER TABLE arquivo ADD COLUMN subpasta VARCHAR(100) NULL;
ALTER TABLE arquivo ADD COLUMN nome_arquivo VARCHAR(64) NULL;
ALTER TABLE arquivo ADD COLUMN nome_miniatura VARCHAR(64) NULL;
COMMENT ON COLUMN arquivo.subpasta IS 'Pasta dentro do armazenamento, ex.: familias/7';
COMMENT ON COLUMN arquivo.nome_arquivo IS 'Nome aleatório do arquivo dentro da subpasta';
COMMENT ON COLUMN arquivo.nome_miniatura IS 'Nome da miniatura (JPEG), na mesma subpasta';

-- arquivos já enviados: estavam em <2 primeiras letras do nome>/<nome>
UPDATE arquivo SET subpasta = LEFT(chave, 2), nome_arquivo = chave WHERE chave IS NOT NULL;
-- a miniatura antiga só continua se estiver na mesma subpasta; as outras saem (a foto inteira aparece no lugar)
UPDATE arquivo SET nome_miniatura = chave_miniatura WHERE chave_miniatura IS NOT NULL AND LEFT(chave_miniatura, 2) = LEFT(chave, 2);
UPDATE arquivo SET tamanho_miniatura = NULL WHERE nome_miniatura IS NULL;

ALTER TABLE arquivo DROP CONSTRAINT uq_arquivo_chave;
ALTER TABLE arquivo DROP CONSTRAINT uq_arquivo_chave_mini;
ALTER TABLE arquivo DROP COLUMN chave;
ALTER TABLE arquivo DROP COLUMN chave_miniatura;
ALTER TABLE arquivo DROP COLUMN url;
ALTER TABLE arquivo DROP COLUMN url_miniatura;
ALTER TABLE arquivo ADD CONSTRAINT uq_arquivo_nome UNIQUE (nome_arquivo);
ALTER TABLE arquivo ADD CONSTRAINT uq_arquivo_nome_mini UNIQUE (nome_miniatura);
COMMENT ON TABLE arquivo IS 'Foto ou áudio enviado: só os dados. O conteúdo fica no armazenamento em subpasta/nome';
