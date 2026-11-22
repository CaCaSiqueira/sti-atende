import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { EditorCatalogo } from "@/components/catalogo/EditorCatalogo";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { obterUsuario } from "@/lib/auth";
import { listarCatalogo } from "@/lib/catalogo-repo";
import { ehSti } from "@/lib/permissoes";

export const metadata: Metadata = { title: "Catálogo de Serviços" };

export default async function Catalogo() {
  await connection(); // sempre o catálogo atual do banco
  if (!ehSti(await obterUsuario())) redirect("/assistente"); // o proxy já barra; esta é a segunda camada
  const servicos = await listarCatalogo();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <Cabecalho
        titulo="Catálogo de Serviços"
        descricao="O que o Assistente IA reconhece e para onde encaminha. As mudanças valem no chat em até 30 segundos."
      />
      <EditorCatalogo inicial={servicos} />
    </div>
  );
}
