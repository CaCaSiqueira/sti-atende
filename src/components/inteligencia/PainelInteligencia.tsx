"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CircleAlert, Info, RefreshCw, Search, X } from "lucide-react";
import type { Filtros } from "@/lib/analise/indicadores";
import type { RespostaConsulta } from "@/lib/analise/servico";
import { BarraSituacao, BarrasRanking, CartaoGrafico, ColunasEvolucao, ListaEquipes, TabelaDados, type ParteSituacao } from "./graficos";
import { PRESETS, formatarHoras, periodoDaColuna, periodoDoPreset, rotuloDaChave, textoPeriodo, type Preset } from "./periodo";
import { TabelaChamados, type OrdemTabela } from "./tabela";

/** O que GET /api/inteligencia/opcoes devolve. */
interface Opcoes {
  periodoPadrao: { inicio: string; fim: string };
  sistemas: Record<string, string>;
  tipos: Record<string, string>;
  setores: Record<string, string>;
  status: Record<string, string>;
  prioridades: Record<string, string>;
  origens: Record<string, string>;
  responsaveis: { id: string; nome: string }[];
  parametros: { recorrenciaMinimo: number; recorrenciaDias: number; abandonoHoras: number };
}

type Dimensao = "servicos" | "tipos" | "status" | "prioridades" | "setores" | "responsaveis" | "origens";

const VAZIO: Omit<Filtros, "inicio" | "fim"> = { servicos: [], tipos: [], status: [], prioridades: [], setores: [], responsaveis: [], origens: [], texto: "" };
const TAMANHO_PAGINA = 20;
const NAO_INFORMADO = "nao_informado";
const SEM_RESPONSAVEL = "sem_responsavel";

const campo = "rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary";

const ordenarPorNome = (r: Record<string, string>) => Object.entries(r).sort((a, b) => (a[0] === NAO_INFORMADO ? 1 : b[0] === NAO_INFORMADO ? -1 : a[1].localeCompare(b[1])));

function Cartao({ rotulo, valor, detalhe, regra, destaque }: { rotulo: string; valor: string; detalhe?: ReactNode; regra: string; destaque?: string }) {
  return (
    <div className={`rounded-xl border border-l-4 border-gray-100 bg-white p-4 shadow-sm ${destaque ?? "border-l-gray-300"}`}>
      <p className="flex items-start justify-between gap-1 text-xs font-semibold uppercase text-gray-500">
        {rotulo}
        <span title={regra} className="cursor-help text-gray-400">
          <Info className="size-3.5" aria-hidden />
          <span className="sr-only">Como é calculado: {regra}</span>
        </span>
      </p>
      <p className="mt-1 text-2xl font-bold text-gray-800">{valor}</p>
      {detalhe && <p className="mt-1 text-xs leading-snug text-gray-500">{detalhe}</p>}
    </div>
  );
}

export function PainelInteligencia() {
  const [opcoes, setOpcoes] = useState<Opcoes | null>(null);
  const [preset, setPreset] = useState<Preset>("30");
  const [filtros, setFiltros] = useState<Filtros | null>(null);
  const [texto, setTexto] = useState("");
  const [ordem, setOrdem] = useState<OrdemTabela>({ coluna: "abertoEm", direcao: "desc" });
  const [pagina, setPagina] = useState(1);
  const [dados, setDados] = useState<RespostaConsulta | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const pedido = useRef<AbortController | null>(null);

  // Opções dos filtros e período padrão (últimos 30 dias, no horário de Cuiabá).
  useEffect(() => {
    let vivo = true;
    fetch("/api/inteligencia/opcoes", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.erro);
        if (!vivo) return;
        setOpcoes(d);
        setFiltros({ ...VAZIO, ...d.periodoPadrao });
      })
      .catch((e) => vivo && setErro(e instanceof Error && e.message ? e.message : "Não foi possível carregar os filtros."));
    return () => {
      vivo = false;
    };
  }, []);

  // A busca de texto espera a pessoa parar de digitar.
  useEffect(() => {
    const t = setTimeout(() => {
      setFiltros((f) => (f && f.texto !== texto.trim() ? { ...f, texto: texto.trim() } : f));
      setPagina(1);
    }, 400);
    return () => clearTimeout(t);
  }, [texto]);

  const consultar = useCallback(async () => {
    if (!filtros) return;
    pedido.current?.abort();
    const controle = new AbortController();
    pedido.current = controle;
    setCarregando(true);
    try {
      const r = await fetch("/api/inteligencia/consulta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filtros, tabela: { ...ordem, pagina, tamanho: TAMANHO_PAGINA } }),
        signal: controle.signal,
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erro);
      setDados(d);
      setErro(null);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setErro(e instanceof Error && e.message ? e.message : "Não foi possível consultar agora.");
    } finally {
      if (pedido.current === controle) setCarregando(false);
    }
  }, [filtros, ordem, pagina]);

  useEffect(() => {
    const t = setTimeout(consultar, 150);
    return () => clearTimeout(t);
  }, [consultar]);

  if (!opcoes || !filtros) {
    return erro ? <Alerta texto={erro} /> : <p className="text-sm text-gray-500">Carregando os filtros...</p>;
  }

  const mudar = (f: Partial<Filtros>) => {
    setFiltros((atual) => (atual ? { ...atual, ...f } : atual));
    setPagina(1);
  };
  const escolher = (d: Dimensao, valor: string) => mudar({ [d]: valor ? [valor] : [] } as Partial<Filtros>);
  /** Clique num gráfico: aplica o filtro; clicar de novo no mesmo item tira o filtro. */
  const alternar = (d: Dimensao, valor: string) => {
    const atual = filtros[d] as string[];
    mudar({ [d]: atual.length === 1 && atual[0] === valor ? [] : [valor] } as Partial<Filtros>);
  };
  const aplicarPreset = (p: Preset) => {
    setPreset(p);
    if (p !== "personalizado") mudar(periodoDoPreset(p, opcoes.periodoPadrao.fim));
  };
  const limpar = () => {
    setTexto("");
    setPreset("30");
    mudar({ ...VAZIO, ...periodoDoPreset("30", opcoes.periodoPadrao.fim) });
  };

  const nomes = dados?.rotulos ?? { sistemas: opcoes.sistemas, tipos: opcoes.tipos, setores: opcoes.setores };
  const nomeResponsavel = (id: string) => (id === SEM_RESPONSAVEL ? "Sem responsável" : (opcoes.responsaveis.find((r) => r.id === id)?.nome ?? id));
  const chips: { rotulo: string; remover: () => void }[] = [
    ...filtros.servicos.map((v) => ({ rotulo: `Sistema: ${nomes.sistemas[v] ?? v}`, remover: () => mudar({ servicos: [] }) })),
    ...filtros.tipos.map((v) => ({ rotulo: `Tipo: ${nomes.tipos[v] ?? v}`, remover: () => mudar({ tipos: [] }) })),
    ...filtros.status.map((v) => ({ rotulo: `Situação: ${opcoes.status[v] ?? v}`, remover: () => mudar({ status: [] }) })),
    ...filtros.prioridades.map((v) => ({ rotulo: `Prioridade: ${opcoes.prioridades[v] ?? v}`, remover: () => mudar({ prioridades: [] }) })),
    ...filtros.setores.map((v) => ({ rotulo: `Setor: ${opcoes.setores[v] ?? v}`, remover: () => mudar({ setores: [] }) })),
    ...filtros.responsaveis.map((v) => ({ rotulo: `Analista: ${nomeResponsavel(v)}`, remover: () => mudar({ responsaveis: [] }) })),
    ...filtros.origens.map((v) => ({ rotulo: `Origem: ${opcoes.origens[v] ?? v}`, remover: () => mudar({ origens: [] }) })),
    ...(filtros.texto ? [{ rotulo: `Texto: “${filtros.texto}”`, remover: () => setTexto("") }] : []),
  ];
  const um = (lista: string[]) => (lista.length === 1 ? lista[0] : null);

  const k = dados?.cartoes;
  const g = dados?.graficos;
  const p = opcoes.parametros;

  return (
    <div className="space-y-6">
      {/* Filtros: uma linha acima de tudo o que eles afetam */}
      <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm" aria-label="Filtros">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
            Período
            <select value={preset} onChange={(e) => aplicarPreset(e.target.value as Preset)} className={campo}>
              {PRESETS.map((pr) => <option key={pr.valor} value={pr.valor}>{pr.rotulo}</option>)}
            </select>
          </label>
          {preset === "personalizado" && (
            <>
              <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
                De
                <input type="date" value={filtros.inicio} max={filtros.fim} onChange={(e) => e.target.value && mudar({ inicio: e.target.value })} className={campo} />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
                Até
                <input type="date" value={filtros.fim} min={filtros.inicio} max={opcoes.periodoPadrao.fim} onChange={(e) => e.target.value && mudar({ fim: e.target.value })} className={campo} />
              </label>
            </>
          )}
          <Seletor rotulo="Sistema" valor={um(filtros.servicos)} opcoes={ordenarPorNome(nomes.sistemas)} aoMudar={(v) => escolher("servicos", v)} />
          <Seletor rotulo="Tipo de erro" valor={um(filtros.tipos)} opcoes={Object.entries(nomes.tipos)} aoMudar={(v) => escolher("tipos", v)} />
          <Seletor rotulo="Situação" valor={um(filtros.status)} opcoes={Object.entries(opcoes.status)} aoMudar={(v) => escolher("status", v)} />
          <Seletor rotulo="Prioridade" valor={um(filtros.prioridades)} opcoes={Object.entries(opcoes.prioridades)} aoMudar={(v) => escolher("prioridades", v)} />
          <Seletor rotulo="Setor" valor={um(filtros.setores)} opcoes={Object.entries(opcoes.setores)} aoMudar={(v) => escolher("setores", v)} />
          <Seletor
            rotulo="Analista"
            valor={um(filtros.responsaveis)}
            opcoes={[...opcoes.responsaveis.map((r): [string, string] => [r.id, r.nome]), [SEM_RESPONSAVEL, "Sem responsável"]]}
            aoMudar={(v) => escolher("responsaveis", v)}
          />
          <Seletor rotulo="Origem" valor={um(filtros.origens)} opcoes={Object.entries(opcoes.origens)} aoMudar={(v) => escolher("origens", v)} />
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs font-medium text-gray-600">
            Pesquisar no título, descrição ou mensagem de erro
            <span className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" aria-hidden />
              <input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={200} placeholder="Ex.: sincronização" className={`${campo} w-full pl-9`} />
            </span>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-gray-600">{textoPeriodo(filtros.inicio, filtros.fim)}</span>
          {chips.map((c) => (
            <button key={c.rotulo} type="button" onClick={c.remover} className="inline-flex items-center gap-1 rounded-full bg-brand-light px-2.5 py-0.5 text-xs font-medium text-brand-primary hover:bg-blue-100" aria-label={`Remover filtro ${c.rotulo}`}>
              {c.rotulo} <X className="size-3" aria-hidden />
            </button>
          ))}
          {(chips.length > 0 || preset !== "30") && (
            <button type="button" onClick={limpar} className="text-xs font-medium text-brand-primary hover:underline">Limpar filtros</button>
          )}
          {carregando && (
            <span className="inline-flex items-center gap-1 text-xs text-gray-500" role="status">
              <RefreshCw className="size-3 animate-spin" aria-hidden /> Atualizando...
            </span>
          )}
        </div>
      </section>

      {erro && <Alerta texto={erro} aoTentar={consultar} />}
      {dados?.truncado && <Alerta texto="O período tem mais de 5.000 chamados: os números consideram os 5.000 mais recentes. Diminua o período para ver tudo." />}

      {!dados ? (
        <p className="text-sm text-gray-500">Calculando os indicadores...</p>
      ) : (
        // Ao atualizar, a tela anterior fica visível (mais clara) até chegar a nova: sem piscar.
        <div className={`space-y-6 transition-opacity ${carregando ? "opacity-60" : ""}`}>
          {k!.total === 0 && (
            <div className="rounded-xl border border-gray-200 bg-white p-6 text-center text-sm text-gray-600">
              Nenhum chamado com esses filtros. <button type="button" onClick={limpar} className="font-semibold text-brand-primary hover:underline">Limpar filtros</button>
            </div>
          )}

          <section aria-label="Indicadores" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Cartao rotulo="Total de chamados" valor={String(k!.total)} regra="Chamados abertos no período (data de abertura, horário de Cuiabá), com os filtros aplicados." destaque="border-l-blue-500" />
            <Cartao rotulo="Abertos" valor={String(k!.abertos)} detalhe="Ninguém assumiu ainda" regra="Status “aberto”." destaque="border-l-sky-500" />
            <Cartao
              rotulo="Em andamento"
              valor={String(k!.emAndamento.total)}
              detalhe={`${k!.emAndamento.emAnalise} em análise · ${k!.emAndamento.aguardandoTerceiros} aguardando terceiros`}
              regra="Status “em análise” mais “aguardando terceiros”."
              destaque="border-l-orange-500"
            />
            <Cartao rotulo="Resolvidos" valor={String(k!.resolvidos)} detalhe={k!.reabertos ? `${k!.reabertos} reaberto(s) no período` : "Nenhum reaberto"} regra="Status “resolvido”. Reaberto = saiu de resolvido no histórico; conta uma vez." destaque="border-l-green-500" />
            <Cartao
              rotulo="Tempo médio de resolução"
              valor={formatarHoras(k!.tempoMedioResolucaoHoras)}
              detalhe={k!.resolvidos ? `Média de ${k!.resolvidos} resolvido(s)` : "Sem resolvidos no período"}
              regra="Da abertura à última resolução, em horas corridas, só dos resolvidos."
              destaque="border-l-violet-500"
            />
            <Cartao
              rotulo="SLA cumprido"
              valor={k!.sla.percentual === null ? "—" : `${k!.sla.percentual.toLocaleString("pt-BR")}%`}
              detalhe={`${k!.sla.cumpridos} no prazo · ${k!.sla.violados} fora · ${k!.sla.emPrazo} ainda no prazo`}
              regra="Cumprido = resolvido dentro do prazo da prioridade (4h, 8h, 24h, 72h). Violado = resolvido fora ou aberto e já fora do prazo. % = cumpridos ÷ (cumpridos + violados)."
              destaque="border-l-red-500"
            />
            <Cartao
              rotulo="Erros recorrentes"
              valor={String(k!.recorrentes)}
              detalhe={`Mesmo sistema e tipo, ${p.recorrenciaMinimo}+ chamados em ${p.recorrenciaDias} dias`}
              regra={`Grupos de mesmo sistema e mesmo tipo de erro com ${p.recorrenciaMinimo} ou mais chamados dentro de ${p.recorrenciaDias} dias. Sem sistema ou tipo não forma grupo.`}
              destaque="border-l-amber-500"
            />
            <Cartao
              rotulo="Resolvidos pela IA sem chamado"
              valor={String(k!.agente.resolvidosSemChamado)}
              detalhe={`de ${k!.agente.atendimentos} atendimento(s) do agente · ${k!.agente.orientacoes} orientação(ões) ao cidadão`}
              regra="Atendimentos em que o usuário tocou em “Resolveu” num procedimento oficial. Orientações ao cidadão contam à parte. Valem só período, sistema e tipo de erro."
              destaque="border-l-teal-500"
            />
          </section>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <CartaoGrafico
              titulo="Chamados por sistema"
              descricao="Do maior para o menor. Clique numa barra para filtrar."
              dados={<TabelaDados colunas={["Sistema", "Chamados"]} linhas={g!.porSistema.map((i) => [nomes.sistemas[i.chave] ?? i.chave, i.total])} />}
            >
              <BarrasRanking itens={g!.porSistema.map((i) => ({ ...i, rotulo: nomes.sistemas[i.chave] ?? i.chave }))} ativo={um(filtros.servicos)} aoClicar={(c) => alternar("servicos", c)} />
            </CartaoGrafico>
            <CartaoGrafico
              titulo="Erros mais frequentes"
              descricao="Por tipo de erro. As categorias técnicas da STI entram na Sprint 19."
              dados={<TabelaDados colunas={["Tipo de erro", "Chamados"]} linhas={g!.porTipo.map((i) => [nomes.tipos[i.chave] ?? i.chave, i.total])} />}
            >
              <BarrasRanking itens={g!.porTipo.map((i) => ({ ...i, rotulo: nomes.tipos[i.chave] ?? i.chave }))} ativo={um(filtros.tipos)} aoClicar={(c) => alternar("tipos", c)} />
            </CartaoGrafico>
            <CartaoGrafico
              titulo="Evolução no período"
              descricao={`Chamados abertos por ${g!.evolucao.granularidade === "dia" ? "dia" : g!.evolucao.granularidade === "semana" ? "semana (a partir de segunda)" : "mês"}.`}
              dados={<TabelaDados colunas={["Período", "Chamados", "Resolvidos"]} linhas={g!.evolucao.pontos.map((pt) => [rotuloDaChave(pt.chave, g!.evolucao.granularidade), pt.total, pt.resolvidos])} />}
            >
              <ColunasEvolucao
                pontos={g!.evolucao.pontos}
                granularidade={g!.evolucao.granularidade}
                aoClicar={(chave) => {
                  setPreset("personalizado");
                  mudar(periodoDaColuna(chave, g!.evolucao.granularidade, filtros));
                }}
              />
            </CartaoGrafico>
            <CartaoGrafico
              titulo="Situação dos chamados"
              descricao="Clique numa situação para filtrar."
              dados={<TabelaDados colunas={["Situação", "Chamados"]} linhas={Object.entries(g!.porSituacao).map(([s, n]) => [opcoes.status[s] ?? s, n])} />}
            >
              <BarraSituacao
                partes={(Object.keys(g!.porSituacao) as ParteSituacao["chave"][]).map((s) => ({ chave: s, rotulo: opcoes.status[s] ?? s, total: g!.porSituacao[s] }))}
                ativo={um(filtros.status)}
                aoClicar={(c) => alternar("status", c)}
              />
            </CartaoGrafico>
            <CartaoGrafico
              titulo="Desempenho por setor"
              descricao="Volume, tempo médio de resolução e SLA de cada setor responsável."
              dados={
                <TabelaDados
                  colunas={["Setor", "Chamados", "Resolvidos", "Tempo médio", "SLA"]}
                  linhas={g!.porEquipe.map((e) => [opcoes.setores[e.setor] ?? e.setor, e.total, e.resolvidos, formatarHoras(e.tempoMedioResolucaoHoras), e.slaPercentual === null ? "—" : `${e.slaPercentual}%`])}
                />
              }
            >
              <ListaEquipes linhas={g!.porEquipe.map((e) => ({ ...e, chave: e.setor, rotulo: opcoes.setores[e.setor] ?? e.setor }))} ativo={um(filtros.setores)} aoClicar={(c) => alternar("setores", c)} />
            </CartaoGrafico>
            <CartaoGrafico
              titulo="Problemas recorrentes"
              descricao={`Mesmo sistema e tipo de erro com ${p.recorrenciaMinimo} ou mais chamados em ${p.recorrenciaDias} dias. Clique para ver os chamados.`}
              dados={<TabelaDados colunas={["Sistema", "Tipo", "Chamados", "Maior janela"]} linhas={g!.recorrencias.map((r) => [nomes.sistemas[r.servicoId] ?? r.servicoId, nomes.tipos[r.tipoProblema] ?? r.tipoProblema, r.total, r.maiorJanela])} />}
            >
              {g!.recorrencias.length === 0 ? (
                <p className="py-6 text-center text-sm text-gray-500">Nenhum problema recorrente com a regra atual.</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {g!.recorrencias.map((r) => (
                    <li key={`${r.servicoId}|${r.tipoProblema}`}>
                      <button type="button" onClick={() => mudar({ servicos: [r.servicoId], tipos: [r.tipoProblema] })} className="flex w-full items-center justify-between gap-2 rounded px-1.5 py-2 text-left text-sm hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
                        <span>
                          <span className="font-medium text-gray-800">{nomes.sistemas[r.servicoId] ?? r.servicoId}</span>
                          <span className="text-gray-500"> · {nomes.tipos[r.tipoProblema] ?? r.tipoProblema}</span>
                        </span>
                        <span className="whitespace-nowrap font-semibold tabular-nums text-gray-800">{r.total} chamados</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CartaoGrafico>
          </div>

          {k!.total > 0 && (
            <TabelaChamados
              linhas={dados.tabela.linhas}
              total={dados.tabela.total}
              pagina={dados.tabela.pagina}
              paginas={dados.tabela.paginas}
              ordem={ordem}
              nomes={nomes}
              aoOrdenar={(o) => {
                setOrdem(o);
                setPagina(1);
              }}
              aoPaginar={setPagina}
            />
          )}

          <details className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm">
            <summary className="cursor-pointer font-semibold text-gray-800">Como os números são calculados (regras versão {dados.versaoRegras})</summary>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-gray-600">
              <li>Período pela data de abertura, no horário de Cuiabá; início e fim incluídos. Os filtros valem para cartões, gráficos e tabela ao mesmo tempo.</li>
              <li>Chamado sem sistema ou sem tipo de erro aparece como “Não informado”: nunca é descartado.</li>
              <li>Tempo de resolução e SLA em horas corridas. Prazos: urgente 4h, alta 8h, média 24h, baixa 72h.</li>
              <li>Reaberto conta uma vez. Cancelar no chat acontece antes de existir chamado: não entra aqui.</li>
              <li>
                Atendimentos do agente são contados à parte dos chamados: o que virou chamado aponta para ele, sem contar duas vezes. Parado há mais de {p.abandonoHoras}h sem
                desfecho = abandonado.
              </li>
              <li>Os números foram conferidos com consultas diretas ao banco (testes de referência). Detalhes no README do projeto.</li>
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

function Seletor({ rotulo, valor, opcoes, aoMudar }: { rotulo: string; valor: string | null; opcoes: [string, string][]; aoMudar: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-gray-600">
      {rotulo}
      <select value={valor ?? ""} onChange={(e) => aoMudar(e.target.value)} className={`${campo} max-w-48`}>
        <option value="">Todos</option>
        {opcoes.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
      </select>
    </label>
  );
}

function Alerta({ texto, aoTentar }: { texto: string; aoTentar?: () => void }) {
  return (
    <p role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      <CircleAlert className="size-4 shrink-0" aria-hidden /> {texto}
      {aoTentar && (
        <button type="button" onClick={aoTentar} className="font-semibold underline">
          Tentar de novo
        </button>
      )}
    </p>
  );
}
