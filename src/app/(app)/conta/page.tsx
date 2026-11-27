import type { Metadata } from "next";
import { connection } from "next/server";
import { FormTrocarSenha } from "@/components/conta/FormTrocarSenha";
import { Cabecalho } from "@/components/ui/Cabecalho";
import { authConfigurada, obterUsuario } from "@/lib/auth";

export const metadata: Metadata = { title: "Minha conta" };

/** Minha conta (Sprint 24.2): troca de senha para todos os perfis. Esqueceu a senha? A STI redefine (processo documentado). */
export default async function MinhaConta() {
  await connection();
  const usuario = await obterUsuario();
  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <Cabecalho titulo="Minha conta" descricao={usuario ? `${usuario.nome} · ${usuario.email}` : "Modo de demonstração (sem login)"} />
      {authConfigurada() ? (
        <>
          <h2 className="mb-3 text-lg font-semibold text-gray-800">Trocar senha</h2>
          <FormTrocarSenha />
          <p className="mt-4 max-w-md text-sm text-gray-500">Esqueceu a senha? Peça à equipe da STI para redefinir. Por segurança, a STI confirma a sua identidade antes.</p>
        </>
      ) : (
        <p className="text-sm text-gray-600">A troca de senha só existe com o login configurado.</p>
      )}
    </div>
  );
}
