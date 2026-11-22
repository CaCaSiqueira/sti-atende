import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { EditorConhecimento } from "@/components/conhecimento/EditorConhecimento";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { obterUsuario } from "@/lib/auth";
import { listarCatalogo } from "@/lib/catalogo-repo";
import { listarProcedimentos } from "@/lib/conhecimento-repo";
import { ehSti } from "@/lib/permissoes";

export const metadata: Metadata = { title: "Base de Conhecimento" };

export default async function Conhecimento() {
  await connection(); // sempre a base atual do banco
  if (!ehSti(await obterUsuario())) redirect("/assistente"); // o proxy já barra; esta é a segunda camada
  const [procedimentos, catalogo] = await Promise.all([listarProcedimentos(), listarCatalogo()]);
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <Cabecalho
        titulo="Base de Conhecimento"
        descricao="Procedimentos oficiais que o Assistente IA oferece antes de abrir o chamado. As mudanças valem no chat em até 30 segundos."
      />
      <EditorConhecimento inicial={procedimentos} servicos={catalogo.map((s) => ({ id: s.id, nome: s.nome, grupo: s.grupo, ativo: s.ativo }))} />
    </div>
  );
}
