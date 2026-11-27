import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type pg from "pg";
import { calcularEfetividade } from "../../src/lib/analise/agente.ts";
import { PARAMETROS_PADRAO, calcularAnalise, type ChamadoAnalise, type Filtros } from "../../src/lib/analise/indicadores.ts";
import { SEM_BANCO, criarBancoDeTeste, type BancoDeTeste } from "./banco.ts";

/**
 * Indicadores × consultas de referência (SQL escrito à mão) sobre uma base de teste conhecida, num mês isolado
 * (março de 2030) para não misturar com os exemplos das migrações.
 */
let banco: BancoDeTeste;
let c: pg.Client;

const AGORA = Date.parse("2030-04-15T12:00:00-04:00");
const DE = "2030-03-01T00:00:00-04:00";
const ATE = "2030-04-01T00:00:00-04:00";
const FILTROS: Filtros = { inicio: "2030-03-01", fim: "2030-03-31", servicos: [], tipos: [], status: [], prioridades: [], setores: [], responsaveis: [], origens: [], texto: "", categorias: [], apenasValidadas: false };

// [id, aberto_em (Cuiabá), resolvido_em, status, prioridade, setor, servico_id, tipo_problema, origem]
const BASE: [string, string, string | null, string, string, string, string | null, string | null, string][] = [
  ["TST-0001", "2030-03-01T00:00:00", "2030-03-01T08:00:00", "resolvido", "media", "CSTI", "car", "erro", "chat"],
  ["TST-0002", "2030-03-03T10:00:00", "2030-03-05T10:00:00", "resolvido", "media", "CSTI", "car", "erro", "chat"],
  ["TST-0003", "2030-03-04T10:00:00", null, "aberto", "media", "CSTI", "car", "erro", "chat"],
  ["TST-0004", "2030-03-10T10:00:00", null, "em_analise", "alta", "CSTI", "sisflora", "acesso", "manual"],
  ["TST-0005", "2030-03-15T10:00:00", "2030-03-15T11:00:00", "resolvido", "urgente", "INFRA", "rede", "rede", "chat"],
  ["TST-0006", "2030-03-20T10:00:00", null, "aguardando_terceiros", "baixa", "GATI", "equipamento", "equipamento", "manual"],
  ["TST-0007", "2030-03-31T23:59:00", null, "aberto", "baixa", "TRIAGEM", null, null, "manual"],
  ["TST-0008", "2030-02-28T23:59:00", null, "aberto", "media", "CSTI", "car", "erro", "chat"], // fora (antes)
  ["TST-0009", "2030-04-01T00:00:00", null, "aberto", "media", "CSTI", "car", "erro", "chat"], // fora (depois)
];

before(async () => {
  if (SEM_BANCO) return;
  banco = await criarBancoDeTeste();
  c = await banco.cliente();
  for (const [id, aberto, resolvido, status, prioridade, setor, servico, tipo, origem] of BASE) {
    await c.query(
      `insert into public.chamados (id, assunto, setor, status, prioridade, origem, classificado_por, aberto_em, resolvido_em, servico_id, tipo_problema)
       values ($1, $1, $2, $3, $4, $5, 'regras', $6::timestamptz, $7::timestamptz, $8, $9)`,
      [id, setor, status, prioridade, origem, `${aberto}-04:00`, resolvido ? `${resolvido}-04:00` : null, servico, tipo],
    );
  }
});
after(async () => {
  if (SEM_BANCO) return;
  await c?.end();
  await banco?.apagar();
});

/** Lê os chamados do período como a aplicação lê (mesmas colunas) e calcula com as regras. */
async function calcular(f: Partial<Filtros> = {}) {
  const { rows } = await c.query(
    `select id, assunto, aberto_em, resolvido_em, status, prioridade, setor, responsavel, responsavel_id, servico_id, tipo_problema, origem,
            categoria_id, categoria_situacao, solucao
       from public.chamados where aberto_em >= $1 and aberto_em < $2`,
    [DE, ATE],
  );
  const chamados: ChamadoAnalise[] = rows.map((l) => ({
    id: l.id,
    assunto: l.assunto,
    textoBusca: l.assunto,
    abertoEm: new Date(l.aberto_em).toISOString(),
    resolvidoEm: l.resolvido_em ? new Date(l.resolvido_em).toISOString() : null,
    status: l.status,
    prioridade: l.prioridade,
    setor: l.setor,
    responsavel: l.responsavel,
    responsavelId: l.responsavel_id,
    servicoId: l.servico_id,
    tipoProblema: l.tipo_problema,
    origem: l.origem,
    reaberto: false,
    categoriaId: l.categoria_id,
    categoriaSituacao: l.categoria_situacao,
    temSolucao: Boolean(l.solucao),
  }));
  return calcularAnalise(chamados, [], { ...FILTROS, ...f }, PARAMETROS_PADRAO, AGORA);
}

const periodo = `aberto_em >= '${DE}' and aberto_em < '${ATE}'`;

test("total, situação e limites do período batem com o SQL de referência", { skip: SEM_BANCO }, async () => {
  const r = await calcular();
  const { rows } = await c.query(`select status, count(*)::int n from public.chamados where ${periodo} group by status`);
  const ref = Object.fromEntries(rows.map((l) => [l.status, l.n]));
  assert.equal(r.cartoes.total, 7, "TST-0008 e TST-0009 ficam fora");
  assert.deepEqual(r.graficos.porSituacao, { aberto: ref.aberto ?? 0, em_analise: ref.em_analise ?? 0, aguardando_terceiros: ref.aguardando_terceiros ?? 0, resolvido: ref.resolvido ?? 0 });
});

test("chamados por sistema (com 'não informado') batem com o SQL de referência", { skip: SEM_BANCO }, async () => {
  const r = await calcular();
  const { rows } = await c.query(`select coalesce(servico_id, 'nao_informado') chave, count(*)::int total from public.chamados where ${periodo} group by 1 order by 2 desc, 1`);
  assert.deepEqual(r.graficos.porSistema, rows);
});

test("tempo médio de resolução e SLA batem com o SQL de referência", { skip: SEM_BANCO }, async () => {
  const r = await calcular();
  const { rows } = await c.query(`
    select round(avg(extract(epoch from resolvido_em - aberto_em) / 3600) filter (where status = 'resolvido'), 1)::float as media,
           count(*) filter (where status = 'resolvido' and resolvido_em - aberto_em <= (case prioridade when 'urgente' then 4 when 'alta' then 8 when 'media' then 24 else 72 end) * interval '1 hour')::int as cumpridos,
           count(*) filter (where (status = 'resolvido' and resolvido_em - aberto_em > (case prioridade when 'urgente' then 4 when 'alta' then 8 when 'media' then 24 else 72 end) * interval '1 hour')
                               or (status <> 'resolvido' and $1::timestamptz - aberto_em > (case prioridade when 'urgente' then 4 when 'alta' then 8 when 'media' then 24 else 72 end) * interval '1 hour'))::int as violados
      from public.chamados where ${periodo}`, [new Date(AGORA).toISOString()]);
  assert.equal(r.cartoes.tempoMedioResolucaoHoras, rows[0].media);
  assert.equal(r.cartoes.sla.cumpridos, rows[0].cumpridos);
  assert.equal(r.cartoes.sla.violados, rows[0].violados);
});

test("filtros combinados batem com o SQL de referência", { skip: SEM_BANCO }, async () => {
  const r = await calcular({ servicos: ["car"], status: ["aberto", "resolvido"], origens: ["chat"] });
  const { rows } = await c.query(`select count(*)::int n from public.chamados where ${periodo} and servico_id = 'car' and status in ('aberto', 'resolvido') and origem = 'chat'`);
  assert.equal(r.cartoes.total, rows[0].n);
});

test("categoria técnica (Sprint 19): contagem por categoria e recorrência por categoria batem com o SQL de referência", { skip: SEM_BANCO }, async () => {
  // TST-0001, 0002 e 0004: mesma categoria (2 validadas, 1 sugerida) em sistemas diferentes; o resto sem categoria.
  await c.query(`insert into public.categorias_problema (id, nome, gatilhos) values ('lentidao-geral', 'Lentidão geral', '{lento}')`);
  await c.query(`update public.chamados set categoria_id = 'lentidao-geral', categoria_situacao = 'validada', categoria_origem = 'pessoa' where id in ('TST-0001', 'TST-0002')`);
  await c.query(`update public.chamados set categoria_id = 'lentidao-geral', categoria_situacao = 'sugerida', categoria_origem = 'regras', categoria_confianca = 0.8 where id = 'TST-0004'`);
  await c.query(`update public.chamados set solucao = 'Reiniciado o serviço.' where id = 'TST-0001'`);
  try {
    const r = await calcular();
    const { rows } = await c.query(`select coalesce(categoria_id, 'nao_classificado') chave, count(*)::int total from public.chamados where ${periodo} group by 1 order by 2 desc, 1`);
    assert.deepEqual(r.graficos.porCategoria, rows);
    const sit = await c.query(`select count(*) filter (where categoria_situacao = 'validada')::int v, count(*) filter (where categoria_situacao = 'sugerida')::int s, count(*) filter (where categoria_id is null)::int n from public.chamados where ${periodo}`);
    assert.deepEqual(r.graficos.classificacao, { validadas: sit.rows[0].v, sugeridas: sit.rows[0].s, naoClassificados: sit.rows[0].n });

    // Recorrência: grupo = categoria; sem categoria, sistema + tipo. TST-0003 (car|erro) fica sozinho: não recorre.
    const rec = r.graficos.recorrencias.find((x) => x.chave === "cat:lentidao-geral");
    const ref = await c.query(`select count(*)::int total, count(*) filter (where status = 'resolvido')::int resolvidos, count(*) filter (where status = 'resolvido' and solucao is not null)::int com_solucao,
                                      max(aberto_em) - min(aberto_em) < interval '30 days' as dentro
                                 from public.chamados where ${periodo} and categoria_id = 'lentidao-geral'`);
    assert.ok(ref.rows[0].dentro);
    assert.equal(rec?.total, ref.rows[0].total);
    assert.equal(rec?.resolvidos, ref.rows[0].resolvidos);
    assert.equal(rec?.comSolucao, ref.rows[0].com_solucao);
    assert.equal(r.graficos.recorrencias.length, 1, "TST-0003 (car|erro) sozinho não forma recorrência: os outros dois do CAR estão na categoria");

    // "Só validadas": a sugerida (TST-0004) vira não classificada e o grupo cai para 2 (abaixo do mínimo de 3).
    const v = await calcular({ apenasValidadas: true });
    assert.deepEqual(v.graficos.porCategoria.find((x) => x.chave === "nao_classificado")?.total, rows.find((x) => x.chave === "nao_classificado").total + 1);
    assert.equal(v.graficos.recorrencias.length, 0, "a categoria validada fica com 2 chamados e TST-0004 volta a sisflora|acesso (sozinho)");
    const filtrado = await calcular({ categorias: ["lentidao-geral"] });
    const n = await c.query(`select count(*)::int n from public.chamados where ${periodo} and categoria_id = 'lentidao-geral'`);
    assert.equal(filtrado.cartoes.total, n.rows[0].n);
  } finally {
    await c.query(`update public.chamados set categoria_id = null, categoria_situacao = null, categoria_origem = null, categoria_confianca = null, solucao = null where id like 'TST-%'`);
    await c.query(`delete from public.categorias_problema where id = 'lentidao-geral'`);
  }
});

test("efetividade do agente (Sprint 21): desfechos, procedimentos e perguntas batem com o SQL de referência", { skip: SEM_BANCO }, async () => {
  const { rows: proc } = await c.query(`insert into public.procedimentos (servico_id, titulo, gatilhos, passos, fonte, publico) values ('simlam', 'SIMLAM lento', '{lento}', '{passo}', 'POP teste', '{externo}') returning id`);
  const p = proc[0].id;
  const ins = (inicio: string, desfecho: string, extra = "null::uuid", perguntas = 2, fonte = "ia") =>
    c.query(`insert into public.atendimentos (iniciado_em, atualizado_em, servico_id, tipo_problema, desfecho, procedimento_id, perguntas, fonte) values ($1::timestamptz, $1::timestamptz, 'simlam', 'lentidao', $2, ${extra}, $3, $4)`, [`${inicio}-04:00`, desfecho, perguntas, fonte]);
  await ins("2030-03-02T10:00:00", "resolvido_procedimento", `'${p}'::uuid`, 1);
  await ins("2030-03-03T10:00:00", "resolvido_procedimento", `'${p}'::uuid`, 3);
  await ins("2030-03-04T10:00:00", "chamado_aberto", `'${p}'::uuid`, 2, "regras");
  await ins("2030-03-05T10:00:00", "orientado");
  await ins("2030-03-06T10:00:00", "em_andamento"); // parado: abandonado (AGORA é 15/04)
  await ins("2030-02-20T10:00:00", "resolvido_procedimento", `'${p}'::uuid`); // fora do período
  await c.query(`insert into public.consultas_inteligencia (origem, resultado, interpretacao, criado_em) values ('ia', 'respondida', '{}', '2030-03-10T12:00:00Z'), ('regras', 'respondida', '{"reservaIa": "http_503"}', '2030-03-11T12:00:00Z')`);
  try {
    const at = (await c.query(`select iniciado_em, atualizado_em, servico_id, tipo_problema, desfecho, chamado_id, fonte, perguntas, procedimento_id from public.atendimentos`)).rows.map((l) => ({
      iniciadoEm: l.iniciado_em.toISOString(), atualizadoEm: l.atualizado_em.toISOString(), servicoId: l.servico_id, tipoProblema: l.tipo_problema, desfecho: l.desfecho, chamadoId: l.chamado_id, fonte: l.fonte, perguntas: l.perguntas, procedimentoId: l.procedimento_id,
    }));
    const cons = (await c.query(`select origem, resultado, interpretacao, criado_em from public.consultas_inteligencia`)).rows.map((l) => ({ origem: l.origem, resultado: l.resultado, reservaIa: l.interpretacao.reservaIa ?? null, criadoEm: l.criado_em.toISOString() }));
    const e = calcularEfetividade({ atendimentos: at, chamadosFiltrados: new Set(), classificacoes: [], consultas: cons, procedimentos: [{ id: p, titulo: "SIMLAM lento", ativo: true }] }, FILTROS, PARAMETROS_PADRAO, AGORA);
    const ref = (await c.query(`
      select count(*)::int total,
             count(*) filter (where desfecho = 'resolvido_procedimento')::int resolvidos,
             count(*) filter (where desfecho in ('resolvido_procedimento', 'orientado'))::int sem_chamado,
             count(*) filter (where desfecho = 'em_andamento' and $1::timestamptz - atualizado_em > interval '24 hours')::int abandonados,
             round(avg(perguntas) filter (where desfecho <> 'em_andamento'), 1)::float media,
             count(*) filter (where procedimento_id is not null)::int oferecidos,
             count(*) filter (where procedimento_id is not null and desfecho = 'resolvido_procedimento')::int proc_resolveu,
             count(*) filter (where procedimento_id is not null and desfecho = 'chamado_aberto')::int proc_nao
        from public.atendimentos where iniciado_em >= $2 and iniciado_em < $3`, [new Date(AGORA).toISOString(), DE, ATE])).rows[0];
    assert.equal(e.atendimentos, ref.total);
    assert.equal(e.desfechos.find((d) => d.chave === "resolvido_procedimento")?.total, ref.resolvidos);
    assert.equal(e.semChamado.total, ref.sem_chamado);
    assert.equal(e.desfechos.find((d) => d.chave === "abandonado")?.total, ref.abandonados);
    assert.equal(e.mediaPerguntas, ref.media);
    assert.deepEqual([e.procedimentos[0].oferecido, e.procedimentos[0].resolveu, e.procedimentos[0].naoResolveu], [ref.oferecidos, ref.proc_resolveu, ref.proc_nao]);
    assert.deepEqual([e.perguntas.total, e.perguntas.ia, e.perguntas.reservas], [2, 1, [{ motivo: "http_503", total: 1 }]]);
  } finally {
    await c.query(`delete from public.atendimentos where chamado_id is null`);
    await c.query(`delete from public.consultas_inteligencia`);
    // Desde a Sprint 24 o histórico de versões protege o procedimento: o teste apaga o histórico antes.
    await c.query(`delete from public.procedimentos_versoes where procedimento_id = $1`, [p]);
    await c.query(`delete from public.procedimentos where id = $1`, [p]);
  }
});

test("o banco recusa tipo de erro e desfecho fora da lista; um chamado nasce de um atendimento só", { skip: SEM_BANCO }, async () => {
  await assert.rejects(c.query(`update public.chamados set tipo_problema = 'inventado' where id = 'TST-0001'`), /check/);
  await assert.rejects(c.query(`insert into public.atendimentos (desfecho) values ('resolvido_sozinho')`), /check/);
  await c.query(`insert into public.atendimentos (desfecho, chamado_id) values ('chamado_aberto', 'TST-0001')`);
  await assert.rejects(c.query(`insert into public.atendimentos (desfecho, chamado_id) values ('chamado_aberto', 'TST-0001')`), /atendimentos_chamado_unico/);
});

test("parâmetros das regras gravados com os padrões documentados", { skip: SEM_BANCO }, async () => {
  const { rows } = await c.query(`select chave, valor from public.parametros order by chave`);
  assert.deepEqual(rows, [
    { chave: "abandono", valor: { horas: 24 } },
    // Sprint 24: bloqueio emergencial da IA (desligado) e retenção dos registros da IA (90 dias).
    { chave: "ia_bloqueio_emergencial", valor: { ativo: false, motivo: null, desde: null } },
    { chave: "recorrencia", valor: { minimo: 3, dias: 30 } },
    { chave: "retencao_eventos_app", valor: { dias: 90 } },
    { chave: "retencao_eventos_ia", valor: { dias: 90 } },
    { chave: "retencao_rastros_rag", valor: { dias: 90 } },
  ]);
});
