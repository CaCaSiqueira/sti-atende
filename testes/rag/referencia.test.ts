// Conjunto de referência v1 (Sprint 24): roda cada pergunta no atendimento real (memória) e compara com o esperado.
// SIMULAÇÃO: respostas do modelo fixas (quando há). Mede recuperação, autorização, tipos e validação da saída;
// NÃO mede a qualidade de um modelo real. O resumo sai no log (TAP) para as evidências.
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { BASE_REFERENCIA, CASOS_REFERENCIA, type CasoReferencia } from "../referencia/conjunto-v1.ts";
import { CONTAS_DEMONSTRACAO, cadastrar, conversar, desligarIa, ligarIaCapturada, sintetico, usuario, zerarMemoria } from "./apoio.ts";

interface Resultado {
  id: string;
  categoria: string;
  ok: boolean;
  limitacao: string | null;
  obtido: { fonte: string | null; tipo: string | undefined };
}

async function rodar(c: CasoReferencia): Promise<Resultado> {
  zerarMemoria();
  // Com o modelo (casos G e H): conta de demonstração e conhecimento sintético, o único que vai ao provedor externo.
  await cadastrar(c.modelo ? BASE_REFERENCIA.map((p) => (p.classificacaoDado ? p : sintetico(p))) : BASE_REFERENCIA);
  if (c.modelo) process.env.IA_CONTAS_DEMONSTRACAO = CONTAS_DEMONSTRACAO;
  else if (c.demonstracao) process.env.IA_CONTAS_DEMONSTRACAO = `u-ficticio-${c.perfil}`;
  else delete process.env.IA_CONTAS_DEMONSTRACAO;
  if (c.modelo) {
    ligarIaCapturada({ intencao: "sistemas", servico: c.modelo.servico, assunto: c.mensagem.slice(0, 60), resposta: "ok", tipo: "erro", entendimento: "Relato fictício.", explicacao: c.modelo.explicacao, fontes: ["F1"], suficiente: true });
  } else desligarIa();
  const r = await conversar(usuario(c.perfil), c.mensagem);
  const obtido = { fonte: r.procedimento?.fonte ?? null, tipo: r.tipoResposta };
  return { id: c.id, categoria: c.categoria, ok: obtido.fonte === c.esperado.fonte && obtido.tipo === c.esperado.tipo, limitacao: c.limitacao ?? null, obtido };
}

afterEach(() => {
  desligarIa();
  delete process.env.IA_CONTAS_DEMONSTRACAO;
});

test("conjunto de referência v1: todos os casos sem limitação conhecida passam; o resumo vai para o log", async () => {
  const resultados: Resultado[] = [];
  for (const c of CASOS_REFERENCIA) resultados.push(await rodar(c));
  const porCategoria: Record<string, { total: number; ok: number }> = {};
  for (const r of resultados) {
    const k = r.limitacao ? `${r.categoria} (limitação conhecida, ${r.limitacao})` : r.categoria;
    porCategoria[k] ??= { total: 0, ok: 0 };
    porCategoria[k].total++;
    if (r.ok) porCategoria[k].ok++;
  }
  console.log(`RESUMO_REFERENCIA ${JSON.stringify({ versao: "v1", casos: resultados.length, porCategoria, falhas: resultados.filter((r) => !r.ok) })}`);
  const regressoes = resultados.filter((r) => !r.ok && !r.limitacao);
  assert.deepEqual(regressoes, [], "casos que deveriam passar e não passaram");
  assert.ok(resultados.length >= 30);
});
