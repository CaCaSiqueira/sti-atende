// Abre o painel num navegador (Playwright, se estiver instalado), entra como responsável e tira prints reais.
// Opcionalmente aprova ou rejeita uma proposta PELA INTERFACE (mesmos botões que uma pessoa usaria).
// Uso:
//   node scripts/capturar-painel.mjs <rotulo> [--aprovador aprov-sti-01] [--aprovar PROP-0001 | --rejeitar PROP-0001 --motivo "..."]
// Prints em evidencias/prints/<rotulo>-*.png. Playwright não é dependência do laboratório: é uma ferramenta opcional.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { DIR_CREDENCIAIS, DIR_EVIDENCIAS, URL_API } from "../api/caminhos.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { aprovador: { type: "string", default: "aprov-sti-01" }, aprovar: { type: "string" }, rejeitar: { type: "string" }, motivo: { type: "string", default: "" } },
});
const rotulo = positionals[0];
if (!/^[\w-]{1,40}$/.test(rotulo ?? "")) {
  console.error("Uso: node scripts/capturar-painel.mjs <rotulo> [--aprovador id] [--aprovar PROP-0001 | --rejeitar PROP-0001 --motivo texto]");
  process.exit(2);
}
let playwright;
try {
  playwright = createRequire(import.meta.url)("playwright");
} catch {
  console.error("Playwright não está instalado neste computador. Abra o painel no navegador: " + `${URL_API}/painel`);
  process.exit(1);
}

const dir = join(DIR_EVIDENCIAS, "prints");
mkdirSync(dir, { recursive: true });
const chave = readFileSync(join(DIR_CREDENCIAIS, `aprovador-${values.aprovador}.chave`), "utf8").trim();
const navegador = await playwright.chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
const print = async (nome) => {
  const arquivo = join(dir, `${rotulo}-${nome}.png`);
  await pagina.screenshot({ path: arquivo, fullPage: true });
  console.log(`print: evidencias/prints/${rotulo}-${nome}.png`);
};

try {
  await pagina.goto(`${URL_API}/painel`);
  await pagina.selectOption("#aprovador", values.aprovador);
  await pagina.fill("#chave", chave);
  await pagina.click("button[type=submit]");
  await pagina.waitForFunction(() => !document.querySelector("#conteudo").hidden || document.querySelector("#erro-entrada").textContent, null, { timeout: 10000 });
  const erro = await pagina.textContent("#erro-entrada");
  if (erro) {
    console.log(`entrada recusada: ${erro}`);
    await print("entrada-recusada");
  } else {
    await print("painel");
    const alvo = values.aprovar ?? values.rejeitar;
    if (alvo) {
      const cartao = pagina.locator(`article[data-proposta="${alvo}"]`);
      if (values.motivo) await cartao.locator("textarea").fill(values.motivo);
      await cartao.locator(values.aprovar ? "button.aprovar" : "button.rejeitar").click();
      await print(`${alvo}-confirmacao`);
      await cartao.locator("button", { hasText: "Confirmar" }).click();
      await pagina.waitForSelector("#area-aprovacao p[role=status]", { timeout: 10000 });
      console.log(`resultado: ${await pagina.textContent("#area-aprovacao p[role=status]")}`);
      await print(`${alvo}-decidida`);
    }
  }
} finally {
  await navegador.close();
}
