// Gera o script de DADOS FICTÍCIOS para a apresentação (compacto: o banco monta as linhas).
// Uso: node scripts/apresentacao/gerar.ts <base ISO em UTC>  → escreve carga.sql, remover.sql e esperado.json nesta pasta
import { writeFileSync } from "node:fs";
import { join } from "node:path";
const PASTA = import.meta.dirname;
import { CATALOGO_PADRAO, assuntoComServico, gerarId, type Servico } from "../../src/lib/catalogo.ts";
import { descricaoDoChamado, entendimentoPorRegras, TIPOS_PROBLEMA, type TipoProblema } from "../../src/lib/chamado-preparado.ts";
import { normalizarCategoria, sugerirCategoria, textoParaClassificar, validarCategoria, type Categoria } from "../../src/lib/analise/classificacao.ts";
import { SETORES } from "../../src/lib/setores.ts";

const BASE = new Date(process.argv[2] ?? new Date().toISOString());
BASE.setUTCSeconds(0, 0);
const MIN = 60_000, HORA = 60 * MIN, DIA = 24 * HORA;

// Aleatório com semente: o mesmo script sai sempre igual.
let semente = 20261122;
const rnd = () => { semente |= 0; semente = (semente + 0x6d2b79f5) | 0; let t = Math.imul(semente ^ (semente >>> 15), 1 | semente); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const escolher = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
const normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
const q = (s: string | null) => (s === null ? "null" : `'${s.replace(/'/g, "''")}'`);

// Contas de demonstração (nomes fictícios, já existentes em produção).
const CONTAS = {
  e: { id: "b8b74a11-3c0e-4695-b026-4c019068a20d", nome: "Carlos Lima (Consultor Ambiental)", perfil: "externo" },
  s: { id: "f1820b02-991d-4afd-a4fb-f29daf81b33c", nome: "Beatriz Rocha (Servidora SEMA)", perfil: "servidor" },
};
const STI = { id: "d53d23a2-43dd-4cbb-81fb-21e620b8eb09", nome: "Ana Souza (STI SEMA)" };
const servico = (id: string) => CATALOGO_PADRAO.find((s) => s.id === id)!;

// ---------------- Categorias de exemplo (aprovadas) ----------------
type Def = { nome: string; servicoId: string; descricao: string; gatilhos: string[] };
const DEFS: Def[] = [
  { nome: "Falha na sincronização do CAR", servicoId: "car", descricao: "Cadastro enviado ou retificado que não atualiza na base estadual.", gatilhos: ["nao sincroniza", "sincronizacao", "dados antigos", "alteracoes nao aparecem"] },
  { nome: "Erro na retificação do CAR", servicoId: "car", descricao: "Retificação que não conclui, trava ou tem a geometria rejeitada.", gatilhos: ["retificacao", "retificar", "geometria invalida"] },
  { nome: "Usuário bloqueado ou senha expirada (SIGA)", servicoId: "siga", descricao: "Acesso ao SIGA ou a um módulo bloqueado, senha expirada ou perfil desatualizado.", gatilhos: ["usuario bloqueado", "senha expirada", "senha expirou", "bloqueado", "nao consigo entrar"] },
  { nome: "Erro ao emitir licença (SIGA)", servicoId: "siga", descricao: "Licença aprovada que não é emitida ou não gera o documento.", gatilhos: ["emitir a licenca", "emissao da licenca", "nao gera o pdf", "erro ao gerar"] },
  { nome: "Guia florestal não emitida (SISFLORA)", servicoId: "sisflora", descricao: "Guia de transporte florestal recusada ou não emitida.", gatilhos: ["guia nao emitida", "emitir a guia", "emite a guia", "guia florestal"] },
  { nome: "Lentidão ou indisponibilidade do SIMLAM", servicoId: "simlam", descricao: "SIMLAM lento, fora do ar ou abrindo em branco.", gatilhos: ["lento", "lentidao", "fora do ar", "nao abre", "demora"] },
  { nome: "Impressora travada ou sem toner", servicoId: "equipamento", descricao: "Impressora sem toner, atolando papel ou com erro.", gatilhos: ["impressora", "toner", "atolando", "nao imprime"] },
  { nome: "Sem internet ou rede no setor", servicoId: "rede", descricao: "Setor ou sala sem internet, rede caída ou Wi-Fi sem conexão.", gatilhos: ["sem internet", "internet", "rede caiu", "wifi"] },
];
const ids: string[] = [];
const CATS: Categoria[] = DEFS.map((d) => {
  const c = normalizarCategoria({ id: gerarId(d.nome, ids), nome: d.nome, servicoId: d.servicoId, descricao: d.descricao, gatilhos: d.gatilhos, ativo: true });
  ids.push(c.id);
  const erros = validarCategoria(c, CATALOGO_PADRAO);
  if (erros.length) throw new Error(`${d.nome}: ${erros.join(" ")}`);
  return c;
});

// ---------------- Procedimentos de exemplo (aprovados, marcados) ----------------
const FONTE = "Exemplo para apresentação – não é POP oficial";
const PROCS = [
  { id: "00000000-0000-4000-a000-000000000001", servicoId: "siga", titulo: "EXEMPLO (apresentação): usuário bloqueado ou senha expirada no SIGA", gatilhos: ["usuario bloqueado", "senha expirada"], passos: ["Aguarde 30 minutos: o bloqueio por tentativas erradas é liberado automaticamente.", "Na tela de entrada do SIGA, use “Esqueci minha senha” e siga o link enviado ao seu e-mail.", "Entre com a nova senha. Se continuar bloqueado, toque em “Não resolveu” para abrir o chamado."] },
  { id: "00000000-0000-4000-a000-000000000002", servicoId: "sisflora", titulo: "EXEMPLO (apresentação): guia florestal não emitida no SISFLORA", gatilhos: ["guia nao emitida", "emitir a guia"], passos: ["Confira se o saldo do pátio é suficiente para o volume da guia.", "Verifique se a licença do empreendimento está válida.", "Tente emitir de novo depois de 15 minutos. Se a mensagem continuar, toque em “Não resolveu”."] },
  { id: "00000000-0000-4000-a000-000000000003", servicoId: "simlam", titulo: "EXEMPLO (apresentação): SIMLAM lento ou não abre", gatilhos: ["lento", "lentidao", "nao abre"], passos: ["Feche as abas do SIMLAM e abra de novo numa janela anônima do navegador.", "Use o Google Chrome ou o Firefox atualizados.", "Teste outro site: se tudo estiver lento, o problema pode ser a sua conexão."] },
];

// ---------------- Modelos de relato por categoria ----------------
type Modelo = { assunto: string; relato: string; msg: string | null; tipo: TipoProblema };
const MODELOS: Modelo[][] = [
  [
    { assunto: "CAR não sincroniza após o envio", relato: "Enviei o cadastro há dois dias e o CAR não sincroniza: continuam aparecendo os dados antigos.", msg: "Falha na sincronização: tempo esgotado", tipo: "erro" },
    { assunto: "Alterações do CAR não aparecem", relato: "Enviei as alterações do cadastro e as alterações não aparecem na consulta do imóvel.", msg: null, tipo: "erro" },
    { assunto: "Erro de sincronização no CAR", relato: "Ao abrir o recibo aparece erro de sincronização e o status do cadastro não muda.", msg: "Erro 504 ao sincronizar com a base estadual", tipo: "erro" },
    { assunto: "CAR com dados antigos da reserva legal", relato: "O CAR mostra dados antigos da reserva legal mesmo depois do envio confirmado.", msg: null, tipo: "erro" },
    { assunto: "Sincronização do CAR parada", relato: "A sincronização do CAR está parada desde ontem e nenhum cadastro atualiza.", msg: "Sincronização pendente", tipo: "erro" },
  ],
  [
    { assunto: "Não consigo retificar o CAR", relato: "Quando tento retificar o CAR, o botão de enviar fica desabilitado.", msg: null, tipo: "erro" },
    { assunto: "Erro ao enviar a retificação do CAR", relato: "Na etapa final da retificação aparece uma mensagem de erro e o envio não conclui.", msg: "Não foi possível concluir a retificação", tipo: "erro" },
    { assunto: "Retificação do CAR travada", relato: "A retificação ficou travada em análise e não consigo editar o cadastro.", msg: null, tipo: "erro" },
    { assunto: "Geometria rejeitada na retificação", relato: "Ao importar o arquivo da área na retificação, o sistema rejeita a geometria.", msg: "Geometria inválida: polígono com auto-interseção", tipo: "erro" },
    // A regra sugere "sincronização" (palavra "não sincroniza"); a STI corrige para "retificação".
    { assunto: "Mapa não sincroniza na edição do CAR", relato: "Editei o perímetro do imóvel e o mapa não sincroniza com o arquivo que enviei.", msg: null, tipo: "erro" },
  ],
  [
    { assunto: "Usuário bloqueado", relato: "Errei a senha algumas vezes e agora aparece usuário bloqueado.", msg: "Usuário bloqueado", tipo: "acesso" },
    { assunto: "Senha expirada", relato: "Ao entrar aparece que a senha expirou e o link de troca não chega no e-mail.", msg: "Senha expirada", tipo: "acesso" },
    { assunto: "Não consigo entrar no sistema", relato: "Não consigo entrar: a tela volta para o login sem nenhuma mensagem.", msg: null, tipo: "acesso" },
    { assunto: "Acesso bloqueado após troca de lotação", relato: "Meu acesso ao módulo foi bloqueado depois da troca de lotação.", msg: null, tipo: "acesso" },
  ],
  [
    { assunto: "Erro ao emitir a licença", relato: "Na hora de emitir a licença o sistema mostra erro e o PDF não sai.", msg: "Erro ao gerar documento", tipo: "erro" },
    { assunto: "Licença aprovada não gera o PDF", relato: "A licença foi aprovada, mas o sistema não gera o PDF para assinatura.", msg: null, tipo: "erro" },
    { assunto: "Emissão da licença não conclui", relato: "A emissão da licença fica carregando e não conclui.", msg: null, tipo: "erro" },
    { assunto: "Taxa paga e licença não liberada", relato: "Paguei a taxa e a emissão da licença continua pendente.", msg: null, tipo: "erro" },
    // Sem palavra-chave: a STI classifica direto.
    { assunto: "Documento da licença com dados trocados", relato: "O documento saiu com o nome de outro empreendimento no cabeçalho.", msg: null, tipo: "erro" },
  ],
  [
    { assunto: "Guia florestal não emitida", relato: "Tento emitir a guia de transporte e aparece guia não emitida, sem explicar o motivo.", msg: "Guia não emitida", tipo: "erro" },
    { assunto: "Erro de saldo ao emitir a guia", relato: "Ao emitir a guia o SISFLORA retorna erro de saldo do produto.", msg: "Saldo insuficiente para o produto", tipo: "erro" },
    { assunto: "SISFLORA não emite a guia", relato: "O SISFLORA não emite a guia depois que atualizei o pátio.", msg: null, tipo: "erro" },
  ],
  [
    { assunto: "SIMLAM muito lento", relato: "O SIMLAM está muito lento para abrir os processos: cada tela demora vários minutos.", msg: null, tipo: "lentidao" },
    { assunto: "SIMLAM fora do ar", relato: "O SIMLAM está fora do ar desde o início da manhã.", msg: "Serviço indisponível", tipo: "indisponivel" },
    { assunto: "SIMLAM não abre", relato: "O SIMLAM não abre: a página fica em branco.", msg: null, tipo: "indisponivel" },
    { assunto: "Lentidão ao anexar documentos no SIMLAM", relato: "A lentidão ao anexar documentos no SIMLAM está atrasando os protocolos.", msg: null, tipo: "lentidao" },
  ],
  [
    { assunto: "Impressora sem toner", relato: "A impressora do setor está sem toner e não imprime.", msg: null, tipo: "equipamento" },
    { assunto: "Impressora atolando papel", relato: "A impressora está atolando papel em toda impressão.", msg: null, tipo: "equipamento" },
    { assunto: "Impressora não imprime", relato: "Mando imprimir e a impressora não imprime: o documento fica na fila.", msg: null, tipo: "equipamento" },
    { assunto: "Impressora travada com erro", relato: "A impressora travou com a luz vermelha piscando.", msg: "Erro 50.4", tipo: "equipamento" },
  ],
  [
    { assunto: "Sem internet no setor", relato: "O setor inteiro está sem internet desde as 9h.", msg: null, tipo: "rede" },
    { assunto: "Rede caiu na coordenadoria", relato: "A rede caiu na coordenadoria e ninguém acessa os sistemas.", msg: null, tipo: "rede" },
    { assunto: "Wi-Fi da sala de reuniões não conecta", relato: "O wifi da sala de reuniões não conecta em nenhum notebook.", msg: null, tipo: "rede" },
    { assunto: "Internet oscilando no 2º andar", relato: "A internet está caindo várias vezes ao dia no 2º andar.", msg: null, tipo: "rede" },
  ],
];
const SOLUCOES: string[][] = [
  ["Fila de sincronização liberada após falha no serviço de integração; cadastro atualizado e conferido com o usuário.", "Sincronização reprocessada na base estadual; dados do imóvel atualizados."],
  ["Geometria corrigida pelo usuário com orientação da equipe; retificação enviada.", "Retificação destravada e devolvida para edição."],
  ["Usuário desbloqueado e senha redefinida.", "Perfil de acesso atualizado após a troca de lotação."],
  ["Modelo do documento corrigido; licença emitida.", "Pagamento conciliado; emissão liberada."],
  ["Saldo do pátio conciliado; guia emitida.", "Cadastro do produto ajustado; emissão normalizada."],
  ["Servidor de aplicação reiniciado; tempo de resposta normalizado.", "Índice do banco recriado; lentidão resolvida."],
  ["Toner substituído e impressora testada.", "Rolo de tração limpo; impressora testada.", "Impressora reinstalada na rede."],
  ["Switch do andar reiniciado; conexão restabelecida.", "Ponto de acesso Wi-Fi substituído.", "Link da operadora normalizado após acionamento pela INFRA."],
];
const PROC_DA_CATEGORIA: (number | null)[] = [null, null, 0, null, 1, 2, null, null];

// Quantidade, sistemas, quem abre (fração de externo), mediana de resolução (horas) e picos (dias atrás).
const PLANO = [
  { n: 40, servicos: ["car"], externo: 0.65, mediana: 9, pico: { de: 19, ate: 24, n: 12 } },
  { n: 20, servicos: ["car"], externo: 0.75, mediana: 10 },
  { n: 30, servicos: ["siga-licenciamento", "siga-hidrico", "siga-fiscalizacao", "siga-arrecadacao"], externo: 0.3, mediana: 4 },
  { n: 24, servicos: ["siga-licenciamento"], externo: 0.6, mediana: 8 },
  { n: 22, servicos: ["sisflora"], externo: 0.8, mediana: 9 },
  { n: 28, servicos: ["simlam"], externo: 0.4, mediana: 5, pico: { de: 7, ate: 9, n: 9 } },
  { n: 22, servicos: ["equipamento"], externo: 0, mediana: 8 },
  { n: 14, servicos: ["rede"], externo: 0, mediana: 1.6 },
];

/** Momento de abertura: dia útil (sábado e domingo raros), 7h30–18h em Cuiabá, mais chamados nas semanas recentes. */
function momento(diasDe: number, diasAte: number): number {
  for (;;) {
    const d = diasDe + Math.floor(rnd() * (diasAte - diasDe + 1));
    const peso = 0.55 + 0.45 * (1 - d / 90);
    if (rnd() > peso) continue;
    const dia = new Date(BASE.getTime() - 4 * HORA - d * DIA); // data em Cuiabá
    const sem = dia.getUTCDay();
    if ((sem === 0 || sem === 6) && rnd() > 0.08) continue;
    const meiaNoiteLocal = Date.UTC(dia.getUTCFullYear(), dia.getUTCMonth(), dia.getUTCDate()) + 4 * HORA;
    const t = meiaNoiteLocal + (7.5 + rnd() * 10.5) * HORA;
    if (t < BASE.getTime() - 30 * MIN) return t;
  }
}

type Chamado = {
  n: number; cat: number; variante: number; perfil: "e" | "s"; aberto: number; assumido: number | null; aguardando: number | null;
  r1: number | null; reaberto: number | null; r2: number | null; sol1: string | null; sol2: string | null; rp: string | null;
  tentou: boolean; sugeridaSo: boolean; validado: number; fonte: "ia" | "regras"; perguntas: number;
};
type Variante = { i: number; cat: number; servicoId: string; modelo: Modelo; assunto: string; sugestao: { id: string; termo: string; confianca: number } | null };
const variantes: Variante[] = [];
const varianteDe = (cat: number, servicoId: string, modelo: Modelo): Variante => {
  let v = variantes.find((x) => x.cat === cat && x.servicoId === servicoId && x.modelo === modelo);
  if (!v) {
    const s = servico(servicoId);
    const assunto = assuntoComServico(modelo.assunto, s);
    const descricao = textoBase(cat, s, modelo, false);
    const sug = sugerirCategoria(textoParaClassificar(assunto, descricao, modelo.msg), s, CATS);
    v = { i: variantes.length + 1, cat, servicoId, modelo, assunto, sugestao: sug ? { id: sug.categoria.id, termo: sug.termo, confianca: sug.confianca } : null };
    variantes.push(v);
  }
  return v;
};
function textoBase(cat: number, s: Servico, m: Modelo, tentou: boolean): string {
  const p = PROC_DA_CATEGORIA[cat];
  return descricaoDoChamado({
    assunto: m.assunto, sistema: { id: s.id, nome: s.nome }, descricao: m.relato, mensagemErro: m.msg,
    entendimento: entendimentoPorRegras(m.tipo, s.nome, m.msg), tipo: m.tipo,
    tentativas: tentou && p !== null ? [PROCS[p].titulo] : [], setor: s.setor, equipe: s.equipe, prioridade: s.prioridade, prazoHoras: 0, rp: null,
  });
}

// ---------------- Chamados ----------------
const brutos: Omit<Chamado, "n">[] = [];
PLANO.forEach((pl, cat) => {
  for (let k = 0; k < pl.n; k++) {
    const noPico = pl.pico && k < pl.pico.n;
    const aberto = noPico ? momento(pl.pico!.de, pl.pico!.ate) : momento(0, 89);
    const perfil: "e" | "s" = rnd() < pl.externo ? "e" : "s";
    const servicoId = escolher(pl.servicos);
    const modelo = escolher(MODELOS[cat]);
    const v = varianteDe(cat, servicoId, modelo);
    const s = servico(servicoId);
    const prazo = s.prioridade === "urgente" ? 4 : 24;
    const idade = (BASE.getTime() - aberto) / HORA;
    const assumirEm = (0.15 + rnd() * 1.6) * (prazo === 4 ? 0.4 : 1);
    let dur = pl.mediana * Math.exp(0.55 * normal()) * (noPico ? 1.8 : 1);
    dur = Math.max(dur, assumirEm + 0.3);
    const c: Omit<Chamado, "n"> = {
      cat, variante: v.i, perfil, aberto, assumido: null, aguardando: null, r1: null, reaberto: null, r2: null, sol1: null, sol2: null,
      rp: cat === 6 ? String(100000 + Math.floor(rnd() * 899999)) : null,
      tentou: PROC_DA_CATEGORIA[cat] !== null && rnd() < 0.5, sugeridaSo: false, validado: 0,
      fonte: rnd() < 0.85 ? "ia" : "regras", perguntas: cat >= 6 ? 1 + Math.floor(rnd() * 2) : 1 + Math.floor(rnd() * 3),
    };
    if (idade > assumirEm) c.assumido = assumirEm;
    if (idade > dur) { c.r1 = dur; c.sol1 = escolher(SOLUCOES[cat]); }
    brutos.push(c);
  }
});
// Fila atual: 8 chamados das últimas horas (4 em análise e, mais recentes, 4 abertos), um de cada categoria.
[0, 2, 3, 5, 4, 6, 7, 1].forEach((cat, i) => {
  const pl = PLANO[cat];
  const servicoId = escolher(pl.servicos);
  const v = varianteDe(cat, servicoId, MODELOS[cat][i % MODELOS[cat].length]);
  const aberto = BASE.getTime() - (i < 4 ? 14 - i * 3 : 4.5 - (i - 4)) * HORA;
  const emAnalise = i < 4;
  brutos.push({
    cat, variante: v.i, perfil: rnd() < pl.externo ? "e" : "s", aberto, assumido: emAnalise ? 0.4 + rnd() * 0.8 : null, aguardando: null,
    r1: null, reaberto: null, r2: null, sol1: null, sol2: null, rp: cat === 6 ? String(100000 + Math.floor(rnd() * 899999)) : null,
    tentou: PROC_DA_CATEGORIA[cat] !== null && rnd() < 0.5, sugeridaSo: false, validado: 0, fonte: "ia", perguntas: 2,
  });
});
brutos.sort((a, b) => a.aberto - b.aberto);
const chamados: Chamado[] = brutos.map((c, i) => ({ ...c, n: 9001 + i }));
const idadeH = (c: Chamado) => (BASE.getTime() - c.aberto) / HORA;

// Aguardando terceiros: 4 chamados de CAR e SISFLORA de 3 a 12 dias atrás (dependem de integração externa).
chamados.filter((c) => (c.cat === 0 || c.cat === 4) && idadeH(c) > 72 && idadeH(c) < 288 && c.assumido !== null).slice(0, 4).forEach((c) => {
  c.r1 = null; c.sol1 = null; c.aguardando = c.assumido! + 2 + rnd() * 6;
});
// Reabertos: 6 resolvidos com mais de 5 dias.
chamados.filter((c) => c.r1 !== null && idadeH(c) > 144 && idadeH(c) < 45 * 24 && c.aguardando === null).filter((_, i) => i % 7 === 3).slice(0, 6).forEach((c, i) => {
  c.reaberto = c.r1! + 4 + rnd() * 40;
  if (i < 5) { c.r2 = c.reaberto + 2 + rnd() * 10; c.sol2 = "Problema voltou e foi corrigido de forma definitiva; usuário confirmou."; }
});
// Classificação: os 5 mais recentes com sugestão ficam só "sugerida" (para confirmar ao vivo); o resto a STI validou.
chamados.slice().reverse().filter((c) => c.r1 === null && c.aguardando === null && variantes[c.variante - 1].sugestao).slice(0, 5).forEach((c) => (c.sugeridaSo = true));
for (const c of chamados) {
  const limite = idadeH(c) - 0.05;
  c.validado = Math.min(limite, c.assumido ?? 0.3 + rnd() * 1.2);
}

// ---------------- Atendimentos do agente sem chamado ----------------
type Extra = { k: number; desfecho: string; perfil: "e" | "s"; servicoId: string; tipo: TipoProblema; proc: number | null; inicio: number; dur: number; fonte: "ia" | "regras"; perguntas: number };
const extras: Extra[] = [];
const extra = (desfecho: string, perfil: "e" | "s", servicoId: string, tipo: TipoProblema, proc: number | null, inicio: number, dur = 3 + rnd() * 8) =>
  extras.push({ k: extras.length + 1, desfecho, perfil, servicoId, tipo, proc, inicio, dur, fonte: rnd() < 0.85 ? "ia" : "regras", perguntas: 1 + Math.floor(rnd() * 3) });
for (let i = 0; i < 14; i++) extra("resolvido_procedimento", rnd() < 0.3 ? "e" : "s", escolher(PLANO[2].servicos), "acesso", 0, momento(0, 89));
for (let i = 0; i < 7; i++) extra("resolvido_procedimento", rnd() < 0.8 ? "e" : "s", "sisflora", "erro", 1, momento(0, 89));
for (let i = 0; i < 9; i++) extra("resolvido_procedimento", rnd() < 0.4 ? "e" : "s", "simlam", "lentidao", 2, momento(0, 89));
for (let i = 0; i < 8; i++) extra("orientado", "e", "equipamento", "equipamento", null, momento(0, 89));
for (let i = 0; i < 6; i++) extra("orientado", "e", "rede", "rede", null, momento(0, 89));
for (let i = 0; i < 10; i++) extra("cancelado", rnd() < 0.5 ? "e" : "s", escolher(["car", "siga-licenciamento", "sisflora", "simlam"]), escolher(["erro", "duvida"] as TipoProblema[]), null, momento(0, 89));
for (let i = 0; i < 3; i++) extra("em_andamento", "s", escolher(["siga-hidrico", "simlam"]), "erro", null, momento(3, 40)); // parados há dias: abandonados
for (let i = 0; i < 3; i++) extra("em_andamento", "e", "car", "erro", null, BASE.getTime() - (20 + rnd() * 120) * MIN, 2);
const intencao = (id: string) => (id === "car" ? "pop_car" : id === "equipamento" ? "hardware" : id === "rede" ? "infraestrutura" : "sistemas");

// ---------------- SQL ----------------
const minAtras = (t: number) => Math.round((BASE.getTime() - t) / MIN);
const minDepois = (h: number | null) => (h === null ? "null" : String(Math.round(h * 60)));
const linhasVar = variantes.map((v) => {
  const s = servico(v.servicoId);
  const m = v.modelo;
  const entendimento = `${entendimentoPorRegras(m.tipo, s.nome, m.msg)} (tipo: ${TIPOS_PROBLEMA[m.tipo]})`;
  return `(${v.i},${q(CATS[v.cat].id)},${q(v.servicoId)},${q(v.assunto)},${q(m.relato)},${q(m.msg)},${q(m.tipo)},${q(entendimento)},${q(`Sistema afetado (catálogo): ${s.nome}. Responsável: ${SETORES[s.setor].sigla}.`)},${q(s.setor)},${q(s.prioridade)},${q(PROC_DA_CATEGORIA[v.cat] === null ? null : PROCS[PROC_DA_CATEGORIA[v.cat]!].id)},${q(v.sugestao?.id ?? null)},${q(v.sugestao?.termo ?? null)},${v.sugestao?.confianca ?? "null"})`;
});
const SOLS = [...new Set([...SOLUCOES.flat(), "Problema voltou e foi corrigido de forma definitiva; usuário confirmou."])];
const sol = (t: string | null) => (t === null ? "null" : String(SOLS.indexOf(t) + 1));
const linhasCh = chamados.map((c) => `(${c.n},${c.variante},'${c.perfil}',${minAtras(c.aberto)},${minDepois(c.assumido)},${minDepois(c.aguardando)},${minDepois(c.r1)},${minDepois(c.reaberto)},${minDepois(c.r2)},${sol(c.sol1)},${sol(c.sol2)},${q(c.rp)},${c.tentou},${c.sugeridaSo},${minDepois(c.validado)},'${c.fonte[0]}',${c.perguntas})`);
const linhasEx = extras.map((x) => `(${x.k},'${x.desfecho}','${x.perfil}','${x.servicoId}','${x.tipo}','${intencao(x.servicoId)}',${x.proc === null ? "null" : q(PROCS[x.proc].id)},${minAtras(x.inicio)},${Math.round(x.dur)},'${x.fonte}',${x.perguntas})`);

const sql = `-- STI Atende: DADOS FICTÍCIOS PARA APRESENTAÇÃO (aprovados em 22/11/2026). Não são dados reais da SEMA.
-- Chamados INC-9001 a INC-${9000 + chamados.length}; atendimentos e procedimentos com id 00000000-0000-4000-a000-…;
-- 8 categorias e 3 procedimentos de exemplo; aviso "Dados fictícios" ligado. Para apagar tudo: remover.sql.
-- Datas relativas a ${BASE.toISOString()} (base). Solicitantes: as contas de demonstração (nomes fictícios).
begin;

insert into public.parametros (chave, valor, descricao) values
  ('apresentacao', '{"ativo": true}', 'Aviso "Dados fictícios para apresentação" (apagar junto com os dados fictícios)');

insert into public.categorias_problema (id, nome, servico_id, descricao, gatilhos, ativo, atualizado_em, atualizado_por) values
${CATS.map((c) => `  (${q(c.id)}, ${q(c.nome)}, ${q(c.servicoId)}, ${q(c.descricao)}, array[${c.gatilhos.map(q).join(", ")}], true, timestamptz '${new Date(BASE.getTime() - 92 * DIA).toISOString()}', '${STI.id}')`).join(",\n")};

insert into public.procedimentos (id, servico_id, titulo, gatilhos, passos, fonte, publico, ativo, criado_em, atualizado_em, atualizado_por) values
${PROCS.map((p) => `  ('${p.id}', ${q(p.servicoId)}, ${q(p.titulo)}, array[${p.gatilhos.map(q).join(", ")}], array[${p.passos.map(q).join(", ")}], ${q(FONTE)}, array['externo','servidor','sti'], true, timestamptz '${new Date(BASE.getTime() - 92 * DIA).toISOString()}', timestamptz '${new Date(BASE.getTime() - 92 * DIA).toISOString()}', '${STI.id}')`).join(",\n")};

create temporary table _base on commit drop as select timestamptz '${BASE.toISOString()}' as t;
create temporary table _contas (perfil char(1) primary key, id uuid, nome text, perfil_nome text) on commit drop;
insert into _contas values ('e', '${CONTAS.e.id}', ${q(CONTAS.e.nome)}, 'externo'), ('s', '${CONTAS.s.id}', ${q(CONTAS.s.nome)}, 'servidor');
create temporary table _sti on commit drop as select uuid '${STI.id}' as id, text ${q(STI.nome)} as nome;

-- Variantes de relato: sistema, textos, tipo, entendimento e a sugestão que as regras do sistema dão para o texto.
create temporary table _var (i int primary key, categoria text, servico_id text, assunto text, relato text, msg text, tipo text, entendimento text, linha_sistema text, setor text, prioridade text, proc uuid, sug text, sug_termo text, sug_conf numeric) on commit drop;
insert into _var values
${linhasVar.join(",\n")};

-- Notas de solução (as mesmas frases se repetem entre chamados).
-- Um chamado por linha: n, variante, perfil, aberto (min atrás), e os momentos (min depois da abertura) de assumir,
-- aguardar terceiros, resolver, reabrir e resolver de novo; notas de solução; RP; procedimento tentado; só sugerida;
-- quando a STI validou a categoria; fonte da interpretação; perguntas do agente.
create temporary table _sol (i int primary key, texto text) on commit drop;
insert into _sol values
${SOLS.map((t, i) => `(${i + 1},${q(t)})`).join(",\n")};

create temporary table _ch0 (n int primary key, v int, p char(1), ab int, asg int, agu int, r1 int, ro int, r2 int, s1 int, s2 int, rp text, tentou boolean, so_sug boolean, val int, f char(1), perg int) on commit drop;
insert into _ch0 values
${linhasCh.join(",\n")};
create temporary table _ch on commit drop as
select c.n, c.v, c.p, c.ab, c.asg, c.agu, c.r1, c.ro, c.r2, a.texto as sol1, b.texto as sol2, c.rp, c.tentou, c.so_sug, c.val,
       case c.f when 'i' then 'ia' else 'regras' end as fonte, c.perg
  from _ch0 c left join _sol a on a.i = c.s1 left join _sol b on b.i = c.s2;

create temporary table _x (k int primary key, desfecho text, p char(1), servico_id text, tipo text, intencao text, proc uuid, ini int, dur int, fonte text, perg int) on commit drop;
insert into _x values
${linhasEx.join(",\n")};

create temporary table _c on commit drop as
select c.*, v.*, 'INC-' || c.n as id, (select t from _base) - make_interval(mins => c.ab) as aberto_em,
       ct.id as sol_id, ct.nome as sol_nome, ct.perfil_nome,
       case when c.r2 is not null then 'resolvido' when c.ro is not null then 'em_analise' when c.r1 is not null then 'resolvido'
            when c.agu is not null then 'aguardando_terceiros' when c.asg is not null then 'em_analise' else 'aberto' end as status
  from _ch c join _var v on v.i = c.v join _contas ct on ct.perfil = c.p;

insert into public.chamados (id, assunto, descricao, solicitante, solicitante_id, setor, responsavel, responsavel_id, status, prioridade, origem,
                             classificado_por, aberto_em, resolvido_em, rp_equipamento, interno, solucao, servico_id, tipo_problema, mensagem_erro,
                             categoria_id, categoria_situacao, categoria_origem, categoria_confianca)
select id, assunto,
       concat_ws(E'\\n', 'Relato do usuário: ' || relato, 'Mensagem de erro: ' || msg, 'Entendimento do atendimento: ' || entendimento,
                 case when tentou then 'O que já foi tentado: ' || (select titulo from public.procedimentos where id = proc) end,
                 linha_sistema, 'Resumo confirmado pelo usuário no Assistente IA antes da abertura.'),
       sol_nome, sol_id, setor,
       case when asg is not null then (select nome from _sti) end, case when asg is not null then (select id from _sti) end,
       status, prioridade, 'chat', fonte, aberto_em,
       case when status = 'resolvido' then aberto_em + make_interval(mins => coalesce(r2, r1)) end,
       rp, p = 's', coalesce(sol2, sol1), servico_id, tipo, msg,
       case when so_sug then sug else categoria end, case when so_sug then 'sugerida' else 'validada' end,
       case when so_sug then 'regras' else 'pessoa' end, case when so_sug then sug_conf end
  from _c order by n;

-- Histórico do chamado, na ordem em que aconteceu (como o sistema grava).
insert into public.chamado_eventos (chamado_id, tipo, status, detalhe, autor_id, autor_nome, criado_em)
select id, tipo, st, detalhe, autor_id, autor_nome, em from (
  select n, 1 o, id, 'aberto' tipo, 'aberto' st, null detalhe, sol_id autor_id, sol_nome autor_nome, aberto_em em from _c
  union all select n, 2, id, 'rp', null, rp, sol_id, sol_nome, aberto_em from _c where rp is not null
  union all select n, 3, id, 'assumido', null, null, (select id from _sti), (select nome from _sti), aberto_em + make_interval(mins => asg) from _c where asg is not null
  union all select n, 4, id, 'status', 'em_analise', null, (select id from _sti), (select nome from _sti), aberto_em + make_interval(mins => asg) from _c where asg is not null
  union all select n, 5, id, 'status', 'aguardando_terceiros', null, (select id from _sti), (select nome from _sti), aberto_em + make_interval(mins => agu) from _c where agu is not null
  union all select n, 6, id, 'status', 'resolvido', sol1, (select id from _sti), (select nome from _sti), aberto_em + make_interval(mins => r1) from _c where r1 is not null
  union all select n, 7, id, 'status', 'em_analise', null, (select id from _sti), (select nome from _sti), aberto_em + make_interval(mins => ro) from _c where ro is not null
  union all select n, 8, id, 'status', 'resolvido', sol2, (select id from _sti), (select nome from _sti), aberto_em + make_interval(mins => r2) from _c where r2 is not null
) e order by em, n, o;

-- Classificação: a sugestão das regras na abertura e a confirmação (ou correção) da STI.
insert into public.classificacoes_chamado (chamado_id, categoria_id, acao, origem, confianca, termo, autor_id, autor_nome, criado_em)
select id, cat, acao, origem, conf, termo, autor_id, autor_nome, em from (
  select n, 1 o, id, sug cat, 'sugerida' acao, 'regras' origem, sug_conf conf, sug_termo termo, null::uuid autor_id, null autor_nome, aberto_em + interval '3 seconds' em from _c where sug is not null
  union all select n, 2, id, categoria, case when sug is null or sug = categoria then 'validada' else 'corrigida' end, 'pessoa', null, null, (select id from _sti), (select nome from _sti), aberto_em + make_interval(mins => val) from _c where not so_sug
) h order by em, n, o;

-- Atendimentos do agente: um para cada chamado (o que virou chamado) e os que terminaram sem chamado.
insert into public.atendimentos (id, perfil, intencao, servico_id, tipo_problema, fonte, perguntas, desfecho, procedimento_id, chamado_id, iniciado_em, atualizado_em, encerrado_em)
select ('00000000-0000-4000-a000-' || lpad(n::text, 12, '0'))::uuid, perfil_nome,
       case when servico_id = 'car' then 'pop_car' when servico_id = 'equipamento' then 'hardware' when servico_id = 'rede' then 'infraestrutura' else 'sistemas' end,
       servico_id, tipo, fonte, perg, 'chamado_aberto', case when tentou then proc end, id,
       aberto_em - make_interval(mins => 2 + perg * 2), aberto_em, aberto_em
  from _c;
insert into public.atendimentos (id, perfil, intencao, servico_id, tipo_problema, fonte, perguntas, desfecho, procedimento_id, chamado_id, iniciado_em, atualizado_em, encerrado_em)
select ('00000000-0000-4000-a000-' || lpad(x.k::text, 12, '0'))::uuid, ct.perfil_nome, x.intencao, x.servico_id, x.tipo, x.fonte, x.perg, x.desfecho, x.proc, null,
       b.t - make_interval(mins => x.ini), b.t - make_interval(mins => x.ini - x.dur),
       case when x.desfecho <> 'em_andamento' then b.t - make_interval(mins => x.ini - x.dur) end
  from _x x join _contas ct on ct.perfil = x.p cross join _base b;

commit;
`;

const remover = `-- STI Atende: APAGA os dados fictícios da apresentação (e só eles). Rodar quando a responsável pedir.
begin;
delete from public.atendimentos where id::text like '00000000-0000-4000-a000-%';
delete from public.chamados where id ~ '^INC-9[0-9]{3}$';            -- leva junto histórico e classificação
-- Chamados de verdade que receberam uma categoria de exemplo (ex.: na apresentação ao vivo) ficam sem categoria.
update public.chamados set categoria_id = null, categoria_situacao = null, categoria_origem = null, categoria_confianca = null
 where categoria_id in (${CATS.map((c) => q(c.id)).join(", ")});
delete from public.categorias_problema where id in (${CATS.map((c) => q(c.id)).join(", ")});
delete from public.procedimentos where id::text like '00000000-0000-4000-a000-%';
delete from public.parametros where chave = 'apresentacao';
commit;
`;
writeFileSync(join(PASTA, "carga.sql"), sql);
writeFileSync(join(PASTA, "remover.sql"), remover);
// Esperado (para conferir o que o banco montou): descrição de alguns chamados pelas regras do próprio sistema.
const amostra = chamados.filter((_, i) => i % 23 === 0).map((c) => {
  const v = variantes[c.variante - 1];
  return { id: `INC-${c.n}`, descricao: textoBase(c.cat, servico(v.servicoId), v.modelo, c.tentou) };
});
writeFileSync(join(PASTA, "esperado.json"), JSON.stringify({ base: BASE.toISOString(), chamados: chamados.length, extras: extras.length, variantes: variantes.length, amostra, categorias: CATS.map((c) => c.id) }, null, 1));
console.log(`base ${BASE.toISOString()} · ${chamados.length} chamados · ${variantes.length} variantes · ${extras.length} atendimentos sem chamado · carga.sql ${Math.round(sql.length / 1024)} KB`);
console.log("sugestões por variante:", variantes.map((v) => `${v.i}:${v.sugestao ? (v.sugestao.id === CATS[v.cat].id ? "ok" : "corrige→" + CATS[v.cat].id.slice(0, 12)) : "sem"}`).join(" "));
