import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CATALOGO_PADRAO,
  assuntoComServico,
  combinarServico,
  distancia,
  gerarId,
  identificarServico,
  limparTermos,
  montarEsclarecimento,
  resumoServico,
  validarServico,
  type Servico,
} from "./catalogo.ts";
import { classificar } from "./roteamento.ts";

const id = (frase: string, catalogo = CATALOGO_PADRAO) => identificarServico(frase, catalogo)?.servico.id ?? null;
const servico = (sid: string) => CATALOGO_PADRAO.find((s) => s.id === sid)!;

test("distância de edição conta a troca de letras vizinhas como um erro", () => {
  assert.equal(distancia("sisflroa", "sisflora"), 1);
  assert.equal(distancia("simlan", "simlam"), 1);
  assert.equal(distancia("internet", "interno"), 2);
  assert.equal(distancia("abc", "abc"), 0);
});

test("reconhece o serviço mesmo com erro de digitação ou palavra separada", () => {
  const casos: [string, string][] = [
    ["sisflroa nao abre", "sisflora"],
    ["simlan fora do ar", "simlam"],
    ["o internt caiu", "rede"],
    ["o computadr esquentou", "equipamento"],
    ["sis flora travou", "sisflora"],
    ["erro no siga licensiamento", "siga-licenciamento"],
  ];
  for (const [frase, esperado] of casos) {
    const r = identificarServico(frase, CATALOGO_PADRAO);
    assert.equal(r?.servico.id, esperado, frase);
    assert.equal(r?.aproximado, true, frase);
  }
});

test("reconhece expressões populares, sem o nome do sistema", () => {
  assert.equal(id("não consigo emitir licença ambiental"), "siga-licenciamento");
  assert.equal(id("preciso de uma outorga de água"), "siga-hidrico");
  assert.equal(id("quero a segunda via da guia"), "siga-arrecadacao");
  assert.equal(id("cadastro da fazenda com pendência"), "car");
  assert.equal(id("guia florestal não emite"), "sisflora");
});

test("não confunde: verbo 'siga', 'usuário interno', 'carregar' e palavras curtas", () => {
  assert.equal(id("siga os passos do manual"), null);
  assert.equal(id("usuário interno sem acesso ao sistema"), null);
  assert.equal(id("a página demora a carregar"), null);
  assert.equal(id("o cat não abre"), null, "palavras de até 4 letras só valem exatas");
});

test("precedência igual à das regras: CAR, sistema nomeado, rede, equipamento", () => {
  assert.equal(id("meu computador não abre o SIGA"), "siga");
  assert.equal(id("erro no CAR pelo notebook"), "car");
  assert.equal(id("o computador está sem internet"), "rede");
});

test("módulo citado vence o sistema principal", () => {
  assert.equal(id("não consigo entrar no SIGA"), "siga");
  assert.equal(id("não consigo emitir licença ambiental no SIGA"), "siga-licenciamento");
  assert.equal(id("SIGA-Hídrico com erro"), "siga-hidrico");
});

test("serviço desativado pela STI não é reconhecido", () => {
  const semSimlam = CATALOGO_PADRAO.map((s) => (s.id === "simlam" ? { ...s, ativo: false } : s));
  assert.equal(id("SIMLAM fora do ar", semSimlam), null);
});

test("sem dizer o sistema, pergunta qual, com as opções que o perfil vê e a saída 'Outro sistema'", () => {
  const externo = montarEsclarecimento(CATALOGO_PADRAO, null, "externo")!;
  assert.equal(externo.alvo, "sistema");
  assert.deepEqual(externo.opcoes.map((o) => o.id), ["car", "siga", "simlam", "sisflora", "outro"]);
  const interno = montarEsclarecimento(CATALOGO_PADRAO, null, "servidor")!;
  assert.ok(interno.opcoes.some((o) => o.id === "sigpas"), "o SIGPAS aparece para o usuário interno");
});

test("sistema com módulos: pergunta do catálogo com os 5 módulos e 'Não sei o módulo'", () => {
  const e = montarEsclarecimento(CATALOGO_PADRAO, servico("siga"), "externo")!;
  assert.equal(e.alvo, "siga");
  assert.equal(e.pergunta, "Em qual módulo do SIGA?");
  assert.deepEqual(e.opcoes.map((o) => o.id), ["siga-licenciamento", "siga-hidrico", "siga-fiscalizacao", "siga-responsabilizacao", "siga-arrecadacao", "siga"]);
  assert.equal(e.opcoes.at(-1)?.rotulo, "Não sei o módulo");
  assert.equal(montarEsclarecimento(CATALOGO_PADRAO, servico("simlam"), "externo"), null, "sem módulos, nada a perguntar");
  assert.equal(resumoServico(CATALOGO_PADRAO, servico("siga"), "externo")?.modulos, 5);
});

test("IA × catálogo: módulo mais específico, precedência maior e código inválido", () => {
  const local = (frase: string) => identificarServico(frase, CATALOGO_PADRAO);
  assert.equal(combinarServico("siga", local("erro no siga licenciamento"), CATALOGO_PADRAO)?.id, "siga-licenciamento");
  assert.equal(combinarServico("equipamento", local("meu computador não abre o SIGA"), CATALOGO_PADRAO)?.id, "siga");
  assert.equal(combinarServico("inventado", local("SIMLAM fora do ar"), CATALOGO_PADRAO)?.id, "simlam");
  assert.equal(combinarServico("sisflora", null, CATALOGO_PADRAO)?.id, "sisflora");
  assert.equal(combinarServico(null, null, CATALOGO_PADRAO), null);
});

test("assunto do chamado leva o nome do sistema, sem repetir", () => {
  assert.equal(assuntoComServico("Erro ao emitir licença", servico("siga-licenciamento")), "SIGA - Licenciamento: Erro ao emitir licença");
  assert.equal(assuntoComServico("Erro no SIGA Licenciamento", servico("siga-licenciamento")), "Erro no SIGA Licenciamento");
  assert.equal(assuntoComServico("Computador não liga", servico("equipamento")), "Computador não liga");
});

test("código do serviço novo vem do nome e é único", () => {
  assert.equal(gerarId("SIGA - Licenciamento", []), "siga-licenciamento");
  assert.equal(gerarId("SEI", ["sei"]), "sei-2");
  assert.equal(gerarId("Portal do Cidadão", []), "portal-do-cidadao");
});

test("termos: sem vazios nem repetidos (com ou sem acento)", () => {
  assert.deepEqual(limparTermos([" licença ", "licenca", "", "x", "emitir  guia"]), ["licença", "emitir guia"]);
});

test("validação da tela: catálogo inicial ok e regras que barram erros", () => {
  for (const s of CATALOGO_PADRAO) assert.deepEqual(validarServico(s, CATALOGO_PADRAO), [], s.id);
  const base: Servico = { ...servico("simlam") };
  const erros = (s: Partial<Servico>) => validarServico({ ...base, ...s }, CATALOGO_PADRAO).join(" | ");
  assert.match(erros({ grupo: "siga-hidrico" }), /não pode ser um módulo/);
  assert.match(erros({ grupo: "nao-existe" }), /não existe/);
  assert.match(erros({ dadosObrigatorios: ["rp"] }), /RP só vale para equipamento/);
  assert.match(erros({ sinonimos: [], expressoes: [] }), /ao menos um sinônimo/);
  assert.match(erros({ acoes: [] }), /sem saída/);
  assert.match(erros({ acoes: ["abrir_chamado", "solicitar_sincronizacao_car"] }), /não serve para este tipo/);
  assert.match(erros({ publico: [] }), /ao menos um perfil/);
  assert.match(validarServico({ ...servico("car"), acoes: [] }, CATALOGO_PADRAO).join(), /ao menos uma ação para o CAR/);
  assert.match(validarServico({ ...servico("siga"), grupo: "simlam" }, CATALOGO_PADRAO).join(), /tem módulos/);
});

test("regras locais: falar de sistema sem dizer qual também é 'sistemas' (o atendimento pergunta)", () => {
  for (const frase of ["Fiz alterações e não aparecem", "O sistema da fazenda está dando erro", "deu erro na hora de salvar"]) {
    assert.equal(classificar(frase).intencao, "sistemas", frase);
  }
  assert.equal(classificar("preciso de uma cadeira nova").intencao, "desconhecido");
});
