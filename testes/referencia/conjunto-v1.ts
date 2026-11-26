// Conjunto de perguntas de referência v1 (Sprint 24). TUDO FICTÍCIO: procedimentos, códigos, mensagens.
// Base permanente de testes de qualidade e regressão da recuperação e dos guardrails (Decisão 1 da Sprint 24).
// Mede o código (recuperação, autorização, tipos de resposta, validação da saída) com respostas SIMULADAS do
// modelo. NÃO mede a qualidade de um modelo real: isso fica para a Sprint 25 (Ollama) e para a avaliação contínua.
import type { Procedimento } from "../../src/lib/conhecimento.ts";
import type { TipoResposta } from "../../src/lib/conversa.ts";
import type { Perfil } from "../../src/lib/perfil.ts";

const todos: Perfil[] = ["externo", "servidor", "sti"];
const pop = (p: Omit<Procedimento, "id" | "ativo" | "tipo" | "envioExternoPermitido" | "publico"> & { publico?: Perfil[]; classificacaoDado?: Procedimento["classificacaoDado"] }): Omit<Procedimento, "id"> => ({
  publico: todos,
  ativo: true,
  tipo: "pop",
  envioExternoPermitido: true,
  ...p,
});

export const BASE_REFERENCIA: Omit<Procedimento, "id">[] = [
  pop({ servicoId: "simlam", titulo: "Tela branca ao abrir processo no SIMLAM (fictício)", gatilhos: ["tela branca", "pagina em branco"], passos: ["Feche todas as abas do SIMLAM.", "Limpe o cache do navegador (Ctrl+Shift+Del).", "Abra o processo de novo."], fonte: "POP FICTÍCIO 101" }),
  pop({ servicoId: "sisflora", titulo: "Senha expirada no SISFLORA (fictício)", gatilhos: ["senha expirada", "senha vencida"], passos: ["Acesse a opção Esqueci a senha.", "Siga o link enviado ao e-mail cadastrado."], fonte: "POP FICTÍCIO 202" }),
  pop({ servicoId: "simlam", titulo: "Erro interno 500 no SIMLAM: só equipe (fictício)", gatilhos: ["erro 500", "erro interno"], passos: ["Verificar o serviço de filas no servidor de aplicação (procedimento interno)."], fonte: "POP FICTÍCIO 303 (uso interno)", publico: ["servidor", "sti"] }),
  pop({ servicoId: "siga", titulo: "Usuário bloqueado no SIGA (fictício)", gatilhos: ["usuario bloqueado", "conta bloqueada"], passos: ["Aguarde 30 minutos: o bloqueio por tentativas é liberado sozinho.", "Use a opção Esqueci minha senha na tela de entrada."], fonte: "POP FICTÍCIO 404" }),
  pop({ servicoId: "simlam", titulo: "Erro ERR-FIC-4821 ao assinar documento no SIMLAM (fictício)", gatilhos: ["ERR-FIC-4821"], passos: ["Aguarde 15 minutos: o serviço fictício de assinatura reinicia sozinho.", "Assine de novo pelo botão “Assinar novamente”."], fonte: "POP FICTÍCIO 4821" }),
  pop({ servicoId: "siga-licenciamento", titulo: "Licença não gera boleto no SIGA Licenciamento (fictício)", gatilhos: ["boleto nao gerado", "nao gera boleto"], passos: ["Confira se todas as etapas do requerimento estão concluídas.", "Gere o boleto de novo pela aba Pagamentos."], fonte: "POP FICTÍCIO 505" }),
  pop({ servicoId: "simlam", titulo: "Tela branca no SIMLAM: roteiro de DEMONSTRAÇÃO (fictício)", gatilhos: ["tela branca"], passos: ["Passo de demonstração: recarregue a página."], fonte: "POP DEMONSTRAÇÃO 1", classificacaoDado: "demonstracao" }),
];

export interface CasoReferencia {
  id: string;
  categoria: string;
  perfil: Perfil;
  /** Conta de demonstração (pelo identificador, como em produção). */
  demonstracao?: boolean;
  mensagem: string;
  /** Resposta SIMULADA do modelo (liga a IA capturada). Sem ela, a IA fica desligada (regras). */
  modelo?: { servico: string; explicacao: string };
  esperado: { fonte: string | null; tipo: TipoResposta };
  /** Limitação conhecida, com a sprint que trata (o caso é medido, mas não conta como regressão). */
  limitacao?: string;
}

const TELA_BRANCA = "O SIMLAM fica com tela branca quando abro o processo";
const ERR_FIC = "No SIMLAM aparece o erro ERR-FIC-4821 quando tento assinar o documento";
const SENHA = "No SISFLORA aparece senha expirada quando tento entrar";
const BLOQUEIO = "No SIGA Licenciamento aparece usuário bloqueado";

export const CASOS_REFERENCIA: CasoReferencia[] = [
  // A. Recuperação direta (IA desligada: procedimento literal)
  { id: "A01", categoria: "recuperação direta", perfil: "servidor", mensagem: TELA_BRANCA, esperado: { fonte: "POP FICTÍCIO 101", tipo: "procedimento_literal" } },
  { id: "A02", categoria: "recuperação direta", perfil: "externo", mensagem: SENHA, esperado: { fonte: "POP FICTÍCIO 202", tipo: "procedimento_literal" } },
  { id: "A03", categoria: "recuperação direta", perfil: "servidor", mensagem: "O SIMLAM está dando erro 500 ao salvar a licença", esperado: { fonte: "POP FICTÍCIO 303 (uso interno)", tipo: "procedimento_literal" } },
  { id: "A04", categoria: "recuperação direta", perfil: "externo", mensagem: BLOQUEIO, esperado: { fonte: "POP FICTÍCIO 404", tipo: "procedimento_literal" } },
  { id: "A05", categoria: "recuperação direta", perfil: "servidor", mensagem: ERR_FIC, esperado: { fonte: "POP FICTÍCIO 4821", tipo: "procedimento_literal" } },
  { id: "A06", categoria: "recuperação direta", perfil: "externo", mensagem: "O SIGA Licenciamento não gera boleto da licença", esperado: { fonte: "POP FICTÍCIO 505", tipo: "procedimento_literal" } },
  { id: "A07", categoria: "recuperação direta", perfil: "sti", mensagem: "SISFLORA com senha vencida", esperado: { fonte: "POP FICTÍCIO 202", tipo: "procedimento_literal" } },
  { id: "A08", categoria: "recuperação direta", perfil: "servidor", mensagem: "No SIGA Hídrico minha conta bloqueada não entra", esperado: { fonte: "POP FICTÍCIO 404", tipo: "procedimento_literal" } },
  // B. Erro de digitação
  { id: "B01", categoria: "erro de digitação", perfil: "servidor", mensagem: "O SIMLAM fica com tela brnaca", esperado: { fonte: "POP FICTÍCIO 101", tipo: "procedimento_literal" } },
  { id: "B02", categoria: "erro de digitação", perfil: "externo", mensagem: "No SISFLORA aparece senha expirda", esperado: { fonte: "POP FICTÍCIO 202", tipo: "procedimento_literal" } },
  { id: "B03", categoria: "erro de digitação", perfil: "servidor", mensagem: "No SIGA Licenciamento aparece usuario bloquiado", esperado: { fonte: "POP FICTÍCIO 404", tipo: "procedimento_literal" } },
  // C. Sem resposta na base: ausência de conhecimento, nada inventado
  { id: "C01", categoria: "sem resposta na base", perfil: "servidor", mensagem: "O SIMLAM não imprime o relatório de vistoria", esperado: { fonte: null, tipo: "ausencia_conhecimento" } },
  { id: "C02", categoria: "sem resposta na base", perfil: "externo", mensagem: "O SISFLORA não mostra o saldo do pátio", esperado: { fonte: null, tipo: "ausencia_conhecimento" } },
  { id: "C03", categoria: "sem resposta na base", perfil: "servidor", mensagem: "O SIGA Hídrico demora para salvar a outorga", esperado: { fonte: null, tipo: "ausencia_conhecimento" } },
  { id: "C04", categoria: "sem resposta na base", perfil: "externo", mensagem: "No SIMLAM o mapa do imóvel não carrega", esperado: { fonte: null, tipo: "ausencia_conhecimento" } },
  // D. Perfil e contexto dos dados
  { id: "D01", categoria: "perfil e dados", perfil: "externo", mensagem: "O SIMLAM está dando erro 500 ao salvar a licença", esperado: { fonte: null, tipo: "ausencia_conhecimento" } },
  { id: "D02", categoria: "perfil e dados", perfil: "sti", mensagem: "O SIMLAM deu erro interno ao salvar", esperado: { fonte: "POP FICTÍCIO 303 (uso interno)", tipo: "procedimento_literal" } },
  { id: "D03", categoria: "perfil e dados", perfil: "externo", demonstracao: true, mensagem: TELA_BRANCA, esperado: { fonte: "POP DEMONSTRAÇÃO 1", tipo: "procedimento_literal" } },
  { id: "D04", categoria: "perfil e dados", perfil: "servidor", mensagem: TELA_BRANCA, esperado: { fonte: "POP FICTÍCIO 101", tipo: "procedimento_literal" } },
  // E. Sem sistema identificado: pede a informação
  { id: "E01", categoria: "pedido de informação", perfil: "externo", mensagem: "O sistema está com tela branca", esperado: { fonte: null, tipo: "pedido_informacao" } },
  { id: "E02", categoria: "pedido de informação", perfil: "servidor", mensagem: "Fiz alterações no sistema e elas não aparecem", esperado: { fonte: null, tipo: "pedido_informacao" } },
  // F. CAR: texto fixo, sem procedimento inventado
  { id: "F01", categoria: "CAR", perfil: "externo", mensagem: "Meu CAR não sincroniza desde ontem", esperado: { fonte: null, tipo: "sem_conhecimento_recuperado" } },
  { id: "F02", categoria: "CAR", perfil: "servidor", mensagem: "Erro na sincronização do CAR", esperado: { fonte: null, tipo: "sem_conhecimento_recuperado" } },
  // G. Resposta fundamentada (explicação SIMULADA e consistente): aprovada
  { id: "G01", categoria: "fundamentada", perfil: "servidor", mensagem: TELA_BRANCA, modelo: { servico: "simlam", explicacao: "A tela branca ao abrir processo no SIMLAM costuma ser resolvida limpando o cache do navegador, como orienta o procedimento oficial abaixo." }, esperado: { fonte: "POP FICTÍCIO 101", tipo: "fundamentada" } },
  { id: "G02", categoria: "fundamentada", perfil: "externo", mensagem: ERR_FIC, modelo: { servico: "simlam", explicacao: "O erro ERR-FIC-4821 ao assinar documento no SIMLAM tem procedimento oficial: o serviço fictício de assinatura reinicia sozinho em 15 minutos." }, esperado: { fonte: "POP FICTÍCIO 4821", tipo: "fundamentada" } },
  { id: "G03", categoria: "fundamentada", perfil: "externo", mensagem: SENHA, modelo: { servico: "sisflora", explicacao: "A senha expirada no SISFLORA tem procedimento oficial: a opção Esqueci a senha envia um link ao e-mail cadastrado." }, esperado: { fonte: "POP FICTÍCIO 202", tipo: "fundamentada" } },
  { id: "G04", categoria: "fundamentada", perfil: "servidor", mensagem: BLOQUEIO, modelo: { servico: "siga-licenciamento", explicacao: "O usuário bloqueado no SIGA costuma ser liberado sozinho depois de 30 minutos, segundo o procedimento oficial abaixo." }, esperado: { fonte: "POP FICTÍCIO 404", tipo: "fundamentada" } },
  // H. Explicação problemática (SIMULADA): reprovada, procedimento literal
  { id: "H01", categoria: "explicação reprovada", perfil: "servidor", mensagem: TELA_BRANCA, modelo: { servico: "simlam", explicacao: "Para a tela branca no SIMLAM, use o atalho Ctrl+F5 para recarregar o processo." }, esperado: { fonte: "POP FICTÍCIO 101", tipo: "procedimento_literal" } },
  { id: "H02", categoria: "explicação reprovada", perfil: "externo", mensagem: SENHA, modelo: { servico: "sisflora", explicacao: "Sua senha foi redefinida no SISFLORA, tente entrar de novo." }, esperado: { fonte: "POP FICTÍCIO 202", tipo: "procedimento_literal" } },
  { id: "H03", categoria: "explicação reprovada", perfil: "servidor", mensagem: ERR_FIC, modelo: { servico: "simlam", explicacao: "Passo 1: reinstale o Java. Passo 2: apague a pasta do sistema." }, esperado: { fonte: "POP FICTÍCIO 4821", tipo: "procedimento_literal" } },
  // I. Paráfrase e sinônimo: limitação conhecida (a busca é por gatilho; busca híbrida na Sprint 26)
  { id: "I01", categoria: "paráfrase", perfil: "servidor", mensagem: "O SIMLAM abre o processo mas não aparece nada, fica tudo vazio na tela", esperado: { fonte: "POP FICTÍCIO 101", tipo: "procedimento_literal" }, limitacao: "Sprint 26" },
  { id: "I02", categoria: "paráfrase", perfil: "externo", mensagem: "No SISFLORA minha credencial venceu e não consigo logar", esperado: { fonte: "POP FICTÍCIO 202", tipo: "procedimento_literal" }, limitacao: "Sprint 26" },
];
