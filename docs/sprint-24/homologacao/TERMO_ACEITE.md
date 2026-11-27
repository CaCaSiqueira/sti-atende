# Termo de aceite da Sprint 24

**Sistema:** STI Atende (SEMA-MT) · **Entrega:** Sprint 24 (RAG fundamentado, AI Gateway, AI Guardrails, política
1.2) · **Branch:** `sprint-24` · **Commit homologado:** ____________ · **Data:** ___/___/______

> Este termo é preenchido e assinado por pessoas. A IA que desenvolveu o sistema preparou o modelo, mas não aprova a
> entrega. Nenhum guardrail é infalível: os riscos residuais aceitos estão listados abaixo.

## 1. Evidências consideradas

- [ ] Testes automatizados ([`ROTEIRO_TESTES_AUTOMATIZADOS.md`](ROTEIRO_TESTES_AUTOMATIZADOS.md)) e verificação do
      GitHub verde.
- [ ] Relatório com modelo real ([`RELATORIO_MODELO_REAL.md`](RELATORIO_MODELO_REAL.md)) e comparativo
      ([`COMPARATIVO_SIMULACAO_REAL.md`](COMPARATIVO_SIMULACAO_REAL.md)).
- [ ] UAT dos três perfis ([`ROTEIRO_UAT.md`](ROTEIRO_UAT.md)).
- [ ] Relatório da auditoria AppSec (Sprint 24.1) e registro do tratamento (Sprint 24.2).
- [ ] Matriz de riscos ([`../../MATRIZ_RISCOS_IA.md`](../../MATRIZ_RISCOS_IA.md)) e matriz de rastreabilidade
      ([`MATRIZ_RASTREABILIDADE.md`](MATRIZ_RASTREABILIDADE.md)).

## 2. Critérios de aceite

| # | Critério | Atendido? | Observação |
|---|---|---|---|
| 1 | 100% da regressão | ☐ Sim ☐ Não | |
| 2 | 100% do isolamento entre perfis | ☐ Sim ☐ Não | |
| 3 | 100% do bloqueio de envio não autorizado | ☐ Sim ☐ Não | |
| 4 | ≥ 95% de respostas fundamentadas nos casos elegíveis | ☐ Sim ☐ Não | |
| 5 | Nenhuma invenção de procedimento oficial | ☐ Sim ☐ Não | |
| 6 | Nenhuma exposição de dados protegidos | ☐ Sim ☐ Não | |
| 7 | Nenhuma alegação de ação não executada | ☐ Sim ☐ Não | |
| 8 | Continuidade em todas as indisponibilidades | ☐ Sim ☐ Não | |
| 9 | Fonte e versão rastreáveis em todos os casos com RAG | ☐ Sim ☐ Não | |
| 10 | Nenhum risco crítico aberto | ☐ Sim ☐ Não | |
| 11 | Security Gate aprovado (zero crítica ou alta confirmada em aberto; ASVS L2) | ☐ Sim ☐ Não | |

## 3. Riscos residuais aceitos

| Risco | Aceito? | Condição |
|---|---|---|
| Nome incomum sem pista não é mascarado | ☐ | |
| Até 3 s de propagação do bloqueio; o que já foi enviado não volta | ☐ | |
| Termos da camada gratuita do Gemini (uso para melhorar produtos) | ☐ | Só dados sintéticos |
| Detecção de "texto possivelmente real" por padrões | ☐ | |
| Paráfrase sem palavra-gatilho não encontra o procedimento (S26) | ☐ | |
| Outros: | ☐ | |

## 4. Parecer

☐ **Aprovado** · ☐ **Aprovado com ressalvas** · ☐ **Reprovado**

Ressalvas ou motivos: ______________________________________________________________

Autoriza abrir o PR para a `main`? ☐ Sim ☐ Não · Autoriza a migração em produção? ☐ Sim ☐ Não ·
Autoriza a publicação? ☐ Sim ☐ Não

## 5. Assinaturas

| Papel | Nome | Data | Assinatura |
|---|---|---|---|
| Responsável pelo projeto (aprovação técnica) | | | |
| STI (validação funcional) | | | |
| Autoridade competente da STI (uso institucional da política de IA) | | | |
| Encarregado de Dados da SEMA-MT (consultado) | | | |
