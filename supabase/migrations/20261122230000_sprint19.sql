-- STI Atende: Sprint 19
-- Categorias técnicas (cadastradas e validadas pela STI), a categoria atual de cada chamado (uma só, sugerida ou
-- validada) e o histórico de cada sugestão, confirmação e correção.
-- Começa vazia: nenhuma categoria é inventada e nenhum chamado antigo é classificado por suposição.
-- Segue o padrão do projeto: RLS ligado e SEM políticas. Só o servidor (chave secreta) lê e grava.

create table public.categorias_problema (
  id             text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  nome           text not null check (char_length(nome) between 3 and 80),
  -- Sistema do catálogo; vazio = vale para todos os sistemas. A do sistema principal vale para os módulos.
  servico_id     text references public.catalogo_servicos (id) on delete restrict,
  descricao      text check (char_length(descricao) <= 300),
  -- Palavras ou mensagens de erro que indicam a categoria.
  gatilhos       text[] not null check (cardinality(gatilhos) between 1 and 30),
  ativo          boolean not null default true,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null
);

alter table public.categorias_problema enable row level security;

-- Categoria atual do chamado: uma só (sem contar duas vezes), sugerida pelas regras ou validada pela STI.
alter table public.chamados
  add column categoria_id         text references public.categorias_problema (id) on delete set null,
  add column categoria_situacao   text check (categoria_situacao in ('sugerida', 'validada')),
  add column categoria_origem     text check (categoria_origem in ('regras', 'pessoa')),
  add column categoria_confianca  numeric(3, 2) check (categoria_confianca between 0 and 1),
  add constraint chamados_categoria_coerente check ((categoria_id is null) = (categoria_situacao is null));

create index chamados_categoria_idx on public.chamados (categoria_id);

-- Histórico: toda sugestão, confirmação, correção ou remoção, com a origem e quem fez.
create table public.classificacoes_chamado (
  id           bigint generated always as identity primary key,
  chamado_id   text not null references public.chamados (id) on delete cascade,
  categoria_id text references public.categorias_problema (id) on delete set null,
  acao         text not null check (acao in ('sugerida', 'validada', 'corrigida', 'removida')),
  origem       text not null check (origem in ('regras', 'pessoa')),
  confianca    numeric(3, 2) check (confianca between 0 and 1),
  -- Gatilho que casou (sugestão automática).
  termo        text check (char_length(termo) <= 120),
  autor_id     uuid references auth.users (id) on delete set null,
  autor_nome   text check (char_length(autor_nome) <= 120),
  criado_em    timestamptz not null default now()
);

create index classificacoes_chamado_idx on public.classificacoes_chamado (chamado_id, criado_em);

alter table public.classificacoes_chamado enable row level security;
