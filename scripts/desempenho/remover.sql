-- STI Atende: apaga os dados do TESTE DE DESEMPENHO (e só eles).
begin;
delete from public.atendimentos where id::text like '00000000-0000-4000-b000-%';
delete from public.chamados where id ~ '^PERF-[0-9]{4}$';   -- leva junto o histórico (chamado_eventos)
commit;
