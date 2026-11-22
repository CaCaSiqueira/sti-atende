import { prepararTexto } from "../catalogo.ts";

/**
 * "Chamados parecidos": ajuda a STI a achar relatos do mesmo problema, mesmo com palavras diferentes.
 * Semelhança NÃO confirma a mesma causa técnica: cada motivo diz de onde veio (categoria validada, sugerida,
 * mesmo sistema e tipo, ou palavras em comum).
 */

export interface ChamadoComparavel {
  id: string;
  assunto: string;
  texto: string;
  servicoId: string | null;
  tipoProblema: string | null;
  categoriaId: string | null;
  categoriaSituacao: "sugerida" | "validada" | null;
  abertoEm: string;
}

export interface Parecido {
  id: string;
  assunto: string;
  abertoEm: string;
  /** 0 a 1. */
  pontos: number;
  motivos: string[];
}

/** Palavras que não ajudam a comparar relatos. */
const COMUNS = new Set(
  "para pela pelo com sem que nao sim uma umas uns este esta isso essa esse aqui ali mais menos muito pouco quando onde como porque meu minha seu sua nos tem esta estou fica ficou ainda depois antes hoje ontem desde sistema erro problema consigo conseguir aparece aparecer".split(" "),
);

/**
 * Radical simples: tira plural e final de verbo comuns e fica com as 6 primeiras letras.
 * "geram" e "gera", "licenças" e "licença", "sincroniza" e "sincronização" viram o mesmo radical.
 */
export const radical = (p: string) => p.replace(/(oes|aes|ais|eis|ns|s|m)$/, "").slice(0, 6);

/** Palavras significativas (4+ letras, sem as comuns), pelo radical. */
export function palavrasDe(texto: string): Set<string> {
  return new Set(
    prepararTexto(texto)
      .split(" ")
      .filter((p) => p.length >= 4 && !COMUNS.has(p))
      .map(radical),
  );
}

/** Parecido = palavras em comum ÷ palavras ao todo (Jaccard). */
export function semelhancaDeTexto(a: Set<string>, b: Set<string>): { indice: number; comuns: string[] } {
  if (!a.size || !b.size) return { indice: 0, comuns: [] };
  const comuns = [...a].filter((p) => b.has(p));
  return { indice: comuns.length / (a.size + b.size - comuns.length), comuns };
}

/** Os mais parecidos com o chamado `alvo` (sem ele mesmo), com o motivo de cada um. */
export function chamadosParecidos(alvo: ChamadoComparavel, candidatos: ChamadoComparavel[], limite = 5): Parecido[] {
  const palavrasAlvo = palavrasDe(`${alvo.assunto} ${alvo.texto}`);
  const saida: Parecido[] = [];
  for (const c of candidatos) {
    if (c.id === alvo.id) continue;
    const motivos: string[] = [];
    let pontos = 0;
    if (alvo.categoriaId && c.categoriaId === alvo.categoriaId) {
      const ambasValidadas = alvo.categoriaSituacao === "validada" && c.categoriaSituacao === "validada";
      pontos += ambasValidadas ? 0.6 : 0.4;
      motivos.push(ambasValidadas ? "mesma categoria técnica (validada pela STI)" : "mesma categoria técnica (sugerida)");
    } else if (alvo.servicoId && alvo.tipoProblema && c.servicoId === alvo.servicoId && c.tipoProblema === alvo.tipoProblema) {
      pontos += 0.3;
      motivos.push("mesmo sistema e tipo de erro");
    }
    const t = semelhancaDeTexto(palavrasAlvo, palavrasDe(`${c.assunto} ${c.texto}`));
    if (t.indice >= 0.2) {
      pontos += Math.min(0.4, t.indice);
      motivos.push(`texto parecido (${t.comuns.length} palavra${t.comuns.length === 1 ? "" : "s"} em comum)`);
    }
    if (motivos.length) saida.push({ id: c.id, assunto: c.assunto, abertoEm: c.abertoEm, pontos: Math.round(Math.min(1, pontos) * 100) / 100, motivos });
  }
  return saida.sort((a, b) => b.pontos - a.pontos || b.abertoEm.localeCompare(a.abertoEm)).slice(0, limite);
}
