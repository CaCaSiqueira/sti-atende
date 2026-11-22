import "server-only";
import { z } from "zod";
import { limparTermos, type Servico } from "./catalogo";

/** O que a tela do catálogo envia para criar ou editar um serviço (o código é gerado no servidor). */
export const EntradaServico = z.object({
  nome: z.string().trim().min(2, "Nome com ao menos 2 letras.").max(60),
  grupo: z.string().regex(/^[a-z0-9-]{2,40}$/).nullable(),
  intencao: z.enum(["pop_car", "sistemas", "hardware", "infraestrutura"]),
  sinonimos: z.array(z.string().max(60, "Sinônimo com até 60 letras.")).max(30, "No máximo 30 sinônimos."),
  expressoes: z.array(z.string().max(100, "Expressão com até 100 letras.")).max(30, "No máximo 30 expressões."),
  pergunta: z.string().trim().max(200).nullable(),
  dadosObrigatorios: z.array(z.enum(["rp", "numero_car"])).max(2),
  acoes: z.array(z.enum(["abrir_chamado", "solicitar_sincronizacao_car", "falar_com_analista_car"])).max(3),
  integracao: z.enum(["nenhuma", "car", "siga"]),
  setor: z.enum(["CSTI", "GATI", "INFRA", "TRIAGEM"]),
  equipe: z.string().trim().max(80).nullable(),
  prioridade: z.enum(["baixa", "media", "alta", "urgente"]),
  publico: z.array(z.enum(["externo", "servidor", "sti"])).max(3),
  ativo: z.boolean(),
  ordem: z.number().int().min(0).max(9999),
});

export type EntradaServico = z.infer<typeof EntradaServico>;

const unicos = <T,>(lista: T[]) => [...new Set(lista)];

/** Monta o serviço a gravar: termos limpos, listas sem repetição e textos vazios como "não informado". */
export function servicoDaEntrada(id: string, e: EntradaServico): Servico {
  return {
    id,
    nome: e.nome,
    grupo: e.intencao === "sistemas" ? e.grupo : null,
    intencao: e.intencao,
    sinonimos: limparTermos(e.sinonimos),
    expressoes: limparTermos(e.expressoes),
    pergunta: e.pergunta || null,
    dadosObrigatorios: unicos(e.dadosObrigatorios),
    acoes: unicos(e.acoes),
    integracao: e.integracao,
    setor: e.setor,
    equipe: e.equipe || null,
    prioridade: e.prioridade,
    publico: unicos(e.publico),
    ativo: e.ativo,
    ordem: e.ordem,
  };
}

/** Primeira mensagem de erro da validação de formato, para mostrar na tela. */
export const erroDeFormato = (erro: z.ZodError) => erro.issues[0]?.message ?? "Dados inválidos.";
