// Política do AI Gateway (Sprint 24): as cinco dimensões e o bloqueio por padrão.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ambienteIa, contextoDaConta, decidirPolitica, maiorClassificacao, politicaAtiva, provedorDaTarefa, type EntradaPolitica } from "./politica.ts";

const base: EntradaPolitica = {
  politica: "v1-conservadora",
  provedor: "gemini",
  tarefa: "classificar_mensagem",
  ambiente: "producao",
  contextoDados: "demonstracao",
  classificacao: "interna",
  localAutorizadoEmProducao: false,
  sinaisDeDadoReal: false,
  conhecimentoSintetico: null,
};
const decide = (p: Partial<EntradaPolitica>) => decidirPolitica({ ...base, ...p });

const NEGADO_EM_PRODUCAO = { permitido: false, regra: "OPE-EXTERNO", motivo: "producao_aguarda_validacao_institucional" } as const;

test("produção, conta real: nenhuma tarefa vai ao provedor externo", () => {
  for (const tarefa of ["classificar_mensagem", "entender_problema", "pergunta_inteligencia", "resposta_fundamentada"] as const) {
    assert.deepEqual(decide({ contextoDados: "real", tarefa }), NEGADO_EM_PRODUCAO);
  }
});

test("política 1.2: em produção, nem a conta de demonstração vai ao externo, mesmo com texto sem sinais e conhecimento sintético", () => {
  for (const tarefa of ["classificar_mensagem", "entender_problema", "pergunta_inteligencia", "resposta_fundamentada"] as const) {
    assert.deepEqual(decide({ tarefa }), NEGADO_EM_PRODUCAO);
    assert.deepEqual(decide({ tarefa, conhecimentoSintetico: true, classificacao: "publica" }), NEGADO_EM_PRODUCAO);
  }
});

test("homologação segregada, conta fictícia, texto sem sinais e conhecimento sintético: permitido", () => {
  assert.deepEqual(decide({ ambiente: "homologacao" }), { permitido: true, motivo: "ambiente_nao_produtivo_dados_ficticios" });
  assert.equal(decide({ ambiente: "homologacao", tarefa: "resposta_fundamentada", conhecimentoSintetico: true }).permitido, true);
});

test("na dúvida, bloqueia: texto livre com sinais de dado real não vai ao externo, nem em conta de demonstração", () => {
  for (const ambiente of ["desenvolvimento", "homologacao", "demonstracao"] as const) {
    assert.deepEqual(decide({ ambiente, sinaisDeDadoReal: true }), { permitido: false, regra: "OPE-EXTERNO", motivo: "texto_possivelmente_real" });
  }
  assert.equal(decide({ sinaisDeDadoReal: true }).permitido, false, "em produção também (pela regra da produção)");
});

test("conhecimento que não é sintético controlado nunca vai ao externo, em nenhum ambiente", () => {
  for (const ambiente of ["desenvolvimento", "homologacao"] as const) {
    assert.deepEqual(decide({ ambiente, tarefa: "resposta_fundamentada", conhecimentoSintetico: false }), { permitido: false, regra: "OPE-EXTERNO", motivo: "conhecimento_nao_sintetico" });
  }
  assert.equal(decide({ tarefa: "resposta_fundamentada", conhecimentoSintetico: false }).permitido, false);
});

test("o modelo local não depende dos sinais de dado real (os dados não saem da SEMA)", () => {
  assert.equal(decide({ provedor: "ollama", ambiente: "homologacao", sinaisDeDadoReal: true, conhecimentoSintetico: false }).permitido, true);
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
  assert.deepEqual(decide({ provedor: "ollama", contextoDados: "real" }), { permitido: false, regra: "OPE-PROVEDOR", motivo: "local_nao_autorizado_em_producao" });
  assert.equal(decide({ provedor: "ollama", localAutorizadoEmProducao: true, classificacao: "restrita_sti" }).permitido, true);
});

test("sem provedor: nega", () => assert.equal(decide({ provedor: "nenhum" }).permitido, false));

test("política ativa: sempre a conservadora (o 'legado' foi retirado na 1.1)", () => {
  assert.equal(politicaAtiva({}), "v1-conservadora");
  assert.equal(politicaAtiva({ IA_POLITICA_ATIVA: "legado" }), "v1-conservadora");
  assert.equal(politicaAtiva({ IA_POLITICA_ATIVA: "qualquer" }), "v1-conservadora");
});

test("ambiente: Vercel sem indicação clara e valor desconhecido valem produção", () => {
  assert.equal(ambienteIa({}), "desenvolvimento");
  assert.equal(ambienteIa({}, true), "demonstracao");
  assert.equal(ambienteIa({ VERCEL: "1" }), "producao");
  assert.equal(ambienteIa({ VERCEL: "1", VERCEL_ENV: "production" }), "producao");
  assert.equal(ambienteIa({ VERCEL: "1", VERCEL_ENV: "preview" }), "producao", "prévia da Vercel sem IA_AMBIENTE: produção");
  assert.equal(ambienteIa({ VERCEL: "1", VERCEL_ENV: "development" }), "producao");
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
