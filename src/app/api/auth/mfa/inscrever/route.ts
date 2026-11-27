import { contextoMfa } from "@/lib/mfa-servidor";
import { ipDaRequisicao, permitir } from "@/lib/limite";

/**
 * Inscreve o aplicativo autenticador (TOTP). Só quando ainda não há um confirmado: trocar de aparelho é feito pela
 * STI no painel do Supabase, depois de conferir a identidade (ASVS V6.4.4; processo documentado).
 * Tentativas anteriores não confirmadas são descartadas.
 */
export async function POST(req: Request) {
  if (!(await permitir(`mfa-inscrever:${ipDaRequisicao(req)}`, 5, 15 * 60_000))) {
    return Response.json({ erro: "Muitas tentativas. Aguarde alguns minutos." }, { status: 429 });
  }
  const ctx = await contextoMfa();
  if ("negado" in ctx) return ctx.negado;
  const { data: fatores } = await ctx.supabase.auth.mfa.listFactors();
  const todos = fatores?.all ?? [];
  if (todos.some((f) => f.factor_type === "totp" && f.status === "verified")) {
    return Response.json({ erro: "Já existe um aplicativo autenticador confirmado. Para trocar de aparelho, fale com a STI." }, { status: 409 });
  }
  for (const f of todos.filter((x) => x.factor_type === "totp" && x.status !== "verified")) await ctx.supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await ctx.supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "STI Atende" });
  if (error || !data) {
    console.error("[api/auth/mfa/inscrever]", error?.message);
    return Response.json({ erro: "Não foi possível preparar o MFA agora." }, { status: 502 });
  }
  const qr = data.totp.qr_code.startsWith("data:") ? data.totp.qr_code : `data:image/svg+xml;utf-8,${encodeURIComponent(data.totp.qr_code)}`;
  return Response.json({ fatorId: data.id, qrCode: qr, segredo: data.totp.secret }, { headers: { "Cache-Control": "no-store" } });
}
