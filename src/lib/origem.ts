/**
 * Proteção contra requisição forjada vinda de outro site (CSRF) — Sprint 24.2, achado A-19 (ASVS V3.5.1).
 * Além do cookie `SameSite=Lax`, pedidos que alteram dados (POST, PUT, PATCH, DELETE) só são aceitos se o cabeçalho
 * `Origin` for o do próprio sistema. Sem `Origin` (clientes que não são navegador, como o cron), segue como antes: o
 * navegador sempre envia `Origin` nesses métodos. Puro: usado pelo proxy e pelos testes.
 */
const SEGUROS = new Set(["GET", "HEAD", "OPTIONS"]);

export function origemPermitida(metodo: string, origem: string | null, propria: { origin: string; host: string | null }): boolean {
  if (SEGUROS.has(metodo.toUpperCase())) return true;
  if (origem === null) return true;
  if (origem === "null") return false;
  if (origem === propria.origin) return true;
  try {
    return propria.host !== null && new URL(origem).host === propria.host;
  } catch {
    return false;
  }
}
