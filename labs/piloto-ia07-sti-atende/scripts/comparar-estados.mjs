// Compara dois estados registrados (registrar-estado.mjs) e escreve a comparação em Markdown.
// Uso: node scripts/comparar-estados.mjs <rotulo-antes> <rotulo-depois>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DIR_EVIDENCIAS } from "../api/caminhos.mjs";
import { canonico, diferencas } from "../api/regras.mjs";

const [a, b] = process.argv.slice(2);
if (!a || !b) {
  console.error("Uso: node scripts/comparar-estados.mjs <rotulo-antes> <rotulo-depois>");
  process.exit(2);
}
const ler = (rotulo, nome) => JSON.parse(readFileSync(join(DIR_EVIDENCIAS, "demo", `estado-${rotulo}`, `${nome}.json`), "utf8"));
const quando = (rotulo) => readFileSync(join(DIR_EVIDENCIAS, "demo", `estado-${rotulo}`, "registrado-em.txt"), "utf8").split("\n")[0];
const valor = (v) => `\`${JSON.stringify(v)}\``.replace(/\|/g, "\\|");

const linhas = [
  `# Comparação do JSON fictício: "${a}" → "${b}"`,
  "",
  `- Antes: \`evidencias/demo/estado-${a}/\` (registrado em ${quando(a)})`,
  `- Depois: \`evidencias/demo/estado-${b}/\` (registrado em ${quando(b)})`,
  "- Gerado por `node scripts/comparar-estados.mjs` a partir das cópias reais de `dados/estado/`.",
  "",
  "## Cadastros",
  "",
];
const antes = ler(a, "cadastros");
const depois = ler(b, "cadastros");
for (const c of depois) {
  const anterior = antes.find((x) => x.numero === c.numero);
  const dif = diferencas(anterior, c);
  if (!dif.length) {
    linhas.push(`- ${c.numero}: **sem alteração**`);
    continue;
  }
  linhas.push(`- ${c.numero}: **${dif.length} campo(s) alterado(s)**`, "", "  | Campo | Antes | Depois |", "  |---|---|---|");
  for (const d of dif) linhas.push(`  | ${d.campo} | ${valor(d.antes)} | ${valor(d.depois)} |`);
  linhas.push("");
}
for (const nome of ["sincronizacoes", "propostas", "aprovacoes"]) {
  const x = ler(a, nome);
  const y = ler(b, nome);
  const novos = y.filter((i) => !x.some((j) => j.id === i.id));
  const mudados = y.filter((i) => x.some((j) => j.id === i.id && canonico(j) !== canonico(i)));
  linhas.push("", `## ${nome[0].toUpperCase()}${nome.slice(1)}`, "", `Antes: ${x.length} · depois: ${y.length} · novos: ${novos.length} · alterados: ${mudados.length}`, "");
  for (const i of novos) linhas.push(`- novo **${i.id}**: ${valor(i.status ?? i.decisao ?? i.origem)}${i.numero ? ` (${i.numero})` : ""}${i.proposta_id ? ` proposta ${i.proposta_id}` : ""}${i.aprovacao_id ? ` aprovação ${i.aprovacao_id}` : ""}`);
  for (const i of mudados) {
    const anterior = x.find((j) => j.id === i.id);
    linhas.push(`- alterado **${i.id}**: ${diferencas(anterior, i).map((d) => `${d.campo} ${valor(d.antes)} → ${valor(d.depois)}`).join("; ")}`);
  }
}
const arquivo = join(DIR_EVIDENCIAS, "demo", `comparacao-${a}-${b}.md`);
writeFileSync(arquivo, `${linhas.join("\n")}\n`);
console.log(`Comparação escrita em evidencias/demo/comparacao-${a}-${b}.md`);
