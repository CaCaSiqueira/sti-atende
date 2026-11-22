import { connection } from "next/server";
import { avisoDeApresentacao } from "@/lib/apresentacao-repo";

/** Faixa no topo de todas as telas enquanto houver dados fictícios carregados para uma apresentação. */
export async function AvisoApresentacao() {
  await connection(); // lê o banco a cada pedido (com cache curto), nunca no build
  if (!(await avisoDeApresentacao())) return null;
  return (
    <p role="note" className="bg-violet-100 px-4 py-2 text-center text-sm text-violet-900">
      <strong>Dados fictícios para apresentação:</strong> os chamados e os números exibidos são exemplos, não dados reais da SEMA.
    </p>
  );
}
