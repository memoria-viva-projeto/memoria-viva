// Migrações nativas PostgreSQL; uma transação por arquivo, checksum e trava por banco.
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { conectar } from "./db.js";

const PASTA = new URL("../db/migracoes/", import.meta.url);
const BASE = "000_base.sql";
export function nomeSeguro(n) {
  if (!/^[A-Za-z0-9_]{1,63}$/.test(n)) throw new Error("Nome de banco inválido (até 63 caracteres ASCII).");
  return `"${n}"`;
}

export async function lerArquivos() {
  const nomes = (await readdir(PASTA)).filter((n) => /^\d{3}_[\w-]+\.sql$/.test(n)).sort();
  return Promise.all(nomes.map(async (nome) => {
    const sql = (await readFile(new URL(nome, PASTA), "utf8")).replace(/\r\n/g, "\n");
    return { nome, sql, checksum: createHash("sha256").update(sql).digest("hex") };
  }));
}

export async function tabelasDaBase() {
  const sql = await readFile(new URL(BASE, PASTA), "utf8");
  return [...sql.matchAll(/CREATE TABLE\s+(\w+)/gi)].map((m) => m[1]);
}

export function conectarServidor(banco) {
  return conectar({ ...banco, database: "postgres" });
}

async function abrirOuCriar(banco) {
  try { return await conectar(banco); }
  catch (e) {
    if (e.code !== "3D000") throw e;
  }
  const admin = await conectarServidor(banco);
  try {
    await admin.query(`CREATE DATABASE ${nomeSeguro(banco.database)} ENCODING 'UTF8' TEMPLATE template0`);
  } catch (e) {
    if (e.code !== "42P04") throw e;
  } finally { await admin.end(); }
  return conectar(banco);
}

export async function migrar(banco, { marcarBase = false, log = console.log } = {}) {
  const nome = banco.database;
  nomeSeguro(nome);
  const conn = await abrirOuCriar(banco);
  try {
    await conn.query("SELECT pg_advisory_lock(41382914)");
    const arquivos = await lerArquivos();
    const { rows: tabs } = await conn.query("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'");
    const temControle = tabs.some((r) => r.t === "migracao_aplicada");
    const existentes = new Set(tabs.map((r) => r.t).filter((t) => t !== "migracao_aplicada"));
    const regs = temControle ? (await conn.query("SELECT nome, checksum FROM migracao_aplicada")).rows : [];
    const aplicadas = new Map(regs.map((r) => [r.nome, r.checksum]));
    const criadoAMao = aplicadas.size === 0 && existentes.size > 0;
    if (criadoAMao) {
      if (!marcarBase) throw new Error(`O banco "${nome}" já tem tabelas, mas nenhuma migração registrada. Nada foi alterado. Rode npm run db:verificar.`);
      const base = await tabelasDaBase();
      const faltam = base.filter((t) => !existentes.has(t));
      const { rows: col } = await conn.query("SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'usuario' AND column_name = 'id_plano'");
      // Não marcar um esquema final consolidado, parcial ou desconhecido como se fosse a base histórica.
      if (faltam.length || col.length === 0 || existentes.size !== base.length) {
        throw new Error(`O banco "${nome}" não bate com ${BASE}. Nada foi alterado.`);
      }
      const { rows: extras } = await conn.query("SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND ((table_name='familia' AND column_name='codigo_convite') OR (table_name='usuario' AND column_name IN ('apagar_em','ciclo_plano')) OR (table_name='memoria' AND column_name='versao'))");
      if (extras.length) throw new Error("O banco não bate com a base histórica: já existem colunas de migrações posteriores.");
    } else if (marcarBase && !existentes.size) {
      log("O banco está vazio: rode npm run db:migrar.");
      return { novas: [] };
    }

    // Checar arquivos registrados antes de qualquer DDL.
    for (const [n, checksum] of aplicadas) {
      if (arquivos.find((a) => a.nome === n)?.checksum !== checksum) {
        throw new Error(`${n} foi editada ou removida depois de aplicada. Restaure o arquivo original e crie nova migração.`);
      }
    }
    await conn.query(`CREATE TABLE IF NOT EXISTS migracao_aplicada (
      nome VARCHAR(120) PRIMARY KEY,
      checksum CHAR(64) NOT NULL,
      aplicada_em TIMESTAMPTZ NOT NULL
    )`);
    if (criadoAMao) {
      const base = arquivos.find((a) => a.nome === BASE);
      await conn.query("INSERT INTO migracao_aplicada (nome, checksum, aplicada_em) VALUES ($1, $2, CURRENT_TIMESTAMP)", [base.nome, base.checksum]);
      aplicadas.set(base.nome, base.checksum);
      log(`✔ ${BASE} marcada como aplicada.`);
    }

    const novas = [];
    for (const a of arquivos.filter((x) => !aplicadas.has(x.nome))) {
      log(`→ aplicando ${a.nome}...`);
      try {
        await conn.query("BEGIN");
        await conn.query(a.sql);
        await conn.query("INSERT INTO migracao_aplicada (nome, checksum, aplicada_em) VALUES ($1, $2, CURRENT_TIMESTAMP)", [a.nome, a.checksum]);
        await conn.query("COMMIT");
      } catch (e) {
        await conn.query("ROLLBACK");
        throw new Error(`${a.nome} falhou e foi revertida: ${e.message}`, { cause: e });
      }
      novas.push(a.nome);
      log(`✔ ${a.nome}`);
    }
    if (!novas.length) log("Nenhuma migração pendente: o banco já está em dia.");
    return { novas };
  } finally {
    // Libera explicitamente a trava antes de devolver a conexão ao pooler.
    try { await conn.query("SELECT pg_advisory_unlock(41382914)"); } catch { /* conexão já encerrada */ }
    await conn.end();
  }
}
