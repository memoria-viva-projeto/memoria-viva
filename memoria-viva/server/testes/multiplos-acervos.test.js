import { describe,it,expect,vi,inject,beforeAll,afterAll } from "vitest";
import request from "supertest";
import { listarFeed } from "../dados/memorias.js";
import { publicar } from "../servicos/publicacoes.js";
import { reservarNoAcervo } from "../servicos/limiteIa.js";
import { contexto,novaPessoa,comCookie,cookieSessao } from "./ajuda.js";
import { criarArmazenamentoPostgres } from "../armazenamento.js";
import { criarApp } from "../app.js";

function dbFalso({semVinculo=0,cheio=0,ja=0}={}) {
  const conn={beginTransaction:vi.fn(),commit:vi.fn(),rollback:vi.fn(),release:vi.fn(),execute:vi.fn(async(sql,p=[])=>{
    if(sql.includes("JOIN pessoa dona")&&sql.includes("autor.id_usuario")) return [[{id_memoria:4,id_familia:1,autor_usuario:9,status:"confirmada",tipo:"foto",visibilidade:"so_eu",autor_id:3,id_capa:7}]];
    if(sql.includes("FOR SHARE")&&sql.includes("SELECT id_pessoa FROM pessoa")) return [p[0]===semVinculo?[]:[{id_pessoa:p[0]+10}]];
    if(sql.includes("SELECT id_publicacao")) return [p[1]===ja?[{id_publicacao:100}]:[]];
    if(sql.includes("SELECT pl.limite_membros")) return [[{limite_membros:5,plano:"Família"}]];
    if(sql.includes("COUNT(*) AS n")) return [[{n:2}]];
    if(sql.includes("SUM(COALESCE")) return [[{usado:p[0]===cheio?1024**3:0}]];
    if(sql.includes("SELECT pl.armazenamento_gb")) return [[{armazenamento_gb:1}]];
    if(sql.includes("INSERT INTO arquivo ")) return [{insertId:70+p[0]}];
    if(sql.includes("INSERT INTO memoria ")) return [{insertId:400+p[0]}];
    if(sql.includes("INSERT INTO item_memoria ")) return [{insertId:80}];
    if(sql.includes("FOR UPDATE")) return [[{id_memoria:4,id_familia:1}]];
    return [[]];
  }),query:vi.fn(async(sql)=>{
    if(sql.includes("FROM item_memoria it")&&sql.includes("LEFT JOIN arquivo")) return [[{id_item:6,id_memoria:4,id_arquivo:7,tipo:"foto",mime:"image/jpeg",tamanho_bytes:4}]];
    if(sql.includes("FROM arquivo a")) return [[{id_arquivo:7,tipo:"foto",subpasta:"familias/1",nome_arquivo:"e".repeat(32),mime:"image/jpeg",tamanho_bytes:4}]];
    return [[]];
  })};
  const pool={getConnection:async()=>conn};
  const arm={tipo:"postgres",ler:vi.fn(async()=>Buffer.from([1,2,3,4])),gravar:vi.fn(async(_e,p)=>({...p,nome:"f".repeat(32),tamanho:4})),apagar:vi.fn()};
  return {pool,conn,arm};
}
describe("múltiplos acervos – regras sem banco externo",()=>{
  it("filtra por família e autoria sem retirar o vínculo ativo",async()=>{
    const db={execute:vi.fn(async()=>[[]])};
    await listarFeed(db,{idUsuario:9,limite:10,acervo:2,minhas:true});
    const [sql,p]=db.execute.mock.calls[0];
    expect(sql).toContain("eu.removida_em IS NULL");
    expect(sql).toContain("m.id_familia = ?");
    expect(sql).toContain("autor.id_usuario = ?");
    expect(p).toEqual([9,9,2,9,11]);
  });
  it("copia em dois acervos, com autor e ids diferentes; deduplica os destinos",async()=>{
    const {pool,conn,arm}=dbFalso();
    const r=await publicar(pool,arm,{idUsuario:9,idMemoria:4,familias:[3,2,2]});
    expect(r).toEqual([{idFamilia:2,idMemoria:402},{idFamilia:3,idMemoria:403}]);
    expect(arm.gravar.mock.calls.map(c=>c[1].subpasta)).toEqual(["familias/2","familias/3"]);
    expect(conn.commit).toHaveBeenCalledOnce();
  });
  it.each([{semVinculo:3},{cheio:3}])("nega todos os destinos se um falhar (%j)",async op=>{
    const {pool,conn,arm}=dbFalso(op);
    await expect(publicar(pool,arm,{idUsuario:9,idMemoria:4,familias:[2,3]})).rejects.toMatchObject({status:op.semVinculo?404:507});
    expect(arm.gravar).not.toHaveBeenCalled();
    expect(conn.rollback).toHaveBeenCalledOnce();
  });
  it("repetir uma publicação não duplica fotos nem registros",async()=>{
    const {pool,arm}=dbFalso({ja:2});
    expect(await publicar(pool,arm,{idUsuario:9,idMemoria:4,familias:[2]})).toEqual([{idFamilia:2,idMemoria:100}]);
    expect(arm.gravar).not.toHaveBeenCalled();
  });
  it("IA: uma família de fora não consome nenhuma cota",async()=>{
    const conn={execute:vi.fn(async()=>[[]]),beginTransaction:vi.fn(),rollback:vi.fn(),commit:vi.fn(),release:vi.fn()};
    await expect(reservarNoAcervo({getConnection:async()=>conn},9,10,999)).rejects.toMatchObject({status:404});
    expect(conn.execute).toHaveBeenCalledTimes(1);
    expect(conn.rollback).toHaveBeenCalledOnce();
  });
});

describe.skipIf(!inject("temBanco"))("múltiplos acervos – PostgreSQL real",()=>{
  let app,pool,config;
  beforeAll(()=>{({pool,config}=contexto());app=criarApp({pool,config,limiteTentativas:1000,armazenamento:criarArmazenamentoPostgres(pool,config.arquivosPasta)});});
  afterAll(()=>pool?.end());
  it("conta Grátis pertence a duas famílias, publica fotos, separa privacidade, interações, limites e saída",async()=>{
    const criar=async(nome,plano)=>{
      const r=await request(app).post("/api/auth/cadastro").send(novaPessoa({nome,familia:"Família "+nome})).expect(201);
      const id=r.body.usuario.id, f=r.body.familias[0].id, cl=comCookie(app,cookieSessao(r));
      if(plano) await pool.execute("UPDATE usuario SET id_plano=(SELECT id_plano FROM plano WHERE nome=?) WHERE id_usuario=?",[plano,id]);
      return {id,f,cl};
    };
    const a=await criar("Ana Multi","Família"),b=await criar("Bia Multi","Família Ampliada"),u=await criar("Convidado Multi"),fora=await criar("Fora Multi");
    for(const x of [a,b]){
      const codigo=(await x.cl.post("/api/convites/meu").expect(200)).body.codigo;
      await u.cl.post("/api/convites/entrar").send({codigo}).expect(201);
    }
    const plano=(await u.cl.get("/api/conta/plano").expect(200)).body;
    expect(plano.plano.nome).toBe("Grátis");
    expect(plano.acervos.map(x=>x.plano)).toEqual(["Grátis","Família","Família Ampliada"]);
    const jpg=Buffer.from([255,216,255,224,1,2,3,4]);
    const arq=(await u.cl.post("/api/meu-acervo/arquivos?tipo=foto").set("Content-Type","image/jpeg").send(jpg).expect(201)).body.id;
    const m=(await u.cl.post("/api/meu-acervo/memorias").send({tipo:"foto",titulo:"Minha lembrança",itens:[{tipo:"foto",idArquivo:arq}],visibilidade:"so_eu"}).expect(201)).body;
    const pub="/api/memorias/"+m.id+"/publicar";
    await u.cl.post(pub).send({familias:[a.f,fora.f]}).expect(404);
    expect((await a.cl.get("/api/feed-familia").expect(200)).body.memorias).toHaveLength(0);
    const alvos=(await u.cl.post(pub).send({familias:[a.f,b.f]}).expect(201)).body;
    expect(alvos).toHaveLength(2);
    expect((await u.cl.post(pub).send({familias:[a.f,b.f]}).expect(201)).body).toEqual(alvos);
    const ma=(await a.cl.get("/api/feed-familia").expect(200)).body.memorias[0],mb=(await b.cl.get("/api/feed-familia").expect(200)).body.memorias[0];
    expect(ma.id).not.toBe(mb.id);expect(ma.itens[0].idArquivo).not.toBe(arq);
    await a.cl.get("/api/arquivos/"+arq).expect(404);
    await a.cl.get("/api/arquivos/"+mb.itens[0].idArquivo).expect(404);
    expect((await a.cl.get("/api/arquivos/"+ma.itens[0].idArquivo).expect(200)).body).toEqual(jpg);
    await fora.cl.get("/api/memorias/"+ma.id).expect(404);
    await a.cl.put("/api/memorias/"+ma.id+"/interacoes/curtida").send({ativo:true}).expect(200);
    expect((await b.cl.get("/api/memorias/"+mb.id+"/interacoes").expect(200)).body.curtida.total).toBe(0);
    expect((await u.cl.get("/api/feed-familia?acervo="+a.f).expect(200)).body.memorias.map(x=>x.id)).toEqual([ma.id]);
    await u.cl.delete("/api/memorias/"+ma.id).expect(204);
    await u.cl.get("/api/memorias/"+m.id).expect(200);
    await b.cl.get("/api/memorias/"+mb.id).expect(200);
    await u.cl.post("/api/familias/"+a.f+"/sair").expect(204);
    expect((await u.cl.get("/api/conta/plano").expect(200)).body.acervos.map(x=>x.id)).not.toContain(a.f);
    await u.cl.get("/api/memorias/"+mb.id).expect(200);
    await u.cl.get("/api/memorias/"+m.id).expect(200);
  });
});
