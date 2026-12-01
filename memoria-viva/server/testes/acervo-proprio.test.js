// Validação da ligação rota -> conta autenticada, sem depender de um PostgreSQL externo.
// Os testes com banco em arquivos.test.js verificam o fluxo real e a privacidade.
import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { tratarErros } from "../erros.js";
import * as arquivos from "../servicos/arquivos.js";
import * as memorias from "../servicos/memorias.js";
import { rotasArquivos } from "../rotas/arquivos.js";
import { rotasMemorias } from "../rotas/memorias.js";

vi.mock("../servicos/arquivos.js", () => ({ enviar: vi.fn(async () => ({ id: 12 })) }));
vi.mock("../servicos/memorias.js", () => ({
  criar: vi.fn(async (_db, p) => ({ id: 2, visibilidade: p.dados.visibilidade })),
  listar: vi.fn(async () => ({ memorias: [], proxima: null })),
  linha: vi.fn(async () => ({ memorias: [], total: 0, proxima: null })),
}));

function contexto({ idFamilia = 91, login = true } = {}) {
  const pool = { execute: vi.fn(async () => [idFamilia == null ? [] : [{ id_familia: idFamilia }]]) };
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.sessao = login ? { idUsuario: 5 } : null; next(); });
  app.use("/api", rotasMemorias(pool, {}));
  app.use("/api", rotasArquivos(pool, {}));
  app.use(tratarErros);
  return { app, pool };
}

describe("rotas próprias resolvem identidade pela sessão", () => {
  beforeEach(() => vi.clearAllMocks());

  it("envio não usa id de família informado pelo navegador", async () => {
    const { app, pool } = contexto();
    const r = await request(app).post("/api/meu-acervo/arquivos?tipo=foto&idFamilia=999")
      .set("X-MV-Conta", "5").set("Content-Type", "image/jpeg").send(Buffer.from([1, 2]));
    expect(r.status).toBe(201);
    expect(pool.execute).toHaveBeenCalledWith(expect.stringContaining("papel = 'dona'"), [5]);
    expect(arquivos.enviar).toHaveBeenCalledWith(pool, {}, expect.objectContaining({ idFamilia: 91, idUsuario: 5 }));
  });

  it.each(["so_eu", "familia"])("publicação %s usa o mesmo acervo real", async (visibilidade) => {
    const { app, pool } = contexto();
    const r = await request(app).post("/api/meu-acervo/memorias").set("X-MV-Conta", "5")
      .send({ tipo: "foto", titulo: "Uma lembrança", visibilidade });
    expect(r.status).toBe(201);
    expect(memorias.criar).toHaveBeenCalledWith(pool, expect.objectContaining({ idFamilia: 91, idUsuario: 5, dados: expect.objectContaining({ visibilidade }) }));
  });

  it("lista e linha da vida resolvem o mesmo id", async () => {
    const { app, pool } = contexto();
    await request(app).get("/api/meu-acervo/memorias").expect(200);
    await request(app).get("/api/meu-acervo/linha").expect(200);
    for (const fn of [memorias.listar, memorias.linha]) {
      expect(fn).toHaveBeenCalledWith(pool, expect.objectContaining({ idFamilia: 91, idUsuario: 5 }));
    }
  });

  it("rota explícita continua com as permissões dos serviços", async () => {
    const { app, pool } = contexto();
    await request(app).get("/api/familias/19/memorias").expect(200);
    expect(memorias.listar).toHaveBeenCalledWith(pool, expect.objectContaining({ idFamilia: 19, idUsuario: 5 }));
    expect(pool.execute).not.toHaveBeenCalled();
  });

  it("bloqueia conta trocada em outra aba", async () => {
    const { app, pool } = contexto();
    const r = await request(app).post("/api/meu-acervo/memorias").set("X-MV-Conta", "6").send({ tipo: "foto" });
    expect(r.status).toBe(409);
    expect(r.body.erro.codigo).toBe("CONTA_ALTERADA");
    expect(pool.execute).not.toHaveBeenCalled();
    expect(memorias.criar).not.toHaveBeenCalled();
  });

  it("conta sem vínculo válido recebe mensagem precisa, sem criar família ou autorizar acesso", async () => {
    const { app } = contexto({ idFamilia: null });
    const r = await request(app).post("/api/meu-acervo/memorias").send({ tipo: "foto" });
    expect(r.status).toBe(404);
    expect(r.body.erro.mensagem).toContain("acervo pessoal");
    expect(memorias.criar).not.toHaveBeenCalled();
  });

  it("sem login não consulta acervo", async () => {
    const { app, pool } = contexto({ login: false });
    await request(app).get("/api/meu-acervo/memorias").expect(401);
    expect(pool.execute).not.toHaveBeenCalled();
  });
});
