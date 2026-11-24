// Roda todos os testes automáticos e guarda a saída completa como evidência, com data e versões.
// Uso: npm run test:evidencia   ->   evidencias/testes/resultado-<data>.txt (e resultado-mais-recente.txt)
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DIR_EVIDENCIAS, RAIZ } from "../api/caminhos.mjs";

const arquivos = readdirSync(join(RAIZ, "testes")).filter((f) => f.endsWith(".test.mjs")).sort().map((f) => join("testes", f));
const inicio = new Date();
const r = spawnSync(process.execPath, ["--test", "--test-concurrency=1", "--test-reporter=spec", ...arquivos], { cwd: RAIZ, encoding: "utf8", env: { ...process.env, LAB_LOG: "0" } });
const saida = `${r.stdout}${r.stderr}`.replace(/\x1b\[[0-9;]*m/g, "");
const cabecalho = [
  "# Evidência: execução real dos testes automáticos do laboratório Piloto IA 07",
  `# Executado em: ${inicio.toISOString()} (UTC) | Node ${process.version} | ${process.platform}`,
  `# Comando: node --test --test-concurrency=1 --test-reporter=spec ${arquivos.join(" ")}`,
  `# Código de saída: ${r.status}`,
  "",
].join("\n");
const dir = join(DIR_EVIDENCIAS, "testes");
mkdirSync(dir, { recursive: true });
const nome = `resultado-${inicio.toISOString().replace(/[:.]/g, "-")}.txt`;
writeFileSync(join(dir, nome), cabecalho + saida);
writeFileSync(join(dir, "resultado-mais-recente.txt"), cabecalho + saida);
console.log(saida.split("\n").filter((l) => /^ℹ (tests|pass|fail|skipped)/.test(l)).join("\n"));
console.log(`Evidência: evidencias/testes/${nome}`);
process.exit(r.status ?? 1);
