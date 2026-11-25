// Ganchos de resolução para os testes de fluxo (Sprint 23): permitem rodar o código de SERVIDOR real do app no Node,
// sem o Next.js. Os módulos de src/lib importam arquivos vizinhos sem extensão ("./catalogo"); aqui o Node passa a
// procurar "./catalogo.ts". O marcador "server-only" é tratado pela condição "react-server" (ver package.json).
// Não muda nada no app: só vale quando o teste é iniciado com --import ./testes/apoio/registrar-servidor.mjs.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

export async function resolve(especificador, contexto, proximo) {
  const relativo = especificador.startsWith("./") || especificador.startsWith("../");
  if (relativo && !/\.[cm]?[jt]sx?$/.test(especificador) && contexto.parentURL?.startsWith("file:")) {
    for (const sufixo of [".ts", ".tsx", "/index.ts"]) {
      const url = new URL(especificador + sufixo, contexto.parentURL);
      if (existsSync(fileURLToPath(url))) return proximo(url.href, contexto);
    }
  }
  return proximo(especificador, contexto);
}
