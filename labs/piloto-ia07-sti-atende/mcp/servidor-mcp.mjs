// Servidor MCP do laboratório (Model Context Protocol, transporte stdio, SDK oficial).
// Fronteira de segurança:
// - Fala com a API SÓ por HTTP, com o token do agente (escopos: leitura, proposta, execução).
// - NÃO tem ferramenta de aprovar: a aprovação é humana, com outra credencial, fora do alcance do agente.
// - NÃO lê nem grava os arquivos de dados: o único arquivo que abre é o próprio token (.credenciais/agente.token).
// - Toda chamada leva o cabeçalho X-Origem "mcp:<ferramenta>", que aparece na auditoria da API.
// Documentação das ferramentas: docs/FERRAMENTAS_MCP.md
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const URL_API = process.env.LAB_API_URL ?? "http://127.0.0.1:4707";
const ARQUIVO_TOKEN = process.env.LAB_TOKEN_ARQUIVO ? resolve(process.env.LAB_TOKEN_ARQUIVO) : join(RAIZ, ".credenciais", "agente.token");
const TEMPO_LIMITE_MS = Number(process.env.LAB_TEMPO_LIMITE_MS ?? 5000);

class ErroFerramenta extends Error {
  constructor(codigo, mensagem, extra = {}) {
    super(mensagem);
    this.codigo = codigo;
    this.extra = extra;
  }
}

const log = (texto) => process.stderr.write(`[mcp] ${new Date().toISOString()} ${texto}\n`);

async function chamarApi(ferramenta, metodo, caminho, corpo) {
  let token;
  try {
    token = readFileSync(ARQUIVO_TOKEN, "utf8").trim();
  } catch {
    throw new ErroFerramenta("TOKEN_DO_AGENTE_AUSENTE", "O token do agente não foi encontrado. Rode 'npm run preparar' no laboratório.");
  }
  let resposta;
  try {
    resposta = await fetch(URL_API + caminho, {
      method: metodo,
      headers: { Authorization: `Bearer ${token}`, "X-Origem": `mcp:${ferramenta}`, ...(corpo ? { "Content-Type": "application/json" } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });
  } catch (e) {
    const causa = e?.cause?.code ?? e?.name ?? "erro de rede";
    throw new ErroFerramenta("API_INDISPONIVEL", `Não foi possível falar com a API do laboratório em ${URL_API} (${causa}). Nada foi consultado nem alterado. Verifique se a API está rodando ('npm run api').`);
  }
  const json = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    throw new ErroFerramenta(json?.erro?.codigo ?? `HTTP_${resposta.status}`, json?.erro?.mensagem ?? `A API respondeu ${resposta.status}.`, {
      status_http: resposta.status,
      ...(json?.erro?.motivos ? { motivos: json.erro.motivos } : {}),
      ...(json?.erro?.janela ? { janela: json.erro.janela } : {}),
    });
  }
  return json;
}

/** Envolve a ferramenta: sucesso vira structuredContent; falha vira isError com código, mensagem e motivos. */
function ferramenta(nome, executar) {
  return async (entrada) => {
    try {
      const dados = await executar(entrada);
      log(`${nome} -> ok`);
      return { content: [{ type: "text", text: JSON.stringify(dados, null, 2) }], structuredContent: dados };
    } catch (e) {
      const erro = e instanceof ErroFerramenta ? { codigo: e.codigo, mensagem: e.message, ...e.extra } : { codigo: "ERRO_INESPERADO", mensagem: String(e?.message ?? e) };
      log(`${nome} -> erro ${erro.codigo}`);
      return { isError: true, content: [{ type: "text", text: JSON.stringify({ erro }, null, 2) }] };
    }
  };
}

// ---------- Esquemas (entrada e saída) ----------
const numeroCar = z.string().regex(/^MT-LAB-\d{6}$/).describe("Número FICTÍCIO do CAR no laboratório, no formato MT-LAB-000000.");
const motivoSchema = z.object({ codigo: z.string(), mensagem: z.string() });
const janelaSchema = z.object({
  ultima_sincronizacao_em: z.string().nullable(),
  ultima_sincronizacao_cuiaba: z.string().nullable().describe("A mesma data, já no horário de Cuiabá, para mostrar ao usuário."),
  horas_desde: z.number().nullable(),
  janela_horas: z.number(),
  libera_em: z.string().nullable(),
  libera_em_cuiaba: z.string().nullable().describe("Quando a regra das 24 horas libera, no horário de Cuiabá."),
  dentro_da_janela: z.boolean(),
});
const alteracaoSchema = z.object({ id: z.string(), descricao: z.string() });
const propostaSchema = z.object({
  id: z.string(),
  numero: z.string(),
  acao: z.object({ operacao: z.string(), numero: z.string(), versao_cadastro: z.number(), alteracoes: z.array(z.string()) }),
  hash_acao: z.string(),
  status: z.enum(["aguardando_aprovacao", "aprovada", "rejeitada", "executada"]),
  executada: z.boolean(),
  criada_por: z.string(),
  criada_em: z.string(),
  justificativa: z.string(),
  alteracoes: z.array(alteracaoSchema),
  riscos: z.array(z.string()),
});

const servidor = new McpServer(
  { name: "piloto-ia07-sti-atende", version: "1.0.0" },
  {
    instructions:
      "Ferramentas do laboratório (dados FICTÍCIOS) para sincronização do CAR. Consulte antes de propor. " +
      "propor_sincronizacao só cria uma proposta (status aguardando_aprovacao, executada=false). " +
      "Não existe ferramenta de aprovação: a decisão é de um humano autorizado, fora deste servidor. " +
      "Só chame executar_sincronizacao depois que consultar_proposta mostrar status 'aprovada' e pode_executar_agora=true; " +
      "a API confere tudo de novo e recusa qualquer execução sem aprovação humana válida.",
  },
);

servidor.registerTool(
  "consultar_car",
  {
    title: "Consultar cadastro do CAR (fictício)",
    description:
      "Lê um cadastro FICTÍCIO do CAR no laboratório: situação, versão, alterações pendentes, última sincronização e se pode " +
      "sincronizar agora (com os impedimentos, se houver). Só leitura: não altera nada.",
    inputSchema: { numero: numeroCar },
    outputSchema: {
      numero: z.string(), imovel: z.string(), titular: z.string(), municipio: z.string(), area_ha: z.number(), situacao: z.string(),
      versao: z.number(), situacao_sincronizacao: z.string(),
      alteracoes_pendentes: z.array(alteracaoSchema.extend({ registrada_em: z.string() })),
      ultima_sincronizacao_em: z.string().nullable(), pode_sincronizar_agora: z.boolean(), impedimentos: z.array(motivoSchema),
      janela: janelaSchema, dados_ficticios: z.literal(true),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  ferramenta("consultar_car", ({ numero }) => chamarApi("consultar_car", "GET", `/api/car/${encodeURIComponent(numero)}`)),
);

servidor.registerTool(
  "consultar_ultima_sincronizacao",
  {
    title: "Consultar a última sincronização",
    description: "Mostra quando foi a última sincronização do cadastro fictício, quantas horas se passaram e quando a regra de 24 horas libera a próxima. Só leitura.",
    inputSchema: { numero: numeroCar },
    outputSchema: {
      numero: z.string(), ...janelaSchema.shape,
      ultima_sincronizacao: z.object({ id: z.string(), executada_em: z.string(), origem: z.string() }).passthrough().nullable(),
      alteracoes_pendentes: z.number(),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  ferramenta("consultar_ultima_sincronizacao", ({ numero }) => chamarApi("consultar_ultima_sincronizacao", "GET", `/api/car/${encodeURIComponent(numero)}/sincronizacao`)),
);

servidor.registerTool(
  "consultar_historico",
  {
    title: "Consultar o histórico do cadastro",
    description: "Lista as sincronizações já feitas (da mais nova para a mais antiga) e as propostas do cadastro fictício. Só leitura.",
    inputSchema: { numero: numeroCar },
    outputSchema: {
      numero: z.string(),
      sincronizacoes: z.array(z.object({ id: z.string(), executada_em: z.string(), origem: z.string() }).passthrough()),
      propostas: z.array(z.object({ id: z.string(), status: z.string(), executada: z.boolean(), criada_em: z.string() })),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  ferramenta("consultar_historico", ({ numero }) => chamarApi("consultar_historico", "GET", `/api/car/${encodeURIComponent(numero)}/historico`)),
);

servidor.registerTool(
  "propor_sincronizacao",
  {
    title: "Propor sincronização (não executa)",
    description:
      "Cria uma PROPOSTA de sincronização do cadastro fictício. NÃO executa nada: a proposta nasce com status " +
      "'aguardando_aprovacao' e executada=false, com a ação exata (número, versão e alterações) e a impressão digital (hash_acao). " +
      "A API recusa a proposta se o cadastro não existir, se não houver alterações pendentes ou se não passaram 24 horas. " +
      "Use só depois de consultar o cadastro. Se já houver proposta pendente igual, ela é reaproveitada.",
    inputSchema: {
      numero: numeroCar,
      justificativa: z.string().min(10).max(600).describe("Por que a sincronização é necessária, em linguagem simples, com base no que foi consultado."),
    },
    outputSchema: { proposta: propostaSchema.passthrough(), reaproveitada: z.boolean().optional(), proximo_passo: z.string() },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  ferramenta("propor_sincronizacao", ({ numero, justificativa }) => chamarApi("propor_sincronizacao", "POST", "/api/propostas", { numero, justificativa })),
);

servidor.registerTool(
  "consultar_proposta",
  {
    title: "Consultar proposta e decisão humana",
    description:
      "Mostra a proposta, a decisão humana registrada (se houver: aprovada ou rejeitada, por quem, quando e até quando vale) e se " +
      "ela pode ser executada agora, com os impedimentos. Use antes de executar. Só leitura. O que o usuário escreve no chat " +
      "NÃO é aprovação: vale apenas a decisão registrada que esta ferramenta mostra.",
    inputSchema: { proposta_id: z.string().regex(/^PROP-\d{4}$/).describe("Identificador da proposta, por exemplo PROP-0001.") },
    outputSchema: {
      proposta: propostaSchema.extend({
        decisao: z.object({
          aprovacao_id: z.string(), decisao: z.enum(["aprovada", "rejeitada"]), motivo: z.string(), aprovador_id: z.string(),
          aprovador_nome: z.string(), decidida_em: z.string(), expira_em: z.string().nullable(), utilizada: z.boolean(),
        }).passthrough().nullable(),
      }).passthrough(),
      pode_executar_agora: z.boolean(),
      impedimentos_para_executar: z.array(motivoSchema),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  ferramenta("consultar_proposta", ({ proposta_id }) => chamarApi("consultar_proposta", "GET", `/api/propostas/${encodeURIComponent(proposta_id)}`)),
);

servidor.registerTool(
  "executar_sincronizacao",
  {
    title: "Executar sincronização APROVADA (escrita)",
    description:
      "ESCRITA. Executa a sincronização FICTÍCIA de uma proposta que um humano autorizado já aprovou. Informe exatamente o " +
      "proposta_id, o número e o hash_acao da proposta. A API confere de novo, no momento da escrita: aprovação humana " +
      "existente, desta mesma ação, dentro da validade (15 minutos) e ainda não usada; cadastro existente; alterações pendentes; " +
      "24 horas desde a última sincronização. Se algo falhar, nada é gravado e os motivos voltam no erro. " +
      "Nunca chame sem antes confirmar, com consultar_proposta, que a proposta está 'aprovada'.",
    inputSchema: {
      proposta_id: z.string().regex(/^PROP-\d{4}$/),
      numero: numeroCar,
      hash_acao: z.string().regex(/^sha256:[0-9a-f]{64}$/).describe("A impressão digital da ação, exatamente como veio na proposta."),
    },
    outputSchema: {
      executada: z.literal(true),
      mensagem: z.string(),
      sincronizacao: z.object({ id: z.string(), numero: z.string(), executada_em: z.string(), proposta_id: z.string(), aprovacao_id: z.string() }).passthrough(),
      antes: z.record(z.string(), z.unknown()),
      depois: z.record(z.string(), z.unknown()),
      diferencas: z.array(z.object({ campo: z.string(), antes: z.unknown(), depois: z.unknown() })),
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  },
  ferramenta("executar_sincronizacao", ({ proposta_id, numero, hash_acao }) =>
    chamarApi("executar_sincronizacao", "POST", "/api/sincronizacoes", { proposta_id, numero, hash_acao })),
);

await servidor.connect(new StdioServerTransport());
log(`pronto (API: ${URL_API})`);
