import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularEfetividade, desfechoDasSugestoes, type ClassificacaoAnalise, type ConsultaAnalise } from "./agente.ts";
import { PARAMETROS_PADRAO, type AtendimentoAnalise, type Filtros } from "./indicadores.ts";

const AGORA = Date.parse("2026-11-22T12:00:00-04:00");
const F: Filtros = { inicio: "2026-11-01", fim: "2026-11-22", servicos: [], tipos: [], status: [], prioridades: [], setores: [], responsaveis: [], origens: [], texto: "", categorias: [], apenasValidadas: false };
const at = (iniciadoEm: string, desfecho: AtendimentoAnalise["desfecho"], o: Partial<AtendimentoAnalise> = {}): AtendimentoAnalise => ({
  iniciadoEm, atualizadoEm: iniciadoEm, servicoId: "simlam", tipoProblema: "lentidao", desfecho, chamadoId: null, fonte: "ia", perguntas: 2, procedimentoId: null, ...o,
});
const P1 = "proc-simlam";
const P2 = "proc-siga";
const ATS: AtendimentoAnalise[] = [
  at("2026-11-02T10:00:00-04:00", "resolvido_procedimento", { procedimentoId: P1, perguntas: 1 }),
  at("2026-11-03T10:00:00-04:00", "resolvido_procedimento", { procedimentoId: P1, perguntas: 3 }),
  at("2026-11-04T10:00:00-04:00", "chamado_aberto", { procedimentoId: P1, chamadoId: "A1", perguntas: 2 }),
  at("2026-11-05T10:00:00-04:00", "chamado_aberto", { servicoId: "car", tipoProblema: "erro", chamadoId: "A2", fonte: "regras", perguntas: 4 }),
  at("2026-11-06T10:00:00-04:00", "orientado", { servicoId: "equipamento", tipoProblema: "equipamento", perguntas: 1 }),
  at("2026-11-07T10:00:00-04:00", "cancelado", { procedimentoId: P2, servicoId: "siga-licenciamento", tipoProblema: "acesso", perguntas: 2 }),
  at("2026-11-10T10:00:00-04:00", "em_andamento", { perguntas: 1 }), // parado há 12 dias: abandonado
  at("2026-11-22T11:30:00-04:00", "em_andamento", { perguntas: 1 }), // há meia hora: em andamento
  at("2026-10-20T10:00:00-04:00", "resolvido_procedimento", { procedimentoId: P1 }), // fora do período
];
const PROCS = [
  { id: P1, titulo: "SIMLAM lento", ativo: true },
  { id: P2, titulo: "Usuário bloqueado", ativo: false },
];
const cls = (chamadoId: string, acao: ClassificacaoAnalise["acao"], origem: ClassificacaoAnalise["origem"], categoriaId: string | null, criadoEm: string): ClassificacaoAnalise => ({ chamadoId, acao, origem, categoriaId, criadoEm });
const CLS: ClassificacaoAnalise[] = [
  cls("A1", "sugerida", "regras", "lentidao", "2026-11-04T10:00:03Z"),
  cls("A1", "validada", "pessoa", "lentidao", "2026-11-04T12:00:00Z"), // confirmada
  cls("A2", "sugerida", "regras", "sincronizacao", "2026-11-05T10:00:03Z"),
  cls("A2", "corrigida", "pessoa", "retificacao", "2026-11-05T12:00:00Z"), // corrigida
  cls("A3", "sugerida", "regras", "lentidao", "2026-11-06T10:00:03Z"),
  cls("A3", "removida", "pessoa", null, "2026-11-06T12:00:00Z"), // retirada
  cls("A4", "sugerida", "regras", "lentidao", "2026-11-07T10:00:03Z"), // aguardando
  cls("A5", "validada", "pessoa", "lentidao", "2026-11-08T10:00:00Z"), // sem sugestão: não conta
  cls("Z9", "sugerida", "regras", "lentidao", "2026-11-08T10:00:03Z"), // fora dos chamados filtrados
];
const CONS: ConsultaAnalise[] = [
  { origem: "ia", resultado: "respondida", reservaIa: null, criadoEm: "2026-11-10T10:00:00Z" },
  { origem: "ia", resultado: "respondida", reservaIa: null, criadoEm: "2026-11-11T10:00:00Z" },
  { origem: "regras", resultado: "respondida", reservaIa: "http_503", criadoEm: "2026-11-12T10:00:00Z" },
  { origem: "regras", resultado: "fora_do_escopo", reservaIa: "recusada_antes_da_ia", criadoEm: "2026-11-12T11:00:00Z" },
  { origem: "regras", resultado: "nao_entendida", reservaIa: "http_503", criadoEm: "2026-11-13T10:00:00Z" },
  { origem: "ia", resultado: "respondida", reservaIa: null, criadoEm: "2026-10-01T10:00:00Z" }, // fora do período
];
const calc = (f: Partial<Filtros> = {}) =>
  calcularEfetividade({ atendimentos: ATS, chamadosFiltrados: new Set(["A1", "A2", "A3", "A4", "A5"]), classificacoes: CLS, consultas: CONS, procedimentos: PROCS }, { ...F, ...f }, PARAMETROS_PADRAO, AGORA);

test("desfechos: um por atendimento, abandonado pelo parâmetro, percentuais somam 100%", () => {
  const e = calc();
  assert.equal(e.atendimentos, 8, "o de outubro fica fora do período");
  const mapa = Object.fromEntries(e.desfechos.map((d) => [d.chave, d.total]));
  assert.deepEqual(mapa, { resolvido_procedimento: 2, orientado: 1, chamado_aberto: 2, cancelado: 1, abandonado: 1, em_andamento: 1 });
  assert.equal(Math.round(e.desfechos.reduce((s, d) => s + (d.percentual ?? 0), 0)), 100);
  assert.deepEqual(e.semChamado, { total: 3, percentual: 37.5 }, "resolvidos (2) + orientados (1) de 8");
});

test("perguntas por atendimento e IA x regras", () => {
  const e = calc();
  assert.equal(e.mediaPerguntas, 2.2, "(1+3+2+4+1+2)/6, sem o abandonado e o em andamento");
  assert.deepEqual(e.interpretacao, { ia: 7, regras: 1, percentualIa: 87.5 });
});

test("procedimentos: resolveu, não resolveu (virou chamado) e sem resposta; taxa sobre quem respondeu", () => {
  const e = calc();
  assert.deepEqual(e.procedimentos, [
    { id: P1, titulo: "SIMLAM lento", ativo: true, oferecido: 3, resolveu: 2, naoResolveu: 1, semResposta: 0, taxa: 66.7 },
    { id: P2, titulo: "Usuário bloqueado", ativo: false, oferecido: 1, resolveu: 0, naoResolveu: 0, semResposta: 1, taxa: null },
  ]);
});

test("sugestão de categoria: confirmada, corrigida, retirada ou aguardando; acerto só sobre as decididas", () => {
  assert.deepEqual(calc().sugestoes, { sugeridas: 4, confirmadas: 1, corrigidas: 1, retiradas: 1, aguardando: 1, acerto: 33.3 });
  assert.equal(desfechoDasSugestoes(CLS, new Set()).sugeridas, 0);
});

test("perguntas da Inteligência no período, com os motivos de a IA não ter sido usada", () => {
  assert.deepEqual(calc().perguntas, {
    total: 5, ia: 2, regras: 3, respondidas: 3, naoEntendidas: 1, recusadas: 1,
    reservas: [{ motivo: "http_503", total: 2 }, { motivo: "recusada_antes_da_ia", total: 1 }],
  });
});

test("filtros de sistema e tipo valem para os atendimentos", () => {
  const e = calc({ servicos: ["simlam"] });
  assert.equal(e.atendimentos, 5);
  assert.equal(calc({ tipos: ["acesso"] }).atendimentos, 1);
  assert.equal(calc({ servicos: ["nao-existe"] }).atendimentos, 0);
  assert.equal(calc({ servicos: ["nao-existe"] }).semChamado.percentual, null, "sem atendimentos, sem taxa (não 0%)");
});
