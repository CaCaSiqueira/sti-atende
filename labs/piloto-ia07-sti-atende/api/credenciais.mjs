// Chaves locais do laboratório. Só a impressão digital (hash) fica nos dados da API; a chave em si fica em
// .credenciais/ (fora do Git) e nunca vai para a auditoria nem para as respostas.
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const gerarSegredo = () => randomBytes(24).toString("base64url");

/** Para o token do agente (aleatório e longo): SHA-256 basta. */
export const hashToken = (token) => createHash("sha256").update(String(token)).digest("hex");

/** Para a chave do aprovador (digitada por uma pessoa): scrypt com sal. */
export function hashChave(chave) {
  const sal = randomBytes(16).toString("hex");
  return `scrypt$${sal}$${scryptSync(String(chave), sal, 32).toString("hex")}`;
}

export function compararSeguro(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

export function conferirChave(chave, guardado) {
  const [tipo, sal, hash] = String(guardado ?? "").split("$");
  if (tipo !== "scrypt" || !sal || !hash || typeof chave !== "string" || !chave) return false;
  return compararSeguro(scryptSync(chave, sal, 32).toString("hex"), hash);
}

const SENSIVEL = /chave|token|senha|segredo|secret|authorization|cookie/i;

/** Cópia sem nenhum campo sensível (usada antes de gravar na auditoria e antes de responder). */
export function semSegredos(valor) {
  if (Array.isArray(valor)) return valor.map(semSegredos);
  if (valor && typeof valor === "object") {
    return Object.fromEntries(Object.entries(valor).filter(([k]) => !SENSIVEL.test(k)).map(([k, v]) => [k, semSegredos(v)]));
  }
  return valor;
}
