// Auditoria do RAG (Sprint 23): rastreabilidade das fontes e conhecimento vindo de chamados resolvidos e validados.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { atualizarChamado, criarChamado } from "../../src/lib/chamados.ts";
import { chamadosParecidos, type ChamadoComparavel } from "../../src/lib/analise/semelhanca.ts";
import { PROCEDIMENTOS, acionar, auditoria, cadastrar, conversar, desligarIa, usuario, zerarMemoria } from "./apoio.ts";

const [TELA_BRANCA] = PROCEDIMENTOS;
const servidor = usuario("servidor");
const MENSAGEM = "O SIMLAM fica com tela branca quando abro o processo";
type Atendimentos = { conversaId: string; procedimentoId: string | null; desfecho: string }[];
const atendimentos = () => ((globalThis as { __stiAtendeAtendimentos?: Atendimentos }).__stiAtendeAtendimentos ?? []);

beforeEach(() => {
  zerarMemoria();
  desligarIa();
});

test("rastreabilidade: a oferta fica na auditoria (procedimento e gatilho) e no atendimento (procedimento)", async () => {
  const [salvo] = await cadastrar([TELA_BRANCA]);
  const r = await conversar(servidor, MENSAGEM);
  const oferta = (await auditoria(r.conversaId)).find((a) => a.evento === "decisao" && a.detalhe.acao === "oferecer_procedimento");
  assert.deepEqual(oferta?.detalhe, { acao: "oferecer_procedimento", procedimento: salvo.id, termo: "tela branca" });
  assert.equal(atendimentos().find((a) => a.conversaId === r.conversaId)?.procedimentoId, salvo.id);
});

test("rastreabilidade para o usuário: a fonte oficial aparece com os passos; 'resolveu' fica registrado", async () => {
  await cadastrar([TELA_BRANCA]);
  const r = await conversar(servidor, MENSAGEM);
  assert.equal(r.procedimento?.fonte, "POP FICTÍCIO 101");
  const fim = await acionar(servidor, r.conversaId, "procedimento_resolveu");
  assert.equal(fim.estado, "concluido");
  assert.equal(atendimentos().find((a) => a.conversaId === r.conversaId)?.desfecho, "resolvido_procedimento");
});

test("cada resposta diz de onde veio: 'sistema' (base ou regra fixa), 'ia' ou 'regras'", async () => {
  await cadastrar([TELA_BRANCA]);
  const pergunta = await (await import("../../src/lib/atendimento.ts")).processarMensagem(servidor, undefined, MENSAGEM);
  assert.ok(pergunta.ok && ["ia", "regras", "sistema"].includes(pergunta.resposta.fonte));
  const r = await conversar(servidor, MENSAGEM);
  assert.equal(r.fonte, "sistema");
});

test(
  "rastro completo da recuperação: consulta, candidatos, pontuação, tempo, versão e motivo de falha",
  { todo: "REQUISITO AUSENTE (Sprint 25): a auditoria guarda só o procedimento escolhido e o gatilho" },
  async () => {
    await cadastrar();
    const r = await conversar(servidor, MENSAGEM);
    const oferta = (await auditoria(r.conversaId)).find((a) => a.detalhe.acao === "oferecer_procedimento");
    for (const campo of ["consulta", "candidatos", "pontuacao", "tempo_ms", "versao"]) assert.ok(oferta && campo in oferta.detalhe, `falta "${campo}" no rastro`);
  },
);

test(
  "registro do que foi enviado ao modelo (minimizado e mascarado)",
  { todo: "REQUISITO AUSENTE (Sprint 25): as chamadas ao Gemini não ficam registradas na auditoria" },
  async () => {
    const r = await conversar(servidor, MENSAGEM);
    assert.ok((await auditoria(r.conversaId)).some((a) => String(a.evento) === "modelo"), "nenhum registro das chamadas ao modelo");
  },
);

// ---------- Chamados resolvidos e validados ----------
const comparavel = (c: Partial<ChamadoComparavel> & Pick<ChamadoComparavel, "id" | "assunto">): ChamadoComparavel => ({
  texto: "", servicoId: "simlam", tipoProblema: "erro", categoriaId: null, categoriaSituacao: null, abertoEm: "2026-11-20T12:00:00Z", ...c,
});

test("estado atual (STI): chamados parecidos usam palavras em comum e categoria, com o motivo de cada um", () => {
  const alvo = comparavel({ id: "INC-T1", assunto: "Tela branca no SIMLAM ao abrir processo", categoriaId: "cat-tela", categoriaSituacao: "validada" });
  const lista = chamadosParecidos(alvo, [
    comparavel({ id: "INC-T2", assunto: "SIMLAM com tela branca no processo", categoriaId: "cat-tela", categoriaSituacao: "validada" }),
    comparavel({ id: "INC-T3", assunto: "Impressora sem toner", servicoId: "equipamento", tipoProblema: "equipamento" }),
  ]);
  assert.deepEqual(lista.map((p) => p.id), ["INC-T2"]);
  assert.match(lista[0].motivos.join(" "), /validada pela STI/);
});

test(
  "chamados parecidos priorizam os resolvidos e mostram a solução aplicada",
  { todo: "REQUISITO AUSENTE (Sprint 27): a semelhança não considera status nem solução" },
  () => {
    const alvo = comparavel({ id: "INC-T1", assunto: "Tela branca no SIMLAM ao abrir processo" });
    const [primeiro] = chamadosParecidos(alvo, [comparavel({ id: "INC-T4", assunto: "SIMLAM com tela branca ao abrir processo" })]);
    assert.ok(primeiro && "solucao" in primeiro, "o resultado não traz a solução");
  },
);

test(
  "conhecimento aprovado a partir de chamado resolvido e validado é usado pelo atendimento",
  { todo: "REQUISITO AUSENTE (Sprint 27): chamados resolvidos não alimentam a base; não há curadoria" },
  async () => {
    const autor = { id: null, nome: "Equipe fictícia" };
    const c = await criarChamado({ assunto: "SIMLAM: botão Assinar não responde (fictício)", descricao: "Botão Assinar não responde no SIMLAM.", setor: "CSTI", prioridade: "media", origem: "manual", classificadoPor: "usuario", interno: true, servicoId: "simlam" });
    await atualizarChamado(c.id, { status: "resolvido", solucao: "Solução fictícia: liberar pop-ups do navegador para o SIMLAM." }, autor);
    const r = await conversar(servidor, "No SIMLAM o botão Assinar não responde");
    assert.match(JSON.stringify(r), /liberar pop-ups/, "a solução do chamado resolvido não foi usada");
  },
);
