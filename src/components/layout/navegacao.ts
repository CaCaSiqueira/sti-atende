import { BookOpen, BookOpenCheck, Bot, ChartColumnBig, ChartPie, CirclePlus, Search, Settings, Tags, type LucideIcon } from "lucide-react";
import type { Perfil } from "@/lib/perfil";

export interface ItemNavegacao {
  href: string;
  rotulo: string;
  /** Rótulo alternativo para quem não é da STI (usuário externo ou interno). */
  rotuloUsuario?: string;
  /** Rótulo na barra de abas do celular (Sprint 22), que tem pouco espaço. */
  rotuloCurto?: string;
  /** Rótulo curto para quem não é da STI. */
  rotuloCurtoUsuario?: string;
  icone: LucideIcon;
  destaque?: boolean;
  /** Perfis que veem o item; ausente = todos. */
  perfis?: Perfil[];
}

export const NAV_PRINCIPAL: ItemNavegacao[] = [
  { href: "/assistente", rotulo: "Assistente IA", rotuloCurto: "Assistente", icone: Bot, destaque: true },
  { href: "/visao-geral", rotulo: "Visão Geral", rotuloCurto: "Visão geral", icone: ChartPie, perfis: ["sti"] },
  { href: "/chamados", rotulo: "Consultar Chamados", rotuloUsuario: "Meus Chamados", rotuloCurto: "Chamados", rotuloCurtoUsuario: "Meus chamados", icone: Search },
  { href: "/chamados/novo", rotulo: "Novo Chamado Manual", rotuloCurto: "Novo", icone: CirclePlus },
];

export const NAV_ADMIN: ItemNavegacao[] = [
  { href: "/inteligencia", rotulo: "Inteligência de Chamados", icone: ChartColumnBig, perfis: ["sti"] },
  { href: "/catalogo", rotulo: "Catálogo de Serviços", icone: BookOpen, perfis: ["sti"] },
  { href: "/categorias", rotulo: "Categorias Técnicas", icone: Tags, perfis: ["sti"] },
  { href: "/conhecimento", rotulo: "Base de Conhecimento", icone: BookOpenCheck, perfis: ["sti"] },
  { href: "/configuracoes", rotulo: "Configurações", icone: Settings, perfis: ["sti"] },
];

/**
 * Filtra pelo perfil. `perfil` null = sem login configurado (dev local): mostra tudo.
 * `undefined` = ainda carregando: mostra só os itens comuns, para não piscar itens restritos.
 */
export function itensVisiveis(itens: ItemNavegacao[], perfil: Perfil | null | undefined): ItemNavegacao[] {
  if (perfil === null) return itens;
  return itens.filter((i) => !i.perfis || (perfil !== undefined && i.perfis.includes(perfil)));
}

/** Rótulo do item para o perfil: "Meus Chamados" para usuários, "Consultar Chamados" para a STI. */
export function rotuloPara(item: ItemNavegacao, perfil: Perfil | null | undefined): string {
  return perfil && perfil !== "sti" && item.rotuloUsuario ? item.rotuloUsuario : item.rotulo;
}

/** Rótulo da aba no celular; sem rótulo curto, usa o normal. */
export function rotuloCurtoPara(item: ItemNavegacao, perfil: Perfil | null | undefined): string {
  if (perfil && perfil !== "sti" && item.rotuloCurtoUsuario) return item.rotuloCurtoUsuario;
  return item.rotuloCurto ?? rotuloPara(item, perfil);
}

/** "/chamados" não deve ficar ativo quando a rota é "/chamados/novo". */
export function estaAtivo(pathname: string, href: string, todos: ItemNavegacao[]): boolean {
  if (pathname === href) return true;
  if (!pathname.startsWith(`${href}/`)) return false;
  return !todos.some((i) => i.href !== href && i.href.startsWith(href) && pathname.startsWith(i.href));
}
