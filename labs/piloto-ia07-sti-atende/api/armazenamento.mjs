// Armazenamento local em JSON (só dados fictícios, dentro do laboratório).
// - Cada arquivo é lido do disco a cada pedido (sem cópia em memória): uma alteração no arquivo é percebida na hora.
// - Gravação atômica: escreve num arquivo temporário e renomeia (nunca deixa um JSON pela metade).
// - Uma fila de escrita (trava) garante que só uma operação de escrita roda por vez neste processo.
// - Um arquivo de trava de processo impede duas APIs gravando no mesmo diretório ao mesmo tempo.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const ARQUIVOS = ["cadastros", "sincronizacoes", "propostas", "aprovacoes", "aprovadores", "clientes"];

export class Armazenamento {
  #dir;
  #fila = Promise.resolve();

  constructor(dir) {
    this.#dir = dir;
    if (!existsSync(dir)) throw new Error(`Diretório de dados não encontrado: ${dir}. Rode "npm run preparar".`);
  }

  get dir() {
    return this.#dir;
  }

  caminho(nome) {
    if (!ARQUIVOS.includes(nome)) throw new Error(`Arquivo de dados desconhecido: ${nome}`);
    return join(this.#dir, `${nome}.json`);
  }

  ler(nome) {
    return JSON.parse(readFileSync(this.caminho(nome), "utf8"));
  }

  gravar(nome, dados) {
    const destino = this.caminho(nome);
    const temporario = `${destino}.${process.pid}.tmp`;
    writeFileSync(temporario, `${JSON.stringify(dados, null, 2)}\n`);
    renameSync(temporario, destino);
  }

  /** Executa `fn` sozinha: a próxima escrita só começa quando esta terminar (com sucesso ou erro). */
  comTrava(fn) {
    const vez = this.#fila.then(() => fn());
    this.#fila = vez.catch(() => {});
    return vez;
  }

  /** Impede que outra API (outro processo) use o mesmo diretório. Devolve a função que libera. */
  travarProcesso() {
    const arquivo = join(this.#dir, ".api.pid");
    if (existsSync(arquivo)) {
      const pid = Number(readFileSync(arquivo, "utf8"));
      let vivo = false;
      try {
        process.kill(pid, 0);
        vivo = pid !== process.pid;
      } catch {
        vivo = false;
      }
      if (vivo) throw new Error(`Outra API (processo ${pid}) já está usando ${this.#dir}.`);
    }
    mkdirSync(this.#dir, { recursive: true });
    writeFileSync(arquivo, String(process.pid));
    return () => rmSync(arquivo, { force: true });
  }
}
