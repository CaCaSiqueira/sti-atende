import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { MENSAGEM_BLOQUEADO, modoDoSistema } from "@/lib/ambiente";
import { ehPublica, exigeSti, perfilDe } from "@/lib/perfil";
import { exigeMfa, liberadaSemMfa, MENSAGEM_MFA_PENDENTE } from "@/lib/mfa";
import { origemPermitida } from "@/lib/origem";
import { COOKIE_ATIVIDADE, limitarValidade, MENSAGEM_SESSAO_EXPIRADA, nomeCookie, opcoesCookieSessao, regrasSessao, situacaoSessao } from "@/lib/sessao";

/**
 * Proxy (antigo middleware): renova a sessão do Supabase e protege as rotas.
 * - Pedido que altera dados vindo de outro site -> 403 (Sprint 24.2, A-19).
 * - Sem login -> /login (APIs respondem 401). Sessão vencida (8 h desde o login ou 1 h sem uso) é encerrada (A-04).
 * - STI sem o segundo fator -> /mfa (APIs respondem 403) (A-03).
 * - Quem não é da STI em rota da STI -> /assistente (APIs respondem 403).
 * - Configuração do Supabase incompleta, ou ausente na Vercel -> nada abre (503), exceto /api/health.
 * Permissões por chamado (ver, anexar, mudar status) ficam nas rotas, em lib/permissoes.ts.
 * Os registros daqui vão para os logs do servidor, sem dado pessoal (só rota, método, perfil e motivo).
 */
const PRODUCAO = process.env.NODE_ENV === "production";

function registrar(evento: string, dados: Record<string, string | null>) {
  console.warn(JSON.stringify({ origem: "proxy", evento, ...dados, em: new Date().toISOString() }));
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const ehApi = pathname.startsWith("/api/");

  if (ehApi && !origemPermitida(req.method, req.headers.get("origin"), { origin: req.nextUrl.origin, host: req.headers.get("x-forwarded-host") ?? req.headers.get("host") })) {
    registrar("origem_recusada", { rota: pathname, metodo: req.method });
    return NextResponse.json({ erro: "Pedido recusado: origem não permitida." }, { status: 403 });
  }

  const modo = modoDoSistema();
  if (modo === "bloqueado") return respostaBloqueada(req);
  // Modo demonstração (sem nenhuma chave, fora da Vercel): roda aberto com dados de exemplo em memória.
  if (modo === "demonstracao") return NextResponse.next();
  const url = process.env.SUPABASE_URL!;
  const chave = process.env.SUPABASE_PUBLISHABLE_KEY!;
  const regras = regrasSessao();
  const cookieAtividade = nomeCookie(COOKIE_ATIVIDADE, PRODUCAO);

  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(url, chave, {
    // Mesmas opções de lib/auth.ts (o proxy não importa módulos de servidor): só o servidor lê o cookie da sessão.
    cookieOptions: opcoesCookieSessao(PRODUCAO, regras),
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (lista) => {
        for (const { name, value } of lista) req.cookies.set(name, value);
        res = NextResponse.next({ request: req });
        for (const { name, value, options } of lista) res.cookies.set(name, value, limitarValidade(options, regras));
      },
    },
  });
  /** Respostas novas (redirecionamento, JSON) levam os cookies que o Supabase acabou de gravar ou apagar. */
  const comCookies = (nova: NextResponse) => {
    for (const c of res.cookies.getAll()) nova.cookies.set(c);
    return nova;
  };

  const { data } = await supabase.auth.getUser();
  let usuario = data.user;
  let expirou = false;
  if (usuario) {
    const situacao = situacaoSessao({ agora: Date.now(), ultimoLogin: usuario.last_sign_in_at, ultimaAtividade: req.cookies.get(cookieAtividade)?.value, regras });
    if (situacao !== "valida") {
      await supabase.auth.signOut({ scope: "local" });
      res.cookies.set(cookieAtividade, "", { path: "/", maxAge: 0, httpOnly: true, secure: PRODUCAO, sameSite: "lax" });
      registrar("sessao_expirada", { motivo: situacao, perfil: perfilDe(usuario.app_metadata), rota: pathname });
      usuario = null;
      expirou = true;
    }
  }

  if (pathname === "/login" && usuario) {
    return comCookies(NextResponse.redirect(new URL("/assistente", req.url)));
  }
  if (ehPublica(pathname)) return res;

  if (!usuario) {
    if (ehApi) return comCookies(NextResponse.json({ erro: expirou ? MENSAGEM_SESSAO_EXPIRADA : "Faça login para continuar." }, { status: 401 }));
    const destino = new URL("/login", req.url);
    destino.searchParams.set("voltar", pathname);
    if (expirou) destino.searchParams.set("expirou", "1");
    return comCookies(NextResponse.redirect(destino));
  }

  const perfil = perfilDe(usuario.app_metadata);
  if (exigeMfa(perfil) && !liberadaSemMfa(pathname)) {
    const { data: nivel, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || nivel?.currentLevel !== "aal2") {
      if (ehApi) {
        registrar("mfa_pendente", { rota: pathname, metodo: req.method, perfil });
        return comCookies(NextResponse.json({ erro: MENSAGEM_MFA_PENDENTE, mfa: true }, { status: 403 }));
      }
      const destino = new URL("/mfa", req.url);
      destino.searchParams.set("voltar", pathname);
      return comCookies(NextResponse.redirect(destino));
    }
  }

  if (exigeSti(pathname) && perfil !== "sti") {
    registrar("acesso_negado", { rota: pathname, metodo: req.method, perfil });
    if (ehApi) return comCookies(NextResponse.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 }));
    return comCookies(NextResponse.redirect(new URL("/assistente", req.url)));
  }

  // Última atividade (inatividade de 1 h, A-04): só o servidor lê e grava.
  res.cookies.set(cookieAtividade, String(Date.now()), { path: "/", httpOnly: true, secure: PRODUCAO, sameSite: "lax", maxAge: Math.round(regras.maxMs / 1000) });
  return res;
}

/** Falha fechado: sem configuração completa, não roda sem login nem com dados que não são salvos. */
function respostaBloqueada(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // A Saúde do Sistema responde (com status "falha") para o monitoramento enxergar o problema.
  if (pathname === "/api/health") return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ erro: MENSAGEM_BLOQUEADO }, { status: 503 });
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>STI Atende indisponível</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#1f2937;font-family:system-ui,sans-serif;padding:16px">
<main style="max-width:440px;background:#fff;border-radius:16px;padding:32px;color:#1f2937">
<h1 style="margin:0 0 8px;font-size:22px">STI Atende indisponível</h1>
<p style="margin:0 0 12px;line-height:1.5">${MENSAGEM_BLOQUEADO}</p>
<p style="margin:0;color:#6b7280;font-size:14px;line-height:1.5">A equipe da STI já pode ver o problema em /api/health. Tente novamente mais tarde.</p>
</main></body></html>`;
  return new NextResponse(html, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

export const config = {
  // Tudo, menos arquivos estáticos e imagens.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
