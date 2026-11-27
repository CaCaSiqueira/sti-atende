"use client";

import { useState, type FormEvent } from "react";

/** Troca de senha (Sprint 24.2). As regras são conferidas no servidor; aqui só a confirmação e as mensagens. */
export function FormTrocarSenha() {
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [problemas, setProblemas] = useState<string[]>([]);
  const [ok, setOk] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setOk(false);
    if (nova !== confirmacao) return setProblemas(["A confirmação não é igual à nova senha."]);
    setEnviando(true);
    setProblemas([]);
    try {
      const res = await fetch("/api/auth/senha", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ atual, nova }) });
      const dados = await res.json().catch(() => ({}));
      if (!res.ok) return setProblemas(dados.problemas ?? [dados.erro ?? "Não foi possível trocar a senha."]);
      setOk(true);
      setAtual("");
      setNova("");
      setConfirmacao("");
    } catch {
      setProblemas(["Sem conexão com o servidor."]);
    } finally {
      setEnviando(false);
    }
  }

  const campo = "w-full rounded-lg border border-gray-300 p-2 focus:outline-none focus:ring-2 focus:ring-brand-primary";
  return (
    <form onSubmit={enviar} className="max-w-md space-y-4 rounded-xl border border-gray-200 bg-white p-5">
      <div>
        <label htmlFor="atual" className="mb-1 block text-sm font-medium text-gray-700">Senha atual</label>
        <input id="atual" type="password" autoComplete="current-password" required maxLength={200} value={atual} onChange={(e) => setAtual(e.target.value)} className={campo} />
      </div>
      <div>
        <label htmlFor="nova" className="mb-1 block text-sm font-medium text-gray-700">Nova senha</label>
        <input id="nova" type="password" autoComplete="new-password" required maxLength={200} value={nova} onChange={(e) => setNova(e.target.value)} className={campo} aria-describedby="regras" />
        <p id="regras" className="mt-1 text-xs text-gray-500">
          De 8 a 64 caracteres; o ideal é uma frase com 15 ou mais. Não use senhas muito comuns, o seu e-mail nem palavras como SEMA, SIMLAM ou senha.
        </p>
      </div>
      <div>
        <label htmlFor="confirmacao" className="mb-1 block text-sm font-medium text-gray-700">Confirme a nova senha</label>
        <input id="confirmacao" type="password" autoComplete="new-password" required maxLength={200} value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} className={campo} />
      </div>
      {problemas.length > 0 && (
        <ul role="alert" className="list-disc space-y-1 rounded-lg bg-red-50 p-3 pl-7 text-sm text-red-700">
          {problemas.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {ok && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">Senha trocada. As outras sessões desta conta foram encerradas.</p>}
      <button type="submit" disabled={enviando} className="rounded-lg bg-brand-primary px-4 py-2.5 font-medium text-white transition hover:bg-brand-accent disabled:opacity-60">
        {enviando ? "Trocando..." : "Trocar senha"}
      </button>
    </form>
  );
}
