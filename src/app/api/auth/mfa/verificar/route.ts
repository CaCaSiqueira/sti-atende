import { z } from "zod";
import { contextoMfa } from "@/lib/mfa-servidor";
import { codigoTotpValido } from "@/lib/mfa";
import { registrarEventoSeguranca } from "@/lib/eventos-seguranca";
import { ipDaRequisicao, permitir } from "@/lib/limite";

const Entrada = z.object({ codigo: z.string().refine(codigoTotpValido, "Use os 6 dígitos do aplicativo."), fatorId: z.string().uuid().optional() });

/**
 * Confere o código do aplicativo autenticador e eleva a sessão ao segundo fator (aal2). Na primeira vez, também
 * confirma a inscrição. Cada código vale uma vez (o Supabase garante). Limite por IP contra tentativa e erro.
 */
export async function POST(req: Request) {
  const ip = ipDaRequisicao(req);
  if (!(await permitir(`mfa-verificar:${ip}`, 10, 5 * 60_000))) {
    return Response.json({ erro: "Muitas tentativas. Aguarde alguns minutos." }, { status: 429 });
  }
  const ctx = await contextoMfa();
  if ("negado" in ctx) return ctx.negado;
  const entrada = Entrada.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: "Use os 6 dígitos do aplicativo autenticador." }, { status: 400 });

  const { data: fatores } = await ctx.supabase.auth.mfa.listFactors();
  const totp = (fatores?.all ?? []).filter((f) => f.factor_type === "totp");
  const confirmado = totp.find((f) => f.status === "verified");
  // Com um aplicativo já confirmado, só ele vale; sem ele, vale o que está sendo inscrito agora.
  const fator = confirmado ?? totp.find((f) => f.id === entrada.data.fatorId);
  const evento = { usuarioId: ctx.usuario.id, perfil: ctx.usuario.perfil, rota: "/api/auth/mfa/verificar", metodo: "POST", ip };
  if (!fator) return Response.json({ erro: "Configure o aplicativo autenticador primeiro." }, { status: 409 });

  const { error } = await ctx.supabase.auth.mfa.challengeAndVerify({ factorId: fator.id, code: entrada.data.codigo });
  if (error) {
    await registrarEventoSeguranca({ ...evento, tipo: "mfa_falha", detalhe: { etapa: confirmado ? "verificacao" : "inscricao" } });
    return Response.json({ erro: "Código inválido ou vencido. Confira o relógio do celular e tente o código novo." }, { status: 400 });
  }
  await registrarEventoSeguranca({ ...evento, tipo: confirmado ? "mfa_verificado" : "mfa_inscricao", detalhe: { fator: "totp" } });
  return Response.json({ ok: true });
}
