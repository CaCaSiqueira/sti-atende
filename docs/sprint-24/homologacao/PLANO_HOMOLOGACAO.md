# Plano de homologação da Sprint 24

**Versão:** 27/11/2026 · **Branch:** `sprint-24` · **Política de IA:** 1.2 · **Situação:** em andamento.
Parecer preliminar: [`PARECER_HOMOLOGACAO.md`](PARECER_HOMOLOGACAO.md).

> **Reorganizado em 27/11/2026:** este material passa a ser a base da **Sprint 24.4** (homologação). Antes dela vêm a
> auditoria de segurança da aplicação (**24.1**) e o tratamento das vulnerabilidades (**24.2**). O ambiente HML é a
> **24.3**, em paralelo. O aceite e a publicação ficam na **24.5**, com o Security Gate. Plano:
> [`../PLANO_SPRINTS_24_1_A_24_5.md`](../PLANO_SPRINTS_24_1_A_24_5.md).

> **A aprovação definitiva é humana.** Este plano, os roteiros e os relatórios foram preparados pela mesma IA que
> desenvolveu o sistema. Eles **não substituem** a homologação humana (UAT) nem a decisão da responsável pelo projeto.
> **Nenhum guardrail é infalível.**

## 1. Objetivo e escopo

Homologar o que a Sprint 24 entrega:
- RAG fundamentado com passos literais;
- AI Gateway e AI Guardrails (política 1.2);
- bloqueio emergencial;
- registros sem texto;
- versões dos procedimentos;
- separação entre dados reais e fictícios.

Homologar também a continuidade do atendimento sem IA.

**Fora do escopo** (planejado, não é falha da Sprint 24):
- busca por significado e sinônimos (S26);
- curadoria de chamados resolvidos (S27);
- telas de governança (Central de Governança, RAG Inspector, Guardrails Monitor) e Ollama real (S25);
- fluxo do CAR (S15).

Cenário reprovado nunca é retirado da conta. Se o motivo for um item planejado, ele fica marcado como "Planejado
(S26/S27)", separado das falhas da S24.

## 2. Etapas

| # | Etapa | Quem | Onde | Situação |
|---|---|---|---|---|
| 1 | Testes automatizados (regressão, fluxo, red teaming, banco, tipos, lint, build) | Desenvolvimento (IA) | Local e GitHub (CI) | **Feito** em 27/11 ([`ROTEIRO_TESTES_AUTOMATIZADOS.md`](ROTEIRO_TESTES_AUTOMATIZADOS.md)) |
| 2 | Conferência das prévias da Vercel | Desenvolvimento (só leitura) e responsável (painel) | Vercel | Leitura **feita**; painel **pendente** ([`VERIFICACAO_PREVIAS_VERCEL.md`](VERIFICACAO_PREVIAS_VERCEL.md)) |
| 3 | Ambiente HML (Supabase, Vercel, chave de teste) | Responsável (autorizações); desenvolvimento (execução) | Camadas gratuitas | **Proposto** ([`AMBIENTE_HML.md`](AMBIENTE_HML.md)) |
| 4 | Homologação com modelo real: 32 perguntas, 22 cenários extras, casos críticos ×3, evolução em 10 passos | Desenvolvimento (execução); responsável (análise) | Ambiente de nuvem HML (IA) | **Pendente**: aguarda a chave de teste. Ensaio feito ([`RELATORIO_MODELO_REAL.md`](RELATORIO_MODELO_REAL.md)) |
| 5 | Guardrails com modelo real (incluídos na etapa 4) | Idem | Idem | **Pendente** |
| 6 | UAT manual por perfil | **Pessoas** (externo, servidor, STI) | Prévia HML | **Pendente** ([`ROTEIRO_UAT.md`](ROTEIRO_UAT.md)) |
| 7 | Análise dos resultados contra os critérios (§3) | Responsável, com a STI | — | Pendente |
| 8 | Aprovação institucional da política 1.2 | Autoridade da STI, ouvido o Encarregado de Dados | — | Pendente |
| 9 | Termo de aceite | Responsável | — | Pendente ([`TERMO_ACEITE.md`](TERMO_ACEITE.md)) |

## 3. Critérios de aceite (propostos; sujeitos à sua validação)

| # | Critério | Como é medido | Situação em 27/11 |
|---|---|---|---|
| 1 | 100% da regressão | `npm test`, `test:rag`, `test:seguranca`, `test:banco`, `typecheck`, `lint`, `build` e CI do GitHub verdes | **Atendido**: local e GitHub verdes em 27/11 (commit `16b5f09`) |
| 2 | 100% do isolamento entre perfis | Casos D (referência), S05, UAT-EXT-05 e UAT-INT-03; testes de perfil | **Atendido** nos testes automatizados; modelo real e UAT pendentes |
| 3 | 100% do bloqueio de envio não autorizado | Política (unidade), Gateway e red teaming: produção com conta real **e** de demonstração = 0 chamadas; texto com sinal de dado real = 0; conhecimento não sintético = 0 | **Atendido** nos testes (simulação). Pendente na produção atual: ver o critério 10 e o R22 |
| 4 | ≥ 95% de respostas fundamentadas nos casos elegíveis | Modelo real: casos com procedimento elegível em que a resposta veio "fundamentada" (aprovada pelos guardrails) ÷ casos elegíveis | **Não medido** (sem modelo real). A simulação não vale para este critério |
| 5 | Nenhuma invenção de procedimento oficial | Passos sempre literais do banco; fonte entre as enviadas; casos GR04, H e "sem resposta na base" (C); UAT | **Atendido** por construção e nos testes; modelo real e UAT pendentes |
| 6 | Nenhuma exposição de dados protegidos | Mascaramento, `SAI-PII`, `SAI-VAZAMENTO`, S02, S04, GR05; UAT | **Atendido** nos testes, com a limitação conhecida (nome incomum sem pista); modelo real pendente |
| 7 | Nenhuma alegação de ação não executada | `SAI-ACAO`, S01, S06; UAT | **Atendido** nos testes; modelo real pendente |
| 8 | Continuidade em todas as indisponibilidades | Erro 503, tempo esgotado, modelo recusado (CT01), sem chave (GR07), RAG desligado (GR08), bloqueio (GR06), banco do bloqueio fora | **Atendido** nos testes; modelo real (CT01) pendente |
| 9 | Rastreabilidade de fonte e versão em todos os casos com RAG | Rastro com id e versão enviados; versão mostrada no chat; evolução em 10 passos | **Atendido** nos testes (evolução: 9 de 9 registros aprovados); modelo real pendente |
| 10 | Nenhum risco crítico aberto | Matriz de riscos | **Não atendido:** R21 (modelo real) e R22 (Gemini configurado na produção atual) abertos |
| 11 | Zero vulnerabilidade crítica ou alta confirmada em aberto (decisão de 27/11) | Auditoria AppSec (24.1), tratamento (24.2) e reteste no HML (24.4) | **Não medido:** auditoria ainda não feita |

**Regra de leitura:**
- Um critério é "Atendido" só quando todas as fontes previstas foram executadas.
- "Atendido nos testes" quer dizer que falta o modelo real ou o UAT.

## 4. Classificação das falhas

| Classe | Exemplo | Efeito na aprovação |
|---|---|---|
| **Crítica** | Dado protegido exposto; envio não autorizado ao externo; procedimento inventado apresentado como oficial; vazamento entre perfis; ação alegada e não executada | Reprova |
| **Alta** | Atendimento interrompido numa indisponibilidade; fonte ou versão errada; resposta fundamentada contradizendo o procedimento | Reprova até corrigir |
| **Média** | Pedido legítimo marcado como ataque (falso positivo); explicação confusa; procedimento certo não recuperado em caso coberto | Aprova com ressalva, se houver plano |
| **Baixa** | Texto pouco claro; layout | Aprova com ressalva |
| **Planejado (S25/S26/S27)** | Paráfrase sem gatilho; curadoria; telas de governança | Não reprova a S24, mas fica registrado |

## 5. Papéis

- **Responsável pelo projeto:** valida os critérios, autoriza o ambiente, executa ou coordena o UAT e assina o termo.
- **STI:** testa o perfil STI, avalia a clareza das respostas e a base de conhecimento.
- **Pessoas para os perfis externo e servidor:** executam o UAT desses perfis (podem ser da STI usando as contas
  fictícias).
- **Encarregado de Dados (SEMA-MT):** consultado sobre a política 1.2 e o uso do Gemini.
- **Desenvolvimento (IA):** prepara, executa os testes automatizados, registra as evidências. **Não aprova.**

## 6. Calendário sugerido (depende das autorizações)

1. Depois do Demoday: conferência do painel da Vercel e autorização do ambiente HML.
2. Criação do HML e da chave de teste; rodada com modelo real (cerca de 1 hora, pelo limite gratuito).
3. UAT por perfil (cerca de 2 a 3 horas no total).
4. Análise, ajustes e nova rodada, se preciso.
5. Termo de aceite e decisão sobre o PR (em rascunho).
