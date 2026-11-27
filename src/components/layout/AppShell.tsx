"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { KeyRound, Leaf, LogOut, Menu, User, X } from "lucide-react";
import { PERFIS, type Perfil, type Usuario } from "@/lib/perfil";
import { DicaInstalar, ItemInstalarMenu } from "@/components/pwa/DicaInstalar";
import { abasDoCelular, menuMarcado } from "./abas";
import { NAV_ADMIN, NAV_PRINCIPAL, estaAtivo, itensVisiveis, rotuloCurtoPara, rotuloPara, type ItemNavegacao } from "./navegacao";
import { UsuarioContexto, type EstadoUsuario } from "./usuario";

const TODOS = [...NAV_PRINCIPAL, ...NAV_ADMIN];

function LinkNav({ item, ativo, perfil, aoClicar }: { item: ItemNavegacao; ativo: boolean; perfil?: Perfil | null; aoClicar: () => void }) {
  const Icone = item.icone;
  const base = "flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left transition";
  const estilo = ativo
    ? "bg-brand-primary text-white shadow-lg"
    : item.destaque
      ? "text-white ring-1 ring-brand-primary/60 hover:bg-gray-800"
      : "text-gray-300 hover:bg-gray-800 hover:text-white";
  return (
    <Link href={item.href} onClick={aoClicar} aria-current={ativo ? "page" : undefined} className={`${base} ${estilo}`}>
      <Icone className="size-5 shrink-0" aria-hidden />
      <span>{rotuloPara(item, perfil)}</span>
    </Link>
  );
}

function Marca({ versao }: { versao: string }) {
  return (
    <div className="flex items-center gap-3">
      <Leaf className="size-7 text-green-400" aria-hidden />
      <div>
        <p className="text-lg font-bold uppercase tracking-wider">STI Atende</p>
        <p className="text-xs text-gray-400">
          SEMA-MT · <span title="Versão do sistema">v{versao}</span>
        </p>
      </div>
    </div>
  );
}


type PerfilNav = Perfil | null | undefined;

/** `pathname` null = rota ainda desconhecida (pré-renderização): mostra os links sem destacar nenhum. */
function ListaNav({ pathname, perfil, aoNavegar }: { pathname: string | null; perfil: PerfilNav; aoNavegar: () => void }) {
  const ativo = (href: string) => pathname !== null && estaAtivo(pathname, href, TODOS);
  const principal = itensVisiveis(NAV_PRINCIPAL, perfil);
  const admin = itensVisiveis(NAV_ADMIN, perfil);
  return (
    <nav aria-label="Navegação principal" className="flex-1 space-y-2 overflow-y-auto p-4">
      {principal.map((item) => (
        <LinkNav key={item.href} item={item} perfil={perfil} ativo={ativo(item.href)} aoClicar={aoNavegar} />
      ))}
      {admin.length > 0 && (
        <div className="mt-6 border-t border-gray-700 pt-6">
          <p className="mb-2 px-4 text-xs uppercase tracking-wider text-gray-500">Administração</p>
          <div className="space-y-2">
            {admin.map((item) => (
              <LinkNav key={item.href} item={item} perfil={perfil} ativo={ativo(item.href)} aoClicar={aoNavegar} />
            ))}
          </div>
        </div>
      )}
    </nav>
  );
}

/** Lê a URL para destacar o item ativo. Em rotas com parâmetro dinâmico (/chamados/[id]) isso só existe na requisição. */
function NavComRota(props: { perfil: PerfilNav; aoNavegar: () => void }) {
  return <ListaNav pathname={usePathname()} {...props} />;
}

function ConteudoSidebar({ usuario, aoNavegar, celular = false }: { usuario: EstadoUsuario; aoNavegar: () => void; celular?: boolean }) {
  const router = useRouter();
  async function sair() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
    router.refresh(); // descarta páginas em cache da sessão anterior
  }
  const perfil = usuario === undefined ? undefined : (usuario?.perfil ?? null);
  return (
    <>
      <Suspense fallback={<ListaNav pathname={null} perfil={perfil} aoNavegar={aoNavegar} />}>
        <NavComRota perfil={perfil} aoNavegar={aoNavegar} />
      </Suspense>
      {celular && <ItemInstalarMenu />}
      <div className="flex items-center gap-3 border-t border-gray-700 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-sm">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gray-600">
          <User className="size-4" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{usuario ? usuario.nome : usuario === null ? "Modo local" : "..."}</p>
          <p className="text-xs text-gray-400">
            {usuario ? PERFIS[usuario.perfil].rotulo : usuario === null ? "Sem login configurado" : ""}
          </p>
        </div>
        {usuario && (
          <Link href="/conta" onClick={aoNavegar} aria-label="Minha conta (trocar senha)" title="Minha conta" className="rounded-lg p-2 text-gray-300 hover:bg-gray-800 hover:text-white">
            <KeyRound className="size-4" aria-hidden />
          </Link>
        )}
        {usuario && (
          <button onClick={sair} aria-label="Sair" title="Sair" className="rounded-lg p-2 text-gray-300 hover:bg-gray-800 hover:text-white">
            <LogOut className="size-4" aria-hidden />
          </button>
        )}
      </div>
    </>
  );
}

/** Celular: barra de abas fixa embaixo (Sprint 22). "Menu" abre a gaveta com as demais telas, o perfil e Sair. */
function BarraAbas({ pathname, perfil, menuAberto, aoAbrirMenu }: { pathname: string | null; perfil: PerfilNav; menuAberto: boolean; aoAbrirMenu: () => void }) {
  const ativo = (href: string) => pathname !== null && estaAtivo(pathname, href, TODOS);
  const abas = abasDoCelular(itensVisiveis(NAV_PRINCIPAL, perfil));
  const menuAtivo = menuAberto || menuMarcado(pathname, abas, ativo);
  const estiloAba = (marcada: boolean) =>
    `flex w-full flex-col items-center gap-0.5 px-1 pb-2 pt-1.5 text-[11px] font-medium transition ${marcada ? "text-brand-primary" : "text-gray-500 active:text-gray-800"}`;
  const fundoIcone = (marcada: boolean) => `flex h-7 w-14 items-center justify-center rounded-full transition ${marcada ? "bg-brand-light" : ""}`;
  return (
    <nav aria-label="Navegação do celular" className="border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="flex">
        {abas.map((item) => {
          const Icone = item.icone;
          const marcada = !menuAberto && ativo(item.href);
          return (
            <li key={item.href} className="min-w-0 flex-1">
              <Link href={item.href} aria-current={marcada ? "page" : undefined} className={estiloAba(marcada)}>
                <span className={fundoIcone(marcada)}>
                  <Icone className="size-5" aria-hidden />
                </span>
                <span className="max-w-full truncate">{rotuloCurtoPara(item, perfil)}</span>
              </Link>
            </li>
          );
        })}
        <li className="min-w-0 flex-1">
          <button onClick={aoAbrirMenu} aria-expanded={menuAberto} aria-haspopup="dialog" className={estiloAba(menuAtivo)}>
            <span className={fundoIcone(menuAtivo)}>
              <Menu className="size-5" aria-hidden />
            </span>
            <span>Menu</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}

/** Lê a URL para marcar a aba ativa (mesmo cuidado de NavComRota com rotas dinâmicas). */
function AbasComRota(props: { perfil: PerfilNav; menuAberto: boolean; aoAbrirMenu: () => void }) {
  return <BarraAbas pathname={usePathname()} {...props} />;
}

export function AppShell({ children, versao, demonstracao, aviso }: { children: ReactNode; versao: string; demonstracao: boolean; aviso?: ReactNode }) {
  const [menuAberto, setMenuAberto] = useState(false);
  const [usuario, setUsuario] = useState<EstadoUsuario>(undefined);
  const fechar = () => setMenuAberto(false);
  const abrir = () => setMenuAberto(true);
  const perfil: PerfilNav = usuario === undefined ? undefined : (usuario?.perfil ?? null);

  useEffect(() => {
    let ativo = true;
    fetch("/api/eu", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { usuario: null }))
      .then((d: { usuario: Usuario | null }) => ativo && setUsuario(d.usuario))
      .catch(() => ativo && setUsuario(null));
    return () => {
      ativo = false;
    };
  }, []);

  return (
    // O fundo escuro cobre a faixa da barra de status do celular (app instalado em tela cheia).
    <div className="flex h-dvh overflow-hidden bg-brand-dark pt-[env(safe-area-inset-top)]">
      {/* Desktop: barra lateral fixa */}
      <aside className="hidden w-64 shrink-0 flex-col bg-brand-dark text-white shadow-xl md:flex">
        <div className="border-b border-gray-700 p-6">
          <Marca versao={versao} />
        </div>
        <ConteudoSidebar usuario={usuario} aoNavegar={fechar} />
      </aside>

      {/* Celular: gaveta sobreposta */}
      {menuAberto && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button aria-label="Fechar menu" className="absolute inset-0 bg-black/50" onClick={fechar} />
          <aside className="relative flex h-full w-72 max-w-[85%] flex-col bg-brand-dark pt-[env(safe-area-inset-top)] text-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-700 p-4">
              <Marca versao={versao} />
              <button onClick={fechar} aria-label="Fechar menu" className="rounded-lg p-2 hover:bg-gray-800">
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <ConteudoSidebar usuario={usuario} aoNavegar={fechar} celular />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col bg-gray-50">
        <header className="flex items-center bg-brand-dark px-4 py-2.5 text-white md:hidden">
          <Marca versao={versao} />
        </header>
        {demonstracao && (
          <p role="status" className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
            <strong>Modo demonstração:</strong> dados de exemplo em memória. Nada é salvo e não há login.
          </p>
        )}
        {aviso}
        <DicaInstalar />
        <main className="flex-1 overflow-y-auto bg-gray-50 md:pb-[env(safe-area-inset-bottom)]">
          <UsuarioContexto.Provider value={usuario}>{children}</UsuarioContexto.Provider>
        </main>
        <Suspense fallback={<BarraAbas pathname={null} perfil={perfil} menuAberto={menuAberto} aoAbrirMenu={abrir} />}>
          <AbasComRota perfil={perfil} menuAberto={menuAberto} aoAbrirMenu={abrir} />
        </Suspense>
      </div>
    </div>
  );
}
