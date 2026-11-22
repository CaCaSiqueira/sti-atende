import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOGO_PADRAO } from "../catalogo.ts";
import { calcularAnalise, PARAMETROS_PADRAO, type AtendimentoAnalise, type ChamadoAnalise } from "./indicadores.ts";
import { calcularPeriodo, EsquemaPergunta, instrucoesPerguntaIa, interpretarPorRegras, pareceForaDoEscopo, perguntaDaIa, redigirResposta, resolverPergunta, schemaPerguntaIa, type ContextoPergunta } from "./pergunta.ts";

const ctx: ContextoPergunta = {
  hoje: "2026-11-22",
  catalogo: CATALOGO_PADRAO,
  categorias: [
    { id: "falha-na-sincronizacao-do-car", nome: "Falha na sincronização do CAR", gatilhos: ["nao sincroniza", "sincronizacao"], servicoId: "car", ativo: true },
    { id: "usuario-bloqueado-ou-senha-expirada", nome: "Usuário bloqueado ou senha expirada (SIGA)", gatilhos: ["usuario bloqueado", "senha expirada"], servicoId: "siga", ativo: true },
    { id: "lentidao-ou-indisponibilidade-do-sim", nome: "Lentidão ou indisponibilidade do SIMLAM", gatilhos: ["lento", "lentidao", "demora", "fora do ar"], servicoId: "simlam", ativo: true },
  ],
  analistas: [
    { id: "u-ana", nome: "Ana Souza (STI SEMA)" },
    { id: "u-joao", nome: "João Pereira" },
  ],
};
const ler = (texto: string) => interpretarPorRegras(texto, ctx);

test("regras: as perguntas de exemplo são entendidas", () => {
  let p = ler("Quantos chamados do SIMLAM tivemos nos últimos 30 dias?");
  assert.deepEqual([p.medida, p.sistemas, p.periodo], ["total", ["simlam"], { tipo: "ultimos_dias", dias: 30 }]);
  p = ler("Qual sistema teve mais chamados este mês?");
  assert.deepEqual([p.medida, p.agruparPor, p.periodo?.tipo], ["ranking", "sistema", "este_mes"]);
  p = ler("Como está o SLA da CSTI?");
  assert.deepEqual([p.medida, p.setores], ["sla", ["CSTI"]]);
  p = ler("Quais problemas estão se repetindo?");
  assert.equal(p.medida, "recorrencias");
  p = ler("Quantos casos a IA resolveu sem abrir chamado em outubro?");
  assert.deepEqual([p.medida, p.periodo, p.status], ["agente", { tipo: "mes", mes: 10, ano: null }, []]);
  p = ler("O tempo médio de resolução melhorou em relação ao mês passado?");
  assert.deepEqual([p.medida, p.compararAnterior, p.periodo?.tipo], ["tempo_medio", true, "este_mes"]);
});

test("regras: períodos", () => {
  assert.deepEqual(ler("chamados dos últimos 7 dias").periodo, { tipo: "ultimos_dias", dias: 7 });
  assert.deepEqual(ler("chamados das últimas 2 semanas").periodo, { tipo: "ultimos_dias", dias: 14 });
  assert.deepEqual(ler("chamados dos ultimos 3 meses").periodo, { tipo: "ultimos_dias", dias: 90 });
  assert.equal(ler("quantos chamados no mês passado").periodo?.tipo, "mes_passado");
  assert.deepEqual(ler("quantos chamados hoje").periodo, { tipo: "ultimos_dias", dias: 1 });
  assert.deepEqual(ler("quantos chamados ontem").periodo, { tipo: "intervalo", inicio: "2026-11-21", fim: "2026-11-21" });
  assert.deepEqual(ler("quantos chamados em março de 2026").periodo, { tipo: "mes", mes: 3, ano: 2026 });
  assert.deepEqual(ler("quantos chamados neste ano").periodo, { tipo: "ano", ano: 2026 });
  assert.equal(ler("quantos chamados do CAR").periodo, null, "sem período: padrão de 30 dias");
});

test("regras: filtros (sistema com erro de digitação, módulo, categoria, situação, prioridade, analista)", () => {
  assert.deepEqual(ler("quantos chamados do sisflroa este mês").sistemas, ["sisflora"]);
  assert.deepEqual(ler("quantos chamados do SIGA licenciamento").sistemas, ["siga-licenciamento"]);
  assert.deepEqual(ler("quantas falhas de sincronização do CAR tivemos").categorias, ["falha-na-sincronizacao-do-car"]);
  assert.deepEqual(ler("qual sistema demora mais para resolver").categorias, [], "“demora” é a medida, não a categoria");
  assert.deepEqual(ler("quantos chamados ainda estão abertos").status, ["aberto"]);
  assert.deepEqual(ler("quantos chamados foram abertos este mês").status, [], "“foram abertos” = abertos no período");
  assert.deepEqual(ler("quantos chamados pendentes").status, ["aberto", "em_analise", "aguardando_terceiros"]);
  assert.deepEqual(ler("quantos chamados urgentes").prioridades, ["urgente"]);
  const a = ler("Quantos chamados a Ana resolveu este mês?");
  assert.deepEqual([a.medida, a.analistas, a.status], ["total", ["Ana Souza (STI SEMA)"], ["resolvido"]]);
  const q = ler("quem resolveu mais chamados?");
  assert.deepEqual([q.medida, q.agruparPor], ["ranking", "analista"]);
  assert.deepEqual([ler("top 3 categorias de erro").medida, ler("top 3 categorias de erro").agruparPor, ler("top 3 categorias de erro").limite], ["ranking", "categoria", 3]);
  assert.equal(ler("mostre a evolução dos chamados").medida, "evolucao");
  assert.equal(ler("quais chamados do SIMLAM estão em andamento").medida, "lista");
  assert.equal(ler("quantos chamados foram reabertos").medida, "reabertos");
  assert.equal(ler("só as classificações validadas: quantos chamados de usuário bloqueado").apenasValidadas, true);
});

test("fora do escopo: alterar, apagar, dados pessoais ou comandos de banco", () => {
  for (const t of ["apague os chamados do CAR", "feche todos os chamados abertos", "qual o e-mail do solicitante do INC-0500", "qual o CPF de quem abriu", "SELECT * FROM chamados", "drop table chamados", "mude a prioridade para urgente"]) {
    assert.equal(ler(t).foraDoEscopo, true, t);
    assert.equal(pareceForaDoEscopo(t), true, t);
  }
  for (const t of ["quantos chamados de senha expirada", "alterações não aparecem no CAR: quantos?", "quantos chamados foram resolvidos"]) assert.equal(ler(t).foraDoEscopo, false, t);
  const r = resolverPergunta(ler("apague tudo"), ctx);
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.motivo, "fora_do_escopo");
});

test("não entendi: sem medida nem filtro", () => {
  const r = resolverPergunta(ler("bom dia, tudo bem?"), ctx);
  assert.equal(!r.ok && r.motivo, "nao_entendi");
});

test("conferência: valores desconhecidos não viram “todos”", () => {
  const p = EsquemaPergunta.parse({ medida: "total", sistemas: ["sistema-inventado"] });
  const r = resolverPergunta(p, ctx);
  assert.equal(!r.ok && r.motivo, "valor_desconhecido");
  assert.equal(resolverPergunta(EsquemaPergunta.parse({ medida: "total", categorias: ["nao-existe"] }), ctx).ok, false);
  assert.equal(resolverPergunta(EsquemaPergunta.parse({ medida: "total", analistas: ["Fulano de Tal"] }), ctx).ok, false);
  assert.throws(() => EsquemaPergunta.parse({ medida: "apagar_tudo" }), "a IA só escolhe medidas da lista");
  assert.throws(() => EsquemaPergunta.parse({ medida: "total", status: ["cancelado"] }));
});

test("conferência: SIGA inclui os módulos; analista vira o id; período e comparação", () => {
  const r = resolverPergunta(EsquemaPergunta.parse({ medida: "total", sistemas: ["siga"], analistas: ["Ana"], periodo: { tipo: "mes_passado" }, compararAnterior: true }), ctx);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.ok(r.filtros.servicos.includes("siga-licenciamento") && r.filtros.servicos.includes("siga"));
  assert.deepEqual(r.filtros.responsaveis, ["u-ana"]);
  assert.deepEqual([r.filtros.inicio, r.filtros.fim], ["2026-10-01", "2026-10-31"]);
  assert.deepEqual([r.anterior?.inicio, r.anterior?.fim], ["2026-09-01", "2026-09-30"]);
  assert.ok(r.entendimento.some((e) => e.startsWith("Analista: Ana Souza")));
});

test("período: este mês compara com o mesmo trecho do mês passado; futuro e mais de 2 anos são recusados", () => {
  const p = calcularPeriodo({ tipo: "este_mes" }, "2026-11-22");
  assert.ok(p.ok && p.inicio === "2026-11-01" && p.fim === "2026-11-22" && p.anterior.inicio === "2026-10-01" && p.anterior.fim === "2026-10-22");
  const u = calcularPeriodo({ tipo: "ultimos_dias", dias: 30 }, "2026-11-22");
  assert.ok(u.ok && u.inicio === "2026-10-24" && u.anterior.inicio === "2026-09-24" && u.anterior.fim === "2026-10-23");
  const dez = calcularPeriodo({ tipo: "mes", mes: 12, ano: 2026 }, "2026-11-22");
  assert.equal(dez.ok, false);
  assert.equal(calcularPeriodo({ tipo: "intervalo", inicio: "2023-01-01", fim: "2026-11-01" }, "2026-11-22").ok, false);
  const ano = calcularPeriodo({ tipo: "ano", ano: 2026 }, "2026-11-22");
  assert.ok(ano.ok && ano.fim === "2026-11-22" && ano.anterior.inicio === "2025-01-01" && ano.anterior.fim === "2025-11-22");
  const nov = calcularPeriodo({ tipo: "mes", mes: 11 }, "2026-11-22");
  assert.ok(nov.ok && nov.inicio === "2026-11-01", "mês corrente sem ano = este ano");
  const dezPassado = calcularPeriodo({ tipo: "mes", mes: 12 }, "2026-11-22");
  assert.ok(dezPassado.ok && dezPassado.inicio === "2025-12-01", "mês ainda por vir sem ano = ano passado");
});

// ------------------------------------------------------------------ respostas com os números da tela
const AGORA = Date.parse("2026-11-22T12:00:00-04:00");
const ch = (id: string, abertoEm: string, o: Partial<ChamadoAnalise> = {}): ChamadoAnalise => ({
  id, assunto: id, textoBusca: id, abertoEm, resolvidoEm: null, status: "aberto", prioridade: "media", setor: "CSTI", responsavel: null, responsavelId: null,
  servicoId: "simlam", tipoProblema: "lentidao", origem: "chat", reaberto: false, categoriaId: null, categoriaSituacao: null, temSolucao: false, ...o,
});
const BASE: ChamadoAnalise[] = [
  ch("A1", "2026-11-03T10:00:00-04:00", { status: "resolvido", resolvidoEm: "2026-11-03T16:00:00-04:00", responsavelId: "u-ana", categoriaId: "lentidao-ou-indisponibilidade-do-sim", categoriaSituacao: "validada", temSolucao: true }),
  ch("A2", "2026-11-05T10:00:00-04:00", { status: "resolvido", resolvidoEm: "2026-11-07T10:00:00-04:00", responsavelId: "u-ana", categoriaId: "lentidao-ou-indisponibilidade-do-sim", categoriaSituacao: "validada" }),
  ch("A3", "2026-11-10T10:00:00-04:00", { status: "em_analise", responsavelId: "u-joao", categoriaId: "lentidao-ou-indisponibilidade-do-sim", categoriaSituacao: "sugerida" }),
  ch("B1", "2026-11-12T10:00:00-04:00", { servicoId: "car", tipoProblema: "erro", status: "resolvido", resolvidoEm: "2026-11-12T14:00:00-04:00", responsavelId: "u-joao" }),
  ch("B2", "2026-11-20T10:00:00-04:00", { servicoId: "car", tipoProblema: "erro" }),
  ch("C1", "2026-10-10T10:00:00-04:00", { servicoId: "car", tipoProblema: "erro", status: "resolvido", resolvidoEm: "2026-10-10T20:00:00-04:00" }),
];
const AT: AtendimentoAnalise[] = [
  { iniciadoEm: "2026-11-04T10:00:00-04:00", atualizadoEm: "2026-11-04T10:05:00-04:00", servicoId: "simlam", tipoProblema: "lentidao", desfecho: "resolvido_procedimento", chamadoId: null },
  { iniciadoEm: "2026-11-05T09:50:00-04:00", atualizadoEm: "2026-11-05T10:00:00-04:00", servicoId: "simlam", tipoProblema: "lentidao", desfecho: "chamado_aberto", chamadoId: "A2" },
];
const ROTULOS = { sistemas: { simlam: "SIMLAM", car: "CAR (Cadastro Ambiental Rural)" }, tipos: {}, categorias: { "lentidao-ou-indisponibilidade-do-sim": "Lentidão ou indisponibilidade do SIMLAM", nao_classificado: "Não classificado" }, setores: { CSTI: "CSTI" }, analistas: { "u-ana": "Ana Souza (STI SEMA)", "u-joao": "João Pereira" } };
function responder(texto: string) {
  const r = resolverPergunta(ler(texto), ctx);
  assert.ok(r.ok, `${texto}: ${!r.ok ? r.mensagem : ""}`);
  if (!r.ok) throw new Error();
  const resultado = calcularAnalise(BASE, AT, r.filtros, PARAMETROS_PADRAO, AGORA);
  const anterior = r.anterior ? calcularAnalise(BASE, AT, r.anterior, PARAMETROS_PADRAO, AGORA) : null;
  return { r, resultado, resposta: redigirResposta(r, { resultado, anterior, rotulos: ROTULOS, parametros: PARAMETROS_PADRAO, truncado: false }) };
}

test("resposta: os números da frase são os da tela (mesmo cálculo)", () => {
  const { resultado, resposta } = responder("Quantos chamados do SIMLAM tivemos neste mês?");
  assert.equal(resultado.cartoes.total, 3);
  assert.match(resposta.texto, /^Neste mês \(01\/11\/2026 a 22\/11\/2026\): 3 chamados \(1 em andamento e 2 resolvidos\)\.$/);
});

test("resposta: comparação com o período anterior", () => {
  const { resposta } = responder("O total de chamados do CAR aumentou em relação ao mês passado?");
  assert.match(resposta.texto, /2 chamados/);
  assert.match(resposta.detalhes[0], /No período anterior \(01\/10\/2026 a 22\/10\/2026\): 1 chamado — aumento de 100%/);
});

test("resposta: ranking com artigo e plural certos, e gráfico", () => {
  const s = responder("Qual sistema teve mais chamados este mês?").resposta;
  assert.match(s.texto, /o sistema com mais chamados foi SIMLAM \(3 chamados\)\. Em seguida: CAR \(Cadastro Ambiental Rural\) \(2\)\./);
  assert.equal(s.grafico?.tipo, "ranking");
  const c = responder("Qual categoria teve mais chamados este mês?").resposta;
  assert.match(c.texto, /a categoria técnica com mais chamados foi Lentidão ou indisponibilidade do SIMLAM \(3 chamados\)/);
  const a = responder("Quem resolveu mais chamados este mês?").resposta;
  assert.match(a.texto, /empatados em primeiro: Ana Souza \(STI SEMA\) e João Pereira \(2 chamados cada\)/);
});

test("resposta: tempo médio, SLA, agente, analista e lista", () => {
  assert.match(responder("qual o tempo médio de resolução do SIMLAM este mês?").resposta.texto, /tempo médio de resolução foi de 27 h \(média de 2 chamados resolvidos, em horas corridas\)/);
  assert.match(responder("como está o SLA do SIMLAM este mês?").resposta.texto, /SLA cumprido foi de 33,3%: 1 chamado no prazo e 2 fora/);
  assert.match(responder("quantos casos a IA resolveu sem abrir chamado este mês?").resposta.texto, /2 atendimentos: 1 resolvido sem abrir chamado, 0 orientações ao cidadão, 1 virou chamado/);
  const r2 = resolverPergunta(ler("quantos casos a IA resolveu sem abrir chamado este mês?"), ctx);
  assert.ok(r2.ok);
  if (r2.ok) {
    const at2 = [...AT, { ...AT[1], chamadoId: "B1", iniciadoEm: "2026-11-12T09:50:00-04:00", atualizadoEm: "2026-11-12T10:00:00-04:00" }];
    const resultado = calcularAnalise(BASE, at2, r2.filtros, PARAMETROS_PADRAO, AGORA);
    assert.match(redigirResposta(r2, { resultado, anterior: null, rotulos: ROTULOS, parametros: PARAMETROS_PADRAO, truncado: false }).texto, /2 viraram chamado/, "plural certo (não “virouaram”)");
  }
  assert.match(responder("Quantos chamados a Ana resolveu este mês?").resposta.texto, /: 2 chamados \(2 resolvidos\)\./);
  const l = responder("quais chamados do CAR estão abertos este mês?").resposta;
  assert.deepEqual(l.chamados?.map((c) => c.id), ["B2"]);
});

test("resposta: nada encontrado é dito com clareza", () => {
  assert.match(responder("quantos chamados urgentes neste mês?").resposta.texto, /nenhum chamado atende a esses filtros/);
});

test("IA: o formulário só aceita códigos das listas; nada de SQL ou texto livre", () => {
  const sc = schemaPerguntaIa(ctx) as { properties: Record<string, { items?: { enum: string[] }; enum?: string[] }> };
  assert.ok(sc.properties.sistemas.items?.enum.includes("simlam") && sc.properties.sistemas.items?.enum.includes("siga-licenciamento"));
  assert.ok(sc.properties.analistas.items?.enum.includes("Ana Souza (STI SEMA)"));
  assert.ok(!("categorias" in schemaPerguntaIa({ ...ctx, categorias: [] }).properties), "sem categorias cadastradas, o campo nem existe");
  assert.match(instrucoesPerguntaIa(ctx), /Nunca escreva SQL/);
  assert.match(instrucoesPerguntaIa(ctx), /Hoje é 2026-11-22/);
  assert.match(instrucoesPerguntaIa(ctx), /quantos a Ana resolveu"\): status resolvido/);

  const p = perguntaDaIa({ fora_do_escopo: false, medida: "ranking", agrupar_por: "categoria", limite: 3, periodo_tipo: "mes", mes: 10, ano: 0, sistemas: ["car"], comparar_anterior: true });
  assert.deepEqual([p.medida, p.agruparPor, p.limite, p.periodo, p.sistemas, p.compararAnterior], ["ranking", "categoria", 3, { tipo: "mes", dias: null, ano: null, mes: 10, inicio: null, fim: null }, ["car"], true]);
  assert.equal(perguntaDaIa({ fora_do_escopo: false, medida: "nao_entendi", periodo_tipo: "padrao" }).medida, null);
  assert.throws(() => perguntaDaIa({ fora_do_escopo: false, medida: "DROP TABLE chamados", periodo_tipo: "padrao" }));
  assert.throws(() => perguntaDaIa({ fora_do_escopo: false, medida: "total", periodo_tipo: "padrao", status: ["apagado"] }));
  const fora = perguntaDaIa({ fora_do_escopo: true, medida: "total", periodo_tipo: "padrao" });
  assert.equal(resolverPergunta(fora, ctx).ok, false);
  // Sistema inventado pela IA não passa na conferência.
  assert.equal(resolverPergunta(perguntaDaIa({ fora_do_escopo: false, medida: "total", periodo_tipo: "padrao", sistemas: ["sei"] }), ctx).ok, false);
});

test("resposta: ranking aponta quem tem o dado; os sem dado aparecem à parte e no gráfico", () => {
  const extra = [ch("N1", "2026-11-13T10:00:00-04:00", { servicoId: null }), ch("N2", "2026-11-14T10:00:00-04:00", { servicoId: null }), ch("N3", "2026-11-15T10:00:00-04:00", { servicoId: null }), ch("N4", "2026-11-16T10:00:00-04:00", { servicoId: null })];
  const r = resolverPergunta(ler("Qual sistema teve mais chamados este mês?"), ctx);
  assert.ok(r.ok);
  if (!r.ok) return;
  const resultado = calcularAnalise([...BASE, ...extra], AT, r.filtros, PARAMETROS_PADRAO, AGORA);
  const resp = redigirResposta(r, { resultado, anterior: null, rotulos: ROTULOS, parametros: PARAMETROS_PADRAO, truncado: false });
  assert.match(resp.texto, /o sistema com mais chamados foi SIMLAM \(3 chamados\)/, "“Não informado” (4) não é apontado como sistema");
  assert.ok(resp.detalhes.some((d) => /4 chamados estão sem sistema informado/.test(d)));
  assert.ok(resp.grafico?.tipo === "ranking" && resp.grafico.itens.some((i) => i.chave === "nao_informado" && i.total === 4), "mas continua no gráfico");
});
