import { connection } from "next/server";
import { obterUsuario } from "@/lib/auth";

/** Dados mínimos do usuário logado para a interface (nome e perfil). */
export async function GET() {
  // Sempre na hora do pedido (achado A-14): nunca gerada no build, nem no modo de demonstração.
  await connection();
  const usuario = await obterUsuario();
  return Response.json({ usuario }, { headers: { "Cache-Control": "private, no-store" } });
}
