import { listarAgentes } from "@/lib/agentes";
import { sessaoDaApi } from "@/lib/auth";
import { resumirAtividadeChat } from "@/lib/chamados";
import { ehSti } from "@/lib/permissoes";

/** Agentes com o estado ao vivo e a atividade recente do chat. Só a equipe da STI (o proxy também barra). */
export async function GET() {
  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });
    const [agentes, atividade] = await Promise.all([listarAgentes(), resumirAtividadeChat(7)]);
    return Response.json({ agentes, atividade }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error("[api/orquestracao]", e);
    return Response.json({ erro: "Não foi possível consultar os agentes agora." }, { status: 500 });
  }
}
