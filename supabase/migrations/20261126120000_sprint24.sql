-- STI Atende: Sprint 24 (RAG funcional com AI Guardrails)
-- Só acrescenta: a v1.18.0 continua funcionando com o banco migrado. Registros antigos ficam "não informado".
-- 1) Base de conhecimento: versão, tipo, público geral, classificação do dado e envio ao provedor externo, e o
--    histórico de versões gravado pelo próprio banco a cada mudança.
-- 2) Rastro da recuperação (RAG) e eventos de segurança da IA, sem textos originais, com retenção configurável
--    (90 dias), agregados anonimizados preservados na limpeza e retenção excepcional autorizada.
-- 3) Auditoria das consultas e mudanças administrativas; bloqueio emergencial da IA; contexto dos dados (real ou
--    demonstração) nos atendimentos e chamados; evento chamada_ia na auditoria do atendimento.
-- Padrão do projeto: RLS ligado e SEM políticas; funções sem acesso pelo navegador.
-- Revisão técnica (27/11/2026): funções com search_path vazio e nomes qualificados; só a retenção excepcional é
-- SECURITY DEFINER (precisa ler o perfil em auth.users); limpeza atômica e com trava (sem dupla contagem); chave dos
-- agregados igual às dimensões agrupadas; responsável obrigatório e identidade preservada nos registros de auditoria;
-- mudanças de parâmetros da IA auditadas pelo próprio banco; auditoria administrativa sem alteração nem exclusão.

-- ---------------------------------------------------------------------------------------------------------------
-- 1) Base de conhecimento
-- ---------------------------------------------------------------------------------------------------------------
alter table public.procedimentos
  add column versao                  integer not null default 1 check (versao >= 1),
  add column tipo                    text not null default 'nao_informado'
             check (tipo in ('pop', 'artigo_tecnico', 'manual', 'orientacao_tecnica', 'incidente_conhecido', 'regra_negocio', 'nao_informado')),
  -- Sem perfil identificado, só o que estiver marcado como público geral (bloqueio por padrão).
  add column publico_geral           boolean not null default false,
  -- Real, teste, sintético ou demonstração: atendimento real não recebe conhecimento de demonstração e vice-versa.
  add column classificacao_dado      text not null default 'nao_informado'
             check (classificacao_dado in ('real', 'teste', 'sintetico', 'demonstracao', 'nao_informado')),
  -- Pode ir a um provedor de IA externo? Padrão: não (só exibição literal).
  add column envio_externo_permitido boolean not null default false;

create table public.procedimentos_versoes (
  procedimento_id         uuid not null references public.procedimentos (id) on delete restrict,
  versao                  integer not null check (versao >= 1),
  servico_id              text not null,
  titulo                  text not null,
  gatilhos                text[] not null,
  passos                  text[] not null,
  fonte                   text not null,
  publico                 text[] not null,
  ativo                   boolean not null,
  tipo                    text not null,
  publico_geral           boolean not null,
  classificacao_dado      text not null,
  envio_externo_permitido boolean not null,
  registrado_em           timestamptz not null default now(),
  -- Sem chave estrangeira de propósito: a identidade de quem alterou fica no histórico mesmo se a conta sair.
  registrado_por          uuid,
  primary key (procedimento_id, versao)
);

alter table public.procedimentos_versoes enable row level security;

-- A versão é do banco: o aplicativo não consegue escolher nem voltar o número.
create function public.versionar_procedimento() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.versao := 1;
    return new;
  end if;
  if (new.servico_id, new.titulo, new.gatilhos, new.passos, new.fonte, new.publico, new.ativo, new.tipo, new.publico_geral, new.classificacao_dado, new.envio_externo_permitido)
     is not distinct from
     (old.servico_id, old.titulo, old.gatilhos, old.passos, old.fonte, old.publico, old.ativo, old.tipo, old.publico_geral, old.classificacao_dado, old.envio_externo_permitido) then
    new.versao := old.versao;
  else
    new.versao := old.versao + 1;
  end if;
  return new;
end;
$$;

create function public.registrar_versao_procedimento() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.versao <> old.versao then
    insert into public.procedimentos_versoes
      (procedimento_id, versao, servico_id, titulo, gatilhos, passos, fonte, publico, ativo, tipo, publico_geral, classificacao_dado, envio_externo_permitido, registrado_em, registrado_por)
    values
      (new.id, new.versao, new.servico_id, new.titulo, new.gatilhos, new.passos, new.fonte, new.publico, new.ativo, new.tipo, new.publico_geral, new.classificacao_dado, new.envio_externo_permitido, now(), new.atualizado_por);
  end if;
  return null;
end;
$$;

revoke all on function public.versionar_procedimento() from public, anon, authenticated;
revoke all on function public.registrar_versao_procedimento() from public, anon, authenticated;

create trigger procedimentos_versionar before insert or update on public.procedimentos
  for each row execute function public.versionar_procedimento();
create trigger procedimentos_historico after insert or update on public.procedimentos
  for each row execute function public.registrar_versao_procedimento();

-- Versão 1 dos procedimentos que já existem.
insert into public.procedimentos_versoes
  (procedimento_id, versao, servico_id, titulo, gatilhos, passos, fonte, publico, ativo, tipo, publico_geral, classificacao_dado, envio_externo_permitido, registrado_em, registrado_por)
select id, 1, servico_id, titulo, gatilhos, passos, fonte, publico, ativo, tipo, publico_geral, classificacao_dado, envio_externo_permitido, atualizado_em, atualizado_por
from public.procedimentos;

-- Os 3 procedimentos FICTÍCIOS da apresentação (identificadores fixos do script scripts/apresentacao) passam a ser
-- conhecimento de demonstração. Só metadados: o conteúdo não muda. Os demais ficam "não informado".
update public.procedimentos
   set classificacao_dado = 'demonstracao', envio_externo_permitido = true
 where id in ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000003');

-- ---------------------------------------------------------------------------------------------------------------
-- 2) Contexto dos dados nos atendimentos e chamados (indicadores de demonstração separados dos operacionais)
-- ---------------------------------------------------------------------------------------------------------------
alter table public.atendimentos
  add column contexto_dados text not null default 'nao_informado' check (contexto_dados in ('real', 'demonstracao', 'nao_informado'));
alter table public.chamados
  add column contexto_dados text not null default 'nao_informado' check (contexto_dados in ('real', 'demonstracao', 'nao_informado'));

-- ---------------------------------------------------------------------------------------------------------------
-- 3) Rastro da recuperação (RAG): consulta e contexto MASCARADOS, candidatos, versões, provedor, modelo, tempos
-- ---------------------------------------------------------------------------------------------------------------
create table public.rag_rastros (
  id                 uuid primary key default gen_random_uuid(),
  criado_em          timestamptz not null default now(),
  conversa_id        uuid references public.conversas (id) on delete set null,
  atendimento_id     uuid references public.atendimentos (id) on delete set null,
  perfil             text check (perfil in ('externo', 'servidor', 'sti')),
  contexto_dados     text not null check (contexto_dados in ('real', 'demonstracao')),
  consulta_mascarada text check (char_length(consulta_mascarada) <= 1000),
  servico_id         text,
  -- [{id, versao, tipo, pontos, termo, aproximado}]
  candidatos         jsonb not null default '[]'::jsonb,
  -- [{id, regra}]: o que a autorização tirou ANTES da pontuação
  bloqueados         jsonb not null default '[]'::jsonb,
  selecionado        jsonb,
  enviados_ao_modelo jsonb not null default '[]'::jsonb,
  tarefa             text,
  provedor           text,
  modelo             text,
  politica           text,
  versao_politica    text,
  tipo_resposta      text not null check (tipo_resposta in ('fundamentada', 'procedimento_literal', 'sem_conhecimento_recuperado', 'pedido_informacao',
                                                            'ausencia_conhecimento', 'falha_tecnica', 'modelo_indisponivel', 'encaminhamento_humano')),
  -- {aprovada, regras: [...]}: resultado da validação da saída
  validacao          jsonb not null default '{}'::jsonb,
  contexto_hash      text check (char_length(contexto_hash) <= 80),
  contexto_trecho    text check (char_length(contexto_trecho) <= 1000),
  tempos             jsonb not null default '{}'::jsonb,
  tokens_entrada     integer,
  tokens_saida       integer
);

create index rag_rastros_criado_idx on public.rag_rastros (criado_em desc);
create index rag_rastros_conversa_idx on public.rag_rastros (conversa_id);

alter table public.rag_rastros enable row level security;

-- ---------------------------------------------------------------------------------------------------------------
-- 4) Eventos de segurança da IA (guardrails), SEM valores originais
-- ---------------------------------------------------------------------------------------------------------------
create table public.eventos_seguranca_ia (
  id                      bigint generated always as identity primary key,
  criado_em               timestamptz not null default now(),
  -- Identificador da interação: a conversa do chat ou um identificador novo fora dele.
  interacao_id            uuid not null,
  conversa_id             uuid references public.conversas (id) on delete set null,
  perfil                  text check (perfil in ('externo', 'servidor', 'sti')),
  contexto_dados          text not null default 'real' check (contexto_dados in ('real', 'demonstracao')),
  camada                  text not null check (camada in ('entrada', 'escopo', 'recuperacao', 'operacional', 'saida', 'acao', 'conhecimento')),
  regra                   text not null check (regra ~ '^[A-Z]{3}-[A-Z-]{2,20}$'),
  versao_politica         text not null check (char_length(versao_politica) <= 40),
  acao                    text not null check (acao in ('permitir', 'mascarar', 'alertar', 'redirecionar', 'bloquear', 'exigir_confirmacao', 'exigir_aprovacao_humana')),
  resultado               text not null check (resultado in ('mascarado', 'alertado', 'redirecionado', 'bloqueado', 'recusado')),
  motivo                  text check (char_length(motivo) <= 120),
  severidade              text not null check (severidade in ('baixa', 'media', 'alta', 'critica')),
  tarefa                  text,
  provedor                text,
  modelo                  text,
  -- Tipos, contagens e códigos: nunca o texto da mensagem nem o valor mascarado.
  detalhe                 jsonb not null default '{}'::jsonb,
  -- Marcado depois pela STI (Guardrails Monitor, Sprint 25).
  falso_positivo          boolean,
  -- Evidência de incidente de segurança: fica fora da limpeza, com motivo e autorização registrados.
  retencao_excepcional    boolean not null default false,
  retencao_motivo         text check (char_length(retencao_motivo) <= 300),
  -- Sem chave estrangeira de propósito: quem autorizou continua identificado mesmo se a conta sair.
  retencao_autorizada_por uuid,
  retencao_autorizada_em  timestamptz,
  constraint eventos_retencao_com_motivo check (
    not retencao_excepcional or (retencao_motivo is not null and retencao_autorizada_em is not null and retencao_autorizada_por is not null)
  )
);

create index eventos_seguranca_criado_idx on public.eventos_seguranca_ia (criado_em desc);
create index eventos_seguranca_regra_idx on public.eventos_seguranca_ia (regra, criado_em desc);

alter table public.eventos_seguranca_ia enable row level security;

-- Agregados anonimizados (por dia, sem conversa e sem perfil): ficam depois da limpeza.
create table public.eventos_seguranca_ia_diario (
  dia             date not null,
  camada          text not null,
  regra           text not null,
  acao            text not null,
  resultado       text not null,
  severidade      text not null,
  contexto_dados  text not null,
  provedor        text not null default '',
  versao_politica text not null,
  total           integer not null check (total >= 0),
  -- A chave tem TODAS as dimensões agrupadas na limpeza: um grupo vira uma linha só, sem conflito entre grupos.
  primary key (dia, camada, regra, acao, resultado, severidade, contexto_dados, provedor, versao_politica)
);

alter table public.eventos_seguranca_ia_diario enable row level security;

create table public.rag_rastros_diario (
  dia            date not null,
  tipo_resposta  text not null,
  contexto_dados text not null,
  provedor       text not null default '',
  total          integer not null check (total >= 0),
  primary key (dia, tipo_resposta, contexto_dados, provedor)
);

alter table public.rag_rastros_diario enable row level security;

-- ---------------------------------------------------------------------------------------------------------------
-- 5) Auditoria das consultas e mudanças administrativas (quem consultou ou mudou os registros e o bloqueio)
-- ---------------------------------------------------------------------------------------------------------------
create table public.auditoria_consultas_ia (
  id         bigint generated always as identity primary key,
  criado_em  timestamptz not null default now(),
  -- Sem chave estrangeira de propósito: o responsável continua identificado mesmo se a conta sair.
  usuario_id uuid,
  recurso    text not null check (recurso in ('eventos_seguranca', 'rastros_rag', 'bloqueio_ia', 'retencao_excepcional', 'limpeza', 'parametros')),
  acao       text not null check (acao in ('consultar', 'ligar', 'desligar', 'reter', 'liberar', 'limpar', 'alterar')),
  -- Filtros e contagens; sem dados pessoais.
  detalhe    jsonb not null default '{}'::jsonb
);

create index auditoria_consultas_ia_criado_idx on public.auditoria_consultas_ia (criado_em desc);

alter table public.auditoria_consultas_ia enable row level security;

-- A auditoria administrativa só recebe registros novos: não pode ser alterada nem apagada (nem pelo servidor).
create function public.impedir_alteracao_auditoria() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'A auditoria administrativa da IA não pode ser alterada nem apagada.';
end;
$$;

create trigger auditoria_consultas_ia_somente_insercao before update or delete on public.auditoria_consultas_ia
  for each row execute function public.impedir_alteracao_auditoria();

-- ---------------------------------------------------------------------------------------------------------------
-- 6) Parâmetros: retenção (configurável) e bloqueio emergencial da IA (desligado)
-- ---------------------------------------------------------------------------------------------------------------
insert into public.parametros (chave, valor, descricao) values
  ('retencao_eventos_ia', '{"dias": 90}',
   'Dias que os eventos de segurança da IA ficam guardados (a validar com a política institucional de retenção).'),
  ('retencao_rastros_rag', '{"dias": 90}',
   'Dias que os rastros da recuperação (RAG) ficam guardados (a validar com a política institucional de retenção).'),
  ('ia_bloqueio_emergencial', '{"ativo": false, "motivo": null, "desde": null}',
   'Bloqueio emergencial da IA (AI Kill Switch): ligado, nenhuma chamada a modelo sai e o atendimento segue sem IA.')
on conflict (chave) do nothing;

-- ---------------------------------------------------------------------------------------------------------------
-- 7) Funções do servidor: limpeza com agregados e retenção excepcional (sem acesso pelo navegador)
-- ---------------------------------------------------------------------------------------------------------------
create function public.limpar_registros_ia(p_agora timestamptz default now()) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  d_eventos integer;
  d_rastros integer;
  n_eventos integer;
  n_rastros integer;
begin
  -- Uma limpeza por vez: outra execução simultânea sai sem fazer nada (evita trabalho dobrado).
  if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtext('sti_atende.limpar_registros_ia')) then
    return jsonb_build_object('executada', false, 'motivo', 'outra_limpeza_em_andamento');
  end if;

  select greatest(1, coalesce((valor->>'dias')::int, 90)) into d_eventos from public.parametros where chave = 'retencao_eventos_ia';
  select greatest(1, coalesce((valor->>'dias')::int, 90)) into d_rastros from public.parametros where chave = 'retencao_rastros_rag';
  d_eventos := coalesce(d_eventos, 90);
  d_rastros := coalesce(d_rastros, 90);

  -- Agrega exatamente o que foi apagado, no mesmo comando: um registro só conta uma vez, mesmo com execuções
  -- simultâneas (o segundo DELETE não devolve o que o primeiro já apagou).
  with apagados as (
    delete from public.eventos_seguranca_ia
     where criado_em < p_agora - make_interval(days => d_eventos) and not retencao_excepcional
    returning criado_em, camada, regra, acao, resultado, severidade, contexto_dados, provedor, versao_politica
  ), grupos as (
    select (criado_em at time zone 'America/Cuiaba')::date as dia, camada, regra, acao, resultado, severidade, contexto_dados,
           coalesce(provedor, '') as provedor, versao_politica, count(*)::int as total
      from apagados
     group by 1, 2, 3, 4, 5, 6, 7, 8, 9
  ), gravados as (
    insert into public.eventos_seguranca_ia_diario (dia, camada, regra, acao, resultado, severidade, contexto_dados, provedor, versao_politica, total)
    select dia, camada, regra, acao, resultado, severidade, contexto_dados, provedor, versao_politica, total from grupos
    on conflict (dia, camada, regra, acao, resultado, severidade, contexto_dados, provedor, versao_politica)
    do update set total = public.eventos_seguranca_ia_diario.total + excluded.total
    returning 1
  )
  select coalesce(sum(total), 0)::int into n_eventos from grupos;

  with apagados as (
    delete from public.rag_rastros where criado_em < p_agora - make_interval(days => d_rastros)
    returning criado_em, tipo_resposta, contexto_dados, provedor
  ), grupos as (
    select (criado_em at time zone 'America/Cuiaba')::date as dia, tipo_resposta, contexto_dados, coalesce(provedor, '') as provedor, count(*)::int as total
      from apagados
     group by 1, 2, 3, 4
  ), gravados as (
    insert into public.rag_rastros_diario (dia, tipo_resposta, contexto_dados, provedor, total)
    select dia, tipo_resposta, contexto_dados, provedor, total from grupos
    on conflict (dia, tipo_resposta, contexto_dados, provedor)
    do update set total = public.rag_rastros_diario.total + excluded.total
    returning 1
  )
  select coalesce(sum(total), 0)::int into n_rastros from grupos;

  insert into public.auditoria_consultas_ia (usuario_id, recurso, acao, detalhe)
  values (null, 'limpeza', 'limpar', jsonb_build_object('eventos_apagados', n_eventos, 'rastros_apagados', n_rastros, 'dias_eventos', d_eventos, 'dias_rastros', d_rastros));

  return jsonb_build_object('executada', true, 'eventos_apagados', n_eventos, 'rastros_apagados', n_rastros, 'dias_eventos', d_eventos, 'dias_rastros', d_rastros);
end;
$$;

-- SECURITY DEFINER só aqui: precisa conferir em auth.users que quem autoriza é da STI.
create function public.reter_eventos_seguranca(p_ids bigint[], p_motivo text, p_usuario uuid, p_reter boolean default true) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if p_usuario is null or not exists (
    select 1 from auth.users u where u.id = p_usuario and coalesce(u.raw_app_meta_data->>'perfil', '') in ('sti', 'interno')
  ) then
    raise exception 'A retenção excepcional só pode ser autorizada por uma pessoa identificada da equipe da STI.';
  end if;
  if p_reter and (p_motivo is null or char_length(trim(p_motivo)) < 10) then
    raise exception 'Informe o motivo da retenção excepcional (incidente de segurança), com pelo menos 10 letras.';
  end if;
  update public.eventos_seguranca_ia
     set retencao_excepcional    = p_reter,
         retencao_motivo         = case when p_reter then left(trim(p_motivo), 300) end,
         retencao_autorizada_por = case when p_reter then p_usuario end,
         retencao_autorizada_em  = case when p_reter then now() end
   where id = any (p_ids);
  get diagnostics n = row_count;
  insert into public.auditoria_consultas_ia (usuario_id, recurso, acao, detalhe)
  values (p_usuario, 'retencao_excepcional', case when p_reter then 'reter' else 'liberar' end,
          jsonb_build_object('eventos', n, 'ids', to_jsonb(p_ids), 'motivo', case when p_reter then left(trim(p_motivo), 300) end));
  return n;
end;
$$;

-- Mudanças nos parâmetros da IA (bloqueio emergencial e retenção) ficam auditadas pelo próprio banco, venham da tela da
-- STI ou de um comando direto. Ligar o bloqueio exige motivo; o responsável é quem gravou (atualizado_por).
create function public.auditar_parametros_ia() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.chave = 'ia_bloqueio_emergencial' then
    if coalesce((new.valor->>'ativo')::boolean, false) and coalesce(trim(new.valor->>'motivo'), '') = '' then
      raise exception 'Informe o motivo para ligar o bloqueio emergencial da IA.';
    end if;
    insert into public.auditoria_consultas_ia (usuario_id, recurso, acao, detalhe)
    values (new.atualizado_por, 'bloqueio_ia', case when coalesce((new.valor->>'ativo')::boolean, false) then 'ligar' else 'desligar' end,
            jsonb_build_object('motivo', left(new.valor->>'motivo', 200)));
  elsif new.chave in ('retencao_eventos_ia', 'retencao_rastros_rag') then
    insert into public.auditoria_consultas_ia (usuario_id, recurso, acao, detalhe)
    values (new.atualizado_por, 'parametros', 'alterar',
            jsonb_build_object('chave', new.chave, 'de', case when tg_op = 'UPDATE' then old.valor end, 'para', new.valor));
  end if;
  return new;
end;
$$;

create trigger parametros_auditoria_ia after insert or update on public.parametros
  for each row when (new.chave in ('ia_bloqueio_emergencial', 'retencao_eventos_ia', 'retencao_rastros_rag'))
  execute function public.auditar_parametros_ia();

revoke all on function public.limpar_registros_ia(timestamptz) from public, anon, authenticated;
revoke all on function public.reter_eventos_seguranca(bigint[], text, uuid, boolean) from public, anon, authenticated;
revoke all on function public.auditar_parametros_ia() from public, anon, authenticated;
revoke all on function public.impedir_alteracao_auditoria() from public, anon, authenticated;

-- Defesa em profundidade: além do RLS sem políticas, o navegador não tem nenhum privilégio nas tabelas novas.
revoke all on public.procedimentos_versoes, public.rag_rastros, public.eventos_seguranca_ia, public.eventos_seguranca_ia_diario,
              public.rag_rastros_diario, public.auditoria_consultas_ia from anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 8) Auditoria do atendimento: registro de cada chamada de IA (sem texto)
-- ---------------------------------------------------------------------------------------------------------------
alter table public.auditoria_atendimento drop constraint auditoria_atendimento_evento_check;
alter table public.auditoria_atendimento add constraint auditoria_atendimento_evento_check
  check (evento in ('classificacao', 'decisao', 'acao_executada', 'acao_recusada', 'falha', 'chamada_ia'));
