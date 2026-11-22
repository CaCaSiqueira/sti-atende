import { sessaoDaApi } from "@/lib/auth";
import { validarServico } from "@/lib/catalogo";
import { EntradaServico, erroDeFormato, servicoDaEntrada } from "@/lib/catalogo-api";
import { gravarServico, listarCatalogo } from "@/lib/catalogo-repo";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { ehSti } from "@/lib/permissoes";

/**
 * Edita um serviço do catálogo (só STI). Não existe excluir: desativar tira o serviço do reconhecimento
 * e dos botões, e mantém o histórico. Vale no chat em até 30 segundos (cache por instância).
 */
export async function PUT(req: Request, ctx: RouteContext<"/api/catalogo/[id]">) {
  if (!(await permitir(`catalogo:${ipDaRequisicao(req)}`, 30, 60_000))) {
    return Response.json({ erro: "Muitas alterações em pouco tempo. Aguarde um minuto." }, { status: 429 });
  }
  const entrada = EntradaServico.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: erroDeFormato(entrada.error) }, { status: 400 });

  try {
    const sessao = await sessaoDaApi();
    if ("negado" in sessao) return sessao.negado;
    if (!ehSti(sessao.usuario)) return Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 });

    const { id } = await ctx.params;
    const catalogo = await listarCatalogo();
    if (!catalogo.some((s) => s.id === id)) return Response.json({ erro: "Serviço não encontrado." }, { status: 404 });
    const servico = servicoDaEntrada(id, entrada.data);
    const erros = validarServico(servico, catalogo);
    if (!servico.ativo && catalogo.some((s) => s.grupo === id && s.ativo)) {
      erros.push("Desative os módulos deste sistema antes de desativá-lo.");
    }
    if (erros.length) return Response.json({ erro: erros[0], erros }, { status: 400 });

    const r = await gravarServico(servico, false, sessao.usuario?.id ?? null);
    return r.ok ? Response.json({ servico: r.servico }) : Response.json({ erro: r.erro }, { status: r.status });
  } catch (e) {
    console.error("[api/catalogo PUT]", e);
    return Response.json({ erro: "Não foi possível salvar agora." }, { status: 500 });
  }
}
