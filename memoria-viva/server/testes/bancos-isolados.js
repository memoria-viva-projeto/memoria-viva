// Bancos de teste efêmeros, separados por execução. Nunca apaga nomes fornecidos pelo usuário.
// A lista dos bancos criados por ESTE processo é a única lista autorizada para descarte.
import { randomBytes } from "node:crypto";
import { setTimeout as esperar } from "node:timers/promises";
import { nomeSeguro } from "../migracoes.js";

export function nomeDaRodada(base) {
  if (!/^[A-Za-z0-9_]+_teste$/.test(base)) throw new Error("Nome-base de teste inválido.");
  return `${base.slice(0, -6).slice(0, 27)}_${randomBytes(8).toString("hex")}_teste`;
}

export function bancosDaRodada(admin, principal) {
  const criados = new Set();
  const validar = (nome) => {
    if (!nome.endsWith("_teste") || nome === principal || nome === "postgres") throw new Error("Banco de teste inválido.");
    return nomeSeguro(nome);
  };
  return {
    async criar(nome) {
      const seguro = validar(nome);
      await admin.query(`CREATE DATABASE ${seguro} ENCODING 'UTF8' TEMPLATE template0`);
      criados.add(nome); // somente se CREATE realmente aconteceu nesta execução
    },
    async limpar() {
      const falhas = [];
      for (const nome of [...criados]) {
        const seguro = validar(nome);
        try {
          for (let i = 0; ; i++) {
            try {
              await admin.query(`DROP DATABASE IF EXISTS ${seguro}`);
              break;
            } catch (e) {
              if (e.code !== "55006") throw e;
              if (i < 2) { await esperar(300 * (i + 1)); continue; }
              // Poolers podem manter conexões após o cliente fechar. FORCE só neste banco descartável
              // que este processo acabou de criar, nunca no banco principal ou de outra execução.
              await admin.query(`DROP DATABASE IF EXISTS ${seguro} WITH (FORCE)`);
              break;
            }
          }
          criados.delete(nome);
        } catch (e) {
          falhas.push(new Error(`Não foi possível limpar o banco temporário ${nome} (${e.code || e.message}).`));
        }
      }
      if (falhas.length) throw new AggregateError(falhas, falhas.map((e) => e.message).join(" "));
    },
  };
}
