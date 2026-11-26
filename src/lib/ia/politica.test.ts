// Política do AI Gateway (Sprint 24): as cinco dimensões e o bloqueio por padrão.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ambienteIa, contextoDaConta, decidirPolitica, maiorClassificacao, politicaAtiva, provedorDaTarefa, type EntradaPolitica } from "./politica.ts";

const base: EntradaPolitica = {
  politica: "legado",
  provedor: "gemini",
  tarefa: "classificar_mensagem",
  ambiente: "producao",
  contextoDados: "real",
  classificacao: "interna",
  localAutorizadoEmProducao: false,
};
const decide = (p: Partial<EntradaPolitica>) => decidirPolitica({ ...base, ...p });

test("legado em produção: conta real usa o Gemini nos fluxos atuais (com máscara)", () => {
  assert.equal(decide({}).permitido, true);
  assert.equal(decide({ tarefa: "entender_problema" }).permitido, true);
  assert.equal(decide({ tarefa: "pergunta_inteligencia" }).permitido, true);
});

test("produção com conta real: a resposta fundamentada (RAG) nunca vai ao externo até a Decisão 4", () => {
  for (const politica of ["legado", "v1-conservadora"] as const) {
    const d = decide({ politica, tarefa: "resposta_fundamentada" });
    assert.deepEqual(d, { permitido: false, regra: "OPE-EXTERNO", motivo: "conhecimento_real_aguarda_decisao_4" });
  }
});

test("v1 conservadora em produção: conta real não usa provedor externo; conta de demonstração usa", () => {
  assert.deepEqual(decide({ politica: "v1-conservadora" }), { permitido: false, regra: "OPE-EXTERNO", motivo: "politica_conservadora" });
  assert.equal(decide({ politica: "v1-conservadora", contextoDados: "demonstracao" }).permitido, true);
  assert.equal(decide({ politica: "v1-conservadora", contextoDados: "demonstracao", tarefa: "resposta_fundamentada" }).permitido, true);
});

test("fora de produção (dados fictícios por regra): o Gemini é permitido", () => {
  for (const ambiente of ["desenvolvimento", "homologacao", "demonstracao"] as const) {
    assert.equal(decide({ politica: "v1-conservadora", ambiente, tarefa: "resposta_fundamentada" }).permitido, true);
  }
});

test("conteúdo restrito à STI nunca vai a provedor externo, em nenhum ambiente nem conta", () => {
  for (const ambiente of ["desenvolvimento", "producao"] as const) {
    for (const contextoDados of ["real", "demonstracao"] as const) {
      assert.equal(decide({ ambiente, contextoDados, classificacao: "restrita_sti" }).permitido, false);
    }
  }
});

test("modelo local (Ollama): qualquer classificação; em produção só com autorização expressa", () => {
  assert.equal(decide({ provedor: "ollama", classificacao: "restrita_sti", ambiente: "homologacao" }).permitido, true);
  assert.deepEqual(decide({ provedor: "ollama" }), { permitido: false, regra: "OPE-PROVEDOR", motivo: "local_nao_autorizado_em_producao" });
  assert.equal(decide({ provedor: "ollama", localAutorizadoEmProducao: true, classificacao: "restrita_sti" }).permitido, true);
});

test("sem provedor: nega", () => assert.equal(decide({ provedor: "nenhum" }).permitido, false));

test("política ativa: padrão legado; valor desconhecido vale a conservadora", () => {
  assert.equal(politicaAtiva({}), "legado");
  assert.equal(politicaAtiva({ IA_POLITICA_ATIVA: "v1-conservadora" }), "v1-conservadora");
  assert.equal(politicaAtiva({ IA_POLITICA_ATIVA: "qualquer" }), "v1-conservadora");
});

test("ambiente: Vercel sem indicação clara e valor desconhecido valem produção", () => {
  assert.equal(ambienteIa({}), "desenvolvimento");
  assert.equal(ambienteIa({}, true), "demonstracao");
  assert.equal(ambienteIa({ VERCEL: "1" }), "producao");
  assert.equal(ambienteIa({ VERCEL: "1", VERCEL_ENV: "production" }), "producao");
  assert.equal(ambienteIa({ VERCEL: "1", VERCEL_ENV: "preview" }), "homologacao");
  assert.equal(ambienteIa({ IA_AMBIENTE: "homologacao" }), "homologacao");
  assert.equal(ambienteIa({ IA_AMBIENTE: "teste-qualquer" }), "producao");
});

test("conta de demonstração: só pelo identificador da conta, numa lista explícita", () => {
  const env = { IA_CONTAS_DEMONSTRACAO: " 11111111-2222-3333-4444-555555555555 , conta-demo-2 " };
  assert.equal(contextoDaConta("11111111-2222-3333-4444-555555555555", env), "demonstracao");
  assert.equal(contextoDaConta("conta-demo-2", env), "demonstracao");
  assert.equal(contextoDaConta("outra", env), "real");
  assert.equal(contextoDaConta(null, env), "real");
  assert.equal(contextoDaConta("conta-demo-2", {}), "real", "sem lista, nenhuma conta é demonstração");
  assert.equal(contextoDaConta("*", { IA_CONTAS_DEMONSTRACAO: "*" }), "real", "curinga não vale");
});

test("provedor da tarefa: Gemini só com chave; configuração inválida não cai para outro provedor", () => {
  assert.deepEqual(provedorDaTarefa("classificar_mensagem", {}), { provedor: "nenhum", configuracaoInvalida: false });
  assert.deepEqual(provedorDaTarefa("classificar_mensagem", { GEMINI_API_KEY: "x" }), { provedor: "gemini", configuracaoInvalida: false });
  assert.deepEqual(provedorDaTarefa("classificar_mensagem", { GEMINI_API_KEY: "x", IA_PROVEDOR: "ollama" }), { provedor: "nenhum", configuracaoInvalida: true });
  assert.deepEqual(provedorDaTarefa("resposta_fundamentada", { IA_PROVEDOR_RESPOSTA_FUNDAMENTADA: "ollama", OLLAMA_URL: "http://10.0.0.5:11434", OLLAMA_MODELO: "m" }), {
    provedor: "ollama",
    configuracaoInvalida: false,
  });
  assert.deepEqual(provedorDaTarefa("classificar_mensagem", { IA_PROVEDOR: "nenhum", GEMINI_API_KEY: "x" }), { provedor: "nenhum", configuracaoInvalida: false });
});

test("classificação: vale a mais alta entre as partes", () => {
  assert.equal(maiorClassificacao(["publica", "interna"]), "interna");
  assert.equal(maiorClassificacao(["publica", "restrita_sti", "interna"]), "restrita_sti");
  assert.equal(maiorClassificacao([]), "publica");
});
