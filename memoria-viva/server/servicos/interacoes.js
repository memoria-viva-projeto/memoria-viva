// Acesso ao feed sempre derivado da sessão, nunca de pessoa/família indicada pelo cliente.
import { emTransacao } from "../db.js";
import { ErroApi, naoEncontrado } from "../erros.js";

async function resumo(db, id, eu) {
  const [[curtida]] = await db.execute("SELECT COUNT(*)::int AS total, COALESCE(bool_or(id_pessoa = ?), false) AS minha FROM reacao WHERE id_memoria = ?", [eu.id_pessoa, id]);
  const [[presenca]] = await db.execute("SELECT COUNT(*)::int AS total, COALESCE(bool_or(id_pessoa = ?), false) AS minha FROM presenca_memoria WHERE id_memoria = ?", [eu.id_pessoa, id]);
  const [presentes] = await db.execute("SELECT COALESCE(p.nome, p.nome_completo, 'Familiar') AS nome FROM presenca_memoria a JOIN pessoa p USING (id_pessoa) WHERE a.id_memoria = ? ORDER BY a.criado_em LIMIT 100", [id]);
  const [comentarios] = await db.execute(`SELECT c.id_comentario AS id, COALESCE(p.nome, p.nome_completo, 'Familiar') AS nome, c.texto, c.criado_em AS "criadoEm",
    (c.id_pessoa = ?) AS meu, COUNT(*) OVER()::int AS total FROM comentario c JOIN pessoa p USING (id_pessoa)
    WHERE c.id_memoria = ? ORDER BY c.id_comentario DESC LIMIT 100`, [eu.id_pessoa, id]);
  const [[denuncia]] = await db.execute("SELECT EXISTS (SELECT 1 FROM denuncia_memoria WHERE id_memoria = ? AND id_pessoa = ?) AS enviada", [id, eu.id_pessoa]);
  const dona = eu.papel === "dona";
  const denuncias = dona ? (await db.execute(`SELECT id_denuncia AS id, motivo, detalhes, estado, criado_em AS "criadoEm"
    FROM denuncia_memoria WHERE id_memoria = ? ORDER BY (estado = 'pendente') DESC, id_denuncia DESC LIMIT 100`, [id]))[0] : [];
  return { curtida, presenca, presentes: presentes.map((p) => p.nome), totalComentarios: comentarios[0]?.total ?? 0,
    comentarios: comentarios.reverse().map(({ total, ...c }) => ({ ...c, podeApagar: dona || c.meu })),
    dona, denunciado: denuncia.enviada, denuncias };
}

export async function interagir(pool, { idUsuario, idMemoria: id, acao = "ler", dados = {} }) {
  return emTransacao(pool, async (db) => {
    const [[eu]] = await db.execute(`SELECT eu.id_pessoa, eu.papel FROM memoria m JOIN pessoa eu ON eu.id_familia = m.id_familia
      WHERE m.id_memoria = ? AND m.status = 'confirmada' AND m.visibilidade = 'familia'
        AND eu.id_usuario = ? AND eu.removida_em IS NULL
      ORDER BY (eu.papel = 'dona') DESC, eu.id_pessoa LIMIT 1 FOR SHARE OF m, eu`, [id, idUsuario]);
    if (!eu) throw naoEncontrado("Não encontramos esta memória compartilhada.");
    if (acao === "curtida" || acao === "presenca") {
      const tabela = acao === "curtida" ? "reacao" : "presenca_memoria";
      if (dados.ativo) await db.execute(`INSERT INTO ${tabela} (id_memoria, id_pessoa) VALUES (?, ?) ON CONFLICT DO NOTHING`, [id, eu.id_pessoa]);
      else await db.execute(`DELETE FROM ${tabela} WHERE id_memoria = ? AND id_pessoa = ?`, [id, eu.id_pessoa]);
    } else if (acao === "comentar") {
      await db.execute("INSERT INTO comentario (id_memoria, id_pessoa, texto) VALUES (?, ?, ?)", [id, eu.id_pessoa, dados.texto]);
    } else if (acao === "apagarComentario") {
      const [r] = await db.execute("DELETE FROM comentario WHERE id_memoria = ? AND id_comentario = ? AND (id_pessoa = ? OR ?::boolean)", [id, dados.id, eu.id_pessoa, eu.papel === "dona"]);
      if (!r.affectedRows) throw naoEncontrado("Não encontramos este comentário.");
    } else if (acao === "denunciar") {
      if (eu.papel === "dona") throw new ErroApi(403, "SEM_PERMISSAO", "Você pode editar ou apagar sua própria publicação.");
      await db.execute("INSERT INTO denuncia_memoria (id_memoria, id_pessoa, motivo, detalhes) VALUES (?, ?, ?, ?) ON CONFLICT (id_memoria, id_pessoa) DO NOTHING", [id, eu.id_pessoa, dados.motivo, dados.detalhes]);
    } else if (acao === "analisar") {
      if (eu.papel !== "dona") throw naoEncontrado("Não encontramos esta denúncia.");
      const [r] = await db.execute("UPDATE denuncia_memoria SET estado = 'analisada' WHERE id_memoria = ? AND id_denuncia = ?", [id, dados.id]);
      if (!r.affectedRows) throw naoEncontrado("Não encontramos esta denúncia.");
    }
    return resumo(db, id, eu);
  });
}
