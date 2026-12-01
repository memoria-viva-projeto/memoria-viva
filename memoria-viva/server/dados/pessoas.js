// SQL da árvore: pessoas e laços (parentescos).
// REGRA DE ACESSO (a mesma das memórias): a DONA vê e muda a árvore; o MEMBRO (entrou pelo código) vê a
// árvore e muda só a própria pessoa (o perfil dele). Toda busca por id passa por um JOIN com a dona ou
// com "eu"; quem não pode recebe null (a rota responde 404).
import { colunasDaData, valoresDaData } from "../servicos/datas.js";

const SQL_DONA = "dona.papel = 'dona' AND dona.removida_em IS NULL AND dona.id_usuario = ?";

// nascimento (nasc_*) e falecimento (fal_*) ficam em colunas da própria pessoa (migração 005)
const COLUNAS_PESSOA = `p.id_pessoa, p.id_familia, p.id_usuario, p.papel, p.nome, p.nome_completo, p.genero, p.faleceu,
       p.origem, p.bio, p.cor, p.cidade_natal, p.cidade_atual, p.profissao, p.comida_favorita, p.musica_favorita,
       p.lugar_favorito, p.capa, p.removida_em, p.criada_em,
       p.nasc_modo, p.nasc_dia, p.nasc_mes, p.nasc_ano, p.nasc_ano_fim, p.nasc_aprox,
       p.fal_modo, p.fal_dia, p.fal_mes, p.fal_ano, p.fal_ano_fim, p.fal_aprox`;

/** Pessoas, laços e gostos de uma família. Chame só depois de conferir que a conta é dona. */
export async function arvore(db, idFamilia) {
  const [pessoas] = await db.execute(
    `SELECT ${COLUNAS_PESSOA} FROM pessoa p WHERE p.id_familia = ? ORDER BY p.id_pessoa`,
    [idFamilia],
  );
  const [lacos] = await db.execute("SELECT * FROM laco WHERE id_familia = ? ORDER BY id_laco", [idFamilia]);
  const [gostos] = await db.execute(
    `SELECT g.id_pessoa, g.gosto FROM pessoa_gosto g JOIN pessoa p ON p.id_pessoa = g.id_pessoa
      WHERE p.id_familia = ? ORDER BY g.id_pessoa_gosto`,
    [idFamilia],
  );
  return { pessoas, lacos, gostos };
}

/** A pessoa, só se a conta for dona da família dela. `travar` = trava a linha até o fim da transação. */
export async function buscarSeDona(db, { idPessoa, idUsuario, travar = false }) {
  const [l] = await db.execute(
    `SELECT ${COLUNAS_PESSOA}
       FROM pessoa p
       JOIN pessoa dona ON dona.id_familia = p.id_familia AND ${SQL_DONA}
      WHERE p.id_pessoa = ? ${travar ? "FOR UPDATE OF p" : ""}`,
    [idUsuario, idPessoa],
  );
  return l[0] || null;
}

/** A pessoa, se a conta for da família dela (dona ou membro). Só para LER. */
export async function buscarSeMembro(db, { idPessoa, idUsuario }) {
  const [l] = await db.execute(
    `SELECT ${COLUNAS_PESSOA}
       FROM pessoa p
       JOIN pessoa eu ON eu.id_familia = p.id_familia AND eu.removida_em IS NULL AND eu.id_usuario = ?
      WHERE p.id_pessoa = ?
      LIMIT 1`,
    [idUsuario, idPessoa],
  );
  return l[0] || null;
}

/** A própria pessoa da conta (o perfil dela nesta família), se ainda estiver na árvore. */
export async function buscarPropria(db, { idPessoa, idUsuario, travar = false }) {
  const [l] = await db.execute(
    `SELECT ${COLUNAS_PESSOA}
       FROM pessoa p
      WHERE p.id_pessoa = ? AND p.id_usuario = ? AND p.removida_em IS NULL ${travar ? "FOR UPDATE OF p" : ""}`,
    [idPessoa, idUsuario],
  );
  return l[0] || null;
}

export async function gostosDe(db, idPessoa) {
  const [l] = await db.execute("SELECT gosto FROM pessoa_gosto WHERE id_pessoa = ? ORDER BY id_pessoa_gosto", [idPessoa]);
  return l.map((g) => g.gosto);
}

// ---------- gravação (sempre dentro de transação) ----------

// nome na tela → coluna no banco (só estes campos podem ser gravados; o resto nunca vem do cliente)
const COLUNA = {
  nome: "nome", nomeCompleto: "nome_completo", genero: "genero", faleceu: "faleceu", origem: "origem", bio: "bio", cor: "cor",
  cidadeNatal: "cidade_natal", cidadeAtual: "cidade_atual", profissao: "profissao", capa: "capa",
};
const favoritosEmColunas = (f) => ({ comida_favorita: f.comida ?? null, musica_favorita: f.musica ?? null, lugar_favorito: f.lugar ?? null });

/** Data da tela → { coluna: valor } das 6 colunas (prefixo nasc_ ou fal_). */
function colunasData(prefixo, d) {
  const v = valoresDaData(d);
  return Object.fromEntries(colunasDaData(prefixo).map((c, i) => [c, v[i]]));
}

/** Cria um familiar: sempre papel "familiar" e sem conta vinculada. Devolve o id. */
export async function criar(db, { idFamilia, dados }) {
  const valores = {
    id_familia: idFamilia,
    papel: "familiar",
    ...colunasData("nasc_", dados.nascimento),
    ...colunasData("fal_", dados.falecimento),
  };
  for (const [campo, coluna] of Object.entries(COLUNA)) if (dados[campo] !== undefined) valores[coluna] = dados[campo];
  if (dados.favoritos) Object.assign(valores, favoritosEmColunas(dados.favoritos));
  const cols = Object.keys(valores); // nomes vindos só da lista fixa acima
  const [r] = await db.execute(
    `INSERT INTO pessoa (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")}) RETURNING id_pessoa AS id`,
    cols.map((c) => valores[c]),
  );
  if (dados.gostos) await trocarGostos(db, r.insertId, dados.gostos);
  return r.insertId;
}

/** Muda só os campos que vieram. `atual` é a linha de buscarSeDona (para trocar as datas). */
export async function mudar(db, atual, dados) {
  const valores = {};
  for (const [campo, coluna] of Object.entries(COLUNA)) {
    if (campo in dados) valores[coluna] = dados[campo] ?? (campo === "faleceu" ? false : null);
  }
  if ("favoritos" in dados) Object.assign(valores, favoritosEmColunas(dados.favoritos || {}));
  if ("nascimento" in dados) Object.assign(valores, colunasData("nasc_", dados.nascimento));
  if ("falecimento" in dados) Object.assign(valores, colunasData("fal_", dados.falecimento));
  const cols = Object.keys(valores);
  if (cols.length) {
    await db.execute(`UPDATE pessoa SET ${cols.map((c) => `${c} = ?`).join(", ")} WHERE id_pessoa = ?`, [
      ...cols.map((c) => valores[c]),
      atual.id_pessoa,
    ]);
  }
  if ("gostos" in dados) await trocarGostos(db, atual.id_pessoa, dados.gostos || []);
}

async function trocarGostos(db, idPessoa, gostos) {
  await db.execute("DELETE FROM pessoa_gosto WHERE id_pessoa = ?", [idPessoa]);
  for (const g of gostos) await db.execute("INSERT INTO pessoa_gosto (id_pessoa, gosto) VALUES (?, ?) RETURNING id_pessoa_gosto AS id", [idPessoa, g]);
}

/** Tira da árvore: a pessoa continua no banco (e nas memórias em que aparece); só os laços dela são desfeitos. */
export async function tirarDaArvore(db, idPessoa) {
  await db.execute("UPDATE pessoa SET removida_em = CURRENT_TIMESTAMP WHERE id_pessoa = ? AND removida_em IS NULL", [idPessoa]);
  await db.execute("DELETE FROM laco WHERE id_de = ? OR id_para = ?", [idPessoa, idPessoa]);
}

// ---------- laços ----------

/** As duas pessoas são desta família e estão na árvore? Trava as duas linhas até o fim da transação. */
export async function ambasNaFamilia(db, { idFamilia, de, para }) {
  const [l] = await db.execute(
    "SELECT id_pessoa FROM pessoa WHERE id_familia = ? AND removida_em IS NULL AND id_pessoa IN (?, ?) FOR UPDATE",
    [idFamilia, de, para],
  );
  return l.length === 2;
}

/** Um laço por par de pessoas: o novo substitui o que houver entre as duas (como a tela faz). */
export async function criarLaco(db, { idFamilia, l }) {
  await db.execute("DELETE FROM laco WHERE (id_de = ? AND id_para = ?) OR (id_de = ? AND id_para = ?)", [l.de, l.para, l.para, l.de]);
  const [r] = await db.execute(
    "INSERT INTO laco (id_familia, tipo, id_de, id_para, modo, rotulo, rotulo_volta) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id_laco AS id",
    [idFamilia, l.tipo, l.de, l.para, l.modo, l.rotulo, l.rotuloVolta],
  );
  return r.insertId;
}

export async function buscarLaco(db, idLaco) {
  const [l] = await db.execute("SELECT * FROM laco WHERE id_laco = ?", [idLaco]);
  return l[0] || null;
}

/** O laço, só se a conta for dona da família dele. */
export async function buscarLacoSeDona(db, { idLaco, idUsuario }) {
  const [l] = await db.execute(
    `SELECT l.* FROM laco l JOIN pessoa dona ON dona.id_familia = l.id_familia AND ${SQL_DONA} WHERE l.id_laco = ?`,
    [idUsuario, idLaco],
  );
  return l[0] || null;
}

export async function apagarLaco(db, idLaco) {
  await db.execute("DELETE FROM laco WHERE id_laco = ?", [idLaco]);
}
