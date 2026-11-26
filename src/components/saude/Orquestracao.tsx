"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowDown,
  BookOpen,
  BookOpenCheck,
  Bot,
  ClipboardCheck,
  CircleCheck,
  CircleMinus,
  CircleX,
  Info,
  MessageCircleQuestion,
  Network,
  Play,
  RefreshCw,
  Route,
  ShieldCheck,
  Ticket,
  User,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import type { AgenteAoVivo, EstadoAgente } from "@/lib/agentes";
import type { AtividadeChat } from "@/lib/chamados";
import type { IdAgente } from "@/lib/orquestracao";
import type { Perfil } from "@/lib/perfil";
import { SETORES } from "@/lib/setores";
import type { EstadoPasso, PassoOrquestracao } from "@/app/api/orquestracao/simular/route";
import type { Setor } from "@/types/chamado";

const ICONE_AGENTE: Record<IdAgente, LucideIcon> = {
  ia: Bot,
  regras: Workflow,
  catalogo: BookOpen,
  conhecimento: BookOpenCheck,
  roteador: Route,
  chamados: Ticket,
  car: RefreshCw,
  protecoes: ShieldCheck,
};

const ESTILO_AGENTE: Record<EstadoAgente, { rotulo: string; classe: string }> = {
  ativo: { rotulo: "Ativo", classe: "bg-green-100 text-green-800" },
  reserva: { rotulo: "De reserva", classe: "bg-sky-100 text-sky-800" },
  simulacao: { rotulo: "Simulação", classe: "bg-amber-100 text-amber-800" },
  falha: { rotulo: "Falha", classe: "bg-red-100 text-red-800" },
  nao_configurado: { rotulo: "Sem chave", classe: "bg-gray-100 text-gray-700" },
  vazio: { rotulo: "Sem conteúdo", classe: "bg-gray-100 text-gray-700" },
};

const ESTILO_PASSO: Record<EstadoPasso, { icone: LucideIcon; cor: string; rotulo: string }> = {
  ok: { icone: CircleCheck, cor: "text-green-600", rotulo: "OK" },
  usado: { icone: CircleCheck, cor: "text-blue-600", rotulo: "Usado" },
  reserva: { icone: CircleMinus, cor: "text-gray-400", rotulo: "De reserva" },
  falhou: { icone: CircleX, cor: "text-red-600", rotulo: "Falhou" },
  sem_chave: { icone: CircleMinus, cor: "text-gray-400", rotulo: "Sem chave" },
};

const PERFIS_TESTE: { valor: Perfil; rotulo: string }[] = [
  { valor: "externo", rotulo: "Usuário externo" },
  { valor: "servidor", rotulo: "Usuário interno" },
  { valor: "sti", rotulo: "Equipe da STI" },
];

const EXEMPLOS: { mensagem: string; perfil: Perfil }[] = [
  { mensagem: "O sistema da fazenda está dando erro", perfil: "externo" },
  { mensagem: "Não consigo entrar no SIGA", perfil: "externo" },
  { mensagem: "SISFLORA não funciona", perfil: "externo" },
  { mensagem: "Meu computador não liga", perfil: "servidor" },
  { mensagem: "Meu computador não liga", perfil: "externo" },
  { mensagem: "Erro no CAR", perfil: "externo" },
  { mensagem: "Sem internet no setor", perfil: "servidor" },
];

interface Resultado {
  passos: PassoOrquestracao[];
  fonte: "ia" | "regras";
  acao: "pop_car" | "orientar_externo" | "esclarecer_servico" | "pedir_rp" | "abrir_chamado";
  setor: Setor;
  resposta: string | null;
  ms: number;
  mensagem: string;
  perfil: Perfil;
}

type IdNo =
  | "usuario"
  | "ia"
  | "regras"
  | "catalogo"
  | "roteador"
  | "pop_car"
  | "orientar_externo"
  | "esclarecer_servico"
  | "pedir_rp"
  | "abrir_chamado"
  | "procedimento"
  | "resumo";

/** Caixa do diagrama. `destaque`: faz parte do caminho do último teste; `falhou`: a IA falhou e as regras assumiram. */
function No({ icone: Icone, titulo, texto, destaque, falhou, apagado }: { icone: LucideIcon; titulo: string; texto: string; destaque: boolean; falhou?: boolean; apagado: boolean }) {
  const estilo = falhou
    ? "border-red-300 bg-red-50"
    : destaque
      ? "border-brand-primary bg-brand-light ring-2 ring-brand-primary/30"
      : apagado
        ? "border-gray-200 bg-gray-50 opacity-50"
        : "border-gray-200 bg-white";
  return (
    <div className={`rounded-lg border p-3 transition ${estilo}`} aria-current={destaque ? "step" : undefined}>
      <p className="flex items-center gap-2 text-sm font-semibold text-gray-800">
        <Icone className="size-4 shrink-0 text-brand-primary" aria-hidden /> {titulo}
      </p>
      <p className="mt-1 text-xs text-gray-600">{texto}</p>
    </div>
  );
}

const Seta = ({ texto }: { texto?: string }) => (
  <div className="flex items-center justify-center gap-2 py-1 text-xs text-gray-400" aria-hidden>
    <ArrowDown className="size-4" /> {texto}
  </div>
);

function Diagrama({ resultado }: { resultado: Resultado | null }) {
  const caminho = new Set<IdNo>();
  if (resultado) {
    caminho.add("usuario").add("catalogo").add("roteador").add(resultado.acao);
    if (resultado.acao === "abrir_chamado" || resultado.acao === "pedir_rp") caminho.add("procedimento").add("resumo");
    caminho.add(resultado.fonte === "ia" ? "ia" : "regras");
  }
  const iaFalhou = resultado?.passos.find((p) => p.etapa === "ia")?.estado === "falhou";
  const props = (id: IdNo) => ({ destaque: caminho.has(id), apagado: resultado !== null && !caminho.has(id) });
  return (
    <ol className="space-y-0" aria-label="Fluxo da orquestração">
      <li>
        <No icone={User} titulo="Mensagem do usuário" texto="Pelo Assistente IA. O perfil (externo, interno, STI) muda a ação final." {...props("usuario")} />
      </li>
      <li>
        <Seta />
        <div className="grid grid-cols-2 gap-2">
          <No icone={Bot} titulo="Assistente IA" texto="A IA (pelo AI Gateway) interpreta a mensagem (até 8 s), se a política permitir." {...props("ia")} falhou={iaFalhou} />
          <No icone={Workflow} titulo="Regras locais" texto="Reserva: assumem se a IA falhar, demorar ou estiver sem chave." {...props("regras")} />
        </div>
      </li>
      <li>
        <Seta />
        <No icone={BookOpen} titulo="Catálogo de serviços" texto="Reconhece o sistema pelos sinônimos e expressões da STI, mesmo com erro de digitação." {...props("catalogo")} />
      </li>
      <li>
        <Seta />
        <No icone={Route} titulo="Roteador de SLA" texto="O código decide setor e prioridade pelo catálogo (prazos do SLA), nunca a IA." {...props("roteador")} />
      </li>
      <li>
        <Seta />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <No icone={RefreshCw} titulo="POP do CAR" texto="Pedido de sincronização (simulação) ou analista da CSTI." {...props("pop_car")} />
          <No icone={Info} titulo="Orientar, sem chamado" texto="Equipamento ou internet do cidadão: não é atendido pela SEMA." {...props("orientar_externo")} />
          <No icone={MessageCircleQuestion} titulo="Perguntar o sistema" texto="Sistema não dito (ou sem o módulo): pergunta com as opções do catálogo." {...props("esclarecer_servico")} />
          <No icone={Ticket} titulo="Pedir RP → GATI" texto="Hardware de usuário interno ou STI: só abre com o RP." {...props("pedir_rp")} />
          <No icone={Network} titulo="Preparar chamado" texto="Sistemas: pergunta a mensagem de erro. CSTI, GATI, Infraestrutura ou Triagem N1." {...props("abrir_chamado")} />
        </div>
      </li>
      <li>
        <Seta texto="antes de abrir" />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <No icone={BookOpenCheck} titulo="Procedimento oficial" texto="Se a STI cadastrou um para o problema: “Resolveu?” (nunca inventa passos)." {...props("procedimento")} />
          <No icone={ClipboardCheck} titulo="Resumo para confirmar" texto="“Entendi assim”, sistema, erro, setor e prazo. Só abre com o OK do usuário." {...props("resumo")} />
        </div>
      </li>
    </ol>
  );
}

function Cartao({ titulo, children, acao }: { titulo: string; children: ReactNode; acao?: ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold text-gray-800">{titulo}</h3>
        {acao}
      </div>
      {children}
    </div>
  );
}

export function Orquestracao() {
  const [agentes, setAgentes] = useState<AgenteAoVivo[] | null>(null);
  const [atividade, setAtividade] = useState<AtividadeChat | null>(null);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState("");
  const [perfil, setPerfil] = useState<Perfil>("externo");
  const [testando, setTestando] = useState(false);
  const [erroTeste, setErroTeste] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const carregar = useCallback(async () => {
    try {
      const res = await fetch("/api/orquestracao", { cache: "no-store" });
      const dados = await res.json();
      if (!res.ok) throw new Error(dados.erro);
      setAgentes(dados.agentes);
      setAtividade(dados.atividade);
      setErroCarga(null);
    } catch (e) {
      setErroCarga(e instanceof Error && e.message ? e.message : "Não foi possível consultar os agentes.");
    }
  }, []);

  useEffect(() => {
    const primeira = setTimeout(carregar, 0);
    return () => clearTimeout(primeira);
  }, [carregar]);

  async function testar(e?: FormEvent, exemplo?: { mensagem: string; perfil: Perfil }) {
    e?.preventDefault();
    const m = (exemplo?.mensagem ?? mensagem).trim();
    const p = exemplo?.perfil ?? perfil;
    if (!m) {
      setErroTeste("Escreva uma mensagem para testar.");
      return;
    }
    if (exemplo) {
      setMensagem(m);
      setPerfil(p);
    }
    setErroTeste(null);
    setTestando(true);
    try {
      const res = await fetch("/api/orquestracao/simular", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mensagem: m, perfil: p }) });
      const dados = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErroTeste(dados.erro ?? "Não foi possível testar agora.");
        return;
      }
      setResultado({ ...dados, mensagem: m, perfil: p });
      carregar(); // o estado da IA muda depois de cada teste
    } catch {
      setErroTeste("Sem conexão com o servidor.");
    } finally {
      setTestando(false);
    }
  }

  return (
    <section className="mt-8 space-y-6" aria-labelledby="titulo-orquestracao">
      <div>
        <h2 id="titulo-orquestracao" className="text-xl font-bold text-gray-800 sm:text-2xl">Agentes e orquestração</h2>
        <p className="mt-1 text-sm text-gray-500">Como uma mensagem do Assistente IA vira atendimento: quem participa, em que ordem, e o estado de cada um agora.</p>
      </div>

      <Cartao
        titulo="Agentes disponíveis"
        acao={
          <button type="button" onClick={carregar} className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
            <RefreshCw className="size-4" aria-hidden /> Atualizar
          </button>
        }
      >
        {erroCarga && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erroCarga}</p>}
        {!agentes && !erroCarga && <p className="text-sm text-gray-500">Consultando os agentes...</p>}
        {agentes && (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {agentes.map((a) => {
              const Icone = ICONE_AGENTE[a.id];
              const estilo = ESTILO_AGENTE[a.estado];
              return (
                <li key={a.id} className="rounded-lg border border-gray-200 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="flex items-center gap-2 font-semibold text-gray-800">
                      <Icone className="size-5 shrink-0 text-brand-primary" aria-hidden /> {a.nome}
                    </p>
                    <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${estilo.classe}`}>{estilo.rotulo}</span>
                  </div>
                  <p className="mt-1 text-sm text-gray-600">{a.papel}</p>
                  <p className="mt-2 text-xs text-gray-500">{a.detalhe}</p>
                </li>
              );
            })}
          </ul>
        )}
      </Cartao>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Cartao titulo="Orquestração">
          <Diagrama resultado={resultado} />
          <p className="mt-3 text-xs text-gray-500">
            {resultado ? "Destacado: o caminho do último teste." : "Faça um teste ao lado para ver o caminho de uma mensagem destacado aqui."}
          </p>
        </Cartao>

        <Cartao titulo="Testar a orquestração">
          <form onSubmit={testar} className="space-y-3">
            <div>
              <label htmlFor="msg-teste" className="mb-1 block text-sm font-medium text-gray-700">Mensagem</label>
              <input
                id="msg-teste"
                value={mensagem}
                onChange={(e) => setMensagem(e.target.value)}
                maxLength={1000}
                placeholder="Ex.: Não consigo entrar no SIGA"
                className="w-full rounded-lg border border-gray-300 p-2 focus:outline-none focus:ring-2 focus:ring-brand-primary"
              />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label htmlFor="perfil-teste" className="mb-1 block text-sm font-medium text-gray-700">Simular como</label>
                <select id="perfil-teste" value={perfil} onChange={(e) => setPerfil(e.target.value as Perfil)} className="w-full rounded-lg border border-gray-300 bg-white p-2 focus:outline-none focus:ring-2 focus:ring-brand-primary">
                  {PERFIS_TESTE.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
                </select>
              </div>
              <button type="submit" disabled={testando} className="flex items-center justify-center gap-2 rounded-lg bg-brand-primary px-5 py-2 font-medium text-white transition hover:bg-brand-accent disabled:opacity-60">
                <Play className="size-4" aria-hidden /> {testando ? "Testando..." : "Testar"}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {EXEMPLOS.map((ex) => (
                <button
                  key={`${ex.mensagem}-${ex.perfil}`}
                  type="button"
                  disabled={testando}
                  onClick={() => testar(undefined, ex)}
                  className="rounded-full border border-brand-primary/30 bg-white px-3 py-1 text-xs text-brand-primary transition hover:bg-brand-light disabled:opacity-60"
                >
                  {ex.mensagem} <span className="text-gray-500">({PERFIS_TESTE.find((p) => p.valor === ex.perfil)?.rotulo.toLowerCase()})</span>
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500">O teste usa a IA de verdade e passa pelo mesmo caminho do chat, mas <strong>não cria chamado</strong>.</p>
            {erroTeste && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{erroTeste}</p>}
          </form>

          {resultado && (
            <div className="mt-4 border-t border-gray-200 pt-4" aria-live="polite">
              <p className="mb-3 text-sm text-gray-600">
                “{resultado.mensagem}” como {PERFIS_TESTE.find((p) => p.valor === resultado.perfil)?.rotulo.toLowerCase()} · {resultado.ms} ms
              </p>
              <ol className="space-y-2">
                {resultado.passos.map((p, i) => {
                  const e = ESTILO_PASSO[p.estado];
                  return (
                    <li key={p.etapa} className="flex gap-2 text-sm">
                      <e.icone className={`mt-0.5 size-4 shrink-0 ${e.cor}`} aria-hidden />
                      <span>
                        <strong>{i + 1}. {p.titulo}</strong> <span className={`text-xs ${e.cor}`}>({e.rotulo}{p.ms !== undefined ? `, ${p.ms} ms` : ""})</span>
                        <span className="block text-gray-600">{p.detalhe}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
              <div className="mt-3 rounded-lg bg-gray-50 p-3 text-sm">
                <p className="font-semibold text-gray-700">O usuário veria</p>
                <p className="mt-1 text-gray-700">{resultado.resposta ? `“${resultado.resposta}”` : "O texto padrão das regras para esse caso."}</p>
              </div>
            </div>
          )}
        </Cartao>
      </div>

      <Cartao titulo="Atividade recente do chat">
        {!atividade ? (
          <p className="text-sm text-gray-500">{erroCarga ? "Indisponível." : "Consultando..."}</p>
        ) : atividade.total === 0 ? (
          <p className="text-sm text-gray-600">Nenhum chamado aberto pelo chat nos últimos {atividade.dias} dias.</p>
        ) : (
          <div className="space-y-3 text-sm text-gray-700">
            <p>
              <strong className="text-2xl text-gray-800">{atividade.total}</strong> chamado(s) aberto(s) pelo chat nos últimos {atividade.dias} dias.
            </p>
            <p>
              Interpretados pela <strong>IA</strong>: {atividade.porFonte.ia} · pelas <strong>regras locais</strong>: {atividade.porFonte.regras}
            </p>
            <ul className="flex flex-wrap gap-2">
              {(Object.entries(atividade.porSetor) as [Setor, number][]).map(([setor, n]) => (
                <li key={setor} className={`rounded px-2 py-1 text-xs font-semibold ${SETORES[setor].badge}`}>
                  {SETORES[setor].sigla}: {n}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Cartao>
    </section>
  );
}
