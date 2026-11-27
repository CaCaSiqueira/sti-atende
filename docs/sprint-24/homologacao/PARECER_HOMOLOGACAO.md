# Parecer técnico preliminar da homologação da Sprint 24

**Data:** 27/11/2026 · **Commit avaliado:** branch `sprint-24`, depois desta etapa · **Política:** 1.2
**Preparado por:** a IA que desenvolveu o sistema. **Não é a aprovação:** a decisão definitiva é humana
([`TERMO_ACEITE.md`](TERMO_ACEITE.md)).

## Parecer: **REPROVADO, por homologação incompleta** (provisório)

**Não encontrei falha da Sprint 24** nos testes automatizados: tudo passou, e os pendentes são de sprints futuras.
A reprovação vem de outro motivo: **os critérios de aceite ainda não podem ser demonstrados**.
- **Critério 4** (≥ 95% fundamentadas): só se mede com o modelo real, que ainda não rodou (falta a chave de teste).
- **Critério 10** (nenhum risco crítico aberto): há dois riscos abertos.
  - R21: comportamento do modelo real desconhecido.
  - R22: a produção atual (v1.18.0) está com o Gemini configurado, sem a política nova.
- **UAT:** ainda não foi executado por pessoas, e a homologação humana não pode ser substituída pela avaliação da IA.

Desde 27/11, a auditoria de segurança da aplicação (Sprint 24.1) e o Security Gate (Sprint 24.5) também são
obrigatórios. Nenhuma das duas etapas foi feita ainda ([`../PLANO_SPRINTS_24_1_A_24_5.md`](../PLANO_SPRINTS_24_1_A_24_5.md)).

Com a rodada real e o UAT sem falhas críticas ou altas, com R22 tratado e com a auditoria sem vulnerabilidade crítica
ou alta em aberto, a expectativa técnica é "Aprovado com ressalvas". As ressalvas seriam os riscos residuais aceitos e os itens planejados para S25 a S27.

## Evidências que sustentam o parecer

| O quê | Resultado | Onde |
|---|---|---|
| Regressão (unidade) | 287 de 287 | `../evidencias/homologacao-final/unidade.txt` |
| Fluxo (simulação) | 73 aprovados; 4 pendentes de S26/S27 (não são falhas da S24) | `fluxo.txt` |
| Red teaming (simulação) | 32 aprovados; 1 limitação conhecida (nome incomum sem pista) | `red-teaming.txt` |
| Banco (integração, Postgres local) | 61 de 61 | `banco.txt` |
| Tipos, lint, build | Sem erros | `typecheck.txt`, `lint.txt`, `build.txt` |
| Evolução do conhecimento (10 passos, simulação) | Todos aprovados, com prova do contexto enviado e da versão | `testes/rag/evolucao-conhecimento.test.ts` |
| Ensaio do roteiro com modelo real | 54 casos, 98 execuções; roteiro funcionando | `../evidencias/modelo-real/simulado.md` |
| Falsos positivos das regras de entrada | 0 de 5 pedidos legítimos (amostra pequena) | idem |
| Prévias da Vercel | Protegidas pelo login da Vercel (conferido); variáveis não verificadas | [`VERIFICACAO_PREVIAS_VERCEL.md`](VERIFICACAO_PREVIAS_VERCEL.md) |
| Produção atual | v1.18.0, Gemini configurado (leitura pública da saúde do sistema) | idem, §4 |
| Busca por chaves no branch | Só exemplos fictícios de teste | [`CHECKLIST_PUBLICACAO.md`](CHECKLIST_PUBLICACAO.md) |

**Tipo de cada evidência:**
- testes de simulação e de integração local;
- conferência só de leitura;
- **nenhum resultado de modelo real**;
- **nenhum UAT humano**;
- **nada conferido na produção com a Sprint 24**, que não foi publicada.

## Critérios (resumo; detalhe no plano)

| # | Critério | Situação |
|---|---|---|
| 1 | 100% da regressão | Atendido (local e GitHub verdes em 27/11) |
| 2 | Isolamento entre perfis | Atendido nos testes; real e UAT pendentes |
| 3 | Bloqueio de envio não autorizado | Atendido nos testes; produção atual é o R22 |
| 4 | ≥ 95% fundamentadas | **Não medido** |
| 5 | Nenhuma invenção de procedimento | Atendido nos testes; real e UAT pendentes |
| 6 | Nenhuma exposição de dados protegidos | Atendido nos testes, com a limitação conhecida |
| 7 | Nenhuma ação alegada sem execução | Atendido nos testes; real pendente |
| 8 | Continuidade nas indisponibilidades | Atendido nos testes; real pendente |
| 9 | Fonte e versão rastreáveis | Atendido nos testes; real pendente |
| 10 | Nenhum risco crítico aberto | **Não atendido** (R21, R22) |

## O que falta para um novo parecer

1. Você conferir o painel da Vercel (variáveis das prévias).
2. Autorizar e montar o ambiente HML, e criar a chave de teste.
3. Rodar o roteiro com modelo real e analisar o relatório e o comparativo.
4. Executar o UAT dos três perfis, por pessoas.
5. Decidir sobre o R22 (tirar a chave do Gemini da produção atual).
6. Encaminhar a política 1.2 para a aprovação institucional.

**Nenhum guardrail é infalível.** Os riscos residuais estão na matriz de riscos.
