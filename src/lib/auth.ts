import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { MENSAGEM_BLOQUEADO, modoDoSistema } from "./ambiente";
import { PERFIS, ehPerfil, perfilDe, type Usuario } from "./perfil";
import { exigeMfa, MENSAGEM_MFA_PENDENTE } from "./mfa";
import { limitarValidade, opcoesCookieSessao } from "./sessao";

/**
 * Sessão do usuário (Supabase Auth via cookies).
 * Usa a chave PUBLICÁVEL: login e sessão. Os dados continuam acessados só pela chave secreta (lib/supabase.ts).
 */
export function authConfigurada(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY);
}

/**
 * Cookie da sessão (revisão de segurança, Sprint 21; Sprint 24.2, achados A-04 e A-09): só o servidor lê (httpOnly),
 * só vai por HTTPS em produção, não acompanha pedidos vindos de outros sites (lax), usa o prefixo `__Host-` em produção
 * e vale no máximo a duração da sessão (8 h). O sistema não usa o Supabase no navegador.
 */
export const OPCOES_COOKIE_SESSAO = opcoesCookieSessao(process.env.NODE_ENV === "production");

/** Cliente novo a cada requisição, como exige o @supabase/ssr. */
export async function clienteAuth() {
  const loja = await cookies();
  return createServerClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: OPCOES_COOKIE_SESSAO,
    cookies: {
      getAll: () => loja.getAll(),
      setAll: (lista) => {
        try {
          for (const { name, value, options } of lista) loja.set(name, value, limitarValidade(options));
        } catch {
          // Chamado durante a renderização: o proxy já cuida de renovar a sessão.
        }
      },
    },
  });
}

/**
 * Só no desenvolvimento sem Supabase: PERFIL_LOCAL=externo|servidor|sti simula um usuário logado
 * para testar as telas de cada perfil. Com o login configurado, a variável é ignorada.
 */
function usuarioLocal(): Usuario | null {
  const perfil = process.env.PERFIL_LOCAL;
  if (!ehPerfil(perfil)) return null;
  return { id: `local-${perfil}`, nome: `Teste local (${PERFIS[perfil].rotulo})`, email: "", perfil };
}

/**
 * Para rotas de API: o usuário logado, ou uma resposta 401 quando o login está configurado e não há sessão.
 * O proxy já barra quem não está logado; esta checagem é a segunda camada.
 * `usuario: null` só acontece sem login configurado (desenvolvimento local).
 */
export async function sessaoDaApi(): Promise<{ usuario: Usuario | null } | { negado: Response }> {
  if (modoDoSistema() === "bloqueado") {
    return { negado: Response.json({ erro: MENSAGEM_BLOQUEADO }, { status: 503 }) };
  }
  const usuario = await obterUsuario();
  if (authConfigurada() && !usuario) {
    return { negado: Response.json({ erro: "Faça login para continuar." }, { status: 401 }) };
  }
  // Segunda camada do MFA (a primeira é o proxy): a STI só usa as APIs depois de confirmar o segundo fator.
  if (usuario && authConfigurada() && exigeMfa(usuario.perfil) && (await nivelDeAutenticacao()) !== "aal2") {
    return { negado: Response.json({ erro: MENSAGEM_MFA_PENDENTE, mfa: true }, { status: 403 }) };
  }
  return { usuario };
}

/** Nível da sessão atual: "aal2" depois do segundo fator; "aal1" só com a senha. Erro conta como "aal1". */
export async function nivelDeAutenticacao(): Promise<"aal1" | "aal2"> {
  if (!authConfigurada()) return "aal1";
  const supabase = await clienteAuth();
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return !error && data?.currentLevel === "aal2" ? "aal2" : "aal1";
}

/** Usuário logado, ou null. Valida o token no Supabase (getUser), não só lê o cookie. */
export async function obterUsuario(): Promise<Usuario | null> {
  // Sem login configurado: só o modo demonstração tem "usuário"; configuração incompleta não tem ninguém.
  if (!authConfigurada()) return modoDoSistema() === "demonstracao" ? usuarioLocal() : null;
  const supabase = await clienteAuth();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const u = data.user;
  const nome = typeof u.user_metadata?.nome === "string" ? u.user_metadata.nome : (u.email ?? "Usuário");
  return { id: u.id, nome, email: u.email ?? "", perfil: perfilDe(u.app_metadata) };
}
