# Comparação do JSON fictício: "antes-da-execucao" → "depois-da-execucao"

- Antes: `evidencias/demo/estado-antes-da-execucao/` (registrado em 2026-11-24T18:29:51.964Z (UTC))
- Depois: `evidencias/demo/estado-depois-da-execucao/` (registrado em 2026-11-24T18:30:46.058Z (UTC))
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

Antes: 1 · depois: 1 · novos: 0 · alterados: 1

- alterado **PROP-0001**: execucao `null` → `{"sincronizacao_id":"SYNC-0007","executada_em":"2026-11-24T18:30:27.686Z"}`; executada `false` → `true`; status `"aprovada"` → `"executada"`

## Aprovacoes

Antes: 1 · depois: 1 · novos: 0 · alterados: 1

- alterado **APR-0001**: utilizada `false` → `true`; utilizada_em `null` → `"2026-11-24T18:30:27.686Z"`
