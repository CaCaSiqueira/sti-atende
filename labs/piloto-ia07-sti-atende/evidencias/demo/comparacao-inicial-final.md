# Comparação do JSON fictício: "inicial" → "final"

- Antes: `evidencias/demo/estado-inicial/` (registrado em 2026-11-24T18:26:56.102Z (UTC))
- Depois: `evidencias/demo/estado-final/` (registrado em 2026-11-24T18:31:54.318Z (UTC))
- Gerado por `node scripts/comparar-estados.mjs` a partir das cópias reais de `dados/estado/`.

## Cadastros

- MT-LAB-000001: **5 campo(s) alterado(s)**

  | Campo | Antes | Depois |
  |---|---|---|
  | alteracoes_aplicadas | `[]` | `[{"id":"ALT-0101","descricao":"Retificação do polígono da reserva legal","registrada_em":"2026-11-23T12:26:54.468Z","aplicada_em":"2026-11-24T18:30:27.686Z","sincronizacao_id":"SYNC-0007"},{"id":"ALT-0102","descricao":"Inclusão de área de preservação permanente (nascente)","registrada_em":"2026-11-23T16:26:54.468Z","aplicada_em":"2026-11-24T18:30:27.686Z","sincronizacao_id":"SYNC-0007"}]` |
  | alteracoes_pendentes | `[{"id":"ALT-0101","descricao":"Retificação do polígono da reserva legal","registrada_em":"2026-11-23T12:26:54.468Z"},{"id":"ALT-0102","descricao":"Inclusão de área de preservação permanente (nascente)","registrada_em":"2026-11-23T16:26:54.468Z"}]` | `[]` |
  | situacao_sincronizacao | `"alteracoes_pendentes"` | `"sincronizado"` |
  | ultima_sincronizacao_em | `"2026-11-21T18:26:54.468Z"` | `"2026-11-24T18:30:27.686Z"` |
  | versao | `3` | `4` |

- MT-LAB-000002: **sem alteração**
- MT-LAB-000003: **sem alteração**
- MT-LAB-000004: **sem alteração**
- MT-LAB-000005: **sem alteração**

## Sincronizacoes

Antes: 6 · depois: 7 · novos: 1 · alterados: 0

- novo **SYNC-0007**: `"laboratório: execução aprovada por humano"` (MT-LAB-000001) proposta PROP-0001 aprovação APR-0001

## Propostas

Antes: 0 · depois: 2 · novos: 2 · alterados: 0

- novo **PROP-0001**: `"executada"` (MT-LAB-000001)
- novo **PROP-0002**: `"rejeitada"` (MT-LAB-000004)

## Aprovacoes

Antes: 0 · depois: 2 · novos: 2 · alterados: 0

- novo **APR-0001**: `"aprovada"` proposta PROP-0001
- novo **APR-0002**: `"rejeitada"` proposta PROP-0002
