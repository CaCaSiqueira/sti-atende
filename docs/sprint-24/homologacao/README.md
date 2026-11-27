# Homologação final da Sprint 24

> **Reorganizado em 27/11/2026:** este material passa a ser a base da **Sprint 24.4** (homologação). Antes dela vêm a
> auditoria de segurança da aplicação (**24.1**) e o tratamento das vulnerabilidades (**24.2**). O ambiente HML é a
> **24.3**, em paralelo. O aceite e a publicação ficam na **24.5**, com o Security Gate. Plano:
> [`../PLANO_SPRINTS_24_1_A_24_5.md`](../PLANO_SPRINTS_24_1_A_24_5.md).

Pedido de 27/11/2026 ("STI Atende: homologação final da Sprint 24", itens 1 a 12). Tudo no branch `sprint-24`.
Nada em produção. Parecer preliminar: **Reprovado, por homologação incompleta** (não por falha encontrada), em
[`PARECER_HOMOLOGACAO.md`](PARECER_HOMOLOGACAO.md).

| Entregável (item 10) | Documento | Situação |
|---|---|---|
| Plano de homologação e critérios de aceite | [`PLANO_HOMOLOGACAO.md`](PLANO_HOMOLOGACAO.md) | Pronto (critérios para a sua validação) |
| Ambiente HML e chave de teste (itens 1 e 4) | [`AMBIENTE_HML.md`](AMBIENTE_HML.md) | Em andamento (Sprint 24.3): banco de homologação e ambiente de nuvem criados; o resto depende de você |
| Conferência das prévias da Vercel (item 2) | [`VERIFICACAO_PREVIAS_VERCEL.md`](VERIFICACAO_PREVIAS_VERCEL.md) | Leitura feita; painel pendente |
| Roteiro de testes automatizados | [`ROTEIRO_TESTES_AUTOMATIZADOS.md`](ROTEIRO_TESTES_AUTOMATIZADOS.md) | Pronto, com os resultados de 27/11 |
| Roteiro de UAT (item 8) | [`ROTEIRO_UAT.md`](ROTEIRO_UAT.md) | Pronto; execução por pessoas |
| Matriz de rastreabilidade | [`MATRIZ_RASTREABILIDADE.md`](MATRIZ_RASTREABILIDADE.md) | Pronta |
| Relatório com modelo real (itens 5 a 7) | [`RELATORIO_MODELO_REAL.md`](RELATORIO_MODELO_REAL.md) | **Não executado** (sem chave) |
| Comparativo simulação × real | [`COMPARATIVO_SIMULACAO_REAL.md`](COMPARATIVO_SIMULACAO_REAL.md) | Aguarda a rodada real |
| Evidências | [`../evidencias/homologacao-final/`](../evidencias/homologacao-final/) e [`../evidencias/modelo-real/`](../evidencias/modelo-real/) | Atualizadas |
| Matriz de riscos atualizada | [`../../MATRIZ_RISCOS_IA.md`](../../MATRIZ_RISCOS_IA.md) | R19 atualizado; R22 a R24 novos |
| Checklist de publicação | [`CHECKLIST_PUBLICACAO.md`](CHECKLIST_PUBLICACAO.md) | Pronto |
| Termo de aceite | [`TERMO_ACEITE.md`](TERMO_ACEITE.md) | Modelo em branco |
| Roteiro das próximas sprints (item 11) | `src/lib/sprints.ts` e README (tabela de Sprints) | Registrado, sem implementar |

**Mudanças de código desta etapa:**
- política 1.2: em produção, nenhuma conta usa o Gemini;
- teste de evolução do conhecimento em 10 passos;
- roteiro com modelo real ampliado;
- base sintética do HML com trava;
- senha própria para as contas fictícias do HML (`SENHA_DEMO`).
