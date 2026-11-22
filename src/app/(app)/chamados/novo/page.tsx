import type { Metadata } from "next";
import { connection } from "next/server";
import { FormNovoChamado } from "@/components/chamados/FormNovoChamado";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { obterUsuario } from "@/lib/auth";
import { listarCatalogo } from "@/lib/catalogo-repo";

export const metadata: Metadata = { title: "Novo Chamado" };

export default async function NovoChamado() {
  await connection(); // o formulário depende do perfil de quem está logado
  const usuario = await obterUsuario();
  const perfil = usuario?.perfil ?? null;
  // Sistema afetado: serviços ativos que o perfil vê como opção (o mesmo critério dos botões do chat).
  const sistemas = (await listarCatalogo())
    .filter((s) => s.ativo && (perfil === null || s.publico.includes(perfil)))
    .map((s) => ({ id: s.id, nome: s.nome, setor: s.setor }));
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <Cabecalho titulo="Abertura de Chamado Manual" descricao="Para quem prefere não usar o assistente" />
      <FormNovoChamado perfil={perfil} sistemas={sistemas} />
    </div>
  );
}
