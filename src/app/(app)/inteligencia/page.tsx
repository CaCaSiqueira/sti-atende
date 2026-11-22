import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PainelInteligencia } from "@/components/inteligencia/PainelInteligencia";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { obterUsuario } from "@/lib/auth";
import { ehSti } from "@/lib/permissoes";

export const metadata: Metadata = { title: "Inteligência de Chamados" };

export default async function Inteligencia() {
  await connection(); // depende de quem está logado; os números vêm da API a cada filtro
  if (!ehSti(await obterUsuario())) redirect("/assistente"); // o proxy já barra; esta é a segunda camada
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <Cabecalho
        titulo="Inteligência de Chamados"
        descricao="Quantos chamados, de quais sistemas, quais erros se repetem e como cada setor está atendendo. Os filtros valem para a tela toda."
      />
      <PainelInteligencia />
    </div>
  );
}
