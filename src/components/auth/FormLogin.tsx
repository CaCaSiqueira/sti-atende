"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { destinoSeguro } from "@/lib/redirecionamento";

/**
 * Login por e-mail e senha. Desde a Sprint 24.2 (achado A-01 da auditoria AppSec) não há acesso rápido nem senha de
 * conta de demonstração no código do navegador: quem testa digita a conta e a senha recebidas da STI.
 */
export function FormLogin() {
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [entrando, setEntrando] = useState(false);

  async function entrar(emailLogin: string, senhaLogin: string) {
    setErro(null);
    setEntrando(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailLogin, senha: senhaLogin }),
      });
      if (!res.ok) {
        const dados = await res.json().catch(() => ({}));
        setErro(dados.erro ?? "Não foi possível entrar.");
        return;
      }
      // Navegação completa: o servidor passa a ver o cookie de sessão.
      window.location.assign(destinoSeguro(params.get("voltar")));
    } catch {
      setErro("Sem conexão com o servidor.");
    } finally {
      setEntrando(false);
    }
  }

  function aoEnviar(e: FormEvent) {
    e.preventDefault();
    entrar(email, senha);
  }

  const campo = "w-full rounded-lg border border-gray-300 p-2 focus:outline-none focus:ring-2 focus:ring-brand-primary";

  return (
    <>
      <form onSubmit={aoEnviar} className="space-y-4">
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-medium text-gray-700">E-mail</label>
          <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={campo} />
        </div>
        <div>
          <label htmlFor="senha" className="mb-1 block text-sm font-medium text-gray-700">Senha</label>
          <input id="senha" type="password" autoComplete="current-password" required maxLength={128} value={senha} onChange={(e) => setSenha(e.target.value)} className={campo} />
        </div>
        {erro && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
        <button type="submit" disabled={entrando} className="w-full rounded-lg bg-brand-primary px-4 py-2.5 font-medium text-white transition hover:bg-brand-accent disabled:opacity-60">
          {entrando ? "Entrando..." : "Entrar"}
        </button>
      </form>

    </>
  );
}
