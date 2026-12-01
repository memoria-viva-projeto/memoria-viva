-- 009 · Índices de apoio às chaves estrangeiras.
-- Diferentemente do MySQL/InnoDB, PostgreSQL não cria automaticamente índices nas colunas que referenciam outras tabelas.
-- Sem alteração de dados, regras de acesso ou esquema lógico. Não duplica os índices já existentes.

CREATE INDEX ix_arquivo_enviado_por ON arquivo (enviado_por);
CREATE INDEX ix_comentario_id_memoria ON comentario (id_memoria);
CREATE INDEX ix_comentario_id_pessoa ON comentario (id_pessoa);
CREATE INDEX ix_compartilhamento_id_pessoa ON compartilhamento (id_pessoa);
CREATE INDEX ix_convite_convidado_por ON convite (convidado_por);
CREATE INDEX ix_convite_id_familia ON convite (id_familia);
CREATE INDEX ix_convite_id_pessoa ON convite (id_pessoa);
CREATE INDEX ix_familia_criado_por ON familia (criado_por);
CREATE INDEX ix_item_memoria_id_memoria ON item_memoria (id_memoria);
CREATE INDEX ix_laco_id_de ON laco (id_de);
CREATE INDEX ix_laco_id_familia ON laco (id_familia);
CREATE INDEX ix_laco_id_para ON laco (id_para);
CREATE INDEX ix_marcacao_id_item ON marcacao (id_item);
CREATE INDEX ix_marcacao_id_pessoa ON marcacao (id_pessoa);
CREATE INDEX ix_memoria_enviada_por ON memoria (enviada_por);
CREATE INDEX ix_memoria_id_familia ON memoria (id_familia);
CREATE INDEX ix_memoria_pessoa_id_memoria ON memoria_pessoa (id_memoria);
CREATE INDEX ix_memoria_pessoa_id_pessoa ON memoria_pessoa (id_pessoa);
CREATE INDEX ix_pessoa_id_familia ON pessoa (id_familia);
CREATE INDEX ix_pessoa_id_foto ON pessoa (id_foto);
CREATE INDEX ix_pessoa_id_usuario ON pessoa (id_usuario);
CREATE INDEX ix_pessoa_gosto_id_pessoa ON pessoa_gosto (id_pessoa);
CREATE INDEX ix_reacao_id_pessoa ON reacao (id_pessoa);
CREATE INDEX ix_sugestao_ia_id_item ON sugestao_ia (id_item);
CREATE INDEX ix_sugestao_ia_id_memoria ON sugestao_ia (id_memoria);
CREATE INDEX ix_sugestao_ia_respondida_por ON sugestao_ia (respondida_por);
CREATE INDEX ix_usuario_id_plano ON usuario (id_plano);
