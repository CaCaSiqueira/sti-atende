// Confere a trilha de auditoria do laboratório (encadeamento) e mostra quantos registros há de cada tipo.
// Uso: npm run auditoria:verificar
import { join } from "node:path";
import { lerRegistros, TIPOS, verificarCadeia } from "../api/auditoria.mjs";
import { DIR_ESTADO } from "../api/caminhos.mjs";

const arquivo = join(DIR_ESTADO, "auditoria.jsonl");
const r = verificarCadeia(arquivo);
console.log(`Auditoria: ${arquivo}`);
console.log(r.ok ? `Cadeia ÍNTEGRA: ${r.total} registros encadeados.` : `Cadeia QUEBRADA: ${r.problema}`);
if (r.ok) {
  const registros = lerRegistros(arquivo);
  for (const t of TIPOS) console.log(`  ${t.padEnd(20)} ${registros.filter((x) => x.tipo === t).length}`);
}
process.exit(r.ok ? 0 : 1);
