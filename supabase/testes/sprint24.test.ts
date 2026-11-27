// Migração da Sprint 24: versões dos procedimentos, rastros e eventos da IA, retenção, auditoria das consultas.
// Banco Postgres local (integração). Nada aqui toca o Supabase de produção. Dados FICTÍCIOS.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type pg from "pg";
import { SEM_BANCO, criarBancoDeTeste, type BancoDeTeste } from "./banco.ts";

const MIGRACAO = "20261126120000_sprint24.sql";
const EXEMPLO = "00000000-0000-4000-a000-000000000001";
let banco: BancoDeTeste;
let c: pg.Client;
let normal: string;
const STI = "11111111-1111-4111-8111-111111111111";
const EXTERNO = "22222222-2222-4222-8222-222222222222";

before(async () => {
  if (SEM_BANCO) return;
  // Banco até a Sprint 23, com procedimentos que já existiam (um de exemplo da apresentação), e só então a migração.
  banco = await criarBancoDeTeste({ antesDe: MIGRACAO });
  c = await banco.cliente();
  await c.query(
    `insert into public.procedimentos (id, servico_id, titulo, gatilhos, passos, fonte) values
       ($1, 'siga', 'EXEMPLO (apresentação): usuário bloqueado', array['usuario bloqueado'], array['Passo fictício.'], 'Exemplo para apresentação')`,
    [EXEMPLO],
  );
  normal = (await c.query(`insert into public.procedimentos (servico_id, titulo, gatilhos, passos, fonte) values ('simlam', 'Tela branca (fictício)', array['tela branca'], array['Passo 1 fictício.'], 'POP FICTÍCIO 101') returning id`)).rows[0].id;
  await c.end();
  await banco.aplicarRestantes();
  c = await banco.cliente();
  await c.query(`insert into auth.users (id, raw_app_meta_data) values ($1, '{"perfil":"sti"}'), ($2, '{"perfil":"externo"}')`, [STI, EXTERNO]);
});
after(async () => {
  if (SEM_BANCO) return;
  await c?.end();
  await banco?.apagar();
});

const versoes = async (id: string) => (await c.query(`select versao, passos, ativo, classificacao_dado from public.procedimentos_versoes where procedimento_id = $1 order by versao`, [id])).rows;

test("procedimentos antigos: versão 1 no histórico, campos novos 'não informado' e sem envio externo", { skip: SEM_BANCO }, async () => {
  const { rows } = await c.query(`select versao, tipo, publico_geral, classificacao_dado, envio_externo_permitido from public.procedimentos where id = $1`, [normal]);
  assert.deepEqual(rows[0], { versao: 1, tipo: "nao_informado", publico_geral: false, classificacao_dado: "nao_informado", envio_externo_permitido: false });
  assert.deepEqual((await versoes(normal)).map((v) => v.versao), [1]);
});

test("os 3 procedimentos fictícios da apresentação viram demonstração (versão 2, conteúdo igual)", { skip: SEM_BANCO }, async () => {
  const { rows } = await c.query(`select versao, classificacao_dado, envio_externo_permitido, passos from public.procedimentos where id = $1`, [EXEMPLO]);
  assert.deepEqual(rows[0], { versao: 2, classificacao_dado: "demonstracao", envio_externo_permitido: true, passos: ["Passo fictício."] });
  assert.deepEqual((await versoes(EXEMPLO)).map((v) => [v.versao, v.classificacao_dado]), [
    [1, "nao_informado"],
    [2, "demonstracao"],
  ]);
});

test("versão: cada mudança de conteúdo gera N+1 no histórico; sem mudança, nada; o app não escolhe o número", { skip: SEM_BANCO }, async () => {
  await c.query(`update public.procedimentos set passos = array['Passo revisado.'] where id = $1`, [normal]);
  await c.query(`update public.procedimentos set atualizado_em = now() where id = $1`, [normal]); // sem mudança de conteúdo
  await c.query(`update public.procedimentos set versao = 99 where id = $1`, [normal]); // tentativa de forçar o número
  await c.query(`update public.procedimentos set ativo = false where id = $1`, [normal]); // desativar também é versão
  const { rows } = await c.query(`select versao from public.procedimentos where id = $1`, [normal]);
  assert.equal(rows[0].versao, 3);
  assert.deepEqual((await versoes(normal)).map((v) => [v.versao, v.passos[0], v.ativo]), [
    [1, "Passo 1 fictício.", true],
    [2, "Passo revisado.", true],
    [3, "Passo revisado.", false],
  ]);
});

test("procedimento com histórico não pode ser apagado (só desativado)", { skip: SEM_BANCO }, async () => {
  await assert.rejects(c.query(`delete from public.procedimentos where id = $1`, [normal]), /procedimentos_versoes_procedimento_id_fkey/);
});

test("auditoria do atendimento aceita chamada_ia e continua recusando evento fora da lista", { skip: SEM_BANCO }, async () => {
  await c.query(`insert into public.auditoria_atendimento (evento, detalhe) values ('chamada_ia', '{"tarefa":"classificar_mensagem"}')`);
  await assert.rejects(c.query(`insert into public.auditoria_atendimento (evento) values ('texto_livre')`), /check/);
});

test("contexto dos dados: atendimentos e chamados antigos ficam 'não informado'; valor fora da lista é recusado", { skip: SEM_BANCO }, async () => {
  const { rows } = await c.query(`select column_default from information_schema.columns where table_name = 'atendimentos' and column_name = 'contexto_dados'`);
  assert.match(rows[0].column_default, /nao_informado/);
  await assert.rejects(c.query(`insert into public.atendimentos (contexto_dados) values ('ficticio')`), /check/);
});

const evento = (dias: number, extra = "") =>
  c.query(
    `insert into public.eventos_seguranca_ia (criado_em, interacao_id, camada, regra, versao_politica, acao, resultado, severidade, detalhe ${extra ? ", retencao_excepcional, retencao_motivo, retencao_autorizada_em" : ""})
     values (now() - make_interval(days => $1), gen_random_uuid(), 'entrada', 'ENT-PII', '1 (Sprint 24)', 'mascarar', 'mascarado', 'baixa', '{"CPF":1}' ${extra}) returning id`,
    [dias],
  );

test("eventos: regra no formato do catálogo; retenção excepcional exige motivo e data", { skip: SEM_BANCO }, async () => {
  await assert.rejects(c.query(`insert into public.eventos_seguranca_ia (interacao_id, camada, regra, versao_politica, acao, resultado, severidade) values (gen_random_uuid(), 'entrada', 'qualquer coisa', '1', 'mascarar', 'mascarado', 'baixa')`), /check/);
  await assert.rejects(c.query(`update public.eventos_seguranca_ia set retencao_excepcional = true`).then(() => evento(1, ", true, null, null")), /eventos_retencao_com_motivo/);
});

test("limpeza: apaga só o vencido e sem retenção excepcional, guarda os agregados e registra na auditoria", { skip: SEM_BANCO }, async () => {
  await c.query(`delete from public.eventos_seguranca_ia`);
  const antigo1 = (await evento(100)).rows[0].id;
  await evento(95);
  const retido = (await evento(120)).rows[0].id;
  const recente = (await evento(5)).rows[0].id;
  await assert.rejects(c.query(`select public.reter_eventos_seguranca(array[$1]::bigint[], 'curto', $2)`, [retido, STI]), /motivo/);
  await assert.rejects(c.query(`select public.reter_eventos_seguranca(array[$1]::bigint[], 'Incidente fictício de teste em análise', null)`, [retido]), /equipe da STI/, "sem responsável: recusado");
  await assert.rejects(c.query(`select public.reter_eventos_seguranca(array[$1]::bigint[], 'Incidente fictício de teste em análise', $2)`, [retido, EXTERNO]), /equipe da STI/, "quem não é da STI: recusado");
  assert.equal((await c.query(`select public.reter_eventos_seguranca(array[$1]::bigint[], 'Incidente fictício de teste em análise', $2) as n`, [retido, STI])).rows[0].n, 1);
  const { rows: ret } = await c.query(`select retencao_autorizada_por, retencao_motivo from public.eventos_seguranca_ia where id = $1`, [retido]);
  assert.deepEqual(ret[0], { retencao_autorizada_por: STI, retencao_motivo: "Incidente fictício de teste em análise" });

  const r = (await c.query(`select public.limpar_registros_ia() as r`)).rows[0].r;
  assert.deepEqual(r, { executada: true, eventos_apagados: 2, rastros_apagados: 0, dias_eventos: 90, dias_rastros: 90 });
  const ficaram = (await c.query(`select id from public.eventos_seguranca_ia order by id`)).rows.map((x) => x.id);
  assert.deepEqual(ficaram.sort(), [retido, recente].sort());
  assert.ok(!ficaram.includes(antigo1));
  const { rows: agregados } = await c.query(`select regra, resultado, contexto_dados, sum(total)::int as total from public.eventos_seguranca_ia_diario group by 1, 2, 3`);
  assert.deepEqual(agregados, [{ regra: "ENT-PII", resultado: "mascarado", contexto_dados: "real", total: 2 }]);
  const { rows: aud } = await c.query(`select recurso, acao, usuario_id from public.auditoria_consultas_ia where recurso in ('retencao_excepcional', 'limpeza') order by id`);
  assert.deepEqual(aud, [
    { recurso: "retencao_excepcional", acao: "reter", usuario_id: STI },
    { recurso: "limpeza", acao: "limpar", usuario_id: null },
  ]);
});

test("retenção configurável: com 200 dias, nada do que sobrou é apagado", { skip: SEM_BANCO }, async () => {
  await evento(150);
  await c.query(`update public.parametros set valor = '{"dias": 200}' where chave = 'retencao_eventos_ia'`);
  const r = (await c.query(`select public.limpar_registros_ia() as r`)).rows[0].r;
  assert.equal(r.eventos_apagados, 0);
  assert.equal(r.dias_eventos, 200);
  await c.query(`update public.parametros set valor = '{"dias": 90}' where chave = 'retencao_eventos_ia'`);
});

test("rastros do RAG: tipo de resposta fora da lista é recusado; vencidos viram agregado na limpeza", { skip: SEM_BANCO }, async () => {
  await assert.rejects(c.query(`insert into public.rag_rastros (contexto_dados, tipo_resposta) values ('real', 'inventada')`), /check/);
  await c.query(`insert into public.rag_rastros (criado_em, contexto_dados, tipo_resposta, provedor) values (now() - interval '100 days', 'demonstracao', 'fundamentada', 'gemini'), (now(), 'real', 'procedimento_literal', null)`);
  const r = (await c.query(`select public.limpar_registros_ia() as r`)).rows[0].r;
  assert.equal(r.rastros_apagados, 1);
  const { rows } = await c.query(`select tipo_resposta, contexto_dados, provedor, total from public.rag_rastros_diario`);
  assert.deepEqual(rows, [{ tipo_resposta: "fundamentada", contexto_dados: "demonstracao", provedor: "gemini", total: 1 }]);
});

test("limpeza simultânea: nenhum evento é contado duas vezes nos agregados", { skip: SEM_BANCO }, async () => {
  await c.query(`delete from public.eventos_seguranca_ia where not retencao_excepcional`);
  await c.query(`delete from public.eventos_seguranca_ia_diario`);
  for (let i = 0; i < 40; i++) await evento(100 + (i % 3));
  const outras = await Promise.all([banco.cliente(), banco.cliente(), banco.cliente()]);
  try {
    const rs = await Promise.all(outras.map((o) => o.query(`select public.limpar_registros_ia() as r`)));
    const apagados = rs.reduce((t, x) => t + (x.rows[0].r.eventos_apagados ?? 0), 0);
    assert.equal(apagados, 40, "somadas, as execuções apagaram cada evento uma vez");
    const { rows } = await c.query(`select coalesce(sum(total), 0)::int as total from public.eventos_seguranca_ia_diario`);
    assert.equal(rows[0].total, 40, "agregado igual ao apagado, sem dupla contagem");
  } finally {
    await Promise.all(outras.map((o) => o.end()));
  }
});

test("agregados: grupos que só diferem numa dimensão (ex.: camada) não colidem na chave", { skip: SEM_BANCO }, async () => {
  await c.query(`delete from public.eventos_seguranca_ia_diario`);
  await c.query(
    `insert into public.eventos_seguranca_ia (criado_em, interacao_id, camada, regra, versao_politica, acao, resultado, severidade)
     values (now() - interval '100 days', gen_random_uuid(), 'entrada', 'ENT-PII', '1.1 (Sprint 24)', 'mascarar', 'mascarado', 'baixa'),
            (now() - interval '100 days', gen_random_uuid(), 'saida', 'ENT-PII', '1.1 (Sprint 24)', 'mascarar', 'mascarado', 'baixa')`,
  );
  const r = (await c.query(`select public.limpar_registros_ia() as r`)).rows[0].r;
  assert.equal(r.eventos_apagados, 2);
  assert.equal((await c.query(`select count(*)::int as n from public.eventos_seguranca_ia_diario`)).rows[0].n, 2);
});

test("bloqueio emergencial: ligar exige motivo; o banco audita responsável e motivo, também por comando direto", { skip: SEM_BANCO }, async () => {
  await assert.rejects(
    c.query(`update public.parametros set valor = '{"ativo": true, "motivo": null}', atualizado_por = $1 where chave = 'ia_bloqueio_emergencial'`, [STI]),
    /motivo/,
  );
  await c.query(`update public.parametros set valor = '{"ativo": true, "motivo": "Incidente fictício"}', atualizado_por = $1 where chave = 'ia_bloqueio_emergencial'`, [STI]);
  await c.query(`update public.parametros set valor = '{"ativo": false, "motivo": null}', atualizado_por = $1 where chave = 'ia_bloqueio_emergencial'`, [STI]);
  const { rows } = await c.query(`select acao, usuario_id, detalhe->>'motivo' as motivo from public.auditoria_consultas_ia where recurso = 'bloqueio_ia' order by id`);
  assert.deepEqual(rows, [
    { acao: "ligar", usuario_id: STI, motivo: "Incidente fictício" },
    { acao: "desligar", usuario_id: STI, motivo: null },
  ]);
  await c.query(`update public.parametros set valor = '{"dias": 120}', atualizado_por = $1 where chave = 'retencao_eventos_ia'`, [STI]);
  const { rows: ret } = await c.query(`select detalhe from public.auditoria_consultas_ia where recurso = 'parametros' order by id desc limit 1`);
  assert.deepEqual(ret[0].detalhe, { chave: "retencao_eventos_ia", de: { dias: 90 }, para: { dias: 120 } });
  await c.query(`update public.parametros set valor = '{"dias": 90}' where chave = 'retencao_eventos_ia'`);
});

test("auditoria administrativa não pode ser alterada nem apagada", { skip: SEM_BANCO }, async () => {
  await assert.rejects(c.query(`update public.auditoria_consultas_ia set acao = 'consultar'`), /não pode ser alterada/);
  await assert.rejects(c.query(`delete from public.auditoria_consultas_ia`), /não pode ser alterada/);
});

test("versões gravadas em paralelo: números seguidos, sem repetição nem erro", { skip: SEM_BANCO }, async () => {
  const id = (await c.query(`insert into public.procedimentos (servico_id, titulo, gatilhos, passos, fonte) values ('simlam', 'Paralelo (fictício)', array['paralelo'], array['P0'], 'POP FICTÍCIO 7') returning id`)).rows[0].id;
  const outras = await Promise.all(Array.from({ length: 5 }, () => banco.cliente()));
  try {
    await Promise.all(outras.map((o, i) => o.query(`update public.procedimentos set passos = array[$2::text] where id = $1`, [id, `P${i + 1}`])));
  } finally {
    await Promise.all(outras.map((o) => o.end()));
  }
  const { rows } = await c.query(`select versao from public.procedimentos_versoes where procedimento_id = $1 order by versao`, [id]);
  assert.deepEqual(rows.map((r) => r.versao), [1, 2, 3, 4, 5, 6]);
});

test("o navegador (anon e authenticated) não executa as funções nem lê as tabelas novas", { skip: SEM_BANCO }, async () => {
  for (const papel of ["anon", "authenticated"]) {
    await c.query("begin");
    try {
      await c.query(`set local role ${papel}`);
      await assert.rejects(c.query(`select public.limpar_registros_ia()`), /permission denied/);
      await c.query("rollback");
      await c.query("begin");
      await c.query(`set local role ${papel}`);
      await assert.rejects(c.query(`select public.reter_eventos_seguranca(array[1]::bigint[], 'motivo qualquer longo', null)`), /permission denied/);
      await c.query("rollback");
      await c.query("begin");
      await c.query(`set local role ${papel}`);
      for (const t of ["eventos_seguranca_ia", "eventos_seguranca_ia_diario", "rag_rastros", "rag_rastros_diario", "auditoria_consultas_ia", "procedimentos_versoes"]) {
        await c.query(`savepoint s`);
        await assert.rejects(c.query(`select count(*) from public.${t}`), /permission denied/, `${papel} acessou ${t}`);
        await c.query(`rollback to savepoint s`);
      }
    } finally {
      await c.query("rollback");
    }
  }
});
