"use client";

import { useCallback, useEffect, useState } from "react";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import type { ResumoSeguranca } from "@/lib/ia/administracao";

const CAMADAS: Record<string, string> = {
  entrada: "Entrada (mascaramento, senha, injeção)",
  recuperacao: "Recuperação (perfil, dados, envio externo)",
  operacional: "Operacional (bloqueio, política, provedor)",
  saida: "Saída (fonte, consistência, ações, perigo)",
  acao: "Ação (ações recusadas)",
  escopo: "Escopo e diálogo",
  conhecimento: "Conhecimento",
};

/**
 * Bloqueio emergencial da IA (AI Kill Switch) e resumo dos eventos de segurança das últimas 24 horas (só STI).
 * Com o bloqueio ligado, nenhuma chamada a modelo de IA sai; o atendimento continua pelas regras e pelos
 * procedimentos literais. Cada consulta e cada mudança ficam na auditoria administrativa.
 */
export function SegurancaIa() {
  const [resumo, setResumo] = useState<ResumoSeguranca | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      const r = await fetch("/api/ia/seguranca?dias=1", { cache: "no-store" });
      const json = await r.json();
      if (!r.ok) throw new Error(json.erro ?? "Não foi possível ler.");
      setResumo(json as ResumoSeguranca);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível ler.");
    }
  }, []);

  useEffect(() => {
    // Carrega uma vez ao abrir a tela (cada leitura fica registrada na auditoria administrativa).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void carregar();
  }, [carregar]);

  async function mudar(acao: "bloquear" | "desbloquear") {
    if (acao === "desbloquear" && !window.confirm("Liberar a IA? As chamadas aos modelos voltam a seguir a política configurada.")) return;
    setOcupado(true);
    setErro(null);
    try {
      const r = await fetch("/api/ia/seguranca", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(acao === "bloquear" ? { acao, motivo } : { acao }) });
      const json = await r.json();
      if (!r.ok) throw new Error(json.erro ?? "Não foi possível salvar.");
      setMotivo("");
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setOcupado(false);
    }
  }

  const b = resumo?.bloqueio;
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm" aria-labelledby="titulo-seguranca-ia">
      <h2 id="titulo-seguranca-ia" className="flex items-center gap-2 text-base font-semibold text-gray-900">
        {b?.ativo ? <ShieldAlert className="size-5 text-red-600" aria-hidden /> : <ShieldCheck className="size-5 text-emerald-600" aria-hidden />}
        Segurança da IA
      </h2>
      {erro && <p className="mt-2 rounded bg-red-50 p-2 text-red-700">{erro}</p>}
      {!resumo && !erro && <p className="mt-2 text-gray-500">Carregando…</p>}
      {resumo && b && (
        <>
          <p className="mt-2">
            <span className={`rounded px-2 py-0.5 text-xs font-semibold ${b.ativo ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"}`}>
              {b.ativo ? "IA bloqueada" : "IA liberada (segue a política)"}
            </span>
            {b.ativo && b.motivo && <span className="ml-2 text-gray-700">Motivo: {b.motivo}</span>}
          </p>
          <p className="mt-2 text-gray-600">
            Bloqueada, nenhuma chamada a modelo de IA sai: o atendimento continua pelas regras e pelos procedimentos oficiais
            exibidos literalmente.
            {b.origem === "variavel_servidor" && " O bloqueio está na configuração do servidor e só sai de lá."}
            {b.origem === "falha_leitura" && " O estado do bloqueio não pôde ser lido: por segurança, a IA fica desligada."}
          </p>
          {!b.ativo ? (
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <label className="sr-only" htmlFor="motivo-bloqueio">
                Motivo do bloqueio
              </label>
              <input
                id="motivo-bloqueio"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                maxLength={200}
                placeholder="Motivo, sem dados pessoais (ex.: incidente em análise)"
                className="min-w-0 flex-1 rounded border border-gray-300 px-3 py-2"
              />
              <button
                type="button"
                disabled={ocupado || motivo.trim().length < 5}
                onClick={() => mudar("bloquear")}
                className="rounded bg-red-600 px-4 py-2 font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
              >
                Bloquear a IA agora
              </button>
            </div>
          ) : (
            b.origem === "banco" && (
              <button type="button" disabled={ocupado} onClick={() => mudar("desbloquear")} className="mt-3 rounded bg-gray-800 px-4 py-2 font-medium text-white transition hover:bg-gray-900 disabled:opacity-50">
                Liberar a IA
              </button>
            )
          )}
          <h3 className="mt-4 font-semibold text-gray-800">Eventos de segurança nas últimas 24 horas: {resumo.total}</h3>
          {resumo.total === 0 ? (
            <p className="text-gray-600">Nenhum evento registrado.</p>
          ) : (
            <ul className="mt-1 space-y-0.5 text-gray-700">
              {Object.entries(resumo.porCamada)
                .sort((x, y) => y[1] - x[1])
                .map(([camada, n]) => (
                  <li key={camada}>
                    {CAMADAS[camada] ?? camada}: <span className="font-semibold">{n}</span>
                  </li>
                ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-gray-500">Os registros não guardam o texto das mensagens. O painel completo (Guardrails Monitor) vem na Sprint 25.</p>
        </>
      )}
    </section>
  );
}
