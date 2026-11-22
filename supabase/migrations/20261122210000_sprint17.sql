-- STI Atende: Sprint 17
-- Modelo analítico da Inteligência de Chamados:
-- 1) o chamado guarda o tipo de erro, a mensagem de erro e a conversa de origem (evita contar duas vezes);
-- 2) cada atendimento do agente (um assunto dentro da conversa) fica registrado com o desfecho;
-- 3) parâmetros das regras (recorrência), configuráveis.
-- Segue o padrão do projeto: RLS ligado e SEM políticas. Só o servidor (chave secreta) lê e grava.

alter table public.chamados
  add column tipo_problema text check (tipo_problema in ('acesso', 'erro', 'lentidao', 'indisponivel', 'duvida', 'equipamento', 'rede', 'outro')),
  add column mensagem_erro text check (char_length(mensagem_erro) <= 500),
  add column conversa_id   uuid references public.conversas (id) on delete set null;

create index chamados_conversa_idx on public.chamados (conversa_id);

create table public.atendimentos (
  id              uuid primary key default gen_random_uuid(),
  conversa_id     uuid references public.conversas (id) on delete set null,
  perfil          text check (perfil in ('externo', 'servidor', 'sti')),
  intencao        text check (intencao in ('pop_car', 'infraestrutura', 'hardware', 'sistemas', 'desconhecido')),
  servico_id      text references public.catalogo_servicos (id) on delete set null,
  tipo_problema   text check (tipo_problema in ('acesso', 'erro', 'lentidao', 'indisponivel', 'duvida', 'equipamento', 'rede', 'outro')),
  -- Quem interpretou a mensagem.
  fonte           text check (fonte in ('ia', 'regras')),
  -- Perguntas de esclarecimento feitas pelo agente (sistema, módulo, mensagem de erro, RP).
  perguntas       integer not null default 0 check (perguntas >= 0),
  -- "Abandonado" não é gravado: é um atendimento em andamento parado há mais tempo que o parâmetro.
  desfecho        text not null default 'em_andamento'
                  check (desfecho in ('em_andamento', 'chamado_aberto', 'resolvido_procedimento', 'orientado', 'cancelado', 'sincronizacao_car')),
  procedimento_id uuid references public.procedimentos (id) on delete set null,
  chamado_id      text references public.chamados (id) on delete set null,
  iniciado_em     timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  encerrado_em    timestamptz,
  -- Um chamado nasce de no máximo um atendimento: não conta duas vezes.
  constraint atendimentos_chamado_unico unique (chamado_id)
);

create index atendimentos_iniciado_idx on public.atendimentos (iniciado_em desc);
create index atendimentos_conversa_idx on public.atendimentos (conversa_id);

alter table public.atendimentos enable row level security;

create table public.parametros (
  chave          text primary key check (chave ~ '^[a-z_]{2,40}$'),
  valor          jsonb not null,
  descricao      text,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null
);

alter table public.parametros enable row level security;

insert into public.parametros (chave, valor, descricao) values
  ('recorrencia', '{"minimo": 3, "dias": 30}',
   'Problema recorrente: mínimo de chamados do mesmo sistema e tipo de erro dentro da janela de dias.'),
  ('abandono', '{"horas": 24}',
   'Atendimento do agente sem desfecho e parado há mais que estas horas conta como abandonado.');
