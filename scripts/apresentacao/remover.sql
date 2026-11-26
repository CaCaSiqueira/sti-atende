-- STI Atende: APAGA os dados fictícios da apresentação (e só eles). Rodar quando a responsável pedir.
begin;
delete from public.atendimentos where id::text like '00000000-0000-4000-a000-%';
delete from public.chamados where id ~ '^INC-9[0-9]{3}$';            -- leva junto histórico e classificação
-- Chamados de verdade que receberam uma categoria de exemplo (ex.: na apresentação ao vivo) ficam sem categoria.
update public.chamados set categoria_id = null, categoria_situacao = null, categoria_origem = null, categoria_confianca = null
 where categoria_id in ('falha-na-sincronizacao-do-car', 'erro-na-retificacao-do-car', 'usuario-bloqueado-ou-senha-expirada', 'erro-ao-emitir-licenca-siga', 'guia-florestal-nao-emitida-sisflora', 'lentidao-ou-indisponibilidade-do-sim', 'impressora-travada-ou-sem-toner', 'sem-internet-ou-rede-no-setor');
delete from public.categorias_problema where id in ('falha-na-sincronizacao-do-car', 'erro-na-retificacao-do-car', 'usuario-bloqueado-ou-senha-expirada', 'erro-ao-emitir-licenca-siga', 'guia-florestal-nao-emitida-sisflora', 'lentidao-ou-indisponibilidade-do-sim', 'impressora-travada-ou-sem-toner', 'sem-internet-ou-rede-no-setor');
-- Sprint 24: o histórico de versões dos procedimentos de exemplo vai junto (a tabela só existe depois dessa migração).
do $$ begin
  if to_regclass('public.procedimentos_versoes') is not null then
    delete from public.procedimentos_versoes where procedimento_id::text like '00000000-0000-4000-a000-%';
  end if;
end $$;
delete from public.procedimentos where id::text like '00000000-0000-4000-a000-%';
delete from public.parametros where chave = 'apresentacao';
commit;
