// Publicar uma memória própria em vários acervos: cada destino guarda uma cópia independente.
// O servidor resolve a origem e verifica todos os vínculos antes de criar qualquer publicação.
import { Readable } from "node:stream";
import { emTransacao } from "../db.js";
import { ErroApi, naoEncontrado } from "../erros.js";
import { subpastaDaFamilia } from "../armazenamento.js";
import * as a from "../dados/arquivos.js";
import * as m from "../dados/memorias.js";
import * as c from "../dados/convites.js";
import { completas } from "./memorias.js";
import { erroSemEspaco } from "./planos.js";

const erro = () => naoEncontrado("Não encontramos esta memória na sua conta.");
async function origem(db, idUsuario, idMemoria) {
  const r = await m.buscarSeDona(db, { idUsuario, idMemoria });
  if (!r || r.autor_usuario !== idUsuario || r.status !== "confirmada") throw erro();
  return r;
}
export async function publicacoes(pool, { idUsuario, idMemoria }) {
  await origem(pool,idUsuario,idMemoria);
  const [linhas] = await pool.execute(`SELECT pf.id_familia AS "idFamilia", pf.id_publicacao AS "idMemoria", f.nome
    FROM publicacao_familia pf JOIN familia f ON f.id_familia = pf.id_familia
    WHERE pf.id_origem = ? AND EXISTS (SELECT 1 FROM pessoa p WHERE p.id_familia = f.id_familia AND p.id_usuario = ? AND p.removida_em IS NULL)
    ORDER BY pf.id_familia`, [idMemoria,idUsuario]);
  return linhas;
}
export async function publicar(pool, arm, { idUsuario, idMemoria, familias }) {
  const externos = [];
  const destinos = [...new Set(familias)].sort((x,y)=>x-y);
  try {
    return await emTransacao(pool, async db => {
      // Bloqueia todos os acervos envolvidos em ordem estável (incluindo a origem).
      const inicial = await origem(db,idUsuario,idMemoria);
      for (const id of [...new Set([inicial.id_familia,...destinos])].sort((x,y)=>x-y)) await a.travarFamilia(db,id);
      await m.travar(db,idMemoria);
      const r = await origem(db,idUsuario,idMemoria);
      const [mem] = await completas(db,[r]);
      const ids = [...new Set(mem.itens.map(it=>it.idArquivo).filter(Boolean))];
      const arquivos = await a.daFamilia(db,r.id_familia,ids);
      if (mem.itens.some(it=>!it.idArquivo)) throw new ErroApi(409,"ARQUIVO_AUSENTE","Uma das fotos não está mais disponível.");
      if (ids.length !== arquivos.length) throw new ErroApi(409,"ARQUIVO_AUSENTE","Uma das fotos não está mais disponível.");
      const total = arquivos.reduce((n,x)=>n+Number(x.tamanho_bytes||0)+Number(x.tamanho_miniatura||0),0);
      const pendentes = [], resultado = [];
      for (const id of destinos) {
        if (id === r.id_familia) throw new ErroApi(400,"DESTINO_PROPRIO","Use a visibilidade da própria memória para publicar na sua família.");
        const [[v]] = await db.execute("SELECT id_pessoa FROM pessoa WHERE id_familia = ? AND id_usuario = ? AND removida_em IS NULL FOR SHARE", [id,idUsuario]);
        if (!v) throw naoEncontrado("Você não faz parte de um dos acervos escolhidos.");
        const [[ja]] = await db.execute("SELECT id_publicacao FROM publicacao_familia WHERE id_origem = ? AND id_familia = ?", [idMemoria,id]);
        if (ja) { resultado.push({ idFamilia:id,idMemoria:ja.id_publicacao }); continue; }
        await db.execute("SELECT us.id_usuario FROM pessoa d JOIN usuario us ON us.id_usuario=d.id_usuario WHERE d.id_familia=? AND d.papel='dona' AND d.removida_em IS NULL FOR SHARE OF us",[id]);
        const { achou, limite } = await c.limiteDaFamilia(db,id);
        if (!achou || limite === 1 || (limite != null && await c.contarMembros(db,id)>limite))
          throw new ErroApi(409,"ACERVO_CONGELADO","O plano de uma das famílias não permite novas publicações.");
        const espaco = await a.espaco(db,id);
        if (espaco.limite == null || espaco.usado+total>espaco.limite) throw erroSemEspaco(espaco.limite||0);
        pendentes.push({ id, pessoa:v.id_pessoa });
      }
      // Só depois de todos os destinos aprovados, copia os bytes, sem compartilhar caminhos.
      for (const { id,pessoa } of pendentes) {
        const mapa = new Map();
        for (const x of arquivos) {
          const copiar = async (nome,tamanho,limite) => {
            let bytes;
            try { bytes = await arm.ler({ subpasta:x.subpasta,nome },db); }
            catch { throw new ErroApi(409,"FOTO_INDISPONIVEL","Uma foto ainda não está disponível no servidor. Sincronize as fotos antigas ou envie novamente."); }
            if (!bytes.length || bytes.length>limite || (tamanho != null && bytes.length!==Number(tamanho))) throw new ErroApi(409,"FOTO_INDISPONIVEL","Uma foto está incompleta.");
            const local = await arm.gravar(Readable.from([bytes]),{ limite,subpasta:subpastaDaFamilia(id),db });
            if (arm.tipo !== "postgres") externos.push(local);
            return local;
          };
          const arq=await copiar(x.nome_arquivo,x.tamanho_bytes,20*1024*1024);
          const novo=await a.criar(db,{ idFamilia:id,tipo:x.tipo,subpasta:arq.subpasta,nome:arq.nome,mime:x.mime,tamanho:arq.tamanho,largura:x.largura,altura:x.altura,nomeOriginal:x.nome_original,enviadoPor:idUsuario });
          if(x.nome_miniatura) { const mini=await copiar(x.nome_miniatura,x.tamanho_miniatura,2*1024*1024); await a.trocarMiniatura(db,novo,mini); }
          mapa.set(x.id_arquivo,novo);
        }
        const espacoFinal=await a.espaco(db,id);
        if(espacoFinal.limite==null||espacoFinal.usado>espacoFinal.limite) throw erroSemEspaco(espacoFinal.limite||0);
        const idNovo=await m.criarMemoria(db,{ ...mem,idFamilia:id,enviadaPor:pessoa,capa:mapa.get(mem.capa)||null,visibilidade:"familia",status:"confirmada" });
        await m.criarEtiquetas(db,idNovo,mem.etiquetas);
        await m.criarPessoas(db,idNovo,mem.pessoas);
        await m.criarItens(db,idNovo,mem.itens.map(it=>({...it,idArquivo:mapa.get(it.idArquivo)})));
        await db.execute("INSERT INTO publicacao_familia (id_origem,id_familia,id_publicacao) VALUES (?,?,?)",[idMemoria,id,idNovo]);
        resultado.push({idFamilia:id,idMemoria:idNovo});
      }
      return resultado;
    });
  } catch(e) {
    await Promise.allSettled(externos.map(x=>arm.apagar(x)));
    throw e;
  }
}
