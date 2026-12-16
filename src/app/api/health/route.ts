import { authConfigurada, nivelDeAutenticacao, obterUsuario } from "@/lib/auth";
import { limparEventosApp } from "@/lib/eventos-seguranca";
import { gerarRelatorioSaude } from "@/lib/health";
import { cronAutorizado, podeLimpar, resumoPublico } from "@/lib/health-acesso";
import { limparRegistrosIa } from "@/lib/ia/administracao";
import { permitir } from "@/lib/limite";

/** Limpeza dos registros vencidos (IA e eventos de segurança): no máximo a cada 6 horas, para todas as instâncias. */
async function limparSeForHora(): Promise<void> {
  try {
    if (await permitir("limpeza-registros-ia", 1, 6 * 3_600_000)) {
      const r = await limparRegistrosIa();
      const eventos = await limparEventosApp();
      console.log("[limpeza-ia]", JSON.stringify({ ...r, eventosSegurancaApagados: eventos.apagados }));
    }
  } catch (e) {
    console.error("[limpeza-ia] não executada:", e instanceof Error ? e.message : e);
  }
}

/** Detalhes só para a STI com o segundo fator (ou sem login configurado, no modo de demonstração). */
async function stiAutenticada(): Promise<boolean> {
  const usuario = await obterUsuario().catch(() => null);
  if (usuario?.perfil !== "sti") return false;
  return !authConfigurada() || (await nivelDeAutenticacao()) === "aal2";
}

// Route Handlers não são cacheados por padrão no Next.js 16: cada chamada mede o estado atual.
// Também é chamada todo dia pelo cron da Vercel (vercel.json): a consulta real ao banco conta como uso, mas uma
// por dia não impediu a pausa do Supabase em 16/12/2026 (registro de decisões).
// Sprint 24.2 (A-11): o público vê só status, versão e hora; a limpeza, com CRON_SECRET, só pelo agendamento.
export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET;
  const cron = cronAutorizado(req.headers.get("authorization"), segredo);
  const [relatorio] = await Promise.all([gerarRelatorioSaude(), podeLimpar(cron, segredo) ? limparSeForHora() : Promise.resolve()]);
  const completo = cron || (await stiAutenticada());
  return Response.json(completo ? relatorio : resumoPublico(relatorio), {
    status: relatorio.status === "falha" ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
