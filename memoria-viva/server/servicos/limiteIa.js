// Limite diário persistente no PostgreSQL, sem gravar textos do chat.
// O UPSERT é atômico: dois pedidos simultâneos não ultrapassam a cota.
import { ErroApi } from "../erros.js";

export async function reservarUsoIa(pool, idUsuario, limite, dia = new Date().toISOString().slice(0, 10)) {
  // Só contabiliza o dia em curso. Não guarda histórico diário por conta.
  await pool.execute("DELETE FROM uso_ia_texto WHERE id_usuario = ? AND dia < ?", [idUsuario, dia]);
  const [r] = await pool.execute(`
    INSERT INTO uso_ia_texto (id_usuario, dia, quantidade) VALUES (?, ?, 1)
    ON CONFLICT (id_usuario, dia) DO UPDATE
      SET quantidade = uso_ia_texto.quantidade + 1
      WHERE uso_ia_texto.quantidade < ?
  `, [idUsuario, dia, limite]);
  if (!r.affectedRows) throw new ErroApi(429, "COTA_IA_ATINGIDA", `Você atingiu o limite de ${limite} mensagens de IA de hoje. Tente amanhã (horário UTC).`);
  return dia;
}

export async function devolverUsoIa(pool, idUsuario, dia) {
  try {
    await pool.execute("UPDATE uso_ia_texto SET quantidade = GREATEST(quantidade - 1, 0) WHERE id_usuario = ? AND dia = ?", [idUsuario, dia]);
  } catch { /* não oculta o erro original do provedor */ }
}

// Cota mensal do acervo selecionado + limite diário global da conta (proteção da API).
// Nenhum texto nem histórico é salvo. A reserva das duas cotas é uma única transação.
export async function reservarNoAcervo(pool, idUsuario, limiteDiario, idPedido) {
  const { emTransacao } = await import("../db.js");
  return emTransacao(pool, async db=>{
    const [[a]] = await db.execute(`SELECT f.id_familia, eu.papel, pl.creditos_ia_mes, pl.limite_membros
      FROM pessoa eu JOIN familia f ON f.id_familia=eu.id_familia
      JOIN pessoa dona ON dona.id_familia=f.id_familia AND dona.papel='dona' AND dona.removida_em IS NULL
      JOIN usuario u ON u.id_usuario=dona.id_usuario JOIN plano pl ON pl.id_plano=u.id_plano
      WHERE eu.id_usuario=? AND eu.removida_em IS NULL AND ${idPedido==null?"eu.papel='dona'":"f.id_familia=?"}
      LIMIT 1 FOR SHARE OF eu,f,u`,[idUsuario,...(idPedido==null?[]:[idPedido])]);
    if(!a) throw new ErroApi(404,"NAO_ENCONTRADO","Não encontramos este acervo na sua conta.");
    if(a.papel!=="dona" && a.limite_membros===1) throw new ErroApi(409,"ACERVO_CONGELADO","O plano desta família não libera novas mensagens de IA.");
    const dia=await reservarUsoIa(db,idUsuario,limiteDiario);
    const mes=dia.slice(0,7)+"-01";
    const limite=a.creditos_ia_mes;
    if(limite!=null) {
      if(limite<=0) throw new ErroApi(429,"COTA_ACERVO_ATINGIDA","Este acervo não tem mensagens de IA disponíveis.");
      const [r]=await db.execute(`INSERT INTO uso_ia_acervo_mes (id_familia,mes,quantidade) VALUES (?,?,1)
        ON CONFLICT(id_familia,mes) DO UPDATE SET quantidade=uso_ia_acervo_mes.quantidade+1
        WHERE uso_ia_acervo_mes.quantidade < ?`,[a.id_familia,mes,limite]);
      if(!r.affectedRows) throw new ErroApi(429,"COTA_ACERVO_ATINGIDA","O limite mensal de IA deste acervo acabou. Escolha outro acervo ao iniciar uma nova conversa.");
    }
    return {dia,mes,idFamilia:a.id_familia,contou:limite!=null};
  });
}

export async function devolverNoAcervo(pool,idUsuario,reserva) {
  await devolverUsoIa(pool,idUsuario,reserva.dia);
  if(reserva.contou) {
    try { await pool.execute("UPDATE uso_ia_acervo_mes SET quantidade=GREATEST(quantidade-1,0) WHERE id_familia=? AND mes=?",[reserva.idFamilia,reserva.mes]); }
    catch { /* preserva erro original */ }
  }
}
