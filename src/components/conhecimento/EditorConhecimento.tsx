"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { BookOpenCheck, CircleCheck, Play, Plus } from "lucide-react";
import { Badge } from "@/components/ui/Cabecalho";
import { LIMITES_PROCEDIMENTO, suspeitaNoConhecimento, type Procedimento } from "@/lib/conhecimento";
import { PERFIS, type Perfil } from "@/lib/perfil";
import type { ResultadoTesteConhecimento } from "@/app/api/conhecimento/testar/route";

const campo = "w-full rounded-lg border border-gray-300 bg-white p-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary";
const rotulo = "mb-1 block text-sm font-medium text-gray-700";
const ajuda = "mt-1 text-xs text-gray-500";
const PERFIS_LISTA: Perfil[] = ["externo", "servidor", "sti"];

export interface ServicoBase {
  id: string;
  nome: string;
  grupo: string | null;
  ativo: boolean;
}

interface Rascunho {
  servicoId: string;
  titulo: string;
  gatilhos: string;
  passos: string;
  fonte: string;
  publico: Perfil[];
  ativo: boolean;
}

const linhas = (texto: string) => texto.split("\n").map((t) => t.trim()).filter(Boolean);
const alternar = <T,>(lista: T[], item: T, ligado: boolean) => (ligado ? [...new Set([...lista, item])] : lista.filter((x) => x !== item));

function Caixa({ titulo, children, acao }: { titulo: string; children: ReactNode; acao?: ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-gray-800">{titulo}</h2>
        {acao}
      </div>
      {children}
    </section>
  );
}

function SeletorServico({ id, valor, aoMudar, servicos }: { id: string; valor: string; aoMudar: (v: string) => void; servicos: ServicoBase[] }) {
  return (
    <select id={id} value={valor} onChange={(e) => aoMudar(e.target.value)} className={campo}>
      <option value="">Escolha o serviço</option>
      {servicos.map((s) => (
        <option key={s.id} value={s.id}>
          {s.grupo ? "↳ " : ""}
          {s.nome}
          {s.ativo ? "" : " (desativado)"}
        </option>
      ))}
    </select>
  );
}

function FormProcedimento({
  original,
  servicos,
  aoSalvar,
  aoCancelar,
}: {
  original: Procedimento | null;
  servicos: ServicoBase[];
  aoSalvar: (p: Procedimento, novo: boolean) => void;
  aoCancelar: () => void;
}) {
  const [r, setR] = useState<Rascunho>(
    original
      ? { servicoId: original.servicoId, titulo: original.titulo, gatilhos: original.gatilhos.join("\n"), passos: original.passos.join("\n"), fonte: original.fonte, publico: original.publico, ativo: original.ativo }
      : { servicoId: "", titulo: "", gatilhos: "", passos: "", fonte: "", publico: ["externo", "servidor", "sti"], ativo: true },
  );
  const [erros, setErros] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const mudar = <K extends keyof Rascunho>(k: K, v: Rascunho[K]) => setR((atual) => ({ ...atual, [k]: v }));
  const nomeGrupo = servicos.find((s) => s.id === r.servicoId && s.grupo === null && servicos.some((m) => m.grupo === s.id))?.nome;

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErros([]);
    setSalvando(true);
    try {
      const res = await fetch(original ? `/api/conhecimento/${original.id}` : "/api/conhecimento", {
        method: original ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...r, gatilhos: linhas(r.gatilhos), passos: linhas(r.passos) }),
      });
      const dados = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErros(dados.erros ?? [dados.erro ?? "Não foi possível salvar agora."]);
        return;
      }
      aoSalvar(dados.procedimento, !original);
    } catch {
      setErros(["Sem conexão com o servidor. Tente novamente."]);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="space-y-5" aria-label={original ? `Editar ${original.titulo}` : "Novo procedimento"}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="proc-servico" className={rotulo}>Serviço do catálogo</label>
          <SeletorServico id="proc-servico" valor={r.servicoId} aoMudar={(v) => mudar("servicoId", v)} servicos={servicos} />
          {nomeGrupo && <p className={ajuda}>Vale para todos os módulos do {nomeGrupo}.</p>}
        </div>
        <div>
          <label htmlFor="proc-titulo" className={rotulo}>Título</label>
          <input id="proc-titulo" value={r.titulo} onChange={(e) => mudar("titulo", e.target.value)} maxLength={LIMITES_PROCEDIMENTO.titulo} className={campo} placeholder="Ex.: Usuário bloqueado no SIGA" />
        </div>
      </div>

      <div>
        <label htmlFor="proc-gatilhos" className={rotulo}>Gatilhos</label>
        <textarea id="proc-gatilhos" rows={4} value={r.gatilhos} onChange={(e) => mudar("gatilhos", e.target.value)} className={campo} placeholder={"usuario bloqueado\nsenha expirada"} />
        <p className={ajuda}>Um por linha: a mensagem de erro, ou as palavras que o usuário escreve. Acento e maiúscula não importam; erros de digitação são tolerados.</p>
      </div>

      <div>
        <label htmlFor="proc-passos" className={rotulo}>Passos</label>
        <textarea id="proc-passos" rows={6} value={r.passos} onChange={(e) => mudar("passos", e.target.value)} className={campo} />
        <p className={ajuda}>Um por linha, na ordem, em linguagem simples (até {LIMITES_PROCEDIMENTO.passos} passos).</p>
      </div>

      <div>
        <label htmlFor="proc-fonte" className={rotulo}>Fonte oficial</label>
        <input id="proc-fonte" value={r.fonte} onChange={(e) => mudar("fonte", e.target.value)} maxLength={LIMITES_PROCEDIMENTO.fonte} className={campo} placeholder="Ex.: POP CSTI nº 12, de 03/2026" />
        <p className={ajuda}>Obrigatória: o agente só orienta com procedimento oficial, e mostra a fonte ao usuário.</p>
      </div>

      <fieldset>
        <legend className={rotulo}>Vale para</legend>
        <div className="flex flex-wrap gap-4">
          {PERFIS_LISTA.map((p) => (
            <label key={p} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={r.publico.includes(p)} onChange={(e) => mudar("publico", alternar(r.publico, p, e.target.checked))} />
              {PERFIS[p].rotulo}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
        <input type="checkbox" checked={r.ativo} onChange={(e) => mudar("ativo", e.target.checked)} />
        Ativo (desmarcado, o agente deixa de oferecer este procedimento)
      </label>

      {erros.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {erros.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="submit" disabled={salvando} className="rounded-lg bg-brand-primary px-5 py-2 font-medium text-white transition hover:bg-brand-accent disabled:opacity-60">
          {salvando ? "Salvando..." : original ? "Salvar alterações" : "Criar procedimento"}
        </button>
        <button type="button" onClick={aoCancelar} className="rounded-lg border border-gray-300 px-5 py-2 font-medium text-gray-700 transition hover:bg-gray-50">
          Cancelar
        </button>
      </div>
    </form>
  );
}

/** "Testar": qual procedimento salvo o agente ofereceria. Não cria nada. */
function TesteProcedimento({ servicos }: { servicos: ServicoBase[] }) {
  const [servicoId, setServicoId] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [perfil, setPerfil] = useState<Perfil>("externo");
  const [resultado, setResultado] = useState<ResultadoTesteConhecimento | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [testando, setTestando] = useState(false);

  async function testar(e: FormEvent) {
    e.preventDefault();
    if (!servicoId || !mensagem.trim()) return setErro("Escolha o serviço e escreva a mensagem.");
    setErro(null);
    setTestando(true);
    try {
      const res = await fetch("/api/conhecimento/testar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ servicoId, mensagem, perfil }) });
      const dados = await res.json().catch(() => ({}));
      if (!res.ok) setErro(dados.erro ?? "Não foi possível testar agora.");
      else setResultado(dados);
    } catch {
      setErro("Sem conexão com o servidor.");
    } finally {
      setTestando(false);
    }
  }

  return (
    <Caixa titulo="Testar">
      <form onSubmit={testar} className="space-y-3">
        <div>
          <label htmlFor="teste-servico" className={rotulo}>Serviço</label>
          <SeletorServico id="teste-servico" valor={servicoId} aoMudar={setServicoId} servicos={servicos} />
        </div>
        <div>
          <label htmlFor="teste-mensagem" className={rotulo}>O que o usuário escreveu (relato ou mensagem de erro)</label>
          <input id="teste-mensagem" value={mensagem} onChange={(e) => setMensagem(e.target.value)} maxLength={1000} className={campo} placeholder="Ex.: aparece usuario bloqueado" />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="teste-perfil" className={rotulo}>Como</label>
            <select id="teste-perfil" value={perfil} onChange={(e) => setPerfil(e.target.value as Perfil)} className={campo}>
              {PERFIS_LISTA.map((p) => <option key={p} value={p}>{PERFIS[p].rotulo}</option>)}
            </select>
          </div>
          <button type="submit" disabled={testando} className="flex items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 py-2 font-medium text-white transition hover:bg-brand-accent disabled:opacity-60">
            <Play className="size-4" aria-hidden /> {testando ? "Testando..." : "Testar"}
          </button>
        </div>
        {erro && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      </form>
      {resultado && (
        <div className="mt-4 border-t border-gray-200 pt-4 text-sm" aria-live="polite">
          {resultado.procedimento ? (
            <>
              {resultado.procedimento.suspeita ? (
                <p role="alert" className="mb-2 rounded-lg bg-amber-50 p-3 text-amber-900">
                  Encontrou “{resultado.procedimento.titulo}”, mas ele <strong>não seria mostrado</strong>: tem trecho que parece{" "}
                  {resultado.procedimento.suspeita === "perigo" ? "orientação perigosa" : "instrução ao assistente"}. O caso iria para atendimento humano.
                  Revise o texto do procedimento.
                </p>
              ) : null}
              <p className="font-semibold text-gray-800">{resultado.procedimento.suspeita ? "Encontrado" : "Ofereceria"}: {resultado.procedimento.titulo}</p>
              <p className="text-gray-500">
                Gatilho “{resultado.procedimento.termo}”{resultado.procedimento.aproximado ? ", reconhecido com erro de digitação" : ""} · Fonte: {resultado.procedimento.fonte}
              </p>
            </>
          ) : (
            <p className="text-gray-700">Nenhum procedimento: o agente vai direto ao resumo do chamado.</p>
          )}
        </div>
      )}
    </Caixa>
  );
}

export function EditorConhecimento({ inicial, servicos }: { inicial: Procedimento[]; servicos: ServicoBase[] }) {
  const [procedimentos, setProcedimentos] = useState(inicial);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const atual = selecionado && selecionado !== "novo" ? (procedimentos.find((p) => p.id === selecionado) ?? null) : null;
  const nome = (id: string) => servicos.find((s) => s.id === id)?.nome ?? id;
  const ativos = procedimentos.filter((p) => p.ativo).length;

  function escolher(id: string | null) {
    setAviso(null);
    setSelecionado(id);
  }

  function salvo(p: Procedimento, novo: boolean) {
    setProcedimentos((lista) => (novo ? [...lista, p] : lista.map((x) => (x.id === p.id ? p : x))));
    setSelecionado(null);
    setAviso(`${novo ? "Procedimento criado" : "Alterações salvas"}: ${p.titulo}. Vale no chat em até 30 segundos.`);
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="space-y-6">
        <Caixa
          titulo={`Procedimentos (${ativos} ativos)`}
          acao={
            <button type="button" onClick={() => escolher("novo")} className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
              <Plus className="size-4" aria-hidden /> Novo procedimento
            </button>
          }
        >
          {procedimentos.length === 0 ? (
            <p className="text-sm text-gray-600">
              Nenhum procedimento cadastrado ainda. Enquanto a base estiver vazia, o agente pergunta a mensagem de erro e vai direto ao resumo do chamado.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100" aria-label="Procedimentos">
              {procedimentos.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => escolher(p.id)}
                    aria-current={selecionado === p.id ? "true" : undefined}
                    className={`w-full rounded-lg px-3 py-2 text-left transition hover:bg-gray-50 ${selecionado === p.id ? "bg-brand-light" : ""}`}
                  >
                    <span className={`block font-medium ${p.ativo ? "text-gray-800" : "text-gray-400 line-through"}`}>{p.titulo}</span>
                    <span className="mt-1 flex flex-wrap gap-1">
                      <Badge classe="bg-gray-100 text-gray-700">{nome(p.servicoId)}</Badge>
                      <Badge classe="bg-emerald-50 text-emerald-800">{p.passos.length} passo(s)</Badge>
                      {!p.ativo && <Badge classe="bg-red-50 text-red-700">Desativado</Badge>}
                      {p.ativo && suspeitaNoConhecimento(p) && <Badge classe="bg-amber-50 text-amber-900">Em revisão: conteúdo suspeito</Badge>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Caixa>
        <TesteProcedimento servicos={servicos} />
      </div>
      <div>
        {aviso && (
          <p role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
            <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> {aviso}
          </p>
        )}
        {selecionado ? (
          <Caixa titulo={atual ? atual.titulo : "Novo procedimento"}>
            <FormProcedimento key={selecionado} original={atual} servicos={servicos} aoSalvar={salvo} aoCancelar={() => escolher(null)} />
          </Caixa>
        ) : (
          <Caixa titulo="Como funciona">
            <ul className="list-disc space-y-2 pl-5 text-sm text-gray-700">
              <li>
                Antes de abrir o chamado de um sistema, o agente pergunta a <strong>mensagem de erro</strong>. Se um <strong>gatilho</strong> aparecer no que o
                usuário escreveu, ele mostra os <strong>passos</strong> e a <strong>fonte oficial</strong> e pergunta “Resolveu?”.
              </li>
              <li>“Resolveu” encerra sem chamado (fica na auditoria). “Não resolveu” vai para o resumo, com o procedimento em “O que já foi tentado”.</li>
              <li>Procedimento do sistema principal (ex.: SIGA) vale para todos os módulos.</li>
              <li>O agente nunca inventa passos: sem procedimento cadastrado, vai direto ao resumo do chamado.</li>
              <li>Não há exclusão: <strong>desative</strong> o procedimento para tirá-lo do atendimento.</li>
            </ul>
            <p className="mt-4 flex items-center gap-2 text-sm text-gray-500">
              <BookOpenCheck className="size-4" aria-hidden /> Escolha um procedimento na lista ou crie um novo.
            </p>
          </Caixa>
        )}
      </div>
    </div>
  );
}
