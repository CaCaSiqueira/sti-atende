// Validação do bloqueio emergencial da IA (AI Kill Switch, Sprint 24, revisão de 27/11). SIMULAÇÃO em memória.
// O caso de falha real de comunicação com o banco está em bloqueio-falha-banco.test.ts (processo separado).
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { CATALOGO_PADRAO } from "../../src/lib/catalogo.ts";
import { interpretarComIa } from "../../src/lib/analise/pergunta-ia.ts";
import { entenderProblema, analisarMensagem } from "../../src/lib/ia.ts";
import { definirBloqueio, estadoDaLeitura, VALIDADE_BLOQUEIO_MS } from "../../src/lib/ia/bloqueio.ts";
import { eventosEmMemoria } from "../../src/lib/ia/eventos.ts";
import { processarMensagem } from "../../src/lib/atendimento.ts";
import { PROCEDIMENTOS, atrasarIa, cadastrar, chamadasGemini, comoDemonstracao, conversar, desligarIa, ligarIaCapturada, sintetico, usuario, zerarMemoria } from "./apoio.ts";

const RESPOSTA = {
  intencao: "sistemas", servico: "simlam", assunto: "Tela branca", resposta: "ok", tipo: "erro", entendimento: "Tela branca.",
  explicacao: "A tela branca ao abrir processo no SIMLAM tem procedimento oficial abaixo.", fontes: ["F1"], suficiente: true,
  medida: "total", periodo_tipo: "padrao", fora_do_escopo: false,
};
const MSG = "O SIMLAM fica com tela branca quando abro o processo";
const sti = usuario("sti");

beforeEach(async () => {
  zerarMemoria();
  await definirBloqueio(false, null, null);
});
afterEach(async () => {
  await definirBloqueio(false, null, null);
  desligarIa();
  delete process.env.IA_CONTAS_DEMONSTRACAO;
});

test("bloqueado: nenhuma das 4 tarefas de IA chama o modelo (classificação, Entendi assim, pergunta da STI, resposta fundamentada)", async () => {
  ligarIaCapturada(RESPOSTA);
  comoDemonstracao();
  await cadastrar(PROCEDIMENTOS.map(sintetico));
  await definirBloqueio(true, "validação do bloqueio", sti.id);
  const contexto = { usuarioId: sti.id, perfil: sti.perfil, conversaId: null };
  assert.equal((await analisarMensagem(MSG, CATALOGO_PADRAO, contexto)).fonte, "regras");
  assert.equal((await entenderProblema({ relato: MSG, mensagemErro: null, complementos: [], sistema: "SIMLAM", intencao: "sistemas" }, contexto)).fonte, "regras");
  const pergunta = await interpretarComIa("quantos chamados abertos?", { hoje: "2026-11-27", catalogo: CATALOGO_PADRAO, categorias: [], analistas: [] }, sti);
  assert.deepEqual(pergunta, { ok: false, motivo: "bloqueio_emergencial" });
  const r = await conversar(usuario("servidor"), MSG); // inclui a resposta fundamentada
  assert.equal(r.tipoResposta, "modelo_indisponivel");
  assert.equal(r.procedimento?.fonte, PROCEDIMENTOS[0].fonte, "o atendimento convencional segue com o procedimento literal");
  assert.equal(chamadasGemini().length, 0);
});

test("requisições simultâneas: 20 conversas ao mesmo tempo com o bloqueio ligado, nenhuma chamada sai", async () => {
  ligarIaCapturada(RESPOSTA);
  await definirBloqueio(true, "validação do bloqueio", sti.id);
  const rs = await Promise.all(Array.from({ length: 20 }, (_, i) => processarMensagem(usuario(i % 2 ? "servidor" : "externo"), undefined, MSG)));
  assert.ok(rs.every((r) => r.ok));
  assert.equal(chamadasGemini().length, 0);
  assert.ok(eventosEmMemoria().filter((e) => e.regra === "OPE-BLOQUEIO").length >= 20);
});

test("chamada já em andamento quando o bloqueio é ligado: a resposta do modelo é descartada e vale a reserva local", async () => {
  ligarIaCapturada({ ...RESPOSTA, intencao: "infraestrutura", servico: "nenhum" }); // se a resposta fosse usada, o setor seria INFRA
  atrasarIa(300);
  const contexto = { usuarioId: sti.id, perfil: sti.perfil, conversaId: null };
  const emAndamento = analisarMensagem(MSG, CATALOGO_PADRAO, contexto);
  await new Promise((r) => setTimeout(r, 50));
  await definirBloqueio(true, "ligado durante a chamada", sti.id);
  const a = await emAndamento;
  assert.equal(chamadasGemini().length, 1, "a chamada já tinha saído");
  assert.equal(a.fonte, "regras", "a resposta que chegou depois do bloqueio foi descartada");
  assert.equal(a.setor, "CSTI", "setor pelas regras (catálogo), não pela resposta descartada");
  assert.ok(eventosEmMemoria().some((e) => e.regra === "OPE-BLOQUEIO" && e.motivo === "ligado_durante_a_chamada"));
});

test("leitura do bloqueio no banco: erro, parâmetro ausente ou valor estranho contam como bloqueado (falha fechada)", () => {
  assert.equal(estadoDaLeitura({ data: null, error: { message: "timeout" } }).ativo, true);
  assert.equal(estadoDaLeitura({ data: null, error: null }).ativo, true, "parâmetro sumiu");
  assert.equal(estadoDaLeitura({ data: { valor: "qualquer" }, error: null }).ativo, true);
  assert.equal(estadoDaLeitura({ data: { valor: { ativo: "sim" } }, error: null }).ativo, true);
  assert.equal(estadoDaLeitura({ data: { valor: { ativo: false } }, error: null }).ativo, false);
  assert.deepEqual(estadoDaLeitura({ data: { valor: { ativo: true, motivo: "incidente", desde: "2026-11-27T10:00:00Z" } }, error: null }), {
    ativo: true, origem: "banco", motivo: "incidente", desde: "2026-11-27T10:00:00Z",
  });
});

test("janela de propagação entre instâncias: no máximo 3 s (cache curto); na instância que ligou, vale na hora", async () => {
  assert.equal(VALIDADE_BLOQUEIO_MS, 3000);
  ligarIaCapturada(RESPOSTA);
  await definirBloqueio(true, "validação do bloqueio", sti.id);
  await conversar(usuario("servidor"), MSG);
  assert.equal(chamadasGemini().length, 0, "imediato na mesma instância");
});
