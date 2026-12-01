-- Compatibilidade: antes desta migração, memórias confirmadas eram visíveis à família.
-- Preserva o acesso anterior; novas memórias começam privadas.
ALTER TABLE memoria ADD COLUMN visibilidade VARCHAR(10) NOT NULL DEFAULT 'familia'
  CONSTRAINT ck_memoria_visibilidade CHECK (visibilidade IN ('familia', 'so_eu'));
ALTER TABLE memoria ALTER COLUMN visibilidade SET DEFAULT 'so_eu';
CREATE INDEX ix_memoria_feed_familia ON memoria (id_familia, id_memoria)
  WHERE visibilidade = 'familia' AND status = 'confirmada';
