-- 002 · Código de convite da família. A dona gera ou revoga um código único.
ALTER TABLE familia ADD COLUMN codigo_convite VARCHAR(16) NULL;
ALTER TABLE familia ADD COLUMN codigo_criado_em TIMESTAMPTZ NULL;
ALTER TABLE familia ADD CONSTRAINT uq_familia_codigo UNIQUE (codigo_convite);
COMMENT ON COLUMN familia.codigo_convite IS 'Vazio = convites desligados';
COMMENT ON COLUMN familia.codigo_criado_em IS 'UTC; quando o código atual foi gerado';
