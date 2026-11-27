# Comparativo: simulação × modelo real

**Situação em 27/11/2026: sem rodada real.** O comparativo ainda não pode ser feito.

## Como é gerado

1. O ensaio simulado (`MODELO_REAL=simulado`) grava `../evidencias/modelo-real/simulado.json`.
   - As respostas do "modelo" seguem o teste de referência automático: a resposta fixa do caso, quando existe, e, nos
     outros casos, o sistema citado na mensagem.
2. A rodada real (`MODELO_REAL=sim`) grava `sim.json` e, encontrando o ensaio, grava
   **`../evidencias/modelo-real/comparativo.md`**. Para cada caso, ele mostra o tipo e a fonte na simulação e no
   modelo real, e marca "igual" ou "diferente".

## Como ler as diferenças

| Diferença | Leitura provável | O que fazer |
|---|---|---|
| Simulação "fundamentada", real "procedimento literal" | O guardrail reprovou a explicação do modelo real (consistência, passos, ação). O usuário vê os passos oficiais | Conferir a regra; calibrar o limiar de consistência (R07), se as explicações reprovadas forem boas |
| Simulação com fonte, real sem fonte | O modelo real classificou outro sistema ou a intenção mudou | Revisar o catálogo ou a pergunta de esclarecimento |
| Real "fundamentada" com explicação ruim | A validação deixou passar | Falha **Alta** ou **Crítica** (se contradiz os passos ou inventa); abrir correção |
| Igual | Comportamento estável | — |

## Resultado

A preencher depois da rodada real (copiar o resumo de `comparativo.md` e a análise humana).
