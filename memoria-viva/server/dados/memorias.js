// SQL das memórias.
import { colunasDaData, dataDe, valoresDaData } from "../servicos/datas.js";
//
// REGRA DE ACESSO (aprovada):
//   - a DONA do acervo vê, guarda, muda e apaga as memórias dele;
//   - um MEMBRO (quem entrou na família pelo código de convite) só VÊ, e não vê os rascunhos da dona.
//   "dona"   = pessoa com papel 'dona' na família, ligada à conta logada e não removida da árvore.
//   "membro" = qualquer pessoa da família ligada à conta logada e não removida (a dona também é membro).
// Compartilhamento, parentesco, marcação em foto e plano NÃO dão acesso. A checagem está aqui,
// dentro do próprio SQL (o JOIN com a dona ou com "eu"), para que nenhuma rota leia uma memória sem passar por ela.

const SQL_DONA = "dona.papel = 'dona' AND dona.removida_em IS NULL AND dona.id_usuario = ?";
const SQL_MEMBRO = "eu.removida_em IS NULL AND eu.id_usuario = ?";

/** id_pessoa da conta como dona desta família, ou null (não é dona / família não existe). */
export async function idDonaDaFamilia(db, { idFamilia, idUsuario }) {
  const [l] = await db.execute(
    `SELECT dona.id_pessoa FROM pessoa dona WHERE dona.id_familia = ? AND ${SQL_DONA} LIMIT 1`,
    [idFamilia, idUsuario],
  );
  return l[0]?.id_pessoa ?? null;
}

/** O lugar da conta nesta família: { idPessoa, papel }, ou null (não é da família / família não existe). */
export async function papelNaFamilia(db, { idFamilia, idUsuario }) {
  const [l] = await db.execute(
    `SELECT eu.id_pessoa, eu.papel FROM pessoa eu WHERE eu.id_familia = ? AND ${SQL_MEMBRO}
      ORDER BY eu.papel = 'dona' DESC NULLS LAST LIMIT 1`,
    [idFamilia, idUsuario],
  );
  return l[0] ? { idPessoa: l[0].id_pessoa, papel: l[0].papel } : null;
}

// colunas de uma memória (as mesmas para abrir uma e para listar várias)
const COLUNAS = `m.id_memoria, m.id_familia, m.tipo, m.titulo, m.descricao, m.lugar, m.status, m.visibilidade,
            m.criada_em, m.confirmada_em, m.atualizada_em, m.id_capa, m.versao,
            autor.id_usuario AS autor_usuario, autor.id_pessoa AS autor_id, autor.nome AS autor_nome, autor.nome_completo AS autor_nome_completo,
            m.data_modo, m.data_dia, m.data_mes, m.data_ano, m.data_ano_fim, m.data_aprox`;

/** A memória, só se a conta for dona do acervo dela. Senão, null (para quem pergunta, é como se não existisse). */
export async function buscarSeDona(db, { idMemoria, idUsuario }) {
  const [l] = await db.execute(
    `SELECT ${COLUNAS}
       FROM memoria m
       JOIN pessoa dona  ON dona.id_familia = m.id_familia AND ${SQL_DONA}
       JOIN pessoa autor ON autor.id_pessoa = m.enviada_por
      WHERE m.id_memoria = ?`,
    [idUsuario, idMemoria],
  );
  return l[0] || null;
}

/**
 * A memória, se a conta for da família dela (dona ou membro). Membro não vê rascunho. Senão, null.
 * Só para LER: para mudar ou apagar, use buscarSeDona.
 */
export async function buscarSeMembro(db, { idMemoria, idUsuario }) {
  const [l] = await db.execute(
    `SELECT ${COLUNAS}
       FROM memoria m
       JOIN pessoa eu    ON eu.id_familia = m.id_familia AND ${SQL_MEMBRO} AND (eu.papel = 'dona' OR (m.status = 'confirmada' AND m.visibilidade = 'familia'))
       JOIN pessoa autor ON autor.id_pessoa = m.enviada_por
      WHERE m.id_memoria = ?
      LIMIT 1`,
    [idUsuario, idMemoria],
  );
  return l[0] || null;
}

/**
 * Lista do acervo, mais nova primeiro. Chame só depois de conferir que a conta é da família (papelNaFamilia).
 * comRascunhos: só para a dona.
 */
export async function listarDaFamilia(db, { idFamilia, limite, antesDe, comRascunhos = true }) {
  // LIMIT com número já validado (1 a 100); o resto vai como parâmetro
  const [l] = await db.query(
    `SELECT ${COLUNAS}
       FROM memoria m
       JOIN pessoa autor ON autor.id_pessoa = m.enviada_por
      WHERE m.id_familia = ? ${comRascunhos ? "" : "AND m.status = 'confirmada' AND m.visibilidade = 'familia'"} ${antesDe ? "AND m.id_memoria < ?" : ""}
      ORDER BY m.id_memoria DESC
      LIMIT ${Number(limite) + 1}`,
    antesDe ? [idFamilia, antesDe] : [idFamilia],
  );
  return l;
}

/** Feed de todos os acervos em que a conta tem vínculo ativo; nunca inclui privadas/rascunhos. */
export async function listarFeed(db, { idUsuario, limite, antesDe, acervo, minhas }) {
  const [linhas] = await db.execute(
    `SELECT ${COLUNAS}, f.nome AS familia_nome,
      EXISTS (SELECT 1 FROM pessoa d WHERE d.id_familia = m.id_familia AND d.id_usuario = ? AND d.papel = 'dona' AND d.removida_em IS NULL) AS minha_familia
     FROM memoria m JOIN familia f ON f.id_familia = m.id_familia
       JOIN pessoa autor ON autor.id_pessoa = m.enviada_por
     WHERE m.status = 'confirmada' AND m.visibilidade = 'familia'
       AND EXISTS (SELECT 1 FROM pessoa eu WHERE eu.id_familia = m.id_familia AND eu.id_usuario = ? AND eu.removida_em IS NULL)
       ${antesDe ? "AND m.id_memoria < ?" : ""}
       ${acervo ? "AND m.id_familia = ?" : ""}
       ${minhas ? "AND autor.id_usuario = ?" : ""}
     ORDER BY m.id_memoria DESC LIMIT ?`,
    [idUsuario, idUsuario, ...(antesDe ? [antesDe] : []), ...(acervo ? [acervo] : []), ...(minhas ? [idUsuario] : []), limite + 1]);
  return linhas;
}

// ---------- linha da vida ----------
//
// ORDEM (aprovada): pelo COMEÇO do que a pessoa lembra.
//   dia exato → o dia; só mês → o mês; só ano → o ano; década → o primeiro ano; período → o ano em que começa.
//   Empate no mesmo ponto: o mais preciso primeiro (dia, mês, ano, "por volta de", período, década); depois, a ordem
//   em que foram guardadas (id). Memória sem data própria usa a data mais antiga das fotos dela, se houver.
//   Sem nenhuma data (ou "não sei", ou sem ano): grupo "Sem data", no fim, na ordem em que foram guardadas.
// A chave de ordem é calculada aqui, na consulta: nenhuma data inventada é gravada nem mostrada.
//   chave = (ano·10000 + mês·100 + dia)·10 + precisão    (ex.: 12/06/1957 → 195706120; década de 1970 → 197000005)

// `d` = prefixo das colunas da data: "m.data_" (a memória) ou "it.data_" (uma foto dela)
const chaveDe = (d) => `(CASE WHEN ${d}modo IS NULL OR ${d}modo = 'naosei' OR ${d}ano IS NULL THEN NULL ELSE
    (${d}ano * 10000 + CASE WHEN ${d}modo IN ('dia', 'mes') THEN COALESCE(${d}mes, 0) * 100 ELSE 0 END + CASE WHEN ${d}modo = 'dia' THEN COALESCE(${d}dia, 0) ELSE 0 END) * 10
    + CASE ${d}modo WHEN 'dia' THEN CASE WHEN ${d}dia IS NULL THEN CASE WHEN ${d}mes IS NULL THEN 2 ELSE 1 END ELSE 0 END
                    WHEN 'mes' THEN CASE WHEN ${d}mes IS NULL THEN 2 ELSE 1 END
                    WHEN 'ano' THEN CASE WHEN ${d}aprox THEN 3 ELSE 2 END
                    WHEN 'periodo' THEN 4
                    ELSE 5 END
  END)`;

const ORDEM = `COALESCE(${chaveDe("m.data_")}, (SELECT MIN(${chaveDe("it.data_")}) FROM item_memoria it WHERE it.id_memoria = m.id_memoria))`;

// a data (da memória ou de uma foto dela) cobre um ano / uma década / um intervalo? (mesma regra dos filtros da tela)
const ANOS_CERTOS = (d) => `${d}modo IN ('dia', 'mes', 'ano', 'periodo') AND ${d}ano IS NOT NULL`;
const FIM = (d) => `(CASE WHEN ${d}modo = 'periodo' THEN COALESCE(${d}ano_fim, ${d}ano) ELSE ${d}ano END)`;
const cobre = {
  ano: (d) => `(${ANOS_CERTOS(d)} AND ${d}ano <= ? AND ${FIM(d)} >= ?)`,
  decada: (d) => `((${ANOS_CERTOS(d)} AND ${d}ano <= ?::integer + 9 AND ${FIM(d)} >= ?) OR (${d}modo = 'decada' AND ${d}ano = ?))`,
  intervalo: (d) => `((${ANOS_CERTOS(d)} AND ${d}ano <= ? AND ${FIM(d)} >= ?) OR (${d}modo = 'decada' AND ${d}ano <= ? AND ${d}ano + 9 >= ?))`,
};
// na memória OU em alguma foto dela
const naMemoriaOuNasFotos = (cond, params) => ({
  sql: `(${cond("m.data_")} OR EXISTS (SELECT 1 FROM item_memoria it WHERE it.id_memoria = m.id_memoria AND ${cond("it.data_")}))`,
  params: [...params, ...params],
});

function filtrosDaLinha(f) {
  const partes = [];
  const params = [];
  const juntar = ({ sql, params: p }) => { partes.push(sql); params.push(...p); };
  if (f.tipo) juntar({ sql: "m.tipo = ?", params: [f.tipo] });
  if (f.ano) juntar(naMemoriaOuNasFotos(cobre.ano, [f.ano, f.ano]));
  if (f.decada) juntar(naMemoriaOuNasFotos(cobre.decada, [f.decada, f.decada, f.decada]));
  if (f.de != null || f.ate != null) {
    const de = f.de ?? 0, ate = f.ate ?? 9999;
    juntar(naMemoriaOuNasFotos(cobre.intervalo, [ate, de, ate, de]));
  }
  for (const e of f.etiqueta || []) { // várias etiquetas: valem juntas (ex.: Juventude + Natal)
    juntar({
      sql: `(EXISTS (SELECT 1 FROM memoria_etiqueta e WHERE e.id_memoria = m.id_memoria AND e.etiqueta = ?)
             OR EXISTS (SELECT 1 FROM item_memoria it JOIN item_etiqueta ie ON ie.id_item = it.id_item WHERE it.id_memoria = m.id_memoria AND ie.etiqueta = ?))`,
      params: [e, e],
    });
  }
  if (f.pessoa) {
    juntar({
      sql: `(EXISTS (SELECT 1 FROM memoria_pessoa mp WHERE mp.id_memoria = m.id_memoria AND mp.nome_livre = ?)
             OR EXISTS (SELECT 1 FROM item_memoria it JOIN marcacao mc ON mc.id_item = it.id_item WHERE it.id_memoria = m.id_memoria AND mc.nome_livre = ?))`,
      params: [f.pessoa, f.pessoa],
    });
  }
  return { sql: partes.map((p) => ` AND ${p}`).join(""), params };
}

/**
 * Uma página da linha da vida de uma família. Só memórias CONFIRMADAS (rascunho não entra, nem para a dona).
 * Chame só depois de conferir que a conta é da família (papelNaFamilia): a regra de acesso vem ANTES da contagem
 * e da página. depois: { grupo, ordem, id } da última memória da página anterior.
 * Devolve { linhas (memórias completas da página, já na ordem), total, proxima }.
 */
export async function linhaDaFamilia(db, { idFamilia, limite, depois, filtros, somenteCompartilhadas = false }) {
  const f = filtrosDaLinha(filtros);
  const base = `FROM memoria m
                WHERE m.id_familia = ? AND m.status = 'confirmada'${somenteCompartilhadas ? " AND m.visibilidade = 'familia'" : ""}${f.sql}`;
  const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total ${base}`, [idFamilia, ...f.params]);
  const [chaves] = await db.query(
    `SELECT t.id_memoria, t.grupo, t.ordem FROM (
       SELECT x.id_memoria, CASE WHEN x.o IS NULL THEN 1 ELSE 0 END AS grupo, COALESCE(x.o, 0) AS ordem
         FROM (SELECT m.id_memoria, ${ORDEM} AS o ${base}) x
     ) t
     ${depois ? "WHERE (t.grupo, t.ordem, t.id_memoria) > (?, ?, ?)" : ""}
     ORDER BY t.grupo, t.ordem, t.id_memoria
     LIMIT ${Number(limite) + 1}`,
    [idFamilia, ...f.params, ...(depois ? [depois.grupo, depois.ordem, depois.id] : [])],
  );
  const temMais = chaves.length > limite;
  const pagina = chaves.slice(0, limite);
  if (!pagina.length) return { linhas: [], total: Number(total), proxima: null };
  const [linhas] = await db.query(
    `SELECT ${COLUNAS} FROM memoria m
       JOIN pessoa autor ON autor.id_pessoa = m.enviada_por
      WHERE m.id_memoria IN (${pagina.map(() => "?").join(", ")})`,
    pagina.map((c) => c.id_memoria),
  );
  const porId = new Map(linhas.map((l) => [l.id_memoria, l]));
  const ultima = pagina[pagina.length - 1];
  return {
    // anoNaLinha: o ano em que a memória entra na linha (o da data dela ou o da foto mais antiga); null = sem data
    linhas: pagina
      .map((c) => ({ ...porId.get(c.id_memoria), semData: c.grupo === 1, anoNaLinha: c.grupo === 1 ? null : Math.floor(Number(c.ordem) / 100000) }))
      .filter((l) => l.id_memoria),
    total: Number(total),
    proxima: temMais ? `${ultima.grupo}.${ultima.ordem}.${ultima.id_memoria}` : null,
  };
}

/**
 * Etiquetas, pessoas e itens de várias memórias de uma vez: uma consulta por tabela, não uma por memória.
 * Devolve Map(id_memoria → { etiquetas, pessoas, itens }). Chame só com memórias já liberadas pela regra de acesso.
 */
export async function complementos(db, linhas) {
  const resultado = new Map(linhas.map((m) => [m.id_memoria, { etiquetas: [], pessoas: [], itens: [] }]));
  if (!linhas.length) return resultado;
  const ids = linhas.map((m) => m.id_memoria);
  // "?, ?, ?" para a lista de ids (os valores vão como parâmetros)
  const em = async (sql, lista) => (lista.length ? (await db.query(sql.replace("(?)", `(${lista.map(() => "?").join(", ")})`), lista))[0] : []);

  for (const r of await em("SELECT id_memoria, etiqueta FROM memoria_etiqueta WHERE id_memoria IN (?) ORDER BY etiqueta", ids)) {
    resultado.get(r.id_memoria).etiquetas.push(r.etiqueta);
  }
  for (const r of await em("SELECT id_memoria, nome_livre FROM memoria_pessoa WHERE id_memoria IN (?) ORDER BY id_memoria_pessoa", ids)) {
    if (r.nome_livre) resultado.get(r.id_memoria).pessoas.push(r.nome_livre);
  }

  // fotos enviadas (em ordem), com o que se sabe de cada arquivo, as marcações e as etiquetas
  const itens = await em(
    `SELECT it.id_item, it.id_memoria, it.tipo, it.anexo, it.id_arquivo, it.legenda, it.lugar, it.observacao,
            it.data_modo, it.data_dia, it.data_mes, it.data_ano, it.data_ano_fim, it.data_aprox,
            a.mime, a.largura, a.altura, a.tamanho_bytes, a.nome_miniatura
       FROM item_memoria it
       LEFT JOIN arquivo a ON a.id_arquivo = it.id_arquivo
      WHERE it.id_memoria IN (?)
      ORDER BY it.id_memoria, it.ordem, it.id_item`,
    ids,
  );
  const porItem = new Map();
  for (const r of itens) {
    const it = {
      id: r.id_item,
      idArquivo: r.id_arquivo,
      tipo: r.tipo,
      anexo: Boolean(r.anexo),
      legenda: r.legenda,
      data: dataDe(r, "data_"),
      lugar: r.lugar,
      observacao: r.observacao,
      etiquetas: [],
      marcas: [],
      // dados do arquivo (null se ele sumiu: a tela mostra "arquivo indisponível")
      arquivo: r.mime ? { mime: r.mime, largura: r.largura, altura: r.altura, tamanho: Number(r.tamanho_bytes), temMiniatura: Boolean(r.nome_miniatura) } : null,
    };
    porItem.set(r.id_item, it);
    resultado.get(r.id_memoria).itens.push(it);
  }
  const idsItens = [...porItem.keys()];
  for (const r of await em("SELECT id_item, etiqueta FROM item_etiqueta WHERE id_item IN (?) ORDER BY etiqueta", idsItens)) {
    porItem.get(r.id_item).etiquetas.push(r.etiqueta);
  }
  for (const r of await em("SELECT id_item, nome_livre, pos_x, pos_y FROM marcacao WHERE id_item IN (?) ORDER BY id_marcacao", idsItens)) {
    if (r.nome_livre) porItem.get(r.id_item).marcas.push({ nome: r.nome_livre, x: r.pos_x == null ? null : Number(r.pos_x), y: r.pos_y == null ? null : Number(r.pos_y) });
  }
  return resultado;
}

// ---------- gravação (sempre dentro de uma transação, ver servicos/memorias.js) ----------

const COLUNAS_DATA = colunasDaData("data_");

export async function criarMemoria(db, m) {
  const [r] = await db.execute(
    `INSERT INTO memoria (id_familia, tipo, titulo, descricao, ${COLUNAS_DATA.join(", ")}, lugar, id_capa, enviada_por, status, visibilidade, confirmada_em)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${m.status === "confirmada" ? "CURRENT_TIMESTAMP" : "NULL"}) RETURNING id_memoria AS id`,
    [m.idFamilia, m.tipo, m.titulo, m.descricao, ...valoresDaData(m.data), m.lugar, m.capa ?? null, m.enviadaPor, m.status, m.visibilidade],
  );
  return r.insertId;
}

export async function criarEtiquetas(db, idMemoria, lista) {
  for (const e of lista) await db.execute("INSERT INTO memoria_etiqueta (id_memoria, etiqueta) VALUES (?, ?)", [idMemoria, e]);
}

export async function criarPessoas(db, idMemoria, nomes) {
  for (const nome of nomes) await db.execute("INSERT INTO memoria_pessoa (id_memoria, nome_livre) VALUES (?, ?) RETURNING id_memoria_pessoa AS id", [idMemoria, nome]);
}

/**
 * Apaga a memória e tudo o que pertence a ela (itens, pessoas, etiquetas, comentários,
 * reações, compartilhamentos e palpites da IA). Não dá para desfazer.
 * Chame só dentro de uma transação e depois de conferir que a conta é dona (servicos/memorias.js).
 */
export async function apagarMemoria(db, idMemoria) {
  const [[m]] = await db.execute("SELECT id_capa FROM memoria WHERE id_memoria = ? FOR UPDATE", [idMemoria]);
  if (!m) return null;
  const arquivos = await arquivosDaMemoria(db, idMemoria, m.id_capa);

  // primeiro o que aponta para os itens, depois os itens, depois o resto (ordem das chaves estrangeiras)
  await db.execute("DELETE FROM sugestao_ia WHERE id_memoria = ?", [idMemoria]);
  await db.execute("DELETE FROM marcacao mc USING item_memoria it WHERE it.id_item = mc.id_item AND it.id_memoria = ?", [idMemoria]);
  await db.execute("DELETE FROM item_etiqueta ie USING item_memoria it WHERE it.id_item = ie.id_item AND it.id_memoria = ?", [idMemoria]);
  for (const tabela of ["item_memoria", "memoria_pessoa", "memoria_etiqueta", "comentario", "reacao", "compartilhamento", "memoria"]) {
    await db.execute(`DELETE FROM ${tabela} WHERE id_memoria = ?`, [idMemoria]); // nome da tabela vem da lista fixa acima
  }
  return arquivos; // os arquivos que eram desta memória (quem chama apaga os que não são usados por mais nada)
}

/** Ids dos arquivos de uma memória (itens e capa). */
export async function arquivosDaMemoria(db, idMemoria, idCapa = null) {
  const [l] = await db.execute("SELECT id_arquivo FROM item_memoria WHERE id_memoria = ? AND id_arquivo IS NOT NULL", [idMemoria]);
  return [...new Set([...l.map((x) => x.id_arquivo), idCapa].filter(Boolean))];
}

/** Grava os itens (fotos) na ordem em que vieram. Os arquivos já foram conferidos (servicos/memorias.js). */
export async function criarItens(db, idMemoria, itens) {
  for (const [ordem, it] of itens.entries()) {
    const [r] = await db.execute(
      `INSERT INTO item_memoria (id_memoria, tipo, anexo, id_arquivo, ordem, legenda, ${COLUNAS_DATA.join(", ")}, lugar, observacao)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id_item AS id`,
      [idMemoria, it.tipo, it.anexo, it.idArquivo, ordem, it.legenda, ...valoresDaData(it.data), it.lugar, it.observacao],
    );
    for (const e of it.etiquetas) await db.execute("INSERT INTO item_etiqueta (id_item, etiqueta) VALUES (?, ?)", [r.insertId, e]);
    for (const k of it.marcas) {
      await db.execute("INSERT INTO marcacao (id_item, nome_livre, pos_x, pos_y) VALUES (?, ?, ?, ?) RETURNING id_marcacao AS id", [r.insertId, k.nome, k.x, k.y]);
    }
  }
}

/** Tira os itens, com marcações, etiquetas e palpites ligados a eles. */
export async function limparItens(db, idMemoria) {
  const doItem = "USING item_memoria it WHERE it.id_item = x.id_item AND it.id_memoria = ?";
  await db.execute(`DELETE FROM sugestao_ia x ${doItem}`, [idMemoria]);
  await db.execute(`DELETE FROM marcacao x ${doItem}`, [idMemoria]);
  await db.execute(`DELETE FROM item_etiqueta x ${doItem}`, [idMemoria]);
  await db.execute("DELETE FROM item_memoria WHERE id_memoria = ?", [idMemoria]);
}

// ---------- edição (dentro de transação, depois de conferir a dona) ----------

/** Trava a memória até o fim da transação e devolve tipo, status e capa atuais. */
export async function travar(db, idMemoria) {
  const [[m]] = await db.execute("SELECT id_memoria, id_familia, tipo, status, visibilidade, id_capa, versao FROM memoria WHERE id_memoria = ? FOR UPDATE", [idMemoria]);
  return m || null;
}

/**
 * Troca os campos principais e sobe a versão. confirmada_em: guarda a primeira confirmação.
 * capa: undefined = fica a atual; null = sem capa; número = esse arquivo.
 */
export async function atualizarMemoria(db, idMemoria, m) {
  const comCapa = m.capa !== undefined;
  await db.execute(
    `UPDATE memoria SET titulo = ?, descricao = ?, ${COLUNAS_DATA.map((c) => `${c} = ?`).join(", ")}, lugar = ?, status = ?, visibilidade = ?,
            confirmada_em = CASE WHEN ? = 'confirmada' THEN COALESCE(confirmada_em, CURRENT_TIMESTAMP) ELSE NULL END,
            ${comCapa ? "id_capa = ?," : ""}
            atualizada_em = CURRENT_TIMESTAMP, versao = versao + 1
      WHERE id_memoria = ?`,
    [m.titulo, m.descricao, ...valoresDaData(m.data), m.lugar, m.status, m.visibilidade, m.status, ...(comCapa ? [m.capa] : []), idMemoria],
  );
}

/** Tira etiquetas e pessoas, para gravar as novas (a edição manda a memória inteira). Os itens não são tocados aqui. */
export async function limparConteudo(db, idMemoria) {
  for (const tabela of ["memoria_etiqueta", "memoria_pessoa"]) {
    await db.execute(`DELETE FROM ${tabela} WHERE id_memoria = ?`, [idMemoria]); // nome da tabela vem da lista fixa acima
  }
}
