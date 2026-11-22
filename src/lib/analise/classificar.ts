import "server-only";
import { carregarCatalogo } from "../catalogo-repo";
import { carregarCategorias, chamadosDecididosPelaSti, historicoDeClassificacao, registrarClassificacao } from "../categorias-repo";
import { definirCategoria, listarParaSemelhanca, listarSemCategoria, obterChamado } from "../chamados";
import type { ChamadoDetalhe } from "../../types/chamado";
import type { Usuario } from "../perfil";
import { sugerirCategoria, textoParaClassificar } from "./classificacao";
import { chamadosParecidos, type Parecido } from "./semelhanca";

/**
 * Classificação dos chamados em categorias técnicas (ErrorClassificationService):
 * - sugestão automática (regras: gatilhos das categorias), sempre marcada como "sugerida", com confiança e termo;
 * - confirmação ou correção pela STI, que vira "validada" e nunca é desfeita pela sugestão automática;
 * - histórico de tudo. E os "chamados parecidos" (SemanticSearchService, por termos e categoria).
 */

async function sugerir(id: string, texto: string, servicoId: string | null): Promise<boolean> {
  const [categorias, catalogo] = await Promise.all([carregarCategorias(), carregarCatalogo()]);
  if (!categorias.length) return false;
  const servico = servicoId ? (catalogo.find((s) => s.id === servicoId) ?? null) : null;
  const s = sugerirCategoria(texto, servico, categorias);
  if (!s) return false;
  // Só grava se o chamado continua sem categoria (a STI pode ter classificado no mesmo instante).
  if (!(await definirCategoria(id, { categoriaId: s.categoria.id, situacao: "sugerida", origem: "regras", confianca: s.confianca }, true))) return false;
  await registrarClassificacao(id, { categoriaId: s.categoria.id, acao: "sugerida", origem: "regras", confianca: s.confianca, termo: s.termo, autorNome: null }, null);
  return true;
}

/** Ao abrir um chamado: sugere a categoria, se houver gatilho. Falha aqui não impede o chamado (fica no log). */
export async function sugerirAoCriar(c: { id: string; texto: string; servicoId: string | null }): Promise<void> {
  try {
    await sugerir(c.id, c.texto, c.servicoId);
  } catch (e) {
    console.error(`[classificacao] sugestão para ${c.id} falhou:`, e instanceof Error ? e.message : e);
  }
}

/** Botão da STI: sugere categoria para os chamados ainda sem nenhuma (sem passar por cima de decisão da STI). */
export async function sugerirParaPendentes(limite = 500): Promise<{ analisados: number; sugeridos: number }> {
  const pendentes = await listarSemCategoria(limite);
  const decididos = await chamadosDecididosPelaSti(pendentes.map((p) => p.id));
  let sugeridos = 0;
  for (const p of pendentes) {
    if (decididos.has(p.id)) continue;
    if (await sugerir(p.id, p.texto, p.servicoId)) sugeridos++;
  }
  return { analisados: pendentes.length, sugeridos };
}

export type ResultadoClassificacao = { ok: true; acao: string } | { ok: false; status: number; erro: string };

/**
 * A STI confirma, corrige ou tira a categoria. Confirmar a sugerida = "validada"; trocar = "corrigida";
 * dar categoria a um chamado sem nenhuma = "validada"; tirar = "removida".
 */
export async function classificarPelaSti(chamadoId: string, categoriaId: string | null, usuario: Usuario | null): Promise<ResultadoClassificacao> {
  const chamado = await obterChamado(chamadoId);
  if (!chamado) return { ok: false, status: 404, erro: "Chamado não encontrado." };
  if (categoriaId) {
    const existe = (await carregarCategorias()).some((c) => c.id === categoriaId && c.ativo);
    if (!existe) return { ok: false, status: 400, erro: "Categoria inexistente ou desativada." };
  }
  const atual = chamado.categoriaId;
  if (categoriaId === atual && (chamado.categoriaSituacao === "validada" || atual === null)) return { ok: true, acao: "sem_mudanca" };
  const acao = categoriaId === null ? "removida" : atual === null || categoriaId === atual ? "validada" : "corrigida";
  await definirCategoria(chamadoId, categoriaId ? { categoriaId, situacao: "validada", origem: "pessoa", confianca: null } : null);
  await registrarClassificacao(chamadoId, { categoriaId, acao, origem: "pessoa", confianca: null, termo: null, autorNome: usuario?.nome ?? "Equipe da STI" }, usuario?.id ?? null);
  return { ok: true, acao };
}

export { historicoDeClassificacao };

/** Chamados dos últimos 180 dias parecidos com este (categoria, sistema + tipo, palavras em comum do relato). */
export async function parecidosCom(alvo: ChamadoDetalhe): Promise<Parecido[]> {
  const de = new Date(Date.now() - 180 * 86_400_000).toISOString();
  const candidatos = await listarParaSemelhanca(de, 2000);
  return chamadosParecidos(
    {
      id: alvo.id,
      assunto: alvo.assunto,
      texto: textoParaClassificar("", alvo.descricao, alvo.mensagemErro),
      servicoId: alvo.servicoId,
      tipoProblema: alvo.tipoProblema,
      categoriaId: alvo.categoriaId,
      categoriaSituacao: alvo.categoriaSituacao,
      abertoEm: alvo.abertoEm,
    },
    candidatos,
    5,
  );
}
