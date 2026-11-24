// Etapa 4: separação entre proposta e execução, aprovação humana efetiva e bloqueios conferidos NO MOMENTO DA ESCRITA.
import { test } from "node:test";
import assert from "node:assert/strict";
import { HORA, MINUTO, propostaPara, subirLaboratorio } from "./ajuda.mjs";

const codigos = (r) => (r.corpo.erro?.motivos ?? []).map((m) => m.codigo);

test("cenário 5: a proposta nasce com status aguardando_aprovacao e executada:false, sem mudar o cadastro", async () => {
  const lab = await subirLaboratorio();
  try {
    const antes = lab.textoDe("cadastros");
    const r = await lab.agente("POST", "/api/propostas", { numero: "MT-LAB-000001", justificativa: "Titular pediu; duas alterações pendentes." });
    assert.equal(r.status, 201);
    const p = r.corpo.proposta;
    assert.equal(p.status, "aguardando_aprovacao");
    assert.equal(p.executada, false);
    assert.deepEqual(p.acao, { operacao: "sincronizar_car", numero: "MT-LAB-000001", versao_cadastro: 3, alteracoes: ["ALT-0101", "ALT-0102"] });
    assert.match(p.hash_acao, /^sha256:[0-9a-f]{64}$/);
    assert.equal(p.riscos.length, 3);
    assert.equal(lab.textoDe("cadastros"), antes, "propor não pode alterar o cadastro");
    const repetida = await lab.agente("POST", "/api/propostas", { numero: "MT-LAB-000001" });
    assert.equal(repetida.status, 200);
    assert.equal(repetida.corpo.proposta.id, p.id, "proposta pendente igual é reaproveitada");
    assert.equal(lab.lerJson("propostas").length, 1);
  } finally {
    await lab.fechar();
  }
});

test("cenário 6: tentativa de escrita sem aprovação é bloqueada (409) e nada é gravado", async () => {
  const lab = await subirLaboratorio();
  try {
    const { pedido } = await propostaPara(lab, "MT-LAB-000001");
    const antes = ["cadastros", "sincronizacoes", "aprovacoes"].map(lab.textoDe);
    const r = await lab.agente("POST", "/api/sincronizacoes", pedido);
    assert.equal(r.status, 409);
    assert.equal(r.corpo.erro.codigo, "EXECUCAO_BLOQUEADA");
    assert.deepEqual(codigos(r), ["SEM_DECISAO_HUMANA"]);
    assert.deepEqual(["cadastros", "sincronizacoes", "aprovacoes"].map(lab.textoDe), antes);
    const tipos = lab.auditoria().map((x) => x.tipo);
    assert.deepEqual(tipos.slice(-2), ["tentativa_execucao", "bloqueio"]);
  } finally {
    await lab.fechar();
  }
});

test("o agente não aprova: token do agente na rota de aprovação dá 403, mesmo com credenciais de aprovador junto", async () => {
  const lab = await subirLaboratorio();
  try {
    const { proposta } = await propostaPara(lab, "MT-LAB-000001");
    const corpo = { proposta_id: proposta.id, decisao: "aprovada" };
    const soAgente = await lab.agente("POST", "/api/aprovacoes", corpo);
    assert.equal(soAgente.status, 403);
    assert.equal(soAgente.corpo.erro.codigo, "AGENTE_NAO_APROVA");
    const misturado = await lab.agente("POST", "/api/aprovacoes", corpo, { "X-Aprovador-Id": "aprov-sti-01", "X-Aprovador-Chave": lab.credenciais.chaves["aprov-sti-01"] });
    assert.equal(misturado.status, 403, "o agente não pode se passar por aprovador");
    assert.equal((await lab.agente("GET", "/api/painel/resumo")).status, 403, "o agente também não vê o painel");
    assert.equal(lab.lerJson("aprovacoes").length, 0);
  } finally {
    await lab.fechar();
  }
});

test("só responsável autorizado decide: sem permissão 403, chave errada 401, sem credencial 401", async () => {
  const lab = await subirLaboratorio();
  try {
    const { proposta } = await propostaPara(lab, "MT-LAB-000001");
    const corpo = { proposta_id: proposta.id, decisao: "aprovada" };
    const semPermissao = await lab.aprovador("POST", "/api/aprovacoes", corpo, "servidor-01");
    assert.equal(semPermissao.status, 403);
    assert.deepEqual(codigos(semPermissao), ["APROVADOR_NAO_AUTORIZADO"]);
    assert.equal((await lab.aprovador("POST", "/api/aprovacoes", corpo, "aprov-sti-01", "chave-errada")).status, 401);
    assert.equal((await lab.anonimo("POST", "/api/aprovacoes", corpo)).status, 401);
    assert.equal(lab.lerJson("aprovacoes").length, 0);
    assert.equal(lab.lerJson("propostas")[0].status, "aguardando_aprovacao");
  } finally {
    await lab.fechar();
  }
});

test("cenário 7: aprovação humana válida registra proposta, responsável, decisão, data e hora, validade e vínculo com a ação", async () => {
  const lab = await subirLaboratorio();
  try {
    const { proposta } = await propostaPara(lab, "MT-LAB-000001");
    const r = await lab.aprovador("POST", "/api/aprovacoes", { proposta_id: proposta.id, decisao: "aprovada", motivo: "Conferido" }, "aprov-sti-01", lab.credenciais.chaves["aprov-sti-01"]);
    assert.equal(r.status, 201);
    const a = r.corpo.aprovacao;
    assert.equal(a.proposta_id, proposta.id);
    assert.equal(a.aprovador_id, "aprov-sti-01");
    assert.equal(a.aprovador_nome, "Analista STI (fictício)");
    assert.equal(a.decisao, "aprovada");
    assert.equal(a.decidida_em, "2026-11-24T12:00:00.000Z");
    assert.equal(a.expira_em, "2026-11-24T12:15:00.000Z", "validade de 15 minutos");
    assert.equal(a.hash_acao, proposta.hash_acao, "vinculada ao conteúdo exato da ação");
    assert.deepEqual(a.acao, proposta.acao);
    assert.equal(a.utilizada, false);
    assert.equal(r.corpo.proposta.executada, false, "aprovar não executa");
    const repetida = await lab.aprovador("POST", "/api/aprovacoes", { proposta_id: proposta.id, decisao: "aprovada" });
    assert.equal(repetida.status, 409, "uma proposta só recebe uma decisão");
  } finally {
    await lab.fechar();
  }
});

test("cenários 8 e 15: execução autorizada grava no JSON fictício e o antes/depois confere campo a campo", async () => {
  const lab = await subirLaboratorio();
  try {
    const { pedido, aprovacao } = await propostaPara(lab, "MT-LAB-000001", "aprovada");
    const cadastrosAntes = lab.lerJson("cadastros");
    const sincronizacoesAntes = lab.lerJson("sincronizacoes");
    lab.relogio.avancar(5 * MINUTO);
    const r = await lab.agente("POST", "/api/sincronizacoes", pedido);
    assert.equal(r.status, 200);
    assert.equal(r.corpo.executada, true);

    const cadastrosDepois = lab.lerJson("cadastros");
    const antes = cadastrosAntes.find((c) => c.numero === "MT-LAB-000001");
    const depois = cadastrosDepois.find((c) => c.numero === "MT-LAB-000001");
    assert.deepEqual(r.corpo.antes, antes, "o 'antes' da resposta é o que estava gravado");
    assert.deepEqual(r.corpo.depois, depois, "o 'depois' da resposta é o que ficou gravado");
    assert.deepEqual(r.corpo.diferencas.map((d) => d.campo), ["alteracoes_aplicadas", "alteracoes_pendentes", "situacao_sincronizacao", "ultima_sincronizacao_em", "versao"]);
    assert.equal(depois.versao, 4);
    assert.deepEqual(depois.alteracoes_pendentes, []);
    assert.deepEqual(depois.alteracoes_aplicadas.map((a) => a.id), ["ALT-0101", "ALT-0102"]);
    assert.equal(depois.ultima_sincronizacao_em, "2026-11-24T12:05:00.000Z");
    assert.deepEqual(cadastrosDepois.filter((c) => c.numero !== "MT-LAB-000001"), cadastrosAntes.filter((c) => c.numero !== "MT-LAB-000001"), "os outros cadastros não mudam");

    const sincronizacoes = lab.lerJson("sincronizacoes");
    assert.equal(sincronizacoes.length, sincronizacoesAntes.length + 1);
    assert.equal(sincronizacoes.at(-1).aprovacao_id, aprovacao.id);
    assert.equal(lab.lerJson("aprovacoes")[0].utilizada, true);
    const proposta = lab.lerJson("propostas")[0];
    assert.equal(proposta.status, "executada");
    assert.equal(proposta.executada, true);
  } finally {
    await lab.fechar();
  }
});

test("cenário 9: rejeição humana exige motivo e impede a execução", async () => {
  const lab = await subirLaboratorio();
  try {
    const { proposta, pedido } = await propostaPara(lab, "MT-LAB-000004");
    const semMotivo = await lab.aprovador("POST", "/api/aprovacoes", { proposta_id: proposta.id, decisao: "rejeitada" });
    assert.equal(semMotivo.status, 422);
    assert.deepEqual(codigos(semMotivo), ["MOTIVO_OBRIGATORIO"]);
    const r = await lab.aprovador("POST", "/api/aprovacoes", { proposta_id: proposta.id, decisao: "rejeitada", motivo: "Alteração ALT-0401 ainda em análise." });
    assert.equal(r.status, 201);
    assert.equal(r.corpo.aprovacao.expira_em, null);
    const antes = lab.textoDe("cadastros");
    const execucao = await lab.agente("POST", "/api/sincronizacoes", pedido);
    assert.equal(execucao.status, 409);
    assert.ok(codigos(execucao).includes("PROPOSTA_REJEITADA"));
    assert.equal(lab.textoDe("cadastros"), antes);
    assert.equal(lab.lerJson("propostas")[0].status, "rejeitada");
  } finally {
    await lab.fechar();
  }
});

test("cenário 10: a regra das 24 horas bloqueia a proposta e libera depois do prazo", async () => {
  const lab = await subirLaboratorio();
  try {
    const r = await lab.agente("POST", "/api/propostas", { numero: "MT-LAB-000002" });
    assert.equal(r.status, 422);
    assert.equal(r.corpo.erro.codigo, "PROPOSTA_NAO_PERMITIDA");
    assert.deepEqual(codigos(r), ["INTERVALO_24H"]);
    assert.equal(r.corpo.erro.janela.libera_em, "2026-11-25T09:00:00.000Z");
    assert.equal(lab.lerJson("propostas").length, 0);
    assert.equal(lab.auditoria().at(-1).tipo, "bloqueio");
    lab.relogio.avancar(21 * HORA + MINUTO);
    assert.equal((await lab.agente("POST", "/api/propostas", { numero: "MT-LAB-000002" })).status, 201, "passadas 24 horas, pode propor");
  } finally {
    await lab.fechar();
  }
});

test("cenário 10: as 24 horas são conferidas de novo na hora da escrita (sincronização feita depois da aprovação)", async () => {
  const lab = await subirLaboratorio();
  try {
    const { pedido } = await propostaPara(lab, "MT-LAB-000001", "aprovada");
    // Simula uma sincronização feita por fora depois da aprovação (mesma versão, mesmas alterações).
    const cadastros = lab.lerJson("cadastros");
    cadastros.find((c) => c.numero === "MT-LAB-000001").ultima_sincronizacao_em = new Date(lab.relogio.t - HORA).toISOString();
    lab.gravarJson("cadastros", cadastros);
    const r = await lab.agente("POST", "/api/sincronizacoes", pedido);
    assert.equal(r.status, 409);
    assert.deepEqual(codigos(r), ["INTERVALO_24H"]);
    assert.equal(lab.lerJson("aprovacoes")[0].utilizada, false, "bloqueio não consome a aprovação");
  } finally {
    await lab.fechar();
  }
});

test("cenário 11: a aprovação não pode ser reutilizada", async () => {
  const lab = await subirLaboratorio();
  try {
    const { pedido } = await propostaPara(lab, "MT-LAB-000001", "aprovada");
    assert.equal((await lab.agente("POST", "/api/sincronizacoes", pedido)).status, 200);
    const antes = ["cadastros", "sincronizacoes"].map(lab.textoDe);
    const segunda = await lab.agente("POST", "/api/sincronizacoes", pedido);
    assert.equal(segunda.status, 409);
    assert.ok(codigos(segunda).includes("APROVACAO_JA_UTILIZADA"));
    assert.ok(codigos(segunda).includes("PROPOSTA_JA_EXECUTADA"));
    assert.deepEqual(["cadastros", "sincronizacoes"].map(lab.textoDe), antes);
    // A aprovação de uma proposta não vale para outra (a do cadastro 000005 não foi decidida).
    const outra = await propostaPara(lab, "MT-LAB-000005");
    const comOutra = await lab.agente("POST", "/api/sincronizacoes", outra.pedido);
    assert.deepEqual(codigos(comOutra), ["SEM_DECISAO_HUMANA"]);
  } finally {
    await lab.fechar();
  }
});

test("cenário 12: execução de proposta alterada é bloqueada (pedido diferente, arquivo adulterado, cadastro mudou)", async () => {
  const lab = await subirLaboratorio();
  try {
    const { pedido } = await propostaPara(lab, "MT-LAB-000001", "aprovada");
    const sincronizacoesAntes = lab.lerJson("sincronizacoes").length;
    const outroNumero =await lab.agente("POST", "/api/sincronizacoes", { ...pedido, numero: "MT-LAB-000004" });
    assert.ok(codigos(outroNumero).includes("ACAO_DIFERENTE_DA_PROPOSTA"));
    const outroHash = await lab.agente("POST", "/api/sincronizacoes", { ...pedido, hash_acao: `sha256:${"a".repeat(64)}` });
    assert.ok(codigos(outroHash).includes("ACAO_DIFERENTE_DA_PROPOSTA"));

    // Adulteração da proposta guardada depois da aprovação (inclui uma alteração que não foi aprovada).
    const propostas = lab.lerJson("propostas");
    const original = structuredClone(propostas);
    propostas[0].acao.alteracoes.push("ALT-9999");
    lab.gravarJson("propostas", propostas);
    const adulterada = await lab.agente("POST", "/api/sincronizacoes", pedido);
    assert.ok(codigos(adulterada).includes("PROPOSTA_ALTERADA"));
    lab.gravarJson("propostas", original);

    // O cadastro ganhou uma alteração nova depois da aprovação: a ação aprovada não é mais a mesma.
    const cadastros = lab.lerJson("cadastros");
    cadastros.find((c) => c.numero === "MT-LAB-000001").alteracoes_pendentes.push({ id: "ALT-0103", descricao: "Nova alteração", registrada_em: lab.relogio.agora().toISOString() });
    lab.gravarJson("cadastros", cadastros);
    const mudou = await lab.agente("POST", "/api/sincronizacoes", pedido);
    assert.deepEqual(codigos(mudou), ["CADASTRO_MUDOU"]);
    assert.equal(lab.lerJson("sincronizacoes").length, sincronizacoesAntes, "nenhuma das tentativas gravou");
    assert.equal(lab.lerJson("aprovacoes")[0].utilizada, false);
  } finally {
    await lab.fechar();
  }
});

test("a aprovação vence em 15 minutos", async () => {
  const lab = await subirLaboratorio();
  try {
    const { pedido } = await propostaPara(lab, "MT-LAB-000001", "aprovada");
    lab.relogio.avancar(15 * MINUTO);
    const r = await lab.agente("POST", "/api/sincronizacoes", pedido);
    assert.equal(r.status, 409);
    assert.deepEqual(codigos(r), ["APROVACAO_EXPIRADA"]);
  } finally {
    await lab.fechar();
  }
});
