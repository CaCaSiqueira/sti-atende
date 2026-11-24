// Prepara (ou zera) o estado do laboratório a partir dos dados fictícios de dados/semente/ e gera chaves locais novas.
// Uso: npm run preparar
// - dados/estado/   : cópia de trabalho dos JSON (é aqui que a API lê e grava) + auditoria.jsonl
// - .credenciais/   : token do agente e chaves dos aprovadores (fora do Git, só leitura do dono do arquivo)
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DIR_CREDENCIAIS, DIR_ESTADO, DIR_SEMENTE } from "../api/caminhos.mjs";
import { gerarSegredo, hashChave, hashToken } from "../api/credenciais.mjs";

const HORA = 3_600_000;
const lerSemente = (nome) => JSON.parse(readFileSync(join(DIR_SEMENTE, `${nome}.json`), "utf8"));
const gravar = (dir, nome, dados) => writeFileSync(join(dir, `${nome}.json`), `${JSON.stringify(dados, null, 2)}\n`);

function apiEmUso(dirEstado) {
  const arquivo = join(dirEstado, ".api.pid");
  if (!existsSync(arquivo)) return null;
  const pid = Number(readFileSync(arquivo, "utf8"));
  try {
    process.kill(pid, 0);
    return pid;
  } catch {
    return null;
  }
}

function gravarSegredo(caminho, valor) {
  writeFileSync(caminho, `${valor}\n`, { mode: 0o600 });
  chmodSync(caminho, 0o600);
}

/** Zera o estado e as chaves. Devolve as chaves geradas (usadas pelos testes automáticos). */
export function prepararEstado({ dirEstado = DIR_ESTADO, dirCredenciais = DIR_CREDENCIAIS, agora = new Date() } = {}) {
  const pid = apiEmUso(dirEstado);
  if (pid) throw new Error(`A API (processo ${pid}) está usando ${dirEstado}. Pare a API antes de preparar.`);
  const horasAtras = (h) => new Date(agora.getTime() - h * HORA).toISOString();

  rmSync(dirEstado, { recursive: true, force: true });
  mkdirSync(dirEstado, { recursive: true });
  mkdirSync(dirCredenciais, { recursive: true, mode: 0o700 });

  const historico = [];
  const cadastros = lerSemente("cadastros").cadastros.map((c) => {
    for (const h of c.sincronizacoes_horas_atras) historico.push({ numero: c.numero, executada_em: horasAtras(h) });
    const ultima = c.sincronizacoes_horas_atras.length ? horasAtras(Math.min(...c.sincronizacoes_horas_atras)) : null;
    return {
      numero: c.numero,
      imovel: c.imovel,
      titular: c.titular,
      municipio: c.municipio,
      area_ha: c.area_ha,
      situacao: c.situacao,
      versao: c.versao,
      alteracoes_pendentes: c.alteracoes_pendentes.map((a) => ({ id: a.id, descricao: a.descricao, registrada_em: horasAtras(a.registrada_horas_atras) })),
      alteracoes_aplicadas: [],
      ultima_sincronizacao_em: ultima,
      situacao_sincronizacao: c.alteracoes_pendentes.length ? "alteracoes_pendentes" : "sincronizado",
      dados_ficticios: true,
    };
  });
  const sincronizacoes = historico
    .sort((a, b) => a.executada_em.localeCompare(b.executada_em))
    .map((s, i) => ({ id: `SYNC-${String(i + 1).padStart(4, "0")}`, ...s, origem: "histórico fictício da semente", proposta_id: null, aprovacao_id: null }));

  const pessoas = lerSemente("pessoas");
  const chaves = {};
  const aprovadores = pessoas.aprovadores.map((a) => {
    chaves[a.id] = gerarSegredo();
    gravarSegredo(join(dirCredenciais, `aprovador-${a.id}.chave`), chaves[a.id]);
    return { ...a, chave_hash: hashChave(chaves[a.id]) };
  });
  const token = gerarSegredo();
  gravarSegredo(join(dirCredenciais, "agente.token"), token);
  const clientes = pessoas.clientes.map((c) => ({ ...c, token_hash: hashToken(token) }));

  gravar(dirEstado, "cadastros", cadastros);
  gravar(dirEstado, "sincronizacoes", sincronizacoes);
  gravar(dirEstado, "propostas", []);
  gravar(dirEstado, "aprovacoes", []);
  gravar(dirEstado, "aprovadores", aprovadores);
  gravar(dirEstado, "clientes", clientes);
  writeFileSync(join(dirEstado, "auditoria.jsonl"), "");
  return { token, chaves, preparadoEm: agora.toISOString() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const r = prepararEstado();
    console.log(`Estado do laboratório preparado em ${r.preparadoEm} (dados fictícios).`);
    console.log(`  Dados (a API lê e grava aqui): ${DIR_ESTADO}`);
    console.log(`  Chaves novas (fora do Git):    ${DIR_CREDENCIAIS}`);
    console.log("    agente.token                      -> usado só pelo servidor MCP");
    for (const id of Object.keys(r.chaves)) console.log(`    aprovador-${id}.chave`.padEnd(40) + "-> digitada pelo aprovador no painel ou no comando");
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
