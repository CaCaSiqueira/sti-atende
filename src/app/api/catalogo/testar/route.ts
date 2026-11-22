import { z } from "zod";
import { sessaoDaApi } from "@/lib/auth";
import { identificarServico, montarEsclarecimento, resumoServico } from "@/lib/catalogo";
import { listarCatalogo } from "@/lib/catalogo-repo";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { decidirAcao } from "@/lib/orquestracao";
import { ehSti } from "@/lib/permissoes";
import { classificar } from "@/lib/roteamento";

const Entrada = z.object({
  mensagem: z.string().trim().min(1).max(1000),
  perfil: z.enum(["externo", "servidor", "sti"]),
});

export interface ResultadoTesteCatalogo {
  servico: { id: string; nome: string; termo: string; aproximado: boolean; trecho: string } | null;
  intencao: string;
  acao: { tipo: string; descricao: string };
  esclarecimento: { pergunta: string; opcoes: string[] } | null;
}

/**
 * "Testar o reconhecimento" (só STI): o que o catálogo SALVO reconhece numa frase e o que o atendimento faria.
 * Só o catálogo e as regras, sem a IA; não cria chamado nem conversa.
 */
export async function POST(req: Request) {
  if (!(await permitir(`catalogo-teste:${ipDaRequisicao(req)}`, 30, 60_000))) {
    return Response.json({ erro: "Muitos testes em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = Entrada.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: "Escreva uma frase para testar." }, { status: 400 });

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });

    const { mensagem, perfil } = entrada.data;
    const catalogo = await listarCatalogo();
    const achado = identificarServico(mensagem, catalogo);
    const c = achado ? { intencao: achado.servico.intencao, setor: achado.servico.setor, prioridade: achado.servico.prioridade } : classificar(mensagem);
    const servico = achado?.servico ?? null;
    const acao = decidirAcao({ ...c, servico: resumoServico(catalogo, servico, perfil) }, perfil);
    const esclarecimento = acao.tipo === "esclarecer_servico" ? montarEsclarecimento(catalogo, servico, perfil) : null;
    const resultado: ResultadoTesteCatalogo = {
      servico: achado ? { id: achado.servico.id, nome: achado.servico.nome, termo: achado.termo, aproximado: achado.aproximado, trecho: achado.trecho } : null,
      intencao: c.intencao,
      acao: { tipo: acao.tipo, descricao: acao.descricao },
      esclarecimento: esclarecimento ? { pergunta: esclarecimento.pergunta, opcoes: esclarecimento.opcoes.map((o) => o.rotulo) } : null,
    };
    return Response.json(resultado);
  } catch (e) {
    console.error("[api/catalogo/testar]", e);
    return Response.json({ erro: "Não foi possível testar agora." }, { status: 500 });
  }
}
