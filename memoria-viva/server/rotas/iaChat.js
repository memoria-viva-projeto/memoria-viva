// Chat Gemini: sessão, consentimento explícito e cota antes de enviar à Google.
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { exigirLogin } from "../middleware/sessao.js";
import { ErroApi } from "../erros.js";
import { conversarGemini, MODELOS_GEMINI_TESTE } from "../integracoes/gemini.js";
import { reservarNoAcervo, devolverNoAcervo } from "../servicos/limiteIa.js";

const Mensagem = z.object({
  papel: z.enum(["usuario", "assistente"]),
  texto: z.string().trim().min(1).max(1500),
}).strict();
const Pedido = z.object({
  mensagens: z.array(Mensagem).min(1).max(10)
    .refine(ms => ms[0].papel === "usuario" && ms.at(-1).papel === "usuario", "A conversa deve começar e terminar com mensagens do usuário.")
    .refine(ms => ms.reduce((n, m) => n + m.texto.length, 0) <= 6000, "O histórico é grande demais."),
  idAcervo: z.number().int().positive().max(2147483647).optional(),
  autorizoEnvio: z.literal(true, { error: "Autorize o envio das mensagens ao Gemini." }),
}).strict();

export function rotasIaChat(pool, config, { fetchImpl = fetch } = {}) {
  const r = Router();
  const disponivel = () => Boolean(config.gemini?.chave) && MODELOS_GEMINI_TESTE.includes(config.gemini.modelo);
  const limitar = rateLimit({
    windowMs: 60 * 60 * 1000, limit: 60, standardHeaders: "draft-8", legacyHeaders: false,
    handler: (_req, _res, next) => next(new ErroApi(429, "MUITAS_TENTATIVAS", "Muitas tentativas. Tente novamente mais tarde.")),
  });
  r.get("/chat/status", exigirLogin, (_req, res) => {
    res.set("Cache-Control", "no-store").json({ disponivel: disponivel(), provedor: "gemini" });
  });
  r.post("/chat", exigirLogin, limitar, async (req, res) => {
    const p = Pedido.safeParse(req.body ?? {});
    if (!p.success) throw new ErroApi(400, "CHAT_INVALIDO", p.error.issues[0].message);
    if (!disponivel()) throw new ErroApi(503, "IA_INDISPONIVEL", "O Gemini ainda não está configurado no servidor.");
    const idUsuario = req.sessao.idUsuario;
    const reserva = await reservarNoAcervo(pool, idUsuario, config.gemini.limiteDiario, p.data.idAcervo);
    try {
      const resposta = await conversarGemini(config, p.data.mensagens, fetchImpl);
      res.set("Cache-Control", "no-store").json({ resposta, provedor: "gemini", geradoPorIA: true });
    } catch (erro) {
      await devolverNoAcervo(pool, idUsuario, reserva);
      throw erro;
    }
  });
  return r;
}
