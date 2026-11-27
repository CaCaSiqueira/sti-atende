-- STI Atende: REVERSÃO da migração da Sprint 24 (20261126120000_sprint24.sql). SÓ PARA ÚLTIMO CASO.
-- ATENÇÃO: apaga o histórico de versões dos procedimentos, os rastros do RAG, os eventos de segurança, os agregados
-- e a auditoria das consultas. Só rode com autorização expressa da responsável. Antes, desligue a IA externa
-- (bloqueio emergencial ou provedor "nenhum") e volte o código para a v1.18.0 SEM a chave do Gemini ativa
-- (a v1.18.0 envia o texto sem mascaramento). Os dados dos procedimentos (conteúdo) ficam como estão.
begin;
alter table public.auditoria_atendimento drop constraint auditoria_atendimento_evento_check;
delete from public.auditoria_atendimento where evento = 'chamada_ia';
alter table public.auditoria_atendimento add constraint auditoria_atendimento_evento_check
  check (evento in ('classificacao', 'decisao', 'acao_executada', 'acao_recusada', 'falha'));

drop trigger if exists parametros_auditoria_ia on public.parametros;
drop function if exists public.auditar_parametros_ia();
drop function if exists public.reter_eventos_seguranca(bigint[], text, uuid, boolean);
drop function if exists public.limpar_registros_ia(timestamptz);
delete from public.parametros where chave in ('retencao_eventos_ia', 'retencao_rastros_rag', 'ia_bloqueio_emergencial');

drop table if exists public.auditoria_consultas_ia;
drop function if exists public.impedir_alteracao_auditoria();
drop table if exists public.rag_rastros_diario;
drop table if exists public.eventos_seguranca_ia_diario;
drop table if exists public.eventos_seguranca_ia;
drop table if exists public.rag_rastros;

alter table public.chamados drop column if exists contexto_dados;
alter table public.atendimentos drop column if exists contexto_dados;

drop trigger if exists procedimentos_historico on public.procedimentos;
drop trigger if exists procedimentos_versionar on public.procedimentos;
drop function if exists public.registrar_versao_procedimento();
drop function if exists public.versionar_procedimento();
drop table if exists public.procedimentos_versoes;
alter table public.procedimentos
  drop column if exists envio_externo_permitido,
  drop column if exists classificacao_dado,
  drop column if exists publico_geral,
  drop column if exists tipo,
  drop column if exists versao;
commit;
