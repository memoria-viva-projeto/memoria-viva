import express from "express";
import request from "supertest";
import { Readable } from "node:stream";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { criarArmazenamento, criarArmazenamentoPostgres, LimiteExcedido } from "../armazenamento.js";
import { rotasArquivos } from "../rotas/arquivos.js";
import { tratarErros } from "../erros.js";
import { criarApp } from "../app.js";
import { comCookie, contexto, cookieSessao, novaPessoa } from "./ajuda.js";

const JPEG = Buffer.from([255,216,255,224,1,2,3,4]);
const miniJPEG = Buffer.from([255,216,255,225,5,6,7]);
const fluxo = corpo => Readable.from([corpo]);
// Banco falso para testar o contrato do adaptador e a rota HTTP sem credenciais externas.
function bancoFalso() {
  const objetos = new Map(), arquivos = [];
  const chave = (p,n) => p + "/" + n;
  const db = { objetos, arquivos, consultas: [],
    async execute(sql, params = []) {
      db.consultas.push(sql);
      if (sql.startsWith("INSERT INTO arquivo_conteudo")) {
        const k = chave(params[0],params[1]);
        if (objetos.has(k) && sql.includes("ON CONFLICT")) return [{affectedRows:0}];
        if (objetos.has(k)) throw new Error("Duplicado");
        objetos.set(k, Buffer.from(params[2])); return [{affectedRows:1}];
      }
      if (sql.startsWith("DELETE FROM arquivo_conteudo")) { objetos.delete(chave(...params)); return [{affectedRows:1}]; }
      if (sql.startsWith("SELECT conteudo FROM arquivo_conteudo")) {
        const corpo = objetos.get(chave(...params)); return [corpo ? [{conteudo:corpo}] : []];
      }
      if (sql.includes("FOR UPDATE")) return [arquivos.filter(a=>a.id_arquivo===params[0])];
      if (sql.includes("FROM arquivo a WHERE a.nome_arquivo IS NOT NULL")) return [arquivos.map(a=>({...a,
        falta_original: !objetos.has(chave(a.subpasta,a.nome_arquivo)),
        falta_mini: !objetos.has(chave(a.subpasta,a.nome_miniatura))}))];
      if (sql.startsWith("SELECT subpasta, nome, criado_em")) return [[...objetos.keys()].map(k=>({subpasta:k.slice(0,k.lastIndexOf("/")), nome:k.split("/").at(-1), criado_em:new Date()}))];
      if (sql.includes("WHERE a.id_arquivo = ?")) return [arquivos.filter(a=>a.id_arquivo===params[0] && [1,2].includes(params[1]))];
      throw new Error("SQL inesperado: "+sql);
    },
    query(sql,params){return db.execute(sql,params);},
    async getConnection(){return {...db,beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release:()=>{}};}
  };
  return db;
}

describe("fotos entre dois servidores (sem banco externo)", () => {
  let pastaA,pastaB,db,a,b;
  beforeAll(async()=>{
    pastaA=await mkdtemp(join(tmpdir(),"mv-fotos-a-"));
    pastaB=await mkdtemp(join(tmpdir(),"mv-fotos-b-"));
    db=bancoFalso(); a=criarArmazenamentoPostgres(db,pastaA); b=criarArmazenamentoPostgres(db,pastaB);
  });
  afterAll(async()=>{await rm(pastaA,{recursive:true,force:true}); await rm(pastaB,{recursive:true,force:true});});
  const app = (arm, conta) => {
    const x=express(); x.use((req,res,next)=>{ req.sessao=conta?{idUsuario:conta}:null; next(); });
    x.use("/api",rotasArquivos(db,arm)); x.use(tratarErros); return x;
  };
  const registrar=(g,id=1,mini=null)=>db.arquivos.push({id_arquivo:id,subpasta:g.subpasta,nome_arquivo:g.nome,nome_miniatura:mini?.nome||null,tamanho_bytes:g.tamanho,tamanho_miniatura:mini?.tamanho||null,mime:"image/jpeg"});
  it("grava no servidor A e entrega os mesmos bytes no B, sem acesso ao disco de A",async()=>{
    const g=await a.gravar(fluxo(JPEG),{limite:20,subpasta:"familias/1"});
    const m=await a.gravar(fluxo(miniJPEG),{limite:20,subpasta:"familias/1"});
    registrar(g,1,m);
    const r=await request(app(b,2)).get("/api/arquivos/1").expect(200);
    expect(r.body).toEqual(JPEG); expect(r.headers["cache-control"]).toBe("private, no-store");
    expect((await request(app(b,2)).get("/api/arquivos/1?mini=1").expect(200)).body).toEqual(miniJPEG);
    expect((await request(app(b,2)).get("/api/arquivos/1").set("Range","bytes=2-4").expect(206)).body).toEqual(JPEG.subarray(2,5));
    await request(app(b,3)).get("/api/arquivos/1?mini=1").expect(404);
    await request(app(b,null)).get("/api/arquivos/1").expect(401);
    await b.apagar(m);
    expect((await request(app(b,2)).get("/api/arquivos/1?mini=1").expect(200)).body).toEqual(JPEG);
    await b.apagar(g); await request(app(a,1)).get("/api/arquivos/1").expect(404);
  });
  it("copia fotos existentes somente do disco de origem, sem apagar e sem duplicar",async()=>{
    const local=criarArmazenamento(pastaA);
    const g=await local.gravar(fluxo(JPEG),{limite:20,subpasta:"familias/2"});
    const m=await local.gravar(fluxo(miniJPEG),{limite:20,subpasta:"familias/2"});
    db.arquivos.length=0; registrar(g,2,m);
    expect(await b.sincronizarLegado()).toEqual({copiados:0,ausentes:2,invalidos:0});
    expect((await request(app(a,1)).get("/api/arquivos/2?mini=1").expect(200)).body).toEqual(miniJPEG);
    await request(app(b,2)).get("/api/arquivos/2").expect(404);
    expect(await a.sincronizarLegado()).toEqual({copiados:2,ausentes:0,invalidos:0});
    expect(await a.sincronizarLegado()).toEqual({copiados:0,ausentes:0,invalidos:0});
    expect((await request(app(b,2)).get("/api/arquivos/2").expect(200)).body).toEqual(JPEG);
    expect((await request(app(b,2)).get("/api/arquivos/2?mini=1").expect(200)).body).toEqual(miniJPEG);
    expect(await local.listar()).toHaveLength(2);
  });
  it("recusa tamanho excessivo e caminhos não autorizados",async()=>{
    const n=db.objetos.size;
    await expect(a.gravar(fluxo(JPEG),{limite:1,subpasta:"familias/1"})).rejects.toBeInstanceOf(LimiteExcedido);
    await expect(a.gravar(fluxo(JPEG),{limite:20,subpasta:"../segredo"})).rejects.toThrow();
    expect(db.objetos.size).toBe(n);
  });
});

describe.skipIf(!inject("temBanco"))("compartilhamento de fotos com PostgreSQL real",()=>{
  let appA,appB,pool,config,pastaA,pastaB;
  beforeAll(async()=>{
    pastaA=await mkdtemp(join(tmpdir(),"mv-real-a-")); pastaB=await mkdtemp(join(tmpdir(),"mv-real-b-"));
    ({pool,config}=contexto());
    appA=criarApp({pool,config,armazenamento:criarArmazenamentoPostgres(pool,pastaA),limiteTentativas:1000});
    appB=criarApp({pool,config,armazenamento:criarArmazenamentoPostgres(pool,pastaB),limiteTentativas:1000});
  });
  afterAll(async()=>{await pool?.end(); await rm(pastaA,{recursive:true,force:true}); await rm(pastaB,{recursive:true,force:true});});
  it("duas contas veem a mesma foto e a privacidade impede leitura direta por terceiros",async()=>{
    const cadastro=async(nome,app)=>{
      const r=await request(app).post("/api/auth/cadastro").send(novaPessoa({nome,familia:"Família de "+nome})).expect(201);
      return {id:r.body.usuario.id,familia:r.body.familias[0].id,cookie:cookieSessao(r)};
    };
    const dona=await cadastro("Dona foto",appA), membro=await cadastro("Membro foto",appB), fora=await cadastro("Fora foto",appB);
    const da=comCookie(appA,dona.cookie), mb=comCookie(appB,membro.cookie), fb=comCookie(appB,fora.cookie);
    await pool.execute("UPDATE usuario SET id_plano=(SELECT id_plano FROM plano WHERE nome='Família') WHERE id_usuario=?", [dona.id]);
    const codigo=(await da.post(`/api/familias/${dona.familia}/convite`).expect(200)).body.codigo;
    await mb.post("/api/convites/entrar").send({codigo}).expect(201);
    const idArquivo=(await da.post("/api/meu-acervo/arquivos?tipo=foto").set("Content-Type","image/jpeg").send(JPEG).expect(201)).body.id;
    await da.put(`/api/arquivos/${idArquivo}/miniatura`).set("Content-Type","image/jpeg").send(miniJPEG).expect(200);
    const id=(await da.post("/api/meu-acervo/memorias").send({tipo:"foto",titulo:"Família",visibilidade:"familia",itens:[{tipo:"foto",idArquivo}]}).expect(201)).body.id;
    const feed=(await mb.get("/api/feed-familia").expect(200)).body;
    expect(feed.memorias.find(m=>m.id===id).itens[0].idArquivo).toBe(idArquivo);
    const url=`/api/arquivos/${idArquivo}`;
    expect((await mb.get(url).expect(200)).body).toEqual(JPEG);
    expect((await mb.get(url+"?mini=1").expect(200)).body).toEqual(miniJPEG);
    await fb.get(url).expect(404);
    await da.put(`/api/memorias/${id}`).send({tipo:"foto",titulo:"Família",visibilidade:"so_eu"}).expect(200);
    await mb.get(url).expect(404);
    expect((await da.get(url).expect(200)).body).toEqual(JPEG);
  });
});
