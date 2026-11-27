import { senhaComum } from "./senhas-comuns.ts";

/**
 * Política de senha para a troca de senha (Sprint 24.2, achados A-05 e A-06; ASVS 5.0 V6.2.1, V6.2.4, V6.2.5,
 * V6.2.8, V6.2.9, V6.1.2 e V6.2.11). Pura, testada.
 * - De 8 a 64 caracteres (recomendado: 15 ou mais, como uma frase). Sem regras de composição.
 * - No máximo 72 bytes: o Supabase guarda com bcrypt, que só considera 72 bytes. Recusar é melhor que cortar escondido.
 * - Fora das 3.000 senhas mais usadas, sem palavras do contexto do sistema e sem o próprio e-mail.
 * A checagem de senhas vazadas (V6.2.12) do Supabase é de plano pago: exceção registrada.
 */
export const SENHA_MIN = 8;
export const SENHA_RECOMENDADA = 15;
export const SENHA_MAX = 64;
export const SENHA_MAX_BYTES = 72;

/** Palavras ligadas ao sistema e à SEMA que não podem aparecer na senha (lista documentada, ASVS V6.1.2). */
export const PALAVRAS_CONTEXTO = ["sema", "siga", "simlam", "sisflora", "sigpas", "matogrosso", "cuiaba", "atende", "senha", "password", "admin", "usuario", "demo", "teste"];

const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

export function problemasSenha(nova: string, contexto: { email?: string | null; atual?: string | null } = {}): string[] {
  const problemas: string[] = [];
  const tamanho = [...nova].length;
  if (tamanho < SENHA_MIN) problemas.push(`Use pelo menos ${SENHA_MIN} caracteres (recomendado: ${SENHA_RECOMENDADA} ou mais, como uma frase).`);
  if (tamanho > SENHA_MAX || Buffer.byteLength(nova, "utf8") > SENHA_MAX_BYTES) problemas.push(`Use no máximo ${SENHA_MAX} caracteres (com acentos, um pouco menos).`);
  if (senhaComum(nova)) problemas.push("Essa senha está entre as mais usadas. Escolha outra.");
  const n = normalizar(nova);
  if (PALAVRAS_CONTEXTO.some((p) => n.includes(p))) problemas.push("Não use palavras ligadas ao sistema ou à SEMA (como SEMA, SIMLAM, senha, admin).");
  const local = normalizar(contexto.email?.split("@")[0] ?? "");
  if (local.length >= 3 && n.includes(local)) problemas.push("Não use o seu e-mail na senha.");
  if (contexto.atual && nova === contexto.atual) problemas.push("A nova senha precisa ser diferente da atual.");
  return problemas;
}
