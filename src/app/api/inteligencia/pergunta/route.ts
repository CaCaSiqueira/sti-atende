import { z } from "zod";
import { sessaoDaApi } from "@/lib/auth";
import { responderPergunta } from "@/lib/analise/perguntas";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { ehSti } from "@/lib/permissoes";

/** IA (até 8 s) + duas consultas (período e comparação). */
export const maxDuration = 30;

const Entrada = z.object({ pergunta: z.string().trim().min(3, "Escreva a pergunta.").max(300, "Pergunta com até 300 letras.") });

/**
 * "O que você deseja saber sobre os chamados?" (só STI). A IA só preenche um formulário fixo; o código confere,
 * calcula com as regras da tela e escreve a resposta. Nunca SQL. Registra quem perguntou e como entendeu, sem o texto.
 */
export async function POST(req: Request) {
  if (!(await permitir(`inteligencia-pergunta:${ipDaRequisicao(req)}`, 12, 60_000))) {
    return Response.json({ erro: "Muitas perguntas em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = Entrada.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: entrada.error.issues[0]?.message ?? "Pergunta inválida." }, { status: 400 });

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });
    return Response.json(await responderPergunta(entrada.data.pergunta, sessao.usuario), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[api/inteligencia/pergunta]", e);
    return Response.json({ erro: "Não foi possível responder agora. Tente de novo." }, { status: 500 });
  }
}
