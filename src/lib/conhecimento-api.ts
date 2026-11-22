import "server-only";
import { z } from "zod";
import { LIMITES_PROCEDIMENTO, normalizarProcedimento, type Procedimento } from "./conhecimento";

const L = LIMITES_PROCEDIMENTO;

/** O que a tela da base de conhecimento envia para criar ou editar um procedimento. */
export const EntradaProcedimento = z.object({
  servicoId: z.string().regex(/^[a-z0-9-]{2,40}$/, "Escolha um serviço do catálogo."),
  titulo: z.string().trim().min(3, "Título com ao menos 3 letras.").max(L.titulo),
  gatilhos: z.array(z.string().max(L.gatilho, `Gatilho com até ${L.gatilho} letras.`)).max(L.gatilhos, `No máximo ${L.gatilhos} gatilhos.`),
  passos: z.array(z.string().max(L.passo, `Passo com até ${L.passo} letras.`)).max(L.passos, `No máximo ${L.passos} passos.`),
  fonte: z.string().trim().max(L.fonte),
  publico: z.array(z.enum(["externo", "servidor", "sti"])).max(3),
  ativo: z.boolean(),
});

export type EntradaProcedimento = z.infer<typeof EntradaProcedimento>;

export const procedimentoDaEntrada = (id: string, e: EntradaProcedimento): Procedimento => normalizarProcedimento({ id, ...e });

export const erroDeFormato = (erro: z.ZodError) => erro.issues[0]?.message ?? "Dados inválidos.";
