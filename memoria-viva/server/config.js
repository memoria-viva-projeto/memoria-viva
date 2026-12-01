// Configuração do servidor, lida das variáveis de ambiente (arquivo .env.local, que não vai para o git).
// Tudo passa por uma validação: se faltar algo obrigatório, o servidor nem sobe e diz o que falta.
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const Esquema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORTA: z.coerce.number().int().positive().default(3001),
  // Quantos proxies ficam na frente da API (ex.: Vercel + Render = 2). Sem isso, atrás de proxy a API vê todos
  // com o mesmo IP e o limite de tentativas de login vale para o site inteiro. 0 = acesso direto (desenvolvimento).
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),

  DB_HOST: z.string().default("localhost"),
  DB_PORTA: z.coerce.number().int().positive().default(5432),
  DB_USUARIO: z.string().min(1, "Preencha DB_USUARIO no .env.local (ex.: postgres)."),
  DB_SENHA: z.string().default(""),
  DB_SSL: z.enum(["sim", "nao"]).default("nao"),
  DB_SSL_CA: z.string().optional(),
  DB_NOME: z.string().regex(/^[A-Za-z0-9_]+$/, "DB_NOME só pode ter letras, números e _.").default("memoria_viva"),
  // Nome-base dos bancos descartáveis gerados a cada "npm test". Deve terminar em _teste.
  DB_NOME_TESTE: z.string().regex(/^[A-Za-z0-9_]+_teste$/, "DB_NOME_TESTE precisa terminar em _teste.").default("memoria_viva_teste"),

  SESSAO_DIAS: z.coerce.number().int().positive().default(14),
  CORS_ORIGENS: z.string().default("http://localhost:5173,http://localhost:4173"),
  // onde ficam as fotos. FORA da pasta public/: lá, qualquer um abriria sem login.
  // Vazio: a pasta "armazenamento" do projeto (e, nos testes, uma pasta temporária que é apagada depois).
  ARQUIVOS_PASTA: z.string().optional(),
  GEMINI_API_KEY: z.string().trim().optional(),
  GEMINI_MODELO: z.enum(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]).default("gemini-3.5-flash-lite"),
  IA_LIMITE_DIARIO: z.coerce.number().int().min(1).max(30).default(2),
  // Gemini também na demonstração da Maria (sem login), com um teto de mensagens por dia para o site todo.
  IA_DEMO: z.enum(["sim", "nao"]).default("sim"),
  IA_DEMO_LIMITE_DIARIO: z.coerce.number().int().min(1).max(5000).default(300),
  // Tentativas de login/cadastro/convite por endereço a cada 15 minutos. Só as que falham contam no login.
  LIMITE_TENTATIVAS: z.coerce.number().int().min(1).max(1000).default(10),
});

/** Lê e valida a configuração. Em teste, o banco usado é sempre o DB_NOME_TESTE. */
export function lerConfig(env = process.env) {
  const r = Esquema.safeParse(env);
  if (!r.success) {
    const linhas = r.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Configuração inválida (confira o .env.local):\n${linhas}`);
  }
  const c = r.data;
  if (c.DB_NOME === c.DB_NOME_TESTE) throw new Error("DB_NOME e DB_NOME_TESTE não podem ser o mesmo banco.");
  return {
    ambiente: c.NODE_ENV,
    porta: c.API_PORTA,
    confiarProxy: c.TRUST_PROXY,
    banco: {
      host: c.DB_HOST,
      port: c.DB_PORTA,
      user: c.DB_USUARIO,
      password: c.DB_SENHA,
      ssl: c.DB_SSL === "sim" ? { rejectUnauthorized: true, ...(c.DB_SSL_CA ? { ca: readFileSync(resolve(c.DB_SSL_CA), "utf8") } : {}) } : false,
      application_name: "memoria-viva",
      database: c.NODE_ENV === "test" ? c.DB_NOME_TESTE : c.DB_NOME,
    },
    bancoTeste: c.DB_NOME_TESTE,
    sessaoDias: c.SESSAO_DIAS,
    gemini: {
      chave: c.GEMINI_API_KEY || "", modelo: c.GEMINI_MODELO, limiteDiario: c.IA_LIMITE_DIARIO,
      demo: { ativo: c.IA_DEMO === "sim", limiteDiario: c.IA_DEMO_LIMITE_DIARIO },
    },
    limiteTentativas: c.LIMITE_TENTATIVAS,
    corsOrigens: c.CORS_ORIGENS.split(",").map((o) => o.trim()).filter(Boolean),
    arquivosPasta: c.NODE_ENV === "test"
      ? join(tmpdir(), `memoria-viva-teste-arquivos-${process.pid}`) // nunca usa a pasta real
      : c.ARQUIVOS_PASTA
        ? resolve(c.ARQUIVOS_PASTA)
        : fileURLToPath(new URL("../armazenamento/", import.meta.url)),
  };
}
