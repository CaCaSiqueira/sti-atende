import { type NextRequest, NextResponse } from "next/server";
import { obterUsuario } from "@/lib/auth";
import { ipDaRequisicao, permitir } from "@/lib/limite";
import { solicitarSincronizacaoCar } from "@/lib/sync-car";

const COOKIE = "sti_cliente";
const UM_ANO_S = 60 * 60 * 24 * 365;

/**
 * Pedido de sincronização do CAR, com a regra de 24h decidida de forma atômica no banco, por usuário logado.
 * Responde o estado do pedido: sem a integração real, "solicitada" com simulacao=true (nada foi enviado ao CAR).
 * Sem autenticação configurada (modo demonstração), usa um cookie anônimo httpOnly.
 */
export async function POST(req: NextRequest) {
  if (!(await permitir(`car:${ipDaRequisicao(req)}`, 10, 60_000))) {
    return NextResponse.json({ erro: "Muitas tentativas. Aguarde um minuto." }, { status: 429 });
  }

  const usuario = await obterUsuario();
  const cookieAtual = req.cookies.get(COOKIE)?.value;
  const cookieValido = cookieAtual && /^[0-9a-f-]{36}$/.test(cookieAtual) ? cookieAtual : null;
  const clienteId = usuario?.id ?? cookieValido ?? crypto.randomUUID();

  try {
    const r = await solicitarSincronizacaoCar(clienteId);
    const liberaEm = new Date(r.liberaEm).toISOString();
    const res = r.aceita
      ? NextResponse.json({ ok: true, status: r.status, simulacao: r.simulacao, protocolo: r.protocolo, liberaEm })
      : NextResponse.json({ ok: false, liberaEm }, { status: 429 });
    if (!usuario && clienteId !== cookieAtual) {
      res.cookies.set(COOKIE, clienteId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: UM_ANO_S, path: "/" });
    }
    return res;
  } catch (e) {
    console.error("[api/car/sync]", e);
    return NextResponse.json({ erro: "Não foi possível sincronizar agora." }, { status: 500 });
  }
}
