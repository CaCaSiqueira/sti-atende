-- STI Atende: guarda uma CÓPIA dos dados de teste (schema copia_testes, invisível para o sistema) e apaga os testes.
-- Apaga: chamados de teste (com histórico, prints e classificação), atendimentos, conversas, auditoria e o procedimento de teste.
-- Os 2 arquivos de print continuam guardados no Storage (a cópia tem o caminho deles). Restaurar: inserir de volta da cópia.
begin;
create schema copia_testes;
revoke all on schema copia_testes from public, anon, authenticated;
create table copia_testes.chamados as select * from public.chamados;
create table copia_testes.chamado_eventos as select * from public.chamado_eventos;
create table copia_testes.chamado_anexos as select * from public.chamado_anexos;
create table copia_testes.classificacoes_chamado as select * from public.classificacoes_chamado;
create table copia_testes.atendimentos as select * from public.atendimentos;
create table copia_testes.conversas as select * from public.conversas;
create table copia_testes.auditoria_atendimento as select * from public.auditoria_atendimento;
create table copia_testes.procedimentos as select * from public.procedimentos;
alter table copia_testes.chamados enable row level security;
alter table copia_testes.chamado_eventos enable row level security;
alter table copia_testes.chamado_anexos enable row level security;
alter table copia_testes.classificacoes_chamado enable row level security;
alter table copia_testes.atendimentos enable row level security;
alter table copia_testes.conversas enable row level security;
alter table copia_testes.auditoria_atendimento enable row level security;
alter table copia_testes.procedimentos enable row level security;

delete from public.atendimentos where id in (select id from copia_testes.atendimentos);
delete from public.auditoria_atendimento where id in (select id from copia_testes.auditoria_atendimento);
delete from public.chamados where id in (select id from copia_testes.chamados);
delete from public.conversas where id in (select id from copia_testes.conversas);
delete from public.procedimentos where id in (select id from copia_testes.procedimentos);
commit;
