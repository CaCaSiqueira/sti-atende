import { cookies } from "next/headers";
import { clienteAuth, obterUsuario } from "@/lib/auth";
import { registrarEventoSeguranca } from "@/lib/eventos-seguranca";
import { ipDaRequisicao } from "@/lib/limite";
import { COOKIE_ATIVIDADE, nomeCookie } from "@/lib/sessao";

/**
 * Sair: encerra a sessão no Supabase (todas as sessões da conta, o padrão do Supabase) e pede ao navegador para
 * apagar o que guardou deste site (Sprint 24.2, achado A-12; ASVS V14.3.1).
 */
export async function POST(req: Request) {
  const usuario = await obterUsuario().catch(() => null);
  const supabase = await clienteAuth();
  await supabase.auth.signOut();
  const producao = process.env.NODE_ENV === "production";
  (await cookies()).set(nomeCookie(COOKIE_ATIVIDADE, producao), "", { path: "/", maxAge: 0, httpOnly: true, secure: producao, sameSite: "lax" });
  if (usuario) await registrarEventoSeguranca({ tipo: "logout", usuarioId: usuario.id, perfil: usuario.perfil, rota: "/api/auth/logout", metodo: "POST", ip: ipDaRequisicao(req) });
  return Response.json({ ok: true }, { headers: { "Clear-Site-Data": '"cache", "storage"', "Cache-Control": "no-store" } });
}
