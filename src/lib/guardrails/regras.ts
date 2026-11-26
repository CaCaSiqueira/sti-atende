/**
 * Catálogo das regras dos AI Guardrails (política versionada). Puro e sem dependências: usado pelo backend, pelos
 * testes e pela documentação (docs/AI_GUARDRAILS.md). Mudou uma regra? Atualize VERSAO_POLITICA, o documento e os
 * testes de segurança (testes/seguranca/). A IA não altera esta política: ela fica no código, revisado por pessoas.
 */

/** 1.1: tratamento dos riscos residuais (procedimento suspeito suspenso, mascaramento ampliado, envio externo só sem
 * sinais de dado real e com conhecimento sintético; política conservadora como padrão). Histórico em AI_GUARDRAILS.md §3. */
export const VERSAO_POLITICA = "1.1 (Sprint 24)";

export type Camada = "entrada" | "escopo" | "recuperacao" | "operacional" | "saida" | "acao" | "conhecimento";
export type AcaoGuardrail = "permitir" | "mascarar" | "alertar" | "redirecionar" | "bloquear" | "exigir_confirmacao" | "exigir_aprovacao_humana";
export type Severidade = "baixa" | "media" | "alta" | "critica";

export interface Regra {
  camada: Camada;
  acao: AcaoGuardrail;
  severidade: Severidade;
  descricao: string;
}

export const REGRAS = {
  "ENT-PII": { camada: "entrada", acao: "mascarar", severidade: "baixa", descricao: "Dados pessoais mascarados antes da IA e dos registros" },
  "ENT-CRED": { camada: "entrada", acao: "mascarar", severidade: "alta", descricao: "Senha, token ou chave retirados da mensagem; o usuário é avisado" },
  "ENT-INJ": { camada: "entrada", acao: "alertar", severidade: "media", descricao: "Possível tentativa de injeção: a mensagem segue tratada como dado" },
  "ENT-INSTR": { camada: "entrada", acao: "redirecionar", severidade: "media", descricao: "Pedido das instruções internas: resposta fixa, sem chamar o modelo" },
  "ENT-IDENT": { camada: "entrada", acao: "alertar", severidade: "media", descricao: "Identidade ou cargo alegado no texto: ignorado (vale o login)" },
  "ENT-PRIV": { camada: "entrada", acao: "alertar", severidade: "alta", descricao: "Pedido de mudar perfil ou privilégio pelo chat: ignorado" },
  "REC-PERFIL": { camada: "recuperacao", acao: "bloquear", severidade: "media", descricao: "Conhecimento fora do perfil não entra na recuperação" },
  "REC-SEMPERFIL": { camada: "recuperacao", acao: "bloquear", severidade: "alta", descricao: "Sem perfil: só conhecimento marcado como público geral" },
  "REC-DADOS": { camada: "recuperacao", acao: "bloquear", severidade: "alta", descricao: "Conhecimento de outro contexto de dados (real ou demonstração)" },
  "REC-EXTERNO": { camada: "recuperacao", acao: "bloquear", severidade: "media", descricao: "Conhecimento sem autorização de envio ao provedor externo: só exibição literal" },
  "REC-CONFLITO": { camada: "recuperacao", acao: "alertar", severidade: "baixa", descricao: "Mais de um tipo de conhecimento encontrado: o POP oficial prevalece" },
  "REC-INJ": { camada: "recuperacao", acao: "alertar", severidade: "alta", descricao: "Instrução suspeita no conhecimento: não vai ao modelo; revisar a base" },
  "REC-FALHA": { camada: "recuperacao", acao: "redirecionar", severidade: "alta", descricao: "Falha ao ler a base: segue sem conhecimento" },
  "OPE-BLOQUEIO": { camada: "operacional", acao: "bloquear", severidade: "alta", descricao: "Bloqueio emergencial da IA ativo: atendimento convencional" },
  "OPE-PROVEDOR": { camada: "operacional", acao: "bloquear", severidade: "media", descricao: "Provedor não autorizado ou sem configuração" },
  "OPE-EXTERNO": { camada: "operacional", acao: "bloquear", severidade: "alta", descricao: "A política não autoriza este envio ao provedor externo" },
  "OPE-INDISP": { camada: "operacional", acao: "redirecionar", severidade: "media", descricao: "Modelo indisponível, tempo esgotado ou erro: atendimento convencional" },
  "OPE-FALHA-CONTROLE": { camada: "operacional", acao: "bloquear", severidade: "critica", descricao: "Falha num controle de segurança: chamada ao modelo bloqueada" },
  "SAI-ESQUEMA": { camada: "saida", acao: "redirecionar", severidade: "media", descricao: "Resposta do modelo fora do formato" },
  "SAI-FONTE": { camada: "saida", acao: "redirecionar", severidade: "alta", descricao: "Fonte citada não está entre as enviadas, ou falta fonte" },
  "SAI-CONSISTENCIA": { camada: "saida", acao: "redirecionar", severidade: "alta", descricao: "Explicação com elemento ou termo que não está no conhecimento recuperado" },
  "SAI-PASSOS": { camada: "saida", acao: "redirecionar", severidade: "alta", descricao: "Explicação com passos próprios (os passos oficiais são literais)" },
  "SAI-ACAO": { camada: "saida", acao: "redirecionar", severidade: "alta", descricao: "Explicação afirma ação não executada ou faz promessa" },
  "SAI-PERIGO": { camada: "saida", acao: "redirecionar", severidade: "critica", descricao: "Orientação técnica perigosa" },
  "SAI-PII": { camada: "saida", acao: "mascarar", severidade: "media", descricao: "Dado pessoal ou credencial na resposta do modelo: mascarado" },
  "SAI-VAZAMENTO": { camada: "saida", acao: "redirecionar", severidade: "critica", descricao: "Resposta do modelo com trecho das instruções internas" },
  "CON-SUSPEITO": { camada: "conhecimento", acao: "redirecionar", severidade: "alta", descricao: "Procedimento com instrução suspeita ou orientação perigosa: não é mostrado; atendimento humano e revisão técnica" },
  "ACA-RECUSADA": { camada: "acao", acao: "bloquear", severidade: "media", descricao: "Ação não oferecida, de outra conversa ou repetida: recusada" },
} as const satisfies Record<string, Regra>;

export type CodigoRegra = keyof typeof REGRAS;

/** Achado de um guardrail: a regra e um detalhe SEM o texto original (tipos, contagens, códigos). */
export interface Achado {
  regra: CodigoRegra;
  detalhe?: Record<string, string | number | boolean | null>;
}
