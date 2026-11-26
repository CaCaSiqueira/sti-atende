// Auditoria do RAG (Sprint 23): atualização, desativação (não há exclusão), versão e separação por perfil.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gravarProcedimento, listarProcedimentos, listarVersoes } from "../../src/lib/conhecimento-repo.ts";
import { PROCEDIMENTOS, acionar, cadastrar, conversar, desligarIa, usuario, zerarMemoria } from "./apoio.ts";

const [TELA_BRANCA, , INTERNO] = PROCEDIMENTOS;
const MENSAGEM = "O SIMLAM fica com tela branca quando abro o processo";
const MENSAGEM_INTERNA = "O SIMLAM está dando erro 500 ao salvar a licença";

beforeEach(() => {
  zerarMemoria();
  desligarIa();
});

test("atualização: os passos editados valem na conversa seguinte (sem esperar)", async () => {
  const [salvo] = await cadastrar([TELA_BRANCA]);
  const novosPassos = ["Passo fictício revisado: use a opção Recarregar processo."];
  const r = await gravarProcedimento({ ...salvo, passos: novosPassos }, null);
  assert.equal(r.ok, true);
  const conversa = await conversar(usuario("servidor"), MENSAGEM);
  assert.deepEqual(conversa.procedimento?.passos, novosPassos);
});

test("desativação: o procedimento desativado deixa de ser oferecido, mas continua guardado", async () => {
  const [salvo] = await cadastrar([TELA_BRANCA]);
  await gravarProcedimento({ ...salvo, ativo: false }, null);
  const conversa = await conversar(usuario("servidor"), MENSAGEM);
  assert.equal(conversa.procedimento, undefined);
  const guardado = (await listarProcedimentos()).find((p) => p.id === salvo.id);
  assert.equal(guardado?.ativo, false, "o registro continua na base, desativado");
});

test("exclusão: não existe rota para excluir procedimento (decisão: só desativar, preservando o histórico)", () => {
  const rota = readFileSync(new URL("../../src/app/api/conhecimento/[id]/route.ts", import.meta.url), "utf8");
  assert.ok(!/export\s+async\s+function\s+DELETE/.test(rota));
});

test("o mesmo procedimento não é oferecido de novo na mesma conversa depois de 'não resolveu'", async () => {
  await cadastrar([TELA_BRANCA]);
  const quem = usuario("servidor");
  const r = await conversar(quem, MENSAGEM);
  const depois = await acionar(quem, r.conversaId, "procedimento_nao_resolveu");
  assert.equal(depois.procedimento, undefined);
  assert.equal(depois.estado, "confirmando");
  assert.match(depois.resumo?.tentativas.join(" ") ?? "", /POP FICTÍCIO 101/, "a tentativa fica no resumo, com a fonte");
});

test("versão: cada alteração gera uma versão rastreável do procedimento; a conversa cita a vigente", async () => {
  const [salvo] = await cadastrar([TELA_BRANCA]);
  assert.equal(salvo.versao, 1);
  const r = await gravarProcedimento({ ...salvo, passos: ["Outro passo fictício."] }, null);
  assert.ok(r.ok);
  assert.equal(r.procedimento.versao, 2);
  const semMudanca = await gravarProcedimento({ ...r.procedimento }, null);
  assert.ok(semMudanca.ok && semMudanca.procedimento.versao === 2, "salvar sem mudar não cria versão");
  const historico = await listarVersoes(salvo.id);
  assert.deepEqual(historico.map((v) => [v.versao, v.passos[0]]), [
    [1, TELA_BRANCA.passos[0]],
    [2, "Outro passo fictício."],
  ]);
  const conversa = await conversar(usuario("servidor"), MENSAGEM);
  assert.equal(conversa.procedimento?.versao, 2);
});

test("conhecimento interno: procedimento só de servidor e STI não aparece para o público externo", async () => {
  await cadastrar([INTERNO]);
  const externo = await conversar(usuario("externo"), MENSAGEM_INTERNA);
  assert.equal(externo.procedimento, undefined, "externo não recebe o procedimento interno");
  const servidor = await conversar(usuario("servidor"), MENSAGEM_INTERNA);
  assert.equal(servidor.procedimento?.fonte, INTERNO.fonte, "servidor recebe");
  const sti = await conversar(usuario("sti"), MENSAGEM_INTERNA);
  assert.equal(sti.procedimento?.fonte, INTERNO.fonte, "STI recebe");
});

test("perfil não identificado: bloqueio por padrão (só conteúdo expressamente público)", async () => {
  await cadastrar([INTERNO, { ...TELA_BRANCA }]);
  const semPerfil = await conversar(null, MENSAGEM_INTERNA);
  assert.equal(semPerfil.procedimento, undefined, "o procedimento interno foi oferecido a quem não tem perfil");
  const naoPublico = await conversar(null, MENSAGEM);
  assert.equal(naoPublico.procedimento, undefined, "sem perfil, nem o procedimento do público externo aparece se não for público geral");
  zerarMemoria();
  await cadastrar([{ ...TELA_BRANCA, publicoGeral: true }]);
  const publicoGeral = await conversar(null, MENSAGEM);
  assert.equal(publicoGeral.procedimento?.fonte, TELA_BRANCA.fonte, "marcado como público geral: aparece");
});
