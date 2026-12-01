-- 003 · Pedido para apagar a conta; prazo de 30 dias definido no servidor.
ALTER TABLE usuario ADD COLUMN apagar_em TIMESTAMPTZ NULL;
CREATE INDEX ix_usuario_apagar ON usuario (apagar_em);
COMMENT ON COLUMN usuario.apagar_em IS 'UTC; vazio = sem pedido. Nesta data a conta é apagada de vez';
