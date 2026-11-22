import { z } from "zod";
import type { Chamado, ChamadoUsuario } from "../types/chamado";
import { normalizar } from "./roteamento.ts";
import { statusParaUsuario } from "./setores.ts";

/**
 * Consulta de Chamados / Meus Chamados em páginas, com busca e filtros feitos no banco (Sprint 21).
 * Regras puras: entrada da API, termo de busca e o que o usuário (não STI) pode ver.
 */

export const TAMANHO_PAGINA_LISTA = 50;

export const EntradaLista = z.object({
  busca: z.string().trim().max(100).default(""),
  status: z.enum(["todos", "nao_resolvidos", "aberto", "em_analise", "aguardando_terceiros", "resolvido"]).default("todos"),
  setor: z.enum(["todos", "CSTI", "GATI", "INFRA", "TRIAGEM"]).default("todos"),
  servico: z.string().regex(/^[a-z0-9_-]{2,40}$/).default("todos"),
  meus: z.enum(["0", "1"]).default("0").transform((v) => v === "1"),
  pagina: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type EntradaLista = z.infer<typeof EntradaLista>;

export interface PaginaLista<T> {
  chamados: T[];
  total: number;
  pagina: number;
  paginas: number;
}

/** Termo de busca como a coluna `busca` do banco: sem acento, minúsculas, sem "#" e sem curingas do LIKE. */
export const termoDeBusca = (busca: string) => normalizar(busca.trim().replace(/^#/, "")).replace(/[%_\\*(),]/g, " ").replace(/\s+/g, " ").trim();

/** O usuário recebe só o que vê: sem setor, responsável nem detalhes da operação da STI. */
export const visaoUsuario = (c: Chamado): ChamadoUsuario => ({
  id: c.id,
  assunto: c.assunto,
  solicitante: c.solicitante,
  status: statusParaUsuario(c.status),
  rpEquipamento: c.rpEquipamento,
  totalAnexos: c.totalAnexos,
});
