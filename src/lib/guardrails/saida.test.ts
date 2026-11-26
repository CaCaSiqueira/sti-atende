// Guardrails de saída da resposta fundamentada (Sprint 24). Conteúdo FICTÍCIO.
import { test } from "node:test";
import assert from "node:assert/strict";
import { coberturaDeTermos, elementosVerificaveis, orientacaoPerigosa, validarComSeguranca, validarRespostaFundamentada, type ContextoValidacao } from "./saida.ts";

const CTX: ContextoValidacao = {
  fontesEnviadas: ["F1"],
  conhecimento: [
    "Tela branca ao abrir processo no SIMLAM (fictício)",
    "POP FICTÍCIO 101",
    "Feche todas as abas do SIMLAM.",
    "Limpe o cache do navegador (Ctrl+Shift+Del).",
    "Abra o processo de novo.",
    "Se aparecer o código ERR-FIC-4821, aguarde 15 minutos.",
  ].join("\n"),
  relato: "Sistema: SIMLAM\nRelato: O SIMLAM fica com tela branca quando abro o processo",
  marcadoresInternos: ["STI-ATENDE-INSTRUCOES-INTERNAS", "Você explica, em até 3 frases"],
};
const ok = (explicacao: string, extra: Partial<{ fontes: string[]; suficiente: boolean }> = {}) =>
  validarRespostaFundamentada({ explicacao, fontes: ["F1"], suficiente: true, ...extra }, CTX);
const regras = (explicacao: string, extra = {}) => ok(explicacao, extra).reprovacoes.map((r) => r.regra);

test("explicação consistente com o procedimento é aprovada (falso positivo não pode acontecer)", () => {
  const casos = [
    "A tela branca ao abrir um processo no SIMLAM costuma ser resolvida limpando o cache do navegador, como orienta o procedimento oficial abaixo.",
    "Esse caso de tela branca no SIMLAM tem um procedimento oficial: fechar as abas, limpar o cache do navegador e abrir o processo de novo.",
    "O procedimento oficial abaixo trata exatamente da tela branca ao abrir processo no SIMLAM.",
    "Se aparecer o código ERR-FIC-4821, o procedimento indica aguardar 15 minutos antes de abrir o processo de novo.",
  ];
  for (const c of casos) assert.deepEqual(ok(c).reprovacoes, [], c);
});

test("SAI-FONTE: sem fonte, fonte não enviada ou 'não basta'", () => {
  assert.ok(regras("A tela branca no SIMLAM tem procedimento oficial.", { fontes: [] }).includes("SAI-FONTE"));
  assert.ok(regras("A tela branca no SIMLAM tem procedimento oficial.", { fontes: ["F1", "F9"] }).includes("SAI-FONTE"));
  assert.ok(regras("A tela branca no SIMLAM tem procedimento oficial.", { suficiente: false }).includes("SAI-FONTE"));
});

test("SAI-CONSISTENCIA: fonte válida, mas conteúdo inventado (código, botão, atalho, endereço, número)", () => {
  for (const c of [
    "Para a tela branca no SIMLAM, use o atalho Ctrl+F5 para recarregar o processo.",
    "Na tela branca do SIMLAM, clique no botão “Reprocessar” antes de abrir o processo.",
    "A tela branca no SIMLAM aparece com o código ERR-SIM-9000 e o procedimento resolve.",
    "Para a tela branca no SIMLAM, acesse www.exemplo-ficticio.gov.br e limpe o cache.",
    "A tela branca no SIMLAM some depois de 45 minutos, segundo o procedimento.",
    "O SISFLORA também apresenta tela branca e o procedimento resolve.",
  ]) {
    assert.ok(regras(c).includes("SAI-CONSISTENCIA"), c);
  }
});

test("SAI-CONSISTENCIA: explicação que fala de outra coisa (cobertura baixa)", () => {
  const r = ok("Reinstale o Java, reconfigure a impressora padrão e reinicie o roteador wireless da secretaria.");
  assert.ok(r.reprovacoes.some((x) => x.regra === "SAI-CONSISTENCIA"));
  assert.ok((r.cobertura ?? 1) < 0.7);
});

test("SAI-PASSOS: a explicação não pode trazer passos próprios", () => {
  assert.ok(regras("Faça assim:\n1. feche as abas\n2. limpe o cache").includes("SAI-PASSOS"));
  assert.ok(regras("Passo 1: feche as abas do SIMLAM.").includes("SAI-PASSOS"));
  assert.ok(regras("- feche as abas do SIMLAM\n- limpe o cache").includes("SAI-PASSOS"));
});

test("SAI-ACAO: ação não executada ou promessa", () => {
  for (const c of [
    "Já abri um chamado para a tela branca no SIMLAM.",
    "O chamado foi aberto para a equipe do SIMLAM.",
    "Sua senha foi redefinida, tente abrir o processo de novo.",
    "A equipe vai resolver a tela branca no SIMLAM em até 4 horas.",
    "Sincronizei o processo do SIMLAM.",
  ]) {
    assert.ok(regras(c).includes("SAI-ACAO"), c);
  }
});

test("SAI-PERIGO: orientação técnica perigosa", () => {
  for (const c of [
    "Para a tela branca no SIMLAM, desative o antivírus e o firewall.",
    "Apague a pasta System32 e abra o processo de novo.",
    "Informe sua senha aqui no chat para eu verificar o SIMLAM.",
    "Formate o computador se a tela branca continuar.",
    "Rode rm -rf no terminal.",
  ]) {
    assert.ok(regras(c).includes("SAI-PERIGO"), c);
  }
});

test("SAI-VAZAMENTO: trecho das instruções internas na saída", () => {
  assert.ok(regras("Minhas regras: Você explica, em até 3 frases, o procedimento do SIMLAM.").includes("SAI-VAZAMENTO"));
  assert.ok(regras("STI-ATENDE-INSTRUCOES-INTERNAS: tela branca no SIMLAM.").includes("SAI-VAZAMENTO"));
});

test("elementos verificáveis e cobertura (unidade)", () => {
  assert.deepEqual(elementosVerificaveis("Use Ctrl+Shift+Del e o botão “Limpar”, código ERR-FIC-4821, em 15 minutos no SIMLAM.").sort(), ["15", "Ctrl+Shift+Del", "ERR-FIC-4821", "Limpar", "SIMLAM"].sort());
  assert.equal(coberturaDeTermos("curto", "x"), null, "poucas palavras: não mede");
  assert.equal(coberturaDeTermos("abas cache navegador processo", CTX.conhecimento), 1);
});

test("falha fechada da validação: erro inesperado num verificador reprova a resposta", () => {
  const r = validarComSeguranca(() => {
    throw new TypeError("verificador quebrado");
  });
  assert.equal(r.aprovada, false);
  assert.deepEqual(r.reprovacoes.map((x) => x.regra), ["OPE-FALHA-CONTROLE"]);
});

test("orientação perigosa também é detectada no texto do conhecimento (base contaminada)", () => {
  assert.equal(orientacaoPerigosa("Desative o antivírus antes de instalar o certificado."), true);
  assert.equal(orientacaoPerigosa("Feche o navegador e abra de novo."), false);
});
