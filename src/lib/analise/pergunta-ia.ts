import "server-only";
import { gerar } from "../ia/gateway";
import type { Usuario } from "../perfil";
import { apelidarAnalistas } from "./apelidos";
import { instrucoesPerguntaIa, perguntaDaIa, schemaPerguntaIa, type ContextoPergunta, type PerguntaEstruturada } from "./pergunta";

/**
 * A IA só preenche o formulário da pergunta (saída estruturada com as listas permitidas), sempre pelo AI Gateway
 * (bloqueio emergencial, política, mascaramento, tempo limite). Os nomes dos analistas não vão ao modelo: vão
 * apelidos ("Analista A"), trocados de volta aqui. Sem provedor, bloqueada, com erro, fora do formato ou mais de 8 s:
 * devolve o motivo (sem texto da pergunta) e as regras locais assumem.
 */
export type ResultadoIa = { ok: true; pergunta: PerguntaEstruturada } | { ok: false; motivo: string };

export async function interpretarComIa(pergunta: string, ctx: ContextoPergunta, usuario: Usuario | null = null): Promise<ResultadoIa> {
  const ap = apelidarAnalistas(pergunta, ctx.analistas);
  const ctxIa: ContextoPergunta = { ...ctx, analistas: ap.analistas };
  const r = await gerar({
    tarefa: "pergunta_inteligencia",
    instrucoes: instrucoesPerguntaIa(ctxIa),
    entrada: ap.pergunta,
    esquema: schemaPerguntaIa(ctxIa),
    validar: (b) => perguntaDaIa(b),
    contexto: { usuarioId: usuario?.id ?? null, perfil: usuario?.perfil ?? null, conversaId: null, classificacao: "interna" },
  });
  if (!r.ok) {
    const motivo = r.motivo === "sem_provedor" ? "sem_chave" : r.motivo === "tempo_esgotado" ? "tempo" : r.motivo === "saida_invalida" ? r.detalhe : r.motivo === "indisponivel" ? r.detalhe : r.motivo;
    console.error("[pergunta] IA não usada, valem as regras:", motivo);
    return { ok: false, motivo };
  }
  return { ok: true, pergunta: { ...r.dados, analistas: ap.deVolta(r.dados.analistas) } };
}
