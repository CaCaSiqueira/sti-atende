import "server-only";
import { z } from "zod";
import { LIMITES_CATEGORIA, normalizarCategoria, type Categoria } from "./analise/classificacao";

const L = LIMITES_CATEGORIA;

/** O que a tela de categorias envia para criar ou editar (o código é gerado do nome no servidor). */
export const EntradaCategoria = z.object({
  nome: z.string().trim().min(3, "Nome com ao menos 3 letras.").max(L.nome, `Nome com até ${L.nome} letras.`),
  servicoId: z.string().regex(/^[a-z0-9-]{2,40}$/).nullable(),
  descricao: z.string().trim().max(L.descricao, `Descrição com até ${L.descricao} letras.`).nullable(),
  gatilhos: z.array(z.string().max(L.gatilho, `Gatilho com até ${L.gatilho} letras.`)).max(L.gatilhos, `No máximo ${L.gatilhos} gatilhos.`),
  ativo: z.boolean(),
});

export type EntradaCategoria = z.infer<typeof EntradaCategoria>;

export const categoriaDaEntrada = (id: string, e: EntradaCategoria): Categoria =>
  normalizarCategoria({ id, nome: e.nome, servicoId: e.servicoId, descricao: e.descricao, gatilhos: e.gatilhos, ativo: e.ativo });

export const erroDeFormato = (erro: z.ZodError) => erro.issues[0]?.message ?? "Dados inválidos.";

/** Toda alteração de categoria é só da STI; o limite evita cliques em série. */
export const LIMITE_ALTERACOES = { vezes: 30, janelaMs: 60_000 } as const;
