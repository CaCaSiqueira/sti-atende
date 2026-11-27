# Revisão técnica da migração da Sprint 24

Arquivo: [`supabase/migrations/20261126120000_sprint24.sql`](../../supabase/migrations/20261126120000_sprint24.sql).

Revisão feita em 27/11/2026, a pedido da responsável, antes da aprovação definitiva.
- **Testada:** só no Postgres local (versão 16) e na verificação do GitHub (Postgres 17, a mesma versão da produção:
  17.11).
- **Não aplicada em produção** (não autorizado).

## 1. Resultado por item

| Item | O que foi revisado | O que mudou na revisão | Como foi testado |
|---|---|---|---|
| Funções `SECURITY DEFINER` | Só deve ter privilégio de dono quem precisa | **Só `reter_eventos_seguranca` ficou como DEFINER**, porque precisa ler o perfil em `auth.users`. Gravar versão, limpeza e auditoria passaram a rodar com os privilégios de quem chama | Testes de banco; o navegador não executa nenhuma função |
| `search_path` | Proteção contra objeto falso com o mesmo nome em outro esquema | Todas as funções com `search_path` vazio e nomes completos (`public.…`) | Migração aplica nos testes; funções executam |
| Permissões e RLS | Tabelas novas e funções | Além do RLS sem políticas, **`revoke all` das tabelas novas** para `anon` e `authenticated`; `revoke` de todas as funções | Teste: `anon` e `authenticated` recebem "permission denied" nas 6 tabelas e nas funções |
| Restrições de acesso | Quem lê os registros | Só o servidor (chave secreta), pela API da STI, com auditoria de cada consulta | Teste de rota só da STI; auditoria em memória e no banco |
| Integridade referencial | Chaves estrangeiras | Histórico de versões protege o procedimento (não pode ser apagado). **Quem alterou, quem autorizou e o responsável na auditoria ficam sem chave estrangeira de propósito**, para a identidade não sumir se a conta for removida | Teste: procedimento com histórico não pode ser apagado |
| Versionamento | Números de versão | O banco decide o número; salvar sem mudança não cria versão; o app não consegue escolher o número | Teste: **5 gravações em paralelo** viram as versões 2 a 6, sem repetição nem erro |
| Concorrência e duplicidade na limpeza | Duas limpezas ao mesmo tempo contavam o mesmo evento duas vezes | **Trava por transação** (a segunda sai sem fazer nada) e **apagar e agregar no mesmo comando** (o que já foi apagado não volta) | Teste: 3 limpezas simultâneas sobre 40 eventos vencidos; a soma dos agregados é 40, sem contagem dobrada |
| Chave dos agregados × dimensões agrupadas | A chave tinha 6 colunas e o agrupamento tinha 9; dois grupos podiam colidir e dar erro | **A chave passou a ter as 9 dimensões agrupadas** | Teste: dois grupos que só diferem na camada viram 2 linhas, sem erro |
| Retenção excepcional | Responsável e justificativa | Exige **pessoa identificada da STI** (conferida no banco) e motivo com pelo menos 10 letras; grava quem autorizou e quando; a auditoria guarda os eventos e o motivo | Testes: sem responsável → recusado; perfil externo → recusado; motivo curto → recusado; STI com motivo → aceito e identificado |
| Auditoria administrativa | Mudanças feitas fora da tela | **Gatilho no banco** audita bloqueio e retenção mesmo em comando direto; **ligar o bloqueio exige motivo**; a auditoria **não pode ser alterada nem apagada** | Testes: ligar sem motivo → recusado; ligar e desligar → 2 registros com responsável e motivo; alterar retenção → registro com antes e depois; update e delete na auditoria → recusados |
| Limpeza e retenção | Prazo configurável e agregados | Sem mudança de regra: 90 dias, configurável; agregados por dia, sem conversa nem perfil | Testes: só apaga o vencido; 200 dias → nada apagado; rastros viram agregado |
| Compatibilidade com a v1.18.0 | O código atual funcionando com o banco migrado | Só acrescenta. Colunas novas com padrão; a regra da auditoria só aceita um evento a mais | Os testes das sprints anteriores passam sobre o banco migrado. **Conferido em produção (leitura):** o nome da regra da auditoria (`auditoria_atendimento_evento_check`) é o que a migração espera, e nenhuma tabela, coluna ou parâmetro novo existe ainda |
| Impacto em registros existentes | O que muda nos dados | 3 procedimentos ganham classificação "demonstração" e envio externo (versão 2, conteúdo igual). 300 atendimentos e 217 chamados ficam "não informado" (números de 27/11, leitura). Coluna com padrão constante não reescreve a tabela | Teste com banco da Sprint 23 já com procedimentos |
| Backup e recuperação | Antes de aplicar | Ver §3 | — |
| Reversão segura | Volta ao estado anterior | Script atualizado com as funções e gatilhos novos | Aplicado num banco local com todas as migrações: removeu as estruturas, manteve o conteúdo dos procedimentos, e a migração voltou a aplicar |

## 2. Diagnóstico só de leitura em produção (27/11/2026)

Consultas só de leitura, com o mínimo de campos e sem dados pessoais (ver `docs/sprint-24/IMPACTO_E_EVIDENCIAS.md`,
etapa 10).

| Procedimento (id) | Serviço | Título | Fonte | Ativo | Passos | O que a migração muda |
|---|---|---|---|---|---|---|
| `…a000-000000000001` | SIGA | EXEMPLO (apresentação): usuário bloqueado ou senha expirada no SIGA | "Exemplo para apresentação – não é POP oficial" | Sim | 3 | Classificação "demonstração", envio externo permitido, versão 2. Texto igual |
| `…a000-000000000002` | SISFLORA | EXEMPLO (apresentação): guia florestal não emitida no SISFLORA | Idem | Sim | 3 | Idem |
| `…a000-000000000003` | SIMLAM | EXEMPLO (apresentação): SIMLAM lento ou não abre | Idem | Sim | 3 | Idem |

- São **os únicos 3 procedimentos** da produção.
- Os 3 passam pelos detectores de conteúdo suspeito (nenhum seria suspenso) e não têm dado pessoal.
- Depois da publicação:
  - **contas reais** deixam de recebê-los, porque são de demonstração (Decisão 6);
  - **contas de demonstração** passam a recebê-los com a explicação da IA, se a política permitir.

## 3. Backup e recuperação (antes de aplicar, com autorização)

1. No painel do Supabase, conferir se o plano atual tem backup diário disponível e a data do último.
2. Guardar uma cópia, **fora do GitHub**, do que a migração altera:
   - os 3 procedimentos (consulta só de leitura da §2, com `gatilhos` e `passos`);
   - a definição da regra da auditoria e a lista de parâmetros.
3. Aplicar fora do horário de uso.
4. Conferir:
   - tabelas, RLS e avisos de segurança (`get_advisors`);
   - os 3 procedimentos em versão 2;
   - a auditoria aceitando `chamada_ia`.
5. **Reversão (último caso, com autorização):**
   - antes, desligar a IA externa (bloqueio emergencial);
   - rodar [`reversao_banco_sprint24.sql`](reversao_banco_sprint24.sql);
   - ela apaga os registros novos (versões, rastros, eventos, auditoria administrativa) e mantém o conteúdo dos
     procedimentos.
