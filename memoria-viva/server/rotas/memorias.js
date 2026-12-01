// Rotas de memórias (todas exigem login):
//   POST /api/familias/:idFamilia/memorias   guarda uma memória no acervo
//   GET  /api/familias/:idFamilia/memorias   lista o acervo (?limite=50&antesDe=<id> para paginar)
//   GET    /api/memorias/:idMemoria          abre uma memória
//   PUT    /api/memorias/:idMemoria          edita (a memória inteira substitui a anterior; o tipo não muda)
//   DELETE /api/memorias/:idMemoria          apaga uma memória (não dá para desfazer) e os arquivos que só ela usava
//   GET    /api/familias/:idFamilia/linha    linha da vida: memórias confirmadas em ordem de quando aconteceram
//          (?limite=30&depois=<proxima>&tipo=&ano=&decada=&de=&ate=&etiqueta=&pessoa=)
// Quem não pode ver recebe 404, igual a quem pede algo que não existe: assim ninguém descobre,
// tentando números, quais famílias ou memórias existem.
import { Router } from "express";
import { z } from "zod";
import { publicar, publicacoes } from "../servicos/publicacoes.js";
import { interagir } from "../servicos/interacoes.js";
import { naoEncontrado } from "../erros.js";
import { exigirLogin } from "../middleware/sessao.js";
import { resolverAcervoProprio } from "./acervoProprio.js";
import * as servico from "../servicos/memorias.js";
import { Id, Linha, Lista, NovaMemoria } from "../validacao/memorias.js";

const idDa = (valor, mensagem) => {
  const r = Id.safeParse(valor);
  if (!r.success) throw naoEncontrado(mensagem);
  return r.data;
};

export function rotasMemorias(pool, armazenamento) {
  const r = Router();
  r.get("/feed-familia", exigirLogin, async (req, res) => {
    const { limite, antesDe } = Lista.parse(req.query);
    const { acervo, minhas } = z.object({ acervo: Id.optional(), minhas: z.enum(["sim"]).optional() }).parse(req.query);
    res.json(await servico.feed(pool, { idUsuario: req.sessao.idUsuario, limite, antesDe, acervo, minhas: minhas === "sim" }));
  });
  const base = "/memorias/:idMemoria/interacoes";
  const executar = (acao, lerDados = () => ({})) => async (req, res) => {
    const idMemoria = idDa(req.params.idMemoria, "Não encontramos esta memória.");
    res.json(await interagir(pool, { idUsuario: req.sessao.idUsuario, idMemoria, acao, dados: lerDados(req) }));
  };
  const ativo = z.object({ ativo: z.boolean() }).strict();
  r.get(base, exigirLogin, executar("ler"));
  r.put(base + "/curtida", exigirLogin, executar("curtida", (req) => ativo.parse(req.body)));
  r.put(base + "/presenca", exigirLogin, executar("presenca", (req) => ativo.parse(req.body)));
  r.post(base + "/comentarios", exigirLogin, executar("comentar", (req) => z.object({ texto: z.string().trim().min(1).max(1000) }).strict().parse(req.body)));
  r.delete(base + "/comentarios/:id", exigirLogin, executar("apagarComentario", (req) => ({ id: idDa(req.params.id) })));
  r.post(base + "/denuncias", exigirLogin, executar("denunciar", (req) => z.object({
    motivo: z.enum(["privacidade", "inapropriado", "informacao_incorreta", "outro"]),
    detalhes: z.string().trim().max(1000).default(""),
  }).strict().parse(req.body)));
  r.put(base + "/denuncias/:id", exigirLogin, executar("analisar", (req) => ({ id: idDa(req.params.id) })));


  r.get(["/meu-acervo/linha", "/familias/:idFamilia/linha"], exigirLogin, async (req, res) => {
    const idFamilia = req.params.idFamilia == null
      ? await resolverAcervoProprio(pool, req)
      : idDa(req.params.idFamilia, "Não encontramos esta família na sua conta.");
    const { limite, depois, ...filtros } = Linha.parse(req.query);
    res.json(await servico.linha(pool, { idUsuario: req.sessao.idUsuario, idFamilia, limite, depois, filtros }));
  });

  r.post(["/meu-acervo/memorias", "/familias/:idFamilia/memorias"], exigirLogin, async (req, res) => {
    const idFamilia = req.params.idFamilia == null
      ? await resolverAcervoProprio(pool, req)
      : idDa(req.params.idFamilia, "Não encontramos esta família na sua conta.");
    const dados = NovaMemoria.parse(req.body ?? {});
    const memoria = await servico.criar(pool, { idUsuario: req.sessao.idUsuario, idFamilia, dados });
    res.status(201).json(memoria);
  });

  r.get(["/meu-acervo/memorias", "/familias/:idFamilia/memorias"], exigirLogin, async (req, res) => {
    const idFamilia = req.params.idFamilia == null
      ? await resolverAcervoProprio(pool, req)
      : idDa(req.params.idFamilia, "Não encontramos esta família na sua conta.");
    const { limite, antesDe } = Lista.parse(req.query);
    res.json(await servico.listar(pool, { idUsuario: req.sessao.idUsuario, idFamilia, limite, antesDe }));
  });

  r.get("/memorias/:idMemoria/publicacoes", exigirLogin, async (req,res) => {
    res.json(await publicacoes(pool, { idUsuario:req.sessao.idUsuario, idMemoria:idDa(req.params.idMemoria) }));
  });
  r.post("/memorias/:idMemoria/publicar", exigirLogin, async (req,res) => {
    const { familias } = z.object({ familias:z.array(z.number().int().positive().max(2147483647)).min(1).max(10) }).strict().parse(req.body);
    res.status(201).json(await publicar(pool, armazenamento, { idUsuario:req.sessao.idUsuario, idMemoria:idDa(req.params.idMemoria), familias }));
  });

  r.get("/memorias/:idMemoria", exigirLogin, async (req, res) => {
    const idMemoria = idDa(req.params.idMemoria, "Não encontramos esta memória.");
    res.json(await servico.abrir(pool, { idUsuario: req.sessao.idUsuario, idMemoria }));
  });

  r.put("/memorias/:idMemoria", exigirLogin, async (req, res) => {
    const idMemoria = idDa(req.params.idMemoria, "Não encontramos esta memória.");
    const dados = NovaMemoria.parse(req.body ?? {});
    res.json(await servico.atualizar(pool, armazenamento, { idUsuario: req.sessao.idUsuario, idMemoria, dados }));
  });

  r.delete("/memorias/:idMemoria", exigirLogin, async (req, res) => {
    const idMemoria = idDa(req.params.idMemoria, "Não encontramos esta memória.");
    await servico.apagar(pool, armazenamento, { idUsuario: req.sessao.idUsuario, idMemoria });
    res.status(204).end();
  });

  return r;
}
