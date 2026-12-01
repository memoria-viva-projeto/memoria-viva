// Não inicia cluster sem senha: o PostgreSQL deve estar instalado e seu serviço iniciado.
import { lerConfig } from "./config.js";
import { conectarServidor } from "./migracoes.js";
let conn;
try {
  const { banco } = lerConfig();
  if (!["localhost", "127.0.0.1", "::1"].includes(banco.host)) throw new Error("db:local é só para instalação local.");
  conn = await conectarServidor(banco);
  console.log("PostgreSQL local acessível. Próximo passo: npm run db:migrar");
} catch (e) {
  console.error(`PostgreSQL local indisponível (${e.code || e.message}). Instale/inicie o serviço e confira DB_PORTA, DB_USUARIO e DB_SENHA em .env.local.`);
  process.exitCode = 1;
} finally { if (conn) await conn.end(); }
