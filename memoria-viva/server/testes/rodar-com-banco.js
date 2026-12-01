// Modo estrito: se o PostgreSQL de testes não puder ser preparado, sai com erro.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const cli = fileURLToPath(new URL("../../node_modules/vitest/vitest.mjs", import.meta.url));
const r = spawnSync(process.execPath, [cli, "run", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, MV_EXIGIR_BANCO: "sim" },
});
if (r.error) console.error(r.error.message);
process.exitCode = r.status ?? 1;
