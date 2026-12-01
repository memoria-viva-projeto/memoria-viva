import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { rotasMemorias } from "../rotas/memorias.js";
import { tratarErros } from "../erros.js";
import { listarFeed } from "../dados/memorias.js";
import { interagir } from "../servicos/interacoes.js";
import { comCookie, contexto, cookieSessao, novaPessoa } from "./ajuda.js";

describe("feed e interações - validações sem banco", () => {
  function rota(login = true) {
    const conn = { execute: vi.fn(async () => [[]]), beginTransaction: vi.fn(), rollback: vi.fn(), commit: vi.fn(), release: vi.fn() };
    const db = { execute: vi.fn(async () => [[]]), getConnection: vi.fn(async () => conn) };
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => { req.sessao = login ? { idUsuario: 8 } : null; next(); });
    app.use("/api", rotasMemorias(db, {}));
    app.use(tratarErros);
    return { app, db, conn };
  }
  it("consulta o feed com as permissões da sessão, não com identificadores fornecidos pelo navegador", async () => {
    const { app, db } = rota();
    const r = await request(app).get("/api/feed-familia?limite=6&idUsuario=999&idFamilia=444");
    expect(r.body).toEqual({ memorias: [], proxima: null });
    expect(db.execute).toHaveBeenCalledWith(expect.stringContaining("m.visibilidade = 'familia'"), [8, 8, 7]);
    const sql = db.execute.mock.calls[0][0];
    expect(sql).toContain("m.status = 'confirmada'");
    expect(sql).toContain("eu.removida_em IS NULL");
    expect(sql).toContain("eu.id_usuario = ?");
  });
  it("paginação usa parâmetros", async () => {
    const db = { execute: vi.fn(async () => [[]]) };
    await listarFeed(db, { idUsuario: 5, limite: 2, antesDe: 12 });
    expect(db.execute).toHaveBeenCalledWith(expect.stringContaining("m.id_memoria < ?"), [5, 5, 12, 3]);
  });
  it("exige conta real para feed e interações", async () => {
    const { app, db } = rota(false);
    await request(app).get("/api/feed-familia").expect(401);
    await request(app).get("/api/memorias/1/interacoes").expect(401);
    await request(app).put("/api/memorias/1/interacoes/curtida").send({ ativo: true }).expect(401);
    expect(db.execute).not.toHaveBeenCalled();
    expect(db.getConnection).not.toHaveBeenCalled();
  });
  it.each([
    ["curtida", { ativo: "sim" }],
    ["presenca", { ativo: true, idPessoa: 999 }],
  ])("rejeita corpo inválido em %s", async (acao, corpo) => {
    const { app, db } = rota();
    await request(app).put("/api/memorias/1/interacoes/" + acao).send(corpo).expect(400);
    expect(db.getConnection).not.toHaveBeenCalled();
  });
  it("rejeita comentário vazio, denúncia inválida e falsa identidade", async () => {
    const { app, db } = rota();
    await request(app).post("/api/memorias/1/interacoes/comentarios").send({ texto: "   " }).expect(400);
    await request(app).post("/api/memorias/1/interacoes/denuncias").send({ motivo: "fake" }).expect(400);
    await request(app).post("/api/memorias/1/interacoes/comentarios").send({ texto: "Olá", idPessoa: 999 }).expect(400);
    expect(db.getConnection).not.toHaveBeenCalled();
  });
  it.each(["ler","curtida","presenca","comentar","denunciar","apagarComentario","analisar"])("sem vínculo ativo, não executa ação %s", async acao => {
    const { db, conn } = rota();
    await expect(interagir(db, { idUsuario: 8, idMemoria: 1, acao, dados: { ativo:true, texto:"oi" } })).rejects.toMatchObject({ status:404 });
    expect(conn.execute).toHaveBeenCalledTimes(1);
    expect(conn.execute).toHaveBeenCalledWith(expect.stringContaining("eu.removida_em IS NULL"), [1,8]);
    expect(conn.rollback).toHaveBeenCalled();
  });
});

describe.skipIf(!inject("temBanco"))("feed de duas contas e permissões (PostgreSQL)", () => {
  let app, pool, dona, membro, fora, id, privada, rascunho, base;
  async function cadastro(nome) {
    const r = await request(app).post("/api/auth/cadastro").send(novaPessoa({ nome, familia: "Família de " + nome })).expect(201);
    return { cookie: cookieSessao(r), id: r.body.usuario.id, familia: r.body.familias[0].id };
  }
  const como = u => comCookie(app,u.cookie);
  beforeAll(async () => {
    ({app,pool} = contexto());
    dona = await cadastro("Helena Feed");
    membro = await cadastro("Clara Feed");
    fora = await cadastro("Beto Feed");
    await pool.execute("UPDATE usuario SET id_plano=(SELECT id_plano FROM plano WHERE nome='Família') WHERE id_usuario=?", [dona.id]);
    const codigo = (await como(dona).post(`/api/familias/${dona.familia}/convite`).expect(200)).body.codigo;
    await como(membro).post("/api/convites/entrar").send({ codigo }).expect(201);
    const criar = async dados => (await como(dona).post("/api/meu-acervo/memorias").send({ tipo:"foto", ...dados }).expect(201)).body.id;
    id = await criar({ titulo:"Árvore", visibilidade:"familia", pessoas:["Clara Feed"] });
    privada = await criar({ titulo:"Privada", visibilidade:"so_eu", pessoas:["Clara Feed"] });
    rascunho = await criar({ titulo:"Rascunho", visibilidade:"familia", status:"rascunho" });
    base = `/api/memorias/${id}/interacoes`;
  });
  afterAll(() => pool?.end());
  it("membro mesmo sem acervo próprio vê só as compartilhadas; pessoa de fora não vê nada", async () => {
    for (const u of [membro,dona]) {
      const r = await como(u).get("/api/feed-familia").expect(200);
      expect(r.body.memorias.map(m => m.id)).toEqual([id]);
      expect(r.body.memorias[0]).toMatchObject({ familiaNome:"Família de Helena Feed", minhaFamilia: u === dona });
    }
    expect((await como(fora).get("/api/feed-familia").expect(200)).body.memorias).toEqual([]);
    for (const n of [privada,rascunho]) await como(membro).get(`/api/memorias/${n}/interacoes`).expect(404);
    await como(fora).put(base+"/curtida").send({ativo:true}).expect(404);
  });
  it("curtida e presença são independentes, persistidas e idempotentes", async () => {
    for (let i=0;i<2;i++) await como(membro).put(base+"/curtida").send({ativo:true}).expect(200);
    const r = await como(membro).put(base+"/presenca").send({ativo:true}).expect(200);
    expect(r.body).toMatchObject({curtida:{total:1,minha:true},presenca:{total:1,minha:true},presentes:["Clara Feed"]});
    const d = await como(dona).get(base).expect(200);
    expect(d.body).toMatchObject({curtida:{total:1,minha:false},presenca:{total:1,minha:false}});
    expect((await como(membro).put(base+"/curtida").send({ativo:false}).expect(200)).body.curtida.total).toBe(0);
  });
  it("comentários e denúncias: persistência e moderação limitada à dona", async () => {
    const c = await como(membro).post(base+"/comentarios").send({texto:"Eu lembro desse dia!"}).expect(200);
    const comentario = c.body.comentarios.at(-1).id;
    const d = await como(dona).post(base+"/comentarios").send({texto:"Que bom!"}).expect(200);
    expect(d.body.totalComentarios).toBe(2);
    await como(membro).delete(base+"/comentarios/"+d.body.comentarios.at(-1).id).expect(404);
    await como(membro).delete(base+"/comentarios/"+comentario).expect(200);
    for (let i=0;i<2;i++) {
      const r = await como(membro).post(base+"/denuncias").send({motivo:"privacidade",detalhes:"Rever foto"}).expect(200);
      expect(r.body.denunciado).toBe(true);
      expect(r.body.denuncias).toEqual([]);
    }
    const r = await como(dona).get(base).expect(200);
    expect(r.body.denuncias).toHaveLength(1);
    expect(r.body.denuncias[0]).not.toHaveProperty("id_pessoa");
    const den = r.body.denuncias[0].id;
    await como(membro).put(base+"/denuncias/"+den).send({}).expect(404);
    expect((await como(dona).put(base+"/denuncias/"+den).send({}).expect(200)).body.denuncias[0].estado).toBe("analisada");
  });
  it("mudar para privado ou sair da família revoga leitura e escrita", async () => {
    const editar = visibilidade => como(dona).put(`/api/memorias/${id}`).send({tipo:"foto",titulo:"Árvore",visibilidade});
    await editar("so_eu").expect(200);
    await como(membro).get(base).expect(404);
    expect((await como(membro).get("/api/feed-familia").expect(200)).body.memorias).toEqual([]);
    await editar("familia").expect(200);
    await como(membro).post(`/api/familias/${dona.familia}/sair`).expect(204);
    await como(membro).put(base+"/presenca").send({ativo:false}).expect(404);
    expect((await como(membro).get("/api/feed-familia").expect(200)).body.memorias).toEqual([]);
  });
});
