import express from "express";
import request from "supertest";
import { describe, expect, it, vi, inject, beforeAll, afterAll } from "vitest";
import { criarApp } from "../app.js";
import { lerConfig } from "../config.js";
import { tratarErros } from "../erros.js";
import { rotasIaChat } from "../rotas/iaChat.js";
import { montarPedidoGemini } from "../../src/components/conta/geminiChat.js";
import { conversarGemini } from "../integracoes/gemini.js";
import { contexto, novaPessoa, comCookie, cookieSessao } from "./ajuda.js";
const env = { NODE_ENV: "test", DB_USUARIO: "teste", GEMINI_API_KEY: "chave-ficticia", IA_LIMITE_DIARIO: "2" };
const config = lerConfig(env);
const exemplo = { mensagens: [{ papel: "usuario", texto: "Como organizar uma história fictícia?" }], autorizoEnvio: true };
const resposta = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "pensamento interno", thought: true }, { text: "Comece pelo momento." }] } }] }), { status: 200 });
function bancoSimulado() {
  const contagem = new Map();
  const pool = { execute: vi.fn(async (sql, params) => {
    if (sql.includes("FROM pessoa eu JOIN familia")) return [[{id_familia:Number(params[1]||params[0]),papel:"dona",creditos_ia_mes:null,limite_membros:1}]];
    const [id, dia, limite] = params;
    const k = id + ":" + dia;
    if (sql.includes("INSERT INTO")) {
      const n = contagem.get(k) || 0;
      if (n >= limite) return [{ affectedRows: 0 }];
      contagem.set(k, n + 1);
      return [{ affectedRows: 1 }];
    }
    if (sql.includes("UPDATE uso_ia_texto")) contagem.set(k, Math.max((contagem.get(k) || 1) - 1, 0));
    return [{ affectedRows: 1 }];
  }) };
  pool.getConnection=async()=>({...pool,beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release:()=>{}});
  return pool;
}
function testeRotas({ cfg = config, fetchImpl = vi.fn(async () => resposta()), pool = bancoSimulado(), login = true } = {}) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.sessao = login ? { idUsuario: Number(req.headers["x-teste-usuario"] || 1) } : null; next(); });
  app.use("/api/ia", rotasIaChat(pool, cfg, { fetchImpl }));
  app.use(tratarErros);
  return { app, pool, fetchImpl };
}
describe("Gemini (sem usar chave ou internet)", () => {
  it("limita o histórico online a 6000 caracteres e mantém a estrutura do pedido", () => {
    const ms = Array.from({length: 20}, (_, i) => ({ papel: i % 2 ? "assistente" : "usuario", texto: "x".repeat(3500) }));
    const pedido = montarPedidoGemini(ms, "pergunta final");
    expect(pedido[0].papel).toBe("usuario");
    expect(pedido.at(-1)).toEqual({ papel: "usuario", texto: "pergunta final" });
    expect(pedido.reduce((n,m) => n + m.texto.length, 0)).toBeLessThanOrEqual(6000);
    expect(pedido.length).toBeLessThanOrEqual(10);
  });
  it("configura modelo padrão e limite; rejeita modelo não autorizado", () => {
    expect(config.gemini).toEqual({ chave: "chave-ficticia", modelo: "gemini-3.5-flash-lite", limiteDiario: 2, demo: { ativo: true, limiteDiario: 300 } });
    expect(() => lerConfig({ ...env, GEMINI_MODELO: "modelo-invalido" })).toThrow(/GEMINI_MODELO/);
    expect(() => lerConfig({ ...env, IA_LIMITE_DIARIO: "31" })).toThrow(/IA_LIMITE_DIARIO/);
  });
  it("envia só o texto autorizado; chave no cabeçalho, instrução e resposta pública sem pensamento", async () => {
    const f = vi.fn(async () => resposta());
    expect(await conversarGemini(config, exemplo.mensagens, f)).toBe("Comece pelo momento.");
    const [url, opts] = f.mock.calls[0];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    expect(opts.headers["x-goog-api-key"]).toBe("chave-ficticia");
    const corpo = JSON.parse(opts.body);
    expect(corpo.contents).toEqual([{ role: "user", parts: [{ text: exemplo.mensagens[0].texto }] }]);
    expect(corpo.systemInstruction.parts[0].text).toContain("Memória Viva");
    expect(opts.body).not.toContain("chave-ficticia");
  });
  it("rotas registradas no app principal e protegidas por login", async () => {
    const app = criarApp({ pool: {}, config });
    expect((await request(app).get("/api/ia/chat/status")).status).toBe(401);
    expect((await request(app).post("/api/ia/chat").send(exemplo)).status).toBe(401);
  });
  it("status não revela chave; sem chave não dá acesso ao provedor ou consome cota", async () => {
    const { app, pool, fetchImpl } = testeRotas({ cfg: lerConfig({ ...env, GEMINI_API_KEY: "" }) });
    expect((await request(app).get("/api/ia/chat/status")).body).toEqual({ disponivel: false, provedor: "gemini" });
    expect((await request(app).post("/api/ia/chat").send(exemplo)).status).toBe(503);
    expect(pool.execute).not.toHaveBeenCalled(); expect(fetchImpl).not.toHaveBeenCalled();
  });
  it("recusa consentimento falso, campos adicionais e texto muito longo antes de chamar a IA", async () => {
    const { app, pool, fetchImpl } = testeRotas();
    for (const body of [{ ...exemplo, autorizoEnvio: false }, { ...exemplo, foto: "x" }, { ...exemplo, mensagens: [{ papel: "usuario", texto: "x".repeat(1501) }] }]) {
      expect((await request(app).post("/api/ia/chat").send(body)).status).toBe(400);
    }
    expect(pool.execute).not.toHaveBeenCalled(); expect(fetchImpl).not.toHaveBeenCalled();
  });
  it("controle de uso por conta, mensagens válidas e terceiro pedido bloqueado", async () => {
    const { app, fetchImpl } = testeRotas();
    const enviar = () => request(app).post("/api/ia/chat").send(exemplo);
    const a = await enviar(); expect(a.status).toBe(200);
    expect(a.body).toEqual({ resposta: "Comece pelo momento.", provedor: "gemini", geradoPorIA: true });
    expect((await enviar()).status).toBe(200);
    expect((await enviar()).status).toBe(429);
    expect((await enviar().set("x-teste-usuario", "2")).status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
  it("devolve cota quando o provedor falha", async () => {
    const f = vi.fn().mockResolvedValueOnce(new Response("", { status: 429 })).mockImplementation(async () => resposta());
    const { app } = testeRotas({ fetchImpl: f });
    const enviar = () => request(app).post("/api/ia/chat").send(exemplo);
    expect((await enviar()).body.erro.codigo).toBe("GEMINI_LIMITE");
    expect((await enviar()).status).toBe(200);
    expect((await enviar()).status).toBe(200);
    expect((await enviar()).status).toBe(429);
  });
});
describe.skipIf(!inject("temBanco"))("Gemini no PostgreSQL de teste", () => {
  let app, pool;
  beforeAll(() => {
    const c = contexto({ config: { ...lerConfig(), gemini: config.gemini }, fetchGemini: async () => resposta() });
    app = c.app; pool = c.pool;
  });
  afterAll(() => pool?.end());
  it("migração, autenticação e cota SQL real por conta; concorrência, sem salvar texto", async () => {
    const cadastro = await request(app).post("/api/auth/cadastro").send(novaPessoa());
    expect(cadastro.status).toBe(201);
    const token = cookieSessao(cadastro);
    const cliente = comCookie(app, token);
    expect((await cliente.get("/api/ia/chat/status")).body.disponivel).toBe(true);
    const respostas = await Promise.all([1,2,3].map(() => cliente.post("/api/ia/chat").send(exemplo)));
    expect(respostas.map(r => r.status).sort()).toEqual([200,200,429]);
    const [[reg]] = await pool.execute("SELECT quantidade FROM uso_ia_texto ORDER BY dia DESC LIMIT 1");
    expect(reg.quantidade).toBe(2);
  });
});
