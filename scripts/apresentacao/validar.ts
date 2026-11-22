// Valida limpeza.sql, carga.sql e remover.sql num PostgreSQL local com TODAS as migrações (nada toca produção).
// Uso: BANCO_TESTE_URL=postgres://usuario@localhost:5432/postgres node scripts/apresentacao/validar.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const ler = (f: string) => readFileSync(join(import.meta.dirname, f), "utf8");
import { criarBancoDeTeste } from "../../supabase/testes/banco.ts";
import { calcularAnalise, reabertos, PARAMETROS_PADRAO, type ChamadoAnalise, type Filtros } from "../../src/lib/analise/indicadores.ts";

const esperado = JSON.parse(ler("esperado.json"));
const banco = await criarBancoDeTeste();
const c = await banco.cliente();
const n = async (sql: string) => Number((await c.query(sql)).rows[0].n);
try {
  await c.query(`insert into auth.users (id, email, raw_user_meta_data) values
    ('b8b74a11-3c0e-4695-b026-4c019068a20d', 'externo@example.com', '{"nome":"Carlos Lima (Consultor Ambiental)"}'),
    ('f1820b02-991d-4afd-a4fb-f29daf81b33c', 'interno@example.com', '{"nome":"Beatriz Rocha (Servidora SEMA)"}'),
    ('d53d23a2-43dd-4cbb-81fb-21e620b8eb09', 'sti@example.com', '{"nome":"Ana Souza (STI SEMA)"}')`);
  // Um "teste" de cada tipo, como em produção, para provar a limpeza.
  await c.query(`insert into public.conversas (id, perfil, estado, contexto) values ('11111111-1111-4111-8111-111111111111', 'externo', 'concluido', '{}')`);
  await c.query(`insert into public.chamados (id, assunto, setor, origem, classificado_por, conversa_id) values ('INC-0500', 'teste', 'CSTI', 'chat', 'ia', '11111111-1111-4111-8111-111111111111')`);
  await c.query(`insert into public.chamado_eventos (chamado_id, tipo, status) values ('INC-0500', 'aberto', 'aberto')`);
  await c.query(`insert into public.auditoria_atendimento (conversa_id, evento, detalhe) values ('11111111-1111-4111-8111-111111111111', 'decisao', '{}')`);
  await c.query(`insert into public.atendimentos (conversa_id, desfecho, chamado_id) values ('11111111-1111-4111-8111-111111111111', 'chamado_aberto', 'INC-0500')`);
  await c.query(`insert into public.procedimentos (servico_id, titulo, gatilhos, passos, fonte, publico) values ('siga', 'TESTE', '{usuario bloqueado}', '{passo}', 'teste', '{externo}')`);

  await c.query(ler("limpeza.sql"));
  for (const t of ["chamados", "chamado_eventos", "atendimentos", "conversas", "auditoria_atendimento", "procedimentos"]) {
    assert.equal(await n(`select count(*) n from public.${t}`), 0, `limpeza: public.${t} vazio`);
    assert.ok((await n(`select count(*) n from copia_testes.${t}`)) >= 1, `limpeza: cópia de ${t}`);
  }
  console.log("✔ limpeza: testes apagados e copiados para copia_testes");

  await c.query(ler("carga.sql"));
  const cont = (await c.query(`select
     (select count(*) from public.chamados)::int chamados,
     (select count(*) from public.chamados where servico_id is null or tipo_problema is null or categoria_id is null)::int incompletos,
     (select count(*) from public.chamados where categoria_situacao = 'sugerida')::int sugeridas,
     (select count(*) from public.chamado_eventos)::int eventos,
     (select count(*) from public.classificacoes_chamado)::int classificacoes,
     (select count(*) from public.classificacoes_chamado where acao = 'corrigida')::int corrigidas,
     (select count(*) from public.atendimentos)::int atendimentos,
     (select count(*) from public.categorias_problema)::int categorias,
     (select count(*) from public.procedimentos)::int procedimentos,
     (select count(*) from public.parametros where chave = 'apresentacao')::int aviso,
     (select count(*) from public.chamados where status = 'resolvido' and resolvido_em is null)::int resolvido_sem_data,
     (select count(*) from public.chamados where resolvido_em > now() or aberto_em > now())::int futuro,
     (select count(*) from public.chamados where setor = 'GATI' and rp_equipamento is null)::int equip_sem_rp,
     (select count(*) from public.chamados where not interno and servico_id in ('equipamento','rede'))::int externo_equip`)).rows[0];
  console.log("contagens:", cont);
  assert.equal(cont.chamados, 208); assert.equal(cont.incompletos, 0); assert.equal(cont.sugeridas, 5); assert.equal(cont.atendimentos, 268);
  assert.equal(cont.categorias, 8); assert.equal(cont.procedimentos, 3); assert.equal(cont.aviso, 1); assert.equal(cont.resolvido_sem_data, 0);
  assert.equal(cont.futuro, 0); assert.equal(cont.equip_sem_rp, 0); assert.equal(cont.externo_equip, 0);

  // O último status do histórico é o status do chamado; a data de resolução é a da última resolução.
  const incoerentes = await n(`select count(*) n from public.chamados ch join lateral (
       select status, criado_em from public.chamado_eventos e where e.chamado_id = ch.id and e.status is not null order by criado_em desc, id desc limit 1) u on true
     where u.status <> ch.status or (ch.status = 'resolvido' and u.criado_em <> ch.resolvido_em)`);
  assert.equal(incoerentes, 0, "histórico coerente com a situação");
  // A categoria atual é a da última classificação (exceto as só sugeridas, cuja última é a sugestão).
  const classIncoerente = await n(`select count(*) n from public.chamados ch join lateral (
       select categoria_id from public.classificacoes_chamado h where h.chamado_id = ch.id order by criado_em desc, id desc limit 1) u on true
     where u.categoria_id is distinct from ch.categoria_id`);
  assert.equal(classIncoerente, 0, "classificação atual = última do histórico");
  // Descrição montada pelo banco = a que o sistema monta (descricaoDoChamado).
  for (const a of esperado.amostra) {
    const { rows } = await c.query(`select descricao from public.chamados where id = $1`, [a.id]);
    assert.equal(rows[0].descricao, a.descricao, `descrição de ${a.id}`);
  }
  console.log(`✔ histórico, classificação e descrições coerentes (${esperado.amostra.length} descrições conferidas com o formato do sistema)`);

  // Números que vão aparecer na Inteligência de Chamados (mesmas regras da tela).
  const linhas = (await c.query(`select * from public.chamados`)).rows;
  const ev = (await c.query(`select chamado_id, status, criado_em from public.chamado_eventos where tipo = 'status' order by criado_em, id`)).rows.map((e) => ({ chamadoId: e.chamado_id, status: e.status, criadoEm: e.criado_em.toISOString() }));
  const reab = reabertos(ev);
  const chamados: ChamadoAnalise[] = linhas.map((l) => ({
    id: l.id, assunto: l.assunto, textoBusca: l.assunto, abertoEm: l.aberto_em.toISOString(), resolvidoEm: l.resolvido_em?.toISOString() ?? null, status: l.status,
    prioridade: l.prioridade, setor: l.setor, responsavel: l.responsavel, responsavelId: l.responsavel_id, servicoId: l.servico_id, tipoProblema: l.tipo_problema,
    origem: l.origem, reaberto: reab.has(l.id), categoriaId: l.categoria_id, categoriaSituacao: l.categoria_situacao, temSolucao: Boolean(l.solucao),
  }));
  const at = (await c.query(`select * from public.atendimentos`)).rows.map((a) => ({ iniciadoEm: a.iniciado_em.toISOString(), atualizadoEm: a.atualizado_em.toISOString(), servicoId: a.servico_id, tipoProblema: a.tipo_problema, desfecho: a.desfecho, chamadoId: a.chamado_id }));
  const agora = Date.parse(esperado.base);
  const dia = (t: number) => new Date(t - 4 * 3_600_000).toISOString().slice(0, 10);
  for (const dias of [30, 90]) {
    const f: Filtros = { inicio: dia(agora - (dias - 1) * 86_400_000), fim: dia(agora), servicos: [], tipos: [], status: [], prioridades: [], setores: [], responsaveis: [], origens: [], texto: "", categorias: [], apenasValidadas: false };
    const r = calcularAnalise(chamados, at, f, PARAMETROS_PADRAO, agora);
    const k = r.cartoes;
    console.log(`\n== últimos ${dias} dias (${f.inicio} a ${f.fim}) ==`);
    console.log(`total ${k.total} · abertos ${k.abertos} · em andamento ${k.emAndamento.total} (${k.emAndamento.emAnalise} análise, ${k.emAndamento.aguardandoTerceiros} terceiros) · resolvidos ${k.resolvidos} · reabertos ${k.reabertos}`);
    console.log(`tempo médio ${k.tempoMedioResolucaoHoras}h · SLA ${k.sla.percentual}% (${k.sla.cumpridos} no prazo, ${k.sla.violados} fora, ${k.sla.emPrazo} correndo) · recorrentes ${k.recorrentes}`);
    console.log(`agente: ${k.agente.atendimentos} atendimentos · ${k.agente.resolvidosSemChamado} resolvidos pela IA · ${k.agente.orientacoes} orientações · ${k.agente.viraramChamado} viraram chamado · ${k.agente.cancelados} cancelados · ${k.agente.abandonados} abandonados · ${k.agente.emAndamento} em andamento`);
    console.log("por sistema:", r.graficos.porSistema.map((x) => `${x.chave} ${x.total}`).join(", "));
    console.log("por categoria:", r.graficos.porCategoria.map((x) => `${x.chave} ${x.total}`).join(", "));
    console.log("classificação:", r.graficos.classificacao, "· por setor:", r.graficos.porEquipe.map((e) => `${e.setor} ${e.total} (SLA ${e.slaPercentual}%)`).join(", "));
    const pontos = r.graficos.evolucao.pontos;
    console.log(`evolução (${r.graficos.evolucao.granularidade}):`, pontos.map((p) => p.total).join(" "));
    console.log("recorrências:", r.graficos.recorrencias.slice(0, 4).map((x) => `${x.chave} ${x.total} (janela ${x.maiorJanela}, ${x.comSolucao} com solução)`).join(" | "));
  }

  await c.query(ler("remover.sql"));
  const resto = (await c.query(`select (select count(*) from public.chamados)::int chamados, (select count(*) from public.chamado_eventos)::int eventos,
      (select count(*) from public.classificacoes_chamado)::int classif, (select count(*) from public.atendimentos)::int atend,
      (select count(*) from public.categorias_problema)::int cat, (select count(*) from public.procedimentos)::int proc,
      (select count(*) from public.parametros where chave = 'apresentacao')::int aviso, (select count(*) from public.parametros)::int parametros`)).rows[0];
  console.log("\ndepois de remover.sql:", resto);
  assert.deepEqual(resto, { chamados: 0, eventos: 0, classif: 0, atend: 0, cat: 0, proc: 0, aviso: 0, parametros: 2 });
  console.log("✔ remover.sql apaga só os dados fictícios (os parâmetros das regras ficam)");
} finally {
  await c.end();
  await banco.apagar();
}
