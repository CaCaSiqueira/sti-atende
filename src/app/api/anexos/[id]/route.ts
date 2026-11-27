import { sessaoDaApi } from "@/lib/auth";
import { lerAnexo, obterChamado } from "@/lib/chamados";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { podeVer } from "@/lib/permissoes";
import { registrarEventoSeguranca } from "@/lib/eventos-seguranca";

/**
 * Entrega a imagem de um print, só para quem pode ver o chamado.
 * As imagens ficam num bucket privado: não há link público para elas.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/anexos/[id]">) {
  if (!(await permitir(`anexos:${ipDaRequisicao(req)}`, 120, 60_000))) {
    return Response.json({ erro: "Muitas imagens em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    const { id } = await ctx.params;
    const anexo = await lerAnexo(id);
    const chamado = anexo ? await obterChamado(anexo.chamadoId) : null;
    if (!anexo || !chamado || !podeVer(sessao.usuario, chamado)) {
      if (anexo && chamado) await registrarEventoSeguranca({ tipo: "acesso_negado", usuarioId: sessao.usuario?.id, perfil: sessao.usuario?.perfil, rota: "/api/anexos/[id]", metodo: "GET", ip: ipDaRequisicao(req), detalhe: { motivo: "nao_e_dono" } });
      return Response.json({ erro: "Imagem não encontrada." }, { status: 404 });
    }
    return new Response(new Blob([anexo.bytes as Uint8Array<ArrayBuffer>], { type: anexo.tipo }), {
      headers: {
        "Content-Type": anexo.tipo,
        // Não fica no cache do navegador: depois do "Sair", num computador compartilhado, o print não sobra.
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        // Mesmo aberta direto no navegador, a resposta não executa nada.
        "Content-Security-Policy": "default-src 'none'; sandbox; frame-ancestors 'none'",
        // Nome gerado pelo sistema (o do usuário nunca é usado): achado A-08 / ASVS V5.4.1.
        "Content-Disposition": `inline; filename="print.${anexo.tipo.split("/")[1] ?? "img"}"`,
      },
    });
  } catch (e) {
    console.error("[api/anexos/[id]]", e);
    return Response.json({ erro: "Não foi possível abrir a imagem agora." }, { status: 500 });
  }
}
