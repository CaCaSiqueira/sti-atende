-- STI Atende: Sprint 20
-- Registro das perguntas em linguagem natural da Inteligência de Chamados (só STI): quem perguntou, quando, como o
-- sistema entendeu (campos do formulário) e o resultado. SEM o texto da pergunta (pode ter nome de alguém).
-- Segue o padrão do projeto: RLS ligado e SEM políticas. Só o servidor (chave secreta) lê e grava.

create table public.consultas_inteligencia (
  id            bigint generated always as identity primary key,
  usuario_id    uuid references auth.users (id) on delete set null,
  -- Quem interpretou a pergunta.
  origem        text not null check (origem in ('ia', 'regras')),
  resultado     text not null check (resultado in ('respondida', 'nao_entendida', 'fora_do_escopo', 'falha')),
  -- Campos entendidos (medida, período, filtros). A busca por texto fica só como "sim/não".
  interpretacao jsonb not null default '{}' check (jsonb_typeof(interpretacao) = 'object'),
  duracao_ms    integer check (duracao_ms >= 0),
  criado_em     timestamptz not null default now()
);

create index consultas_inteligencia_criado_idx on public.consultas_inteligencia (criado_em desc);

alter table public.consultas_inteligencia enable row level security;
