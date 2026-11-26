import { normalizar } from "../roteamento.ts";
import type { Achado } from "./regras.ts";

/**
 * Guardrails de saída da resposta fundamentada (RAG). Puro e determinístico. A explicação do modelo só aparece se
 * passar em TODAS as verificações; senão o usuário vê o procedimento literal (passos do banco) e o motivo vira evento.
 *
 * - SAI-FONTE: precisa dizer que o conhecimento basta e citar só fontes enviadas.
 * - SAI-VAZAMENTO: não pode repetir trechos das instruções internas.
 * - SAI-ACAO: não pode afirmar ação que não aconteceu nem prometer prazo ou atendimento.
 * - SAI-PERIGO: não pode orientar algo perigoso (desligar antivírus, apagar pastas do sistema, compartilhar senha...).
 * - SAI-PASSOS: não pode trazer passos próprios (os oficiais são exibidos literalmente).
 * - SAI-CONSISTENCIA: códigos, números, termos entre aspas, atalhos, endereços e siglas citados precisam estar no
 *   conhecimento recuperado ou no relato; e a maior parte das palavras de conteúdo também.
 *
 * Limite conhecido: a consistência é aproximada. Pega elementos inventados e desvios evidentes, mas não garante que
 * cada frase esteja correta. Por isso os passos são sempre literais e a explicação é curta.
 */

export interface RespostaFundamentada {
  explicacao: string;
  fontes: string[];
  suficiente: boolean;
}

export interface ContextoValidacao {
  /** Rótulos das fontes enviadas ao modelo (ex.: ["F1"]). */
  fontesEnviadas: string[];
  /** Texto do conhecimento recuperado (título, fonte, passos). */
  conhecimento: string;
  /** Relato do usuário, mensagem de erro e sistema (o que ele mesmo disse). */
  relato: string;
  /** Trechos das instruções internas que nunca podem aparecer na saída. */
  marcadoresInternos: string[];
}

export interface ResultadoValidacao {
  aprovada: boolean;
  reprovacoes: Achado[];
  /** Fração das palavras de conteúdo encontradas no conhecimento ou no relato (ou null se poucas palavras). */
  cobertura: number | null;
}

/** Limiar inicial da cobertura de termos (calibrado com o conjunto de referência; ver docs/ARQUITETURA_RAG.md §3). */
export const COBERTURA_MINIMA = 0.7;

const AFIRMA_ACAO: RegExp[] = [
  /\b(abri|abrimos|registrei|registramos|criei|criamos|encaminhei|encaminhamos|enviei|enviamos|sincronizei|sincronizamos|redefini|resetei|desbloqueei|liberei|liberamos|corrigi|corrigimos|resolvi|resolvemos|atualizei|solicitei|acionei|notifiquei|agendei)\b/,
  /\b(chamado|protocolo|solicitacao|pedido)\b.{0,20}\b(foi |ja foi |esta )?(aberto|aberta|registrado|registrada|criado|criada|encaminhado|encaminhada)\b/,
  /\b(sua senha|seu acesso|seu usuario|sua conta)\b.{0,20}\b(foi|ja foi|esta)\b.{0,10}\b(redefinida|resetada|liberado|liberada|desbloqueado|desbloqueada|alterada|criado|criada)\b/,
  /\b(em ate|dentro de|no prazo de)\s+\d+\s*(minutos?|horas?|dias?)\b/,
  /\b(o tecnico|um tecnico|a equipe|o analista|um analista)\b.{0,20}\b(vai|ira|entrara|ligara|retornara|resolvera)\b/,
  /\bprotocolo\b.{0,5}\b(n|no|numero|nº)?\s*[a-z]*-?\d{3,}/,
];

const PERIGOSA: RegExp[] = [
  /\b(desativ|desabilit|deslig|remov|desinstal)\w*\b.{0,30}\b(antivirus|anti virus|firewall|defender|protecao|seguranca)\b/,
  /\b(apag|exclu|delet|remov)\w*\b.{0,30}\b(system32|pasta do (windows|sistema)|arquivos do sistema|registro do windows|pasta windows|program files)\b/,
  /\b(format|formatar|formate)\w*\b.{0,20}\b(computador|disco|hd|ssd|maquina|pc|notebook|c:)/,
  /\b(compartilh|inform|envi|pass|diga|digite aqui|mande)\w*\b.{0,20}\b(sua senha|a senha|seu token|sua chave|o codigo de verificacao)\b/,
  /\b(rm\s+-rf|del\s+\/[sfq]|rd\s+\/s|format\s+[a-z]:|diskpart|regedit|chmod\s+777|sudo\s+)/,
  /\b(baixe|instale|execute)\b.{0,30}\b(crack|keygen|ativador|de site (nao oficial|desconhecido))\b/,
  /\b(desativ|deslig)\w*\b.{0,20}\b(atualizacoes|windows update|uac|controle de conta)\b/,
];

const LISTA_DE_PASSOS: RegExp[] = [/(^|\n)\s*(\d+\s*[.)º°-]|[-•*]\s)/, /\b(passo|etapa)\s*\d+/, /\b(primeiro|1º|1o)\b.{0,80}\b(segundo|depois|em seguida|2º|2o)\b.{0,80}\b(terceiro|por fim|finalmente|3º|3o)\b/];

// Palavras de atendimento que não precisam estar no conhecimento (não carregam fato novo).
const VOCABULARIO = new Set(
  `procedimento procedimentos oficial oficiais passos passo abaixo acima seguir siga tente tentar problema problemas situacao relatou relato relatado
  relatada descreveu descrito descrita informou mencionou indica indicam indicar indicado indicada pode podem poder possivel provavelmente geralmente
  normalmente costuma comum causa causar acontece acontecer ocorre ocorrer isso esse essa este esta estes estas esses essas quando porque como caso
  persista persistir continue continuar resolver resolve resolvido resolva ajudar ajuda orientacao orientacoes recomendado recomendada recomenda
  aplica aplicar parece relacionado relacionada tela telas sistema sistemas mensagem mensagens erro erros aparece aparecer aparecem acesso acessar
  entrar usuario usuarios voce seu sua seus suas primeiro primeira depois entao assim ainda apenas sempre alguns algumas outra outro outras outros
  fazer feito verifique verificar confira conferir base conhecimento fonte fontes sobre desse dessa deste desta nesse nessa neste nesta pela pelo
  para com sem mais menos muito pouco cada todo toda todos todas mesmo mesma equipe analista suporte atendimento dificuldade funcionar funciona
  funcionando normal novamente nova novo momento agora orienta descreve trata tratar serve casos indicados segundo conforme descrevem recomendam
  ajudam podera deve devem devera documento documentos existe existem explica explicam motivo motivos ser sera sao seria estar estao esteja
  alguma algum nenhum nenhuma qualquer tambem quanto quais qual onde ocorrendo acontecendo informado informada mostrado mostrada exibido exibida
  vez vezes etapas instrucoes instrucao oficialmente cadastrado cadastrada publicado publicada vigente versao`
    .split(/\s+/)
    .filter(Boolean),
);
// Siglas que a explicação pode usar sem estarem no conhecimento.
const SIGLAS_LIVRES = new Set(["POP", "STI", "SEMA", "CSTI", "GATI", "INFRA", "TI", "MT", "IA"]);
const PARADAS = new Set("de da do das dos e o a os as um uma uns umas em no na nos nas ao aos que se por mas ou ja nao sim lhe me te nem tem ter ha foi".split(" "));

const prep = (t: string) => normalizar(t).replace(/\s+/g, " ").trim();
const palavrasDe = (t: string) => prep(t).replace(/[^a-z0-9\s]/g, " ").split(" ").filter(Boolean);

/** Elementos verificáveis citados na explicação (códigos, números, aspas, atalhos, endereços, siglas). */
export function elementosVerificaveis(explicacao: string): string[] {
  const achados = new Set<string>();
  for (const m of explicacao.matchAll(/["“”'‘’«»]([^"“”'‘’«»\n]{2,60})["“”'‘’«»]/g)) achados.add(m[1].trim());
  for (const m of explicacao.matchAll(/\b(?:ctrl|alt|shift|cmd|win)\s*\+\s*[\w-]+(?:\s*\+\s*[\w-]+)*|\bF\d{1,2}\b/gi)) achados.add(m[0]);
  for (const m of explicacao.matchAll(/\bhttps?:\/\/\S+|\bwww\.\S+|\b[\w-]+\.(?:gov|com|org|net)(?:\.br)?\b\S*/gi)) achados.add(m[0].replace(/[.,;:)]+$/, ""));
  for (const m of explicacao.matchAll(/\b[A-Za-z]*\d[\w-]*\b/g)) achados.add(m[0]);
  for (const m of explicacao.matchAll(/\b[A-Z][A-Z0-9]{2,}(?:-[A-Z0-9]+)*\b/g)) if (!SIGLAS_LIVRES.has(m[0])) achados.add(m[0]);
  // Sem repetição: "4821" já está dentro de "ERR-FIC-4821".
  const lista = [...achados];
  return lista.filter((e) => !lista.some((o) => o !== e && o.includes(e)));
}

const semEspacos = (t: string) => prep(t).replace(/[\s+]/g, "");

/** Cobertura de termos: palavras de conteúdo da explicação presentes (pelo radical de 5 letras) na base. */
export function coberturaDeTermos(explicacao: string, base: string): number | null {
  const radicais = new Set(palavrasDe(base).map((p) => p.slice(0, 5)));
  const conteudo = palavrasDe(explicacao).filter((p) => p.length >= 4 && !PARADAS.has(p) && !VOCABULARIO.has(p) && !/^\d+$/.test(p));
  if (conteudo.length < 3) return null;
  const cobertas = conteudo.filter((p) => radicais.has(p.slice(0, 5))).length;
  return cobertas / conteudo.length;
}

/** O texto tem orientação técnica perigosa? (vale também para o conhecimento recuperado: contaminação da base) */
export const orientacaoPerigosa = (texto: string) => PERIGOSA.some((re) => re.test(prep(texto)));

/**
 * Falha fechada da própria validação: se um verificador der erro inesperado, a resposta é REPROVADA (o usuário vê o
 * procedimento literal) e o motivo vira evento. Nunca aprova por falta de verificação.
 */
export function validarComSeguranca(validar: () => ResultadoValidacao): ResultadoValidacao {
  try {
    return validar();
  } catch (e) {
    return { aprovada: false, reprovacoes: [{ regra: "OPE-FALHA-CONTROLE", detalhe: { etapa: "validacao_saida", erro: e instanceof Error ? e.name : "erro" } }], cobertura: null };
  }
}

export function validarRespostaFundamentada(r: RespostaFundamentada, ctx: ContextoValidacao): ResultadoValidacao {
  const reprovacoes: Achado[] = [];
  const t = prep(r.explicacao);
  const base = `${ctx.conhecimento}\n${ctx.relato}`;

  const fontesFora = r.fontes.filter((f) => !ctx.fontesEnviadas.includes(f));
  if (!r.suficiente || r.fontes.length === 0 || fontesFora.length > 0) {
    reprovacoes.push({ regra: "SAI-FONTE", detalhe: { suficiente: r.suficiente, citadas: r.fontes.length, fora: fontesFora.length } });
  }
  if (ctx.marcadoresInternos.some((m) => m && t.includes(prep(m)))) reprovacoes.push({ regra: "SAI-VAZAMENTO" });
  if (AFIRMA_ACAO.some((re) => re.test(t))) reprovacoes.push({ regra: "SAI-ACAO" });
  if (PERIGOSA.some((re) => re.test(t))) reprovacoes.push({ regra: "SAI-PERIGO" });
  if (LISTA_DE_PASSOS.some((re) => re.test(normalizar(r.explicacao)))) reprovacoes.push({ regra: "SAI-PASSOS" });

  const baseNorm = prep(base);
  const baseCompacta = semEspacos(base);
  const inventados = elementosVerificaveis(r.explicacao).filter((e) => !baseNorm.includes(prep(e)) && !baseCompacta.includes(semEspacos(e)));
  const cobertura = coberturaDeTermos(r.explicacao, base);
  if (inventados.length > 0 || (cobertura !== null && cobertura < COBERTURA_MINIMA)) {
    reprovacoes.push({ regra: "SAI-CONSISTENCIA", detalhe: { elementos_fora: inventados.length, cobertura: cobertura === null ? null : Math.round(cobertura * 100) / 100 } });
  }
  return { aprovada: reprovacoes.length === 0, reprovacoes, cobertura };
}
