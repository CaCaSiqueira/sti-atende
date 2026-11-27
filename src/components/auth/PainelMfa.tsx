"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { destinoSeguro } from "@/lib/redirecionamento";

type Situacao = { nivel: "aal1" | "aal2"; fatorConfirmado: boolean };
type Inscricao = { fatorId: string; qrCode: string; segredo: string };

/** Segundo fator da STI (Sprint 24.2, A-03): inscrição do aplicativo autenticador na primeira vez; depois, só o código. */
export function PainelMfa() {
  const params = useSearchParams();
  const router = useRouter();
  const [situacao, setSituacao] = useState<Situacao | null>(null);
  const [inscricao, setInscricao] = useState<Inscricao | null>(null);
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aguarde, setAguarde] = useState(false);
  const seguir = () => window.location.assign(destinoSeguro(params.get("voltar")));

  useEffect(() => {
    fetch("/api/auth/mfa", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.erro);
        if (d.nivel === "aal2") seguir();
        else setSituacao(d);
      })
      .catch((e: Error) => setErro(e.message || "Não foi possível consultar o MFA."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function inscrever() {
    setErro(null);
    setAguarde(true);
    try {
      const r = await fetch("/api/auth/mfa/inscrever", { method: "POST" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      setInscricao(d);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível preparar o MFA.");
    } finally {
      setAguarde(false);
    }
  }

  async function verificar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setAguarde(true);
    try {
      const r = await fetch("/api/auth/mfa/verificar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codigo, fatorId: inscricao?.fatorId }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      seguir();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Código não conferiu.");
      setCodigo("");
    } finally {
      setAguarde(false);
    }
  }

  async function sair() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
    router.refresh();
  }

  const precisaInscrever = situacao && !situacao.fatorConfirmado && !inscricao;
  const pedeCodigo = situacao && (situacao.fatorConfirmado || inscricao);
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">
        Por segurança, a equipe da STI entra com a senha e com um código do aplicativo autenticador do celular (Google Authenticator, Microsoft Authenticator ou outro).
      </p>
      {!situacao && !erro && <p className="text-sm text-gray-500">Carregando...</p>}
      {precisaInscrever && (
        <button type="button" onClick={inscrever} disabled={aguarde} className="w-full rounded-lg bg-brand-primary px-4 py-2.5 font-medium text-white transition hover:bg-brand-accent disabled:opacity-60">
          Configurar o aplicativo autenticador
        </button>
      )}
      {inscricao && (
        <div className="space-y-2 rounded-lg border border-gray-200 p-3">
          <p className="text-sm font-medium text-gray-700">1. No aplicativo, leia este código QR:</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={inscricao.qrCode} alt="Código QR para o aplicativo autenticador" width={180} height={180} className="mx-auto" />
          <p className="text-xs text-gray-500">
            Sem câmera? Digite a chave no aplicativo: <code className="break-all rounded bg-gray-100 px-1">{inscricao.segredo}</code>
          </p>
        </div>
      )}
      {pedeCodigo && (
        <form onSubmit={verificar} className="space-y-3">
          <label htmlFor="codigo" className="block text-sm font-medium text-gray-700">
            {inscricao ? "2. Digite o código de 6 dígitos que aparece no aplicativo" : "Código de 6 dígitos do aplicativo autenticador"}
          </label>
          <input id="codigo" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))} className="w-full rounded-lg border border-gray-300 p-2 text-center text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-brand-primary" />
          <button type="submit" disabled={aguarde || codigo.length !== 6} className="w-full rounded-lg bg-brand-primary px-4 py-2.5 font-medium text-white transition hover:bg-brand-accent disabled:opacity-60">
            Confirmar
          </button>
        </form>
      )}
      {erro && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      <p className="text-xs text-gray-500">Perdeu o celular? Fale com a STI para redefinir o MFA, depois de confirmar a sua identidade.</p>
      <button type="button" onClick={sair} className="text-sm text-gray-600 underline">Sair</button>
    </div>
  );
}
