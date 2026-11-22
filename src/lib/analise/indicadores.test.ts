import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PARAMETROS_PADRAO,
  calcularAnalise,
  casaTexto,
  chaveDoPeriodo,
  granularidadePara,
  intervaloDoPeriodo,
  montarTabela,
  reabertos,
  situacaoSla,
  type AtendimentoAnalise,
  type ChamadoAnalise,
  type Filtros,
} from "./indicadores.ts";

/**
 * Base de teste conhecida: os valores esperados abaixo foram contados à mão (consultas de referência).
 * Período de novembro de 2026, "agora" = 30/11 12h em Cuiabá.
 */
const AGORA = Date.parse("2026-11-30T12:00:00-04:00");
const mt = (s: string) => new Date(Date.parse(`${s}-04:00`)).toISOString();
const c = (id: string, abertoEm: string, x: Partial<ChamadoAnalise>): ChamadoAnalise => ({
  id,
  assunto: `Assunto ${id}`,
  textoBusca: "",
  abertoEm: mt(abertoEm),
  resolvidoEm: null,
  status: "aberto",
  prioridade: "media",
  setor: "CSTI",
  responsavel: null,
  responsavelId: null,
  servicoId: "car",
  tipoProblema: "erro",
  origem: "chat",
  reaberto: false,
  categoriaId: null,
  categoriaSituacao: null,
  temSolucao: false,
  ...x,
});

const BASE: ChamadoAnalise[] = [
  c("INC-1", "2026-11-02T10:00:00", { status: "resolvido", resolvidoEm: mt("2026-11-02T20:00:00"), responsavel: "Ana", responsavelId: "a", textoBusca: "Meu CAR não sincroniza" }),
  c("INC-2", "2026-11-05T09:00:00", { status: "resolvido", resolvidoEm: mt("2026-11-07T09:00:00"), responsavel: "Ana", responsavelId: "a", reaberto: true, textoBusca: "Fiz alterações no CAR e não aparecem" }),
  c("INC-3", "2026-11-10T08:00:00", { textoBusca: "O cadastro continua com dados antigos" }),
  c("INC-4", "2026-11-29T20:00:00", { status: "em_analise", prioridade: "alta", tipoProblema: "acesso", responsavel: "Bruno", responsavelId: "b" }),
  c("INC-5", "2026-11-30T10:00:00", { status: "aguardando_terceiros", prioridade: "urgente", servicoId: "sisflora", tipoProblema: "indisponivel" }),
  c("INC-6", "2026-11-15T09:00:00", { prioridade: "baixa", servicoId: null, tipoProblema: null, setor: "TRIAGEM", origem: "manual" }),
  c("INC-7", "2026-11-20T10:00:00", { status: "resolvido", resolvidoEm: mt("2026-11-20T14:00:00"), servicoId: "equipamento", tipoProblema: "equipamento", setor: "GATI", origem: "manual", responsavel: "Caio", responsavelId: "c" }),
  c("INC-8", "2026-11-30T00:30:00", { servicoId: "siga-licenciamento", tipoProblema: "acesso" }),
  c("INC-9", "2026-10-31T23:59:00", {}), // fora: um minuto antes do início
  c("INC-10", "2026-11-01T00:00:00", {}), // dentro: primeiro instante do período
  c("INC-11", "2026-12-01T00:00:00", {}), // fora: primeiro instante depois do fim
];

const FILTROS: Filtros = { inicio: "2026-11-01", fim: "2026-11-30", servicos: [], tipos: [], status: [], prioridades: [], setores: [], responsaveis: [], origens: [], texto: "", categorias: [], apenasValidadas: false };
const a = (iniciadoEm: string, desfecho: AtendimentoAnalise["desfecho"], servicoId: string | null, atualizadoEm = iniciadoEm): AtendimentoAnalise => ({
  iniciadoEm: mt(iniciadoEm),
  atualizadoEm: mt(atualizadoEm),
  servicoId,
  tipoProblema: null,
  desfecho,
  chamadoId: desfecho === "chamado_aberto" ? "INC-1" : null,
});
const ATENDIMENTOS: AtendimentoAnalise[] = [
  a("2026-11-03T10:00:00", "resolvido_procedimento", "car"),
  a("2026-11-04T10:00:00", "orientado", "equipamento"),
  a("2026-11-02T09:00:00", "chamado_aberto", "car"),
  a("2026-11-25T10:00:00", "em_andamento", "siga", "2026-11-25T10:05:00"), // parado há 5 dias: abandonado
  a("2026-11-30T11:00:00", "em_andamento", "car", "2026-11-30T11:30:00"), // ainda em andamento
  a("2026-10-20T10:00:00", "cancelado", "car"), // fora do período
];

const r = () => calcularAnalise(BASE, ATENDIMENTOS, FILTROS, PARAMETROS_PADRAO, AGORA);

test("período: início e fim incluídos, no horário de Cuiabá", () => {
  const { de, ate } = intervaloDoPeriodo("2026-11-01", "2026-11-30");
  assert.equal(new Date(de).toISOString(), "2026-11-01T04:00:00.000Z");
  assert.equal(new Date(ate).toISOString(), "2026-12-01T04:00:00.000Z");
  const ids = r().filtrados.map((x) => x.id).sort();
  assert.deepEqual(ids, ["INC-1", "INC-10", "INC-2", "INC-3", "INC-4", "INC-5", "INC-6", "INC-7", "INC-8"]);
});

test("cartões batem com a contagem de referência", () => {
  const k = r().cartoes;
  assert.equal(k.total, 9);
  assert.equal(k.abertos, 4);
  assert.deepEqual(k.emAndamento, { total: 2, emAnalise: 1, aguardandoTerceiros: 1 });
  assert.equal(k.resolvidos, 3);
  assert.equal(k.reabertos, 1);
  assert.equal(k.tempoMedioResolucaoHoras, 20.7, "(10 + 48 + 4) / 3");
  assert.deepEqual(k.sla, { cumpridos: 2, violados: 5, emPrazo: 2, percentual: 28.6 });
  assert.equal(k.recorrentes, 1, "CAR + erro: 4 chamados em 30 dias");
});

test("chamados por sistema e ranking de erros: decrescente, com 'não informado' contado", () => {
  const g = r().graficos;
  assert.deepEqual(g.porSistema, [
    { chave: "car", total: 5 },
    { chave: "equipamento", total: 1 },
    { chave: "nao_informado", total: 1 },
    { chave: "siga-licenciamento", total: 1 },
    { chave: "sisflora", total: 1 },
  ]);
  assert.deepEqual(g.porTipo, [
    { chave: "erro", total: 4 },
    { chave: "acesso", total: 2 },
    { chave: "equipamento", total: 1 },
    { chave: "indisponivel", total: 1 },
    { chave: "nao_informado", total: 1 },
  ]);
});

test("consistência: cartões, gráficos e tabela somam o mesmo total", () => {
  const x = r();
  const soma = (l: { total: number }[]) => l.reduce((s, i) => s + i.total, 0);
  assert.equal(soma(x.graficos.porSistema), x.cartoes.total);
  assert.equal(soma(x.graficos.porTipo), x.cartoes.total);
  assert.equal(soma(x.graficos.evolucao.pontos), x.cartoes.total);
  assert.equal(soma(x.graficos.porEquipe), x.cartoes.total);
  assert.equal(Object.values(x.graficos.porSituacao).reduce((s, n) => s + n, 0), x.cartoes.total);
  assert.equal(x.cartoes.abertos + x.cartoes.emAndamento.total + x.cartoes.resolvidos, x.cartoes.total);
  assert.equal(montarTabela(x.filtrados, { coluna: "abertoEm", direcao: "desc" }, 1, 20).total, x.cartoes.total);
});

test("desempenho por equipe: volume, tempo médio e SLA", () => {
  assert.deepEqual(r().graficos.porEquipe, [
    { setor: "CSTI", total: 7, resolvidos: 2, tempoMedioResolucaoHoras: 29, slaPercentual: 20 },
    { setor: "GATI", total: 1, resolvidos: 1, tempoMedioResolucaoHoras: 4, slaPercentual: 100 },
    { setor: "TRIAGEM", total: 1, resolvidos: 0, tempoMedioResolucaoHoras: null, slaPercentual: 0 },
  ]);
});

test("evolução: por dia até 31 dias, com os dias zerados, no horário de Cuiabá", () => {
  const e = r().graficos.evolucao;
  assert.equal(e.granularidade, "dia");
  assert.equal(e.pontos.length, 30);
  assert.deepEqual(e.pontos[0], { chave: "2026-11-01", total: 1, resolvidos: 0 });
  assert.deepEqual(e.pontos[1], { chave: "2026-11-02", total: 1, resolvidos: 1 });
  assert.deepEqual(e.pontos.at(-1), { chave: "2026-11-30", total: 2, resolvidos: 0 }, "00h30 de Cuiabá ainda é dia 30");
  assert.equal(granularidadePara("2026-01-01", "2026-03-31"), "semana");
  assert.equal(granularidadePara("2025-01-01", "2026-11-30"), "mes");
  assert.equal(chaveDoPeriodo(mt("2026-11-26T10:00:00"), "semana"), "2026-11-23", "semana começa na segunda");
});

test("filtros combinados, 'não informado' e 'sem responsável'", () => {
  const ids = (f: Partial<Filtros>) => calcularAnalise(BASE, [], { ...FILTROS, ...f }, PARAMETROS_PADRAO, AGORA).filtrados.map((x) => x.id).sort();
  assert.deepEqual(ids({ servicos: ["car"], status: ["aberto"] }), ["INC-10", "INC-3"]);
  assert.deepEqual(ids({ tipos: ["nao_informado"] }), ["INC-6"]);
  assert.deepEqual(ids({ servicos: ["nao_informado", "sisflora"] }), ["INC-5", "INC-6"]);
  assert.deepEqual(ids({ responsaveis: ["sem_responsavel"] }), ["INC-10", "INC-3", "INC-5", "INC-6", "INC-8"]);
  assert.deepEqual(ids({ origens: ["manual"], setores: ["GATI"] }), ["INC-7"]);
  assert.deepEqual(ids({ prioridades: ["urgente", "alta"] }), ["INC-4", "INC-5"]);
  assert.deepEqual(ids({ inicio: "2026-11-30", fim: "2026-11-30" }), ["INC-5", "INC-8"]);
});

test("busca por texto: começo de palavra, sem acento e com erro de digitação", () => {
  assert.equal(casaTexto("Meu CAR não sincroniza", "sincroniz"), true);
  assert.equal(casaTexto("Meu CAR não sincroniza", "sincronisa"), true, "erro de digitação");
  assert.equal(casaTexto("Fiz alterações no CAR", "alteracoes car"), true, "todas as palavras, sem acento");
  assert.equal(casaTexto("Fiz alterações no CAR", "alteracoes siga"), false);
  const ids = calcularAnalise(BASE, [], { ...FILTROS, texto: "não sincroniza" }, PARAMETROS_PADRAO, AGORA).filtrados.map((x) => x.id);
  assert.deepEqual(ids, ["INC-1"]);
});

test("SLA: resolvido no prazo, resolvido fora, aberto fora e aberto dentro", () => {
  const sla = (id: string) => situacaoSla(BASE.find((x) => x.id === id)!, AGORA);
  assert.equal(sla("INC-1"), "cumprido");
  assert.equal(sla("INC-2"), "violado");
  assert.equal(sla("INC-3"), "violado");
  assert.equal(sla("INC-5"), "em_prazo");
});

test("reaberto: só conta se, depois de resolvido, mudou de status", () => {
  const eventos = [
    { chamadoId: "A", status: "resolvido" as const, criadoEm: "2026-11-02T10:00:00Z" },
    { chamadoId: "A", status: "em_analise" as const, criadoEm: "2026-11-03T10:00:00Z" },
    { chamadoId: "A", status: "resolvido" as const, criadoEm: "2026-11-04T10:00:00Z" },
    { chamadoId: "B", status: "em_analise" as const, criadoEm: "2026-11-02T10:00:00Z" },
    { chamadoId: "B", status: "resolvido" as const, criadoEm: "2026-11-03T10:00:00Z" },
  ];
  assert.deepEqual([...reabertos(eventos)], ["A"]);
});

test("recorrência configurável: mínimo e janela de dias", () => {
  const rec = (minimo: number, dias: number) => calcularAnalise(BASE, [], FILTROS, { ...PARAMETROS_PADRAO, recorrenciaMinimo: minimo, recorrenciaDias: dias }, AGORA).graficos.recorrencias;
  assert.deepEqual(rec(3, 30).map((x) => [x.servicoId, x.tipoProblema, x.total]), [["car", "erro", 4]]);
  assert.equal(rec(5, 30).length, 0, "precisa de 5: não há");
  assert.equal(rec(3, 5)[0].maiorJanela, 3, "em 5 dias: 01, 02 e 05/11");
  assert.equal(rec(4, 5).length, 0);
  assert.equal(rec(2, 30).some((x) => x.servicoId === "nao_informado"), false, "sem sistema não forma grupo");
});

test("agente: desfechos separados de chamados, abandono após 24h e filtro por sistema", () => {
  assert.deepEqual(r().cartoes.agente, { atendimentos: 5, resolvidosSemChamado: 1, orientacoes: 1, viraramChamado: 1, cancelados: 0, abandonados: 1, emAndamento: 1 });
  const soCar = calcularAnalise(BASE, ATENDIMENTOS, { ...FILTROS, servicos: ["car"] }, PARAMETROS_PADRAO, AGORA).cartoes.agente;
  assert.equal(soCar.atendimentos, 3);
  assert.equal(soCar.resolvidosSemChamado, 1);
});

test("tabela: ordenação por coluna (desempate pelo número) e paginação", () => {
  const filtrados = r().filtrados;
  const pag = (coluna: Parameters<typeof montarTabela>[1]["coluna"], direcao: "asc" | "desc", pagina: number, tamanho: number) => montarTabela(filtrados, { coluna, direcao }, pagina, tamanho);
  assert.deepEqual(pag("prioridade", "desc", 1, 20).linhas.map((l) => l.id), ["INC-5", "INC-4", "INC-1", "INC-10", "INC-2", "INC-3", "INC-7", "INC-8", "INC-6"]);
  const p2 = pag("prioridade", "desc", 2, 4);
  assert.deepEqual([p2.linhas.map((l) => l.id), p2.pagina, p2.paginas, p2.total], [["INC-2", "INC-3", "INC-7", "INC-8"], 2, 3, 9]);
  assert.deepEqual(pag("prioridade", "desc", 99, 4).linhas.map((l) => l.id), ["INC-6"], "página além do fim vai para a última");
  assert.deepEqual(pag("tempoResolucao", "asc", 1, 3).linhas.map((l) => [l.id, l.tempoResolucaoHoras]), [["INC-7", 4], ["INC-1", 10], ["INC-2", 48]]);
  assert.equal(pag("abertoEm", "desc", 1, 1).linhas[0].id, "INC-5");
});

test("indicadores se atualizam com um chamado novo", () => {
  const antes = r().cartoes;
  const novo = c("INC-12", "2026-11-30T11:00:00", { servicoId: "sisflora", tipoProblema: "indisponivel" });
  const depois = calcularAnalise([...BASE, novo], ATENDIMENTOS, FILTROS, PARAMETROS_PADRAO, AGORA).cartoes;
  assert.equal(depois.total, antes.total + 1);
  assert.equal(depois.abertos, antes.abertos + 1);
  assert.equal(depois.sla.emPrazo, antes.sla.emPrazo + 1);
});

// ---------- Versão 2 (Sprint 19): categorias técnicas ----------

const COM_CATEGORIA: ChamadoAnalise[] = BASE.map((x) =>
  x.id === "INC-1" ? { ...x, categoriaId: "sincronizacao-car", categoriaSituacao: "validada", temSolucao: true }
  : x.id === "INC-2" ? { ...x, categoriaId: "sincronizacao-car", categoriaSituacao: "validada" }
  : x.id === "INC-3" ? { ...x, categoriaId: "sincronizacao-car", categoriaSituacao: "sugerida" }
  : x.id === "INC-8" ? { ...x, categoriaId: "acesso-bloqueado", categoriaSituacao: "sugerida" }
  : x,
);
const r2 = (f: Partial<Filtros> = {}) => calcularAnalise(COM_CATEGORIA, [], { ...FILTROS, ...f }, PARAMETROS_PADRAO, AGORA);

test("por categoria técnica, com 'não classificado' e a contagem de sugeridas × validadas", () => {
  assert.deepEqual(r2().graficos.porCategoria, [
    { chave: "nao_classificado", total: 5 },
    { chave: "sincronizacao-car", total: 3 },
    { chave: "acesso-bloqueado", total: 1 },
  ]);
  assert.deepEqual(r2().graficos.classificacao, { validadas: 2, sugeridas: 2, naoClassificados: 5 });
});

test("'só validadas': a categoria sugerida conta como não classificado (gráfico e filtro)", () => {
  assert.deepEqual(r2({ apenasValidadas: true }).graficos.porCategoria, [
    { chave: "nao_classificado", total: 7 },
    { chave: "sincronizacao-car", total: 2 },
  ]);
  assert.deepEqual(r2({ categorias: ["sincronizacao-car"] }).filtrados.map((x) => x.id).sort(), ["INC-1", "INC-2", "INC-3"]);
  assert.deepEqual(r2({ categorias: ["sincronizacao-car"], apenasValidadas: true }).filtrados.map((x) => x.id).sort(), ["INC-1", "INC-2"]);
  assert.deepEqual(r2({ categorias: ["nao_classificado"] }).cartoes.total, 5);
});

test("recorrência v2: agrupa pela categoria; sem categoria, por sistema + tipo; cada chamado em um grupo só", () => {
  const rec = r2().graficos.recorrencias;
  assert.deepEqual(rec.map((x) => [x.chave, x.total]), [["cat:sincronizacao-car", 3]], "INC-10 (CAR, sem categoria) fica fora: sozinho no grupo tipo:car|erro");
  const g = rec[0];
  assert.deepEqual([g.servicoId, g.setor, g.resolvidos, g.tempoMedioResolucaoHoras, g.comSolucao], ["car", "CSTI", 2, 29, 1]);
  assert.equal(g.serie.length, 30, "uma posição por dia do período");
  assert.equal(g.serie.reduce((s, n) => s + n, 0), 3);
  assert.equal(r2({ apenasValidadas: true }).graficos.recorrencias.length, 0, "só 2 validadas: não chega a 3");
});

test("tabela leva a categoria e ordena por ela", () => {
  const t = montarTabela(r2().filtrados, { coluna: "categoria", direcao: "asc" }, 1, 3);
  assert.deepEqual(t.linhas.map((l) => [l.id, l.categoriaId, l.categoriaSituacao]), [
    ["INC-8", "acesso-bloqueado", "sugerida"],
    ["INC-1", "sincronizacao-car", "validada"],
    ["INC-2", "sincronizacao-car", "validada"],
  ]);
});
