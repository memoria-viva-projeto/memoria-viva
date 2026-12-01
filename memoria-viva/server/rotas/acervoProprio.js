// Nas operações do próprio acervo, a sessão (não o id guardado pela tela) determina a família.
// As regras de acesso continuam sendo verificadas pelos respectivos serviços.
import { acervoProprio } from "../servicos/convites.js";

export const resolverAcervoProprio = (pool, req) => acervoProprio(pool, req.sessao.idUsuario);
