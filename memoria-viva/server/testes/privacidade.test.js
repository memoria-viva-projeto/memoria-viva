import { describe, expect, it, vi } from "vitest";
import { NovaMemoria } from "../validacao/memorias.js";
import { criarMemoria, atualizarMemoria, listarDaFamilia, buscarSeMembro, linhaDaFamilia } from "../dados/memorias.js";
import { buscarSePodeVer } from "../dados/arquivos.js";
import { parametrizar } from "../db.js";

describe("privacidade da memória (sem conexão externa)", () => {
  it("valida exatamente as duas opções e mantém compatibilidade com cliente sem campo", () => {
    for (const visibilidade of ["familia", "so_eu"]) expect(NovaMemoria.parse({ tipo: "foto", visibilidade }).visibilidade).toBe(visibilidade);
    expect(NovaMemoria.safeParse({ tipo:"foto", visibilidade:"publica" }).success).toBe(false);
    expect(NovaMemoria.parse({tipo:"foto"}).visibilidade).toBeUndefined();
  });
  it("inclui a visibilidade nos parâmetros de criação e edição, sem interpolação", async () => {
    const db = { execute: vi.fn(async (sql, params) => {
      expect((parametrizar(sql).match(/\$\d+/g) || []).length).toBe(params.length);
      expect(sql).toContain("visibilidade"); expect(params).toContain("so_eu");
      return [{insertId: 1}];
    }) };
    const m = { idFamilia:1, tipo:"foto", enviadaPor:1, status:"confirmada", visibilidade:"so_eu", data:null, titulo:"x", descricao:null, lugar:null };
    expect(await criarMemoria(db,m)).toBe(1);
    await atualizarMemoria(db,1,m);
    expect(db.execute).toHaveBeenCalledTimes(2);
  });
  it("aplica filtro a detalhes, listagem, arquivos e contagem da linha do tempo", async () => {
    const consulta = vi.fn(async (sql) => {
      expect(sql).toContain("m.visibilidade = 'familia'");
      expect(sql).toContain("m.status = 'confirmada'");
      if (sql.includes("COUNT(*)")) return [[{total:0}]];
      return [[]];
    });
    const db = {execute:consulta, query:consulta};
    await buscarSeMembro(db,{idMemoria:1,idUsuario:2});
    await listarDaFamilia(db,{idFamilia:1,limite:10,comRascunhos:false});
    await buscarSePodeVer(db,{idArquivo:1,idUsuario:2});
    expect((await linhaDaFamilia(db,{idFamilia:1,limite:10,filtros:{},somenteCompartilhadas:true})).total).toBe(0);
    expect(consulta).toHaveBeenCalledTimes(5);
  });
});
