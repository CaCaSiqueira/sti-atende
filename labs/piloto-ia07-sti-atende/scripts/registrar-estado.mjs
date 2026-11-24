// Copia o estado atual dos JSON fictícios para evidencias/demo/estado-<rotulo>/ (antes e depois da demonstração).
// Não copia aprovadores.json nem clientes.json (guardam impressões das chaves).
// Uso: node scripts/registrar-estado.mjs <rotulo>
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DIR_ESTADO, DIR_EVIDENCIAS } from "../api/caminhos.mjs";

const rotulo = process.argv[2];
if (!/^[\w-]{1,40}$/.test(rotulo ?? "")) {
  console.error("Uso: node scripts/registrar-estado.mjs <rotulo>");
  process.exit(2);
}
const destino = join(DIR_EVIDENCIAS, "demo", `estado-${rotulo}`);
mkdirSync(destino, { recursive: true });
for (const nome of ["cadastros", "sincronizacoes", "propostas", "aprovacoes"]) copyFileSync(join(DIR_ESTADO, `${nome}.json`), join(destino, `${nome}.json`));
writeFileSync(join(destino, "registrado-em.txt"), `${new Date().toISOString()} (UTC)\nCópia fiel de dados/estado/ (dados fictícios).\n`);
console.log(`Estado registrado em evidencias/demo/estado-${rotulo}/`);
