-- STI Atende: Sprint 13
-- Conversa com estado no servidor (o agente lembra o que já perguntou e só aceita as ações que ofereceu)
-- e auditoria das decisões e operações do agente.
-- Segue o padrão do projeto: RLS ligado e SEM políticas. Só o servidor (chave secreta) lê e grava.

create table public.conversas (
  id            uuid primary key default gen_random_uuid(),
  -- Dono da conversa: só ele pode continuá-la ou executar as ações oferecidas.
  usuario_id    uuid references auth.users (id) on delete cascade,
  perfil        text check (perfil in ('externo', 'servidor', 'sti')),
  -- livre | aguardando_rp | pop_car | orientado | concluido | processando (trava contra clique duplo)
  estado        text not null default 'livre' check (char_length(estado) <= 40),
  -- Dados já coletados (intenção, setor, relato, ações oferecidas, protocolo...): o agente não pergunta de novo.
  contexto      jsonb not null default '{}'::jsonb,
  criada_em     timestamptz not null default now(),
  atualizada_em timestamptz not null default now()
);

create index conversas_usuario_idx on public.conversas (usuario_id, atualizada_em desc);

alter table public.conversas enable row level security;

-- Auditoria: o que o agente entendeu, o que decidiu e o que executou (ou recusou). Sem o texto da mensagem.
create table public.auditoria_atendimento (
  id          bigint generated always as identity primary key,
  conversa_id uuid references public.conversas (id) on delete set null,
  usuario_id  uuid references auth.users (id) on delete set null,
  evento      text not null check (evento in ('classificacao', 'decisao', 'acao_executada', 'acao_recusada', 'falha')),
  detalhe     jsonb not null default '{}'::jsonb,
  criado_em   timestamptz not null default now()
);

create index auditoria_conversa_idx on public.auditoria_atendimento (conversa_id, criado_em);
create index auditoria_criado_idx on public.auditoria_atendimento (criado_em desc);

alter table public.auditoria_atendimento enable row level security;
