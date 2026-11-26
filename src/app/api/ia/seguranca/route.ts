import { z } from "zod";
import { sessaoDaApi } from "@/lib/auth";
import { mudarBloqueio, reterEventos, resumoSeguranca } from "@/lib/ia/administracao";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { ehSti } from "@/lib/permissoes";

/**
 * Registros de segurança da IA (só STI). GET: resumo dos eventos (sem textos originais) e o estado do bloqueio
 * emergencial. POST: ligar ou desligar o bloqueio (com motivo) e a retenção excepcional de eventos de incidente.
 * Toda chamada fica na auditoria das consultas administrativas.
 */

const Acao = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("bloquear"), motivo: z.string().trim().min(5, "Informe o motivo do bloqueio.").max(200) }),
  z.object({ acao: z.literal("desbloquear") }),
  z.object({ acao: z.literal("reter"), ids: z.array(z.number().int().positive()).min(1).max(100), motivo: z.string().trim().min(10, "Informe o motivo (incidente de segurança).").max(300) }),
  z.object({ acao: z.literal("liberar"), ids: z.array(z.number().int().positive()).min(1).max(100) }),
]);

async function soSti() {
  const sessao = await sessaoDaApi();
  if ("negado" in sessao) return { negado: sessao.negado };
  if (!ehSti(sessao.usuario)) return { negado: Response.json({ erro: "Acesso restrito à equipe da STI." }, { status: 403 }) };
  return { usuario: sessao.usuario };
}

export async function GET(req: Request) {
  if (!(await permitir(`ia-seguranca:${ipDaRequisicao(req)}`, 30, 60_000))) return Response.json({ erro: "Muitas consultas. Aguarde um minuto." }, { status: 429 });
  try {
    const s = await soSti();
    if ("negado" in s) return s.negado;
    const dias = Math.min(90, Math.max(1, Number(new URL(req.url).searchParams.get("dias")) || 7));
    return Response.json(await resumoSeguranca(dias, s.usuario?.id ?? null), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[api/ia/seguranca]", e instanceof Error ? e.message : e);
    return Response.json({ erro: "Não foi possível ler os registros agora." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!(await permitir(`ia-seguranca-mudar:${ipDaRequisicao(req)}`, 10, 60_000))) return Response.json({ erro: "Muitas mudanças. Aguarde um minuto." }, { status: 429 });
  const entrada = Acao.safeParse(await req.json().catch(() => null));
  if (!entrada.success) return Response.json({ erro: entrada.error.issues[0]?.message ?? "Dados inválidos." }, { status: 400 });
  try {
    const s = await soSti();
    if ("negado" in s) return s.negado;
    const quem = s.usuario?.id ?? null;
    const a = entrada.data;
    if (a.acao === "bloquear" || a.acao === "desbloquear") {
      const bloqueio = await mudarBloqueio(a.acao === "bloquear", a.acao === "bloquear" ? a.motivo : null, quem);
      return Response.json({ bloqueio });
    }
    const n = await reterEventos(a.ids, a.acao === "reter" ? a.motivo : "", quem, a.acao === "reter");
    return Response.json({ eventos: n });
  } catch (e) {
    console.error("[api/ia/seguranca]", e instanceof Error ? e.message : e);
    return Response.json({ erro: "Não foi possível salvar agora." }, { status: 500 });
  }
}
