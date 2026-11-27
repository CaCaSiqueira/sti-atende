import { z } from "zod";
import { clienteAuth } from "@/lib/auth";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { registrarEventoSeguranca } from "@/lib/eventos-seguranca";
import { perfilDe } from "@/lib/perfil";

const Entrada = z.object({ email: z.string().trim().email().max(200), senha: z.string().min(6).max(200) });

export async function POST(req: Request) {
  // Freia tentativas de adivinhar senha.
  const ip = ipDaRequisicao(req);
  if (!(await permitir(`login:${ip}`, 10, 60_000))) {
    await registrarEventoSeguranca({ tipo: "login_bloqueado", rota: "/api/auth/login", metodo: "POST", ip });
    return Response.json({ erro: "Muitas tentativas. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = Entrada.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: "Informe e-mail e senha válidos." }, { status: 400 });

  const supabase = await clienteAuth();
  const { data, error } = await supabase.auth.signInWithPassword({ email: entrada.data.email, password: entrada.data.senha });
  // Mensagem genérica: não revela se o e-mail existe. O registro não guarda o e-mail (ASVS V16.3.1, sem dado pessoal).
  if (error || !data.user) {
    await registrarEventoSeguranca({ tipo: "login_falha", rota: "/api/auth/login", metodo: "POST", ip });
    return Response.json({ erro: "E-mail ou senha incorretos." }, { status: 401 });
  }
  const perfil = perfilDe(data.user.app_metadata);
  await registrarEventoSeguranca({ tipo: "login_sucesso", usuarioId: data.user.id, perfil, rota: "/api/auth/login", metodo: "POST", ip, detalhe: { fator: "senha" } });
  return Response.json({ ok: true, mfa: perfil === "sti" });
}
