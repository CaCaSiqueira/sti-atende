import "server-only";
import { modoDoSistema } from "./ambiente";
import { situacaoCatalogo } from "./catalogo-repo";
import { situacaoConhecimento } from "./conhecimento-repo";
import { pingBanco } from "./chamados";
import { TEMPO_LIMITE_IA_MS, iaConfigurada, modeloIA, obterUltimaChamadaIA } from "./ia";
import { AGENTES, type IdAgente } from "./orquestracao";
import { PRAZO_SLA_HORAS } from "./sla";

/** Estado de cada agente, para a Saúde do Sistema. */
export type EstadoAgente = "ativo" | "reserva" | "simulacao" | "falha" | "nao_configurado" | "vazio";

export interface AgenteAoVivo {
  id: IdAgente;
  nome: string;
  papel: string;
  estado: EstadoAgente;
  detalhe: string;
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Cuiaba" });

export async function listarAgentes(): Promise<AgenteAoVivo[]> {
  const demonstracao = modoDoSistema() === "demonstracao";
  const ia = obterUltimaChamadaIA();
  const [banco, catalogo, conhecimento] = await Promise.all([demonstracao ? null : pingBanco(), situacaoCatalogo(), situacaoConhecimento()]);
  const prazos = `urgente ${PRAZO_SLA_HORAS.urgente}h · alta ${PRAZO_SLA_HORAS.alta}h · média ${PRAZO_SLA_HORAS.media}h · baixa ${PRAZO_SLA_HORAS.baixa}h`;

  const estado: Record<IdAgente, Pick<AgenteAoVivo, "estado" | "detalhe">> = {
    ia: !iaConfigurada()
      ? { estado: "nao_configurado", detalhe: "Sem chave do Gemini: as regras locais respondem todas as mensagens." }
      : !ia
        ? { estado: "ativo", detalhe: `Modelo ${modeloIA()}. Aguardando a primeira mensagem desde que o servidor iniciou.` }
        : ia.ok
          ? { estado: "ativo", detalhe: `Modelo ${modeloIA()}. Última resposta às ${hora(ia.em)}, em ${ia.ms} ms.` }
          : { estado: "falha", detalhe: `Última chamada falhou às ${hora(ia.em)}; as regras locais assumiram.` },
    regras: iaConfigurada()
      ? { estado: "reserva", detalhe: `Sempre disponível. Assume se a IA falhar ou passar de ${TEMPO_LIMITE_IA_MS / 1000} s.` }
      : { estado: "ativo", detalhe: "Respondendo todas as mensagens (IA sem chave)." },
    catalogo:
      catalogo.fonte === "padrao_por_falha"
        ? { estado: "falha", detalhe: "O banco não respondeu: o chat usa o catálogo padrão até ele voltar." }
        : {
            estado: "ativo",
            detalhe: `${catalogo.ativos} serviço(s) ativo(s)${catalogo.fonte === "memoria" ? " (modo demonstração, em memória)" : ""}. A STI edita em Catálogo de Serviços.`,
          },
    roteador: { estado: "ativo", detalhe: `Prazos do SLA: ${prazos}.` },
    conhecimento: conhecimento.falhou
      ? { estado: "falha", detalhe: "O banco não respondeu: o agente segue sem procedimentos (vai direto ao resumo do chamado)." }
      : conhecimento.ativos
        ? { estado: "ativo", detalhe: `${conhecimento.ativos} procedimento(s) oficial(is) ativo(s). A STI edita em Base de Conhecimento.` }
        : { estado: "vazio", detalhe: "Nenhum procedimento cadastrado ainda: o agente vai direto ao resumo do chamado." },
    chamados: demonstracao
      ? { estado: "ativo", detalhe: "Modo demonstração: chamados em memória, nada é salvo." }
      : banco?.ok
        ? { estado: "ativo", detalhe: `Banco respondendo em ${banco.ms} ms. RP obrigatório em hardware de equipamento da SEMA.` }
        : { estado: "falha", detalhe: "O banco não respondeu: chamados não podem ser abertos agora." },
    car: { estado: "simulacao", detalhe: "Sem integração com o CAR: os pedidos só são registrados, 1 a cada 24h por solicitante." },
    protecoes: demonstracao
      ? { estado: "ativo", detalhe: "Limite de tentativas em memória (modo demonstração) e permissões por perfil." }
      : { estado: "ativo", detalhe: "Limite de tentativas no banco (vale para todas as instâncias) e permissões por perfil." },
  };

  return AGENTES.map((a) => ({ id: a.id, nome: a.nome, papel: a.papel, ...estado[a.id] }));
}
