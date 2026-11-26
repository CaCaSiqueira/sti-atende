"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { BookOpenCheck, Bot, ClipboardList, Paperclip, RefreshCw, Send, Sparkles, TriangleExclamationPoint, User, Workflow } from "lucide-react";
import { SeletorPrints } from "@/components/chamados/SeletorPrints";
import { enviarPrints } from "@/components/chamados/prints";
import { useUsuario } from "@/components/layout/usuario";
import { TIPOS_PROBLEMA, type ChamadoPreparado } from "@/lib/chamado-preparado";
import type { AcaoDisponivel, EstadoConversa, RespostaAgente, ResultadoSyncCar, ResumoChamado } from "@/lib/conversa";
import { MAX_ANEXOS, rpValido } from "@/lib/permissoes";
import { PRIORIDADES, SETORES } from "@/lib/setores";

/**
 * O navegador só exibe o que o servidor devolve (RespostaAgente): texto, aviso, campos pendentes e ações.
 * A conversa (o que já foi perguntado e respondido) fica no servidor; só a última resposta tem botões ativos.
 */

type ItemBot = { tipo: "saudacao" } | { tipo: "erro"; texto: string } | { tipo: "info"; texto: string } | { tipo: "agente"; r: RespostaAgente };

/** Etapas em que o usuário pode anexar o print do erro (vai para o chamado quando ele confirmar). */
const ACEITA_PRINT: EstadoConversa[] = ["aguardando_erro", "confirmando"];
/** Etapas em que os prints escolhidos continuam valendo para o chamado em preparo. */
const MANTEM_PRINTS: EstadoConversa[] = ["aguardando_erro", "procedimento", "confirmando", "aguardando_rp"];

type Mensagem = { id: number; autor: "usuario"; texto: string } | { id: number; autor: "bot"; item: ItemBot };

/** Sugestões por perfil: o público externo usa os sistemas da SEMA, não o equipamento nem a rede dela. */
const SUGESTOES_INTERNAS = ["Erro no CAR", "Meu computador não liga", "Sem internet no setor", "O SIGPAS travou"];
const SUGESTOES_EXTERNAS = ["SISFLORA não funciona", "Não consigo entrar no SIGA", "Erro no CAR"];
const ERRO_PADRAO = "Não consegui processar agora. Tente de novo em instantes ou use “Novo Chamado Manual”.";

type AcaoExecutavel = Exclude<AcaoDisponivel["id"], "responder">;
type ValoresAcao = { rp?: string; servico?: string };

/** Procedimento oficial da base de conhecimento, com a fonte. */
function CartaoProcedimento({ p }: { p: NonNullable<RespostaAgente["procedimento"]> }) {
  return (
    <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm">
      <p className="flex items-center gap-2 font-semibold text-emerald-900">
        <BookOpenCheck className="size-4 shrink-0" aria-hidden /> {p.titulo}
      </p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-gray-800">
        {p.passos.map((passo, i) => <li key={i}>{passo}</li>)}
      </ol>
      <p className="mt-2 text-xs text-emerald-800">
        Fonte oficial: {p.fonte}
        {p.versao ? ` · versão ${p.versao}` : ""}
      </p>
    </div>
  );
}

/** Selo da resposta fundamentada (Sprint 24): a explicação é da IA; os passos são literais do procedimento oficial. */
function SeloFundamentada() {
  return (
    <p className="mt-2 flex items-center gap-1.5 text-xs text-gray-600">
      <Sparkles className="size-3.5 shrink-0" aria-hidden /> Explicação gerada por IA a partir do procedimento oficial abaixo. Os passos são os do procedimento, sem alteração.
    </p>
  );
}

/** Resumo do chamado: é exatamente o que vai ser aberto quando o usuário confirmar. */
function CartaoResumo({ r, prints }: { r: ChamadoPreparado; prints: number }) {
  const linhas: [string, ReactNode][] = [
    ["Sistema afetado", r.sistema?.nome ?? "Não informado"],
    [
      "Entendi assim",
      <>
        {r.entendimento} <span className="ml-1 whitespace-nowrap rounded bg-white px-1.5 py-0.5 text-xs text-gray-600">{TIPOS_PROBLEMA[r.tipo]}</span>
      </>,
    ],
    ["Descrição", <span key="d" className="whitespace-pre-line">{r.descricao}</span>],
  ];
  if (r.mensagemErro) linhas.push(["Mensagem de erro", `“${r.mensagemErro}”`]);
  if (r.tentativas.length) linhas.push(["O que já foi tentado", r.tentativas.join("; ")]);
  if (r.rp) linhas.push(["RP do equipamento", <span key="rp" className="font-mono">{r.rp}</span>]);
  linhas.push(["Vai para", `${SETORES[r.setor].sigla}${r.equipe ? ` · ${r.equipe}` : ""}`]);
  linhas.push(["Prazo de atendimento", `até ${r.prazoHoras}h (prioridade ${PRIORIDADES[r.prioridade].rotulo.toLowerCase()})`]);
  if (prints > 0) linhas.push(["Prints", `${prints} (vão anexados ao chamado)`]);
  return (
    <div className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm" aria-label="Resumo do chamado">
      <p className="mb-2 flex items-center gap-2 font-semibold text-gray-800">
        <ClipboardList className="size-4 shrink-0 text-brand-primary" aria-hidden /> {r.assunto}
      </p>
      <dl className="grid gap-x-3 gap-y-1.5 sm:grid-cols-[auto_1fr]">
        {linhas.map(([rotulo, valor]) => (
          <div key={rotulo} className="contents">
            <dt className="text-gray-500">{rotulo}</dt>
            <dd className="text-gray-800">{valor}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

async function postJson<T>(url: string, corpo: unknown): Promise<{ status: number; dados: T & { erro?: string; campo?: string } }> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const dados = (await res.json().catch(() => ({}))) as T & { erro?: string; campo?: string };
  return { status: res.status, dados };
}

function formatarDataHora(ts: number) {
  return new Date(ts).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function Balao({ autor, children }: { autor: "usuario" | "bot"; children: ReactNode }) {
  if (autor === "usuario") {
    return (
      <div className="chat-msg ml-auto flex max-w-3xl items-start justify-end gap-3">
        <div className="rounded-2xl rounded-tr-none bg-brand-primary p-3 text-white shadow-sm sm:p-4">{children}</div>
        <div className="hidden size-10 shrink-0 items-center justify-center rounded-full bg-gray-300 text-gray-600 shadow-md sm:flex">
          <User className="size-5" aria-hidden />
        </div>
      </div>
    );
  }
  return (
    <div className="chat-msg flex max-w-3xl items-start gap-3">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-primary text-white shadow-md sm:size-10">
        <Bot className="size-4 sm:size-5" aria-hidden />
      </div>
      <div className="min-w-0 rounded-2xl rounded-tl-none border border-gray-100 bg-white p-3 text-gray-800 shadow-sm sm:p-4">{children}</div>
    </div>
  );
}

function Protocolo({ numero }: { numero: string }) {
  return <p className="mt-3 inline-block rounded bg-gray-100 p-2 font-mono text-sm">Protocolo gerado: #{numero}</p>;
}

/** Link para o chamado e onde acompanhar: "Meus Chamados" para usuários, "Consultar Chamados" para a STI. */
function Acompanhar({ protocolo }: { protocolo: string }) {
  const usuario = useUsuario();
  const lista = usuario?.perfil === "sti" || usuario === null ? "Consultar Chamados" : "Meus Chamados";
  return (
    <p className="mt-2 text-sm text-gray-500">
      <Link href={`/chamados/${protocolo}`} className="font-semibold text-brand-primary hover:underline">
        Ver chamado #{protocolo}
      </Link>{" "}
      ou acompanhe em “{lista}”.
    </p>
  );
}

function Fonte({ fonte }: { fonte: "ia" | "regras" }) {
  return fonte === "ia" ? (
    <p className="mt-3 flex items-center gap-1 text-xs text-gray-400"><Sparkles className="size-3" aria-hidden /> Respondido pela IA (Gemini)</p>
  ) : (
    <p className="mt-3 flex items-center gap-1 text-xs text-gray-400"><Workflow className="size-3" aria-hidden /> Respondido pelas regras automáticas</p>
  );
}

/** Campo pendente "RP": o chamado de equipamento da SEMA só abre com ele. */
function PedidoRP({ ativo, ocupado, aoAbrir }: { ativo: boolean; ocupado: boolean; aoAbrir: (rp: string) => Promise<string | null> }) {
  const [rp, setRp] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const limpo = rp.trim();
    if (!rpValido(limpo)) {
      setErro(limpo ? "Use só números, como na etiqueta de patrimônio." : "Informe o RP para abrir o chamado.");
      return;
    }
    setErro(null);
    const falha = await aoAbrir(limpo);
    if (falha) setErro(falha);
  }

  return (
    <form onSubmit={enviar} noValidate className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
      <label htmlFor="rp-chat" className="mb-1 block text-sm font-medium text-gray-700">RP do equipamento (nº de patrimônio)</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="rp-chat"
          inputMode="numeric"
          autoComplete="off"
          maxLength={15}
          value={rp}
          onChange={(e) => {
            setRp(e.target.value);
            setErro(null);
          }}
          disabled={!ativo}
          aria-invalid={Boolean(erro)}
          aria-describedby="ajuda-rp-chat"
          placeholder="Ex.: 245871"
          className={`w-full rounded-lg border bg-white p-2 font-mono focus:outline-none focus:ring-2 focus:ring-brand-primary disabled:bg-gray-100 sm:w-48 ${erro ? "border-red-400" : "border-gray-300"}`}
        />
        <button type="submit" disabled={ocupado || !ativo} className="rounded bg-blue-600 px-4 py-2 font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50">
          Continuar
        </button>
      </div>
      <p id="ajuda-rp-chat" className={`mt-1 text-xs ${erro ? "text-red-600" : "text-gray-500"}`} role={erro ? "alert" : undefined}>
        {erro ?? "Fica na etiqueta de patrimônio, geralmente atrás ou embaixo do equipamento. Sem o RP, o chamado de equipamento não é aberto."}
      </p>
    </form>
  );
}

/** Resultado do pedido de sincronização: diz exatamente o que aconteceu, sem prometer o que não foi feito. */
function ResultadoSync({ r }: { r: ResultadoSyncCar }) {
  if (!r.aceita) {
    return (
      <p>
        Já existe um pedido de sincronização nas últimas 24 horas. O próximo fica liberado em <strong>{formatarDataHora(r.liberaEm)}</strong>.
        Se o erro continuar, posso encaminhar para um analista da CSTI.
      </p>
    );
  }
  if (r.simulacao) {
    return (
      <>
        <span className="mb-2 inline-block rounded bg-amber-100 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-amber-800">Simulação</span>
        <p>
          Pedido de sincronização <strong>registrado</strong>. A integração com o CAR ainda não está ativa neste sistema:{" "}
          <strong>nenhum dado do CAR foi atualizado</strong>.
        </p>
        <p className="mt-2 text-sm text-gray-600">
          O próximo pedido fica liberado em {formatarDataHora(r.liberaEm)}. Se o erro continuar, posso encaminhar para um analista da CSTI.
        </p>
      </>
    );
  }
  if (r.status === "concluida") {
    return (
      <>
        <p>Sincronização <strong>concluída</strong> pelo serviço do CAR.</p>
        {r.protocolo && <Protocolo numero={r.protocolo} />}
      </>
    );
  }
  if (r.status === "em_processamento") {
    return (
      <>
        <p>Pedido enviado ao CAR e <strong>em processamento</strong>. Os dados aparecem atualizados quando o CAR concluir.</p>
        {r.protocolo && <Protocolo numero={r.protocolo} />}
      </>
    );
  }
  return <p>O serviço do CAR não confirmou a sincronização. Posso encaminhar para um analista da CSTI.</p>;
}

function ListaChamadosChat({ chamados }: { chamados: ResumoChamado[] }) {
  if (chamados.length === 0) return null;
  return (
    <ul className="mt-2 space-y-1 text-sm">
      {chamados.map((c) => (
        <li key={c.id}>
          <Link href={`/chamados/${c.id}`} className="font-semibold text-brand-primary hover:underline">#{c.id}</Link> {c.assunto}{" "}
          <span className="text-gray-500">· {c.status}</span>
        </li>
      ))}
    </ul>
  );
}

const estiloBotao: Partial<Record<AcaoDisponivel["id"], string>> = {
  solicitar_sincronizacao_car: "flex items-center justify-center gap-2 rounded bg-blue-600 px-4 py-2 font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50",
  falar_com_analista_car: "rounded bg-gray-200 px-4 py-2 font-medium text-gray-800 transition hover:bg-gray-300 disabled:opacity-50",
  consultar_chamados: "rounded border border-gray-300 px-3 py-1.5 text-sm text-gray-700 transition hover:bg-gray-50 disabled:opacity-50",
  responder: "rounded-full border border-brand-primary/30 bg-white px-3 py-1 text-sm text-brand-primary transition hover:bg-brand-light disabled:opacity-60",
  escolher_servico: "rounded-full border border-brand-primary/40 bg-white px-3 py-1.5 text-sm font-medium text-brand-primary transition hover:bg-brand-light disabled:opacity-60",
  sem_mensagem_erro: "rounded-full border border-brand-primary/40 bg-white px-3 py-1.5 text-sm font-medium text-brand-primary transition hover:bg-brand-light disabled:opacity-60",
  confirmar_chamado: "rounded bg-blue-600 px-4 py-2 font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50",
  cancelar_chamado: "rounded bg-gray-200 px-4 py-2 font-medium text-gray-800 transition hover:bg-gray-300 disabled:opacity-50",
  procedimento_resolveu: "rounded bg-emerald-600 px-4 py-2 font-medium text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50",
  procedimento_nao_resolveu: "rounded bg-gray-200 px-4 py-2 font-medium text-gray-800 transition hover:bg-gray-300 disabled:opacity-50",
};

/** Botões em linha (chips) para respostas e escolhas; empilhados para as ações maiores. */
const emLinha = (id: AcaoDisponivel["id"]) => id === "responder" || id === "escolher_servico" || id === "sem_mensagem_erro";

/** Uma resposta do agente. `ativa`: só a última resposta aceita cliques (uma pergunta por vez). */
function RespostaDoAgente({
  r,
  ativa,
  ocupado,
  aoAcao,
  aoEnviar,
  prints,
  aoMudarPrints,
}: {
  r: RespostaAgente;
  ativa: boolean;
  ocupado: boolean;
  aoAcao: (acao: AcaoExecutavel, valores?: ValoresAcao) => Promise<string | null>;
  aoEnviar: (mensagem: string) => void;
  prints: File[];
  aoMudarPrints: React.Dispatch<React.SetStateAction<File[]>>;
}) {
  const botoes = r.acoes.filter((a) => !a.requer);
  const pedeRP = r.pendentes.some((p) => p.campo === "rp") && r.acoes.some((a) => a.id === "informar_rp");
  return (
    <>
      {r.resultadoSync ? <ResultadoSync r={r.resultadoSync} /> : <p className="whitespace-pre-line">{r.texto}</p>}
      {r.aviso && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800">
          <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>{r.aviso}</div>
        </div>
      )}
      {r.chamados && <ListaChamadosChat chamados={r.chamados} />}
      {r.tipoResposta === "fundamentada" && <SeloFundamentada />}
      {r.procedimento && <CartaoProcedimento p={r.procedimento} />}
      {r.tipoResposta === "ausencia_conhecimento" && <p className="mt-2 text-xs text-gray-600">Não encontrei um procedimento oficial para isso.</p>}
      {r.resumo && <CartaoResumo r={r.resumo} prints={ativa ? prints.length : 0} />}
      {ativa && ACEITA_PRINT.includes(r.estado) && (
        <div className="mt-3">
          <p className="mb-1 text-sm font-medium text-gray-700">Print do erro (opcional)</p>
          <SeletorPrints id="prints-chat" arquivos={prints} aoMudar={aoMudarPrints} max={MAX_ANEXOS} desabilitado={ocupado} />
        </div>
      )}
      {r.intencao === "infraestrutura" && r.protocolo && <p className="mt-2 text-sm">Prioridade de SLA: <strong className="text-red-700">Urgente</strong>.</p>}
      {r.protocolo && r.servico && r.intencao === "sistemas" && (
        <p className="mt-2 text-sm text-gray-600">
          Sistema: <strong>{r.servico.nome}</strong>
        </p>
      )}
      {r.protocolo && (
        <>
          <Protocolo numero={r.protocolo} />
          <Acompanhar protocolo={r.protocolo} />
        </>
      )}
      {pedeRP && <PedidoRP ativo={ativa} ocupado={ocupado} aoAbrir={(rp) => aoAcao("informar_rp", { rp })} />}
      {botoes.length > 0 && (
        <div className={`mt-3 flex gap-2 ${botoes.every((b) => emLinha(b.id)) ? "flex-wrap" : "flex-col sm:flex-row"}`}>
          {botoes.map((a) => (
            <button
              key={`${a.id}-${a.rotulo}`}
              type="button"
              disabled={!ativa || ocupado}
              onClick={() =>
                a.id === "responder"
                  ? aoEnviar(a.parametros?.texto ?? a.rotulo)
                  : aoAcao(a.id, a.id === "escolher_servico" ? { servico: a.parametros?.servico } : undefined)
              }
              className={estiloBotao[a.id]}
            >
              {a.id === "solicitar_sincronizacao_car" && <RefreshCw className="size-4" aria-hidden />} {a.rotulo}
            </button>
          ))}
        </div>
      )}
      {r.fonte !== "sistema" && <Fonte fonte={r.fonte} />}
    </>
  );
}

export function Chat() {
  const [mensagens, setMensagens] = useState<Mensagem[]>([{ id: 0, autor: "bot", item: { tipo: "saudacao" } }]);
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  // Prints do chamado em preparo: ficam aqui até o usuário confirmar o resumo, e então vão para o chamado.
  const [prints, setPrints] = useState<File[]>([]);
  const proximoId = useRef(1);
  const conversaId = useRef<string | undefined>(undefined);
  const fimRef = useRef<HTMLDivElement>(null);
  const usuario = useUsuario();
  // Enquanto o perfil carrega, nenhuma sugestão (para não mostrar as do perfil errado).
  const sugestoes = usuario === undefined ? [] : usuario?.perfil === "externo" ? SUGESTOES_EXTERNAS : SUGESTOES_INTERNAS;
  const ultimaDoBot = [...mensagens].reverse().find((m) => m.autor === "bot");
  const idUltimaResposta = ultimaDoBot?.id;
  const estadoAtual = ultimaDoBot?.autor === "bot" && ultimaDoBot.item.tipo === "agente" ? ultimaDoBot.item.r.estado : null;
  const aceitaPrint = estadoAtual !== null && ACEITA_PRINT.includes(estadoAtual);

  useEffect(() => {
    fimRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [mensagens.length, ocupado]);

  const adicionar = (item: ItemBot) => setMensagens((m) => [...m, { id: proximoId.current++, autor: "bot", item }]);

  function receber(r: RespostaAgente) {
    conversaId.current = r.conversaId;
    adicionar({ tipo: "agente", r });
  }

  /** Depois da resposta: com o chamado aberto, anexa os prints escolhidos; fora do preparo, descarta. */
  async function depoisDaResposta(r: RespostaAgente, anexos: File[]) {
    receber(r);
    if (!anexos.length) return;
    if (r.protocolo && r.estado === "concluido") {
      setPrints([]);
      const falhas = await enviarPrints(r.protocolo, anexos);
      const enviados = anexos.length - falhas.length;
      if (enviados) adicionar({ tipo: "info", texto: `${enviados === 1 ? "1 print anexado" : `${enviados} prints anexados`} ao chamado #${r.protocolo}.` });
      if (falhas.length) adicionar({ tipo: "erro", texto: `Não consegui anexar: ${falhas.join(" ")} Você pode anexar na página do chamado.` });
    } else if (!MANTEM_PRINTS.includes(r.estado)) {
      setPrints([]);
    }
  }

  async function enviar(mensagem: string) {
    const limpo = mensagem.trim();
    if (!limpo || ocupado) return;
    setMensagens((m) => [...m, { id: proximoId.current++, autor: "usuario", texto: limpo }]);
    setTexto("");
    setOcupado(true);
    try {
      const { status, dados } = await postJson<RespostaAgente>("/api/chat", { mensagem: limpo, conversaId: conversaId.current });
      if (status === 200) await depoisDaResposta(dados, prints);
      else adicionar({ tipo: "erro", texto: dados.erro ?? ERRO_PADRAO });
    } catch {
      adicionar({ tipo: "erro", texto: ERRO_PADRAO });
    } finally {
      setOcupado(false);
    }
  }

  /** Executa um botão da conversa. Devolve o erro do campo (ex.: RP), ou null. */
  async function acao(id: AcaoExecutavel, valores?: ValoresAcao): Promise<string | null> {
    if (!conversaId.current || ocupado) return null;
    setOcupado(true);
    try {
      const { status, dados } = await postJson<RespostaAgente>("/api/chat/acao", { conversaId: conversaId.current, acao: id, valores });
      if (status === 200) {
        await depoisDaResposta(dados, prints);
        return null;
      }
      if (dados.campo) return dados.erro ?? ERRO_PADRAO;
      adicionar({ tipo: "erro", texto: dados.erro ?? ERRO_PADRAO });
      return null;
    } catch {
      return "Sem conexão com o servidor. Tente novamente.";
    } finally {
      setOcupado(false);
    }
  }

  function aoEnviar(e: FormEvent) {
    e.preventDefault();
    enviar(texto);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-gray-200 bg-white p-4 shadow-sm">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-lg font-bold text-gray-800">
            <Bot className="size-5 text-brand-primary" aria-hidden /> Analista de Suporte IA
          </h1>
          <p className="truncate text-xs text-gray-500">Raciocínio aprimorado e atendimento humanizado</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="relative flex size-3">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-green-400 opacity-75" />
            <span className="relative inline-flex size-3 rounded-full bg-green-500" />
          </span>
          <span className="text-sm font-medium text-gray-600">Online</span>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto bg-gray-50 p-4 sm:p-6" aria-live="polite" aria-label="Conversa">
        {mensagens.map((m) =>
          m.autor === "usuario" ? (
            <Balao key={m.id} autor="usuario">
              <p className="break-words">{m.texto}</p>
            </Balao>
          ) : (
            <Balao key={m.id} autor="bot">
              {m.item.tipo === "saudacao" ? (
                <>
                  <p>Olá! Sou o agente de suporte inteligente do STI Atende. Como posso ajudar você hoje?</p>
                  <p className="mt-2 text-sm text-gray-500">Descreva seu problema ou peça a abertura de um chamado.</p>
                </>
              ) : m.item.tipo === "erro" ? (
                <p className="text-red-700">{m.item.texto}</p>
              ) : m.item.tipo === "info" ? (
                <p className="text-sm text-gray-600">{m.item.texto}</p>
              ) : (
                <RespostaDoAgente
                  r={m.item.r}
                  ativa={m.id === idUltimaResposta}
                  ocupado={ocupado}
                  aoAcao={acao}
                  aoEnviar={enviar}
                  prints={prints}
                  aoMudarPrints={setPrints}
                />
              )}
            </Balao>
          ),
        )}

        {mensagens.length === 1 && (
          <div className="flex flex-wrap gap-2 sm:pl-13">
            {sugestoes.map((s) => (
              <button
                key={s}
                onClick={() => enviar(s)}
                className="rounded-full border border-brand-primary/30 bg-white px-3 py-1.5 text-sm text-brand-primary transition hover:bg-brand-light"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {ocupado && (
          <Balao autor="bot">
            <span className="flex gap-1" aria-label="O assistente está digitando">
              <span className="size-2 animate-bounce rounded-full bg-gray-400 [animation-delay:-0.3s]" />
              <span className="size-2 animate-bounce rounded-full bg-gray-400 [animation-delay:-0.15s]" />
              <span className="size-2 animate-bounce rounded-full bg-gray-400" />
            </span>
          </Balao>
        )}
        <div ref={fimRef} />
      </div>

      <div className="border-t border-gray-200 bg-white p-3 sm:p-4">
        <form onSubmit={aoEnviar} className="mx-auto flex max-w-4xl items-center gap-2 sm:gap-3">
          <button
            type="button"
            disabled={!aceitaPrint || ocupado}
            onClick={() => document.getElementById("prints-chat")?.click()}
            title={aceitaPrint ? "Anexar print do erro" : "O print pode ser anexado quando o assistente perguntar pela mensagem de erro"}
            aria-label="Anexar print do erro"
            className="p-2 text-brand-primary transition hover:text-brand-accent disabled:text-gray-300"
          >
            <Paperclip className="size-5" aria-hidden />
          </button>
          <label htmlFor="mensagem" className="sr-only">Descreva seu problema</label>
          <input
            id="mensagem"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            autoComplete="off"
            maxLength={1000}
            placeholder={
              estadoAtual === "aguardando_erro"
                ? "Escreva a mensagem de erro que aparece na tela..."
                : estadoAtual === "confirmando"
                  ? "Quer acrescentar algo ao resumo? Escreva aqui..."
                  : usuario?.perfil === "externo"
                    ? "Ex.: “SISFLORA não funciona”, “Erro no CAR”..."
                    : "Ex.: “Erro no CAR”, “Meu computador não liga”..."
            }
            className="min-w-0 flex-1 rounded-full border border-transparent bg-gray-100 px-4 py-3 focus:border-brand-primary focus:bg-white focus:outline-none sm:px-6"
          />
          <button
            type="submit"
            disabled={!texto.trim() || ocupado}
            aria-label="Enviar mensagem"
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-primary text-white shadow-md transition hover:bg-brand-accent disabled:opacity-50"
          >
            <Send className="size-5" aria-hidden />
          </button>
        </form>
        <p className="mt-2 text-center text-xs text-gray-400">
          A IA pode cometer erros. Em casos complexos, o chamado é roteado para GATI, CSTI ou Infra.
        </p>
      </div>
    </div>
  );
}
