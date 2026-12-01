// PostgreSQL (node-postgres). API interna pequena que preserva o contrato de retorno
// das camadas de dados: [linhas] para leitura, [{ affectedRows, insertId }] para escrita.
import pg from "pg";

// COUNT(*) e BIGINT chegam como texto no pg. Converta somente inteiros seguros.
pg.types.setTypeParser(20, (valor) => {
  const n = Number(valor);
  return Number.isSafeInteger(n) ? n : valor;
});

/** Converte os marcadores das consultas internas em $1, $2... sem interpolar valores.
 * Preserva aspas simples/duplas e comentários. As consultas são escritas pelo servidor,
 * não recebidas do navegador. Migrações SQL são executadas diretamente pelo cliente pg.
 */
export function parametrizar(sql) {
  let i = 0;
  return sql.replace(/'(?:''|[^'])*'|"(?:""|[^"])*"|--[^\n]*|\/\*[\s\S]*?\*\/|\?/g,
    (trecho) => trecho === "?" ? `$${++i}` : trecho);
}

function opcoes(banco) {
  return { ...banco, options: "-c timezone=UTC -c search_path=public", connectionTimeoutMillis: 10000 };
}

/** Confere se um pooler entregou o banco solicitado antes de executar SQL de negócio/migração. */
export async function conferirBanco(conexao, esperado) {
  const { rows } = await conexao.query("SELECT current_database() AS banco");
  if (rows[0]?.banco !== esperado) {
    throw Object.assign(new Error("O PostgreSQL não entregou o banco solicitado. Confira o endereço e o pooler."), { code: "BANCO_DIFERENTE" });
  }
}

export async function conectar(banco) {
  const cliente = new pg.Client(opcoes(banco));
  await cliente.connect();
  try {
    await conferirBanco(cliente, banco.database);
    return cliente;
  } catch (e) {
    await cliente.end();
    throw e;
  }
}

function adaptar(conexao) {
  async function execute(sql, params = []) {
    const r = await conexao.query(parametrizar(sql), params);
    if (r.command === "SELECT" || r.command === "SHOW") return [r.rows];
    return [{ affectedRows: r.rowCount ?? 0, insertId: r.rows[0]?.id }];
  }
  return { execute, query: execute };
}

export function criarPool(banco) {
  const pool = new pg.Pool({ ...opcoes(banco), max: 10 });
  pool.on("error", (e) => console.error(`Conexão PostgreSQL interrompida (${e.code || e.name}).`));
  // No banco descartável, verifica a identidade antes de deixar os testes executar SQL.
  // Um pooler mal configurado não pode redirecionar a escrita para o banco real.
  const verificados = new WeakSet();
  const conexao = async () => {
    const c = await pool.connect();
    try {
      if (process.env.NODE_ENV === "test" && !verificados.has(c)) {
        await conferirBanco(c, banco.database);
        verificados.add(c);
      }
      return c;
    } catch (e) {
      c.release(true);
      throw e;
    }
  };
  const consultas = process.env.NODE_ENV === "test" ? adaptar({
    async query(sql, params) {
      const c = await conexao();
      try { return await c.query(sql, params); } finally { c.release(); }
    },
  }) : adaptar(pool);
  return {
    ...consultas,
    async getConnection() {
      const c = await conexao();
      return {
        ...adaptar(c),
        beginTransaction: () => c.query("BEGIN"),
        commit: () => c.query("COMMIT"),
        rollback: () => c.query("ROLLBACK"),
        release: () => c.release(),
      };
    },
    end: () => pool.end(),
  };
}

/** Tudo é gravado ou nada fica gravado, inclusive com falha a meio da operação. */
export async function emTransacao(pool, fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const r = await fn(conn);
    await conn.commit();
    return r;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
