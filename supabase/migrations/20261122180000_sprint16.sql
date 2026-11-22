-- STI Atende: Sprint 16
-- Base de conhecimento (procedimentos oficiais cadastrados pela STI) e o "Sistema afetado" no chamado.
-- A base começa vazia: o agente só orienta com procedimento cadastrado, com a fonte oficial.
-- Segue o padrão do projeto: RLS ligado e SEM políticas. Só o servidor (chave secreta) lê e grava.

create table public.procedimentos (
  id             uuid primary key default gen_random_uuid(),
  -- Procedimento do sistema principal (ex.: SIGA) vale para todos os módulos dele.
  servico_id     text not null references public.catalogo_servicos (id) on delete restrict,
  titulo         text not null check (char_length(titulo) between 3 and 120),
  -- Mensagens de erro ou palavras que disparam o procedimento.
  gatilhos       text[] not null check (cardinality(gatilhos) between 1 and 30),
  passos         text[] not null check (cardinality(passos) between 1 and 15),
  -- Documento oficial de origem (ex.: "POP CSTI nº 12"). Sem fonte, não é procedimento oficial.
  fonte          text not null check (char_length(fonte) between 3 and 200),
  publico        text[] not null default array['externo', 'servidor', 'sti']
                 check (cardinality(publico) >= 1 and publico <@ array['externo', 'servidor', 'sti']),
  ativo          boolean not null default true,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null
);

create index procedimentos_servico_idx on public.procedimentos (servico_id);

alter table public.procedimentos enable row level security;

-- Sistema afetado (serviço do catálogo). Chamados antigos ficam sem ("não informado").
alter table public.chamados add column servico_id text references public.catalogo_servicos (id) on delete set null;

create index chamados_servico_idx on public.chamados (servico_id);
