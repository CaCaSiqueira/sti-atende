import { z } from "zod";
import { sessaoDaApi } from "@/lib/auth";
import { montarEsclarecimento, resumoServico } from "@/lib/catalogo";
import { carregarCatalogo } from "@/lib/catalogo-repo";
import { analisarMensagem, iaConfigurada, modeloIA, TEMPO_LIMITE_IA_MS } from "@/lib/ia";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { decidirAcao, orientacaoExterno } from "@/lib/orquestracao";
import { ehSti } from "@/lib/permissoes";
import { PRIORIDADES, SETORES } from "@/lib/setores";

const Entrada = z.object({
  mensagem: z.string().trim().min(1).max(1000),
  /** Perfil de quem estaria escrevendo: muda a ação (ex.: RP só para usuário interno e STI). */
  perfil: z.enum(["externo", "servidor", "sti"]),
});

export type EstadoPasso = "ok" | "falhou" | "sem_chave" | "usado" | "reserva";

export interface PassoOrquestracao {
  etapa: "ia" | "regras" | "catalogo" | "roteador" | "acao";
  titulo: string;
  estado: EstadoPasso;
  detalhe: string;
  ms?: number;
}

/**
 * "Testar a orquestração" (só STI): passa a mensagem pelo MESMO caminho do chat de verdade
 * (IA com reserva das regras → roteador de SLA → decisão de ação), mas NÃO cria chamado.
 * Usa a IA de verdade (cota gratuita do Gemini), com limite de tentativas por minuto.
 */
export async function POST(req: Request) {
  if (!(await permitir(`simular:${ipDaRequisicao(req)}`, 10, 60_000))) {
    return Response.json({ erro: "Muitos testes em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = Entrada.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: "Escreva uma mensagem para testar." }, { status: 400 });

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });

    const { mensagem, perfil } = entrada.data;
    const inicio = performance.now();
    const catalogo = await carregarCatalogo();
    const analise = await analisarMensagem(mensagem, catalogo, { usuarioId: sessao.usuario?.id ?? null, perfil: sessao.usuario?.perfil ?? null, conversaId: null });
    const ms = Math.round(performance.now() - inicio);
    const acao = decidirAcao({ ...analise, servico: resumoServico(catalogo, analise.servico, perfil) }, perfil);
    const esclarecimento = acao.tipo === "esclarecer_servico" ? montarEsclarecimento(catalogo, analise.servico, perfil) : null;

    const ia: PassoOrquestracao = !iaConfigurada()
      ? { etapa: "ia", titulo: "Assistente IA", estado: "sem_chave", detalhe: "Sem chave do Gemini: a mensagem foi direto para as regras locais." }
      : analise.fonte === "ia"
        ? { etapa: "ia", titulo: "Assistente IA", estado: "ok", detalhe: `O Gemini (${modeloIA()}) interpretou a mensagem e escreveu a resposta.`, ms }
        : {
            etapa: "ia",
            titulo: "Assistente IA",
            estado: "falhou",
            detalhe: `O Gemini não respondeu a tempo (limite de ${TEMPO_LIMITE_IA_MS / 1000} s) ou deu erro: as regras assumiram.`,
            ms,
          };
    const regras: PassoOrquestracao =
      analise.fonte === "regras"
        ? {
            etapa: "regras",
            titulo: "Regras locais",
            estado: "usado",
            detalhe: analise.termo ? `Reconheceu o termo "${analise.termo}".` : "Nenhum termo conhecido: vai para a triagem.",
          }
        : {
            etapa: "regras",
            titulo: "Regras locais",
            estado: "reserva",
            detalhe: analise.termo ? `De reserva. Também reconheceram "${analise.termo}" (rede de segurança da IA).` : "De reserva: não precisaram agir.",
          };
    const passoCatalogo: PassoOrquestracao = analise.servico
      ? {
          etapa: "catalogo",
          titulo: "Catálogo de serviços",
          estado: "ok",
          detalhe: `Serviço: ${analise.servico.nome}${analise.aproximado ? " (reconhecido mesmo com erro de digitação)" : ""}. Responsável: ${SETORES[analise.servico.setor].sigla}${analise.servico.equipe ? ` · ${analise.servico.equipe}` : ""}.`,
        }
      : {
          etapa: "catalogo",
          titulo: "Catálogo de serviços",
          estado: analise.intencao === "sistemas" ? "ok" : "reserva",
          detalhe:
            analise.intencao === "sistemas"
              ? "Fala de um sistema, mas não diz qual: o catálogo fornece a pergunta e as opções."
              : "Nenhum serviço do catálogo citado: vale a intenção.",
        };
    const roteador: PassoOrquestracao = {
      etapa: "roteador",
      titulo: "Roteador de SLA",
      estado: "ok",
      detalhe: `${analise.servico ? `Pelo catálogo (${analise.servico.nome})` : `Intenção "${analise.intencao}"`} → ${SETORES[analise.setor].sigla}, prioridade ${PRIORIDADES[analise.prioridade].rotulo.toLowerCase()}, prazo de ${acao.prazoHoras}h.`,
    };
    const passoAcao: PassoOrquestracao = { etapa: "acao", titulo: "Ação", estado: "ok", detalhe: acao.descricao };

    return Response.json({
      passos: [ia, regras, passoCatalogo, roteador, passoAcao],
      fonte: analise.fonte,
      acao: acao.tipo,
      setor: analise.setor,
      intencao: analise.intencao,
      // O que o usuário veria: a orientação fixa (cidadão) ou o texto da IA; com as regras, o texto padrão do setor.
      resposta:
        acao.tipo === "orientar_externo"
          ? orientacaoExterno(analise.setor)
          : esclarecimento
            ? `${esclarecimento.pergunta} Opções: ${esclarecimento.opcoes.map((o) => o.rotulo).join(" · ")}.`
            : analise.resposta,
      servico: analise.servico ? { id: analise.servico.id, nome: analise.servico.nome } : null,
      ms,
    });
  } catch (e) {
    console.error("[api/orquestracao/simular]", e);
    return Response.json({ erro: "Não foi possível testar agora." }, { status: 500 });
  }
}
