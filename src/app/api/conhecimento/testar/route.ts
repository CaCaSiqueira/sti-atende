import { z } from "zod";
import { sessaoDaApi } from "@/lib/auth";
import { listarCatalogo } from "@/lib/catalogo-repo";
import { escolherProcedimento, suspeitaNoConhecimento } from "@/lib/conhecimento";
import { listarProcedimentos } from "@/lib/conhecimento-repo";
import { contextoDados } from "@/lib/ia/gateway";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { ehSti } from "@/lib/permissoes";

const Entrada = z.object({
  servicoId: z.string().regex(/^[a-z0-9-]{2,40}$/),
  mensagem: z.string().trim().min(1).max(1000),
  perfil: z.enum(["externo", "servidor", "sti"]),
});

export interface ResultadoTesteConhecimento {
  procedimento: { id: string; titulo: string; passos: string[]; fonte: string; termo: string; aproximado: boolean; suspeita: "injecao" | "perigo" | null } | null;
}

/** "Testar" (só STI): qual procedimento SALVO o agente ofereceria para este serviço e esta mensagem. Não cria nada. */
export async function POST(req: Request) {
  if (!(await permitir(`conhecimento-teste:${ipDaRequisicao(req)}`, 30, 60_000))) {
    return Response.json({ erro: "Muitos testes em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = Entrada.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: "Escolha o serviço e escreva a mensagem." }, { status: 400 });

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });

    const { servicoId, mensagem, perfil } = entrada.data;
    const servico = (await listarCatalogo()).find((s) => s.id === servicoId) ?? null;
    if (!servico) return Response.json({ erro: "Serviço não encontrado no catálogo." }, { status: 404 });
    // Mesmas regras do chat: o contexto dos dados (real ou demonstração) é o da conta de quem testa.
    const achado = escolherProcedimento(mensagem, servico, await listarProcedimentos(), perfil, [], contextoDados(sessao.usuario?.id ?? null));
    const resultado: ResultadoTesteConhecimento = {
      procedimento: achado
        ? {
            id: achado.procedimento.id,
            titulo: achado.procedimento.titulo,
            passos: achado.procedimento.passos,
            fonte: achado.procedimento.fonte,
            termo: achado.termo,
            aproximado: achado.aproximado,
            suspeita: suspeitaNoConhecimento(achado.procedimento),
          }
        : null,
    };
    return Response.json(resultado);
  } catch (e) {
    console.error("[api/conhecimento/testar]", e);
    return Response.json({ erro: "Não foi possível testar agora." }, { status: 500 });
  }
}
