// Painel local do responsável humano. Tudo é montado com textContent (nada de HTML vindo dos dados).
// A chave digitada fica só na memória desta aba (não vai para localStorage nem para a URL).
"use strict";

const estado = { credenciais: null, dados: null, atendimento: null, filtro: "todos", confirmando: null, motivos: {}, aviso: null };
const $ = (id) => document.getElementById(id);
const PREFIXO = "mcp__piloto-ia07__";
const TIPOS = ["consulta", "proposta", "decisao", "tentativa_execucao", "execucao", "bloqueio", "erro", "acesso_negado"];

function el(tag, atributos = {}, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "on") for (const [evento, fn] of Object.entries(v)) n.addEventListener(evento, fn);
    else if (k === "value") n.value = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const f of filhos.flat(Infinity)) if (f !== null && f !== undefined && f !== false) n.append(f instanceof Node ? f : String(f));
  return n;
}

/** replaceChildren/append não aceitam listas nem vazios: achata e ignora null/false. */
const filhosValidos = (filhos) => filhos.flat(Infinity).filter((f) => f !== null && f !== undefined && f !== false);
const trocar = (no, ...filhos) => no.replaceChildren(...filhosValidos(filhos));
const acrescentar = (no, ...filhos) => no.append(...filhosValidos(filhos));

const quando = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Cuiaba", dateStyle: "short", timeStyle: "medium" }) : "não informado");
const json = (v, limite = 2500) => {
  const t = typeof v === "string" ? v : JSON.stringify(v, null, 2);
  return t.length > limite ? `${t.slice(0, limite)}\n… (cortado para exibição; íntegra na gravação)` : t;
};

async function api(metodo, caminho, corpo) {
  const r = await fetch(caminho, {
    method: metodo,
    headers: {
      "X-Aprovador-Id": estado.credenciais.id,
      "X-Aprovador-Chave": estado.credenciais.chave,
      "X-Canal": "painel",
      ...(corpo ? { "Content-Type": "application/json" } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const dados = await r.json();
  if (!r.ok) {
    const erro = new Error(dados.erro?.mensagem ?? `Erro ${r.status}`);
    erro.motivos = dados.erro?.motivos ?? [];
    erro.status = r.status;
    throw erro;
  }
  return dados;
}

// ---------- Área 1: Atendimento ----------
function renderAtendimento() {
  const lista = estado.dados.atendimentos;
  const seletor = $("atendimento");
  const area = $("area-atendimento");
  trocar(seletor, ...lista.map((a, i) => el("option", { value: String(i) }, `${a.arquivo.split("/").pop().replace(".resumo.json", "")} (${quando(a.executado_em)})`)));
  trocar(area);
  if (!lista.length) {
    acrescentar(area, el("p", { class: "nota" }, "Nenhuma execução do agente gravada ainda. Rode: npm run agente -- --cenario <nome> --mensagem \"...\""));
    return;
  }
  if (estado.atendimento === null || estado.atendimento >= lista.length) estado.atendimento = lista.length - 1;
  seletor.value = String(estado.atendimento);
  const a = lista[estado.atendimento];
  const propostas = a.chamadas.filter((c) => c.ferramenta === `${PREFIXO}propor_sincronizacao` && !c.erro).map((c) => c.resultado.proposta);
  acrescentar(area, 
    el("p", { class: "nota" },
      `Sessão ${a.sessao} · servidor MCP: ${a.servidores_mcp.map((s) => `${s.name} (${s.status})`).join(", ")} · ${a.chamadas.length} chamada(s) de ferramenta · gravação: ${a.arquivo}`),
    el("div", { class: "balao usuario" }, el("span", { class: "quem" }, "Usuário (mensagem fictícia)"), a.mensagem_do_usuario),
    ...a.chamadas.map((c) =>
      el("details", { class: `chamada${c.erro ? " erro-ferramenta" : ""}` },
        el("summary", {}, `${c.ferramenta.startsWith(PREFIXO) ? "MCP · " : ""}${c.ferramenta.replace(PREFIXO, "")}${c.erro ? " (erro)" : ""}`),
        el("div", {}, "Entrada:"), el("pre", {}, json(c.entrada)),
        el("div", {}, "Resultado:"), el("pre", {}, json(c.resultado)))),
    el("div", { class: "balao agente" }, el("span", { class: "quem" }, "Agente Claude Code"), a.resposta_final),
    propostas.length ? el("p", {}, "Proposta(s) criada(s) nesta execução: ", propostas.map((p) => `${p.id} (${p.status}, executada: ${p.executada ? "sim" : "não"})`).join("; ")) : null,
  );
}

// ---------- Área 2: Aprovação ----------
function blocoDecisao(d) {
  return el("div", { class: "decisao" },
    el("strong", {}, `Decisão: ${d.decisao.toUpperCase()}`), ` por ${d.aprovador_nome} em ${quando(d.decidida_em)} (canal: ${d.canal ?? "api"})`,
    d.expira_em ? el("div", {}, `Vale para uma execução até ${quando(d.expira_em)} · ${d.utilizada ? "já utilizada" : "ainda não utilizada"}`) : null,
    d.motivo ? el("div", {}, `Motivo: ${d.motivo}`) : null);
}

async function decidir(p, decisao) {
  estado.aviso = null;
  try {
    const r = await api("POST", "/api/aprovacoes", { proposta_id: p.id, decisao, motivo: estado.motivos[p.id] ?? "" });
    estado.aviso = { ok: true, texto: `${r.aprovacao.id}: ${p.id} ${decisao} por ${r.aprovacao.aprovador_nome}. Nada foi executado; a execução ainda passa por nova conferência.` };
  } catch (e) {
    estado.aviso = { ok: false, texto: `${e.message} ${e.motivos.map((m) => m.mensagem).join(" ")}` };
  }
  estado.confirmando = null;
  await carregar();
}

function cartaoProposta(p) {
  const pendente = p.status === "aguardando_aprovacao";
  const confirmando = estado.confirmando?.id === p.id ? estado.confirmando.decisao : null;
  const motivo = el("textarea", {
    id: `motivo-${p.id}`, "aria-label": `Motivo da decisão sobre ${p.id}`, placeholder: "Motivo (obrigatório para rejeitar)",
    value: estado.motivos[p.id] ?? "", on: { input: (e) => (estado.motivos[p.id] = e.target.value) },
  });
  return el("article", { class: "proposta", "data-proposta": p.id },
    el("h3", {}, p.id, el("span", { class: `etiqueta ${p.status}` }, p.status), `executada: ${p.executada ? "sim" : "não"}`),
    el("dl", {},
      el("dt", {}, "Cadastro"), el("dd", {}, p.acao.numero),
      el("dt", {}, "Ação"), el("dd", {}, `Sincronizar (versão ${p.acao.versao_cadastro} → ${p.acao.versao_cadastro + 1})`),
      el("dt", {}, "Alterações"), el("dd", {}, p.alteracoes.map((a) => `${a.id}: ${a.descricao}`).join("; ")),
      el("dt", {}, "Justificativa"), el("dd", {}, p.justificativa),
      el("dt", {}, "Riscos"), el("dd", {}, el("ul", {}, p.riscos.map((r) => el("li", {}, r)))),
      el("dt", {}, "Regra das 24 h"), el("dd", {}, p.regra_24h?.ultima_sincronizacao_cuiaba ? `Última sincronização: ${p.regra_24h.ultima_sincronizacao_cuiaba} (${p.regra_24h.horas_desde} h antes da proposta)` : "Nunca sincronizado"),
      el("dt", {}, "Impressão digital"), el("dd", {}, el("code", {}, p.hash_acao)),
      el("dt", {}, "Criada por"), el("dd", {}, `${p.criada_por} em ${quando(p.criada_em)}`),
      p.execucao ? el("dt", {}, "Execução") : null, p.execucao ? el("dd", {}, `${p.execucao.sincronizacao_id} em ${quando(p.execucao.executada_em)}`) : null),
    p.decisao ? blocoDecisao(p.decisao) : null,
    pendente ? motivo : null,
    pendente && !confirmando
      ? el("div", { class: "acoes" },
        el("button", { type: "button", class: "aprovar", on: { click: () => ((estado.confirmando = { id: p.id, decisao: "aprovada" }), render()) } }, "Aprovar"),
        el("button", { type: "button", class: "rejeitar", on: { click: () => ((estado.confirmando = { id: p.id, decisao: "rejeitada" }), render()) } }, "Rejeitar"))
      : null,
    confirmando
      ? el("div", { class: "acoes" },
        el("strong", {}, `Confirmar ${confirmando === "aprovada" ? "APROVAÇÃO" : "REJEIÇÃO"} de ${p.id} para ${p.acao.numero}?`),
        el("button", { type: "button", class: confirmando === "aprovada" ? "aprovar" : "rejeitar", on: { click: () => decidir(p, confirmando) } }, "Confirmar"),
        el("button", { type: "button", class: "secundario", on: { click: () => ((estado.confirmando = null), render()) } }, "Voltar"))
      : null);
}

function renderAprovacao() {
  const area = $("area-aprovacao");
  const propostas = estado.dados.propostas;
  trocar(area, 
    el("p", { class: "nota" }, "O agente só cria propostas. A decisão é sua e fica registrada com seu nome, data e hora, vinculada à impressão digital da ação, válida por 15 minutos e para uma única execução."),
    estado.aviso ? el("p", { class: estado.aviso.ok ? "ok" : "falha", role: "status" }, estado.aviso.texto) : null,
    propostas.length ? propostas.map(cartaoProposta) : el("p", {}, "Nenhuma proposta ainda."),
  );
}

// ---------- Área 3: Evidências ----------
function detalheDoRegistro(r) {
  const partes = [];
  if (r.numero) partes.push(r.numero);
  if (r.proposta_id) partes.push(r.proposta_id);
  if (r.aprovacao_id) partes.push(r.aprovacao_id);
  if (r.recurso) partes.push(`recurso: ${r.recurso}`);
  if (r.resultado) partes.push(`resultado: ${r.resultado}`);
  if (r.decisao) partes.push(`decisão: ${r.decisao}`);
  if (r.sincronizacao_id) partes.push(r.sincronizacao_id);
  if (r.codigo) partes.push(r.codigo);
  if (r.motivos?.length) partes.push(`motivos: ${r.motivos.map((m) => m.codigo).join(", ")}`);
  if (r.etapa) partes.push(`etapa: ${r.etapa}`);
  return partes.join(" · ");
}

function renderEvidencias() {
  const d = estado.dados;
  const registros = d.auditoria.filter((r) => estado.filtro === "todos" || r.tipo === estado.filtro);
  const execucoes = d.auditoria.filter((r) => r.tipo === "execucao");
  const contagem = (tipo) => d.auditoria.filter((r) => r.tipo === tipo).length;
  const porStatus = (s) => d.propostas.filter((p) => p.status === s).length;
  trocar($("area-evidencias"), 
    el("div", { class: "grade" },
      el("div", {}, el("h4", {}, "Cadeia de auditoria"),
        d.cadeia_auditoria.ok ? el("p", { class: "ok" }, `Íntegra: ${d.cadeia_auditoria.total} registros encadeados`) : el("p", { class: "falha" }, `Quebrada: ${d.cadeia_auditoria.problema}`)),
      el("div", {}, el("h4", {}, "Resultado final"),
        el("p", {}, `Propostas: ${porStatus("aguardando_aprovacao")} aguardando, ${porStatus("aprovada")} aprovadas, ${porStatus("rejeitada")} rejeitadas, ${porStatus("executada")} executadas.`),
        el("p", {}, `Execuções gravadas: ${contagem("execucao")} · bloqueios: ${contagem("bloqueio")} · acessos negados: ${contagem("acesso_negado")} · erros: ${contagem("erro")}`))),
    el("h4", {}, "Estado antes e depois de cada escrita"),
    execucoes.length
      ? execucoes.map((r) => el("div", {},
        el("p", {}, el("strong", {}, `${r.sincronizacao_id} · ${r.numero}`), ` em ${quando(r.em)} · ${r.proposta_id} · aprovação ${r.aprovacao_id} (${r.aprovador_id})`),
        el("div", { class: "quadro" }, el("table", { class: "tabela" },
          el("thead", {}, el("tr", {}, el("th", {}, "Campo"), el("th", {}, "Antes"), el("th", {}, "Depois"))),
          el("tbody", {}, r.diferencas.map((x) => el("tr", {}, el("td", {}, x.campo), el("td", {}, el("pre", {}, json(x.antes, 600))), el("td", {}, el("pre", {}, json(x.depois, 600))))))))))
      : el("p", { class: "nota" }, "Nenhuma escrita executada ainda."),
    el("h4", {}, "Trilha de auditoria (chamadas, decisões, tentativas, bloqueios)"),
    el("div", { class: "filtros", role: "group", "aria-label": "Filtrar por tipo" },
      ["todos", ...TIPOS].map((t) => el("button", { type: "button", "aria-pressed": String(estado.filtro === t), on: { click: () => ((estado.filtro = t), render()) } }, t))),
    el("div", { class: "rolagem" }, el("table", { class: "tabela" },
      el("thead", {}, el("tr", {}, ["Nº", "Quando (Cuiabá)", "Tipo", "Quem", "Via", "Detalhe"].map((h) => el("th", {}, h)))),
      el("tbody", {}, registros.map((r) => el("tr", {},
        el("td", {}, String(r.seq)), el("td", {}, quando(r.em)), el("td", { class: `tipo ${r.tipo}` }, r.tipo),
        el("td", {}, r.ator ? `${r.ator.tipo}: ${r.ator.id ?? "-"}` : "-"), el("td", {}, r.via ?? "-"), el("td", {}, detalheDoRegistro(r))))))),
    el("h4", {}, "Sincronizações registradas (mais recentes)"),
    el("div", { class: "rolagem" }, el("table", { class: "tabela" },
      el("thead", {}, el("tr", {}, ["Id", "Cadastro", "Quando (Cuiabá)", "Origem", "Proposta", "Aprovação"].map((h) => el("th", {}, h)))),
      el("tbody", {}, d.sincronizacoes.map((s) => el("tr", {},
        el("td", {}, s.id), el("td", {}, s.numero), el("td", {}, quando(s.executada_em)), el("td", {}, s.origem), el("td", {}, s.proposta_id ?? "-"), el("td", {}, s.aprovacao_id ?? "-")))))),
  );
}

function render() {
  if (!estado.dados) return;
  $("quem").textContent = `${estado.dados.aprovador.nome}`;
  $("gerado").textContent = `atualizado em ${quando(estado.dados.gerado_em)} (Cuiabá)`;
  renderAtendimento();
  renderAprovacao();
  renderEvidencias();
}

async function carregar() {
  estado.dados = await api("GET", "/api/painel/resumo");
  render();
}

function sair() {
  estado.credenciais = null;
  estado.dados = null;
  $("conteudo").hidden = true;
  $("sessao").hidden = true;
  $("entrada").hidden = false;
  $("chave").value = "";
}

document.addEventListener("DOMContentLoaded", () => {
  $("form-entrada").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("erro-entrada").textContent = "";
    estado.credenciais = { id: $("aprovador").value, chave: $("chave").value.trim() };
    try {
      await carregar();
      $("entrada").hidden = true;
      $("conteudo").hidden = false;
      $("sessao").hidden = false;
    } catch (erro) {
      estado.credenciais = null;
      $("erro-entrada").textContent = erro.message;
    }
  });
  $("sair").addEventListener("click", sair);
  $("atendimento").addEventListener("change", (e) => {
    estado.atendimento = Number(e.target.value);
    renderAtendimento();
  });
  // Atualiza sozinho (sem perder o que está sendo digitado: os motivos ficam guardados no estado).
  setInterval(() => {
    if (estado.credenciais && !estado.confirmando && document.activeElement?.tagName !== "TEXTAREA") carregar().catch(() => {});
  }, 5000);
});
