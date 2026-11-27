import "server-only";
import { authConfigurada, clienteAuth, obterUsuario } from "./auth";
import { exigeMfa } from "./mfa";
import type { Usuario } from "./perfil";

/**
 * Apoio às rotas do MFA (Sprint 24.2, A-03). Só a STI usa o MFA por enquanto (decisão de 27/11/2026).
 * Devolve o usuário e o cliente da sessão, ou a resposta de recusa.
 */
export async function contextoMfa(): Promise<{ usuario: Usuario; supabase: Awaited<ReturnType<typeof clienteAuth>> } | { negado: Response }> {
  if (!authConfigurada()) return { negado: Response.json({ erro: "O MFA não existe no modo de demonstração." }, { status: 400 }) };
  const usuario = await obterUsuario();
  if (!usuario) return { negado: Response.json({ erro: "Faça login para continuar." }, { status: 401 }) };
  if (!exigeMfa(usuario.perfil)) return { negado: Response.json({ erro: "O MFA está disponível só para a equipe da STI." }, { status: 403 }) };
  return { usuario, supabase: await clienteAuth() };
}
