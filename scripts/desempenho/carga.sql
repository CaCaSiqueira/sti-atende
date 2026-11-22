-- STI Atende: TESTE DE DESEMPENHO (Sprint 21). 5.000 chamados fictícios TEMPORÁRIOS, apagados logo depois (remover.sql).
-- Números PERF-0001 a PERF-5000, abertos ao longo de 12 meses; histórico de abertura e resolução; um atendimento do
-- agente por chamado (ids 00000000-0000-4000-b000-…). Solicitantes: as contas de demonstração (nomes fictícios).
begin;

insert into public.chamados (id, assunto, descricao, solicitante, solicitante_id, setor, responsavel, responsavel_id, status, prioridade,
                             origem, classificado_por, aberto_em, resolvido_em, interno, servico_id, tipo_problema, solucao)
select 'PERF-' || lpad(g::text, 4, '0'),
       (array['SIMLAM lento', 'CAR não sincroniza', 'Usuário bloqueado', 'Guia florestal não emitida', 'Impressora sem toner', 'Sem internet no setor', 'Erro ao emitir licença'])[1 + g % 7] || ' (teste de desempenho)',
       'Chamado fictício do teste de desempenho. Será apagado em seguida.',
       case when g % 2 = 0 then 'Beatriz Rocha (Servidora SEMA)' else 'Carlos Lima (Consultor Ambiental)' end,
       case when g % 2 = 0 then 'f1820b02-991d-4afd-a4fb-f29daf81b33c'::uuid else 'b8b74a11-3c0e-4695-b026-4c019068a20d'::uuid end,
       (array['CSTI', 'CSTI', 'CSTI', 'CSTI', 'GATI', 'INFRA', 'CSTI'])[1 + g % 7],
       case when g % 10 <> 0 then 'Ana Souza (STI SEMA)' end,
       case when g % 10 <> 0 then 'd53d23a2-43dd-4cbb-81fb-21e620b8eb09'::uuid end,
       case when g % 10 = 0 then 'aberto' when g % 10 = 1 then 'em_analise' else 'resolvido' end,
       case when g % 7 = 5 then 'urgente' else 'media' end,
       'chat', 'ia',
       now() - make_interval(mins => g * 105),
       case when g % 10 >= 2 then now() - make_interval(mins => g * 105) + make_interval(hours => 1 + g % 30) end,
       g % 2 = 0,
       (array['simlam', 'car', 'siga-licenciamento', 'sisflora', 'equipamento', 'rede', 'siga-licenciamento'])[1 + g % 7],
       (array['lentidao', 'erro', 'acesso', 'erro', 'equipamento', 'rede', 'erro'])[1 + g % 7],
       case when g % 10 >= 2 then 'Resolvido no teste de desempenho.' end
  from generate_series(1, 5000) g;

insert into public.chamado_eventos (chamado_id, tipo, status, autor_nome, criado_em)
select id, 'aberto', 'aberto', solicitante, aberto_em from public.chamados where id like 'PERF-%';
insert into public.chamado_eventos (chamado_id, tipo, status, detalhe, autor_nome, criado_em)
select id, 'status', 'resolvido', solucao, responsavel, resolvido_em from public.chamados where id like 'PERF-%' and status = 'resolvido';

insert into public.atendimentos (id, perfil, intencao, servico_id, tipo_problema, fonte, perguntas, desfecho, chamado_id, iniciado_em, atualizado_em, encerrado_em)
select ('00000000-0000-4000-b000-' || lpad(substr(id, 6)::text, 12, '0'))::uuid,
       case when interno then 'servidor' else 'externo' end,
       case servico_id when 'car' then 'pop_car' when 'equipamento' then 'hardware' when 'rede' then 'infraestrutura' else 'sistemas' end,
       servico_id, tipo_problema, 'ia', 2, 'chamado_aberto', id, aberto_em - interval '5 minutes', aberto_em, aberto_em
  from public.chamados where id like 'PERF-%';

commit;
