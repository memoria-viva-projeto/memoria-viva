// Executar na máquina que guardou as fotos antigas. O original local NÃO é removido.
import { lerConfig } from "./config.js";
import { criarPool } from "./db.js";
import { armazenamentoConfigurado } from "./armazenamento.js";

let pool;
try {
  const config = lerConfig();
  pool = criarPool(config.banco);
  const arm = await armazenamentoConfigurado(pool, config);
  if (arm.tipo !== "postgres") throw new Error("Este comando requer armazenamento postgres (rode db:migrar).");
  const r = await arm.sincronizarLegado();
  console.log(`Sincronização: ${r.copiados} arquivos/miniaturas copiados; ${r.ausentes} ausentes nesta máquina; ${r.invalidos} inválidos.`);
  if (r.ausentes) console.log("Execute também no computador onde os arquivos foram enviados, usando a pasta armazenamento original.");
  if (r.invalidos) console.log("Confira o backup dos arquivos inválidos. Os originais não foram alterados.");
} catch (e) {
  console.error(`Falha ao sincronizar fotos (${e.code || e.message}). Os originais locais foram preservados.`);
  process.exitCode = 1;
} finally {
  await pool?.end();
}
