/**
 * Datas da Inteligência de Chamados no formato AAAA-MM-DD (dias de Cuiabá). Funções puras, testadas.
 * "hoje" vem do servidor (período padrão), para a tela e a API concordarem sobre o dia.
 */

export type Preset = "7" | "30" | "90" | "este_mes" | "mes_passado" | "personalizado";

export const PRESETS: { valor: Preset; rotulo: string }[] = [
  { valor: "7", rotulo: "Últimos 7 dias" },
  { valor: "30", rotulo: "Últimos 30 dias" },
  { valor: "90", rotulo: "Últimos 90 dias" },
  { valor: "este_mes", rotulo: "Este mês" },
  { valor: "mes_passado", rotulo: "Mês passado" },
  { valor: "personalizado", rotulo: "Personalizado" },
];

const DIA = 86_400_000;
const paraMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const paraData = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const somarDias = (d: string, n: number) => paraData(paraMs(d) + n * DIA);

/** Último dia do mês de `d`. */
export function fimDoMes(d: string): string {
  const [a, m] = d.split("-").map(Number);
  return paraData(Date.UTC(a, m, 0));
}

/** Período de um preset, terminando em `hoje` (inclusive). */
export function periodoDoPreset(preset: Exclude<Preset, "personalizado">, hoje: string): { inicio: string; fim: string } {
  if (preset === "este_mes") return { inicio: `${hoje.slice(0, 7)}-01`, fim: hoje };
  if (preset === "mes_passado") {
    const ultimo = somarDias(`${hoje.slice(0, 7)}-01`, -1);
    return { inicio: `${ultimo.slice(0, 7)}-01`, fim: ultimo };
  }
  return { inicio: somarDias(hoje, -(Number(preset) - 1)), fim: hoje };
}

/**
 * Período de uma coluna do gráfico de evolução (dia, semana a partir de segunda ou mês), recortado ao período
 * atual: clicar numa coluna nunca amplia a consulta.
 */
export function periodoDaColuna(chave: string, granularidade: "dia" | "semana" | "mes", atual: { inicio: string; fim: string }): { inicio: string; fim: string } {
  const inicio = granularidade === "mes" ? `${chave}-01` : chave;
  const fim = granularidade === "dia" ? chave : granularidade === "semana" ? somarDias(chave, 6) : fimDoMes(`${chave}-01`);
  return { inicio: inicio < atual.inicio ? atual.inicio : inicio, fim: fim > atual.fim ? atual.fim : fim };
}

/** 05/11 (dia), 05/11 (semana), nov/26 (mês). */
export function rotuloDaChave(chave: string, granularidade: "dia" | "semana" | "mes"): string {
  if (granularidade === "mes") {
    const [a, m] = chave.split("-").map(Number);
    return `${["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][m - 1]}/${String(a).slice(2)}`;
  }
  const [, m, d] = chave.split("-");
  return `${d}/${m}`;
}

/** 11 h · 1,5 dia · 3 dias (horas corridas). */
export function formatarHoras(h: number | null): string {
  if (h === null) return "—";
  if (h < 48) return `${h.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h`;
  const dias = h / 24;
  return `${dias.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias`;
}

/** Data e hora no horário de Cuiabá. */
export const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Cuiaba", dateStyle: "short", timeStyle: "short" });

/** 05/11/2026 a 21/11/2026 */
export const textoPeriodo = (inicio: string, fim: string) => {
  const br = (d: string) => d.split("-").reverse().join("/");
  return inicio === fim ? br(inicio) : `${br(inicio)} a ${br(fim)}`;
};
