import { gerarRelatorioSaude } from "@/lib/health";
import { limparRegistrosIa } from "@/lib/ia/administracao";
import { permitir } from "@/lib/limite";

/** Limpeza dos registros da IA vencidos (retenção configurável): no máximo a cada 6 horas, para todas as instâncias. */
async function limparSeForHora(): Promise<void> {
  try {
    if (await permitir("limpeza-registros-ia", 1, 6 * 3_600_000)) {
      const r = await limparRegistrosIa();
      console.log("[limpeza-ia]", JSON.stringify(r));
    }
  } catch (e) {
    console.error("[limpeza-ia] não executada:", e instanceof Error ? e.message : e);
  }
}

// Route Handlers não são cacheados por padrão no Next.js 16: cada chamada mede o estado atual.
// Também é chamada todo dia pelo cron da Vercel (vercel.json): a consulta real ao banco conta como uso
// e impede que o Supabase pause o projeto por inatividade no plano gratuito.
// O mesmo agendamento diário faz a limpeza dos registros vencidos da IA (Sprint 24).
export async function GET() {
  const [relatorio] = await Promise.all([gerarRelatorioSaude(), limparSeForHora()]);
  return Response.json(relatorio, {
    status: relatorio.status === "falha" ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
