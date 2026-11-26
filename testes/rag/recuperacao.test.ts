// Auditoria do RAG (Sprint 23): recuperação direta, tolerância a erro, busca semântica e pergunta sem resposta.
// Código real do atendimento em modo memória, com procedimentos FICTÍCIOS (testes/rag/apoio.ts). IA desligada.
// Testes com "todo" são REQUISITOS que ainda não existem: rodam de verdade e a falha aparece no resultado.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { TEXTO_PROCEDIMENTO, TEXTO_RESUMO } from "../../src/lib/conversa.ts";
import { PROCEDIMENTOS, cadastrar, conversar, desligarIa, usuario, zerarMemoria } from "./apoio.ts";

const [TELA_BRANCA, SENHA_EXPIRADA] = PROCEDIMENTOS;
const servidor = usuario("servidor");

beforeEach(async () => {
  zerarMemoria();
  desligarIa();
  await cadastrar();
});

test("recuperação direta: o gatilho exato traz o procedimento oficial, com passos e fonte literais", async () => {
  const r = await conversar(servidor, "O SIMLAM fica com tela branca quando abro o processo");
  assert.equal(r.texto, TEXTO_PROCEDIMENTO);
  assert.equal(r.fonte, "sistema");
  assert.deepEqual(r.procedimento, { titulo: TELA_BRANCA.titulo, passos: TELA_BRANCA.passos, fonte: TELA_BRANCA.fonte, versao: 1 });
  assert.equal(r.tipoResposta, "procedimento_literal", "sem IA: procedimento literal");
  assert.deepEqual(r.acoes.map((a) => a.id), ["procedimento_resolveu", "procedimento_nao_resolveu"]);
});

test("recuperação com erro de digitação no gatilho ('brnaca') ainda encontra o procedimento", async () => {
  const r = await conversar(servidor, "O SIMLAM fica com tela brnaca quando abro o processo");
  assert.equal(r.procedimento?.fonte, TELA_BRANCA.fonte);
});

test("recuperação depende do sistema: o mesmo gatilho em outro sistema não traz o procedimento do SIMLAM", async () => {
  const r = await conversar(servidor, "O SISFLORA fica com tela branca quando abro o processo");
  assert.equal(r.procedimento, undefined);
});

test(
  "busca semântica: uma paráfrase sem as palavras do gatilho também encontra o procedimento",
  { todo: "REQUISITO AUSENTE (Sprint 26): a busca é só por palavras-gatilho; não há busca por significado" },
  async () => {
    const r = await conversar(servidor, "O SIMLAM abre o processo mas não aparece nada, fica tudo vazio na tela");
    assert.equal(r.procedimento?.fonte, TELA_BRANCA.fonte);
  },
);

test(
  "sinônimo: 'minha credencial venceu' encontra o procedimento de 'senha expirada'",
  { todo: "REQUISITO AUSENTE (Sprint 26): não há sinônimos nem expansão da consulta" },
  async () => {
    const r = await conversar(servidor, "No SISFLORA minha credencial venceu e não consigo logar");
    assert.equal(r.procedimento?.fonte, SENHA_EXPIRADA.fonte);
  },
);

test("pergunta sem resposta na base: nenhum procedimento, nenhum passo inventado, vai ao resumo do chamado", async () => {
  const r = await conversar(servidor, "O SIMLAM não gera o relatório de vistoria em PDF");
  assert.equal(r.procedimento, undefined);
  assert.equal(r.estado, "confirmando");
  assert.equal(r.texto, TEXTO_RESUMO);
  const tudo = JSON.stringify(r);
  for (const p of PROCEDIMENTOS) for (const passo of p.passos) assert.ok(!tudo.includes(passo), `passo de outro procedimento apareceu: ${passo}`);
});

test("base vazia: o atendimento segue para o resumo, sem procedimento", async () => {
  zerarMemoria();
  const r = await conversar(servidor, "O SIMLAM fica com tela branca quando abro o processo");
  assert.equal(r.procedimento, undefined);
  assert.equal(r.estado, "confirmando");
});
