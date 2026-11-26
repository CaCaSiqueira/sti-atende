import "server-only";
import { listarCatalogo } from "../catalogo-repo";
import { listarCategorias } from "../categorias-repo";
import { registrarConsulta } from "../consultas-repo";
import type { Usuario } from "../perfil";
import type { Filtros } from "./indicadores";
import { EXEMPLOS_PERGUNTA, interpretarPorRegras, type Dimensao, type Medida, pareceForaDoEscopo, redigirResposta, resolverPergunta, type ContextoPergunta, type Resolvida, type RespostaPergunta } from "./pergunta";
import { interpretarComIa } from "./pergunta-ia";
import { analisar, listarAnalistas, rotulos } from "./servico";

/**
 * Perguntas em linguagem natural (só STI): a IA (ou as regras) preenche o formulário, o código confere, calcula com
 * as regras da tela e escreve a resposta. Tudo fica registrado sem o texto da pergunta.
 */

export interface RespostaApiPergunta {
  situacao: "respondida" | "nao_entendida" | "fora_do_escopo";
  /** Quem entendeu a pergunta: a IA ou as regras locais (reserva). */
  origem: "ia" | "regras";
  mensagem: string | null;
  resposta: RespostaPergunta | null;
  /** Como o sistema entendeu (para a STI conferir). */
  entendimento: string[];
  /** Os filtros usados, para "Aplicar na tela". */
  filtros: Filtros | null;
  /** O que foi medido e por qual dimensão (para clicar no gráfico da resposta e filtrar a tela). */
  medida: Medida | null;
  agruparPor: Dimensao | null;
  exemplos: string[];
}

const hojeEmCuiaba = (agora: number) => new Date(agora - 4 * 3_600_000).toISOString().slice(0, 10);

/** O que vai para o registro: os campos entendidos, nunca o texto (a busca por texto vira só "sim/não"). */
function paraRegistro(r: Resolvida): Record<string, unknown> {
  if (!r.ok) return { motivo: r.motivo };
  const { texto, ...f } = r.filtros;
  return { medida: r.medida, agruparPor: r.agruparPor, limite: r.limite, filtros: { ...f, buscaPorTexto: Boolean(texto) }, comparacao: r.anterior ? { inicio: r.anterior.inicio, fim: r.anterior.fim } : null };
}

export async function responderPergunta(pergunta: string, usuario: Usuario | null, agora = Date.now()): Promise<RespostaApiPergunta> {
  const inicio = performance.now();
  const [catalogo, categorias, analistas] = await Promise.all([listarCatalogo(), listarCategorias(), listarAnalistas(usuario)]);
  const ctx: ContextoPergunta = { hoje: hojeEmCuiaba(agora), catalogo, categorias, analistas };

  const porRegras = interpretarPorRegras(pergunta, ctx);
  let origem: "ia" | "regras" = "regras";
  let resolvida: Resolvida = resolverPergunta(porRegras, ctx);
  /** Por que valeram as regras e não a IA (para o registro; nunca o texto da pergunta). */
  let reservaIa: string | null = null;

  // Rede de segurança: pedido de alterar, apagar, dado pessoal ou comando de banco é recusado antes de chamar a IA.
  if (pareceForaDoEscopo(pergunta)) reservaIa = "recusada_antes_da_ia";
  else {
    const pelaIa = await interpretarComIa(pergunta, ctx, usuario);
    if (!pelaIa.ok) reservaIa = pelaIa.motivo;
    else {
      const r = resolverPergunta(pelaIa.pergunta, ctx);
      // Vale a IA; se ela não entendeu (ou indicou algo que não existe) e as regras entenderam, valem as regras.
      if (r.ok || !resolvida.ok || r.motivo === "fora_do_escopo") {
        resolvida = r;
        origem = "ia";
      } else reservaIa = `nao_resolveu: ${r.motivo}${r.motivo === "valor_desconhecido" ? ` (${r.mensagem})` : ""}`.slice(0, 200);
    }
  }

  const registrar = (resultado: "respondida" | "nao_entendida" | "fora_do_escopo") =>
    registrarConsulta({ usuarioId: usuario?.id ?? null, origem, resultado, interpretacao: { ...paraRegistro(resolvida), reservaIa }, duracaoMs: performance.now() - inicio });

  if (!resolvida.ok) {
    const situacao = resolvida.motivo === "fora_do_escopo" ? "fora_do_escopo" : "nao_entendida";
    await registrar(situacao);
    return { situacao, origem, mensagem: resolvida.mensagem, resposta: null, entendimento: [], filtros: null, medida: null, agruparPor: null, exemplos: EXEMPLOS_PERGUNTA };
  }

  const r = resolvida;
  const [atual, anterior, nomes] = await Promise.all([analisar(r.filtros, agora), r.anterior ? analisar(r.anterior, agora) : Promise.resolve(null), rotulos()]);
  const resposta = redigirResposta(r, {
    resultado: atual.r,
    anterior: anterior?.r ?? null,
    rotulos: { ...nomes, analistas: Object.fromEntries(analistas.map((a) => [a.id, a.nome])) },
    parametros: atual.parametros,
    truncado: atual.truncado,
  });
  await registrar("respondida");
  return { situacao: "respondida", origem, mensagem: null, resposta, entendimento: r.entendimento, filtros: r.filtros, medida: r.medida, agruparPor: r.agruparPor, exemplos: [] };
}
