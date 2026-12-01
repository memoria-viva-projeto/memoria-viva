import { describe, expect, it, vi } from "vitest";
import { bancosDaRodada, nomeDaRodada } from "./bancos-isolados.js";
import { conferirBanco } from "../db.js";
import { lerConfig } from "../config.js";

describe("bancos temporários de testes", () => {
  it("gera nome único que cabe no PostgreSQL inclusive com sufixo auxiliar", () => {
    const base = `${"a".repeat(60)}_teste`;
    const a = nomeDaRodada(base), b = nomeDaRodada(base);
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[a-z0-9_]+_teste$/);
    expect(a.length + "_schema".length).toBeLessThanOrEqual(63);
  });
  it("não apaga banco principal, fixo, nem banco que não conseguiu criar", async () => {
    const admin = { query: vi.fn(async () => { throw Object.assign(new Error("já existe"), { code: "42P04" }); }) };
    const bancos = bancosDaRodada(admin, "principal_teste");
    await expect(bancos.criar("principal_teste")).rejects.toThrow();
    await expect(bancos.criar("postgres")).rejects.toThrow();
    await expect(bancos.criar("outro_teste")).rejects.toThrow();
    await bancos.limpar();
    expect(admin.query.mock.calls).toEqual([['CREATE DATABASE "outro_teste" ENCODING \'UTF8\' TEMPLATE template0']]);
  });
  it("quando pooler segura conexões, força a limpeza somente do banco criado", async () => {
    const nome = nomeDaRodada("memoria_viva_teste");
    const admin = { query: vi.fn(async (sql) => {
      if (sql.startsWith("DROP") && !sql.includes("FORCE")) throw Object.assign(new Error("ocupado"), { code: "55006" });
    }) };
    const bancos = bancosDaRodada(admin, "postgres");
    await bancos.criar(nome);
    await bancos.limpar();
    expect(admin.query).toHaveBeenLastCalledWith(`DROP DATABASE IF EXISTS "${nome}" WITH (FORCE)`);
    await bancos.limpar();
    expect(admin.query).toHaveBeenCalledTimes(5);
  });
  it("recusa conexão redirecionada ao banco principal", async () => {
    const conexao = { query: vi.fn(async () => ({ rows: [{ banco: "postgres" }] })) };
    await expect(conferirBanco(conexao, "memoria_viva_123_teste")).rejects.toMatchObject({ code: "BANCO_DIFERENTE" });
    await expect(conferirBanco(conexao, "postgres")).resolves.toBeUndefined();
  });
  it("ignora pasta de fotos reais no modo teste", () => {
    const config = lerConfig({ NODE_ENV: "test", DB_USUARIO: "teste", ARQUIVOS_PASTA: "/fotos-reais" });
    expect(config.arquivosPasta).toContain("memoria-viva-teste");
    expect(config.arquivosPasta).not.toContain("fotos-reais");
  });
});
