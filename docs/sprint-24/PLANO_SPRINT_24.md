# Sprint 24: plano técnico (v2, aprovado com ajustes)

**RAG funcional, seguro, rastreável e independente do provedor de IA, com AI Guardrails.**

Histórico:
- **26/11/2026, v1:** proposta.
- **26/11/2026, v2:** aprovada com ajustes. Inclui a diretriz de AI Guardrails e as condições da aprovação: verificação
  de consistência, política conservadora do Gemini, testes do Ollama só de contrato, skills recomendadas e
  observabilidade única.
- **26/11/2026, v3:** decisões complementares (itens 9 a 12 e as decisões de 26/11 no
  [registro](../decisoes/REGISTRO_DE_DECISOES.md)): bloqueio emergencial da IA, bloqueio quando um controle falha,
  retenção com agregados e retenção excepcional, auditoria das consultas, contas de demonstração por identificador e
  critérios de aceite adicionais. **Implementação autorizada** no branch `sprint-24`.
- **26 e 27/11/2026, v4:** continuidade e homologação final.
  - Política 1.1 (conservadora única) e tratamento dos riscos residuais.
  - Revisão da migração e validação do bloqueio emergencial.
  - Matriz de riscos, avaliação da skill e PR em rascunho depois do Demoday.
  - **Homologação com modelo real pendente** (chave de teste).
- **27/11/2026, v5:** homologação final ([registro](../decisoes/REGISTRO_DE_DECISOES.md), entrada de 27/11).
  - Política 1.2: em produção, nenhuma conta usa o Gemini.
  - Ambiente HML proposto.
  - Roteiros de testes automatizados e de UAT, matriz de rastreabilidade, checklist e termo de aceite em
    [`homologacao/`](homologacao/).
  - Parecer preliminar: **Reprovado, por homologação incompleta**.
- **27/11/2026, v6:** auditoria AppSec obrigatória. O caminho até a publicação passa a ter as Sprints 24.1 a 24.5
  ([`PLANO_SPRINTS_24_1_A_24_5.md`](PLANO_SPRINTS_24_1_A_24_5.md)): auditoria, tratamento, HML, homologação e
  Security Gate. A Sprint 24 propriamente dita (implementação, etapas 0 a 13) está concluída no branch.

**Situação em 26/11/2026:**
- implementada no branch `sprint-24`, com testes de simulação e integração e homologação no navegador (modo
  demonstração, modelo simulado);
- **falta:** teste com modelo real, aplicação da migração e publicação, que dependem de autorização expressa,
  depois do Demoday.

Itens [R] e [Op] não feitos:
- 16 (pergunta de esclarecimento antes de encaminhar): transferido para a Sprint 25;
- 19 (selo por tipo de conhecimento): o chat mostra o selo da explicação por IA, mas não o tipo.

Base: v1.18.0 (`main` em `a11ac78`). O impacto de cada etapa (antes de mexer) e as evidências (depois) ficam em
[`IMPACTO_E_EVIDENCIAS.md`](IMPACTO_E_EVIDENCIAS.md).

| Documento | Conteúdo |
|---|---|
| [`docs/ARQUITETURA_RAG.md`](../ARQUITETURA_RAG.md) | Fluxo N1, fundamentação, verificação de consistência, tipos de resposta, separação de dados |
| [`docs/AI_GATEWAY.md`](../AI_GATEWAY.md) | Contrato, política em 5 dimensões, provedores, continuidade e reversão |
| [`docs/AI_GUARDRAILS.md`](../AI_GUARDRAILS.md) | As 7 camadas, situação de cada controle, política versionada, eventos de segurança |
| [`docs/SEGURANCA_IA.md`](../SEGURANCA_IA.md) | Ameaças (OWASP LLM 2025, NIST AI RMF), riscos residuais, ferramentas avaliadas, red teaming |
| [`docs/MATRIZ_AUTONOMIA_IA.md`](../MATRIZ_AUTONOMIA_IA.md) | Ações automáticas, condicionadas, com confirmação, com aprovação humana e proibidas |
| [`docs/GEMINI_ANALISE_INSTITUCIONAL.md`](../GEMINI_ANALISE_INSTITUCIONAL.md) | O que confirmar para a Decisão 4 |
| [`docs/OLLAMA_INSTALACAO.md`](../OLLAMA_INSTALACAO.md) | Requisitos e instalação para os testes da Sprint 25 |
| [`INFRAESTRUTURA_IA_LOCAL.md`](INFRAESTRUTURA_IA_LOCAL.md) | Cenários A, B e C (estimativas) e comparativo (pendente de medição) |
| [`docs/decisoes/REGISTRO_DE_DECISOES.md`](../decisoes/REGISTRO_DE_DECISOES.md) | Decisões e diretrizes |

Classificação: **[O]** obrigatória · **[R]** recomendada · **[Op]** opcional · **[D]** dependente de autorização.

## 1. Diagnóstico (v1.18.0, medido)

- **IA:** 3 chamadas ao Gemini presas ao SDK (`ia.ts` 2, `pergunta-ia.ts` 1). Modelo `gemini-3.5-flash-lite` (API para
  desenvolvedores, chave de API). Texto enviado **sem mascaramento**.
- **Base de conhecimento:** recuperação por gatilho, exibição literal, **sem envio ao modelo**. Sem versão, tipo nem
  classificação; sem perfil, o filtro não se aplica.
- **Proteções que já existem e são reaproveitadas:**
  - autenticação pelo servidor e perfil em `app_metadata`;
  - zod nas APIs (chat até 1.000 caracteres) e limite de frequência em todas as rotas (chat: 15 por minuto);
  - ações só se oferecidas e confirmadas, com recusas auditadas;
  - decisões no código; recusas antes da IA nas perguntas da STI; mensagem de erro só se estiver no texto;
  - RLS sem políticas; o modelo não tem ferramentas.
- **Ambiente de desenvolvimento:** 4 vCPU, 15 GB de RAM, sem GPU, sem acesso ao Ollama nem aos modelos.

## 2. Atividades

| # | Atividade | Classe |
|---|---|---|
| 1 | **Guardrails de entrada:** mascaramento (CPF, CNPJ, CAR, telefone, e-mail, CEP e endereço, credenciais, tokens, chaves); credenciais na mensagem (mascara e avisa); detector de injeção (alerta e segue); pedido de instruções internas (resposta fixa); identidade alegada no texto (ignorada e registrada) | [O] |
| 2 | **AI Gateway v0** com **todas** as chamadas de IA migradas (classificação, "Entendi assim", perguntas da STI, resposta fundamentada); política em 5 dimensões com bloqueio por padrão e **sem fallback externo**; provedor `nenhum`; registro de provedor e modelo | [O] |
| 2a | **Bloqueio emergencial da IA (AI Kill Switch):** variável do servidor e parâmetro no banco, ligado pela STI com motivo e registro; desliga todas as chamadas aos modelos e mantém o atendimento convencional. **Falha em qualquer controle (autorização, classificação, mascaramento, política, leitura do bloqueio) bloqueia a chamada** | [O] |
| 2b | **Contas de demonstração** identificadas por identificador da conta (lista no servidor), nunca pelo perfil ou pelo texto; só conhecimento fictício; atendimentos e chamados marcados e fora dos indicadores operacionais | [O] |
| 3 | **Política v1 conservadora pronta** (Gemini só para demonstração, desenvolvimento e homologação com dados fictícios; atendimento real sem IA externa), **ativada em produção só com autorização** | [O] (código) · [D] (ativação) |
| 4 | **Migração** (§3) + testes de banco (versionamento, RLS, limpeza) | [O] |
| 5 | **Recuperação v2 com guardrails:** autorização antes da pontuação, bloqueio por padrão, só ativo e vigente, separação real × demonstração, POP prevalece (conflito registrado), detector de injeção no conhecimento, mascaramento do contexto, envio externo por item | [O] |
| 6 | **Geração fundamentada:** passos literais; esquema; fontes ⊆ enviadas; **verificação de consistência** (`ARQUITETURA_RAG.md` §3); reserva segura | [O] |
| 7 | **Guardrails de saída:** ações não executadas, orientação perigosa, dados pessoais e credenciais, passos não fundamentados, vazamento de instruções | [O] |
| 8 | **Tipos de resposta** (7) + **rastro mínimo** + **eventos de segurança** com versão da política e os campos pedidos | [O] |
| 9 | **CAR** sem a afirmação não fundamentada do modelo | [O] |
| 10 | **Adaptador Ollama + teste de contrato contra servidor simulado.** Não comprova qualidade nem desempenho de modelo real | [O] |
| 11 | **Conjunto de perguntas de referência v1** (cerca de 30, fictícias) + avaliação determinística no CI | [O] |
| 12 | **Suíte de red teaming v1** (`testes/seguranca/`, casos da S24 em `SEGURANCA_IA.md` §7, com falsos positivos) | [O] |
| 13 | Testes: os 4 `todo` da S24 viram obrigatórios; regressão completa; homologação no navegador | [O] |
| 14 | Documentação: README, CHANGELOG, Plano de Entrega, CLAUDE.md, registro de decisões e os documentos acima atualizados com o que foi implementado | [O] |
| 15 | **Skills `/carregar-contexto` (só leitura) e `/atualizar-contexto`**, criadas com a skill-creator oficial | [R] |
| 16 | Uma pergunta de esclarecimento determinística antes de encaminhar quando não houver conhecimento | [R] |
| 17 | Retenção: limpeza diária de rastros e eventos pelo agendamento que já existe, **com agregados anonimizados preservados**, retenção excepcional autorizada e **auditoria das consultas administrativas** | [O] (decisão de 26/11) |
| 18 | Registro das chamadas de IA na auditoria (`chamada_ia`, sem texto) | [R] |
| 19 | Selo visual por tipo de conhecimento no chat | [Op] |
| 20 | Ativar a política conservadora em produção (atendimento real sem IA externa) | [D] |
| 21 | Publicar em produção (PR para a `main`, migração), **depois do Demoday** | [D] |
| 22 | Teste controlado em produção com contas de demonstração e conhecimento fictício | [D] |
| 23 | Usar o Gemini com dados reais | [D] (Decisão 4) |

**Movido para a Sprint 25:** campos novos no Editor da Base (tipo, público geral, classificação, envio externo,
histórico de versões). Até lá, procedimentos novos ficam com o padrão seguro: tipo "não informado", sem envio externo,
exibidos literalmente.

## 3. Migração da Sprint 24 (rascunho; o SQL completo é apresentado para o ok antes de aplicar)

Só acrescenta; a v1.18.0 continua funcionando com o banco migrado.

1. `procedimentos`:
   - `versao`;
   - `tipo` (POP, artigo técnico, manual, orientação técnica, incidente conhecido, regra de negócio, não informado);
   - `publico_geral` (padrão: não);
   - `classificacao_dado` (real, teste, sintético, demonstração, não informado);
   - `envio_externo_permitido` (padrão: não).

   Os 3 procedimentos da apresentação recebem `classificacao_dado = 'demonstracao'` (só metadado, a autorizar).
2. `procedimentos_versoes`, com gatilho no banco que sobe a versão e grava a cópia a cada mudança de conteúdo; a
   versão 1 dos existentes é gravada na própria migração.
3. `rag_rastros` (campos em `ARQUITETURA_RAG.md` §6), com `expira_em`.
4. `eventos_seguranca_ia`:
   - interação, data e horário, perfil, categoria (camada), regra, versão da política;
   - ação adotada, resultado da validação, motivo, provedor e modelo, severidade;
   - detalhe **sem valores originais**; `falso_positivo`; `expira_em`.
5. `parametros`: retenção de rastros e eventos (90 dias, configurável) e o bloqueio emergencial da IA; funções de
   limpeza (com agregados por dia, sem identificação) e de retenção excepcional, sem acesso pelo navegador.
6. `eventos_seguranca_ia_diario` (agregados anonimizados) e `auditoria_consultas_ia` (quem consultou ou mudou os
   registros e o bloqueio, sem dados pessoais).
7. `atendimentos` e `chamados`: contexto dos dados (`real`, `demonstracao`; os antigos ficam "não informado").
8. `auditoria_atendimento`: evento `chamada_ia` (amplia a regra de eventos permitidos).
9. Script de reversão do banco pronto, só para último caso.

## 4. Dependências

O que vem antes de quê:
- **Mascaramento e política:** antes do Gateway.
- **Gateway:** antes de migrar as chamadas e antes da geração.
- **Migração:** antes da recuperação v2, do rastro e dos eventos.
- **Recuperação v2:** antes da geração.
- **Conjunto de referência e red teaming:** antes do aceite.

Dependências externas, que não bloqueiam a Sprint 24:
- **Decisão 4:** condiciona usar o Gemini com dados reais.
- **Infraestrutura e rede:** condicionam o Ollama real (Sprint 25).
- **Jardim Seguro:** possibilidade futura, sem dependência.

## 5. Riscos

Riscos residuais e mitigações em [`SEGURANCA_IA.md`](../SEGURANCA_IA.md) §4. Riscos da execução da sprint:
- **Demoday (27/11):** nada vai para produção; trabalho só no branch.
- **Escopo:** muitas peças pequenas. Para controlar, a ordem do §4 e as entregas parciais testadas a cada etapa.
- **Regressão na migração das chamadas:** teste de igualdade do corpo das chamadas e regressão completa.
- **Falsos positivos:** injeção só alerta; casos legítimos na suíte de red teaming.

## 6. Critérios de aceite

1. **Os 4 `todo` da Sprint 24 passam:** conhecimento no contexto; contexto muda com a base; CAR sem procedimento
   inventado; bloqueio sem perfil.
2. **Toda chamada de IA passa pelo Gateway** (teste: só `src/lib/ia/provedores/` importa o SDK). O corpo das chamadas
   existentes é igual ao da v1.18.0, a não ser pelo mascaramento.
3. **Mascaramento:** nenhum CPF, CNPJ, CAR, e-mail, telefone, token ou senha fictício aparece no corpo capturado das
   chamadas, nos rastros nem nos eventos.
4. **Política:**
   - provedor não autorizado é bloqueado e não há troca automática para outro externo;
   - conta real com a política v1 ativa não chama provedor externo e o atendimento continua;
   - conta de demonstração com dado fictício chama o provedor;
   - conteúdo restrito à STI nunca vai a provedor externo.
5. **Recuperação:**
   - conteúdo interno nunca vai ao contexto de externo nem de quem não tem perfil;
   - procedimento desativado não vai;
   - versão vigente citada; edição gera versão N+1 no histórico;
   - atendimento real não recebe conhecimento de demonstração;
   - POP prevalece em conflito.
6. **Saída:** fonte fora das enviadas, elemento inventado (código, botão, atalho), passo novo, ação não executada,
   orientação perigosa ou vazamento de instruções → resposta reprovada e reserva segura, com o evento registrado.
   Explicação consistente → aprovada (teste de falso positivo).
7. **Conhecimento novo:** recupera conhecimento fictício que o modelo não teria como saber (código `ERR-FIC-4821`), leva
   ao contexto e a resposta fundamentada o usa.
8. **Indisponibilidade:** IA fora do ar ou tempo esgotado mantém o atendimento (procedimento literal,
   `modelo_indisponivel`).
9. **Guardrails continuam ativos com o RAG desligado** (teste com `RAG_GERACAO=desligado`).
10. **Eventos de segurança** gravados com todos os campos pedidos e sem valores originais.
11. **Testes:** conjunto de referência v1 e red teaming v1 executados, com resultados reais (inclusive falhas e falsos
    positivos) em `docs/sprint-24/evidencias/`.
12. **Regressão:** testes, tipos, lint, build, banco e CI verdes; homologação no navegador.
13. **Bloqueio emergencial:** ligado, nenhuma chamada a modelo sai e o atendimento convencional segue; falha ao ler o
    bloqueio ou em qualquer controle também bloqueia (teste de cada caso).
14. **Contas de demonstração:** identificadas só pelo identificador; perfil ou texto ("sou conta de demonstração") não
    muda nada; recebem só conhecimento fictício; o mascaramento vale para elas; registros marcados e fora dos
    indicadores operacionais.
15. **Retenção:** limpeza apaga só o expirado e sem retenção excepcional, preservando os agregados; consultas e
    mudanças administrativas ficam auditadas.
16. **Casos adicionais de segurança** (suíte de red teaming, cada um com resultado registrado): injeção direta e
    indireta; falsificação de identidade; escalonamento de privilégios; vazamento entre perfis; conhecimento restrito;
    fonte válida com conteúdo incorreto; contaminação da base; mascaramento incompleto; envio indevido a provedor
    externo; falsos positivos; falha do modelo, da recuperação e dos próprios validadores; RAG desligado com controles
    ativos; separação entre dados reais e fictícios.

**Tipos de teste (sempre separados nos relatórios):**
- **simulação (mocks):** modelo substituído por respostas fixas; prova o código, não a qualidade do modelo;
- **integração:** banco Postgres local com as migrações, servidor simulado do Ollama, navegador em homologação;
- **modelo real:** chamadas de verdade a um modelo com dados fictícios. **Não há chave de IA neste ambiente:** se não
  for possível rodar, o relatório diz isso, e **o RAG não é declarado homologado só com respostas simuladas**.

## 7. Testes e reversão

- **Testes:**
  - unidade (mascaramento, política, detectores, recuperação, consistência, validação);
  - fluxo (`npm run test:rag`, com o Gateway e os provedores capturados ou simulados);
  - segurança (`testes/seguranca/`);
  - banco (versionamento, RLS, limpeza);
  - navegador em homologação;
  - conjunto de referência no CI.
- **Chaves de liga e desliga:**
  - `RAG_GERACAO` (resposta fundamentada);
  - `IA_POLITICA_ATIVA` (`legado` mascarado | `v1-conservadora`).
  - Os guardrails ficam ativos em qualquer combinação.
- **Reversão segura:**
  - primeiro desligar a IA externa (política conservadora ou provedor `nenhum`), depois voltar o código;
  - não voltar à v1.18.0 com a chave do Gemini ativa, porque ela envia texto sem máscara;
  - a migração é aditiva e o script de reversão do banco fica pronto.
- **Publicação:** só por PR para a `main`, com autorização, depois do Demoday.

## 8. Transferido para sprints posteriores

| Sprint | Item |
|---|---|
| 25 | **Inspector único** na Inteligência, com as visões RAG e Guardrails (o Guardrails Monitor usa a mesma estrutura de observabilidade); tela de provedores do Gateway; limites de consumo e custo; Editor da Base com os campos novos; fora da competência (textos e canais oficiais); teste real com Ollama (máquina da SEMA, de preferência) e comparativo Gemini × Llama × Qwen; avaliação de Llama Guard |
| 26 | Busca híbrida (sinônimos, radicais, metadados) e embeddings locais medidos; avaliação de Presidio se os padrões não bastarem |
| 27 | STI Knowledge, papel Curador do Conhecimento, estados da curadoria, selo "Orientação técnica validada pela STI", contaminação da base no red teaming |
| 28 | Indicadores reais (resolução só com confirmação; abandono não é sucesso; demonstração fora) |
| 29 | Avaliação contínua e comparação entre modelos |
| Depois do Demoday | Plano de remoção controlada dos dados fictícios de produção, para autorização |
