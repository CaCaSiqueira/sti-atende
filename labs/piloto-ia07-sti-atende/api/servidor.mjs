// API REST do laboratório (dados fictícios, só em 127.0.0.1). Node puro, sem framework.
// Leitura: GET /health, /api/car/:numero, /api/car/:numero/sincronizacao, /api/car/:numero/historico, /api/propostas/:id
// Escrita: POST /api/propostas (agente), POST /api/aprovacoes (SÓ aprovador humano), POST /api/sincronizacoes (agente,
//          e só com aprovação humana válida, conferida de novo aqui, no momento da escrita).
// Contrato completo: docs/CONTRATO_API.md
import http from "node:http";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Armazenamento } from "./armazenamento.mjs";
import { Auditoria, verificarCadeia } from "./auditoria.mjs";
import { DIR_ESTADO, DIR_EVIDENCIAS, DIR_PAINEL, HOST, PORTA } from "./caminhos.mjs";
import { compararSeguro, conferirChave, hashToken, semSegredos } from "./credenciais.mjs";
import * as R from "./regras.mjs";

export const VERSAO = "1.0.0";
const LIMITE_CORPO = 16 * 1024;
const id4 = (prefixo, lista) => `${prefixo}-${String(lista.length + 1).padStart(4, "0")}`;

class ErroHttp extends Error {
  constructor(status, codigo, mensagem, extra = {}) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
    this.extra = extra;
    this.auditado = false;
  }
}

/** Erros do próprio pedido (formato, rota, endereço): vão para a auditoria como "erro". */
const ERROS_DE_PEDIDO = ["CORPO_INVALIDO", "CORPO_GRANDE_DEMAIS", "HOST_RECUSADO", "ROTA_INEXISTENTE", "METODO_NAO_PERMITIDO"];
const STATUS_DO_MOTIVO ={ PROPOSTA_INEXISTENTE: 404, APROVADOR_NAO_AUTORIZADO: 403, APROVADOR_E_AUTOR: 403, DECISAO_JA_REGISTRADA: 409 };

function lerCorpo(req) {
  return new Promise((resolver, rejeitar) => {
    let tamanho = 0;
    const partes = [];
    req.on("data", (p) => {
      tamanho += p.length;
      if (tamanho > LIMITE_CORPO) {
        rejeitar(new ErroHttp(413, "CORPO_GRANDE_DEMAIS", "O corpo do pedido passa de 16 KB."));
        req.destroy();
      } else partes.push(p);
    });
    req.on("end", () => {
      const texto = Buffer.concat(partes).toString("utf8");
      if (!texto) return resolver({});
      try {
        const corpo = JSON.parse(texto);
        if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) throw new Error("não é um objeto");
        resolver(corpo);
      } catch {
        rejeitar(new ErroHttp(400, "CORPO_INVALIDO", "O corpo do pedido deve ser um objeto JSON válido."));
      }
    });
    req.on("error", rejeitar);
  });
}

export function criarApp({ dirEstado = DIR_ESTADO, dirEvidencias = DIR_EVIDENCIAS, agora = () => new Date() } = {}) {
  const banco = new Armazenamento(dirEstado);
  const auditoria = new Auditoria(join(dirEstado, "auditoria.jsonl"), agora);

  // ---------- Quem está chamando ----------
  function agenteDe(req) {
    const m = /^Bearer\s+(\S+)$/.exec(req.headers.authorization ?? "");
    if (!m) return null;
    const hash = hashToken(m[1]);
    return banco.ler("clientes").find((c) => compararSeguro(c.token_hash, hash)) ?? null;
  }

  function aprovadorDe(req) {
    const id = req.headers["x-aprovador-id"];
    const chave = req.headers["x-aprovador-chave"];
    if (!id && !chave) return null;
    const a = banco.ler("aprovadores").find((x) => x.id === id);
    if (!a || !conferirChave(String(chave ?? ""), a.chave_hash)) return { invalido: true, id: String(id ?? "").slice(0, 40) };
    return a;
  }

  function exigirAgente(ctx, escopo) {
    const agente = agenteDe(ctx.req);
    if (!agente) throw new ErroHttp(401, "TOKEN_AUSENTE_OU_INVALIDO", "Esta rota exige o token do agente.");
    if (!agente.escopos.includes(escopo)) throw new ErroHttp(403, "ESCOPO_INSUFICIENTE", `O cliente não tem o escopo "${escopo}".`);
    ctx.ator = { tipo: "agente", id: agente.id };
    return agente;
  }

  function exigirAprovador(ctx) {
    if (agenteDe(ctx.req)) {
      ctx.ator = { tipo: "agente", id: "agente-claude-code" };
      throw new ErroHttp(403, "AGENTE_NAO_APROVA", "O agente não pode aprovar nem ver o painel de aprovação. Só um responsável humano, com a própria chave.");
    }
    const a = aprovadorDe(ctx.req);
    if (!a) throw new ErroHttp(401, "CREDENCIAL_AUSENTE", "Informe o aprovador (X-Aprovador-Id) e a chave dele (X-Aprovador-Chave).");
    if (a.invalido) {
      ctx.ator = { tipo: "aprovador", id: a.id || "desconhecido" };
      throw new ErroHttp(401, "CREDENCIAL_INVALIDA", "Aprovador ou chave inválidos.");
    }
    ctx.ator = { tipo: "aprovador", id: a.id };
    return a;
  }

  // ---------- Leitura ----------
  function cadastroDe(ctx, numero) {
    if (!R.numeroValido(numero)) {
      auditoria.registrar("consulta", { ...base(ctx), numero: String(numero).slice(0, 40), resultado: "invalido" });
      throw new ErroHttp(400, "NUMERO_INVALIDO", R.motivo("NUMERO_INVALIDO").mensagem);
    }
    const cadastro = banco.ler("cadastros").find((c) => c.numero === numero);
    if (!cadastro) {
      auditoria.registrar("consulta", { ...base(ctx), numero, resultado: "nao_encontrado" });
      throw new ErroHttp(404, "CADASTRO_INEXISTENTE", R.motivo("CADASTRO_INEXISTENTE").mensagem, { numero });
    }
    return cadastro;
  }

  const base = (ctx) => ({ requisicao: ctx.id, rota: `${ctx.req.method} ${ctx.caminho}`, ator: ctx.ator, via: ctx.via });

  function consultarCar(ctx, [numero]) {
    exigirAgente(ctx, "leitura");
    const c = cadastroDe(ctx, numero);
    const avaliacao = R.avaliarSincronizacao(c, agora());
    auditoria.registrar("consulta", { ...base(ctx), recurso: "cadastro", numero, resultado: "ok" });
    return [200, {
      numero: c.numero, imovel: c.imovel, titular: c.titular, municipio: c.municipio, area_ha: c.area_ha, situacao: c.situacao,
      versao: c.versao, situacao_sincronizacao: c.situacao_sincronizacao, alteracoes_pendentes: c.alteracoes_pendentes,
      ultima_sincronizacao_em: c.ultima_sincronizacao_em, pode_sincronizar_agora: avaliacao.permitida,
      impedimentos: avaliacao.motivos, janela: avaliacao.janela, dados_ficticios: true,
    }];
  }

  function consultarSincronizacao(ctx, [numero]) {
    exigirAgente(ctx, "leitura");
    const c = cadastroDe(ctx, numero);
    const ultima = banco.ler("sincronizacoes").filter((s) => s.numero === numero).at(-1) ?? null;
    auditoria.registrar("consulta", { ...base(ctx), recurso: "ultima_sincronizacao", numero, resultado: "ok" });
    return [200, { numero, ...R.situacaoDaJanela(c.ultima_sincronizacao_em, agora()), ultima_sincronizacao: ultima, alteracoes_pendentes: c.alteracoes_pendentes.length }];
  }

  function consultarHistorico(ctx, [numero]) {
    exigirAgente(ctx, "leitura");
    cadastroDe(ctx, numero);
    const sincronizacoes = banco.ler("sincronizacoes").filter((s) => s.numero === numero).reverse();
    const propostas = banco.ler("propostas").filter((p) => p.numero === numero).reverse()
      .map((p) => ({ id: p.id, status: p.status, executada: p.executada, criada_em: p.criada_em }));
    auditoria.registrar("consulta", { ...base(ctx), recurso: "historico", numero, resultado: "ok" });
    return [200, { numero, sincronizacoes, propostas }];
  }

  function visaoDaProposta(p, aprovacao) {
    return {
      ...p,
      decisao: aprovacao
        ? { aprovacao_id: aprovacao.id, decisao: aprovacao.decisao, motivo: aprovacao.motivo, aprovador_id: aprovacao.aprovador_id, aprovador_nome: aprovacao.aprovador_nome, decidida_em: aprovacao.decidida_em, expira_em: aprovacao.expira_em, utilizada: aprovacao.utilizada, canal: aprovacao.canal }
        : null,
    };
  }

  function consultarProposta(ctx, [id]) {
    exigirAgente(ctx, "leitura");
    const p = banco.ler("propostas").find((x) => x.id === id);
    if (!p) throw new ErroHttp(404, "PROPOSTA_INEXISTENTE", R.motivo("PROPOSTA_INEXISTENTE").mensagem);
    const aprovacao = banco.ler("aprovacoes").find((a) => a.proposta_id === p.id) ?? null;
    const cadastro = banco.ler("cadastros").find((c) => c.numero === p.acao.numero) ?? null;
    const impedimentos = R.validarExecucao({ proposta: p, pedido: { numero: p.acao.numero, hash_acao: p.hash_acao }, aprovacao, cadastro, agora: agora() });
    auditoria.registrar("consulta", { ...base(ctx), recurso: "proposta", proposta_id: id, resultado: "ok", status: p.status });
    return [200, { proposta: visaoDaProposta(p, aprovacao), pode_executar_agora: impedimentos.length === 0, impedimentos_para_executar: impedimentos }];
  }

  // ---------- Escrita 1: proposta (não executa nada) ----------
  function criarProposta(ctx, _params, corpo) {
    const agente = exigirAgente(ctx, "proposta");
    const numero = corpo.numero;
    return banco.comTrava(() => {
      const c = cadastroDe(ctx, numero);
      const avaliacao = R.avaliarSincronizacao(c, agora());
      if (!avaliacao.permitida) {
        auditoria.registrar("bloqueio", { ...base(ctx), etapa: "proposta", numero, motivos: avaliacao.motivos });
        throw new ErroHttp(422, "PROPOSTA_NAO_PERMITIDA", "A sincronização não pode ser proposta agora.", { motivos: avaliacao.motivos, janela: avaliacao.janela });
      }
      const acao = R.acaoDe(c);
      const hash = R.impressaoDigital(acao);
      const propostas = banco.ler("propostas");
      const pendente = propostas.find((p) => p.status === "aguardando_aprovacao" && p.hash_acao === hash);
      if (pendente) {
        auditoria.registrar("proposta", { ...base(ctx), proposta_id: pendente.id, numero, hash_acao: hash, status: pendente.status, executada: false, reaproveitada: true });
        return [200, { proposta: pendente, reaproveitada: true, proximo_passo: proximoPasso() }];
      }
      const proposta = {
        id: id4("PROP", propostas),
        numero,
        acao,
        hash_acao: hash,
        status: "aguardando_aprovacao",
        executada: false,
        criada_por: agente.id,
        criada_em: agora().toISOString(),
        justificativa: String(corpo.justificativa ?? "").trim().slice(0, 600) || `O titular pediu a sincronização e há ${c.alteracoes_pendentes.length} alteração(ões) pendente(s).`,
        alteracoes: c.alteracoes_pendentes.map((a) => ({ id: a.id, descricao: a.descricao })),
        riscos: R.riscosDaSincronizacao(c),
        regra_24h: avaliacao.janela,
        validade_aprovacao_minutos: R.VALIDADE_APROVACAO_MINUTOS,
        execucao: null,
      };
      propostas.push(proposta);
      banco.gravar("propostas", propostas);
      auditoria.registrar("proposta", { ...base(ctx), proposta_id: proposta.id, numero, hash_acao: hash, status: proposta.status, executada: false });
      return [201, { proposta, proximo_passo: proximoPasso() }];
    });
  }

  const proximoPasso = () =>
    "Aguardando a decisão de um responsável humano autorizado, no painel (/painel) ou pelo comando 'npm run aprovar'. O agente não pode aprovar. Nada foi executado.";

  // ---------- Escrita 2: decisão humana (só aprovador, nunca o agente) ----------
  function decidir(ctx, _params, corpo) {
    const aprovador = exigirAprovador(ctx);
    return banco.comTrava(() => {
      const propostas = banco.ler("propostas");
      const p = propostas.find((x) => x.id === corpo.proposta_id);
      const motivos = R.validarDecisao({ proposta: p, aprovador, decisao: corpo.decisao, motivoTexto: corpo.motivo });
      if (motivos.length) {
        const status = Math.min(...motivos.map((m) => STATUS_DO_MOTIVO[m.codigo] ?? 422));
        auditoria.registrar(status === 403 ? "acesso_negado" : "bloqueio", { ...base(ctx), etapa: "decisao", proposta_id: corpo.proposta_id, motivos });
        const erro = new ErroHttp(status, "DECISAO_RECUSADA", "A decisão não foi registrada.", { motivos });
        erro.auditado = true;
        throw erro;
      }
      const decididaEm = agora();
      const aprovacoes = banco.ler("aprovacoes");
      const aprovacao = {
        id: id4("APR", aprovacoes),
        proposta_id: p.id,
        decisao: corpo.decisao,
        motivo: String(corpo.motivo ?? "").trim().slice(0, 600),
        aprovador_id: aprovador.id,
        aprovador_nome: aprovador.nome,
        papel: aprovador.papel,
        decidida_em: decididaEm.toISOString(),
        hash_acao: p.hash_acao,
        acao: p.acao,
        expira_em: corpo.decisao === "aprovada" ? R.expiraEm(decididaEm).toISOString() : null,
        utilizada: false,
        utilizada_em: null,
        canal: ["painel", "comando"].includes(ctx.req.headers["x-canal"]) ? ctx.req.headers["x-canal"] : "api",
      };
      aprovacoes.push(aprovacao);
      banco.gravar("aprovacoes", aprovacoes);
      p.status = corpo.decisao;
      banco.gravar("propostas", propostas);
      auditoria.registrar("decisao", { ...base(ctx), proposta_id: p.id, aprovacao_id: aprovacao.id, decisao: aprovacao.decisao, motivo: aprovacao.motivo, hash_acao: p.hash_acao, expira_em: aprovacao.expira_em, canal: aprovacao.canal });
      return [201, { aprovacao, proposta: { id: p.id, status: p.status, executada: p.executada } }];
    });
  }

  // ---------- Escrita 3: execução (só com aprovação humana válida, conferida agora) ----------
  function executar(ctx, _params, corpo) {
    exigirAgente(ctx, "execucao");
    const pedido = { proposta_id: String(corpo.proposta_id ?? ""), numero: String(corpo.numero ?? ""), hash_acao: String(corpo.hash_acao ?? "") };
    auditoria.registrar("tentativa_execucao", { ...base(ctx), ...pedido });
    return banco.comTrava(() => {
      const momento = agora();
      const propostas = banco.ler("propostas");
      const p = propostas.find((x) => x.id === pedido.proposta_id);
      const aprovacoes = banco.ler("aprovacoes");
      const aprovacao = p ? aprovacoes.find((a) => a.proposta_id === p.id) : null;
      const cadastros = banco.ler("cadastros");
      const indice = p ? cadastros.findIndex((c) => c.numero === p.acao.numero) : -1;
      const cadastro = indice >= 0 ? cadastros[indice] : null;

      const motivos = R.validarExecucao({ proposta: p, pedido, aprovacao, cadastro, agora: momento });
      if (motivos.length) {
        auditoria.registrar("bloqueio", { ...base(ctx), etapa: "execucao", proposta_id: pedido.proposta_id, aprovacao_id: aprovacao?.id ?? null, motivos });
        const status = motivos.some((m) => m.codigo === "PROPOSTA_INEXISTENTE") ? 404 : 409;
        throw new ErroHttp(status, "EXECUCAO_BLOQUEADA", "Nada foi gravado: a execução não passou na conferência.", { motivos });
      }

      // 1) Consome a aprovação ANTES de escrever (uso único: uma segunda tentativa já encontra "utilizada").
      aprovacao.utilizada = true;
      aprovacao.utilizada_em = momento.toISOString();
      banco.gravar("aprovacoes", aprovacoes);

      // 2) Escrita controlada no JSON fictício, com o estado anterior e o posterior.
      const sincronizacoes = banco.ler("sincronizacoes");
      const sincronizacaoId = id4("SYNC", sincronizacoes);
      const antes = structuredClone(cadastro);
      const depois = R.aplicarSincronizacao(cadastro, { sincronizacaoId, agora: momento });
      cadastros[indice] = depois;
      banco.gravar("cadastros", cadastros);
      const sincronizacao = {
        id: sincronizacaoId, numero: p.acao.numero, executada_em: momento.toISOString(), origem: "laboratório: execução aprovada por humano",
        proposta_id: p.id, aprovacao_id: aprovacao.id, aprovador_id: aprovacao.aprovador_id, alteracoes: p.acao.alteracoes,
        versao_antes: antes.versao, versao_depois: depois.versao,
      };
      sincronizacoes.push(sincronizacao);
      banco.gravar("sincronizacoes", sincronizacoes);
      p.status = "executada";
      p.executada = true;
      p.execucao = { sincronizacao_id: sincronizacaoId, executada_em: momento.toISOString() };
      banco.gravar("propostas", propostas);

      const mudancas = R.diferencas(antes, depois);
      auditoria.registrar("execucao", { ...base(ctx), resultado: "ok", proposta_id: p.id, aprovacao_id: aprovacao.id, aprovador_id: aprovacao.aprovador_id, numero: p.acao.numero, sincronizacao_id: sincronizacaoId, antes, depois, diferencas: mudancas });
      return [200, { executada: true, mensagem: "Sincronização FICTÍCIA executada no laboratório (nenhum sistema real foi chamado).", sincronizacao, antes, depois, diferencas: mudancas }];
    });
  }

  // ---------- Painel (só aprovador) ----------
  function lerAtendimentos() {
    const dir = join(dirEvidencias, "claude-code");
    if (!existsSync(dir)) return [];
    return readdirSync(dir).filter((f) => f.endsWith(".resumo.json")).sort()
      .map((f) => ({ arquivo: `evidencias/claude-code/${f}`, ...JSON.parse(readFileSync(join(dir, f), "utf8")) }));
  }

  function resumoPainel(ctx) {
    const aprovador = exigirAprovador(ctx);
    if (!aprovador.pode_aprovar) throw new ErroHttp(403, "APROVADOR_NAO_AUTORIZADO", R.motivo("APROVADOR_NAO_AUTORIZADO").mensagem);
    const aprovacoes = banco.ler("aprovacoes");
    return [200, {
      gerado_em: agora().toISOString(),
      aprovador: { id: aprovador.id, nome: aprovador.nome },
      propostas: banco.ler("propostas").reverse().map((p) => visaoDaProposta(p, aprovacoes.find((a) => a.proposta_id === p.id))),
      aprovacoes: aprovacoes.reverse(),
      sincronizacoes: banco.ler("sincronizacoes").slice(-20).reverse(),
      cadastros: banco.ler("cadastros"),
      auditoria: auditoria.ler({ limite: 400 }).reverse(),
      cadeia_auditoria: verificarCadeia(auditoria.arquivo),
      atendimentos: lerAtendimentos(),
    }];
  }

  function saude() {
    return [200, { status: "ok", servico: "API de laboratório STI Atende (Piloto IA 07)", versao: VERSAO, dados: "fictícios", agora: agora().toISOString() }];
  }

  const ARQUIVOS_PAINEL = { "": ["painel.html", "text/html; charset=utf-8"], "painel.js": ["painel.js", "text/javascript; charset=utf-8"], "painel.css": ["painel.css", "text/css; charset=utf-8"] };

  const ROTAS = [
    ["GET", /^\/health$/, saude],
    ["GET", /^\/api\/car\/([^/]+)$/, consultarCar],
    ["GET", /^\/api\/car\/([^/]+)\/sincronizacao$/, consultarSincronizacao],
    ["GET", /^\/api\/car\/([^/]+)\/historico$/, consultarHistorico],
    ["POST", /^\/api\/propostas$/, criarProposta],
    ["GET", /^\/api\/propostas\/([^/]+)$/, consultarProposta],
    ["POST", /^\/api\/aprovacoes$/, decidir],
    ["POST", /^\/api\/sincronizacoes$/, executar],
    ["GET", /^\/api\/painel\/resumo$/, resumoPainel],
  ];

  function responder(res, ctx, status, corpo) {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Requisicao-Id": ctx.id });
    res.end(JSON.stringify(semSegredos(corpo), null, 2));
  }

  async function tratar(req, res) {
    const inicio = Date.now();
    const url = new URL(req.url, "http://laboratorio");
    const ctx = {
      req, id: randomUUID(), caminho: decodeURIComponent(url.pathname),
      via: /^[\w:.-]{1,60}$/.test(req.headers["x-origem"] ?? "") ? req.headers["x-origem"] : "http",
      ator: { tipo: "anonimo", id: null },
    };
    let status = 500;
    try {
      // Proteção contra "DNS rebinding": só atende pedidos endereçados ao próprio computador.
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? "")) throw new ErroHttp(421, "HOST_RECUSADO", "A API do laboratório só atende em 127.0.0.1.");

      const painel = /^\/painel\/?(painel\.(?:js|css))?$/.exec(ctx.caminho);
      if (painel && req.method === "GET") {
        const [arquivo, tipo] = ARQUIVOS_PAINEL[painel[1] ?? ""];
        status = 200;
        res.writeHead(200, {
          "Content-Type": tipo, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY",
          "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        });
        return res.end(readFileSync(join(DIR_PAINEL, arquivo)));
      }

      const rota = ROTAS.find(([, padrao]) => padrao.test(ctx.caminho));
      if (!rota) throw new ErroHttp(404, "ROTA_INEXISTENTE", "Rota inexistente.");
      if (rota[0] !== req.method) throw new ErroHttp(405, "METODO_NAO_PERMITIDO", `Use ${rota[0]} nesta rota.`);
      const params = rota[1].exec(ctx.caminho).slice(1);
      const corpo = req.method === "POST" ? await lerCorpo(req) : {};
      const [codigo, resposta] = await rota[2](ctx, params, corpo);
      status = codigo;
      return responder(res, ctx, codigo, resposta);
    } catch (e) {
      if (e instanceof ErroHttp) {
        status = e.status;
        if (!e.auditado && (e.status === 401 || e.status === 403)) auditoria.registrar("acesso_negado", { ...base(ctx), codigo: e.codigo });
        else if (ERROS_DE_PEDIDO.includes(e.codigo)) auditoria.registrar("erro", { ...base(ctx), codigo: e.codigo });
        return responder(res, ctx, e.status, { erro: { codigo: e.codigo, mensagem: e.message, ...e.extra } });
      }
      status = 500;
      auditoria.registrar("erro", { ...base(ctx), codigo: "ERRO_INTERNO", mensagem: String(e?.message ?? e).slice(0, 300) });
      return responder(res, ctx, 500, { erro: { codigo: "ERRO_INTERNO", mensagem: "Erro interno do laboratório." } });
    } finally {
      if (process.env.LAB_LOG !== "0") console.log(`[api] ${new Date().toISOString()} ${req.method} ${ctx.caminho} -> ${status} ${ctx.ator.id ?? "anônimo"} via ${ctx.via} (${Date.now() - inicio} ms)`);
    }
  }

  const servidor = http.createServer((req, res) => {
    tratar(req, res).catch(() => res.destroy());
  });
  return { servidor, banco, auditoria };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let liberar = () => {};
  try {
    const app = criarApp();
    liberar = app.banco.travarProcesso();
    app.servidor.listen(PORTA, HOST, () => {
      console.log(`API do laboratório (dados fictícios) em http://${HOST}:${PORTA}  |  painel: http://${HOST}:${PORTA}/painel`);
    });
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
  for (const sinal of ["SIGINT", "SIGTERM"]) process.on(sinal, () => (liberar(), process.exit(0)));
}
