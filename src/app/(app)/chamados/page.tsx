import type { Metadata } from "next";
import { connection } from "next/server";
import { ListaChamados } from "@/components/chamados/ListaChamados";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { obterUsuario } from "@/lib/auth";
import { listarCatalogo } from "@/lib/catalogo-repo";
import { buscarChamados } from "@/lib/chamados";
import { EntradaLista, visaoUsuario } from "@/lib/lista-chamados";
import { ehSti } from "@/lib/permissoes";

export const metadata: Metadata = { title: "Consultar Chamados" };

export default async function Chamados() {
  await connection(); // dados sempre atuais do banco, sem pré-render
  const usuario = await obterUsuario();
  // Primeira página já vem pronta do servidor; busca, filtros e páginas seguintes vêm da API (feitos no banco).
  const inicial = await buscarChamados(usuario, EntradaLista.parse({}));

  if (ehSti(usuario)) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <Cabecalho titulo="Consulta de Chamados" descricao="Status, responsável e RP de cada chamado. Filtre a fila e clique no número para atender." />
        <ListaChamados visao="sti" inicial={inicial} meuId={usuario?.id ?? null} servicos={(await listarCatalogo()).map((s) => ({ id: s.id, nome: s.nome }))} />
      </div>
    );
  }
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <Cabecalho titulo="Meus Chamados" descricao="Acompanhe os chamados que você abriu. Clique no número para ver detalhes ou anexar um print." />
      <ListaChamados visao="usuario" inicial={{ ...inicial, chamados: inicial.chamados.map(visaoUsuario) }} />
    </div>
  );
}
