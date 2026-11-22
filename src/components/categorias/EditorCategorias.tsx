"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { CircleCheck, Play, Plus, Sparkles, Tags } from "lucide-react";
import { Badge } from "@/components/ui/Cabecalho";
import { LIMITES_CATEGORIA, type Categoria } from "@/lib/analise/classificacao";
import type { ResultadoTesteCategoria } from "@/app/api/categorias/testar/route";

const campo = "w-full rounded-lg border border-gray-300 bg-white p-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary";
const rotulo = "mb-1 block text-sm font-medium text-gray-700";
const ajuda = "mt-1 text-xs text-gray-500";

export interface ServicoBase {
  id: string;
  nome: string;
  grupo: string | null;
  ativo: boolean;
}

export interface UsoCategorias {
  porCategoria: Record<string, { validadas: number; sugeridas: number }>;
  semCategoria: number;
}

interface Rascunho {
  nome: string;
  servicoId: string;
  descricao: string;
  gatilhos: string;
  ativo: boolean;
}

const linhas = (texto: string) => texto.split("\n").map((t) => t.trim()).filter(Boolean);

function Caixa({ titulo, children, acao }: { titulo: string; children: ReactNode; acao?: ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-gray-800">{titulo}</h2>
        {acao}
      </div>
      {children}
    </section>
  );
}

function SeletorSistema({ id, valor, aoMudar, servicos, rotuloVazio }: { id: string; valor: string; aoMudar: (v: string) => void; servicos: ServicoBase[]; rotuloVazio: string }) {
  return (
    <select id={id} value={valor} onChange={(e) => aoMudar(e.target.value)} className={campo}>
      <option value="">{rotuloVazio}</option>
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

function FormCategoria({ original, servicos, aoSalvar, aoCancelar }: { original: Categoria | null; servicos: ServicoBase[]; aoSalvar: (c: Categoria, novo: boolean) => void; aoCancelar: () => void }) {
  const [r, setR] = useState<Rascunho>(
    original
      ? { nome: original.nome, servicoId: original.servicoId ?? "", descricao: original.descricao ?? "", gatilhos: original.gatilhos.join("\n"), ativo: original.ativo }
      : { nome: "", servicoId: "", descricao: "", gatilhos: "", ativo: true },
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
      const res = await fetch(original ? `/api/categorias/${original.id}` : "/api/categorias", {
        method: original ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome: r.nome, servicoId: r.servicoId || null, descricao: r.descricao.trim() || null, gatilhos: linhas(r.gatilhos), ativo: r.ativo }),
      });
      const dados = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErros(dados.erros ?? [dados.erro ?? "Não foi possível salvar agora."]);
        return;
      }
      aoSalvar(dados.categoria, !original);
    } catch {
      setErros(["Sem conexão com o servidor. Tente novamente."]);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="space-y-5" aria-label={original ? `Editar ${original.nome}` : "Nova categoria"}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cat-nome" className={rotulo}>Nome da categoria</label>
          <input id="cat-nome" value={r.nome} onChange={(e) => mudar("nome", e.target.value)} maxLength={LIMITES_CATEGORIA.nome} className={campo} placeholder="Ex.: Falha na sincronização do CAR" />
          {original && <p className={ajuda}>Código: {original.id} (não muda, para não perder o histórico).</p>}
        </div>
        <div>
          <label htmlFor="cat-sistema" className={rotulo}>Sistema</label>
          <SeletorSistema id="cat-sistema" valor={r.servicoId} aoMudar={(v) => mudar("servicoId", v)} servicos={servicos} rotuloVazio="Todos os sistemas" />
          <p className={ajuda}>{nomeGrupo ? `Vale para todos os módulos do ${nomeGrupo}.` : "Com um sistema, a categoria só é sugerida para chamados dele."}</p>
        </div>
      </div>

      <div>
        <label htmlFor="cat-gatilhos" className={rotulo}>Gatilhos</label>
        <textarea id="cat-gatilhos" rows={5} value={r.gatilhos} onChange={(e) => mudar("gatilhos", e.target.value)} className={campo} placeholder={"erro na sincronizacao\nnao sincroniza\ntimeout"} />
        <p className={ajuda}>
          Um por linha: palavras ou a mensagem de erro que indicam esta categoria (até {LIMITES_CATEGORIA.gatilhos}). Acento e maiúscula não importam; erros de digitação
          são tolerados. Quanto mais específico, menos sugestões erradas.
        </p>
      </div>

      <div>
        <label htmlFor="cat-descricao" className={rotulo}>Descrição (opcional)</label>
        <textarea id="cat-descricao" rows={2} value={r.descricao} onChange={(e) => mudar("descricao", e.target.value)} maxLength={LIMITES_CATEGORIA.descricao} className={campo} placeholder="O que entra nesta categoria, para a equipe classificar igual." />
      </div>

      <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
        <input type="checkbox" checked={r.ativo} onChange={(e) => mudar("ativo", e.target.checked)} />
        Ativa (desmarcada, deixa de ser sugerida e escolhida; os chamados já classificados continuam)
      </label>

      {erros.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {erros.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="submit" disabled={salvando} className="rounded-lg bg-brand-primary px-5 py-2 font-medium text-white transition hover:bg-brand-accent disabled:opacity-60">
          {salvando ? "Salvando..." : original ? "Salvar alterações" : "Criar categoria"}
        </button>
        <button type="button" onClick={aoCancelar} className="rounded-lg border border-gray-300 px-5 py-2 font-medium text-gray-700 transition hover:bg-gray-50">
          Cancelar
        </button>
      </div>
    </form>
  );
}

/** "Testar a sugestão": que categoria as regras salvas sugeririam para um relato. Não grava nada. */
function TesteCategoria({ servicos }: { servicos: ServicoBase[] }) {
  const [servicoId, setServicoId] = useState("");
  const [texto, setTexto] = useState("");
  const [resultado, setResultado] = useState<ResultadoTesteCategoria | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [testando, setTestando] = useState(false);

  async function testar(e: FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return setErro("Escreva o relato.");
    setErro(null);
    setTestando(true);
    try {
      const res = await fetch("/api/categorias/testar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto, servicoId: servicoId || null }) });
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
    <Caixa titulo="Testar a sugestão">
      <form onSubmit={testar} className="space-y-3">
        <div>
          <label htmlFor="teste-sistema" className={rotulo}>Sistema do chamado</label>
          <SeletorSistema id="teste-sistema" valor={servicoId} aoMudar={setServicoId} servicos={servicos} rotuloVazio="Não informado" />
        </div>
        <div>
          <label htmlFor="teste-texto" className={rotulo}>Relato (título, descrição ou mensagem de erro)</label>
          <input id="teste-texto" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1000} className={campo} placeholder="Ex.: o CAR não sincroniza, dá timeout" />
        </div>
        <button type="submit" disabled={testando} className="flex items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 py-2 font-medium text-white transition hover:bg-brand-accent disabled:opacity-60">
          <Play className="size-4" aria-hidden /> {testando ? "Testando..." : "Testar"}
        </button>
        {erro && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      </form>
      {resultado && (
        <div className="mt-4 border-t border-gray-200 pt-4 text-sm" aria-live="polite">
          {resultado.categoria ? (
            <>
              <p className="font-semibold text-gray-800">Sugeriria: {resultado.categoria.nome}</p>
              <p className="text-gray-500">
                Gatilho “{resultado.termo}”{resultado.aproximado ? ", reconhecido com erro de digitação" : ""} · confiança {Math.round((resultado.confianca ?? 0) * 100)}%
              </p>
            </>
          ) : (
            <p className="text-gray-700">Nenhuma categoria: o chamado ficaria “não classificado” até alguém da STI classificar.</p>
          )}
        </div>
      )}
    </Caixa>
  );
}

/** Botão: sugere categoria para os chamados ainda sem nenhuma (não mexe no que a STI já decidiu). */
function SugerirPendentes({ semCategoria, aoTerminar }: { semCategoria: number; aoTerminar: (sugeridos: number) => void }) {
  const [rodando, setRodando] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);

  async function rodar() {
    setRodando(true);
    setMensagem(null);
    try {
      const res = await fetch("/api/categorias/sugerir", { method: "POST" });
      const dados = await res.json().catch(() => ({}));
      if (!res.ok) setMensagem({ tipo: "erro", texto: dados.erro ?? "Não foi possível sugerir agora." });
      else {
        setMensagem({ tipo: "ok", texto: `${dados.analisados} chamado(s) sem categoria analisado(s): ${dados.sugeridos} receberam sugestão. Os demais continuam “não classificados”.` });
        aoTerminar(dados.sugeridos);
      }
    } catch {
      setMensagem({ tipo: "erro", texto: "Sem conexão com o servidor." });
    } finally {
      setRodando(false);
    }
  }

  return (
    <Caixa titulo="Chamados sem categoria">
      <p className="text-sm text-gray-700">
        <strong>{semCategoria}</strong> chamado(s) ainda sem categoria. As regras sugerem uma categoria a cada chamado novo; para os antigos, use o botão abaixo (até 500 por
        vez). Tudo fica como <em>sugerida</em> até alguém da STI confirmar no chamado.
      </p>
      <button type="button" onClick={rodar} disabled={rodando || semCategoria === 0} className="mt-3 flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
        <Sparkles className="size-4" aria-hidden /> {rodando ? "Sugerindo..." : "Sugerir para os chamados sem categoria"}
      </button>
      {mensagem && (
        <p role={mensagem.tipo === "erro" ? "alert" : "status"} className={`mt-3 rounded-lg p-3 text-sm ${mensagem.tipo === "erro" ? "bg-red-50 text-red-700" : "bg-green-50 text-green-800"}`}>
          {mensagem.texto}
        </p>
      )}
    </Caixa>
  );
}

export function EditorCategorias({ inicial, uso: usoInicial, servicos }: { inicial: Categoria[]; uso: UsoCategorias; servicos: ServicoBase[] }) {
  const [categorias, setCategorias] = useState(inicial);
  const [uso, setUso] = useState(usoInicial);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const atual = selecionado && selecionado !== "novo" ? (categorias.find((c) => c.id === selecionado) ?? null) : null;
  const nome = (id: string | null) => (id ? (servicos.find((s) => s.id === id)?.nome ?? id) : "Todos os sistemas");
  const ativas = categorias.filter((c) => c.ativo).length;

  function escolher(id: string | null) {
    setAviso(null);
    setSelecionado(id);
  }

  function salvo(c: Categoria, novo: boolean) {
    setCategorias((lista) => (novo ? [...lista, c] : lista.map((x) => (x.id === c.id ? c : x))).sort((a, b) => a.nome.localeCompare(b.nome)));
    setSelecionado(null);
    setAviso(`${novo ? "Categoria criada" : "Alterações salvas"}: ${c.nome}. Vale para as sugestões em até 30 segundos.`);
  }

  async function recarregarUso() {
    const res = await fetch("/api/categorias", { cache: "no-store" }).catch(() => null);
    const dados = res?.ok ? await res.json().catch(() => null) : null;
    if (dados?.uso) setUso(dados.uso);
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="space-y-6">
        <Caixa
          titulo={`Categorias (${ativas} ativas)`}
          acao={
            <button type="button" onClick={() => escolher("novo")} className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
              <Plus className="size-4" aria-hidden /> Nova categoria
            </button>
          }
        >
          {categorias.length === 0 ? (
            <p className="text-sm text-gray-600">
              Nenhuma categoria cadastrada ainda. Enquanto não houver categorias, os erros recorrentes são agrupados por sistema e tipo de erro, como antes.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100" aria-label="Categorias">
              {categorias.map((c) => {
                const u = uso.porCategoria[c.id] ?? { validadas: 0, sugeridas: 0 };
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => escolher(c.id)}
                      aria-current={selecionado === c.id ? "true" : undefined}
                      className={`w-full rounded-lg px-3 py-2 text-left transition hover:bg-gray-50 ${selecionado === c.id ? "bg-brand-light" : ""}`}
                    >
                      <span className={`block font-medium ${c.ativo ? "text-gray-800" : "text-gray-400 line-through"}`}>{c.nome}</span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        <Badge classe="bg-gray-100 text-gray-700">{nome(c.servicoId)}</Badge>
                        <Badge classe="bg-emerald-50 text-emerald-800">{u.validadas} validado(s)</Badge>
                        {u.sugeridas > 0 && <Badge classe="bg-amber-50 text-amber-800">{u.sugeridas} a confirmar</Badge>}
                        {!c.ativo && <Badge classe="bg-red-50 text-red-700">Desativada</Badge>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Caixa>
        <TesteCategoria servicos={servicos} />
        <SugerirPendentes semCategoria={uso.semCategoria} aoTerminar={recarregarUso} />
      </div>
      <div>
        {aviso && (
          <p role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
            <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> {aviso}
          </p>
        )}
        {selecionado ? (
          <Caixa titulo={atual ? atual.nome : "Nova categoria"}>
            <FormCategoria key={selecionado} original={atual} servicos={servicos} aoSalvar={salvo} aoCancelar={() => escolher(null)} />
          </Caixa>
        ) : (
          <Caixa titulo="Como funciona">
            <ul className="list-disc space-y-2 pl-5 text-sm text-gray-700">
              <li>
                A <strong>categoria técnica</strong> diz qual é o problema de verdade (ex.: “Falha na sincronização do CAR”), além do tipo de erro que o atendimento entendeu do
                relato.
              </li>
              <li>
                Ao abrir um chamado, as regras procuram os <strong>gatilhos</strong> no título, no relato e na mensagem de erro, e <strong>sugerem</strong> uma categoria, com
                a confiança e o gatilho encontrado. A IA não classifica.
              </li>
              <li>
                Na página do chamado, a STI <strong>confirma</strong>, <strong>corrige</strong> ou <strong>tira</strong> a categoria. Tudo fica no histórico de classificação,
                com quem fez e quando. A sugestão automática nunca passa por cima de uma decisão da STI.
              </li>
              <li>Na Inteligência de Chamados, “Só classificações validadas” conta apenas o que a STI confirmou.</li>
              <li>Semelhança de texto não é causa confirmada: a categoria só vale como causa quando validada.</li>
              <li>Não há exclusão: <strong>desative</strong> a categoria para tirá-la das sugestões.</li>
            </ul>
            <p className="mt-4 flex items-center gap-2 text-sm text-gray-500">
              <Tags className="size-4" aria-hidden /> Escolha uma categoria na lista ou crie uma nova.
            </p>
          </Caixa>
        )}
      </div>
    </div>
  );
}
