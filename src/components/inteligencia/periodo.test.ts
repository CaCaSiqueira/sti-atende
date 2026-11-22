import { test } from "node:test";
import assert from "node:assert/strict";
import { fimDoMes, formatarHoras, periodoDaColuna, periodoDoPreset, rotuloDaChave, somarDias, textoPeriodo } from "./periodo.ts";

test("presets de período terminam no dia de hoje (Cuiabá) e incluem o dia", () => {
  assert.deepEqual(periodoDoPreset("7", "2026-11-21"), { inicio: "2026-11-15", fim: "2026-11-21" });
  assert.deepEqual(periodoDoPreset("30", "2026-11-21"), { inicio: "2026-10-23", fim: "2026-11-21" });
  assert.deepEqual(periodoDoPreset("90", "2026-11-21"), { inicio: "2026-08-24", fim: "2026-11-21" });
  assert.deepEqual(periodoDoPreset("este_mes", "2026-11-21"), { inicio: "2026-11-01", fim: "2026-11-21" });
  assert.deepEqual(periodoDoPreset("mes_passado", "2026-11-21"), { inicio: "2026-10-01", fim: "2026-10-31" });
  assert.deepEqual(periodoDoPreset("mes_passado", "2026-03-10"), { inicio: "2026-02-01", fim: "2026-02-28" });
  assert.deepEqual(periodoDoPreset("mes_passado", "2026-01-05"), { inicio: "2025-12-01", fim: "2025-12-31" });
});

test("clicar numa coluna do gráfico filtra o dia, a semana ou o mês, sem sair do período atual", () => {
  const atual = { inicio: "2026-11-01", fim: "2026-11-21" };
  assert.deepEqual(periodoDaColuna("2026-11-05", "dia", atual), { inicio: "2026-11-05", fim: "2026-11-05" });
  assert.deepEqual(periodoDaColuna("2026-11-16", "semana", atual), { inicio: "2026-11-16", fim: "2026-11-21" }, "semana cortada no fim do período");
  assert.deepEqual(periodoDaColuna("2026-10-26", "semana", atual), { inicio: "2026-11-01", fim: "2026-11-01" }, "semana cortada no início");
  assert.deepEqual(periodoDaColuna("2026-11", "mes", atual), { inicio: "2026-11-01", fim: "2026-11-21" });
});

test("datas e formatos", () => {
  assert.equal(somarDias("2026-02-28", 1), "2026-03-01");
  assert.equal(fimDoMes("2028-02-10"), "2028-02-29", "ano bissexto");
  assert.equal(rotuloDaChave("2026-11-05", "dia"), "05/11");
  assert.equal(rotuloDaChave("2026-11", "mes"), "nov/26");
  assert.equal(formatarHoras(null), "—");
  assert.equal(formatarHoras(11), "11 h");
  assert.equal(formatarHoras(29.5), "29,5 h");
  assert.equal(formatarHoras(72), "3 dias");
  assert.equal(textoPeriodo("2026-11-01", "2026-11-21"), "01/11/2026 a 21/11/2026");
  assert.equal(textoPeriodo("2026-11-05", "2026-11-05"), "05/11/2026");
});
