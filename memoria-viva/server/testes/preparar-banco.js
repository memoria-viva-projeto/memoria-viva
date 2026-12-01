// Antes de todos os testes, cria um banco NOVO com nome único, aplica migrações, e remove só
// o banco que esta execução criou. Não apaga o banco configurado nem o de outras execuções.
import { lerConfig } from "../config.js";
import { conectarServidor, migrar } from "../migracoes.js";
import { bancosDaRodada, nomeDaRodada } from "./bancos-isolados.js";

export default async function preparar({ provide }) {
  try { process.loadEnvFile(process.env.MV_ENV_ARQUIVO || ".env.local"); } catch { /* sem arquivo */ }
  process.env.NODE_ENV = "test";
  provide("temBanco", false);
  provide("nomeBancoTeste", null);

  let admin, bancos;
  const limpar = async () => {
    try { await bancos?.limpar(); }
    finally { await admin?.end(); admin = null; }
  };
  try {
    const config = lerConfig();
    const nome = nomeDaRodada(config.banco.database);
    const principal = lerConfig({ ...process.env, NODE_ENV: "development" }).banco.database;
    const banco = { ...config.banco, database: nome };
    admin = await conectarServidor(banco);
    bancos = bancosDaRodada(admin, principal);
    await bancos.criar(nome);
    await migrar(banco, { log: () => {} });
    provide("nomeBancoTeste", nome);
    provide("temBanco", true);
    console.log(`Banco de teste isolado: ${nome}`);
    return limpar;
  } catch (e) {
    try { await limpar(); }
    catch (limpeza) { console.warn(`⚠ ${limpeza.message}`); }
    console.warn(`\n⚠ Testes de banco PULADOS: ${e.code || e.message.split("\n")[0]}.\n`);
    if (process.env.MV_EXIGIR_BANCO === "sim") throw e;
  }
}
