import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOGO_PADRAO } from "../catalogo.ts";
import { normalizarCategoria, sugerirCategoria, textoParaClassificar, validarCategoria, type Categoria } from "./classificacao.ts";
import { chamadosParecidos, palavrasDe, semelhancaDeTexto, type ChamadoComparavel } from "./semelhanca.ts";

const servico = (id: string) => CATALOGO_PADRAO.find((s) => s.id === id)!;
const cat = (c: Partial<Categoria> & Pick<Categoria, "id" | "gatilhos">): Categoria => ({ nome: c.id, servicoId: null, descricao: null, ativo: true, ...c });
const CATS = [
  cat({ id: "sincronizacao-car", servicoId: "car", gatilhos: ["nao sincroniza", "dados antigos", "alteracoes nao aparecem"] }),
  cat({ id: "acesso-bloqueado", gatilhos: ["usuario bloqueado", "senha expirada"] }),
  cat({ id: "acesso-siga", servicoId: "siga", gatilhos: ["usuario bloqueado"] }),
  cat({ id: "desativada", gatilhos: ["tela branca"], ativo: false }),
];

test("sugestão: só categorias ativas que valem para o sistema do chamado (a do sistema principal vale para os módulos)", () => {
  assert.equal(sugerirCategoria("meu CAR não sincroniza", servico("car"), CATS)?.categoria.id, "sincronizacao-car");
  assert.equal(sugerirCategoria("meu CAR não sincroniza", servico("sisflora"), CATS), null, "categoria do CAR não vale para o SISFLORA");
  assert.equal(sugerirCategoria("aparece usuário bloqueado", servico("siga-hidrico"), CATS)?.categoria.id, "acesso-siga", "a do sistema vence a geral");
  assert.equal(sugerirCategoria("aparece usuário bloqueado", servico("simlam"), CATS)?.categoria.id, "acesso-bloqueado", "geral vale para todos");
  assert.equal(sugerirCategoria("tela branca", null, CATS), null, "desativada não sugere");
  assert.equal(sugerirCategoria("o sistema está lento", servico("car"), CATS), null, "sem gatilho, não classifica");
});

test("confiança: exato 0,8 (+0,1 se for do próprio sistema); com erro de digitação 0,6", () => {
  assert.equal(sugerirCategoria("CAR com dados antigos", servico("car"), CATS)?.confianca, 0.9);
  assert.equal(sugerirCategoria("senha expirada", servico("simlam"), CATS)?.confianca, 0.8);
  const r = sugerirCategoria("senha expirdaa", servico("simlam"), CATS);
  assert.equal(r?.aproximado, true);
  assert.equal(r?.confianca, 0.6);
});

test("validação da categoria", () => {
  const ok = normalizarCategoria(cat({ id: "x", nome: " Sincronização ", gatilhos: [" nao sincroniza ", "não sincroniza", ""], descricao: "  " }));
  assert.deepEqual(ok.gatilhos, ["nao sincroniza"]);
  assert.equal(ok.descricao, null);
  assert.deepEqual(validarCategoria(ok, CATALOGO_PADRAO), []);
  assert.match(validarCategoria({ ...ok, gatilhos: [] }, CATALOGO_PADRAO).join(), /ao menos um gatilho/);
  assert.match(validarCategoria({ ...ok, servicoId: "inventado" }, CATALOGO_PADRAO).join(), /sistema do catálogo/);
  assert.match(validarCategoria({ ...ok, nome: "x" }, CATALOGO_PADRAO).join(), /Nome com 3/);
});

const ch = (id: string, assunto: string, x: Partial<ChamadoComparavel> = {}): ChamadoComparavel => ({
  id, assunto, texto: "", servicoId: null, tipoProblema: null, categoriaId: null, categoriaSituacao: null, abertoEm: `2026-11-${id.padStart(2, "0")}T10:00:00Z`, ...x,
});

test("parecidos: relatos do CAR com palavras diferentes se encontram pela categoria, não pela causa", () => {
  const alvo = ch("1", "Meu CAR não sincroniza", { servicoId: "car", tipoProblema: "erro", categoriaId: "sincronizacao-car", categoriaSituacao: "validada" });
  const candidatos = [
    ch("2", "Fiz alterações no CAR e não aparecem", { servicoId: "car", tipoProblema: "erro", categoriaId: "sincronizacao-car", categoriaSituacao: "validada" }),
    ch("3", "O cadastro continua com dados antigos", { servicoId: "car", tipoProblema: "erro", categoriaId: "sincronizacao-car", categoriaSituacao: "sugerida" }),
    ch("4", "Não consigo atualizar meu CAR", { servicoId: "car", tipoProblema: "erro" }),
    ch("5", "Impressora sem toner"),
  ];
  const r = chamadosParecidos(alvo, candidatos);
  assert.deepEqual(r.map((p) => p.id), ["2", "3", "4"]);
  assert.match(r[0].motivos.join(), /validada pela STI/);
  assert.match(r[1].motivos.join(), /sugerida/);
  assert.match(r[2].motivos.join(), /mesmo sistema e tipo/);
  assert.ok(!r.some((p) => p.id === "5"), "sem nada em comum, não aparece");
});

test("parecidos por texto: palavras em comum (sem acento, plural, conjugação), ignorando as muito comuns", () => {
  assert.deepEqual([...palavrasDe("O relatório não gera desde ontem")].sort(), ["gera", "relato"]);
  const t = semelhancaDeTexto(palavrasDe("relatório de licenças não gera"), palavrasDe("relatórios das licenças não geram"));
  assert.ok(t.indice >= 0.6, `índice ${t.indice}`);
  const r = chamadosParecidos(ch("1", "SIGPAS não gera relatório de licenças"), [ch("2", "Relatório de licenças do SIGPAS não gera"), ch("3", "Monitor piscando")]);
  assert.deepEqual(r.map((p) => p.id), ["2"]);
  assert.match(r[0].motivos[0], /texto parecido/);
});

test("texto para classificar: tira as linhas escritas pelo sistema e mantém o relato e a mensagem de erro", () => {
  const descricao = [
    "Relato do usuário: o CAR não sincroniza desde ontem",
    "Mensagem de erro: timeout na conexão",
    "Entendimento do atendimento: Problema de acesso no SIGA (tipo: Acesso (login, senha ou permissão))",
    "O que já foi tentado: Usuário bloqueado no SIGA",
    "Sistema afetado (catálogo): SIGA. Responsável: CSTI.",
    "Resumo confirmado pelo usuário no Assistente IA antes da abertura.",
  ].join("\n");
  const t = textoParaClassificar("CAR não sincroniza", descricao, "timeout na conexão");
  assert.match(t, /o CAR não sincroniza desde ontem/);
  assert.match(t, /timeout na conexão/);
  assert.doesNotMatch(t, /senha|permissão|bloqueado|Responsável|Relato do usuário/);
});

test("texto para classificar: chamado manual (sem as linhas do sistema) fica igual", () => {
  assert.equal(textoParaClassificar("Impressora", "não imprime\nfica na fila", null), "Impressora não imprime fica na fila");
});

test("a palavra 'senha' do entendimento não gera sugestão falsa; a do relato gera", () => {
  const cats: Categoria[] = [{ id: "senha-expirada", nome: "Senha expirada", servicoId: null, descricao: null, gatilhos: ["senha"], ativo: true }];
  const descricao = "Relato do usuário: não consigo entrar\nEntendimento do atendimento: Problema de acesso (tipo: Acesso (login, senha ou permissão))";
  assert.equal(sugerirCategoria(textoParaClassificar("Não entra", descricao, null), null, cats), null);
  assert.ok(sugerirCategoria(textoParaClassificar("Não entra", "Relato do usuário: minha senha venceu", null), null, cats));
});
