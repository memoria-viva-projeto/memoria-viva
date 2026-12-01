// npm run db:verificar: leitura apenas; nunca imprime conteúdo de contas ou memórias.
import { lerConfig } from "./config.js";
import { conectar } from "./db.js";
import { lerArquivos } from "./migracoes.js";

let conn;
try {
  const { banco } = lerConfig();
  conn = await conectar(banco);
  const { rows: [v] } = await conn.query("SELECT current_database() AS banco, current_setting('server_version') AS versao");
  console.log(`PostgreSQL ${v.versao} · ${v.banco}`);
  const { rows: tabs } = await conn.query("SELECT table_name AS t FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name");
  for (const { t } of tabs) {
    const identificador = '"' + t.replaceAll('"', '""') + '"';
    const { rows: [{ n }] } = await conn.query(`SELECT COUNT(*) AS n FROM public.${identificador}`);
    console.log(`  ${t.padEnd(22)} ${n} linhas`);
  }
  if (["usuario", "familia", "pessoa"].every((t) => tabs.some((r) => r.t === t))) {
    // Diagnóstico de integridade: mostra apenas quantidades, sem nomes, e-mails ou senhas.
    const { rows: [vinculos] } = await conn.query(`
      SELECT COUNT(*) FILTER (WHERE n = 0) AS sem_acervo,
             COUNT(*) FILTER (WHERE n > 1) AS duplicados
      FROM (
        SELECT u.id_usuario, COUNT(p.id_pessoa) AS n
        FROM usuario u
        LEFT JOIN familia f ON f.criado_por = u.id_usuario
        LEFT JOIN pessoa p ON p.id_familia = f.id_familia AND p.id_usuario = u.id_usuario
          AND p.papel = 'dona' AND p.removida_em IS NULL
        GROUP BY u.id_usuario
      ) a`);
    console.log(`Vínculos do acervo pessoal: ${vinculos.sem_acervo} sem vínculo válido; ${vinculos.duplicados} duplicados.`);
    if (Number(vinculos.sem_acervo) || Number(vinculos.duplicados)) {
      console.warn("⚠ Há contas com vínculo de acervo irregular. Não foram alteradas; verifique antes de corrigir.");
    }
  }
  if (tabs.some(r => r.t === "arquivo_conteudo") && tabs.some(r => r.t === "arquivo")) {
    const { rows: [fotos] } = await conn.query(`SELECT
      (SELECT valor FROM configuracao WHERE chave='armazenamento') AS modo,
      (SELECT COALESCE(SUM(octet_length(conteudo)),0) FROM arquivo_conteudo) AS bytes,
      (SELECT COUNT(*) FROM arquivo a WHERE a.nome_arquivo IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM arquivo_conteudo c WHERE c.subpasta=a.subpasta AND c.nome=a.nome_arquivo)) AS ausentes`);
    console.log(`Armazenamento: ${fotos.modo}; ${(Number(fotos.bytes)/1024**2).toFixed(2)} MB de fotos/miniaturas no PostgreSQL.`);
    if (fotos.modo === "postgres" && Number(fotos.ausentes)) console.log(`${fotos.ausentes} fotos ainda sem cópia compartilhada: execute npm run db:sincronizar-fotos na máquina de origem.`);
  }
  const { rows: regs } = tabs.some((r) => r.t === "migracao_aplicada")
    ? await conn.query("SELECT nome, checksum FROM migracao_aplicada ORDER BY nome") : { rows: [] };
  const arquivos = await lerArquivos();
  const aplicadas = new Map(regs.map((r) => [r.nome, r.checksum]));
  const pendentes = arquivos.filter((a) => !aplicadas.has(a.nome));
  const divergentes = regs.filter((r) => arquivos.find((a) => a.nome === r.nome)?.checksum !== r.checksum);
  if (!tabs.length) console.log("Banco vazio: rode npm run db:migrar.");
  else if (!regs.length) console.log("Tabelas sem histórico: examine antes de alterar. db:marcar-base só serve para a base PostgreSQL 000.");
  else if (divergentes.length) { console.error("Checksums divergentes:", divergentes.map((a) => a.nome).join(", ")); process.exitCode = 1; }
  else console.log(pendentes.length ? `Pendentes: ${pendentes.map((a) => a.nome).join(", ")}` : "Todas as migrações registradas estão em dia.");
} catch (e) {
  console.error(`Falha na verificação (${e.code || e.message}). Se o banco não existe, crie-o ou rode npm run db:migrar; confira as variáveis DB_*.`);
  process.exitCode = 1;
} finally { if (conn) await conn.end(); }
