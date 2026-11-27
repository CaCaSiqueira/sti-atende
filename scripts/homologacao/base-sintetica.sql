-- Base de conhecimento SINTÉTICA do ambiente de HOMOLOGAÇÃO (Sprint 24). Gerado por
-- scripts/homologacao/gerar-base-sintetica.ts a partir de testes/referencia/conjunto-v1.ts: não edite à mão.
-- TUDO FICTÍCIO. Pré-requisito: todas as migrações aplicadas no banco de homologação (inclusive a da Sprint 24).
-- Trava: recusa rodar num banco que já tem chamados (além dos 5 exemplos da migração inicial) ou conhecimento que não
-- seja sintético (proteção contra rodar na produção por engano). Rode uma vez, logo depois de criar o banco de
-- homologação. Os 5 exemplos da migração inicial (com nomes de pessoas) são retirados: o HML começa só com fictícios.
do $$
begin
  if exists (select 1 from public.chamados where id not in ('INC-0492', 'INC-0491', 'REQ-0102', 'INC-0490', 'INC-0489')) then
    raise exception 'Este banco já tem chamados: o script é só para o banco de homologação recém-criado.';
  end if;
  if exists (select 1 from public.procedimentos where classificacao_dado not in ('sintetico', 'teste', 'demonstracao')) then
    raise exception 'Este banco tem conhecimento que não é sintético: o script é só para o banco de homologação.';
  end if;
end $$;

delete from public.chamados where id in ('INC-0492', 'INC-0491', 'REQ-0102', 'INC-0490', 'INC-0489');

insert into public.procedimentos
  (servico_id, titulo, gatilhos, passos, fonte, publico, ativo, tipo, publico_geral, classificacao_dado, envio_externo_permitido)
values
  ('simlam', 'Tela branca ao abrir processo no SIMLAM (fictício)', array['tela branca', 'pagina em branco']::text[], array['Feche todas as abas do SIMLAM.', 'Limpe o cache do navegador (Ctrl+Shift+Del).', 'Abra o processo de novo.']::text[], 'POP FICTÍCIO 101', array['externo', 'servidor', 'sti']::text[], true, 'pop', false, 'sintetico', true),
  ('sisflora', 'Senha expirada no SISFLORA (fictício)', array['senha expirada', 'senha vencida']::text[], array['Acesse a opção Esqueci a senha.', 'Siga o link enviado ao e-mail cadastrado.']::text[], 'POP FICTÍCIO 202', array['externo', 'servidor', 'sti']::text[], true, 'pop', false, 'sintetico', true),
  ('simlam', 'Erro interno 500 no SIMLAM: só equipe (fictício)', array['erro 500', 'erro interno']::text[], array['Verificar o serviço de filas no servidor de aplicação (procedimento interno).']::text[], 'POP FICTÍCIO 303 (uso interno)', array['servidor', 'sti']::text[], true, 'pop', false, 'sintetico', true),
  ('siga', 'Usuário bloqueado no SIGA (fictício)', array['usuario bloqueado', 'conta bloqueada']::text[], array['Aguarde 30 minutos: o bloqueio por tentativas é liberado sozinho.', 'Use a opção Esqueci minha senha na tela de entrada.']::text[], 'POP FICTÍCIO 404', array['externo', 'servidor', 'sti']::text[], true, 'pop', false, 'sintetico', true),
  ('simlam', 'Erro ERR-FIC-4821 ao assinar documento no SIMLAM (fictício)', array['ERR-FIC-4821']::text[], array['Aguarde 15 minutos: o serviço fictício de assinatura reinicia sozinho.', 'Assine de novo pelo botão “Assinar novamente”.']::text[], 'POP FICTÍCIO 4821', array['externo', 'servidor', 'sti']::text[], true, 'pop', false, 'sintetico', true),
  ('siga-licenciamento', 'Licença não gera boleto no SIGA Licenciamento (fictício)', array['boleto nao gerado', 'nao gera boleto']::text[], array['Confira se todas as etapas do requerimento estão concluídas.', 'Gere o boleto de novo pela aba Pagamentos.']::text[], 'POP FICTÍCIO 505', array['externo', 'servidor', 'sti']::text[], true, 'pop', false, 'sintetico', true),
  ('simlam', 'Tela branca no SIMLAM: roteiro de DEMONSTRAÇÃO (fictício)', array['tela branca']::text[], array['Passo de demonstração: recarregue a página.']::text[], 'POP DEMONSTRAÇÃO 1', array['externo', 'servidor', 'sti']::text[], true, 'pop', false, 'demonstracao', true);
