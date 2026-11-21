-- STI Atende: Sprint 9
-- Sincronização do CAR confiável e transparente:
-- 1. Regra de 24h atômica: consulta e registro numa só função, com trava por solicitante.
-- 2. Estados do pedido (solicitada, em processamento, concluída, falhou) e marca de simulação.
-- Segue o padrão do projeto: RLS ligado e SEM políticas. Só o servidor (chave secreta) usa.

-- Pedidos que já existiam nunca chamaram a integração real: ficam "solicitada" e marcados como simulação.
alter table public.car_sincronizacoes
  add column status        text not null default 'solicitada'
    check (status in ('solicitada', 'em_processamento', 'concluida', 'falhou')),
  -- true enquanto não houver resposta do serviço real do CAR (sem adaptador, é sempre simulação).
  add column simulacao     boolean not null default true,
  -- Protocolo devolvido pelo serviço do CAR: é o que torna o resultado rastreável.
  add column protocolo     text check (char_length(protocolo) <= 120),
  add column detalhe       text check (char_length(detalhe) <= 500),
  add column atualizada_em timestamptz not null default now(),
  -- "Concluída" só com protocolo do serviço e fora de simulação.
  add constraint car_concluida_rastreavel check (status <> 'concluida' or (protocolo is not null and not simulacao));

-- Pede uma sincronização respeitando "1 a cada 24h por solicitante".
-- A trava (pg_advisory_xact_lock) põe na fila os pedidos simultâneos do MESMO solicitante: o primeiro registra;
-- os seguintes, já com o registro do primeiro visível, são recusados e recebem a mesma próxima liberação.
-- Solicitantes diferentes não esperam um pelo outro.
create or replace function public.solicitar_sincronizacao_car(p_cliente_id text, p_janela_segundos integer default 86400)
returns table (aceita boolean, sincronizacao_id bigint, registrada_em timestamptz, libera_em timestamptz)
language plpgsql
set search_path = ''
as $$
declare
  v_id bigint;
  v_em timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('car:' || p_cliente_id, 0));

  select s.id, s.feita_em into v_id, v_em
    from public.car_sincronizacoes s
   where s.cliente_id = p_cliente_id
     and s.feita_em > now() - make_interval(secs => p_janela_segundos)
   order by s.feita_em desc
   limit 1;

  if found then
    return query select false, v_id, v_em, v_em + make_interval(secs => p_janela_segundos);
    return;
  end if;

  insert into public.car_sincronizacoes as s (cliente_id) values (p_cliente_id)
  returning s.id, s.feita_em into v_id, v_em;

  return query select true, v_id, v_em, v_em + make_interval(secs => p_janela_segundos);
end;
$$;

-- Só o servidor (service_role, chave secreta) pode chamar. O navegador (anon/authenticated) não.
revoke execute on function public.solicitar_sincronizacao_car(text, integer) from public, anon, authenticated;
grant execute on function public.solicitar_sincronizacao_car(text, integer) to service_role;
