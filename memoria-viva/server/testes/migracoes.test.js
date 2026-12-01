import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { lerConfig } from "../config.js";
import { conectar, parametrizar } from "../db.js";
import { conectarServidor, migrar } from "../migracoes.js";
import { bancosDaRodada } from "./bancos-isolados.js";

describe("parâmetros PostgreSQL", () => {
  it("mantém valores fora do SQL e preserva aspas/comentários", () => {
    expect(parametrizar("SELECT '?' AS literal, ? -- ?\n, ?")).toBe("SELECT '?' AS literal, $1 -- ?\n, $2");
  });
});

describe.skipIf(!inject("temBanco"))("migrações (com banco)", () => {
  let config, admin, bancos;
  const AUX = [];
  const silencio = { log: () => {} };

  beforeAll(async () => {
    config = lerConfig();
    const raiz = config.banco.database.replace(/_teste$/, "");
    AUX.push(`${raiz}_amao_teste`, `${raiz}_antigo_teste`, `${raiz}_schema_teste`);
    admin = await conectarServidor(config.banco);
    bancos = bancosDaRodada(admin, lerConfig({ ...process.env, NODE_ENV: "development" }).banco.database);
  });
  afterAll(async () => {
    if (!admin) return;
    try { await bancos?.limpar(); } finally { await admin.end(); }
  });

  it("rodar de novo não faz nada", async () => {
    expect((await migrar(config.banco, silencio)).novas).toEqual([]);
  });

  it("base criada à mão: recusa sem marcar e preserva a conta ao marcar", async () => {
    const banco = { ...config.banco, database: AUX[0] };
    const base = await readFile(new URL("../../db/migracoes/000_base.sql", import.meta.url), "utf8");
    await bancos.criar(AUX[0]);
    const conn = await conectar(banco);
    try {
      await conn.query(base);
      await conn.query("INSERT INTO usuario (nome, email, senha_hash, id_plano) VALUES ('Helena', 'helena@exemplo.com', 'x', 1)");
      await expect(migrar(banco, silencio)).rejects.toThrow(/nenhuma migração registrada/);
      expect((await conn.query("SELECT to_regclass('public.migracao_aplicada') AS t")).rows[0].t).toBeNull();
      const r = await migrar(banco, { ...silencio, marcarBase: true });
      expect(r.novas).toEqual(["001_sessao.sql", "002_convite_familia.sql", "003_apagar_conta.sql", "004_arquivos.sql", "005_reducao_escopo.sql", "006_sem_audio.sql", "007_planos_novos.sql", "008_planos_na_conta.sql", "009_indices_postgresql.sql", "010_chat_gemini.sql", "011_visibilidade_memoria.sql", "012_proteger_tabelas_supabase.sql", "013_interacoes_feed.sql", "014_fotos_compartilhadas.sql", "015_multiplos_acervos.sql"]);
      const { rows: [{ n }] } = await conn.query("SELECT COUNT(*) AS n FROM usuario WHERE email = 'helena@exemplo.com'");
      expect(n).toBe(1);
      const { rows: [h] } = await conn.query("SELECT p.nome, u.ciclo_plano, u.plano_desde FROM usuario u JOIN plano p USING (id_plano) WHERE email = 'helena@exemplo.com'");
      expect(h.nome).toBe("Grátis");
      expect(h.ciclo_plano).toBeNull();
      expect(h.plano_desde).not.toBeNull();
      expect((await conn.query("SELECT COUNT(*) AS n FROM plano")).rows[0].n).toBe(4);
      expect((await conn.query("SELECT to_regclass('public.sessao') AS t")).rows[0].t).not.toBeNull();
    } finally { await conn.end(); }
  });

  it("banco antigo sem planos: recusa e não altera", async () => {
    const banco = { ...config.banco, database: AUX[1] };
    await bancos.criar(AUX[1]);
    const conn = await conectar(banco);
    try {
      await conn.query("CREATE TABLE usuario (id_usuario INT PRIMARY KEY, nome VARCHAR(120))");
      await expect(migrar(banco, { ...silencio, marcarBase: true })).rejects.toThrow(/não bate/);
      expect((await conn.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'")).rows).toHaveLength(1);
    } finally { await conn.end(); }
  });
  it("schema consolidado importa em banco vazio e não repete migrações", async () => {
    const banco = { ...config.banco, database: AUX[2] };
    await bancos.criar(AUX[2]);
    const conn = await conectar(banco);
    try {
      const schema = await readFile(new URL("../../db/schema.sql", import.meta.url), "utf8");
      await conn.query(schema);
      expect((await migrar(banco, silencio)).novas).toEqual([]);
      expect((await conn.query("SELECT COUNT(*) AS n FROM plano")).rows[0].n).toBe(4);
      expect((await conn.query("SELECT COUNT(*) AS n FROM usuario")).rows[0].n).toBe(0);
      expect((await conn.query("SELECT valor FROM configuracao WHERE chave='armazenamento'")).rows[0].valor).toBe("postgres");
      expect((await conn.query("SELECT relrowsecurity FROM pg_class WHERE oid='public.arquivo_conteudo'::regclass")).rows[0].relrowsecurity).toBe(true);
      const { rows: [u] } = await conn.query("INSERT INTO usuario (nome,email,senha_hash,id_plano) VALUES ('Teste','schema@exemplo.com','x',1) RETURNING id_usuario");
      expect(u.id_usuario).toBeGreaterThan(0);
      await expect(conn.query("UPDATE usuario SET status='invalido' WHERE id_usuario=$1",[u.id_usuario])).rejects.toMatchObject({code:"23514"});
    } finally { await conn.end(); }
  });

});
