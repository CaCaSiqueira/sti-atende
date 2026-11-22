import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { EditorCategorias } from "@/components/categorias/EditorCategorias";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { obterUsuario } from "@/lib/auth";
import { listarCatalogo } from "@/lib/catalogo-repo";
import { listarCategorias } from "@/lib/categorias-repo";
import { contarPorCategoria } from "@/lib/chamados";
import { ehSti } from "@/lib/permissoes";

export const metadata: Metadata = { title: "Categorias Técnicas" };

export default async function Categorias() {
  await connection(); // sempre as categorias atuais do banco
  if (!ehSti(await obterUsuario())) redirect("/assistente"); // o proxy já barra; esta é a segunda camada
  const [categorias, uso, catalogo] = await Promise.all([listarCategorias(), contarPorCategoria(), listarCatalogo()]);
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <Cabecalho
        titulo="Categorias Técnicas"
        descricao="Classificação dos erros validada pela STI. As regras sugerem uma categoria a cada chamado novo; a equipe confirma ou corrige na página do chamado."
      />
      <EditorCategorias inicial={categorias} uso={uso} servicos={catalogo.map((s) => ({ id: s.id, nome: s.nome, grupo: s.grupo, ativo: s.ativo }))} />
    </div>
  );
}
