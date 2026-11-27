import { contextoMfa } from "@/lib/mfa-servidor";

/** Situação do MFA da sessão: nível atual e se já há um aplicativo autenticador confirmado. */
export async function GET() {
  const ctx = await contextoMfa();
  if ("negado" in ctx) return ctx.negado;
  const [{ data: nivel }, { data: fatores }] = await Promise.all([ctx.supabase.auth.mfa.getAuthenticatorAssuranceLevel(), ctx.supabase.auth.mfa.listFactors()]);
  const confirmado = (fatores?.totp ?? []).some((f) => f.status === "verified");
  return Response.json({ nivel: nivel?.currentLevel === "aal2" ? "aal2" : "aal1", fatorConfirmado: confirmado }, { headers: { "Cache-Control": "no-store" } });
}
