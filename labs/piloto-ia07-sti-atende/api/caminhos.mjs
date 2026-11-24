// Endereços e pastas do laboratório. Tudo fica dentro de labs/piloto-ia07-sti-atende/.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const DIR_SEMENTE = join(RAIZ, "dados", "semente");
export const DIR_ESTADO = process.env.LAB_DIR_ESTADO ? resolve(process.env.LAB_DIR_ESTADO) : join(RAIZ, "dados", "estado");
export const DIR_CREDENCIAIS = process.env.LAB_DIR_CREDENCIAIS ? resolve(process.env.LAB_DIR_CREDENCIAIS) : join(RAIZ, ".credenciais");
export const DIR_EVIDENCIAS = join(RAIZ, "evidencias");
export const DIR_PAINEL = join(RAIZ, "aprovacao");

/** Só no próprio computador: o laboratório não é publicado na rede. */
export const HOST = "127.0.0.1";
export const PORTA = Number(process.env.LAB_PORTA ?? 4707);
export const URL_API = process.env.LAB_API_URL ?? `http://${HOST}:${PORTA}`;
