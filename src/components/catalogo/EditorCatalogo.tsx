"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { CircleCheck, Play, Plus } from "lucide-react";
import { Badge } from "@/components/ui/Cabecalho";
import {
  ACOES_CATALOGO,
  DADOS_OBRIGATORIOS,
  INTEGRACOES,
  INTENCOES_SERVICO,
  type AcaoCatalogo,
  type DadoObrigatorio,
  type IntencaoServico,
  type Servico,
} from "@/lib/catalogo";
import { PERFIS, type Perfil } from "@/lib/perfil";
import { PRIORIDADES, SETORES } from "@/lib/setores";
import { PRAZO_SLA_HORAS } from "@/lib/sla";
import type { ResultadoTesteCatalogo } from "@/app/api/catalogo/testar/route";
import type { Prioridade, Setor } from "@/types/chamado";

const campo = "w-full rounded-lg border border-gray-300 bg-white p-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary";
const rotulo = "mb-1 block text-sm font-medium text-gray-700";
const ajuda = "mt-1 text-xs text-gray-500";

const PERFIS_LISTA: Perfil[] = ["externo", "servidor", "sti"];

/** Ações padrão de cada tipo de serviço (a STI pode mudar as do CAR). */
const acoesPadrao = (i: IntencaoServico): AcaoCatalogo[] => (i === "pop_car" ? ["solicitar_sincronizacao_car", "falar_com_analista_car"] : ["abrir_chamado"]);

interface Rascunho {
  nome: string;
  grupo: string;
  intencao: IntencaoServico;
  sinonimos: string;
  expressoes: string;
  pergunta: string;
  dadosObrigatorios: DadoObrigatorio[];
  acoes: AcaoCatalogo[];
  integracao: Servico["integracao"];
  setor: Setor;
  equipe: string;
  prioridade: Prioridade;
  publico: Perfil[];
  ativo: boolean;
  ordem: string;
}

const NOVO: Rascunho = {
  nome: "",
  grupo: "",
  intencao: "sistemas",
  sinonimos: "",
  expressoes: "",
  pergunta: "",
  dadosObrigatorios: [],
  acoes: ["abrir_chamado"],
  integracao: "nenhuma",
  setor: "CSTI",
  equipe: "",
  prioridade: "media",
  publico: ["externo", "servidor", "sti"],
  ativo: true,
  ordem: "100",
};

const paraRascunho = (s: Servico): Rascunho => ({
  nome: s.nome,
  grupo: s.grupo ?? "",
  intencao: s.intencao,
  sinonimos: s.sinonimos.join("\n"),
  expressoes: s.expressoes.join("\n"),
  pergunta: s.pergunta ?? "",
  dadosObrigatorios: s.dadosObrigatorios,
  acoes: s.acoes,
  integracao: s.integracao,
  setor: s.setor,
  equipe: s.equipe ?? "",
  prioridade: s.prioridade,
  publico: s.publico,
  ativo: s.ativo,
  ordem: String(s.ordem),
});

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

/** Lista do catálogo: sistemas principais com os módulos logo abaixo. */
function ListaServicos({ servicos, selecionado, aoEscolher }: { servicos: Servico[]; selecionado: string | null; aoEscolher: (id: string) => void }) {
  const principais = servicos.filter((s) => s.grupo === null || !servicos.some((g) => g.id === s.grupo));
  const ordem = principais.flatMap((p) => [p, ...servicos.filter((s) => s.grupo === p.id)]);
  return (
    <ul className="divide-y divide-gray-100" aria-label="Serviços do catálogo">
      {ordem.map((s) => (
        <li key={s.id}>
          <button
            type="button"
            onClick={() => aoEscolher(s.id)}
            aria-current={selecionado === s.id ? "true" : undefined}
            className={`w-full rounded-lg px-3 py-2 text-left transition hover:bg-gray-50 ${selecionado === s.id ? "bg-brand-light" : ""} ${s.grupo ? "pl-8" : ""}`}
          >
            <span className={`block font-medium ${s.ativo ? "text-gray-800" : "text-gray-400 line-through"}`}>
              {s.grupo && <span aria-hidden>↳ </span>}
              {s.nome}
            </span>
            <span className="mt-1 flex flex-wrap gap-1">
              <Badge classe="bg-gray-100 text-gray-700">{INTENCOES_SERVICO[s.intencao]}</Badge>
              <Badge classe={SETORES[s.setor].badge}>{SETORES[s.setor].sigla}</Badge>
              <Badge classe={PRIORIDADES[s.prioridade].badge}>
                {PRIORIDADES[s.prioridade].rotulo} · {PRAZO_SLA_HORAS[s.prioridade]}h
              </Badge>
              {!s.ativo && <Badge classe="bg-red-50 text-red-700">Desativado</Badge>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function FormServico({
  original,
  servicos,
  aoSalvar,
  aoCancelar,
}: {
  original: Servico | null;
  servicos: Servico[];
  aoSalvar: (s: Servico, novo: boolean) => void;
  aoCancelar: () => void;
}) {
  const [r, setR] = useState<Rascunho>(original ? paraRascunho(original) : NOVO);
  const [erros, setErros] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const mudar = <K extends keyof Rascunho>(k: K, v: Rascunho[K]) => setR((atual) => ({ ...atual, [k]: v }));
  const principais = servicos.filter((s) => s.grupo === null && s.intencao === "sistemas" && s.id !== original?.id);
  const temModulos = original !== null && servicos.some((s) => s.grupo === original.id);

  function mudarTipo(intencao: IntencaoServico) {
    setR((atual) => ({
      ...atual,
      intencao,
      acoes: acoesPadrao(intencao),
      grupo: intencao === "sistemas" ? atual.grupo : "",
      dadosObrigatorios: intencao === "hardware" ? ["rp"] : atual.dadosObrigatorios.filter((d) => d !== "rp"),
    }));
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErros([]);
    const ordem = Number(r.ordem);
    const corpo = {
      nome: r.nome,
      grupo: r.grupo || null,
      intencao: r.intencao,
      sinonimos: linhas(r.sinonimos),
      expressoes: linhas(r.expressoes),
      pergunta: r.pergunta.trim() || null,
      dadosObrigatorios: r.dadosObrigatorios,
      acoes: r.acoes,
      integracao: r.integracao,
      setor: r.setor,
      equipe: r.equipe.trim() || null,
      prioridade: r.prioridade,
      publico: r.publico,
      ativo: r.ativo,
      ordem: Number.isInteger(ordem) ? ordem : 0,
    };
    setSalvando(true);
    try {
      const res = await fetch(original ? `/api/catalogo/${original.id}` : "/api/catalogo", {
        method: original ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
      });
      const dados = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErros(dados.erros ?? [dados.erro ?? "Não foi possível salvar agora."]);
        return;
      }
      aoSalvar(dados.servico, !original);
    } catch {
      setErros(["Sem conexão com o servidor. Tente novamente."]);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="space-y-5" aria-label={original ? `Editar ${original.nome}` : "Novo serviço"}>
      {original && (
        <p className="text-xs text-gray-500">
          Código: <code className="rounded bg-gray-100 px-1">{original.id}</code>
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cat-nome" className={rotulo}>Nome</label>
          <input id="cat-nome" value={r.nome} onChange={(e) => mudar("nome", e.target.value)} maxLength={60} required className={campo} />
        </div>
        <div>
          <label htmlFor="cat-tipo" className={rotulo}>Tipo de serviço</label>
          <select id="cat-tipo" value={r.intencao} onChange={(e) => mudarTipo(e.target.value as IntencaoServico)} className={campo}>
            {Object.entries(INTENCOES_SERVICO).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </div>
      </div>

      {r.intencao === "sistemas" && !temModulos && (
        <div>
          <label htmlFor="cat-grupo" className={rotulo}>É módulo de</label>
          <select id="cat-grupo" value={r.grupo} onChange={(e) => mudar("grupo", e.target.value)} className={campo}>
            <option value="">Nenhum (é um sistema principal)</option>
            {principais.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cat-sinonimos" className={rotulo}>Sinônimos e siglas</label>
          <textarea id="cat-sinonimos" rows={5} value={r.sinonimos} onChange={(e) => mudar("sinonimos", e.target.value)} className={campo} />
          <p className={ajuda}>Um por linha. Inclua o próprio nome. Acento e maiúscula não importam; erros de digitação são tolerados.</p>
        </div>
        <div>
          <label htmlFor="cat-expressoes" className={rotulo}>Expressões populares</label>
          <textarea id="cat-expressoes" rows={5} value={r.expressoes} onChange={(e) => mudar("expressoes", e.target.value)} className={campo} />
          <p className={ajuda}>Como o usuário fala sem citar o nome. Ex.: emitir licença, guia florestal.</p>
        </div>
      </div>

      <div>
        <label htmlFor="cat-pergunta" className={rotulo}>Pergunta de esclarecimento</label>
        <input id="cat-pergunta" value={r.pergunta} onChange={(e) => mudar("pergunta", e.target.value)} maxLength={200} className={campo} placeholder="Ex.: Em qual módulo do SIGA?" />
        <p className={ajuda}>Feita quando o usuário cita este sistema sem dizer o módulo. Sem texto, o agente usa “Em qual módulo do (nome)?”.</p>
      </div>

      <fieldset>
        <legend className={rotulo}>Ações que o agente pode oferecer</legend>
        <div className="flex flex-col gap-1">
          {(Object.keys(ACOES_CATALOGO) as AcaoCatalogo[])
            .filter((a) => ACOES_CATALOGO[a].intencoes.includes(r.intencao))
            .map((a) => (
              <label key={a} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={r.acoes.includes(a)} onChange={(e) => mudar("acoes", alternar(r.acoes, a, e.target.checked))} />
                {ACOES_CATALOGO[a].rotulo}
              </label>
            ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={rotulo}>Dados obrigatórios</legend>
        <div className="flex flex-col gap-1">
          {(Object.keys(DADOS_OBRIGATORIOS) as DadoObrigatorio[]).map((d) => {
            const permitido = d === "rp" ? r.intencao === "hardware" : false;
            return (
              <label key={d} className={`flex items-center gap-2 text-sm ${permitido ? "" : "text-gray-400"}`}>
                <input
                  type="checkbox"
                  disabled={!permitido}
                  checked={r.dadosObrigatorios.includes(d)}
                  onChange={(e) => mudar("dadosObrigatorios", alternar(r.dadosObrigatorios, d, e.target.checked))}
                />
                {DADOS_OBRIGATORIOS[d]}
              </label>
            );
          })}
        </div>
        <p className={ajuda}>O RP em equipamento da SEMA é regra do sistema: continua obrigatório mesmo se desmarcado aqui.</p>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="cat-setor" className={rotulo}>Setor responsável</label>
          <select id="cat-setor" value={r.setor} onChange={(e) => mudar("setor", e.target.value as Setor)} className={campo}>
            {(Object.keys(SETORES) as Setor[]).map((s) => <option key={s} value={s}>{SETORES[s].sigla}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="cat-equipe" className={rotulo}>Equipe (opcional)</label>
          <input id="cat-equipe" value={r.equipe} onChange={(e) => mudar("equipe", e.target.value)} maxLength={80} className={campo} placeholder="Ex.: Equipe do SIGA" />
        </div>
        <div>
          <label htmlFor="cat-prioridade" className={rotulo}>Prioridade (SLA)</label>
          <select id="cat-prioridade" value={r.prioridade} onChange={(e) => mudar("prioridade", e.target.value as Prioridade)} className={campo}>
            {(Object.keys(PRIORIDADES) as Prioridade[]).map((p) => (
              <option key={p} value={p}>{PRIORIDADES[p].rotulo} (prazo de {PRAZO_SLA_HORAS[p]}h)</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cat-integracao" className={rotulo}>Integração</label>
          <select id="cat-integracao" value={r.integracao} onChange={(e) => mudar("integracao", e.target.value as Servico["integracao"])} className={campo}>
            {Object.entries(INTEGRACOES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
          <p className={ajuda}>Nenhuma integração está conectada ainda: fica registrado para as próximas etapas.</p>
        </div>
        <div>
          <label htmlFor="cat-ordem" className={rotulo}>Ordem nos botões</label>
          <input id="cat-ordem" type="number" min={0} max={9999} value={r.ordem} onChange={(e) => mudar("ordem", e.target.value)} className={campo} />
        </div>
      </div>

      <fieldset>
        <legend className={rotulo}>Aparece como opção para</legend>
        <div className="flex flex-wrap gap-4">
          {PERFIS_LISTA.map((p) => (
            <label key={p} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={r.publico.includes(p)} onChange={(e) => mudar("publico", alternar(r.publico, p, e.target.checked))} />
              {PERFIS[p].rotulo}
            </label>
          ))}
        </div>
        <p className={ajuda}>Vale para os botões de “Em qual sistema?”. O agente reconhece o serviço para qualquer perfil.</p>
      </fieldset>

      <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
        <input type="checkbox" checked={r.ativo} onChange={(e) => mudar("ativo", e.target.checked)} />
        Ativo (desmarcado, o agente deixa de reconhecer e de oferecer este serviço)
      </label>

      {erros.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {erros.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="submit" disabled={salvando} className="rounded-lg bg-brand-primary px-5 py-2 font-medium text-white transition hover:bg-brand-accent disabled:opacity-60">
          {salvando ? "Salvando..." : original ? "Salvar alterações" : "Criar serviço"}
        </button>
        <button type="button" onClick={aoCancelar} className="rounded-lg border border-gray-300 px-5 py-2 font-medium text-gray-700 transition hover:bg-gray-50">
          Cancelar
        </button>
      </div>
    </form>
  );
}

/** "Testar o reconhecimento": o catálogo salvo, sem a IA, sem criar chamado. */
function TesteReconhecimento() {
  const [frase, setFrase] = useState("");
  const [perfil, setPerfil] = useState<Perfil>("externo");
  const [resultado, setResultado] = useState<ResultadoTesteCatalogo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [testando, setTestando] = useState(false);

  async function testar(e: FormEvent) {
    e.preventDefault();
    if (!frase.trim()) return setErro("Escreva uma frase para testar.");
    setErro(null);
    setTestando(true);
    try {
      const res = await fetch("/api/catalogo/testar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mensagem: frase, perfil }) });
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
    <Caixa titulo="Testar o reconhecimento">
      <form onSubmit={testar} className="space-y-3">
        <div>
          <label htmlFor="cat-teste" className={rotulo}>Frase do usuário</label>
          <input id="cat-teste" value={frase} onChange={(e) => setFrase(e.target.value)} maxLength={1000} className={campo} placeholder="Ex.: nao consigo emitir a licensa" />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="cat-teste-perfil" className={rotulo}>Como</label>
            <select id="cat-teste-perfil" value={perfil} onChange={(e) => setPerfil(e.target.value as Perfil)} className={campo}>
              {PERFIS_LISTA.map((p) => <option key={p} value={p}>{PERFIS[p].rotulo}</option>)}
            </select>
          </div>
          <button type="submit" disabled={testando} className="flex items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 py-2 font-medium text-white transition hover:bg-brand-accent disabled:opacity-60">
            <Play className="size-4" aria-hidden /> {testando ? "Testando..." : "Testar"}
          </button>
        </div>
        <p className={ajuda}>Usa o catálogo salvo e as regras, sem a IA. Não cria chamado.</p>
        {erro && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      </form>
      {resultado && (
        <dl className="mt-4 space-y-2 border-t border-gray-200 pt-4 text-sm" aria-live="polite">
          <div>
            <dt className="font-semibold text-gray-700">Serviço reconhecido</dt>
            <dd className="text-gray-700">
              {resultado.servico ? (
                <>
                  {resultado.servico.nome} <span className="text-gray-500">(termo “{resultado.servico.termo}”{resultado.servico.aproximado ? `, escrito “${resultado.servico.trecho}”` : ""})</span>
                </>
              ) : (
                "Nenhum serviço do catálogo"
              )}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-gray-700">O que o atendimento faz</dt>
            <dd className="text-gray-700">{resultado.acao.descricao}</dd>
          </div>
          {resultado.esclarecimento && (
            <div>
              <dt className="font-semibold text-gray-700">Pergunta ao usuário</dt>
              <dd className="text-gray-700">
                {resultado.esclarecimento.pergunta}
                <span className="mt-1 flex flex-wrap gap-1">
                  {resultado.esclarecimento.opcoes.map((o) => <Badge key={o} classe="bg-brand-light text-brand-primary">{o}</Badge>)}
                </span>
              </dd>
            </div>
          )}
        </dl>
      )}
    </Caixa>
  );
}

export function EditorCatalogo({ inicial }: { inicial: Servico[] }) {
  const [servicos, setServicos] = useState(inicial);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const atual = selecionado && selecionado !== "novo" ? (servicos.find((s) => s.id === selecionado) ?? null) : null;

  function escolher(id: string | null) {
    setAviso(null);
    setSelecionado(id);
  }

  function salvo(s: Servico, novo: boolean) {
    setServicos((lista) => (novo ? [...lista, s] : lista.map((x) => (x.id === s.id ? s : x))).sort((a, b) => a.ordem - b.ordem));
    setSelecionado(null);
    setAviso(`${novo ? "Serviço criado" : "Alterações salvas"}: ${s.nome}. Vale no chat em até 30 segundos.`);
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="space-y-6">
        <Caixa
          titulo={`Serviços (${servicos.filter((s) => s.ativo).length} ativos)`}
          acao={
            <button type="button" onClick={() => escolher("novo")} className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
              <Plus className="size-4" aria-hidden /> Novo serviço
            </button>
          }
        >
          <ListaServicos servicos={servicos} selecionado={selecionado} aoEscolher={escolher} />
        </Caixa>
        <TesteReconhecimento />
      </div>
      <div>
        {aviso && (
          <p role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
            <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> {aviso}
          </p>
        )}
        {selecionado ? (
          <Caixa titulo={atual ? atual.nome : "Novo serviço"}>
            <FormServico key={selecionado} original={atual} servicos={servicos} aoSalvar={salvo} aoCancelar={() => escolher(null)} />
          </Caixa>
        ) : (
          <Caixa titulo="Como funciona">
            <ul className="list-disc space-y-2 pl-5 text-sm text-gray-700">
              <li>O agente reconhece o serviço pelos <strong>sinônimos</strong> e <strong>expressões</strong>, mesmo com erro de digitação.</li>
              <li>Quando o usuário fala de um sistema sem dizer qual, ele pergunta <strong>“Em qual sistema?”</strong> com os sistemas ativos como botões.</li>
              <li>Num sistema com módulos (como o SIGA), pergunta o módulo com a <strong>pergunta de esclarecimento</strong>.</li>
              <li>O <strong>setor</strong> e a <strong>prioridade</strong> do serviço definem para onde vai o chamado e o prazo do SLA. Quem decide é o sistema, não a IA.</li>
              <li>Não há exclusão: <strong>desative</strong> o serviço para tirá-lo do atendimento.</li>
            </ul>
            <p className="mt-4 text-sm text-gray-500">Escolha um serviço na lista para editar.</p>
          </Caixa>
        )}
      </div>
    </div>
  );
}
