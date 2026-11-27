-- Sprint 24.2 (auditoria AppSec, achado A-10; ASVS V16.3.1 e V16.3.2): eventos de segurança da APLICAÇÃO
-- (login, MFA, troca de senha, acesso negado). Os da IA continuam em eventos_seguranca_ia.
-- Sem dado pessoal: só o id da conta, o perfil, a rota, o método e o IP pseudonimizado (HMAC feito no servidor,
-- irreversível sem a chave). Nunca e-mail, senha, código do MFA ou texto de mensagem.
-- Só adiciona: nenhuma tabela existente muda. Aplicar ANTES do código da Sprint 24.2 (com a da Sprint 24).

create table public.eventos_seguranca_app (
  id         bigint generated always as identity primary key,
  criado_em  timestamptz not null default now(),
  tipo       text not null check (tipo in (
               'login_sucesso', 'login_falha', 'login_bloqueado', 'logout',
               'mfa_inscricao', 'mfa_verificado', 'mfa_falha',
               'senha_trocada', 'senha_troca_falha', 'acesso_negado')),
  -- Sem chave estrangeira: o registro sobrevive à exclusão da conta (como na auditoria da Sprint 24).
  usuario_id uuid,
  perfil     text check (perfil in ('externo', 'servidor', 'sti')),
  rota       text check (char_length(rota) <= 200),
  metodo     text check (metodo in ('GET', 'POST', 'PUT', 'PATCH', 'DELETE')),
  ip_hash    text check (ip_hash ~ '^[0-9a-f]{16,64}$'),
  detalhe    jsonb not null default '{}'::jsonb check (jsonb_typeof(detalhe) = 'object' and pg_column_size(detalhe) <= 2000)
);

comment on table public.eventos_seguranca_app is
  'Eventos de segurança da aplicação (Sprint 24.2): login, MFA, troca de senha e acesso negado. Sem dado pessoal; IP pseudonimizado. Retenção em parametros.retencao_eventos_app.';

create index eventos_seguranca_app_criado_em on public.eventos_seguranca_app (criado_em);
create index eventos_seguranca_app_tipo_criado_em on public.eventos_seguranca_app (tipo, criado_em);

alter table public.eventos_seguranca_app enable row level security;

-- Registro íntegro: o servidor insere, lê e apaga os vencidos (retenção); ninguém altera um registro.
create function public.impedir_alteracao_evento_app() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Evento de segurança da aplicação não pode ser alterado.';
end;
$$;

create trigger eventos_seguranca_app_sem_alteracao before update on public.eventos_seguranca_app
  for each row execute function public.impedir_alteracao_evento_app();

-- Retenção (a validar com a política institucional), como os eventos da IA.
insert into public.parametros (chave, valor, descricao) values
  ('retencao_eventos_app', '{"dias": 90}',
   'Dias que os eventos de segurança da aplicação (login, MFA, troca de senha, acesso negado) ficam guardados.')
on conflict (chave) do nothing;

-- Defesa em profundidade: além do RLS sem políticas, o navegador não tem nenhum privilégio.
revoke all on public.eventos_seguranca_app from anon, authenticated;
revoke all on function public.impedir_alteracao_evento_app() from public, anon, authenticated;
