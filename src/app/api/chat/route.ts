import { z } from "zod";
import { processarMensagem } from "@/lib/atendimento";
import { sessaoDaApi } from "@/lib/auth";
import { ipDaRequisicao, permitir } from "@/lib/limite";

const Entrada = z.object({
  mensagem: z.string().trim().min(1).max(1000),
  /** Conversa em andamento (o servidor lembra o contexto). Sem ela, ou se não for sua, começa uma nova. */
  conversaId: z.string().uuid().optional(),
});

/** Mensagem do Assistente IA. Responde de forma estruturada (RespostaAgente): texto, estado, pendências e ações. */
export async function POST(req: Request) {
  if (!(await permitir(`chat:${ipDaRequisicao(req)}`, 15, 60_000))) {
    return Response.json({ erro: "Muitas mensagens em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = Entrada.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: "Mensagem inválida." }, { status: 400 });

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    const r = await processarMensagem(sessao.usuario, entrada.data.conversaId, entrada.data.mensagem);
    return r.ok ? Response.json(r.resposta) : Response.json({ erro: r.erro, campo: r.campo }, { status: r.status });
  } catch (e) {
    console.error("[api/chat]", e);
    return Response.json({ erro: "Não foi possível registrar seu atendimento agora." }, { status: 500 });
  }
}
