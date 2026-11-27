import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { authConfigurada, clienteAuth, sessaoDaApi } from "@/lib/auth";
import { registrarEventoSeguranca } from "@/lib/eventos-seguranca";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { problemasSenha } from "@/lib/senha";

const Entrada = z.object({ atual: z.string().min(1).max(200), nova: z.string().min(1).max(200) });

/**
 * Troca de senha (Sprint 24.2, achados A-05 e A-06; ASVS V6.2.2, V6.2.3, V6.2.4, V7.4.3):
 * - pede a senha atual, conferida num cliente à parte (a sessão em uso não muda nem perde o segundo fator);
 * - a nova segue a política (`lib/senha.ts`);
 * - depois da troca, as outras sessões da conta são encerradas;
 * - tudo vai para os eventos de segurança, nunca a senha.
 */
export async function POST(req: Request) {
  const ip = ipDaRequisicao(req);
  if (!(await permitir(`senha:${ip}`, 5, 15 * 60_000))) {
    return Response.json({ erro: "Muitas tentativas. Aguarde alguns minutos." }, { status: 429 });
  }
  const sessao = await sessaoDaApi();
  if ("negado" in sessao) return sessao.negado;
  const { usuario } = sessao;
  if (!usuario || !authConfigurada()) return Response.json({ erro: "A troca de senha não existe no modo de demonstração." }, { status: 400 });

  const entrada = Entrada.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: "Informe a senha atual e a nova." }, { status: 400 });
  const { atual, nova } = entrada.data;
  const problemas = problemasSenha(nova, { email: usuario.email, atual });
  if (problemas.length) return Response.json({ erro: "A nova senha não atende à política.", problemas }, { status: 400 });

  const evento = { usuarioId: usuario.id, perfil: usuario.perfil, rota: "/api/auth/senha", metodo: "POST", ip };
  try {
    const conferencia = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error: erroAtual } = await conferencia.auth.signInWithPassword({ email: usuario.email, password: atual });
    if (erroAtual) {
      await registrarEventoSeguranca({ ...evento, tipo: "senha_troca_falha", detalhe: { motivo: "senha_atual" } });
      return Response.json({ erro: "A senha atual não confere." }, { status: 400 });
    }
    await conferencia.auth.signOut({ scope: "local" });

    const supabase = await clienteAuth();
    const { error } = await supabase.auth.updateUser({ password: nova });
    if (error) {
      await registrarEventoSeguranca({ ...evento, tipo: "senha_troca_falha", detalhe: { motivo: error.code ?? "supabase" } });
      const mesma = error.code === "same_password";
      return Response.json({ erro: mesma ? "A nova senha precisa ser diferente da atual." : "Não foi possível trocar a senha agora." }, { status: mesma ? 400 : 502 });
    }
    await supabase.auth.signOut({ scope: "others" });
    await registrarEventoSeguranca({ ...evento, tipo: "senha_trocada" });
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[api/auth/senha]", e instanceof Error ? e.message : e);
    return Response.json({ erro: "Não foi possível trocar a senha agora." }, { status: 500 });
  }
}
